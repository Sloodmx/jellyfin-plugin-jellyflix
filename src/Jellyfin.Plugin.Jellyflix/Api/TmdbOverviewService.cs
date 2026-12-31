using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// The summary of a title from TMDb in the best language it has one in: the one
/// asked for, the same language of another country, English, then the title's own.
/// One request per title, cached, titles without a summary included.
/// </summary>
internal static class TmdbOverviewService
{
    private const int MaxEntries = 4096;
    private const int MaxResponseBytes = 4 * 1024 * 1024;
    private static readonly TimeSpan SuccessTtl = TimeSpan.FromHours(6);
    private static readonly TimeSpan FailureTtl = TimeSpan.FromSeconds(4);
    private static readonly TimeSpan FetchTimeout = TimeSpan.FromSeconds(10);
    private static readonly SemaphoreSlim Gate = new(4, 4);
    private static readonly ConcurrentDictionary<string, Lazy<Task<Entry>>> Cache = new(StringComparer.Ordinal);

    // A null overview is a failure, an empty one a title without a summary.
    private sealed record Entry(string? Overview, DateTime ExpiresUtc);

    /// <summary>
    /// Whether TMDb has this kind of title.
    /// </summary>
    /// <param name="type">Kind of title.</param>
    /// <returns>True for tv, movie and collection.</returns>
    internal static bool IsKnownType(string? type) => type is "tv" or "movie" or "collection";

    /// <summary>
    /// Gets the summary of a title.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="apiKey">TMDb API key.</param>
    /// <param name="type">Kind of title, see <see cref="IsKnownType"/>.</param>
    /// <param name="id">TMDb id.</param>
    /// <param name="language">Language such as fr or fr-CA.</param>
    /// <param name="cancellationToken">Stops waiting, not the shared request.</param>
    /// <returns>The summary, empty when the title has none, or null when TMDb did not answer.</returns>
    internal static async Task<string?> GetAsync(
        IHttpClientFactory httpClientFactory,
        string apiKey,
        string type,
        int id,
        string language,
        CancellationToken cancellationToken)
    {
        var path = type + "/" + id.ToString(CultureInfo.InvariantCulture);
        var key = path + "|" + language.ToLowerInvariant() + "|" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(apiKey)).AsSpan(0, 8));
        if (Cache.TryGetValue(key, out var known) && known.Value.IsCompleted && known.Value.Result.ExpiresUtc <= DateTime.UtcNow)
        {
            Cache.TryRemove(new KeyValuePair<string, Lazy<Task<Entry>>>(key, known));
        }

        if (Cache.Count >= MaxEntries)
        {
            Cache.Clear();
        }

        var lazy = Cache.GetOrAdd(key, _ => new Lazy<Task<Entry>>(
            () => Task.Run(() => FetchAsync(httpClientFactory, apiKey, path, language), CancellationToken.None)));
        return (await lazy.Value.WaitAsync(cancellationToken).ConfigureAwait(false)).Overview;
    }

    /// <summary>
    /// Picks the summary to show from a TMDb answer that includes the translations.
    /// </summary>
    /// <param name="root">TMDb title details.</param>
    /// <param name="language">Language such as fr or fr-CA.</param>
    /// <returns>The summary, or an empty string.</returns>
    internal static string Pick(JsonElement root, string language)
    {
        var texts = new List<(string Language, string Country, string Overview)>();
        if (root.TryGetProperty("translations", out var all) && all.ValueKind == JsonValueKind.Object
            && all.TryGetProperty("translations", out var list) && list.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in list.EnumerateArray().Where(i => i.ValueKind == JsonValueKind.Object))
            {
                if (item.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Object && Text(data, "overview") is { Length: > 0 } text)
                {
                    texts.Add((Text(item, "iso_639_1"), Text(item, "iso_3166_1"), text));
                }
            }
        }

        var parts = language.Split('-');
        var country = parts.Length > 1 ? parts[^1] : string.Empty;
        return Find(parts[0], country)
            ?? Find("en", "US")
            ?? Find(Text(root, "original_language"), string.Empty)
            ?? Text(root, "overview");

        // The country asked for, else the main one (fr-FR), else any.
        string? Find(string code, string region)
            => texts.Where(t => Same(t.Language, code))
                .OrderBy(t => Same(t.Country, region) ? 0 : Same(t.Country, code) ? 1 : 2)
                .Select(t => t.Overview)
                .FirstOrDefault();
    }

    private static async Task<Entry> FetchAsync(IHttpClientFactory httpClientFactory, string apiKey, string path, string language)
    {
        using var timeout = new CancellationTokenSource(FetchTimeout);
        var entered = false;
        try
        {
            await Gate.WaitAsync(timeout.Token).ConfigureAwait(false);
            entered = true;
            using var client = httpClientFactory.CreateClient();
            client.MaxResponseContentBufferSize = MaxResponseBytes;
            var url = "https://api.themoviedb.org/3/" + path + "?api_key=" + Uri.EscapeDataString(apiKey) + "&append_to_response=translations";
            using var answer = await client.GetAsync(new Uri(url), timeout.Token).ConfigureAwait(false);
            if (answer.StatusCode == HttpStatusCode.NotFound)
            {
                return new Entry(string.Empty, DateTime.UtcNow + SuccessTtl);
            }

            if (answer.IsSuccessStatusCode)
            {
                var stream = await answer.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false);
                using var json = await JsonDocument.ParseAsync(stream, cancellationToken: timeout.Token).ConfigureAwait(false);
                if (json.RootElement.ValueKind == JsonValueKind.Object)
                {
                    return new Entry(Pick(json.RootElement, language), DateTime.UtcNow + SuccessTtl);
                }
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or IOException or JsonException or OperationCanceledException)
        {
            // Same as an error answer: tried again soon.
        }
        finally
        {
            if (entered)
            {
                Gate.Release();
            }
        }

        return new Entry(null, DateTime.UtcNow + FailureTtl);
    }

    private static bool Same(string a, string b) => string.Equals(a, b, StringComparison.OrdinalIgnoreCase);

    private static string Text(JsonElement item, string name)
        => item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : string.Empty;
}
