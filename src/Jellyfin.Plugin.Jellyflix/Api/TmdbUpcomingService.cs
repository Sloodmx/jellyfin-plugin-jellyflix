using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Runtime.ExceptionServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Fetches unaired episodes directly from TMDb using the administrator's
/// <c>TmdbApiKey</c> in the Jellyflix settings. This lets the episode list show
/// upcoming episodes even when Jellyfin's own TMDb missing-episode import is not
/// enabled. Results are cached for a few hours, failures back off briefly.
/// </summary>
internal static class TmdbUpcomingService
{
    private const int MaxGapSeasons = 3;
    private const int MaxCacheEntries = 4096;
    private static readonly TimeSpan SuccessTtl = TimeSpan.FromHours(6);
    private static readonly TimeSpan FailureTtl = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan FetchTimeout = TimeSpan.FromSeconds(20);
    private static readonly ConcurrentDictionary<string, CacheEntry> Cache = new(StringComparer.Ordinal);
    private static readonly ConcurrentDictionary<string, Lazy<Task<FlightResult>>> InFlight = new(StringComparer.Ordinal);
    private static readonly object CacheTrimLock = new();

    private sealed record CacheEntry(IReadOnlyList<UpcomingEpisodeDto> Items, DateTime ExpiresAtUtc, DateTime CreatedAtUtc);

    private sealed record FlightResult(IReadOnlyList<UpcomingEpisodeDto> Items, Exception? Error);

    private sealed record FetchOutcome(IReadOnlyList<UpcomingEpisodeDto> Items, bool Partial);

