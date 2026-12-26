using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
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
    private static readonly TimeSpan SuccessTtl = TimeSpan.FromHours(6);
    private static readonly TimeSpan FailureTtl = TimeSpan.FromMinutes(15);
    private static readonly ConcurrentDictionary<string, CacheEntry> Cache = new(StringComparer.Ordinal);
    private static readonly SemaphoreSlim FetchLock = new(1, 1);

    private sealed record CacheEntry(IReadOnlyList<UpcomingEpisodeDto> Items, DateTime ExpiresAtUtc);

    /// <summary>
    /// Gets future episodes for a TMDb series.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="tmdbId">TMDb series id.</param>
    /// <param name="language">Preferred metadata language.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <param name="today">Optional date override (tests).</param>
    /// <returns>Upcoming episodes sorted by season and episode number.</returns>
    internal static async Task<IReadOnlyList<UpcomingEpisodeDto>> GetAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        string tmdbId,
        string language,
        CancellationToken cancellationToken,
        DateTime? today = null)
    {
        apiKey = (apiKey ?? string.Empty).Trim();
        tmdbId = (tmdbId ?? string.Empty).Trim();
        if (apiKey.Length == 0 || tmdbId.Length == 0)
        {
            return Array.Empty<UpcomingEpisodeDto>();
        }

        language = string.IsNullOrWhiteSpace(language) ? "en-US" : language.Trim();
        var now = DateTime.UtcNow;
        var cacheKey = tmdbId + "|" + language;
        if (Cache.TryGetValue(cacheKey, out var hit) && hit.ExpiresAtUtc > now)
        {
            return hit.Items;
        }

        await FetchLock.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (Cache.TryGetValue(cacheKey, out hit) && hit.ExpiresAtUtc > DateTime.UtcNow)
            {
                return hit.Items;
            }

            try
            {
                var client = httpClientFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(15);
                var day = (today ?? DateTime.Today).Date;
                var items = await FetchAsync(client, apiKey, tmdbId, language, day, cancellationToken).ConfigureAwait(false);
                Cache[cacheKey] = new CacheEntry(items, DateTime.UtcNow + (items.Count > 0 ? SuccessTtl : FailureTtl));
                return items;
            }
            catch (Exception ex) when (!cancellationToken.IsCancellationRequested
                && (ex is HttpRequestException or JsonException or TaskCanceledException or InvalidOperationException))
            {
                Cache[cacheKey] = new CacheEntry(Array.Empty<UpcomingEpisodeDto>(), DateTime.UtcNow + FailureTtl);
                throw;
            }
        }
        finally
        {
            FetchLock.Release();
        }
    }

    private static async Task<IReadOnlyList<UpcomingEpisodeDto>> FetchAsync(
        HttpClient client,
        string apiKey,
        string tmdbId,
        string language,
        DateTime today,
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
        if (candidates.Count == 0)
        {
            return Array.Empty<UpcomingEpisodeDto>();
        }

        var episodes = new Dictionary<string, UpcomingEpisodeDto>(StringComparer.Ordinal);
        foreach (var seasonNumber in candidates)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var seasonUrl = $"https://api.themoviedb.org/3/tv/{id}/season/{seasonNumber.ToString(CultureInfo.InvariantCulture)}?api_key={key}&language={lang}";
            using var seasonResp = await client.GetAsync(new Uri(seasonUrl), cancellationToken).ConfigureAwait(false);
            if (!seasonResp.IsSuccessStatusCode)
            {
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
                continue;
            }

            foreach (var ep in episodesEl.EnumerateArray())
            {
                if (ep.ValueKind != JsonValueKind.Object
                    || !TryGetInt(ep, "episode_number", out var episodeNumber)
                    || episodeNumber <= 0
                    || !TryGetString(ep, "air_date", out var airDateText)
                    || !DateTime.TryParseExact(airDateText, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var airDate)
                    || airDate.Date < today)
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
                    IsUpcoming = true
                };
                episodes[seasonNumber.ToString(CultureInfo.InvariantCulture) + ":" + episodeNumber.ToString(CultureInfo.InvariantCulture)] = dto;
            }
        }

        return episodes.Values
            .OrderBy(e => e.ParentIndexNumber ?? int.MaxValue)
            .ThenBy(e => e.IndexNumber ?? int.MaxValue)
            .ToList();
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
