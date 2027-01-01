using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using Jellyfin.Plugin.Jellyflix.Api;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Jellyfin.Plugin.Jellyflix.Requests;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.TvHome;

/// <summary>
/// The rows of the Jellyflix home for the Samsung app: what each one is called
/// and what it holds. Same rules and settings as <c>30-home-rows.js</c>.
/// </summary>
public class TvHomeRows
{
    /// <summary>Start of the id of a row, known to <c>tv.css</c>.</summary>
    internal const string RowPrefix = "0ae91c0d0a";

    /// <summary>Start of the channel id that carries a rank to <c>tv.css</c>.</summary>
    internal const string RankPrefix = "0ae91c0d10";

    private const int MinItems = 4;
    private const int MaxUsers = 500;
    private static readonly TimeSpan Keep = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan SimilarWait = TimeSpan.FromSeconds(2);
    private static readonly string[] Keys = ["continue", "requests", "latest", "top10", "seasonal", "mylist", "because", "liked", "neweps", "featured", "coming", "genres"];

    private readonly ConcurrentDictionary<Guid, ConcurrentDictionary<Guid, Row>> _rows = new();
    private readonly ConcurrentDictionary<(Guid User, string Key), Kept> _kept = new();
    // Whether a user had requests last time.
    private readonly ConcurrentDictionary<Guid, bool> _hasMine = new();
    private readonly ILibraryManager _library;
    private readonly ISimilarItemsManager _similar;
    private readonly IDtoService _dtos;
    private readonly IServerApplicationHost _host;
    private readonly IServerConfigurationManager _config;
    private readonly UpcomingEpisodesFilter _upcoming;
    private readonly RequestTitles _requests;
    private readonly ILogger<TvHomeRows> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="TvHomeRows"/> class.
    /// </summary>
    /// <param name="library">Library manager.</param>
    /// <param name="similar">Similar titles.</param>
    /// <param name="dtos">DTO service.</param>
    /// <param name="host">Server host.</param>
    /// <param name="config">Server configuration.</param>
    /// <param name="upcoming">Pages of upcoming episodes.</param>
    /// <param name="requests">Requests of the users.</param>
    /// <param name="logger">Logger.</param>
    public TvHomeRows(
        ILibraryManager library,
        ISimilarItemsManager similar,
        IDtoService dtos,
        IServerApplicationHost host,
        IServerConfigurationManager config,
        UpcomingEpisodesFilter upcoming,
        RequestTitles requests,
        ILogger<TvHomeRows> logger)
    {
        _library = library;
        _similar = similar;
        _dtos = dtos;
        _host = host;
        _config = config;
        _upcoming = upcoming;
        _requests = requests;
        _logger = logger;
    }

    private string? Language => _config.Configuration.UICulture;

    /// <summary>
    /// Gets the order of the rows.
    /// </summary>
    /// <param name="saved">The setting.</param>
    /// <returns>Every row, the ones the setting does not know next to their usual neighbour.</returns>
    internal static List<string> GetOrder(string? saved)
    {
        var order = (saved ?? string.Empty).Split(',', StringSplitOptions.TrimEntries).Where(Keys.Contains).Distinct().ToList();
        for (var i = 0; i < Keys.Length; i++)
        {
            if (!order.Contains(Keys[i]))
            {
                order.Insert(i == 0 ? 0 : order.IndexOf(Keys[i - 1]) + 1, Keys[i]);
            }
        }

        return order;
    }

    /// <summary>
    /// Writes a title so that <c>tv.css</c> can show it alone: the app puts its own
    /// words before or after it ("Recently Added in ..."), and only the middle line
    /// of three is visible.
    /// </summary>
    /// <param name="title">Title.</param>
    /// <returns>The name of the row.</returns>
    internal static string ToName(string title) => "\u200b\n" + title.ReplaceLineEndings(" ") + "\n\u200b";

    /// <summary>
    /// Whether an id is the one of a row.
    /// </summary>
    /// <param name="id">Id.</param>
    /// <returns>True for a row.</returns>
    internal static bool IsRow(Guid id) => id.ToString("N").StartsWith(RowPrefix, StringComparison.Ordinal);

