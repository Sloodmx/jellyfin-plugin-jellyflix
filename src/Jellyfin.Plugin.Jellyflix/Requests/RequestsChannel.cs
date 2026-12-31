using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Providers;
using MediaBrowser.Model.Channels;
using MediaBrowser.Model.Entities;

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

    private const int Pages = 3;

    // Folder id, Seerr list, English and French names.
    private static readonly (string Id, string Path, string English, string French)[] Lists =
    [
        ("trending", "discover/trending", "Trending", "Tendances"),
        ("movies", "discover/movies", "Popular Movies", "Films populaires"),
        ("shows", "discover/tv", "Popular Shows", "Séries populaires"),
        ("upcoming", "discover/movies/upcoming", "Upcoming Movies", "Films à venir")
    ];

    // Titles in the order of Seerr. Empty after a restart, until a list is read again.
    private readonly ConcurrentDictionary<string, int> _ranks = new(StringComparer.Ordinal);
    // Last answers of Seerr, for the page of the title.
    private readonly ConcurrentDictionary<(Guid User, string Title), SeerrClient.Outcome> _outcomes = new();
    // Titles that somebody requested, as of the last search.
    private readonly ConcurrentDictionary<string, bool> _requested = new(StringComparer.Ordinal);
    private readonly SeerrClient _seerr;
    private readonly IServerConfigurationManager _config;
    private readonly IUserManager _users;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestsChannel"/> class.
    /// </summary>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="config">Server configuration, for the language.</param>
    /// <param name="users">User manager.</param>
    public RequestsChannel(SeerrClient seerr, IServerConfigurationManager config, IUserManager users)
    {
        _seerr = seerr;
        _config = config;
        _users = users;
    }

    /// <inheritdoc />
    public string Name => IsFrench ? "Demandes" : "Requests";

    /// <inheritdoc />
    public string Description => IsFrench ? "Demandez un film ou une série." : "Request a movie or a series.";

    /// <inheritdoc />
    public string DataVersion => "1";

    /// <inheritdoc />
    public string HomePageUrl => string.Empty;

    /// <inheritdoc />
    public ChannelParentalRating ParentalRating => ChannelParentalRating.GeneralAudience;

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
        return folder >= 0 ? folder : id is not null && _ranks.TryGetValue(id, out var rank) ? rank : int.MaxValue;
    }

    /// <summary>
    /// Keeps the answer of Seerr.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="id">Id of the title.</param>
    /// <param name="outcome">The answer.</param>
    public void SetOutcome(Guid userId, string id, SeerrClient.Outcome outcome) => _outcomes[(userId, GetTitleKey(id))] = outcome;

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
    /// Gets why the last request of a title did not work.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="id">Id of the title.</param>
    /// <returns>The reason, or null.</returns>
    public string? GetProblem(Guid userId, string? id)
        => _outcomes.TryGetValue((userId, GetTitleKey(id ?? string.Empty)), out var outcome) ? Describe(outcome) : null;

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
            && _users.GetUserById(id) is { MaxParentalRatingScore: null };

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
        if (folder.Id is null)
        {
            return Result([]);
        }

        var titles = await _seerr.GetTitlesAsync(folder.Path, Pages, Language, cancellationToken).ConfigureAwait(false);
        return Result(titles.Select((title, index) => new ChannelItemInfo
        {
            Id = Rank(folder.Id + (title.IsSeries ? "|tv|" : "|movie|") + title.TmdbId.ToString(CultureInfo.InvariantCulture), index),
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

    private string Rank(string id, int index)
    {
        _ranks[id] = index;
        return id;
    }

    private static ChannelItemResult Result(IEnumerable<ChannelItemInfo> items)
    {
        var list = items.ToList();
        return new ChannelItemResult { Items = list, TotalRecordCount = list.Count };
    }
}
