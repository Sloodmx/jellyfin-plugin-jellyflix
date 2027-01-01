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
using Jellyfin.Data;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Drawing;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Net;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Calendar of upcoming episodes and next-episode lookup for the signed-in user.
/// </summary>
[ApiController]
[Route("Jellyflix")]
[Authorize]
public class JellyflixCalendarController : ControllerBase
{
    private const int MaxCalendarDays = 14;
    private const int DefaultCalendarDays = 7;
    private const int MaxFollowedSeries = 60;
    private const int MaxRecentEpisodes = 300;
    private const int MaxRequests = 200;
    private const int MaxPosterBytes = 2 * 1024 * 1024;
    private const int MaxSeriesIds = 30;
    private const int MaxTmdbLookupsPerRequest = 12;
    private const int MaxConcurrentTmdbFetches = 4;
    private const int MinTzOffsetMinutes = -840;
    private const int MaxTzOffsetMinutes = 840;
    private static readonly TimeSpan TmdbRequestBudget = TimeSpan.FromSeconds(12);

    // Shorter for the whole library: the page asks again until everything is read.
    private static readonly TimeSpan TmdbLibraryBudget = TimeSpan.FromSeconds(4);

    // Shared by every request, to stay under TMDb's rate limit.
    private static readonly SemaphoreSlim TmdbGate = new(MaxConcurrentTmdbFetches, MaxConcurrentTmdbFetches);

