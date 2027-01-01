using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Jellyflix.Api;
using Jellyfin.Plugin.Jellyflix.TvHome;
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
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Adds the episodes that have not aired yet to the season page of the Samsung
/// app, which cannot load the script that shows them elsewhere. The rows are
/// told apart by their unknown media type, and <c>tv.css</c> draws them.
/// </summary>
public class UpcomingEpisodesFilter : IAsyncActionFilter
{
    private const int MaxKnown = 2000;

    // tv.css hides the favorite and menu buttons of these: Jellyfin does not know them.
    private const string MadeUpPrefix = "0ae91c0de0";

    // The page waits for the list: a slow TMDb answer is there at the next visit.
    private static readonly TimeSpan MaxWait = TimeSpan.FromSeconds(4);

    private readonly ConcurrentDictionary<Guid, Known> _known = new();
    private readonly ILibraryManager _library;
    private readonly IUserManager _users;
    private readonly IDtoService _dtos;
    private readonly IHttpClientFactory _http;
    private readonly IServerApplicationHost _host;
    private readonly IServerConfigurationManager _config;
    private readonly ILogger<UpcomingEpisodesFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="UpcomingEpisodesFilter"/> class.
    /// </summary>
    /// <param name="library">Library manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="dtos">DTO service.</param>
    /// <param name="http">HTTP client factory, for TMDb.</param>
    /// <param name="host">Server host, for its id.</param>
    /// <param name="config">Server configuration, for the language.</param>
    /// <param name="logger">Logger.</param>
    public UpcomingEpisodesFilter(
        ILibraryManager library,
        IUserManager users,
        IDtoService dtos,
        IHttpClientFactory http,
        IServerApplicationHost host,
        IServerConfigurationManager config,
        ILogger<UpcomingEpisodesFilter> logger)
    {
        _library = library;
        _users = users;
        _dtos = dtos;
        _http = http;
        _host = host;
        _config = config;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var principal = context.HttpContext.User;
        if (principal.FindFirst("Jellyfin-Client")?.Value != "Jellyfin for Tizen"
            || !Guid.TryParse(principal.FindFirst("Jellyfin-UserId")?.Value, out var userId))
        {
            await next().ConfigureAwait(false);
            return;
        }

        var action = (context.ActionDescriptor as ControllerActionDescriptor)?.ActionName;
        if (action is "GetItem" or "GetItemLegacy"
            && context.ActionArguments.TryGetValue("itemId", out var value) && value is Guid id
            && _known.TryGetValue(id, out var known)
            && _library.GetItemById<Series>(known.SeriesId, userId) is { } knownSeries)
        {
            context.Result = new OkObjectResult(ToPage(id, known, knownSeries));
            return;
        }

        var executed = await next().ConfigureAwait(false);
        if (action != "GetEpisodes"
            || Plugin.Instance?.Configuration is not { TvUpcoming: true }
            || !IsSeasonPage(context.ActionArguments)
            || executed.Result is not ObjectResult { Value: QueryResult<BaseItemDto> list } result)
        {
            return;
        }

        try
        {
            if (context.ActionArguments["seasonId"] is Guid seasonId
                && _users.GetUserById(userId) is { } user
                && _library.GetItemById<Season>(seasonId, user) is { IndexNumber: { } number, Series: { } series })
            {
                using var limit = CancellationTokenSource.CreateLinkedTokenSource(context.HttpContext.RequestAborted);
                limit.CancelAfter(MaxWait);
                var episodes = await JellyflixUpcomingController.CollectAsync(_library, _http, _logger, series, user, null, limit.Token).ConfigureAwait(false);
                var rows = episodes
                    .Where(e => e.IsUpcoming && e.ParentIndexNumber == number && e.IndexNumber.HasValue)
                    .Select(e => ToRow(Remember(e, series.Id, seasonId), series))
                    .ToList();
                if (rows.Count > 0)
                {
                    var items = Merge(list.Items, rows);
                    result.Value = new QueryResult<BaseItemDto>(list.StartIndex, list.TotalRecordCount + items.Count - list.Items.Count, items);
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: upcoming episodes left out of the season page");
        }
    }

    /// <summary>
    /// Tells the season page from the player and the "more from this season" row,
    /// which must only get what can be played: it alone asks for the summaries.
    /// </summary>
    /// <param name="arguments">Arguments of the action.</param>
    /// <returns>True for the season page.</returns>
    internal static bool IsSeasonPage(IDictionary<string, object?> arguments)
        => arguments.TryGetValue("seasonId", out var season) && season is Guid
            && arguments.TryGetValue("fields", out var fields) && fields is ItemFields[] asked && asked.Contains(ItemFields.Overview)
            && !(arguments.TryGetValue("isMissing", out var missing) && missing is false)
            && !(arguments.TryGetValue("startItemId", out var start) && start is Guid)
            && !(arguments.TryGetValue("limit", out var limit) && limit is int);

    /// <summary>
    /// Puts the rows at their place. They replace the ones Jellyfin adds itself
    /// for users who display missing episodes.
    /// </summary>
    /// <param name="items">What Jellyfin answered.</param>
    /// <param name="rows">Upcoming episodes.</param>
    /// <returns>The full list.</returns>
    internal static List<BaseItemDto> Merge(IEnumerable<BaseItemDto> items, IReadOnlyList<BaseItemDto> rows)
    {
        var list = items.Where(i => i.LocationType != LocationType.Virtual || !rows.Any(r => r.IndexNumber == i.IndexNumber && r.ParentIndexNumber == i.ParentIndexNumber)).ToList();
        foreach (var row in rows.Where(r => !list.Any(i => i.ParentIndexNumber == r.ParentIndexNumber && i.IndexNumber <= r.IndexNumber && (i.IndexNumberEnd ?? i.IndexNumber) >= r.IndexNumber)))
        {
            var place = list.FindIndex(i => i.ParentIndexNumber == row.ParentIndexNumber && i.IndexNumber > row.IndexNumber);
            list.Insert(place < 0 ? list.Count : place, row);
        }

        return list;
    }

    /// <summary>
    /// Writes the texts of an upcoming episode.
    /// </summary>
    /// <param name="airDate">Day it airs.</param>
    /// <param name="today">Current day.</param>
    /// <param name="language">Language of the server, such as fr or en-US.</param>
    /// <returns>Short date, sentence, badge, and days left.</returns>
    internal static (string Date, string Airs, string Badge, string Left) Describe(DateTime airDate, DateTime today, string? language)
    {
        var code = (language ?? string.Empty).Split('-', '_')[0].ToLowerInvariant();
        var (airs, badge, now, one, many, format, months) = code switch
        {
            "fr" => ("Diffusion le {0}", "À VENIR", "diffusion aujourd'hui", "dans 1 jour", "dans {0} jours", "{0} {1} {2}", "janv. févr. mars avr. mai juin juill. août sept. oct. nov. déc."),
            "de" => ("Ausstrahlung am {0}", "DEMNÄCHST", "Ausstrahlung heute", "in 1 Tag", "in {0} Tagen", "{0}. {1} {2}", "Jan. Feb. März Apr. Mai Juni Juli Aug. Sept. Okt. Nov. Dez."),
            "es" => ("Se emite el {0}", "PRÓXIMAMENTE", "se emite hoy", "en 1 día", "en {0} días", "{0} {1} {2}", "ene feb mar abr may jun jul ago sept oct nov dic"),
            _ => ("Airs {0}", "UPCOMING", "airs today", "in 1 day", "in {0} days", "{1} {0}, {2}", "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec")
        };

        // Written here: a server without language data has no month names.
        var date = string.Format(CultureInfo.InvariantCulture, format, airDate.Day, months.Split(' ')[airDate.Month - 1], airDate.Year);
        var days = (airDate.Date - today.Date).Days;
        var left = days <= 0 ? now : days == 1 ? one : string.Format(CultureInfo.InvariantCulture, many, days);
        return (date, string.Format(CultureInfo.InvariantCulture, airs, date), badge, left);
    }

    /// <summary>
    /// Makes the card of an episode of the calendar: the poster of the series, and
    /// the day it airs. It opens the page of the episode.
    /// </summary>
    /// <param name="day">Calendar event.</param>
    /// <param name="series">Its series.</param>
    /// <param name="today">Current day.</param>
    /// <returns>The card.</returns>
    internal BaseItemDto ToCard(CalendarEpisodeDto day, Series series, DateTime today)
    {
        ArgumentNullException.ThrowIfNull(day);
        ArgumentNullException.ThrowIfNull(series);
        var language = _config.Configuration.UICulture;
        var season = _library.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [BaseItemKind.Season],
            AncestorIds = [series.Id],
            IndexNumber = day.SeasonNumber
        }).FirstOrDefault(s => s.IndexNumber is not null);
        var episode = new UpcomingEpisodeDto
        {
            Id = string.Create(CultureInfo.InvariantCulture, $"day-{day.SeasonNumber}-{day.EpisodeNumber}-{day.Date}"),
            Name = day.EpisodeName,
            IndexNumber = day.EpisodeNumber,
            ParentIndexNumber = day.SeasonNumber,
            SeasonName = season?.Name ?? TvHomeText.Get("season", language, day.SeasonNumber?.ToString(CultureInfo.InvariantCulture)),
            AirDate = day.Date,
            Overview = day.Overview
        };
        var (id, known) = Remember(episode, series.Id, season?.Id);
        var dto = ToDto(id, known, series);
        AddPictures(dto, series);
        var date = GetAirDate(episode);
        var name = (date - today).Days switch
        {
            0 => TvHomeText.Get("today", language),
            1 => TvHomeText.Get("tomorrow", language),
            _ => Describe(date, today, language).Date
        };

        // The app would write the numbers first: the day matters more here.
        dto.IndexNumber = null;
        dto.ParentIndexNumber = null;
        dto.Name = day.SeasonNumber is { } part && day.EpisodeNumber is { } number
            ? string.Create(CultureInfo.InvariantCulture, $"{name} · {TvHomeText.Get("episode", language, part.ToString(CultureInfo.InvariantCulture))}:E{number}")
            : name;
        return dto;
    }

