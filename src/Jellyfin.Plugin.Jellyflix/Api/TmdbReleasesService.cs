using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// What comes out in a given week according to TMDb, whether or not it is in the
/// library: movies (cinema and home releases) and the most popular series with
/// an episode that week; and the titles a user has requested. Used by the calendar.
/// </summary>
internal static class TmdbReleasesService
{
    private const int Pages = 2;
    private const int MaxMovies = 60;
    private const int MaxShows = 40;

    // TMDb lists every amateur film. Measured on its public export of 2026-12-28:
    // that week's known films scored 16 to 129 and the obscure ones under 5; for
    // series, 40 is about the first thousand.
    private const double MinMoviePopularity = 8;
    private const double MinShowPopularity = 40;
    private const int MaxCacheEntries = 64;
    private const int MaxPosters = 5000;
    private const int MaxConcurrentRequests = 4;
    private static readonly TimeSpan SuccessTtl = TimeSpan.FromHours(6);
    private static readonly TimeSpan FailureTtl = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan TitleTimeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan FetchTimeout = TimeSpan.FromSeconds(60);
    private static readonly Regex PosterPath = new("^/[A-Za-z0-9_-]{1,80}\\.(jpg|png)$", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly ConcurrentDictionary<string, Lazy<Task<Entry>>> Cache = new(StringComparer.Ordinal);
    private const int MaxTitles = 4096;
    private static readonly ConcurrentDictionary<string, Lazy<Task<TitleEntry>>> Titles = new(StringComparer.Ordinal);
    private static readonly SemaphoreSlim TitleGate = new(MaxConcurrentRequests, MaxConcurrentRequests);
    private static readonly ConcurrentDictionary<string, bool> Posters = new(StringComparer.Ordinal);

    /// <summary>A movie release. A movie can have one of each kind in the same week.</summary>
    /// <param name="TmdbId">TMDb movie id.</param>
    /// <param name="Title">Title.</param>
    /// <param name="Overview">Synopsis.</param>
    /// <param name="Poster">Poster file name, or null.</param>
    /// <param name="Date">Release date, yyyy-MM-dd.</param>
    /// <param name="Home">True for a digital or disc release, false for cinemas.</param>
    internal sealed record MovieRelease(string TmdbId, string Title, string Overview, string? Poster, string Date, bool Home);

    /// <summary>A series with at least one episode in the week.</summary>
    /// <param name="TmdbId">TMDb series id.</param>
    /// <param name="Title">Title.</param>
    /// <param name="Poster">Poster file name, or null.</param>
    internal sealed record Show(string TmdbId, string Title, string? Poster);

    /// <summary>The releases of a window.</summary>
    /// <param name="Movies">Movies.</param>
    /// <param name="Shows">Series, most popular first.</param>
    internal sealed record Releases(IReadOnlyList<MovieRelease> Movies, IReadOnlyList<Show> Shows);

    /// <summary>A movie or series looked up by id.</summary>
    /// <param name="TmdbId">TMDb id.</param>
    /// <param name="Name">Name.</param>
    /// <param name="Overview">Synopsis.</param>
    /// <param name="Poster">Poster file name, or null.</param>
    /// <param name="Local">Releases of a movie in the region: TMDb type and date.</param>
    /// <param name="Us">The same for the United States.</param>
    internal sealed record Title(
        string TmdbId,
        string Name,
        string Overview,
        string? Poster,
        IReadOnlyList<(int Type, string Date)> Local,
        IReadOnlyList<(int Type, string Date)> Us);

    private sealed record Entry(Releases Releases, DateTime ExpiresUtc);

    private sealed record TitleEntry(Title? Title, DateTime ExpiresUtc);

    private sealed record Candidate(string Id, string Title, string Overview, string? Poster, double Popularity);

    /// <summary>
    /// Whether a poster was part of an answer, so the image endpoint cannot be
    /// used to fetch anything else.
    /// </summary>
    /// <param name="file">File name.</param>
    /// <returns>True when it may be served.</returns>
    internal static bool IsKnownPoster(string? file) => file is not null && Posters.ContainsKey(file);

    /// <summary>
    /// Lets <c>CalendarPoster</c> serve a poster.
    /// </summary>
    /// <param name="path">TMDb path, such as /abc.jpg.</param>
    /// <returns>Its file name, or null when it is not a poster.</returns>
    internal static string? AddPoster(string path)
    {
        if (!PosterPath.IsMatch(path))
        {
            return null;
        }

        if (Posters.Count >= MaxPosters)
        {
            Posters.Clear();
        }

        Posters[path[1..]] = true;
        return path[1..];
    }

    /// <summary>
    /// Gets the releases of a window. The fetch is shared and keeps running when
    /// the caller stops waiting, so the next call finds it ready.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="start">First day.</param>
    /// <param name="days">Number of days.</param>
    /// <param name="region">Two-letter country code.</param>
    /// <param name="language">Metadata language.</param>
    /// <param name="cancellationToken">Stops waiting, not the fetch.</param>
    /// <returns>The releases; empty when TMDb is unavailable.</returns>
    internal static async Task<Releases> GetAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        DateTime start,
        int days,
        string? region,
        string? language,
        CancellationToken cancellationToken)
    {
        region = RegionOr(region);
        language = LanguageOr(language);
        var key = string.Join(
            '|',
            Iso(start),
            days.ToString(CultureInfo.InvariantCulture),
            region,
            language,
            KeyHash(apiKey));

        if (Cache.TryGetValue(key, out var known) && known.Value.IsCompleted && known.Value.Result.ExpiresUtc <= DateTime.UtcNow)
        {
            Cache.TryRemove(new KeyValuePair<string, Lazy<Task<Entry>>>(key, known));
        }

        Trim();
        var lazy = Cache.GetOrAdd(key, _ => new Lazy<Task<Entry>>(
            () => Task.Run(() => FetchAsync(httpClientFactory, apiKey, start, days, region, language), CancellationToken.None)));
        return (await lazy.Value.WaitAsync(cancellationToken).ConfigureAwait(false)).Releases;
    }

