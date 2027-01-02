using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Providers;
using MediaBrowser.Model.Channels;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Seerr as a section of the TV apps that only draw what the server sends. The
/// titles are plain videos, so they never mix with the movies and series of the
/// library.
/// </summary>
public class RequestsChannel : IChannel
{
    /// <summary>Where the posters are.</summary>
    internal const string PosterBase = "https://image.tmdb.org/t/p/w500";

    /// <summary>The list that is not the same for everybody: see <see cref="RequestsFilter"/>.</summary>
    internal const string Mine = "mine";

    private const int Pages = 3;
    private const int PageSize = 20;

    // Folder id, Seerr list, English and French names.
    private static readonly (string Id, string Path, string English, string French)[] Lists =
    [
        ("trending", "discover/trending", "Trending", "Tendances"),
        ("movies", "discover/movies", "Popular Movies", "Films populaires"),
        ("shows", "discover/tv", "Popular Shows", "Séries populaires"),
        ("upcoming", "discover/movies/upcoming", "Upcoming Movies", "Films à venir"),
        (Mine, string.Empty, "My Requests", "Mes demandes")
    ];

    private static readonly TimeSpan ShowProblem = TimeSpan.FromMinutes(1);

    // Titles in the order of Seerr, list by list. Saved: Jellyfin keeps a list for
    // hours, also over a restart, and sorts it by name.
    private readonly ConcurrentDictionary<string, Dictionary<string, int>> _ranks = new(StringComparer.Ordinal);
    // Last answers of Seerr, for the page of the title.
    private readonly ConcurrentDictionary<(Guid User, string Title), (SeerrClient.Outcome Outcome, DateTime At)> _outcomes = new();
    // Titles that somebody requested, as of the last search.
    private readonly ConcurrentDictionary<string, bool> _requested = new(StringComparer.Ordinal);
    private readonly SeerrClient _seerr;
    private readonly IServerConfigurationManager _config;
    private readonly IUserManager _users;
    private readonly ILibraryManager _library;
    private readonly ILogger<RequestsChannel> _logger;
    private readonly object _saving = new();

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestsChannel"/> class.
    /// </summary>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="config">Server configuration, for the language.</param>
    /// <param name="users">User manager.</param>
    /// <param name="library">Library manager, for the id of the section.</param>
    /// <param name="logger">Logger.</param>
    public RequestsChannel(SeerrClient seerr, IServerConfigurationManager config, IUserManager users, ILibraryManager library, ILogger<RequestsChannel> logger)
    {
        _seerr = seerr;
        _config = config;
        _users = users;
        _library = library;
        _logger = logger;
    }

    /// <inheritdoc />
    public string Name => IsFrench ? "Demandes" : "Requests";

    /// <inheritdoc />
    public string Description => IsFrench ? "Demandez un film ou une série." : "Request a movie or a series.";

    /// <inheritdoc />
    /// <remarks>
    /// Jellyfin asks for the lists again when it changes: after each save of the
    /// settings, since going back to a former choice would bring back its old cache.
    /// </remarks>
    public string DataVersion => "3-" + (Plugin.Instance is { } plugin ? File.GetLastWriteTimeUtc(plugin.ConfigurationFilePath).Ticks : 0).ToString(CultureInfo.InvariantCulture);

    /// <inheritdoc />
    public string HomePageUrl => string.Empty;

    /// <inheritdoc />
    public ChannelParentalRating ParentalRating => ChannelParentalRating.GeneralAudience;

    /// <summary>Gets the id of the section in Jellyfin.</summary>
    internal Guid Id => _library.GetNewItemId("Channel " + Name, typeof(Channel));

    // Original languages of the trending titles, empty for all.
    private static string Languages => Plugin.Instance?.Configuration.TvTrendingLanguages ?? string.Empty;

    internal string Language => IsFrench ? "fr" : "en";

