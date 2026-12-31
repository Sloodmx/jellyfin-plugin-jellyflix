using System;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Fetches and keeps one logo of the settings. Only the address set by the
/// administrator is fetched, redirects are not followed, the type is read from
/// the bytes, and size and duration are bounded. Each logo has its own copy,
/// lock and backoff: they never evict or delay each other.
/// </summary>
internal sealed class LogoProxy
{
    private const int MaxBytes = 5 * 1024 * 1024;
    private static readonly TimeSpan FreshFor = TimeSpan.FromHours(6);
    private static readonly TimeSpan FailureBackoff = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan FetchTimeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan ConnectTimeout = TimeSpan.FromSeconds(5);

    private readonly string _name;
    private readonly Func<PluginConfiguration, string?> _setting;
    private readonly SemaphoreSlim _refreshLock = new(1, 1);
    private readonly object _backgroundGate = new();
    private volatile Snapshot? _snapshot;
    private Task? _backgroundRefresh;

    private LogoProxy(string name, Func<PluginConfiguration, string?> setting)
    {
        _name = name;
        _setting = setting;
    }

    /// <summary>Gets the brand logo.</summary>
    public static LogoProxy Brand { get; } = new("brand logo", c => c.BrandLogoUrl);

    /// <summary>Gets the TV logo.</summary>
    public static LogoProxy Tv { get; } = new("TV logo", c => c.TvLogoUrl);

    /// <summary>
    /// Gets the configured image, from memory when possible.
    /// </summary>
    /// <param name="logger">Logger.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The image, or null when there is none to serve.</returns>
    public async Task<Snapshot?> GetAsync(ILogger logger, CancellationToken cancellationToken)
    {
        var url = ConfiguredUrl(Plugin.Instance?.Configuration);
        if (!ConfigValidation.IsAbsoluteHttpUrl(url))
        {
            return null;
        }

        var now = DateTime.UtcNow;
        var snapshot = _snapshot;
        if (snapshot is not null && snapshot.Url == url)
        {
            if (snapshot.Bytes.Length > 0)
            {
                if (now - snapshot.FetchedUtc >= FreshFor && now >= snapshot.FailureUntilUtc)
                {
                    TriggerBackgroundRefresh(url, logger);
                }

                return snapshot;
            }

            if (now < snapshot.FailureUntilUtc)
            {
                return null;
            }
        }

        var refreshed = await RefreshAsync(url, logger, cancellationToken).ConfigureAwait(false);
        return refreshed is null || refreshed.Url != url || refreshed.Bytes.Length == 0 ? null : refreshed;
    }

    private string ConfiguredUrl(PluginConfiguration? config)
        => ((config is null ? null : _setting(config)) ?? string.Empty).Trim();

    private async Task<Snapshot?> RefreshAsync(string url, ILogger logger, CancellationToken callerToken)
    {
        await _refreshLock.WaitAsync(callerToken).ConfigureAwait(false);
        try
        {
            var config = Plugin.Instance?.Configuration;
            if (config is not null && !string.Equals(ConfiguredUrl(config), url, StringComparison.Ordinal))
            {
                // The configured URL changed while this refresh was queued: never
                // store or serve bytes for the old URL.
                return _snapshot;
            }

            var now = DateTime.UtcNow;
            var current = _snapshot;
            if (current is not null && current.Url == url)
            {
                if (current.Bytes.Length > 0 && now - current.FetchedUtc < FreshFor)
                {
                    return current;
                }

                if (now < current.FailureUntilUtc)
                {
                    return current;
                }
            }

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(callerToken);
            timeoutCts.CancelAfter(FetchTimeout);
            try
            {
                var fetched = await FetchAsync(url, logger, timeoutCts.Token).ConfigureAwait(false);
                if (fetched is not null)
                {
                    now = DateTime.UtcNow;
                    var success = new Snapshot(
                        url,
                        fetched.Bytes,
                        fetched.ContentType,
                        BuildETag(fetched.Bytes),
                        now,
                        DateTime.MinValue);
                    _snapshot = success;
                    return success;
                }

                logger.LogWarning("Jellyflix: {Logo} response rejected or unavailable", _name);
            }
            catch (OperationCanceledException) when (callerToken.IsCancellationRequested)
            {
                // The visitor disconnected: do not poison the cache or backoff.
                throw;
            }
            catch (Exception ex) when (ex is HttpRequestException
                or IOException
                or TimeoutException
                or OperationCanceledException
                or InvalidOperationException
                or UriFormatException)
            {
                logger.LogWarning(ex, "Jellyflix: {Logo} fetch failed", _name);
            }

            now = DateTime.UtcNow;
            current = _snapshot;
            Snapshot failed;
            if (current is not null && current.Url == url)
            {
                failed = current with { FailureUntilUtc = now + FailureBackoff };
            }
            else
            {
                failed = new Snapshot(url, Array.Empty<byte>(), string.Empty, string.Empty, DateTime.MinValue, now + FailureBackoff);
            }

            _snapshot = failed;
            return failed;
        }
        finally
        {
            _refreshLock.Release();
        }
    }