    /// <summary>
    /// Looks up a movie (with its release dates) or a series by id. Shared and
    /// cached like the releases of a week.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="tmdbId">TMDb id, digits only.</param>
    /// <param name="movie">True for a movie, false for a series.</param>
    /// <param name="region">Two-letter country code.</param>
    /// <param name="language">Metadata language.</param>
    /// <returns>The title, or null when TMDb is unavailable or does not know it.</returns>
    internal static async Task<Title?> GetTitleAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        string tmdbId,
        bool movie,
        string? region,
        string? language)
    {
        region = RegionOr(region);
        language = LanguageOr(language);
        var key = string.Join('|', movie ? "movie" : "tv", tmdbId, region, language, KeyHash(apiKey));
        if (Titles.TryGetValue(key, out var known) && known.Value.IsCompleted && known.Value.Result.ExpiresUtc <= DateTime.UtcNow)
        {
            Titles.TryRemove(new KeyValuePair<string, Lazy<Task<TitleEntry>>>(key, known));
        }

        if (Titles.Count >= MaxTitles)
        {
            Titles.Clear();
        }

        var lazy = Titles.GetOrAdd(key, _ => new Lazy<Task<TitleEntry>>(() => Task.Run(FetchAsync, CancellationToken.None)));
        return (await lazy.Value.ConfigureAwait(false)).Title;

        async Task<TitleEntry> FetchAsync()
        {
            await TitleGate.WaitAsync().ConfigureAwait(false);
            try
            {
                using var client = httpClientFactory.CreateClient();
                using var timeout = new CancellationTokenSource(TitleTimeout);
                using var json = await ReadJsonAsync(
                    client,
                    apiKey,
                    (movie ? "movie/" : "tv/") + tmdbId,
                    "&language=" + Uri.EscapeDataString(language) + (movie ? "&append_to_response=release_dates" : string.Empty),
                    timeout.Token).ConfigureAwait(false);
                var name = json is null ? string.Empty : Text(json.RootElement, movie ? "title" : "name");
                if (json is null || name.Length == 0)
                {
                    return new TitleEntry(null, DateTime.UtcNow + FailureTtl);
                }

                var root = json.RootElement;
                var dates = root.TryGetProperty("release_dates", out var found) ? found : default;
                return new TitleEntry(
                    new Title(tmdbId, name, Text(root, "overview"), Poster(root), ReadReleases(dates, region), ReadReleases(dates, "US")),
                    DateTime.UtcNow + SuccessTtl);
            }
            finally
            {
                TitleGate.Release();
            }
        }
    }

    /// <summary>
    /// Gets the releases of a looked up movie that fall in the window.
    /// </summary>
    /// <param name="movie">The movie.</param>
    /// <param name="region">Two-letter country code.</param>
    /// <param name="start">First day.</param>
    /// <param name="days">Number of days.</param>
    /// <returns>At most two releases.</returns>
    internal static IEnumerable<MovieRelease> ReleasesOf(Title movie, string? region, DateTime start, int days)
        => PickReleases(movie.Local, movie.Us, RegionOr(region), start, days)
            .Select(r => new MovieRelease(movie.TmdbId, movie.Name, movie.Overview, movie.Poster, r.Date, r.Home));

    /// <summary>
    /// Picks the releases of a movie that fall in the window. The digital date
    /// wins over discs, since that is when a movie can reach a server.
    /// </summary>
    /// <param name="root">TMDb <c>release_dates</c> answer.</param>
    /// <param name="region">Country of the server.</param>
    /// <param name="start">First day.</param>
    /// <param name="days">Number of days.</param>
    /// <returns>Date and kind (true for home) of at most two releases.</returns>
    internal static IReadOnlyList<(string Date, bool Home)> PickReleases(JsonElement root, string region, DateTime start, int days)
        => PickReleases(ReadReleases(root, region), ReadReleases(root, "US"), region, start, days);

    private static List<(string Date, bool Home)> PickReleases(
        IReadOnlyList<(int Type, string Date)> local,
        IReadOnlyList<(int Type, string Date)> us,
        string region,
        DateTime start,
        int days)
    {
        var found = new List<(string Date, bool Home)>();

        // Canada shares the American cinema market and TMDb often lacks its own dates.
        var cinema = local.Where(r => r.Type is 2 or 3).ToList();
        if (cinema.Count == 0 && region == "CA")
        {
            cinema = us.Where(r => r.Type is 2 or 3).ToList();
        }

        Add(cinema, false);
        var home = new[] { (local, 4), (us, 4), (local, 5), (us, 5) }
            .Select(source => source.Item1.Where(r => r.Type == source.Item2).ToList())
            .FirstOrDefault(list => list.Count > 0);
        Add(home ?? [], true);
        return found;

        void Add(List<(int Type, string Date)> releases, bool atHome)
        {
            var first = releases
                .Select(r => r.Date)
                .Where(d => JellyflixCalendarController.IsIsoDateInWindow(d, start, days))
                .Min(StringComparer.Ordinal);
            if (first is not null)
            {
                found.Add((first, atHome));
            }
        }
    }

    private static List<(int Type, string Date)> ReadReleases(JsonElement root, string region)
    {
        var list = new List<(int Type, string Date)>();
        foreach (var country in Array(root, "results"))
        {
            if (Text(country, "iso_3166_1") != region)
            {
                continue;
            }

            foreach (var release in Array(country, "release_dates"))
            {
                var date = Text(release, "release_date");
                if (date.Length >= 10 && release.TryGetProperty("type", out var type) && type.TryGetInt32(out var number))
                {
                    list.Add((number, date[..10]));
                }
            }
        }

        return list;
    }

    private static async Task<Entry> FetchAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        DateTime start,
        int days,
        string region,
        string language)
    {
        using var client = httpClientFactory.CreateClient();
        using var timeout = new CancellationTokenSource(FetchTimeout);
        using var gate = new SemaphoreSlim(MaxConcurrentRequests, MaxConcurrentRequests);
        var failed = 0;

        async Task<JsonDocument?> ReadAsync(string path, string query)
        {
            var entered = false;
            try
            {
                await gate.WaitAsync(timeout.Token).ConfigureAwait(false);
                entered = true;
                if (await ReadJsonAsync(client, apiKey, path, query, timeout.Token).ConfigureAwait(false) is { } json)
                {
                    return json;
                }
            }
            catch (OperationCanceledException)
            {
                // Counted below: whatever did arrive is shown, and it is tried again soon.
            }
            finally
            {
                if (entered)
                {
                    gate.Release();
                }
            }

            Interlocked.Increment(ref failed);
            return null;
        }

        async Task<List<Candidate>> DiscoverAsync(string kind, string titleField, double minPopularity, string query)
        {
            var pages = await Task.WhenAll(Enumerable.Range(1, Pages).Select(page => ReadAsync(
                "discover/" + kind,
                "&include_adult=false&sort_by=popularity.desc&language=" + Uri.EscapeDataString(language) + query
                    + "&page=" + page.ToString(CultureInfo.InvariantCulture)))).ConfigureAwait(false);
            var list = new List<Candidate>();
            foreach (var page in pages)
            {
                using (page)
                {
                    foreach (var item in page is null ? [] : Array(page.RootElement, "results"))
                    {
                        if (item.TryGetProperty("id", out var id) && id.TryGetInt64(out var number) && Text(item, titleField).Length > 0)
                        {
                            var popularity = item.TryGetProperty("popularity", out var p) && p.TryGetDouble(out var value) ? value : 0;
                            if (popularity < minPopularity || Poster(item) is not { } poster)
                            {
                                continue;
                            }

                            list.Add(new Candidate(number.ToString(CultureInfo.InvariantCulture), Text(item, titleField), Text(item, "overview"), poster, popularity));
                        }
                    }
                }
            }

            return list;
        }

        var first = Iso(start);
        var last = Iso(start.AddDays(days - 1));

        // Not a re-release or a new disc of an old movie.
        var recent = Iso(start.AddYears(-2));
        var movieLists = await Task.WhenAll(new[] { region, "US" }.Distinct().Select(country => DiscoverAsync(
            "movie",
            "title",
            MinMoviePopularity,
            "&region=" + country + "&with_release_type=2%7C3%7C4%7C5&release_date.gte=" + first + "&release_date.lte=" + last
                + "&primary_release_date.gte=" + recent))).ConfigureAwait(false);

        // Scripted series and miniseries people in the region can stream: no news,
        // talk shows, soaps, reality, game shows or programmes for small children.
        var shows = await DiscoverAsync(
            "tv",
            "name",
            MinShowPopularity,
            "&air_date.gte=" + first + "&air_date.lte=" + last + "&with_type=2%7C4&without_genres=10762%2C10763%2C10764%2C10766%2C10767&watch_region=" + region
                + "&with_watch_monetization_types=flatrate").ConfigureAwait(false);

        var candidates = movieLists.SelectMany(l => l).DistinctBy(c => c.Id).OrderByDescending(c => c.Popularity).Take(MaxMovies);
        var movies = await Task.WhenAll(candidates.Select(async movie =>
        {
            using var dates = await ReadAsync("movie/" + movie.Id + "/release_dates", string.Empty).ConfigureAwait(false);
            return dates is null
                ? []
                : PickReleases(dates.RootElement, region, start, days)
                    .Select(r => new MovieRelease(movie.Id, movie.Title, movie.Overview, movie.Poster, r.Date, r.Home))
                    .ToArray();
        })).ConfigureAwait(false);

        return new Entry(
            new Releases(
                movies.SelectMany(m => m).ToArray(),
                shows.DistinctBy(s => s.Id).Take(MaxShows).Select(s => new Show(s.Id, s.Title, s.Poster)).ToArray()),
            DateTime.UtcNow + (failed > 0 ? FailureTtl : SuccessTtl));
    }

    private static async Task<JsonDocument?> ReadJsonAsync(HttpClient client, string apiKey, string path, string query, CancellationToken cancellationToken)
    {
        try
        {
            var url = "https://api.themoviedb.org/3/" + path + "?api_key=" + Uri.EscapeDataString(apiKey) + query;
            using var answer = await client.GetAsync(new Uri(url), cancellationToken).ConfigureAwait(false);
            if (answer.IsSuccessStatusCode)
            {
                var stream = await answer.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
                return await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken).ConfigureAwait(false);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or JsonException or OperationCanceledException)
        {
            // Same as an error answer.
        }

        return null;
    }

    private static string RegionOr(string? region)
        => region?.Trim() is { Length: 2 } code ? code.ToUpperInvariant() : "US";

    private static string LanguageOr(string? language)
        => string.IsNullOrWhiteSpace(language) ? "en-US" : language.Trim();

    private static string KeyHash(string apiKey)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(apiKey)).AsSpan(0, 8));

    private static string? Poster(JsonElement item) => AddPoster(Text(item, "poster_path"));

    private static void Trim()
    {
        if (Cache.Count < MaxCacheEntries)
        {
            return;
        }

        foreach (var pair in Cache.Where(p => p.Value.IsValueCreated && p.Value.Value.IsCompleted).ToList())
        {
            Cache.TryRemove(pair);
        }
    }

    private static string Iso(DateTime date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static IEnumerable<JsonElement> Array(JsonElement item, string name)
        => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var list) && list.ValueKind == JsonValueKind.Array
            ? list.EnumerateArray().Where(e => e.ValueKind == JsonValueKind.Object)
            : [];

    private static string Text(JsonElement item, string name)
        => item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? string.Empty : string.Empty;
}