    /// <summary>
    /// Adds the rows to the libraries of a user. The app makes a row of each.
    /// </summary>
    /// <param name="libraries">What Jellyfin answered.</param>
    /// <param name="user">User.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Libraries and rows, in the order of the settings.</returns>
    internal async Task<List<BaseItemDto>> AddRowsAsync(IReadOnlyList<BaseItemDto> libraries, User user, CancellationToken cancellationToken)
    {
        var settings = Plugin.Instance!.Configuration;
        var views = new List<BaseItemDto>();
        var known = new ConcurrentDictionary<Guid, Row>();

        // All at once: Home waits for the slowest, not for each in turn.
        var order = GetOrder(settings.RowOrder);
        var found = await Task.WhenAll(order.Select(key => key == "latest"
            ? Task.FromResult<IReadOnlyList<Row>>([])
            : Task.Run(() => TryGetRowsAsync(key, settings, user, cancellationToken), cancellationToken))).ConfigureAwait(false);
        for (var i = 0; i < order.Count; i++)
        {
            if (order[i] == "latest")
            {
                views.AddRange(libraries);
                continue;
            }

            foreach (var row in found[i])
            {
                var id = GetId(row.Key);
                known[id] = row;
                views.Add(new BaseItemDto
                {
                    Id = id,
                    ServerId = _host.SystemId,
                    Name = ToName(row.Title),
                    Type = BaseItemKind.CollectionFolder,
                    CollectionType = row.IsShows ? CollectionType.tvshows : CollectionType.movies,
                    IsFolder = true
                });
            }
        }

        if (_rows.Count >= MaxUsers)
        {
            _rows.Clear();
            _kept.Clear();
            _hasMine.Clear();
        }

        _rows[user.Id] = known;
        return views;
    }

    /// <summary>
    /// Gets the titles of a row.
    /// </summary>
    /// <param name="id">Id of the row.</param>
    /// <param name="user">User.</param>
    /// <param name="context">The request, for the feeds other pages share.</param>
    /// <returns>The titles, empty for a row of before a restart.</returns>
    internal async Task<IReadOnlyList<BaseItemDto>> GetItemsAsync(Guid id, User user, ActionContext context)
        => _rows.TryGetValue(user.Id, out var rows) && rows.TryGetValue(id, out var row)
            ? await row.Load(context).ConfigureAwait(false)
            : [];

