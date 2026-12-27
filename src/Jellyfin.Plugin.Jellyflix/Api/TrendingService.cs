using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Current TMDb trends matched against the local library, for the Top 10 row.
/// Requires the administrator's TMDb API key (<c>TmdbApiKey</c>): no key is
/// scraped from other plugins. When no key is configured the result is empty
/// and the client falls back to the local (most played) Top 10.
///
/// Behaviour:
/// - Combines four TMDb sources server-side, up to five pages each:
///   <c>trending/all/day</c> (weight 4), <c>trending/all/week</c> (weight 2),
///   <c>movie/popular</c> (weight 1) and <c>tv/popular</c> (weight 1). Entries
///   are scored by source weight and rank, deduplicated by (movie/TV, TMDb id),
///   and returned in descending score order so what is hot today ranks first
///   while popular movies and series keep the list current.
/// - A full fetch is cached for 1 hour.
/// - A partial fetch (some source/page failed) never overwrites a complete
///   list; a short 15-minute retry is scheduled. Without a previous complete
///   list the partial match is served for at most 15 minutes.
/// - A failed fetch keeps the previous list and retries after a short backoff.
///   An expired list is served immediately while a single background refresh
///   runs (stale-while-revalidate).
/// - Callers waiting for a refresh can cancel independently: the shared
///   server-owned refresh keeps running and its result is never poisoned by a
///   visitor closing the tab.
/// </summary>
internal static class TrendingService
{
    private const int PagesPerSource = 5;
    private const int MaxItemsPerSource = PagesPerSource * 20;
    private const int MaxIds = 40;
    private static readonly TimeSpan Ttl = TimeSpan.FromHours(1);
    private static readonly TimeSpan RetryAfterPartial = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan RetryAfterFailure = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan RefreshBudget = TimeSpan.FromSeconds(30);
    private static readonly object Gate = new();
    private static readonly SourceSpec[] Sources =
    [
        new("trending/all/day", null, 4),
        new("trending/all/week", null, 2),
        new("movie/popular", true, 1),
        new("tv/popular", false, 1)
    ];

    private static volatile Snapshot _snapshot = new(Array.Empty<string>(), false, DateTime.MinValue, DateTime.MinValue);
    private static Task? _refreshTask;

    /// <summary>
    /// Result of fetching the trend pages from TMDb.
    /// </summary>
    internal sealed class FetchResult
    {
        /// <summary>Gets the trend entries (movie flag, TMDb id) in combined rank order.</summary>
        public List<(bool Movie, string Id)> Trends { get; } = new();

        /// <summary>Gets or sets a value indicating whether every needed page was fetched successfully.</summary>
        public bool Complete { get; set; }

        /// <summary>Gets or sets a value indicating whether at least one page was parsed successfully.</summary>
        public bool AnyPageSucceeded { get; set; }
    }

    private sealed record Snapshot(string[] Ids, bool HasComplete, DateTime ExpiresUtc, DateTime RetryAfterUtc);

    private sealed record SourceSpec(string Path, bool? FixedMovie, int Weight);

    private sealed record RankedCandidate(bool Movie, string Id, long Score, int SourceOrder, int Rank);

    private sealed class SourceResult
    {
        public List<(bool Movie, string Id)> Entries { get; } = new();

        public bool Complete { get; set; } = true;

        public bool AnyPageSucceeded { get; set; }
    }

    /// <summary>
    /// Gets the library item ids (N format) in current trend order, at most <see cref="MaxIds"/>,
    /// or an empty array when no TMDb key is configured or TMDb is unreachable and
    /// no previous list exists. A previous complete list is served stale while it
    /// is refreshed in the background.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="logger">Logger.</param>
    /// <param name="tmdbApiKey">Configured TMDb API key (empty disables the feature).</param>
    /// <param name="cancellationToken">Cancellation token for this caller only; cancelling it never aborts the shared refresh.</param>
    /// <returns>Library item ids.</returns>
    public static Task<string[]> GetIdsAsync(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger logger,
        string? tmdbApiKey,
        CancellationToken cancellationToken)
    {
        var key = (tmdbApiKey ?? string.Empty).Trim();
        if (key.Length != 32 || !IsHexKey(key))
        {
            logger.LogInformation("Jellyflix Top 10: no valid TMDb API key configured, the client falls back to local plays");
            return Task.FromResult(Array.Empty<string>());
        }

        var now = DateTime.UtcNow;
        var snapshot = _snapshot;

        if (now < snapshot.ExpiresUtc)
        {
            return Task.FromResult(snapshot.Ids);
        }

        if (snapshot.HasComplete)
        {
            // Stale-while-revalidate: serve the previous complete list and kick a
            // single background refresh once its retry backoff has elapsed.
            if (now >= snapshot.RetryAfterUtc)
            {
                StartRefresh(libraryManager, httpClientFactory, logger, key);
            }

            return Task.FromResult(snapshot.Ids);
        }

        if (now < snapshot.RetryAfterUtc)
        {
            // Backoff after a failure, or short TTL of a partial list without a
            // previous complete list.
            return Task.FromResult(snapshot.Ids);
        }

        return AwaitRefreshAsync(libraryManager, httpClientFactory, logger, key, cancellationToken);
    }