    /// <summary>
    /// Gets future episodes for a TMDb series.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="tmdbId">TMDb series id.</param>
    /// <param name="language">Preferred metadata language.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <param name="today">Optional date override (tests).</param>
    /// <param name="presentEpisodes">
    /// Episode numbers already present locally per season. When supplied, past
    /// episodes missing from these seasons are returned with
    /// <see cref="UpcomingEpisodeDto.IsUpcoming"/> set to <see langword="false"/>.
    /// </param>
    /// <returns>Upcoming and missing episodes sorted by season and episode number.</returns>
    internal static async Task<IReadOnlyList<UpcomingEpisodeDto>> GetAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        string tmdbId,
        string language,
        CancellationToken cancellationToken,
        DateTime? today = null,
        IReadOnlyDictionary<int, HashSet<int>>? presentEpisodes = null)
    {
        apiKey = (apiKey ?? string.Empty).Trim();
        tmdbId = (tmdbId ?? string.Empty).Trim();
        if (apiKey.Length == 0 || tmdbId.Length == 0)
        {
            return Array.Empty<UpcomingEpisodeDto>();
        }

        language = string.IsNullOrWhiteSpace(language) ? "en-US" : language.Trim();
        var day = (today ?? DateTime.Today).Date;
        var now = DateTime.UtcNow;
        var cacheKey = BuildCacheKey(tmdbId, language, day, apiKey, presentEpisodes);
        if (Cache.TryGetValue(cacheKey, out var hit) && hit.ExpiresAtUtc > now)
        {
            return hit.Items;
        }

        cancellationToken.ThrowIfCancellationRequested();
        var lazy = InFlight.GetOrAdd(
            cacheKey,
            key => new Lazy<Task<FlightResult>>(
                () => RunFlightAsync(httpClientFactory, apiKey, tmdbId, language, day, presentEpisodes, key),
                LazyThreadSafetyMode.ExecutionAndPublication));

        FlightResult result;
        try
        {
            result = await lazy.Value.WaitAsync(cancellationToken).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Only this caller stopped waiting; the shared fetch keeps running.
            throw;
        }

        if (result.Error is not null)
        {
            ExceptionDispatchInfo.Capture(result.Error).Throw();
        }

        return result.Items;
    }

    /// <summary>
    /// Reads the cache without starting a request.
    /// </summary>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="tmdbId">TMDb series id.</param>
    /// <param name="language">Preferred metadata language.</param>
    /// <param name="today">Local day.</param>
    /// <param name="items">Cached episodes.</param>
    /// <returns>True when a fresh answer is cached.</returns>
    internal static bool TryGetCached(string apiKey, string tmdbId, string language, DateTime today, out IReadOnlyList<UpcomingEpisodeDto> items)
    {
        var found = Cache.TryGetValue(BuildCacheKey(tmdbId.Trim(), language.Trim(), today, apiKey, null), out var hit) && hit.ExpiresAtUtc > DateTime.UtcNow;
        items = found ? hit!.Items : [];
        return found;
    }

    /// <summary>
    /// Builds a cache key that isolates results computed for a particular day and
    /// API key configuration as well as local library state, so a missing-episode
    /// scan is not reused for a different set of locally present episodes (and
    /// requests without a local map do not accidentally poison missing-episode
    /// discovery). The API key is represented only by a short non-secret hash.
    /// </summary>
    /// <param name="tmdbId">TMDb series id.</param>
    /// <param name="language">Preferred metadata language.</param>
    /// <param name="today">Local day the request is evaluated for.</param>
    /// <param name="apiKey">TMDb API key (hashed, never embedded in the key).</param>
    /// <param name="presentEpisodes">Locally present episode numbers per season.</param>
    /// <returns>The cache key.</returns>
    internal static string BuildCacheKey(
        string tmdbId,
        string language,
        DateTime today,
        string apiKey,
        IReadOnlyDictionary<int, HashSet<int>>? presentEpisodes)
    {
        var day = today.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var keyFingerprint = KeyFingerprint(apiKey);
        if (presentEpisodes is null)
        {
            return tmdbId + "|" + language + "|" + day + "|" + keyFingerprint + "|none";
        }

        var builder = new StringBuilder();
        foreach (var pair in presentEpisodes.OrderBy(p => p.Key))
        {
            builder.Append(pair.Key.ToString(CultureInfo.InvariantCulture)).Append(':');
            if (pair.Value is not null)
            {
                builder.Append(string.Join(
                    ",",
                    pair.Value.OrderBy(n => n).Select(n => n.ToString(CultureInfo.InvariantCulture))));
            }

            builder.Append(';');
        }

        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(builder.ToString())).AsSpan(0, 8));
        return tmdbId + "|" + language + "|" + day + "|" + keyFingerprint + "|" + hash;
    }

    /// <summary>
    /// Gets the cached expiry for a cache key. Intended for tests.
    /// </summary>
    /// <param name="cacheKey">Cache key built by <see cref="BuildCacheKey"/>.</param>
    /// <returns>The UTC expiry when present, otherwise <see langword="null"/>.</returns>
    internal static DateTime? GetCacheExpiresAtUtcForTests(string cacheKey)
        => Cache.TryGetValue(cacheKey, out var entry) ? entry.ExpiresAtUtc : null;

    private static async Task<FlightResult> RunFlightAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        string tmdbId,
        string language,
        DateTime day,
        IReadOnlyDictionary<int, HashSet<int>>? presentEpisodes,
        string cacheKey)
    {
        try
        {
            if (Cache.TryGetValue(cacheKey, out var cached) && cached.ExpiresAtUtc > DateTime.UtcNow)
            {
                return new FlightResult(cached.Items, null);
            }

            using var client = httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(15);
            using var timeout = new CancellationTokenSource(FetchTimeout);
            var outcome = await FetchAsync(client, apiKey, tmdbId, language, day, presentEpisodes, timeout.Token).ConfigureAwait(false);
            var now = DateTime.UtcNow;
            var ttl = outcome.Partial ? FailureTtl : SuccessTtl;
            StoreCacheEntry(cacheKey, new CacheEntry(outcome.Items, now + ttl, now));
            return new FlightResult(outcome.Items, null);
        }
        catch (Exception ex) when (ex is HttpRequestException
            or IOException
            or JsonException
            or TaskCanceledException
            or OperationCanceledException
            or InvalidOperationException)
        {
            var now = DateTime.UtcNow;
            StoreCacheEntry(cacheKey, new CacheEntry(Array.Empty<UpcomingEpisodeDto>(), now + FailureTtl, now));
            return new FlightResult(Array.Empty<UpcomingEpisodeDto>(), ex);
        }
        finally
        {
            InFlight.TryRemove(cacheKey, out _);
        }
    }

    private static string KeyFingerprint(string apiKey)
    {
        var normalized = (apiKey ?? string.Empty).Trim();
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalized)).AsSpan(0, 8));
    }

    private static void StoreCacheEntry(string cacheKey, CacheEntry entry)
    {
        Cache[cacheKey] = entry;
        if (Cache.Count <= MaxCacheEntries)
        {
            return;
        }

        lock (CacheTrimLock)
        {
            if (Cache.Count <= MaxCacheEntries)
            {
                return;
            }

            var now = DateTime.UtcNow;
            foreach (var pair in Cache)
            {
                if (pair.Value.ExpiresAtUtc <= now)
                {
                    Cache.TryRemove(pair.Key, out _);
                }
            }

            var excess = Cache.Count - MaxCacheEntries;
            if (excess <= 0)
            {
                return;
            }

            foreach (var pair in Cache.OrderBy(p => p.Value.CreatedAtUtc).Take(excess))
            {
                Cache.TryRemove(pair.Key, out _);
            }
        }
    }

    private static async Task<FetchOutcome> FetchAsync(
        HttpClient client,
        string apiKey,
        string tmdbId,
        string language,
        DateTime today,
        IReadOnlyDictionary<int, HashSet<int>>? presentEpisodes,
        CancellationToken cancellationToken)
    {
        var lang = Uri.EscapeDataString(language);
        var key = Uri.EscapeDataString(apiKey);
        var id = Uri.EscapeDataString(tmdbId);
        var seriesUrl = $"https://api.themoviedb.org/3/tv/{id}?api_key={key}&language={lang}";
        using var seriesResp = await client.GetAsync(new Uri(seriesUrl), cancellationToken).ConfigureAwait(false);
        if (!seriesResp.IsSuccessStatusCode)
        {
            throw new HttpRequestException("TMDb series request failed with HTTP " + ((int)seriesResp.StatusCode).ToString(CultureInfo.InvariantCulture));
        }

        using var seriesDoc = await JsonDocument.ParseAsync(
            await seriesResp.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false),
            cancellationToken: cancellationToken).ConfigureAwait(false);
        var root = seriesDoc.RootElement;

        if (UsesOtherNumbering(SeasonNumbers(root), presentEpisodes))
        {
            return new FetchOutcome(Array.Empty<UpcomingEpisodeDto>(), false);
        }

        var seasonNames = new Dictionary<int, string>();
        if (root.TryGetProperty("seasons", out var seasonsEl) && seasonsEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var s in seasonsEl.EnumerateArray())
            {
                if (s.ValueKind != JsonValueKind.Object || !TryGetInt(s, "season_number", out var number) || number <= 0)
                {
                    continue;
                }

                if (s.TryGetProperty("name", out var nameEl) && nameEl.ValueKind == JsonValueKind.String)
                {
                    var name = nameEl.GetString();
                    if (!string.IsNullOrWhiteSpace(name))
                    {
                        seasonNames[number] = name!;
                    }
                }
            }
        }

        var candidates = CandidateSeasons(root, today);
        var gapSeasons = GapSeasons(root, today, presentEpisodes);
        var seasonsToFetch = candidates
            .Concat(gapSeasons)
            .Distinct()
            .OrderBy(n => n)
            .ToList();
        if (seasonsToFetch.Count == 0)
        {
            return new FetchOutcome(Array.Empty<UpcomingEpisodeDto>(), false);
        }

        var candidateSet = new HashSet<int>(candidates);
        var gapSet = new HashSet<int>(gapSeasons);
        var episodes = new Dictionary<string, UpcomingEpisodeDto>(StringComparer.Ordinal);
        var partial = false;
        foreach (var seasonNumber in seasonsToFetch)
        {
            if (cancellationToken.IsCancellationRequested)
            {
                partial = true;
                break;
            }

            try
            {
                var seasonUrl = $"https://api.themoviedb.org/3/tv/{id}/season/{seasonNumber.ToString(CultureInfo.InvariantCulture)}?api_key={key}&language={lang}";
                using var seasonResp = await client.GetAsync(new Uri(seasonUrl), cancellationToken).ConfigureAwait(false);
                if (!seasonResp.IsSuccessStatusCode)
                {
                    partial = true;
                    continue;
                }

                using var seasonDoc = await JsonDocument.ParseAsync(
                    await seasonResp.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false),
                    cancellationToken: cancellationToken).ConfigureAwait(false);
                var seasonRoot = seasonDoc.RootElement;
                var seasonName = seasonNames.TryGetValue(seasonNumber, out var sn) ? sn : null;
                if (string.IsNullOrWhiteSpace(seasonName) && seasonRoot.TryGetProperty("name", out var sNameEl) && sNameEl.ValueKind == JsonValueKind.String)
                {
                    seasonName = sNameEl.GetString();
                }

                if (!seasonRoot.TryGetProperty("episodes", out var episodesEl) || episodesEl.ValueKind != JsonValueKind.Array)
                {
                    partial = true;
                    continue;
                }

                IReadOnlyCollection<int>? presentSet = null;
                if (presentEpisodes is not null && presentEpisodes.TryGetValue(seasonNumber, out var localSet))
                {
                    presentSet = localSet;
                }

                foreach (var ep in episodesEl.EnumerateArray())
                {
                    if (ep.ValueKind != JsonValueKind.Object
                        || !TryGetInt(ep, "episode_number", out var episodeNumber)
                        || episodeNumber <= 0
                        || !TryGetString(ep, "air_date", out var airDateText)
                        || !DateTime.TryParseExact(airDateText, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var airDate)
                        || (presentSet is not null && presentSet.Contains(episodeNumber)))
                    {
                        continue;
                    }

                    var isFuture = airDate.Date >= today;
                    if (isFuture ? !candidateSet.Contains(seasonNumber) : !gapSet.Contains(seasonNumber))
                    {
                        continue;
                    }

                    TryGetString(ep, "name", out var name);
                    TryGetString(ep, "overview", out var overview);
                    var airDateIso = airDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                    var dto = new UpcomingEpisodeDto
                    {
                        Id = "tmdb-" + tmdbId + "-" + seasonNumber.ToString(CultureInfo.InvariantCulture) + "-" + episodeNumber.ToString(CultureInfo.InvariantCulture),
                        Name = name ?? string.Empty,
                        IndexNumber = episodeNumber,
                        ParentIndexNumber = seasonNumber,
                        SeasonId = null,
                        SeasonName = string.IsNullOrWhiteSpace(seasonName)
                            ? "Season " + seasonNumber.ToString(CultureInfo.InvariantCulture)
                            : seasonName,
                        PremiereDate = DateTime.SpecifyKind(airDate, DateTimeKind.Unspecified),
                        AirDate = airDateIso,
                        Overview = overview ?? string.Empty,
                        IsUpcoming = isFuture,
                        SeriesTmdbId = tmdbId
                    };
                    episodes[seasonNumber.ToString(CultureInfo.InvariantCulture) + ":" + episodeNumber.ToString(CultureInfo.InvariantCulture)] = dto;
                }
            }
            catch (Exception ex) when (ex is HttpRequestException
                or IOException
                or JsonException
                or TaskCanceledException
                or OperationCanceledException
                or InvalidOperationException)
            {
                partial = true;
                if (cancellationToken.IsCancellationRequested)
                {
                    break;
                }
            }
        }

        return new FetchOutcome(
            episodes.Values
                .OrderBy(e => e.ParentIndexNumber ?? int.MaxValue)
                .ThenBy(e => e.IndexNumber ?? int.MaxValue)
                .ToList(),
            partial);
    }

    /// <summary>
    /// Tells whether the library numbers the seasons of a series differently from
    /// another source, for example by year (2024, 2025) when TMDb counts them (49,
    /// 50). Nothing can be matched then: every season would look missing.
    /// </summary>
    /// <param name="seasons">Season numbers of the other source.</param>
    /// <param name="presentEpisodes">Local episode numbers per season.</param>
    /// <returns>True when the two numberings do not match.</returns>
    internal static bool UsesOtherNumbering(
        IReadOnlyCollection<int> seasons,
        IReadOnlyDictionary<int, HashSet<int>>? presentEpisodes)
    {
        var local = presentEpisodes?.Where(p => p.Key > 0 && p.Value.Count > 0).Select(p => p.Key).ToList() ?? [];
        return local.Count > 0
            && seasons.Count > 0
            && (!local.Any(seasons.Contains) || (local.Any(IsYear) && !seasons.Any(IsYear)));
    }

    /// <summary>
    /// Tells whether a season number is a year.
    /// </summary>
    /// <param name="season">Season number.</param>
    /// <returns>True for a year.</returns>
    internal static bool IsYear(int season) => season is >= 1900 and < 2200;

    private static List<int> SeasonNumbers(JsonElement root)
    {
        var numbers = new List<int>();
        if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("seasons", out var seasons) && seasons.ValueKind == JsonValueKind.Array)
        {
            foreach (var season in seasons.EnumerateArray())
            {
                if (TryGetInt(season, "season_number", out var number) && number > 0)
                {
                    numbers.Add(number);
                }
            }
        }

        return numbers;
    }

    /// <summary>
    /// Picks the seasons worth fetching: announced/future/TBD seasons, the
    /// season of the next episode, and the latest season of an ongoing show.
    /// </summary>
    /// <param name="root">TMDb TV details JSON root.</param>
    /// <param name="today">Today's date.</param>
    /// <returns>At most four season numbers, in ascending order.</returns>
    internal static List<int> CandidateSeasons(JsonElement root, DateTime today)
    {
        var set = new HashSet<int>();
        if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("seasons", out var seasonsEl) && seasonsEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var s in seasonsEl.EnumerateArray())
            {
                if (s.ValueKind != JsonValueKind.Object || !TryGetInt(s, "season_number", out var number) || number <= 0)
                {
                    continue;
                }

                if (!TryGetString(s, "air_date", out var airText)
                    || !DateTime.TryParseExact(airText, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var airDate)
                    || airDate.Date >= today.Date)
                {
                    set.Add(number);
                }
            }
        }

        if (root.ValueKind == JsonValueKind.Object)
        {
            if (root.TryGetProperty("next_episode_to_air", out var next) && next.ValueKind == JsonValueKind.Object
                && TryGetInt(next, "season_number", out var nextSeason) && nextSeason > 0)
            {
                set.Add(nextSeason);
            }

            var status = TryGetString(root, "status", out var st) ? st : null;
            var ended = string.Equals(status, "Ended", StringComparison.OrdinalIgnoreCase)
                || string.Equals(status, "Canceled", StringComparison.OrdinalIgnoreCase);
            if (!ended && TryGetInt(root, "number_of_seasons", out var total) && total > 0)
            {
                set.Add(total);
            }
        }

        return set.OrderBy(n => n).Take(4).ToList();
    }

    /// <summary>
    /// Finds past or locally present seasons whose TMDb episode count exceeds
    /// the number of episodes in the local library. The three latest such
    /// seasons are returned so missing-episode requests stay bounded.
    /// </summary>
    /// <param name="root">TMDb TV details JSON root.</param>
    /// <param name="today">Today's date.</param>
    /// <param name="presentEpisodes">Local episode numbers per season, or <see langword="null"/> to disable discovery.</param>
    /// <returns>At most three season numbers in ascending order.</returns>
    internal static List<int> GapSeasons(
        JsonElement root,
        DateTime today,
        IReadOnlyDictionary<int, HashSet<int>>? presentEpisodes)
    {
        var gapSeasons = new List<int>();
        if (presentEpisodes is null
            || root.ValueKind != JsonValueKind.Object
            || !root.TryGetProperty("seasons", out var seasonsEl)
            || seasonsEl.ValueKind != JsonValueKind.Array)
        {
            return gapSeasons;
        }

        foreach (var s in seasonsEl.EnumerateArray())
        {
            if (s.ValueKind != JsonValueKind.Object
                || !TryGetInt(s, "season_number", out var number)
                || number <= 0
                || !TryGetInt(s, "episode_count", out var episodeCount)
                || episodeCount <= 0)
            {
                continue;
            }

            presentEpisodes.TryGetValue(number, out var localSet);
            var localCount = localSet?.Count ?? 0;
            var existsLocally = localCount > 0;
            var isPast = TryGetString(s, "air_date", out var airText)
                && DateTime.TryParseExact(airText, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var airDate)
                && airDate.Date < today.Date;
            if ((existsLocally || isPast) && episodeCount > localCount)
            {
                gapSeasons.Add(number);
            }
        }

        return gapSeasons
            .OrderByDescending(n => n)
            .Take(MaxGapSeasons)
            .OrderBy(n => n)
            .ToList();
    }

    private static bool TryGetInt(JsonElement obj, string name, out int value)
    {
        value = 0;
        return obj.ValueKind == JsonValueKind.Object
            && obj.TryGetProperty(name, out var el)
            && el.ValueKind == JsonValueKind.Number
            && el.TryGetInt32(out value);
    }

    private static bool TryGetString(JsonElement obj, string name, out string? value)
    {
        value = null;
        if (obj.ValueKind != JsonValueKind.Object || !obj.TryGetProperty(name, out var el) || el.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        value = el.GetString();
        return true;
    }
}