    private readonly ILibraryManager _libraryManager;
    private readonly IAuthorizationContext _auth;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IImageProcessor _imageProcessor;
    private readonly IServerConfigurationManager _serverConfig;
    private readonly ILogger<JellyflixCalendarController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixCalendarController"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="auth">Authorization context used to resolve the signed-in user.</param>
    /// <param name="httpClientFactory">HTTP client factory for the TMDb fallback.</param>
    /// <param name="imageProcessor">Image processor used to compute primary image cache tags.</param>
    /// <param name="serverConfig">Server configuration: country and language of the releases.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixCalendarController(
        ILibraryManager libraryManager,
        IAuthorizationContext auth,
        IHttpClientFactory httpClientFactory,
        IImageProcessor imageProcessor,
        IServerConfigurationManager serverConfig,
        ILogger<JellyflixCalendarController> logger)
    {
        _libraryManager = libraryManager;
        _auth = auth;
        _httpClientFactory = httpClientFactory;
        _imageProcessor = imageProcessor;
        _serverConfig = serverConfig;
        _logger = logger;
    }

    /// <summary>
    /// Gets upcoming episodes whose local premiere date falls in the requested
    /// date window. The default window starts on the Monday of the current week
    /// and spans 7 days. <c>filter=all</c> includes every series visible to the
    /// user, plus the movies and popular series TMDb announces for the window even
    /// when they are not in the library, and the titles in <c>requests</c> (not
    /// for accounts with parental controls); <c>filter=following</c> (the default)
    /// limits episodes to favorite series and series the user has been watching.
    /// Both fill gaps from TMDb when configured.
    /// <c>library</c>, when set, restricts the feed to the series of that library;
    /// for a movie library, to movies.
    /// </summary>
    /// <param name="start">Window start as <c>yyyy-MM-dd</c>; defaults to the Monday of the current week.</param>
    /// <param name="days">Number of days, clamped between 1 and 14; defaults to 7.</param>
    /// <param name="filter"><c>following</c> (default) or <c>all</c>.</param>
    /// <param name="library">Optional library (collection folder) id to restrict events to.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes as returned by JavaScript <c>getTimezoneOffset()</c> (UTC minus local), clamped to [-840, 840]. When set, calendar dates and today are computed in the client timezone; otherwise the server timezone is used.</param>
    /// <param name="requests">Titles the user has requested, as <c>movie:123,tv:456</c> with TMDb ids; used with <c>filter=all</c>.</param>
    /// <param name="popular">False to leave out the releases only TMDb announces, when Radarr and Sonarr say what is coming.</param>
    /// <param name="titles">Titles Radarr or Sonarr announce that are not in the library, in the format of <c>requests</c>: described in <c>Titles</c>, without events.</param>
    /// <param name="items">Library ids of the ones that are, separated by commas.</param>
    /// <returns>Calendar events by date, the library first. Partial while TMDb is still being read: ask again for the rest.</returns>
    [HttpGet("Calendar")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<CalendarDto>> GetCalendar(
        [FromQuery] string? start,
        [FromQuery] string? days,
        [FromQuery] string? filter,
        [FromQuery] string? library,
        CancellationToken cancellationToken,
        [FromQuery] int? tzOffset = null,
        [FromQuery] string? requests = null,
        [FromQuery] bool popular = true,
        [FromQuery] string? titles = null,
        [FromQuery] string? items = null)
    {
        Response.Headers.CacheControl = "private, no-cache";
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        var user = info.User;
        if (user is null)
        {
            return Forbid();
        }

        var normalizedTzOffset = NormalizeTzOffset(tzOffset);
        var today = ResolveToday(DateTime.UtcNow, normalizedTzOffset);
        if (!TryParseCalendarStart(start, today, out var windowStart))
        {
            return BadRequest("Invalid start date. Expected yyyy-MM-dd.");
        }

        if (!TryParseLibraryFilter(library, out var libraryId))
        {
            return BadRequest("Invalid library id. Expected a GUID.");
        }

        var dayCount = ParseCalendarDays(days);
        var filterMode = ParseCalendarFilter(filter);
        var allSeries = filterMode == "all";
        var apiKey = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        var followed = filterMode == "following" || (allSeries && apiKey.Length > 0) ? GetFollowedSeries(user) : [];
        var wholeLibrary = allSeries && apiKey.Length > 0 ? GetLibrarySeries(user) : [];
        var allowedIds = allSeries ? null : followed.Select(s => s.Id).ToHashSet();
        var remoteSource = apiKey.Length > 0 ? followed : [];
        if (allSeries)
        {
            // Followed series first: they are the ones to have when time runs out.
            // Ended ones have nothing left to announce.
            remoteSource = remoteSource
                .Concat(wholeLibrary.Where(s => s.Status != SeriesStatus.Ended))
                .DistinctBy(s => s.Id)
                .ToList();
        }

        using var budget = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        budget.CancelAfter(allSeries ? TmdbLibraryBudget : TmdbRequestBudget);
        var partial = false;
        TmdbReleasesService.Releases? releases = null;
        var requested = allSeries ? ParseRequests(requests) : [];
        var region = _serverConfig.Configuration.MetadataCountryCode;
        var requestedMovies = new List<TmdbReleasesService.Title>();
        var requestedShows = new List<TmdbReleasesService.Title>();

        // An upcoming movie is in no library yet: a movie library stands for all of them.
        var moviesOnly = libraryId.HasValue;
        var outsideAllowed = allSeries && !IsRestricted(user)
            && (!libraryId.HasValue || _libraryManager.GetItemById(libraryId.Value) is ICollectionFolder { CollectionType: null or CollectionType.movies });
        var outside = outsideAllowed && apiKey.Length > 0;
        var announced = outsideAllowed ? ParseRequests(titles).Where(t => t.Movie || !moviesOnly).ToList() : [];
        var described = new Dictionary<(bool Movie, string TmdbId), TmdbReleasesService.Title>();
        if (outside)
        {
            var lookups = requested
                .Union(announced)
                .Where(r => r.Movie || !moviesOnly)
                .Select(r => (Id: r, Title: TmdbReleasesService.GetTitleAsync(
                    _httpClientFactory,
                    apiKey,
                    r.TmdbId,
                    r.Movie,
                    region,
                    _serverConfig.Configuration.PreferredMetadataLanguage)))
                .ToList();
            try
            {
                if (popular)
                {
                    releases = await TmdbReleasesService.GetAsync(
                        _httpClientFactory,
                        apiKey,
                        windowStart,
                        dayCount,
                        region,
                        _serverConfig.Configuration.PreferredMetadataLanguage,
                        budget.Token).ConfigureAwait(false);
                }

                await Task.WhenAll(lookups.Select(l => l.Title)).WaitAsync(budget.Token).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                partial = true;
            }

            foreach (var (id, lookup) in lookups)
            {
                if (lookup.IsCompletedSuccessfully && await lookup.ConfigureAwait(false) is { } title)
                {
                    described[id] = title;
                    if (requested.Contains(id))
                    {
                        (id.Movie ? requestedMovies : requestedShows).Add(title);
                    }
                }
            }
        }

        var events = new List<CalendarEpisodeDto>();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        var seriesCache = new Dictionary<Guid, Series?>();
        var tagCache = new Dictionary<Guid, string?>();

        // Local virtual episodes across visible libraries. The query uses the
        // user context (library access restrictions) and IsVirtualItem so it
        // does not depend on the user's DisplayMissingEpisodes preference; the
        // empty path check identifies the virtual placeholders exactly.
        foreach (var episode in GetLocalVirtualEpisodes(user))
        {
            var premiere = episode.PremiereDate;
            if (!premiere.HasValue)
            {
                continue;
            }

            var localDate = ResolveClientDate(premiere.Value, normalizedTzOffset);
            if (!IsCalendarDateInWindow(localDate, windowStart, dayCount))
            {
                continue;
            }

            var seriesId = episode.SeriesId;
            if (seriesId == Guid.Empty)
            {
                continue;
            }

            if (allowedIds is not null && !allowedIds.Contains(seriesId))
            {
                continue;
            }

            if (!episode.IsUnaired && localDate < today.Date)
            {
                continue;
            }

            var series = ResolveSeries(user, seriesId, seriesCache);
            if (series is null)
            {
                continue;
            }

            if (libraryId.HasValue && !IsInLibrary(series, libraryId.Value))
            {
                continue;
            }

            var key = CalendarKey(series.Id.ToString("N", CultureInfo.InvariantCulture), episode.ParentIndexNumber, episode.IndexNumber);
            if (!keys.Add(key))
            {
                continue;
            }

            events.Add(new CalendarEpisodeDto
            {
                Date = localDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                SeriesId = series.Id.ToString("N", CultureInfo.InvariantCulture),
                SeriesName = series.Name ?? string.Empty,
                SeriesPrimaryImageTag = GetPrimaryImageTag(series, tagCache),
                SeasonNumber = episode.ParentIndexNumber,
                EpisodeNumber = episode.IndexNumber,
                EpisodeName = episode.Name ?? string.Empty,
                Overview = episode.Overview ?? string.Empty,
                IsMissing = false,
                TmdbId = GetTmdbId(series)
            });
        }

        if (apiKey.Length > 0)
        {
            var targets = new List<(string TmdbId, string Language, Series? Series, TmdbReleasesService.Show? Show)>();
            foreach (var series in remoteSource)
            {
                cancellationToken.ThrowIfCancellationRequested();
                if (GetTmdbId(series) is not { } tmdbId || (libraryId.HasValue && !IsInLibrary(series, libraryId.Value)))
                {
                    continue;
                }

                targets.Add((tmdbId, LanguageOr(series.GetPreferredMetadataLanguage()), series, null));
            }

            if (outside)
            {
                // Ended series included: one that is back is still in the library.
                var owned = wholeLibrary.Concat(followed).Select(GetTmdbId).ToHashSet(StringComparer.Ordinal);
                targets.AddRange(requestedShows
                    .Select(show => new TmdbReleasesService.Show(show.TmdbId, show.Name, show.Poster))
                    .Concat(moviesOnly ? [] : releases?.Shows ?? [])
                    .DistinctBy(show => show.TmdbId)
                    .Where(show => !owned.Contains(show.TmdbId))
                    .Select(show => (show.TmdbId, LanguageOr(_serverConfig.Configuration.PreferredMetadataLanguage), (Series?)null, (TmdbReleasesService.Show?)show)));
                var movies = requestedMovies
                    .SelectMany(movie => TmdbReleasesService.ReleasesOf(movie, region, windowStart, dayCount))
                    .Concat(releases?.Movies ?? [])
                    .DistinctBy(movie => (movie.TmdbId, movie.Home))
                    .ToList();
                AddMovies(user, movies, events, tagCache);
            }

            var (remoteResults, late) = await FetchTmdbUpcomingBoundedAsync(
                targets.Select(t => (t.TmdbId, t.Language)).ToList(),
                apiKey,
                today,
                "Calendar",
                budget.Token,
                cancellationToken).ConfigureAwait(false);
            partial |= late;

            for (var i = 0; i < targets.Count; i++)
            {
                var (tmdbId, _, series, show) = targets[i];
                var seriesIdText = series?.Id.ToString("N", CultureInfo.InvariantCulture) ?? string.Empty;
                foreach (var dto in remoteResults[i] ?? [])
                {
                    if (!dto.IsUpcoming || !IsIsoDateInWindow(dto.AirDate, windowStart, dayCount))
                    {
                        continue;
                    }

                    var key = CalendarKey(series is null ? "tmdb" + tmdbId : seriesIdText, dto.ParentIndexNumber, dto.IndexNumber);
                    if (!keys.Add(key))
                    {
                        continue;
                    }

                    events.Add(new CalendarEpisodeDto
                    {
                        Date = dto.AirDate!,
                        SeriesId = seriesIdText,
                        SeriesName = series?.Name ?? show?.Title ?? string.Empty,
                        SeriesPrimaryImageTag = series is null ? null : GetPrimaryImageTag(series, tagCache),
                        Poster = show?.Poster,
                        SeasonNumber = dto.ParentIndexNumber,
                        EpisodeNumber = dto.IndexNumber,
                        EpisodeName = dto.Name ?? string.Empty,
                        Overview = dto.Overview ?? string.Empty,
                        IsMissing = false,
                        TmdbId = tmdbId
                    });
                }
            }
        }

        foreach (var item in events)
        {
            item.Requested = item.TmdbId is { } id && requested.Contains((item.Type == "movie", id));
        }

        var ordered = events
            .OrderBy(e => e.Date, StringComparer.Ordinal)
            .ThenBy(e => e.SeriesId.Length == 0 && !e.Requested)
            .ThenBy(e => e.SeriesName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(e => e.SeasonNumber ?? int.MaxValue)
            .ThenBy(e => e.EpisodeNumber ?? int.MaxValue)
            .ThenBy(e => e.SeriesId, StringComparer.Ordinal)
            .ToList();
        var infos = DescribeItems(user, items, libraryId, tagCache);
        infos.AddRange(announced.Select(id => new CalendarTitleDto
        {
            Key = (id.Movie ? "movie:" : "tv:") + id.TmdbId,
            Name = described.GetValueOrDefault(id)?.Name,
            Poster = described.GetValueOrDefault(id)?.Poster
        }));
        return Ok(new CalendarDto
        {
            Items = ordered,
            Partial = partial,
            Titles = infos,
            Outside = outsideAllowed && !moviesOnly
        });
    }

    /// <summary>
    /// Gets the poster of a calendar title that is not in the library, through this
    /// server so browsers never contact TMDb. Only posters named in a calendar
    /// answer are served.
    /// </summary>
    /// <param name="file">Poster file name.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The image.</returns>
    [HttpGet("CalendarPoster/{file}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetPoster([FromRoute] string file, CancellationToken cancellationToken)
    {
        if (!TmdbReleasesService.IsKnownPoster(file))
        {
            return NotFound();
        }

        try
        {
            using var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            client.MaxResponseContentBufferSize = MaxPosterBytes;
            var bytes = await client.GetByteArrayAsync(new Uri("https://image.tmdb.org/t/p/w185/" + file), cancellationToken).ConfigureAwait(false);
            Response.Headers.CacheControl = "public, max-age=604800, immutable";
            Response.Headers.XContentTypeOptions = "nosniff";
            return File(bytes, file.EndsWith(".png", StringComparison.Ordinal) ? "image/png" : "image/jpeg");
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return NotFound();
        }
    }

    /// <summary>
    /// Gets the next upcoming episode for each requested series. Local virtual
    /// episodes are checked first; when none exist and TMDb is configured, TMDb
    /// is queried (at most 12 series per request).
    /// </summary>
    /// <param name="ids">Comma-separated series ids; at most 30 are considered.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes as returned by JavaScript <c>getTimezoneOffset()</c> (UTC minus local), clamped to [-840, 840]. When set, today and local air dates are computed in the client timezone; otherwise the server timezone is used.</param>
    /// <returns>One entry per series that has an upcoming episode.</returns>
    [HttpGet("NextEpisodes")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<NextEpisodeDto>>> GetNextEpisodes(
        [FromQuery] string? ids,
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

        var seriesIds = ParseSeriesIds(ids);
        if (seriesIds.Count == 0)
        {
            return Ok(Array.Empty<NextEpisodeDto>());
        }

        var seriesList = new List<Series>(seriesIds.Count);
        foreach (var id in seriesIds)
        {
            var series = _libraryManager.GetItemById<Series>(id, user);
            if (series is not null && series.IsVisibleStandalone(user))
            {
                seriesList.Add(series);
            }
        }

        if (seriesList.Count == 0)
        {
            return Ok(Array.Empty<NextEpisodeDto>());
        }

        var normalizedTzOffset = NormalizeTzOffset(tzOffset);
        var today = ResolveToday(DateTime.UtcNow, normalizedTzOffset);
        var apiKey = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        var tmdbLookups = 0;
        var nextBySeries = new UpcomingEpisodeDto?[seriesList.Count];
        var tmdbTargets = new List<(int Index, string TmdbId, string Language)>();
        for (var i = 0; i < seriesList.Count; i++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var series = seriesList[i];
            var tmdbId = GetTmdbId(series);
            var episodes = GetSeriesEpisodes(series, user);
            var next = SelectNextLocalEpisode(episodes, tmdbId, today, normalizedTzOffset);
            if (next is null && apiKey.Length > 0 && tmdbId is not null && tmdbLookups < MaxTmdbLookupsPerRequest)
            {
                tmdbLookups++;
                var language = series.GetPreferredMetadataLanguage();
                if (string.IsNullOrWhiteSpace(language))
                {
                    language = "en-US";
                }

                tmdbTargets.Add((i, tmdbId, language));
            }

            nextBySeries[i] = next;
        }

        if (tmdbTargets.Count > 0)
        {
            using var budget = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            budget.CancelAfter(TmdbRequestBudget);
            var (remoteResults, _) = await FetchTmdbUpcomingBoundedAsync(
                tmdbTargets.Select(t => (TmdbId: t.TmdbId, Language: t.Language)).ToList(),
                apiKey,
                today,
                "NextEpisodes",
                budget.Token,
                cancellationToken).ConfigureAwait(false);
            for (var i = 0; i < tmdbTargets.Count; i++)
            {
                var remote = remoteResults[i];
                if (remote is null)
                {
                    continue;
                }

                var remoteNext = SelectNextUpcoming(remote, today);
                if (remoteNext is not null)
                {
                    nextBySeries[tmdbTargets[i].Index] = remoteNext;
                }
            }
        }

        var result = new List<NextEpisodeDto>();
        for (var i = 0; i < seriesList.Count; i++)
        {
            var next = nextBySeries[i];
            if (next is null || string.IsNullOrWhiteSpace(next.AirDate))
            {
                continue;
            }

            result.Add(new NextEpisodeDto
            {
                SeriesId = seriesList[i].Id.ToString("N", CultureInfo.InvariantCulture),
                Date = next.AirDate!,
                SeasonNumber = next.ParentIndexNumber,
                EpisodeNumber = next.IndexNumber,
                EpisodeName = next.Name ?? string.Empty,
                IsMissing = false
            });
        }

        var ordered = result
            .OrderBy(e => e.Date, StringComparer.Ordinal)
            .ThenBy(e => e.SeriesId, StringComparer.Ordinal)
            .ToList();
        return Ok(ordered);
    }

    /// <summary>
    /// Clamps an optional client timezone offset, in minutes as returned by
    /// JavaScript <c>getTimezoneOffset()</c> (UTC minus local), to [-840, 840].
    /// </summary>
    /// <param name="tzOffset">Optional raw offset.</param>
    /// <returns>The clamped offset, or <see langword="null"/> when absent.</returns>
    internal static int? NormalizeTzOffset(int? tzOffset)
        => tzOffset.HasValue ? Math.Clamp(tzOffset.Value, MinTzOffsetMinutes, MaxTzOffsetMinutes) : null;

    /// <summary>
    /// Resolves today's date for a client. Without a timezone offset the server
    /// local date is used for compatibility. With <paramref name="tzOffset"/>
    /// (JavaScript <c>getTimezoneOffset()</c>, UTC minus local, in minutes) the
    /// client local time is <c>UTC - offset</c>.
    /// </summary>
    /// <param name="utcNow">Current UTC instant.</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes.</param>
    /// <returns>The local calendar date.</returns>
    internal static DateTime ResolveToday(DateTime utcNow, int? tzOffset)
    {
        var normalized = NormalizeTzOffset(tzOffset);
        if (!normalized.HasValue)
        {
            return utcNow.ToLocalTime().Date;
        }

        return utcNow.AddMinutes(-normalized.Value).Date;
    }

    /// <summary>
    /// Converts an episode premiere instant to the client's calendar date.
    /// Without a timezone offset the server local timezone is used. With
    /// <paramref name="tzOffset"/> (JavaScript <c>getTimezoneOffset()</c>, UTC
    /// minus local, in minutes) the UTC instant is shifted by <c>-offset</c>.
    /// Unspecified values are treated as UTC, matching <see cref="DateTime.ToLocalTime"/>.
    /// </summary>
    /// <param name="premiereDate">Episode premiere date/time.</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes.</param>
    /// <returns>The calendar date.</returns>
    internal static DateTime ResolveClientDate(DateTime premiereDate, int? tzOffset)
    {
        var normalized = NormalizeTzOffset(tzOffset);
        if (!normalized.HasValue)
        {
            return premiereDate.ToLocalTime().Date;
        }

        var utc = premiereDate.Kind switch
        {
            DateTimeKind.Utc => premiereDate,
            DateTimeKind.Local => premiereDate.ToUniversalTime(),
            _ => DateTime.SpecifyKind(premiereDate, DateTimeKind.Utc)
        };
        return utc.AddMinutes(-normalized.Value).Date;
    }

    /// <summary>
    /// Gets the Monday of the week containing <paramref name="date"/>.
    /// </summary>
    /// <param name="date">Any date in the week.</param>
    /// <returns>The local date of that week's Monday.</returns>
    internal static DateTime StartOfWeekMonday(DateTime date)
    {
        var day = date.Date;
        var offset = ((int)day.DayOfWeek + 6) % 7;
        return day.AddDays(-offset);
    }

    /// <summary>
    /// Parses the calendar <c>start</c> query parameter. Blank values default
    /// to the Monday of the current week.
    /// </summary>
    /// <param name="raw">Raw query parameter.</param>
    /// <param name="today">Today's local date.</param>
    /// <param name="start">Parsed window start.</param>
    /// <returns><see langword="true"/> when the value is valid or blank.</returns>
    internal static bool TryParseCalendarStart(string? raw, DateTime today, out DateTime start)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            start = StartOfWeekMonday(today);
            return true;
        }

        if (DateTime.TryParseExact(
            raw.Trim(),
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var parsed))
        {
            start = parsed.Date;
            return true;
        }

        start = default;
        return false;
    }

    /// <summary>
    /// Parses the calendar <c>days</c> query parameter, clamping it between 1
    /// and 14 and defaulting to 7 when absent or invalid.
    /// </summary>
    /// <param name="raw">Raw query parameter.</param>
    /// <returns>The number of days in the window.</returns>
    internal static int ParseCalendarDays(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)
            || !int.TryParse(raw.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var value))
        {
            return DefaultCalendarDays;
        }

        return Math.Clamp(value, 1, MaxCalendarDays);
    }

    /// <summary>
    /// Parses the calendar <c>filter</c> query parameter into one of
    /// <c>following</c> or <c>all</c>. Unknown values default
    /// to <c>following</c>.
    /// </summary>
    /// <param name="raw">Raw query parameter.</param>
    /// <returns>The normalized filter mode.</returns>
    internal static string ParseCalendarFilter(string? raw)
    {
        var value = (raw ?? string.Empty).Trim();
        if (string.Equals(value, "all", StringComparison.OrdinalIgnoreCase))
        {
            return "all";
        }

        return "following";
    }

    /// <summary>
    /// Parses the optional calendar <c>library</c> query parameter.
    /// </summary>
    /// <param name="raw">Raw query parameter.</param>
    /// <param name="libraryId">Parsed library id, or <see langword="null"/> when absent or blank.</param>
    /// <returns><see langword="true"/> when the value is absent, blank or a valid non-empty GUID.</returns>
    internal static bool TryParseLibraryFilter(string? raw, out Guid? libraryId)
    {
        libraryId = null;
        if (string.IsNullOrWhiteSpace(raw))
        {
            return true;
        }

        if (Guid.TryParse(raw.Trim(), out var parsed) && parsed != Guid.Empty)
        {
            libraryId = parsed;
            return true;
        }

        return false;
    }

    /// <summary>
    /// Parses the calendar <c>filter</c> query parameter. Only <c>all</c>
    /// selects the all-series view; every other value defaults to following.
    /// </summary>
    /// <param name="raw">Raw query parameter.</param>
    /// <returns><see langword="true"/> for the <c>all</c> filter.</returns>
    internal static bool IsAllFilter(string? raw)
        => ParseCalendarFilter(raw) == "all";

    /// <summary>
    /// Checks whether a local date falls in the half-open window
    /// <c>[start, start + days)</c>.
    /// </summary>
    /// <param name="localDate">Event local date.</param>
    /// <param name="start">Window start date.</param>
    /// <param name="days">Number of days.</param>
    /// <returns><see langword="true"/> when the date is inside the window.</returns>
    internal static bool IsCalendarDateInWindow(DateTime localDate, DateTime start, int days)
    {
        if (days <= 0)
        {
            return false;
        }

        var date = localDate.Date;
        var first = start.Date;
        if (date < first)
        {
            return false;
        }

        // Avoid first.AddDays(days) which overflows near DateTime.MaxValue.
        return (date - first).TotalDays < days;
    }

    /// <summary>
    /// Checks whether an ISO calendar date string (<c>yyyy-MM-dd</c>) falls in
    /// the half-open window <c>[start, start + days)</c>.
    /// </summary>
    /// <param name="isoDate">ISO date string.</param>
    /// <param name="start">Window start date.</param>
    /// <param name="days">Number of days.</param>
    /// <returns><see langword="true"/> when the date is valid and inside the window.</returns>
    internal static bool IsIsoDateInWindow(string? isoDate, DateTime start, int days)
    {
        if (string.IsNullOrWhiteSpace(isoDate)
            || !DateTime.TryParseExact(
                isoDate.Trim(),
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var parsed))
        {
            return false;
        }

        return IsCalendarDateInWindow(parsed, start, days);
    }

    /// <summary>
    /// Builds the deduplication key for a calendar event.
    /// </summary>
    /// <param name="seriesId">Series id.</param>
    /// <param name="seasonNumber">Season number.</param>
    /// <param name="episodeNumber">Episode number.</param>
    /// <returns>The deduplication key.</returns>
    internal static string CalendarKey(string? seriesId, int? seasonNumber, int? episodeNumber)
        => (seriesId ?? string.Empty)
            + ":"
            + (seasonNumber.HasValue ? seasonNumber.Value.ToString(CultureInfo.InvariantCulture) : string.Empty)
            + ":"
            + (episodeNumber.HasValue ? episodeNumber.Value.ToString(CultureInfo.InvariantCulture) : string.Empty);

    /// <summary>
    /// Parses the comma-separated series ids of the next-episode endpoint,
    /// ignoring invalid or duplicate ids and keeping at most 30.
    /// </summary>
    /// <param name="raw">Raw query parameter.</param>
    /// <returns>Valid distinct series ids in request order.</returns>
    internal static IReadOnlyList<Guid> ParseSeriesIds(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return Array.Empty<Guid>();
        }

        var ids = new List<Guid>();
        var seen = new HashSet<Guid>();
        foreach (var part in raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (ids.Count >= MaxSeriesIds)
            {
                break;
            }

            if (Guid.TryParse(part, out var id) && id != Guid.Empty && seen.Add(id))
            {
                ids.Add(id);
            }
        }

        return ids;
    }

    /// <summary>
    /// Selects the soonest upcoming local virtual episode for a series.
    /// </summary>
    /// <param name="episodes">Candidate local episodes.</param>
    /// <param name="seriesTmdbId">TMDb series id to attach, when known.</param>
    /// <param name="today">Today's local date.</param>
    /// <param name="tzOffset">Optional client timezone offset in minutes.</param>
    /// <returns>The next episode, or <see langword="null"/> when none is upcoming.</returns>
    internal static UpcomingEpisodeDto? SelectNextLocalEpisode(
        IEnumerable<Episode> episodes,
        string? seriesTmdbId,
        DateTime today,
        int? tzOffset = null)
        => SelectNextUpcoming(
            JellyflixUpcomingController.SelectUpcoming(episodes, seriesTmdbId, today, tzOffset),
            today);

    /// <summary>
    /// Selects the soonest upcoming episode on or after <paramref name="today"/>,
    /// breaking ties by season and episode number.
    /// </summary>
    /// <param name="episodes">Candidate episodes.</param>
    /// <param name="today">Today's local date.</param>
    /// <returns>The next episode, or <see langword="null"/> when none is upcoming.</returns>
    internal static UpcomingEpisodeDto? SelectNextUpcoming(
        IEnumerable<UpcomingEpisodeDto> episodes,
        DateTime today)
    {
        ArgumentNullException.ThrowIfNull(episodes);
        var todayIso = today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return episodes
            .Where(e => e.IsUpcoming
                && !string.IsNullOrWhiteSpace(e.AirDate)
                && string.CompareOrdinal(e.AirDate, todayIso) >= 0)
            .OrderBy(e => e.AirDate, StringComparer.Ordinal)
            .ThenBy(e => e.ParentIndexNumber ?? int.MaxValue)
            .ThenBy(e => e.IndexNumber ?? int.MaxValue)
            .ThenBy(e => e.PremiereDate)
            .FirstOrDefault();
    }

    internal static string? GetTmdbId(BaseItem item)
        => item.TryGetProviderId(MediaBrowser.Model.Entities.MetadataProvider.Tmdb, out var tmdbId)
            && !string.IsNullOrWhiteSpace(tmdbId)
            ? tmdbId!.Trim()
            : null;

    private IReadOnlyList<Episode> GetLocalVirtualEpisodes(User user)
    {
        var query = new InternalItemsQuery(user)
        {
            IncludeItemTypes = [BaseItemKind.Episode],
            Recursive = true,
            IsVirtualItem = true,
            OrderBy =
            [
                (ItemSortBy.PremiereDate, SortOrder.Ascending),
                (ItemSortBy.ParentIndexNumber, SortOrder.Ascending),
                (ItemSortBy.IndexNumber, SortOrder.Ascending)
            ],
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false
            }
        };
        return _libraryManager.GetItemList(query)
            .OfType<Episode>()
            .Where(e => string.IsNullOrEmpty(e.Path) && e.PremiereDate.HasValue)
            .ToList();
    }

    private IReadOnlyList<Episode> GetSeriesEpisodes(Series series, User user)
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
        return _libraryManager.GetItemList(query).OfType<Episode>().ToList();
    }

    private List<Series> GetFollowedSeries(User user)
    {
        var ids = new List<Guid>();
        var seen = new HashSet<Guid>();

        var favorites = _libraryManager.GetItemList(new InternalItemsQuery(user)
        {
            IncludeItemTypes = [BaseItemKind.Series],
            IsFavorite = true,
            Recursive = true,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false
            }
        });
        foreach (var item in favorites)
        {
            if (item.Id != Guid.Empty && seen.Add(item.Id))
            {
                ids.Add(item.Id);
            }
        }

        var resumable = _libraryManager.GetItemList(new InternalItemsQuery(user)
        {
            IncludeItemTypes = [BaseItemKind.Episode],
            IsResumable = true,
            Recursive = true,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false
            }
        });
        foreach (var episode in resumable.OfType<Episode>())
        {
            var seriesId = episode.SeriesId;
            if (seriesId != Guid.Empty && seen.Add(seriesId))
            {
                ids.Add(seriesId);
            }
        }

        // Between two episodes nothing is resumable: the last ones watched count too.
        var watched = _libraryManager.GetItemList(new InternalItemsQuery(user)
        {
            IncludeItemTypes = [BaseItemKind.Episode],
            IsPlayed = true,
            Recursive = true,
            OrderBy = [(ItemSortBy.DatePlayed, SortOrder.Descending)],
            Limit = MaxRecentEpisodes,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false
            }
        });
        foreach (var episode in watched.OfType<Episode>())
        {
            if (episode.SeriesId != Guid.Empty && seen.Add(episode.SeriesId))
            {
                ids.Add(episode.SeriesId);
            }
        }

        var followed = new List<Series>();
        foreach (var id in ids)
        {
            if (followed.Count >= MaxFollowedSeries)
            {
                break;
            }

            var series = _libraryManager.GetItemById<Series>(id, user);
            if (series is not null && series.IsVisibleStandalone(user))
            {
                followed.Add(series);
            }
        }

        return followed;
    }

    /// <summary>
    /// Whether the account has parental controls. TMDb titles outside the library
    /// have no rating Jellyfin could check, so such accounts only see the library.
    /// </summary>
    private static bool IsRestricted(User user)
        => user.MaxParentalRatingScore.HasValue
            || user.GetPreference(PreferenceKind.BlockedTags).Length > 0
            || user.GetPreference(PreferenceKind.AllowedTags).Length > 0
            || user.GetPreference(PreferenceKind.BlockUnratedItems).Length > 0;

    /// <summary>
    /// Reads the requested titles of a calendar query. Anything malformed is ignored.
    /// </summary>
    /// <param name="value"><c>movie:123,tv:456</c>.</param>
    /// <returns>At most 200 titles.</returns>
    internal static HashSet<(bool Movie, string TmdbId)> ParseRequests(string? value)
        => (value ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(entry => entry.Split(':'))
            .Where(part => part.Length == 2
                && part[0] is "movie" or "tv"
                && part[1].Length is > 0 and < 10
                && part[1].All(char.IsAsciiDigit))
            .Select(part => (part[0] == "movie", part[1]))
            .Distinct()
            .Take(MaxRequests)
            .ToHashSet();

    /// <summary>
    /// Describes the library titles of a calendar query that the user may see,
    /// within the chosen library.
    /// </summary>
    private List<CalendarTitleDto> DescribeItems(User user, string? items, Guid? libraryId, Dictionary<Guid, string?> tagCache)
    {
        var list = new List<CalendarTitleDto>();
        foreach (var entry in (items ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries).Distinct().Take(MaxRequests))
        {
            if (Guid.TryParse(entry, out var id)
                && _libraryManager.GetItemById<BaseItem>(id, user) is { } item
                && item is Series or MediaBrowser.Controller.Entities.Movies.Movie
                && item.IsVisibleStandalone(user)
                && (!libraryId.HasValue || IsInLibrary(item, libraryId.Value)))
            {
                list.Add(new CalendarTitleDto
                {
                    Key = "item:" + id.ToString("N", CultureInfo.InvariantCulture),
                    Name = item.Name,
                    ImageTag = GetPrimaryImageTag(item, tagCache),
                    TmdbId = GetTmdbId(item)
                });
            }
        }

        return list;
    }

    internal static string LanguageOr(string? language)
        => string.IsNullOrWhiteSpace(language) ? "en-US" : language;

    private List<Series> GetLibrarySeries(User user)
        => _libraryManager.GetItemList(new InternalItemsQuery(user)
        {
            IncludeItemTypes = [BaseItemKind.Series],
            Recursive = true,
            HasTmdbId = true,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false,
                Fields = [ItemFields.ProviderIds]
            }
        }).OfType<Series>().ToList();

    private void AddMovies(
        User user,
        IReadOnlyList<TmdbReleasesService.MovieRelease> movies,
        List<CalendarEpisodeDto> events,
        Dictionary<Guid, string?> tagCache)
    {
        if (movies.Count == 0)
        {
            return;
        }

        var wanted = movies.Select(m => m.TmdbId).ToHashSet(StringComparer.Ordinal);
        var owned = new Dictionary<string, BaseItem>(StringComparer.Ordinal);
        foreach (var item in _libraryManager.GetItemList(new InternalItemsQuery(user)
        {
            IncludeItemTypes = [BaseItemKind.Movie],
            Recursive = true,
            HasTmdbId = true,
            IsVirtualItem = false,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false,
                Fields = [ItemFields.ProviderIds]
            }
        }))
        {
            if (GetTmdbId(item) is { } id && wanted.Contains(id))
            {
                owned.TryAdd(id, item);
            }
        }

        foreach (var movie in movies)
        {
            owned.TryGetValue(movie.TmdbId, out var item);
            events.Add(new CalendarEpisodeDto
            {
                Type = "movie",
                Release = movie.Home ? "home" : "cinema",
                Date = movie.Date,
                SeriesId = item?.Id.ToString("N", CultureInfo.InvariantCulture) ?? string.Empty,
                SeriesName = item?.Name ?? movie.Title,
                SeriesPrimaryImageTag = item is null ? null : GetPrimaryImageTag(item, tagCache),
                Poster = item is null ? movie.Poster : null,
                Overview = movie.Overview,
                TmdbId = movie.TmdbId
            });
        }
    }

    /// <summary>
    /// Asks TMDb for the upcoming episodes of several series. When the time is up,
    /// what has arrived is returned and the rest keeps loading into the cache.
    /// </summary>
    private async Task<(IReadOnlyList<UpcomingEpisodeDto>?[] Results, bool Partial)> FetchTmdbUpcomingBoundedAsync(
        IReadOnlyList<(string TmdbId, string Language)> requests,
        string apiKey,
        DateTime today,
        string logContext,
        CancellationToken budget,
        CancellationToken cancellationToken)
    {
        var tasks = requests.Select(request => FetchOneAsync(request.TmdbId, request.Language)).ToArray();
        try
        {
            await Task.WhenAll(tasks).WaitAsync(budget).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Time is up: see below.
        }

        return (
            tasks.Select(t => t.IsCompletedSuccessfully ? t.Result : null).ToArray(),
            tasks.Any(t => !t.IsCompleted));

        async Task<IReadOnlyList<UpcomingEpisodeDto>?> FetchOneAsync(string tmdbId, string language)
        {
            if (TmdbUpcomingService.TryGetCached(apiKey, tmdbId, language, today, out var cached))
            {
                return cached;
            }

            await TmdbGate.WaitAsync(CancellationToken.None).ConfigureAwait(false);
            try
            {
                return await TmdbUpcomingService
                    .GetAsync(_httpClientFactory, apiKey, tmdbId, language, CancellationToken.None, today)
                    .ConfigureAwait(false);
            }
            catch (Exception ex) when (ex is HttpRequestException
                or IOException
                or JsonException
                or OperationCanceledException
                or InvalidOperationException)
            {
                _logger.LogWarning(ex, "Jellyflix {Context}: TMDb fallback unavailable", logContext);
                return null;
            }
            finally
            {
                TmdbGate.Release();
            }
        }
    }

    private bool IsInLibrary(BaseItem item, Guid libraryId)
        => _libraryManager.GetCollectionFolders(item).Exists(folder => folder.Id == libraryId);

    private Series? ResolveSeries(User user, Guid seriesId, Dictionary<Guid, Series?> cache)
    {
        if (cache.TryGetValue(seriesId, out var cached))
        {
            return cached;
        }

        var series = _libraryManager.GetItemById<Series>(seriesId, user);
        if (series is not null && !series.IsVisibleStandalone(user))
        {
            series = null;
        }

        cache[seriesId] = series;
        return series;
    }

    private string? GetPrimaryImageTag(BaseItem series, Dictionary<Guid, string?> cache)
    {
        if (cache.TryGetValue(series.Id, out var cached))
        {
            return cached;
        }

        // Items from the library-wide queries come without their images.
        series = _libraryManager.GetItemById(series.Id) ?? series;
        string? tag = null;
        if (series.HasImage(ImageType.Primary, 0))
        {
            var image = series.GetImageInfo(ImageType.Primary, 0);
            if (image is not null)
            {
                tag = _imageProcessor.GetImageCacheTag(series, image);
            }
        }

        cache[series.Id] = tag;
        return tag;
    }
}

