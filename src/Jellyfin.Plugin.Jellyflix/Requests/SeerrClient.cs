using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Talks to the Seerr server set in Jellyfin Enhanced, so that its address and
/// key are only entered once.
/// </summary>
public class SeerrClient
{
    private const int MaxResponseBytes = 8 * 1024 * 1024;
    private static readonly Guid EnhancedId = Guid.Parse("f69e946a-4b3c-4e9a-8f0a-8d7c1b2c4d9b");
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan KeepAccount = TimeSpan.FromMinutes(10);
    private readonly ConcurrentDictionary<Guid, (int Account, DateTime Until)> _accounts = new();
    private readonly IHttpClientFactory _http;
    private readonly IPluginManager _plugins;

    /// <summary>
    /// Initializes a new instance of the <see cref="SeerrClient"/> class.
    /// </summary>
    /// <param name="http">HTTP client factory.</param>
    /// <param name="plugins">Plugin manager.</param>
    public SeerrClient(IHttpClientFactory http, IPluginManager plugins)
    {
        _http = http;
        _plugins = plugins;
    }

    /// <summary>What Seerr did with a request.</summary>
    public enum Outcome
    {
        /// <summary>The request was made.</summary>
        Sent,

        /// <summary>The title was requested before, or there is nothing left to request.</summary>
        AlreadyRequested,

        /// <summary>This user may not request, or used up the quota.</summary>
        Refused,

        /// <summary>This Jellyfin user has no Seerr account.</summary>
        NoAccount,

        /// <summary>Seerr did not answer as expected.</summary>
        Failed
    }

    /// <summary>Gets a value indicating whether Jellyfin Enhanced has a Seerr server.</summary>
    public bool IsConfigured => GetServer() is not null;

    /// <summary>
    /// Gets a list of titles that are neither in the library nor requested.
    /// </summary>
    /// <param name="path">Seerr list, such as discover/movies.</param>
    /// <param name="pages">Number of pages of 20.</param>
    /// <param name="language">Language of the texts.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The titles.</returns>
    public async Task<IReadOnlyList<SeerrTitle>> GetTitlesAsync(string path, int pages, string language, CancellationToken cancellationToken)
    {
        var titles = await Task.WhenAll(Enumerable.Range(1, pages).Select(async page =>
        {
            using var answer = await SendAsync(HttpMethod.Get, path + "?page=" + page.ToString(CultureInfo.InvariantCulture) + "&language=" + Uri.EscapeDataString(language), null, null, cancellationToken).ConfigureAwait(false);
            answer.EnsureSuccessStatusCode();
            using var json = await ReadAsync(answer, cancellationToken).ConfigureAwait(false);
            return Parse(json.RootElement).ToList();
        })).ConfigureAwait(false);

        return titles.SelectMany(t => t).DistinctBy(t => (t.IsSeries, t.TmdbId)).ToList();
    }

    /// <summary>
    /// Searches titles. Requested ones are kept, so that users see that they are.
    /// </summary>
    /// <param name="term">What to look for.</param>
    /// <param name="language">Language of the texts.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The titles that are not in the library.</returns>
    public async Task<IReadOnlyList<SeerrTitle>> SearchAsync(string term, string language, CancellationToken cancellationToken)
    {
        using var answer = await SendAsync(HttpMethod.Get, "search?query=" + Uri.EscapeDataString(term) + "&page=1&language=" + Uri.EscapeDataString(language), null, null, cancellationToken).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
        using var json = await ReadAsync(answer, cancellationToken).ConfigureAwait(false);
        return Parse(json.RootElement, true).DistinctBy(t => (t.IsSeries, t.TmdbId)).ToList();
    }