    /// <summary>
    /// Checks whether a key is exactly 32 hexadecimal characters.
    /// </summary>
    /// <param name="key">Key to check.</param>
    /// <returns>True when it looks like a TMDb key.</returns>
    internal static bool IsHexKey(string? key)
    {
        if (string.IsNullOrEmpty(key) || key.Length != 32)
        {
            return false;
        }

        foreach (var ch in key)
        {
            if (!Uri.IsHexDigit(ch))
            {
                return false;
            }
        }

        return true;
    }

    /// <summary>
    /// Fetches the daily/weekly trending pages and popular movie/series pages
    /// using a server-owned cancellation token, then combines them by weighted
    /// source rank. Safe to call directly from tests.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="logger">Logger.</param>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="cancellationToken">Server-owned timeout token.</param>
    /// <returns>The fetch result.</returns>
    internal static async Task<FetchResult> FetchTrendsAsync(
        IHttpClientFactory httpClientFactory,
        ILogger logger,
        string apiKey,
        CancellationToken cancellationToken)
    {
        var result = new FetchResult();
        if (!IsHexKey(apiKey))
        {
            return result;
        }

        using var client = httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(15);

        var tasks = new Task<SourceResult>[Sources.Length];
        for (var i = 0; i < Sources.Length; i++)
        {
            tasks[i] = FetchSourceAsync(client, logger, apiKey, Sources[i], cancellationToken);
        }

        var sourceResults = await Task.WhenAll(tasks).ConfigureAwait(false);
        result.Complete = true;
        var candidates = new Dictionary<(bool Movie, string Id), RankedCandidate>();

        for (var sourceIndex = 0; sourceIndex < sourceResults.Length; sourceIndex++)
        {
            var source = Sources[sourceIndex];
            var sourceResult = sourceResults[sourceIndex];
            result.Complete &= sourceResult.Complete;
            result.AnyPageSucceeded |= sourceResult.AnyPageSucceeded;

            for (var rank = 0; rank < sourceResult.Entries.Count; rank++)
            {
                var entry = sourceResult.Entries[rank];
                var score = Math.Max(1L, MaxItemsPerSource - rank) * source.Weight;
                if (!candidates.TryGetValue(entry, out var existing)
                    || score > existing.Score
                    || (score == existing.Score
                        && (sourceIndex < existing.SourceOrder
                            || (sourceIndex == existing.SourceOrder && rank < existing.Rank))))
                {
                    candidates[entry] = new RankedCandidate(entry.Movie, entry.Id, score, sourceIndex, rank);
                }
            }
        }

        foreach (var candidate in candidates.Values
            .OrderByDescending(c => c.Score)
            .ThenBy(c => c.SourceOrder)
            .ThenBy(c => c.Rank)
            .ThenByDescending(c => c.Movie)
            .ThenBy(c => c.Id, StringComparer.Ordinal))
        {
            result.Trends.Add((candidate.Movie, candidate.Id));
        }

        return result;
    }

    private static async Task<SourceResult> FetchSourceAsync(
        HttpClient client,
        ILogger logger,
        string apiKey,
        SourceSpec source,
        CancellationToken cancellationToken)
    {
        var result = new SourceResult();
        for (var page = 1; page <= PagesPerSource; page++)
        {
            try
            {
                var url = "https://api.themoviedb.org/3/"
                    + source.Path
                    + "?api_key="
                    + Uri.EscapeDataString(apiKey)
                    + "&page="
                    + page.ToString(CultureInfo.InvariantCulture);
                using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(url));
                using var resp = await client.SendAsync(request, cancellationToken).ConfigureAwait(false);
                if (!resp.IsSuccessStatusCode)
                {
                    logger.LogWarning(
                        "Jellyflix Top 10: TMDb answered {Status} on {Source} page {Page}",
                        (int)resp.StatusCode,
                        source.Path,
                        page);
                    result.Complete = false;
                    break;
                }

                using var stream = await resp.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken).ConfigureAwait(false);
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object
                    || !root.TryGetProperty("results", out var results)
                    || results.ValueKind != JsonValueKind.Array)
                {
                    logger.LogWarning(
                        "Jellyflix Top 10: TMDb returned an unexpected payload for {Source} on page {Page}",
                        source.Path,
                        page);
                    result.Complete = false;
                    break;
                }