/// <summary>
/// The calendar feed.
/// </summary>
public class CalendarDto
{
    /// <summary>Gets or sets the events, in order.</summary>
    public IReadOnlyList<CalendarEpisodeDto> Items { get; set; } = [];

    /// <summary>Gets or sets a value indicating whether more is still being read from TMDb.</summary>
    public bool Partial { get; set; }

    /// <summary>Gets or sets the titles asked for with <c>titles</c> and <c>items</c> that the user may see.</summary>
    public IReadOnlyList<CalendarTitleDto> Titles { get; set; } = [];

    /// <summary>Gets or sets a value indicating whether series outside the library may be shown to this user.</summary>
    public bool Outside { get; set; }
}

/// <summary>
/// A title Radarr or Sonarr announce.
/// </summary>
public class CalendarTitleDto
{
    /// <summary>Gets or sets the title: <c>item:</c> and a library id, or <c>movie:</c> or <c>tv:</c> and a TMDb id.</summary>
    public string Key { get; set; } = string.Empty;

    /// <summary>Gets or sets the name in the language of the server, when known.</summary>
    public string? Name { get; set; }

    /// <summary>Gets or sets the TMDb id of a library title.</summary>
    public string? TmdbId { get; set; }

    /// <summary>Gets or sets the primary image tag of a library title.</summary>
    public string? ImageTag { get; set; }