    /// <summary>
    /// Requests a title as a user. Every season of a series is requested.
    /// </summary>
    /// <param name="userId">Jellyfin user.</param>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="tmdbId">TMDb id.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>What Seerr did.</returns>
    public async Task<Outcome> RequestAsync(Guid userId, bool isSeries, int tmdbId, CancellationToken cancellationToken)
    {
        if (await FindAccountAsync(userId, cancellationToken).ConfigureAwait(false) is not { } account)
        {
            return Outcome.NoAccount;
        }

        object body = isSeries
            ? new { mediaType = "tv", mediaId = tmdbId, seasons = "all" }
            : new { mediaType = "movie", mediaId = tmdbId };
        using var answer = await SendAsync(HttpMethod.Post, "request", account, body, cancellationToken).ConfigureAwait(false);
        return ToOutcome(answer.StatusCode);
    }

    /// <summary>
    /// Gets the last requests of a user.
    /// </summary>
    /// <param name="userId">Jellyfin user.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The requests, empty without a Seerr account.</returns>
    public async Task<IReadOnlyList<SeerrRequest>> GetRequestsAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (await FindAccountAsync(userId, cancellationToken).ConfigureAwait(false) is not { } account)
        {
            return [];
        }

        using var answer = await SendAsync(HttpMethod.Get, "request?take=60&skip=0&sort=added&filter=all&requestedBy=" + account.ToString(CultureInfo.InvariantCulture), null, null, cancellationToken).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
        using var json = await ReadAsync(answer, cancellationToken).ConfigureAwait(false);
        return ParseRequests(json.RootElement).ToList();
    }

    /// <summary>
    /// Gets everything about a title.
    /// </summary>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="tmdbId">TMDb id.</param>
    /// <param name="language">Language of the texts.</param>
    /// <param name="country">Country of the age rating and of the releases.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The details.</returns>
    public async Task<SeerrDetails> GetDetailsAsync(bool isSeries, int tmdbId, string language, string? country, CancellationToken cancellationToken)
    {
        using var answer = await SendAsync(HttpMethod.Get, (isSeries ? "tv/" : "movie/") + tmdbId.ToString(CultureInfo.InvariantCulture) + "?language=" + Uri.EscapeDataString(language), null, null, cancellationToken).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
        using var json = await ReadAsync(answer, cancellationToken).ConfigureAwait(false);
        return SeerrDetails.Parse(json.RootElement, isSeries, country, DateTime.UtcNow);
    }

    /// <summary>
    /// Gets titles like another that are neither in the library nor requested.
    /// </summary>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="tmdbId">TMDb id.</param>
    /// <param name="language">Language of the texts.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The titles.</returns>
    public Task<IReadOnlyList<SeerrTitle>> GetSimilarAsync(bool isSeries, int tmdbId, string language, CancellationToken cancellationToken)
        => GetTitlesAsync((isSeries ? "tv/" : "movie/") + tmdbId.ToString(CultureInfo.InvariantCulture) + "/recommendations", 1, language, cancellationToken);

    /// <summary>
    /// Gets the life of an actor.
    /// </summary>
    /// <param name="id">TMDb id.</param>
    /// <param name="language">Language of the text.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Name, biography, birth day, birth place and photo. Empty when unknown.</returns>
    public async Task<(string Name, string Biography, string Born, string Place, string Photo)> GetPersonAsync(int id, string language, CancellationToken cancellationToken)
    {
        using var answer = await SendAsync(HttpMethod.Get, "person/" + id.ToString(CultureInfo.InvariantCulture) + "?language=" + Uri.EscapeDataString(language), null, null, cancellationToken).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
        using var json = await ReadAsync(answer, cancellationToken).ConfigureAwait(false);
        var root = json.RootElement;
        return (Text(root, "name"), Text(root, "biography"), Text(root, "birthday"), Text(root, "placeOfBirth"), Text(root, "profilePath"));
    }

    /// <summary>
    /// Reads a list of requests.
    /// </summary>
    /// <param name="root">The answer.</param>
    /// <returns>The requests.</returns>
    internal static IEnumerable<SeerrRequest> ParseRequests(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("results", out var results) || results.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in results.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object || !item.TryGetProperty("media", out var media) || media.ValueKind != JsonValueKind.Object
                || !item.TryGetProperty("id", out var id) || !id.TryGetNumber(out var number)
                || !item.TryGetProperty("status", out var status) || !status.TryGetNumber(out var state)
                || !media.TryGetProperty("tmdbId", out var tmdb) || !tmdb.TryGetNumber(out var tmdbId))
            {
                continue;
            }

            var created = Time(item, "createdAt");
            yield return new SeerrRequest(
                number,
                (Text(media, "mediaType") is { Length: > 0 } type ? type : Text(item, "type")) == "tv",
                tmdbId,
                state,
                created,
                Time(media, "updatedAt") is var changed && changed > Time(item, "updatedAt") ? changed : Time(item, "updatedAt"),
                Text(media, "jellyfinMediaId"),
                media.Clone(),
                item.TryGetProperty("is4k", out var high) && high.ValueKind == JsonValueKind.True);
        }
    }

    private static DateTime Time(JsonElement item, string name)
        => DateTime.TryParse(Text(item, name), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var time) ? time : DateTime.MinValue;

    /// <summary>
    /// Reads the answer to a request.
    /// </summary>
    /// <param name="status">HTTP status.</param>
    /// <returns>The outcome.</returns>
    internal static Outcome ToOutcome(HttpStatusCode status) => status switch
    {
        HttpStatusCode.Created or HttpStatusCode.OK => Outcome.Sent,
        HttpStatusCode.Conflict or HttpStatusCode.Accepted => Outcome.AlreadyRequested,
        HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests => Outcome.Refused,
        _ => Outcome.Failed
    };

    /// <summary>
    /// Reads a Seerr list. Titles in the library, requested, or without a poster are left out.
    /// </summary>
    /// <param name="root">The answer.</param>
    /// <param name="keepRequested">Whether requested titles that are not in the library yet are kept.</param>
    /// <returns>The titles.</returns>
    internal static IEnumerable<SeerrTitle> Parse(JsonElement root, bool keepRequested = false)
    {
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("results", out var results) || results.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in results.EnumerateArray())
        {
            var type = Text(item, "mediaType");
            var poster = Text(item, "posterPath");
            var name = type == "tv" ? Text(item, "name") : Text(item, "title");
            if (type is not ("movie" or "tv") || name.Length == 0 || !poster.StartsWith('/')
                || !item.TryGetProperty("id", out var id) || !id.TryGetInt32(out var tmdbId)
                || (GetStatus(item) is > 1 and < 7 and var status && !(keepRequested && (status is 2 or 3))))
            {
                continue;
            }

            var date = Text(item, type == "tv" ? "firstAirDate" : "releaseDate");
            yield return new SeerrTitle(
                type == "tv",
                tmdbId,
                name,
                Text(item, "overview"),
                poster,
                DateTime.TryParse(date, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var day) ? day : null,
                item.TryGetProperty("voteAverage", out var vote) && vote.TryGetSingle(out var rating) && rating > 0 ? MathF.Round(rating, 1) : null,
                GetStatus(item) is 2 or 3,
                Text(item, "originalLanguage"));
        }
    }

    // 1 is unknown and 7 deleted. 2 and 3 are requested, 4 and 5 in the library, 6 is blocked.
    private static int GetStatus(JsonElement item)
        => item.TryGetProperty("mediaInfo", out var info) && info.ValueKind == JsonValueKind.Object
            && info.TryGetProperty("status", out var status) && status.TryGetInt32(out var value) ? value : 0;

    private static string Text(JsonElement item, string name)
        => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()!.Trim()
            : string.Empty;

    private async Task<int?> FindAccountAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (_accounts.TryGetValue(userId, out var known) && known.Until > DateTime.UtcNow)
        {
            return known.Account;
        }

        using var answer = await SendAsync(HttpMethod.Get, "user?take=1000", null, null, cancellationToken).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
        using var json = await ReadAsync(answer, cancellationToken).ConfigureAwait(false);
        foreach (var user in json.RootElement.GetProperty("results").EnumerateArray())
        {
            if (Guid.TryParse(Text(user, "jellyfinUserId"), out var id) && id == userId && user.GetProperty("id").TryGetInt32(out var account))
            {
                _accounts[userId] = (account, DateTime.UtcNow + KeepAccount);
                return account;
            }
        }

        return null;
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, int? account, object? body, CancellationToken cancellationToken)
    {
        var (url, key) = GetServer() ?? throw new InvalidOperationException("No Seerr server in Jellyfin Enhanced");
        using var client = _http.CreateClient();
        client.Timeout = Timeout;
        client.MaxResponseContentBufferSize = MaxResponseBytes;
        using var request = new HttpRequestMessage(method, url + "/api/v1/" + path);
        request.Headers.Add("X-Api-Key", key);
        if (account is { } id)
        {
            request.Headers.Add("X-Api-User", id.ToString(CultureInfo.InvariantCulture));
        }

        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }

        return await client.SendAsync(request, cancellationToken).ConfigureAwait(false);
    }

    private static async Task<JsonDocument> ReadAsync(HttpResponseMessage answer, CancellationToken cancellationToken)
    {
        var stream = await answer.Content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
        return await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken).ConfigureAwait(false);
    }

    private (string Url, string Key)? GetServer()
    {
        if (_plugins.GetPlugin(EnhancedId)?.Instance is not IHasPluginConfiguration { Configuration: { } config }
            || Read(config, "JellyseerrEnabled") is not true
            || Read(config, "JellyseerrApiKey") is not string { Length: > 0 } key
            || Read(config, "JellyseerrUrls") is not string urls)
        {
            return null;
        }

        var url = urls.Split(['\r', '\n', ','], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault()?.TrimEnd('/');
        return Uri.TryCreate(url, UriKind.Absolute, out var parsed) && (parsed.Scheme == Uri.UriSchemeHttp || parsed.Scheme == Uri.UriSchemeHttps)
            ? (url!, key.Trim())
            : null;
    }

    private static object? Read(object config, string name) => config.GetType().GetProperty(name)?.GetValue(config);

    /// <summary>A request.</summary>
    /// <param name="Id">Id of the request.</param>
    /// <param name="IsSeries">Whether it is for a series.</param>
    /// <param name="TmdbId">TMDb id of the title.</param>
    /// <param name="Status">Seerr status of the request.</param>
    /// <param name="Created">When it was made.</param>
    /// <param name="Updated">When something last changed.</param>
    /// <param name="ItemId">Jellyfin id of the title, or empty.</param>
    /// <param name="Media">What Seerr knows of the title and its downloads.</param>
    /// <param name="Is4k">Whether it is for the 4K version.</param>
    public sealed record SeerrRequest(int Id, bool IsSeries, int TmdbId, int Status, DateTime Created, DateTime Updated, string ItemId, JsonElement Media, bool Is4k)
    {
        /// <summary>
        /// Reads how far it is.
        /// </summary>
        /// <param name="release">First day the title can be found.</param>
        /// <param name="now">Current time, UTC.</param>
        /// <returns>The state.</returns>
        internal RequestState? Read(DateTime? release, DateTime now) => RequestState.Read(Status, Media, release, now, Is4k);
    }

    /// <summary>A title that can be requested.</summary>
    /// <param name="IsSeries">Whether it is a series.</param>
    /// <param name="TmdbId">TMDb id.</param>
    /// <param name="Name">Name.</param>
    /// <param name="Overview">Summary.</param>
    /// <param name="Poster">TMDb poster path.</param>
    /// <param name="Date">First release.</param>
    /// <param name="Rating">Rating out of ten.</param>
    /// <param name="IsRequested">Whether somebody requested it.</param>
    /// <param name="Language">Original language, such as fr.</param>
    public sealed record SeerrTitle(bool IsSeries, int TmdbId, string Name, string Overview, string Poster, DateTime? Date, float? Rating, bool IsRequested, string Language = "");
}
