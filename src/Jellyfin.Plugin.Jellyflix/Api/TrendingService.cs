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
/// Weekly TMDb trends matched against the local library, for the Top 10 row.
/// Requires the administrator's TMDb API key (<c>TmdbApiKey</c>): no key is
/// scraped from other plugins. When no key is configured the result is empty
/// and the client falls back to the local (most played) Top 10.
///
/// Behaviour:
/// - A full fetch is cached for 6 hours.
/// - A partial fetch (some pages failed) never overwrites a complete list; a
///   short 15-minute retry is scheduled. Without a previous complete list the
///   partial match is served for at most 15 minutes.
/// - A failed fetch keeps the previous list and retries after a short backoff.
///   An expired list is served immediately while a single background refresh
///   runs (stale-while-revalidate).
/// - Callers waiting for a refresh can cancel independently: the shared
///   server-owned refresh keeps running and its result is never poisoned by a
///   visitor closing the tab.
/// </summary>
internal static class TrendingService
{
    private const int Pages = 15;
    private const int MaxIds = 40;
    private static readonly TimeSpan Ttl = TimeSpan.FromHours(6);
    private static readonly TimeSpan RetryAfterPartial = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan RetryAfterFailure = TimeSpan.FromMinutes(20);
    private static readonly TimeSpan RefreshBudget = TimeSpan.FromSeconds(30);
    private static readonly object Gate = new();

    private static volatile Snapshot _snapshot = new(Array.Empty<string>(), false, DateTime.MinValue, DateTime.MinValue);
    private static Task? _refreshTask;

    /// <summary>
    /// Result of fetching the trend pages from TMDb.
    /// </summary>
    internal sealed class FetchResult
    {
        /// <summary>Gets the trend entries (movie flag, TMDb id) in trend order.</summary>
        public List<(bool Movie, string Id)> Trends { get; } = new();

        /// <summary>Gets or sets a value indicating whether every needed page was fetched successfully.</summary>
        public bool Complete { get; set; }

        /// <summary>Gets or sets a value indicating whether at least one page was parsed successfully.</summary>
        public bool AnyPageSucceeded { get; set; }
    }

    private sealed record Snapshot(string[] Ids, bool HasComplete, DateTime ExpiresUtc, DateTime RetryAfterUtc);

    /// <summary>
    /// Gets the library item ids (N format) in trend order, at most <see cref="MaxIds"/>,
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
    /// Fetches the trending pages using a server-owned cancellation token.
    /// Safe to call directly from tests.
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

        var client = httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(15);
        var anyFailure = false;

        for (var page = 1; page <= Pages; page++)
        {
            try
            {
                var url = "https://api.themoviedb.org/3/trending/all/week?api_key="
                    + Uri.EscapeDataString(apiKey)
                    + "&page="
                    + page.ToString(CultureInfo.InvariantCulture);
                using var resp = await client.GetAsync(new Uri(url), cancellationToken).ConfigureAwait(false);
                if (!resp.IsSuccessStatusCode)
                {
                    logger.LogWarning("Jellyflix Top 10: TMDb answered {Status} on page {Page}", (int)resp.StatusCode, page);
                    anyFailure = true;
                    break;
                }

                using var stream = await resp.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken).ConfigureAwait(false);
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object
                    || !root.TryGetProperty("results", out var results)
                    || results.ValueKind != JsonValueKind.Array)
                {
                    logger.LogWarning("Jellyflix Top 10: TMDb returned an unexpected payload on page {Page}", page);
                    anyFailure = true;
                    break;
                }

                var totalPages = TryGetInt(root, "total_pages");
                if (results.GetArrayLength() == 0 && !totalPages.HasValue)
                {
                    logger.LogWarning("Jellyflix Top 10: TMDb returned no results and no page count on page {Page}", page);
                    anyFailure = true;
                    break;
                }

                foreach (var entry in results.EnumerateArray())
                {
                    if (entry.ValueKind != JsonValueKind.Object)
                    {
                        continue;
                    }

                    if (!entry.TryGetProperty("media_type", out var mediaEl)
                        || mediaEl.ValueKind != JsonValueKind.String)
                    {
                        continue;
                    }

                    var media = mediaEl.GetString();
                    if (media != "movie" && media != "tv")
                    {
                        continue;
                    }

                    if (!entry.TryGetProperty("id", out var idEl) || !TryGetInt64(idEl, out var id) || id <= 0)
                    {
                        continue;
                    }

                    result.Trends.Add((media == "movie", id.ToString(CultureInfo.InvariantCulture)));
                }

                result.AnyPageSucceeded = true;
                if (totalPages.HasValue && page >= totalPages.Value)
                {
                    break;
                }
            }
            catch (OperationCanceledException ex) when (cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(ex, "Jellyflix Top 10: TMDb request timed out on page {Page}", page);
                anyFailure = true;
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
                logger.LogWarning(ex, "Jellyflix Top 10: TMDb request failed on page {Page}", page);
                anyFailure = true;
                break;
            }
        }

        result.Complete = !anyFailure;
        return result;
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
