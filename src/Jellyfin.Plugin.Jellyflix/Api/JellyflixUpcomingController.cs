using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Mime;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Net;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Upcoming (unaired) episodes for a series, for the signed-in user.
/// </summary>
[ApiController]
[Route("Jellyflix/Upcoming")]
[Authorize]
public class JellyflixUpcomingController : ControllerBase
{
    private const int MaxEpisodeRange = 1000;
    private readonly ILibraryManager _libraryManager;
    private readonly IAuthorizationContext _auth;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<JellyflixUpcomingController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixUpcomingController"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="auth">Authorization context used to resolve the signed-in user.</param>
    /// <param name="httpClientFactory">HTTP client factory for the TMDb fallback.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixUpcomingController(
        ILibraryManager libraryManager,
        IAuthorizationContext auth,
        IHttpClientFactory httpClientFactory,
        ILogger<JellyflixUpcomingController> logger)
    {
        _libraryManager = libraryManager;
        _auth = auth;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    /// <summary>
    /// Gets upcoming episodes for a series that Jellyfin's metadata providers
    /// created as virtual placeholders (for example TMDb's import of upcoming
    /// episodes), plus aired virtual episodes that are missing from the
    /// library. Returned even when the user has not enabled "show missing
    /// episodes" in Jellyfin. When a TMDb API key is configured and the series
    /// has a TMDb id, TMDb is also queried to fill gaps and merged with the
    /// local list (local data wins on conflicts).
    /// </summary>
    /// <param name="seriesId">Series id.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes as returned by JavaScript <c>getTimezoneOffset()</c> (UTC minus local), clamped to [-840, 840]. When set, today and local air dates are computed in the client timezone; otherwise the server timezone is used.</param>
    /// <returns>Upcoming and missing episodes, sorted by season and episode.</returns>
    [HttpGet("{seriesId:guid}")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<UpcomingEpisodeDto>>> GetUpcoming(
        [FromRoute] Guid seriesId,
        CancellationToken cancellationToken,
        [FromQuery] int? tzOffset = null)
    {
        Response.Headers.CacheControl = "private, no-cache";
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        var user = info.User;
        if (user is null)
        {
            return Forbid();
        }

        var series = _libraryManager.GetItemById<Series>(seriesId, user);
        if (series is null || !series.IsVisibleStandalone(user))
        {
            return Ok(Array.Empty<UpcomingEpisodeDto>());
        }

        return Ok(await CollectAsync(_libraryManager, _httpClientFactory, _logger, series, user, tzOffset, cancellationToken, true).ConfigureAwait(false));
    }

    /// <summary>
    /// Collects the episodes of <see cref="GetUpcoming"/>.
    /// </summary>
    /// <param name="library">Library manager.</param>
    /// <param name="http">HTTP client factory for TMDb.</param>
    /// <param name="logger">Logger.</param>
    /// <param name="series">A series the user can see.</param>
    /// <param name="user">User.</param>
    /// <param name="tzOffset">Client timezone offset in minutes, or null for the server timezone.</param>
    /// <param name="cancellationToken">Stops waiting; a TMDb request that started still fills the cache.</param>
    /// <param name="throwOnCancel">Whether to throw, rather than answer with what the library knows.</param>
    /// <returns>Upcoming and missing episodes, sorted by season and episode.</returns>
    internal static async Task<IReadOnlyList<UpcomingEpisodeDto>> CollectAsync(
        ILibraryManager library,
        IHttpClientFactory http,
        ILogger logger,
        Series series,
        User user,
        int? tzOffset,
        CancellationToken cancellationToken,
        bool throwOnCancel = false)
    {
        var query = new InternalItemsQuery(user)
        {
            AncestorWithPresentationUniqueKey = null,
            SeriesPresentationUniqueKey = series.GetPresentationUniqueKey(),
            IncludeItemTypes = [BaseItemKind.Episode],
            OrderBy =
            [
                (ItemSortBy.ParentIndexNumber, SortOrder.Ascending),
                (ItemSortBy.IndexNumber, SortOrder.Ascending)
            ],
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false
            }
        };

        string? tmdbId = null;
        if (series.TryGetProviderId(MediaBrowser.Model.Entities.MetadataProvider.Tmdb, out var rawTmdbId)
            && !string.IsNullOrWhiteSpace(rawTmdbId))
        {
            tmdbId = rawTmdbId!.Trim();
        }

        cancellationToken.ThrowIfCancellationRequested();
        var normalizedTzOffset = JellyflixCalendarController.NormalizeTzOffset(tzOffset);
        var today = JellyflixCalendarController.ResolveToday(DateTime.UtcNow, normalizedTzOffset);
        var episodes = library.GetItemList(query).OfType<Episode>();
        var presentEpisodes = CollectPresentEpisodes(episodes);
        var local = KeepSameNumbering(SelectUpcoming(episodes, tmdbId, today, normalizedTzOffset), presentEpisodes);

        var apiKey = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        if (apiKey.Length > 0 && tmdbId is not null)
        {
            try
            {
                var language = series.GetPreferredMetadataLanguage();
                if (string.IsNullOrWhiteSpace(language))
                {
                    language = "en-US";
                }

                var remote = await TmdbUpcomingService
                    .GetAsync(
                        http,
                        apiKey,
                        tmdbId,
                        language,
                        cancellationToken,
                        today: today,
                        presentEpisodes: presentEpisodes)
                    .ConfigureAwait(false);
                return MergeUpcoming(local, remote, tmdbId);
            }
            catch (OperationCanceledException) when (throwOnCancel && cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex) when (ex is HttpRequestException or IOException or JsonException or OperationCanceledException or InvalidOperationException)
            {
                logger.LogWarning(ex, "Jellyflix Upcoming: TMDb fallback unavailable");
            }
        }

        return local;
    }

    /// <summary>
    /// Drops the placeholders a metadata provider numbered 49, 50... in a series
    /// whose files are all sorted by year, or the other way round.
    /// </summary>
    /// <param name="items">Local virtual episodes.</param>
    /// <param name="presentEpisodes">Local episode numbers per season.</param>
    /// <returns>The episodes that follow the numbering of the files.</returns>
    internal static IReadOnlyList<UpcomingEpisodeDto> KeepSameNumbering(
        IReadOnlyList<UpcomingEpisodeDto> items,
        IReadOnlyDictionary<int, HashSet<int>> presentEpisodes)
    {
        var years = presentEpisodes.Keys.Where(n => n > 0).Select(TmdbUpcomingService.IsYear).Distinct().ToList();
        return years.Count != 1
            ? items
            : items.Where(e => e.ParentIndexNumber is not > 0 || TmdbUpcomingService.IsYear(e.ParentIndexNumber.Value) == years[0]).ToList();
    }

    /// <summary>
    /// Keeps virtual episodes with a premiere date and converts them into the
    /// small DTO consumed by the web client. Both unaired episodes and aired
    /// missing episodes are included; <see cref="UpcomingEpisodeDto.IsUpcoming"/>
    /// distinguishes them.
    /// </summary>
    /// <param name="episodes">Candidate episodes.</param>
    /// <param name="seriesTmdbId">TMDb series id to attach to every DTO, when known.</param>
    /// <param name="today">Optional local date override (tests).</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes.</param>
    /// <returns>Episodes sorted by season and episode number.</returns>
    internal static IReadOnlyList<UpcomingEpisodeDto> SelectUpcoming(
        IEnumerable<Episode> episodes,
        string? seriesTmdbId = null,
        DateTime? today = null,
        int? tzOffset = null)
    {
        ArgumentNullException.ThrowIfNull(episodes);
        var todayDate = (today ?? JellyflixCalendarController.ResolveToday(DateTime.UtcNow, tzOffset)).Date;
        return episodes
            .Where(e => string.IsNullOrEmpty(e.Path) && e.PremiereDate.HasValue)
            .OrderBy(e => e.ParentIndexNumber ?? int.MaxValue)
            .ThenBy(e => e.IndexNumber ?? int.MaxValue)
            .ThenBy(e => e.PremiereDate)
            .Select(e =>
            {
                var seasonId = e.SeasonId;
                if (seasonId == Guid.Empty)
                {
                    seasonId = e.FindSeasonId();
                }

                var seasonName = string.IsNullOrWhiteSpace(e.SeasonName) ? e.FindSeasonName() : e.SeasonName;
                var premiere = e.PremiereDate!.Value;
                var localDate = JellyflixCalendarController.ResolveClientDate(premiere, tzOffset);
                return new UpcomingEpisodeDto
                {
                    Id = e.Id.ToString("N", CultureInfo.InvariantCulture),
                    Name = e.Name ?? string.Empty,
                    IndexNumber = e.IndexNumber,
                    IndexNumberEnd = e.IndexNumberEnd,
                    ParentIndexNumber = e.ParentIndexNumber,
                    SeasonId = seasonId == Guid.Empty ? null : seasonId.ToString("N", CultureInfo.InvariantCulture),
                    SeasonName = seasonName,
                    PremiereDate = premiere,
                    AirDate = localDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    Overview = e.Overview ?? string.Empty,
                    IsUpcoming = e.IsUnaired || localDate >= todayDate,
                    SeriesTmdbId = seriesTmdbId
                };
            })
            .ToList();
    }

    /// <summary>
    /// Collects the episode numbers physically present in the library, per
    /// season, expanding multi-episode ranges.
    /// </summary>
    /// <param name="episodes">Local episodes.</param>
    /// <returns>Present episode numbers keyed by season number.</returns>
    internal static IReadOnlyDictionary<int, HashSet<int>> CollectPresentEpisodes(IEnumerable<Episode> episodes)
    {
        ArgumentNullException.ThrowIfNull(episodes);
        var map = new Dictionary<int, HashSet<int>>();
        foreach (var episode in episodes)
        {
            if (string.IsNullOrEmpty(episode.Path)
                || !episode.ParentIndexNumber.HasValue
                || !episode.IndexNumber.HasValue)
            {
                continue;
            }

            var season = episode.ParentIndexNumber.Value;
            if (!map.TryGetValue(season, out var numbers))
            {
                numbers = new HashSet<int>();
                map[season] = numbers;
            }

            var start = episode.IndexNumber.Value;
            if (start < 0)
            {
                continue;
            }

            var end = start;
            if (episode.IndexNumberEnd.HasValue && episode.IndexNumberEnd.Value >= start)
            {
                var maxEnd = Math.Min((long)start + MaxEpisodeRange - 1, int.MaxValue);
                end = (int)Math.Min(episode.IndexNumberEnd.Value, maxEnd);
            }

            for (long number = start; number <= end; number++)
            {
                numbers.Add((int)number);
            }
        }

        return map;
    }

    /// <summary>
    /// Merges local and TMDb episode lists, deduplicating by season/episode
    /// number and preferring local entries, then sorts by season and episode.
    /// </summary>
    /// <param name="local">Local virtual episodes.</param>
    /// <param name="remote">TMDb episodes.</param>
    /// <param name="seriesTmdbId">TMDb series id to attach to every DTO, when known.</param>
    /// <returns>The merged list.</returns>
    internal static IReadOnlyList<UpcomingEpisodeDto> MergeUpcoming(
        IEnumerable<UpcomingEpisodeDto> local,
        IEnumerable<UpcomingEpisodeDto> remote,
        string? seriesTmdbId = null)
    {
        ArgumentNullException.ThrowIfNull(local);
        ArgumentNullException.ThrowIfNull(remote);
        var merged = new List<UpcomingEpisodeDto>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in local.Concat(remote))
        {
            if (!string.IsNullOrWhiteSpace(seriesTmdbId))
            {
                item.SeriesTmdbId = seriesTmdbId;
            }

            var key = item.ParentIndexNumber.HasValue && item.IndexNumber.HasValue
                ? item.ParentIndexNumber.Value.ToString(CultureInfo.InvariantCulture)
                    + ":"
                    + item.IndexNumber.Value.ToString(CultureInfo.InvariantCulture)
                : "id:" + item.Id;
            if (seen.Add(key))
            {
                merged.Add(item);
            }
        }

        return merged
            .OrderBy(e => e.ParentIndexNumber ?? int.MaxValue)
            .ThenBy(e => e.IndexNumber ?? int.MaxValue)
            .ThenBy(e => e.PremiereDate)
            .ToList();
    }
}