                var totalPages = TryGetInt(root, "total_pages");
                if (results.GetArrayLength() == 0 && !totalPages.HasValue)
                {
                    logger.LogWarning(
                        "Jellyflix Top 10: TMDb returned no results and no page count for {Source} on page {Page}",
                        source.Path,
                        page);
                    result.Complete = false;
                    break;
                }

                foreach (var entry in results.EnumerateArray())
                {
                    if (TryParseEntry(entry, source.FixedMovie, out var movie, out var id))
                    {
                        result.Entries.Add((movie, id));
                    }
                }

                result.AnyPageSucceeded = true;
                if (totalPages.HasValue && page >= totalPages.Value)
                {
                    break;
                }
            }
            catch (OperationCanceledException ex) when (cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(
                    ex,
                    "Jellyflix Top 10: TMDb request timed out for {Source} on page {Page}",
                    source.Path,
                    page);
                result.Complete = false;
                break;
            }
            catch (Exception ex) when (ex is HttpRequestException
                or JsonException
                or TaskCanceledException
                or TimeoutException
                or InvalidOperationException
                or FormatException
                or IOException)
            {
                logger.LogWarning(
                    ex,
                    "Jellyflix Top 10: TMDb request failed for {Source} on page {Page}",
                    source.Path,
                    page);
                result.Complete = false;
                break;
            }
        }

        return result;
    }

    private static bool TryParseEntry(JsonElement entry, bool? fixedMovie, out bool movie, out string id)
    {
        movie = false;
        id = string.Empty;
        if (entry.ValueKind != JsonValueKind.Object)
        {
            return false;
        }

        if (fixedMovie.HasValue)
        {
            movie = fixedMovie.Value;
        }
        else
        {
            if (!entry.TryGetProperty("media_type", out var mediaEl)
                || mediaEl.ValueKind != JsonValueKind.String)
            {
                return false;
            }

            var media = mediaEl.GetString();
            if (media == "movie")
            {
                movie = true;
            }
            else if (media == "tv")
            {
                movie = false;
            }
            else
            {
                return false;
            }
        }

        if (!entry.TryGetProperty("id", out var idEl) || !TryGetInt64(idEl, out var numericId) || numericId <= 0)
        {
            return false;
        }

        id = numericId.ToString(CultureInfo.InvariantCulture);
        return true;
    }

    private static async Task<string[]> AwaitRefreshAsync(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger logger,
        string key,
        CancellationToken cancellationToken)
    {
        var task = EnsureRefresh(libraryManager, httpClientFactory, logger, key);
        try
        {
            await task.WaitAsync(cancellationToken).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Only this caller stops waiting; the shared refresh keeps running.
            throw;
        }

        return _snapshot.Ids;
    }

    private static void StartRefresh(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger logger,
        string key)
    {
        _ = EnsureRefresh(libraryManager, httpClientFactory, logger, key);
    }

    private static Task EnsureRefresh(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger logger,
        string key)
    {
        lock (Gate)
        {
            if (_refreshTask is null || _refreshTask.IsCompleted)
            {
                _refreshTask = Task.Run(() => RefreshAsync(libraryManager, httpClientFactory, logger, key));
            }

            return _refreshTask;
        }
    }

    private static async Task RefreshAsync(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger logger,
        string key)
    {
        using var cts = new CancellationTokenSource(RefreshBudget);
        var token = cts.Token;
        try
        {
            var fetch = await FetchTrendsAsync(httpClientFactory, logger, key, token).ConfigureAwait(false);
            var now = DateTime.UtcNow;
            if (fetch.Complete)
            {
                var ids = Match(libraryManager, fetch.Trends, out var known);
                logger.LogInformation(
                    "Jellyflix Top 10: {Trends} TMDb trends, {Known} library titles with a TMDb id, {Matched} matched",
                    fetch.Trends.Count,
                    known,
                    ids.Length);
                lock (Gate)
                {
                    _snapshot = new Snapshot(ids, true, now + Ttl, DateTime.MinValue);
                }

                return;
            }

            if (fetch.AnyPageSucceeded && fetch.Trends.Count > 0)
            {
                var partialIds = Match(libraryManager, fetch.Trends, out _);
                lock (Gate)
                {
                    var previous = _snapshot;
                    if (previous.HasComplete)
                    {
                        // Never overwrite a good list with a partial fetch.
                        _snapshot = previous with { RetryAfterUtc = now + RetryAfterPartial };
                    }
                    else
                    {
                        _snapshot = new Snapshot(partialIds, false, now + RetryAfterPartial, now + RetryAfterPartial);
                    }
                }

                logger.LogWarning("Jellyflix Top 10: TMDb returned a partial trend list; retrying in 15 minutes");
                return;
            }

            SetFailure(now, logger, "Jellyflix Top 10: TMDb trends unavailable");
        }
        catch (Exception ex) when (ex is HttpRequestException
            or JsonException
            or TaskCanceledException
            or TimeoutException
            or OperationCanceledException
            or FormatException
            or InvalidOperationException
            or IOException)
        {
            SetFailure(DateTime.UtcNow, logger, "Jellyflix Top 10: TMDb trends unavailable", ex);
        }
        catch (Exception ex)
        {
            SetFailure(DateTime.UtcNow, logger, "Jellyflix Top 10: unexpected error while refreshing trends", ex);
        }
    }

    private static void SetFailure(DateTime now, ILogger logger, string message, Exception? exception = null)
    {
        lock (Gate)
        {
            var previous = _snapshot;
            if (previous.HasComplete)
            {
                _snapshot = previous with { RetryAfterUtc = now + RetryAfterFailure };
            }
            else
            {
                _snapshot = new Snapshot(previous.Ids, false, previous.ExpiresUtc, now + RetryAfterFailure);
            }
        }

        if (exception is null)
        {
            logger.LogWarning(message);
        }
        else
        {
            logger.LogWarning(exception, message);
        }
    }

    private static string[] Match(ILibraryManager libraryManager, List<(bool Movie, string Id)> trends, out int known)
    {
        // Minimal query: only provider ids are needed and nothing has to be
        // deserialized or enriched with images/user data.
        var items = libraryManager.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Series],
            Recursive = true,
            IsVirtualItem = false,
            HasTmdbId = true,
            SkipDeserialization = true,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false,
                Fields = [ItemFields.ProviderIds]
            }
        });

        var movies = new Dictionary<string, Guid>(StringComparer.Ordinal);
        var shows = new Dictionary<string, Guid>(StringComparer.Ordinal);
        foreach (var item in items)
        {
            if (!item.TryGetProviderId(MetadataProvider.Tmdb, out var tmdb) || string.IsNullOrEmpty(tmdb))
            {
                continue;
            }

            var map = item is MediaBrowser.Controller.Entities.Movies.Movie ? movies : shows;
            map.TryAdd(tmdb, item.Id);
        }

        known = movies.Count + shows.Count;
        var seen = new HashSet<Guid>();
        var ids = new List<string>();
        foreach (var (movie, id) in trends)
        {
            if ((movie ? movies : shows).TryGetValue(id, out var guid) && seen.Add(guid))
            {
                ids.Add(guid.ToString("N", CultureInfo.InvariantCulture));
                if (ids.Count >= MaxIds)
                {
                    break;
                }
            }
        }

        return ids.ToArray();
    }

    private static int? TryGetInt(JsonElement root, string property)
    {
        if (!root.TryGetProperty(property, out var element))
        {
            return null;
        }

        if (element.ValueKind == JsonValueKind.Number && element.TryGetInt32(out var number))
        {
            return number;
        }

        if (element.ValueKind == JsonValueKind.String
            && int.TryParse(element.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out number))
        {
            return number;
        }

        return null;
    }

    private static bool TryGetInt64(JsonElement element, out long value)
    {
        if (element.ValueKind == JsonValueKind.Number)
        {
            return element.TryGetInt64(out value);
        }

        if (element.ValueKind == JsonValueKind.String)
        {
            return long.TryParse(element.GetString(), NumberStyles.None, CultureInfo.InvariantCulture, out value);
        }

        value = 0;
        return false;
    }
}