    /// <summary>Gets or sets the poster file for <c>CalendarPoster</c>, when the title is not in the library.</summary>
    public string? Poster { get; set; }
}

/// <summary>
/// One upcoming episode or movie in the calendar feed. For a movie, the series
/// fields hold the movie. The id is empty when the title is not in the library.
/// </summary>
public class CalendarEpisodeDto
{
    /// <summary>Gets or sets the kind of title: <c>episode</c> or <c>movie</c>.</summary>
    public string Type { get; set; } = "episode";

    /// <summary>Gets or sets where a movie comes out: <c>cinema</c> or <c>home</c>.</summary>
    public string? Release { get; set; }

    /// <summary>Gets or sets a value indicating whether the title is one of the <c>requests</c> given.</summary>
    public bool Requested { get; set; }

    /// <summary>Gets or sets the poster file for <c>CalendarPoster</c>, when the title is not in the library.</summary>
    public string? Poster { get; set; }

    /// <summary>Gets or sets the local air date as <c>yyyy-MM-dd</c>.</summary>
    public string Date { get; set; } = string.Empty;

    /// <summary>Gets or sets the series id (32 hex characters).</summary>
    public string SeriesId { get; set; } = string.Empty;

    /// <summary>Gets or sets the series name.</summary>
    public string SeriesName { get; set; } = string.Empty;