    internal bool IsFrench => (_config.Configuration.UICulture ?? string.Empty).StartsWith("fr", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Reads the id of a title.
    /// </summary>
    /// <param name="id">Id, such as movies|movie|603.</param>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="tmdbId">TMDb id.</param>
    /// <returns>False for a folder or anything else.</returns>
    public static bool TryParseId(string? id, out bool isSeries, out int tmdbId)
    {
        var parts = (id ?? string.Empty).Split('|');
        isSeries = parts.Length == 3 && parts[1] == "tv";
        tmdbId = 0;
        return parts.Length == 3 && parts[1] is "tv" or "movie"
            && int.TryParse(parts[2], NumberStyles.None, CultureInfo.InvariantCulture, out tmdbId);
    }

    /// <summary>
    /// Gets the place of a list or a title in the section.
    /// </summary>
    /// <param name="id">Id.</param>
    /// <returns>The place, last when unknown.</returns>
    public int GetRank(string? id)
    {
        var folder = Array.FindIndex(Lists, l => l.Id == id);
        return folder >= 0 ? folder : id is not null && GetRanks(id.Split('|')[0]).TryGetValue(id, out var rank) ? rank : int.MaxValue;
    }

    /// <summary>
    /// Keeps the answer of Seerr.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="id">Id of the title.</param>
    /// <param name="outcome">The answer.</param>
    public void SetOutcome(Guid userId, string id, SeerrClient.Outcome outcome)
    {
        foreach (var old in _outcomes.Where(o => DateTime.UtcNow - o.Value.At > ShowProblem))
        {
            _outcomes.TryRemove(old);
        }

        _outcomes[(userId, GetTitleKey(id))] = (outcome, DateTime.UtcNow);
    }

    /// <summary>
    /// Keeps whether somebody requested a title.
    /// </summary>
    /// <param name="id">Id of the title.</param>
    /// <param name="requested">Whether it is requested.</param>
    public void SetKnown(string id, bool requested) => _requested[GetTitleKey(id)] = requested;

    /// <summary>
    /// Whether somebody requested a title.
    /// </summary>
    /// <param name="id">Id of the title.</param>
    /// <returns>True when Seerr said so in the last search.</returns>
    public bool IsRequested(string? id) => _requested.TryGetValue(GetTitleKey(id ?? string.Empty), out var requested) && requested;

    /// <summary>
    /// Gets why a title that was just requested did not work.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="id">Id of the title.</param>
    /// <returns>The reason, or null.</returns>
    public string? GetProblem(Guid userId, string? id)
        => _outcomes.TryGetValue((userId, GetTitleKey(id ?? string.Empty)), out var last) && DateTime.UtcNow - last.At < ShowProblem ? Describe(last.Outcome) : null;

    private string? Describe(SeerrClient.Outcome outcome) => outcome switch
    {
        SeerrClient.Outcome.Sent or SeerrClient.Outcome.AlreadyRequested => null,
        SeerrClient.Outcome.Refused => IsFrench ? "Demande refusée : limite atteinte ou droits manquants." : "Request refused: limit reached or missing rights.",
        SeerrClient.Outcome.NoAccount => IsFrench ? "Votre compte n'est pas relié à Seerr." : "Your account is not linked to Seerr.",
        _ => IsFrench ? "Seerr ne répond pas. Réessayez plus tard." : "Seerr does not answer. Try again later."
    };

    /// <summary>
    /// Gets the part of an id that is the same in every list.
    /// </summary>
    /// <param name="id">Id, such as movies|movie|603.</param>
    /// <returns>The end, such as |movie|603.</returns>
    internal static string GetTitleKey(string id) => id[Math.Max(0, id.IndexOf('|', StringComparison.Ordinal))..];

    /// <summary>
    /// Keeps the titles made in some languages.
    /// </summary>
    /// <param name="titles">The titles.</param>
    /// <param name="languages">Languages such as fr,en. Empty keeps every title.</param>
    /// <returns>The titles left, in the same order.</returns>
    internal static IEnumerable<SeerrClient.SeerrTitle> FilterLanguages(IEnumerable<SeerrClient.SeerrTitle> titles, string languages)
    {
        var wanted = languages.Split(',', StringSplitOptions.RemoveEmptyEntries);
        return wanted.Length == 0 ? titles : titles.Where(t => wanted.Contains(t.Language switch
        {
            "cn" => "zh", // Cantonese on TMDb.
            "nb" or "nn" => "no",
            var language => language
        }));
    }

    /// <inheritdoc />
    public InternalChannelFeatures GetChannelFeatures() => new()
    {
        ContentTypes = [ChannelMediaContentType.Clip],
        MediaTypes = [ChannelMediaType.Video]
    };

    /// <summary>
    /// Seerr's lists are not filtered by age: hidden from users with a limit.
    /// </summary>
    /// <param name="userId">User id.</param>
    /// <returns>Whether this user sees the section.</returns>
    public bool IsEnabledFor(string userId)
        => Plugin.Instance?.Configuration is { TvRequests: true }
            && _seerr.IsConfigured
            && Guid.TryParse(userId, out var id)
            && _users.GetUserById(id) is { MaxParentalRatingScore: null } user
            && IsAllowed(user);

    // The channels of a user, as Jellyfin checks them.
    private bool IsAllowed(User user)
    {
        var id = Id;
        return user.GetPreferenceValues<Guid>(PreferenceKind.BlockedChannels) is { Length: > 0 } blocked
            ? !blocked.Contains(id)
            : user.HasPermission(PermissionKind.EnableAllChannels) || user.GetPreferenceValues<Guid>(PreferenceKind.EnabledChannels).Contains(id);
    }

    /// <inheritdoc />
    public async Task<ChannelItemResult> GetChannelItems(InternalChannelItemQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);
        if (string.IsNullOrEmpty(query.FolderId))
        {
            return Result(Lists.Select((list, index) => new ChannelItemInfo
            {
                Id = list.Id,
                Name = IsFrench ? list.French : list.English,
                Type = ChannelItemType.Folder,
                FolderType = ChannelFolderType.Container,
                IndexNumber = index
            }));
        }

        var folder = Lists.FirstOrDefault(l => l.Id == query.FolderId);
        if (folder.Id is null || folder.Path.Length == 0)
        {
            return Result([]);
        }

        // Further down the list, so that it stays as long once filtered.
        var languages = folder.Id == "trending" ? Languages : string.Empty;
        var titles = await _seerr.GetTitlesAsync(folder.Path, languages.Length > 0 ? Pages * 2 : Pages, Language, cancellationToken).ConfigureAwait(false);
        titles = FilterLanguages(titles, languages).Take(Pages * PageSize).ToList();
        string GetId(SeerrClient.SeerrTitle title) => folder.Id + (title.IsSeries ? "|tv|" : "|movie|") + title.TmdbId.ToString(CultureInfo.InvariantCulture);
        SaveRanks(folder.Id, titles.Select(GetId).Distinct(StringComparer.Ordinal).ToList());
        return Result(titles.Select((title, index) => new ChannelItemInfo
        {
            Id = GetId(title),
            Name = title.Name,
            Overview = title.Overview,
            Type = ChannelItemType.Media,
            MediaType = ChannelMediaType.Video,
            ContentType = ChannelMediaContentType.Clip,
            ImageUrl = PosterBase + title.Poster,
            ProductionYear = title.Date?.Year,
            PremiereDate = title.Date,
            CommunityRating = title.Rating,
            IndexNumber = index
        }));
    }