/// <summary>
/// One upcoming episode, with only what the episode list needs.
/// </summary>
public class UpcomingEpisodeDto
{
    /// <summary>Gets or sets the item id.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Gets or sets the episode title (empty when metadata has none yet).</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Gets or sets the episode number in its season.</summary>
    public int? IndexNumber { get; set; }

    /// <summary>Gets or sets the last episode number for multi-episode entries.</summary>
    public int? IndexNumberEnd { get; set; }

    /// <summary>Gets or sets the season number.</summary>
    public int? ParentIndexNumber { get; set; }

    /// <summary>Gets or sets the season id.</summary>
    public string? SeasonId { get; set; }

    /// <summary>Gets or sets the season name.</summary>
    public string? SeasonName { get; set; }

    /// <summary>Gets or sets the air date.</summary>
    public DateTime? PremiereDate { get; set; }

    /// <summary>Gets or sets the calendar air date (yyyy-MM-dd), free of timezone shifts.</summary>
    public string? AirDate { get; set; }

    /// <summary>Gets or sets the synopsis, when metadata has one.</summary>
    public string Overview { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating that this is an unaired or today's episode, not an aired missing one.</summary>
    public bool IsUpcoming { get; set; } = true;

    /// <summary>Gets or sets the TMDb series id, when known.</summary>
    public string? SeriesTmdbId { get; set; }
}