    /// <summary>Gets or sets the series primary image cache tag, when it has one.</summary>
    public string? SeriesPrimaryImageTag { get; set; }

    /// <summary>Gets or sets the season number.</summary>
    public int? SeasonNumber { get; set; }

    /// <summary>Gets or sets the episode number.</summary>
    public int? EpisodeNumber { get; set; }

    /// <summary>Gets or sets the episode title.</summary>
    public string EpisodeName { get; set; } = string.Empty;

    /// <summary>Gets or sets the episode synopsis.</summary>
    public string Overview { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating that the episode is an aired missing one rather than upcoming.</summary>
    public bool IsMissing { get; set; }

    /// <summary>Gets or sets the TMDb series id, when known.</summary>
    public string? TmdbId { get; set; }
}

/// <summary>
/// The next upcoming episode for one series.
/// </summary>
public class NextEpisodeDto
{
    /// <summary>Gets or sets the series id (32 hex characters).</summary>
    public string SeriesId { get; set; } = string.Empty;

    /// <summary>Gets or sets the local air date as <c>yyyy-MM-dd</c>.</summary>
    public string Date { get; set; } = string.Empty;

    /// <summary>Gets or sets the season number.</summary>
    public int? SeasonNumber { get; set; }

    /// <summary>Gets or sets the episode number.</summary>
    public int? EpisodeNumber { get; set; }

    /// <summary>Gets or sets the episode title.</summary>
    public string EpisodeName { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating that the episode is missing rather than upcoming.</summary>
    public bool IsMissing { get; set; }
}