    private async Task<Fetched?> FetchAsync(string url, ILogger logger, CancellationToken token)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            return null;
        }

        using var handler = new SocketsHttpHandler
        {
            AllowAutoRedirect = false,
            UseCookies = false,
            ConnectTimeout = ConnectTimeout
        };
        using var client = new HttpClient(handler, disposeHandler: true)
        {
            Timeout = Timeout.InfiniteTimeSpan
        };
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        var version = typeof(LogoProxy).Assembly.GetName().Version?.ToString() ?? "1.0";
        request.Headers.TryAddWithoutValidation("User-Agent", "Jellyflix/" + version);
        request.Headers.TryAddWithoutValidation("Accept", "image/png,image/jpeg,image/gif,image/webp,image/avif");
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogWarning("Jellyflix: {Logo} host answered {Status}", _name, (int)response.StatusCode);
            return null;
        }

        if (response.Content.Headers.ContentLength is > MaxBytes)
        {
            logger.LogWarning("Jellyflix: {Logo} is larger than {Max} bytes", _name, MaxBytes);
            return null;
        }

        using var stream = await response.Content.ReadAsStreamAsync(token).ConfigureAwait(false);
        using var buffer = new MemoryStream();
        var chunk = new byte[16 * 1024];
        while (true)
        {
            var read = await stream.ReadAsync(chunk, token).ConfigureAwait(false);
            if (read == 0)
            {
                break;
            }

            if (buffer.Length + read > MaxBytes)
            {
                logger.LogWarning("Jellyflix: {Logo} exceeded {Max} bytes while downloading", _name, MaxBytes);
                return null;
            }

            buffer.Write(chunk, 0, read);
        }

        var bytes = buffer.ToArray();
        if (bytes.Length == 0)
        {
            return null;
        }

        var type = ImageMagic.Detect(bytes);
        if (type is null)
        {
            logger.LogWarning("Jellyflix: {Logo} is not a supported raster image", _name);
            return null;
        }

        return new Fetched(bytes, type);
    }

    private void TriggerBackgroundRefresh(string url, ILogger logger)
    {
        lock (_backgroundGate)
        {
            if (_backgroundRefresh is { IsCompleted: false })
            {
                return;
            }

            _backgroundRefresh = Task.Run(async () =>
            {
                try
                {
                    await RefreshAsync(url, logger, CancellationToken.None).ConfigureAwait(false);
                }
                catch (OperationCanceledException)
                {
                    // Timeout or shutdown; the failure backoff was already recorded.
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Jellyflix: {Logo} background refresh failed", _name);
                }
            });
        }
    }

    private static string BuildETag(byte[] bytes)
    {
        var hash = SHA256.HashData(bytes);
        return "\"" + Convert.ToHexString(hash.AsSpan(0, 8)).ToLowerInvariant() + "\"";
    }

    /// <summary>
    /// The last answer for an address; no bytes when it never worked.
    /// </summary>
    /// <param name="Url">Configured address.</param>
    /// <param name="Bytes">Image.</param>
    /// <param name="ContentType">Type read from the bytes.</param>
    /// <param name="ETag">Entity tag.</param>
    /// <param name="FetchedUtc">When it was fetched.</param>
    /// <param name="FailureUntilUtc">No new attempt before this time.</param>
    internal sealed record Snapshot(
        string Url,
        byte[] Bytes,
        string ContentType,
        string ETag,
        DateTime FetchedUtc,
        DateTime FailureUntilUtc);

    private sealed record Fetched(byte[] Bytes, string ContentType);
}