    private static Guid GetId(string key)
        => Guid.ParseExact(string.Concat(RowPrefix, Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key))).AsSpan(0, 32 - RowPrefix.Length)), "N");

    private async Task<IReadOnlyList<Row>> TryGetRowsAsync(string key, PluginConfiguration settings, User user, CancellationToken cancellationToken)
    {
        try
        {
            return await GetRowsAsync(key, settings, user, cancellationToken).ConfigureAwait(false);
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Jellyflix: the {Row} row is left out of the TV home", key);
            return [];
        }
    }

    private async Task<IReadOnlyList<Row>> GetRowsAsync(string key, PluginConfiguration settings, User user, CancellationToken cancellationToken)
    {
        switch (key)
        {
            case "requests" when settings.RowRequests && settings.TvRequests:
                // As it was last time: the row asks Seerr for itself.
                if (!_hasMine.TryGetValue(user.Id, out var has))
                {
                    has = (await GetMineAsync(user, cancellationToken).ConfigureAwait(false)).Count > 0;
                }
                else if (!has)
                {
                    _ = CheckMineAsync(user);
                }

                return !has ? [] : [new Row(key, Text(key), true, context => GetMineAsync(user, context.HttpContext.RequestAborted))];
            case "top10" when settings.ShowTop10:
                var brand = string.IsNullOrWhiteSpace(settings.BrandName) ? _host.FriendlyName : settings.BrandName.Trim();
                return [new Row(key, Text(key, brand), false, context => GetTop10Async(user, settings, context))];
            case "seasonal" when settings.RowSeasonal && TvSeason.Get(DateTime.Today) is { } season:
                var titles = Hold(user, "season-" + season.Key, () => FindSeason(season, user));
                return titles.Length < 3 ? [] : [new Row("season-" + season.Key, Text(season.Key), false, _ => Titles(titles, user))];
            case "mylist" when settings.RowMyList:
                return [new Row(key, Text(key), false, _ => Titles(FindMyList(user), user))];
            case "because" when settings.RowBecauseYouWatched:
                return await GetSimilarRowAsync(key, FindWatched(user), false, user, cancellationToken).ConfigureAwait(false);
            case "liked" when settings.RowBecauseYouLiked:
                return await GetSimilarRowAsync(key, Hold(user, "liked", () => FindLiked(user)), true, user, cancellationToken).ConfigureAwait(false);
            case "neweps" when settings.RowNewEpisodes:
                return [new Row(key, Text(key), true, _ => GetNewEpisodes(user))];
            case "featured" when settings.RowFeatured && !string.IsNullOrWhiteSpace(settings.FeaturedTag):
                var title = string.IsNullOrWhiteSpace(settings.FeaturedTitle) ? Text(key) : settings.FeaturedTitle.Trim();
                return [new Row(key, title, false, _ => Titles(FindFeatured(settings.FeaturedTag.Trim(), user), user))];
            case "coming" when settings.RowComing:
                return [new Row(key, Text(key), true, context => GetComingAsync(user, context))];
            case "genres" when settings.RowGenres:
                return GetGenres(user, Math.Clamp(settings.GenreRowCount, 0, 8))
                    .Select(g => new Row("genre-" + g, g, false, _ => Titles(Hold(user, "genre-" + g, () => FindGenre(g, user)), user)))
                    .ToList();
            default:
                return [];
        }
    }

    // Home waits for this one too.
    private async Task<IReadOnlyList<BaseItemDto>> GetMineAsync(User user, CancellationToken cancellationToken)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(SimilarWait);
        try
        {
            var mine = await _requests.GetMineAsync(user, true, limit.Token).ConfigureAwait(false);
            _hasMine[user.Id] = mine.Count > 0;
            return mine;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            _hasMine.TryAdd(user.Id, false);
            return [];
        }
    }

    // For the next visit, with nobody waiting.
    private async Task CheckMineAsync(User user)
    {
        try
        {
            _hasMine[user.Id] = (await _requests.GetMineAsync(user, true, CancellationToken.None).ConfigureAwait(false)).Count > 0;
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Jellyflix: Seerr did not say what a user requested");
        }
    }

    private string Text(string key, string? name = null) => TvHomeText.Get(key, Language, name);

    private InternalItemsQuery Query(User user, int limit, (ItemSortBy By, SortOrder Order)[] order, params BaseItemKind[] types) => new(user)
    {
        Recursive = true,
        IncludeItemTypes = types.Length > 0 ? types : [BaseItemKind.Movie, BaseItemKind.Series],
        OrderBy = order,
        Limit = limit,
        DtoOptions = new DtoOptions(false)
    };

    private Guid[] Find(InternalItemsQuery query) => _library.GetItemList(query).Select(i => i.Id).ToArray();

    // Random rows stay the same for a while: coming back to Home must not shuffle them.
    private Guid[] Hold(User user, string key, Func<Guid[]> find)
    {
        if (_kept.TryGetValue((user.Id, key), out var kept) && kept.Until > DateTime.UtcNow)
        {
            return kept.Ids;
        }

        var ids = find();
        _kept[(user.Id, key)] = new Kept(ids, DateTime.UtcNow + Keep);
        return ids;
    }

    private Task<IReadOnlyList<BaseItemDto>> Titles(IEnumerable<Guid> ids, User user) => Task.FromResult(ToDtos(ids, user));

    // Nothing with a thumbs down.
    private IReadOnlyList<BaseItemDto> ToDtos(IEnumerable<Guid> ids, User user)
    {
        var items = ids.Select(id => _library.GetItemById<BaseItem>(id, user)).OfType<BaseItem>().Where(i => i.IsVisibleStandalone(user)).ToList();
        var options = new DtoOptions(false) { Fields = [ItemFields.PrimaryImageAspectRatio], ImageTypeLimit = 1, ImageTypes = [ImageType.Primary, ImageType.Backdrop, ImageType.Thumb], EnableImages = true, EnableUserData = true };
        return _dtos.GetBaseItemDtos(items, options, user).Where(d => d.UserData?.Likes != false).ToList();
    }

    private async Task<IReadOnlyList<BaseItemDto>> GetTop10Async(User user, PluginConfiguration settings, ActionContext context)
    {
        var top = new List<BaseItemDto>();
        if (settings.Top10Source == "Trending")
        {
            var answer = await Ask<JellyflixTop10Controller>(context).GetTop10(context.HttpContext.RequestAborted).ConfigureAwait(false);
            top.AddRange(ToDtos((answer.Value ?? []).Select(Guid.Parse).Take(20), user).Take(10));
        }

        if (top.Count < 10)
        {
            var played = Find(Query(user, 20, [(ItemSortBy.PlayCount, SortOrder.Descending), (ItemSortBy.CommunityRating, SortOrder.Descending), (ItemSortBy.SortName, SortOrder.Descending)]));
            top.AddRange(ToDtos(played.Where(id => top.All(t => t.Id != id)), user).Take(10 - top.Count));
        }

        for (var i = 0; i < top.Count; i++)
        {
            top[i].ChannelId = Guid.ParseExact(RankPrefix + (i + 1).ToString("D22", CultureInfo.InvariantCulture), "N");
        }

        return top;
    }

    private Guid[] FindSeason(TvSeason season, User user)
    {
        var query = Query(user, 60, [(ItemSortBy.Random, SortOrder.Ascending)]);
        query.Tags = season.Tags;
        var ids = _library.GetItemList(query).Where(i => season.Fits(i.Name, i.Tags)).Select(i => i.Id).ToList();
        if (ids.Count < 12 && season.Genres.Length > 0)
        {
            query = Query(user, 24, [(ItemSortBy.Random, SortOrder.Ascending)]);
            query.Genres = season.Genres;
            ids.AddRange(Find(query).Except(ids));
        }

        return ids.Take(24).ToArray();
    }

    private Guid[] FindMyList(User user)
    {
        var query = Query(user, 24, [(ItemSortBy.DateCreated, SortOrder.Descending), (ItemSortBy.SortName, SortOrder.Descending)]);
        query.IsFavorite = true;
        return Find(query);
    }

    private Guid[] FindFeatured(string tag, User user)
    {
        var query = Query(user, 24, [(ItemSortBy.SortName, SortOrder.Ascending)]);
        query.Tags = [tag];
        return Find(query);
    }

    private Guid[] FindGenre(string genre, User user)
    {
        var query = Query(user, 20, [(ItemSortBy.Random, SortOrder.Ascending)]);
        query.Genres = [genre];
        return Find(query);
    }

    private Guid[] FindLiked(User user)
    {
        var query = Query(user, 3, [(ItemSortBy.Random, SortOrder.Ascending)]);
        query.IsLiked = true;
        return Find(query);
    }

    private Guid[] FindWatched(User user)
    {
        var query = Query(user, 12, [(ItemSortBy.DatePlayed, SortOrder.Descending)], BaseItemKind.Movie, BaseItemKind.Episode);
        query.IsPlayed = true;
        return _library.GetItemList(query).Select(i => i is Episode episode ? episode.SeriesId : i.Id).Where(id => id != Guid.Empty).Distinct().Take(3).ToArray();
    }

    private List<string> GetGenres(User user, int count)
        => _library.GetItemList(Query(user, 400, []))
            .SelectMany(i => i.Genres)
            .GroupBy(g => g, StringComparer.Ordinal)
            .Where(g => g.Count() >= MinItems)
            .OrderByDescending(g => g.Count())
            .ThenBy(g => g.Key, StringComparer.Ordinal)
            .Take(count)
            .Select(g => g.Key)
            .ToList();

    // The title names the first candidate with enough titles like it.
    private async Task<IReadOnlyList<Row>> GetSimilarRowAsync(string key, Guid[] candidates, bool unwatched, User user, CancellationToken cancellationToken)
    {
        // What is known comes first: a title watched since gets its row on the next visit.
        bool IsKnown(Guid id) => _kept.ContainsKey((user.Id, key + id));
        if (candidates.Length > 0 && !IsKnown(candidates[0]) && candidates.Any(IsKnown) && _library.GetItemById<BaseItem>(candidates[0], user) is { } latest)
        {
            _ = FindSimilarAsync(key, latest, user);
        }

        foreach (var id in candidates.OrderByDescending(IsKnown).ToList())
        {
            if (_library.GetItemById<BaseItem>(id, user) is not { } item)
            {
                continue;
            }

            if (_kept.TryGetValue((user.Id, key + id), out var kept))
            {
                if (kept.Until < DateTime.UtcNow)
                {
                    // The old titles do for this visit.
                    _kept[(user.Id, key + id)] = kept with { Until = DateTime.UtcNow + Keep };
                    _ = FindSimilarAsync(key, item, user);
                }
            }
            else
            {
                // Home waits for this answer: a slow source is for the next visit.
                var search = FindSimilarAsync(key, item, user);
                if (await Task.WhenAny(search, Task.Delay(SimilarWait, cancellationToken)).ConfigureAwait(false) != search)
                {
                    return [];
                }

                kept = await search.ConfigureAwait(false);
            }

            IReadOnlyList<BaseItemDto> Load() => ToDtos(kept.Ids, user).Where(d => !unwatched || d.UserData?.Played != true).Take(16).ToList();
            if (Load().Count >= MinItems)
            {
                return [new Row(key + id, Text(key, item.Name), false, _ => Task.FromResult(Load()))];
            }
        }

        return [];
    }

    private async Task<Kept> FindSimilarAsync(string key, BaseItem item, User user)
    {
        IReadOnlyList<BaseItem> found = [];
        try
        {
            found = await _similar.GetSimilarItemsAsync(item, [], user, new DtoOptions(false), 24, _library.GetLibraryOptions(item), CancellationToken.None).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: no titles like {Name} for the TV home", item.Name);
        }

        var kept = new Kept(found.Select(i => i.Id).ToArray(), DateTime.UtcNow + Keep);
        _kept[(user.Id, key + item.Id)] = kept;
        return kept;
    }

    private Task<IReadOnlyList<BaseItemDto>> GetNewEpisodes(User user)
    {
        var query = Query(user, 60, [(ItemSortBy.DateCreated, SortOrder.Descending)], BaseItemKind.Episode);
        query.IsPlayed = false;
        query.IsVirtualItem = false;
        var ids = _library.GetItemList(query).OfType<Episode>().DistinctBy(e => e.SeriesId == Guid.Empty ? e.Id : e.SeriesId).Take(16).Select(e => e.Id);
        var episodes = ToDtos(ids, user);
        foreach (var episode in episodes)
        {
            SeriesPosterFilter.UseSeriesPoster(episode);
        }

        return Task.FromResult<IReadOnlyList<BaseItemDto>>(episodes.Count < 2 ? [] : episodes);
    }

    private async Task<IReadOnlyList<BaseItemDto>> GetComingAsync(User user, ActionContext context)
    {
        var today = DateTime.Today;
        var answer = await Ask<JellyflixCalendarController>(context)
            .GetCalendar(today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), "7", "all", null, context.HttpContext.RequestAborted, popular: false)
            .ConfigureAwait(false);
        var calendar = answer.Value ?? (answer.Result as ObjectResult)?.Value as CalendarDto;
        var cards = new List<BaseItemDto>();
        foreach (var day in (calendar?.Items ?? []).Where(e => e.Date.Length > 0)
            .DistinctBy(e => (e.TmdbId ?? e.SeriesId, e.SeasonNumber, e.EpisodeNumber, e.Date)).OrderBy(e => e.Date, StringComparer.Ordinal))
        {
            if (Guid.TryParse(day.SeriesId, out var id) && _library.GetItemById<Series>(id, user) is { } series)
            {
                cards.Add(_upcoming.ToCard(day, series, today));
            }
        }

        return cards;
    }

    // The feeds of the web pages, asked for the same user.
    private static T Ask<T>(ActionContext context)
        where T : ControllerBase
    {
        var controller = ActivatorUtilities.CreateInstance<T>(context.HttpContext.RequestServices);
        controller.ControllerContext = new ControllerContext(context);
        return controller;
    }

    private sealed record Row(string Key, string Title, bool IsShows, Func<ActionContext, Task<IReadOnlyList<BaseItemDto>>> Load);

    private sealed record Kept(Guid[] Ids, DateTime Until);
}