    /// <inheritdoc />
    public Task<DynamicImageResponse> GetChannelImage(ImageType type, CancellationToken cancellationToken)
        => Task.FromResult(new DynamicImageResponse { HasImage = false });

    /// <inheritdoc />
    public IEnumerable<ImageType> GetSupportedChannelImages() => [];

    private string GetRanksPath(string list) => Path.Combine(_config.ApplicationPaths.DataPath, "jellyflix", "requests-" + list + ".json");

    private Dictionary<string, int> GetRanks(string list)
    {
        if (_ranks.TryGetValue(list, out var known) || !Lists.Any(l => l.Id == list))
        {
            return known ?? [];
        }

        string[] ids = [];
        try
        {
            ids = File.Exists(GetRanksPath(list)) ? JsonSerializer.Deserialize<string[]>(File.ReadAllText(GetRanksPath(list))) ?? [] : [];
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not read the order of a list of titles");
        }

        return _ranks.GetOrAdd(list, ToRanks(ids));
    }

    private void SaveRanks(string list, IReadOnlyList<string> ids)
    {
        _ranks[list] = ToRanks(ids);
        try
        {
            lock (_saving)
            {
                Directory.CreateDirectory(Path.GetDirectoryName(GetRanksPath(list))!);
                File.WriteAllText(GetRanksPath(list), JsonSerializer.Serialize(ids));
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not save the order of a list of titles");
        }
    }

    private static Dictionary<string, int> ToRanks(IReadOnlyList<string> ids)
    {
        var ranks = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i < ids.Count; i++)
        {
            ranks.TryAdd(ids[i] ?? string.Empty, i);
        }

        return ranks;
    }

    private static ChannelItemResult Result(IEnumerable<ChannelItemInfo> items)
    {
        var list = items.ToList();
        return new ChannelItemResult { Items = list, TotalRecordCount = list.Count };
    }
}