    private static DateTime GetAirDate(UpcomingEpisodeDto episode)
        => DateTime.TryParseExact(episode.AirDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day)
            ? day
            : episode.PremiereDate ?? DateTime.Today;

    // The app opens the page of a row by its id: TMDb episodes get a made up one.
    private (Guid Id, Known Known) Remember(UpcomingEpisodeDto episode, Guid seriesId, Guid? seasonId)
    {
        var known = new Known(episode, seriesId, seasonId);
        if (!Guid.TryParse(episode.Id, out var id))
        {
            var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(seriesId.ToString("N") + episode.Id)));
            id = Guid.ParseExact(string.Concat(MadeUpPrefix, hash.AsSpan(0, 32 - MadeUpPrefix.Length)), "N");
        }

        if (_known.Count >= MaxKnown)
        {
            _known.Clear();
        }

        _known[id] = known;
        return (id, known);
    }

    private BaseItemDto ToDto(Guid id, Known known, Series series)
    {
        var episode = known.Episode;
        return new BaseItemDto
        {
            Id = id,
            ServerId = _host.SystemId,
            Type = BaseItemKind.Episode,
            MediaType = MediaType.Unknown,

            // Virtual would add an English "Missing" label. The media type is enough to have no Play button.
            LocationType = LocationType.Remote,
            Name = episode.Name,
            IndexNumber = episode.IndexNumber,
            IndexNumberEnd = episode.IndexNumberEnd,
            ParentIndexNumber = episode.ParentIndexNumber,
            SeriesId = series.Id,
            SeriesName = series.Name,
            SeasonId = known.SeasonId,
            SeasonName = episode.SeasonName,
            UserData = new UserItemDataDto { Key = id.ToString("N"), ItemId = id }
        };
    }

    // The app keeps the classes of the summary, which leaves the drawing to tv.css.
    private BaseItemDto ToRow((Guid Id, Known Known) row, Series series)
    {
        var (date, airs, badge, left) = Describe(GetAirDate(row.Known.Episode), DateTime.Today, _config.Configuration.UICulture);
        var dto = ToDto(row.Id, row.Known, series);
        dto.Overview = "<span class=\"upcoming-date\">" + WebUtility.HtmlEncode(airs) + "</span><span class=\"upcoming-status\"><span class=\"upcoming-badge\">"
            + badge + "</span> <span class=\"upcoming-left\">" + WebUtility.HtmlEncode(left) + "</span></span><span class=\"upcoming-pill\">" + WebUtility.HtmlEncode(date) + "</span>";
        return dto;
    }

    private BaseItemDto ToPage(Guid id, Known known, Series series)
    {
        var (_, airs, _, left) = Describe(GetAirDate(known.Episode), DateTime.Today, _config.Configuration.UICulture);
        var dto = ToDto(id, known, series);
        dto.Overview = (airs + " · " + left + "\n\n" + known.Episode.Overview).Trim();
        AddPictures(dto, series);
        return dto;
    }

    private void AddPictures(BaseItemDto dto, Series series)
    {
        var parent = _dtos.GetBaseItemDto(series, new DtoOptions());
        if (parent.ImageTags?.TryGetValue(ImageType.Primary, out var poster) == true)
        {
            dto.SeriesPrimaryImageTag = poster;
            dto.ParentPrimaryImageItemId = series.Id;
            dto.ParentPrimaryImageTag = poster;
            dto.PrimaryImageAspectRatio = 2d / 3;
        }

        dto.ParentBackdropItemId = series.Id;
        dto.ParentBackdropImageTags = parent.BackdropImageTags;
    }

    private sealed record Known(UpcomingEpisodeDto Episode, Guid SeriesId, Guid? SeasonId);
}
