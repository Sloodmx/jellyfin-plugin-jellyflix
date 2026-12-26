using System;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Primitives;
using System.Net.Mime;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Serves the skin assets and its public settings.
/// </summary>
[ApiController]
[Route("Jellyflix")]
[AllowAnonymous]
public class JellyflixController : ControllerBase
{
    private const int MaxLogoBytes = 5 * 1024 * 1024;
    private const string LogoFreshCacheControl = "public, max-age=3600";
    private const string LogoStaleCacheControl = "public, max-age=300";
    private const string AssetImmutableCacheControl = "public, max-age=31536000, immutable";
    private static readonly TimeSpan LogoFreshFor = TimeSpan.FromHours(6);
    private static readonly TimeSpan LogoFailureBackoff = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan LogoFetchTimeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan LogoConnectTimeout = TimeSpan.FromSeconds(5);
    private static readonly SemaphoreSlim LogoRefreshLock = new(1, 1);
    private static readonly object BackgroundGate = new();
    private static volatile LogoSnapshot? _logo;
    private static Task? _backgroundRefresh;

    private readonly ILibraryManager _libraryManager;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<JellyflixController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixController"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="httpClientFactory">Http client factory.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixController(
        ILibraryManager libraryManager,
        IHttpClientFactory httpClientFactory,
        ILogger<JellyflixController> logger)
    {
        _libraryManager = libraryManager;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    /// <summary>
    /// Gets the configured brand logo through this server, so the web client
    /// can read its pixels and crop the empty margins. Only the address set in
    /// the plugin settings is fetched: this is not an open proxy. Only raster
    /// images (PNG, JPEG, GIF, WebP, AVIF) are accepted and verified from their
    /// magic bytes; redirects are not followed and the response size and
    /// duration are bounded. Successful responses carry an ETag and are cached;
    /// failures back off and serve the last good bytes when the URL is unchanged.
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The image.</returns>
    [HttpGet("BrandLogo")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetBrandLogo(CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        var url = (Plugin.Instance?.Configuration.BrandLogoUrl ?? string.Empty).Trim();
        if (!ConfigValidation.IsAbsoluteHttpUrl(url))
        {
            return NotFound();
        }

        var now = DateTime.UtcNow;
        var snapshot = _logo;
        if (snapshot is not null && snapshot.Url == url)
        {
            if (snapshot.Bytes.Length > 0 && now - snapshot.FetchedUtc < LogoFreshFor)
            {
                return ServeLogo(snapshot, fresh: true);
            }

            if (snapshot.Bytes.Length > 0)
            {
                if (now >= snapshot.FailureUntilUtc)
                {
                    TriggerBackgroundRefresh(url);
                }

                return ServeLogo(snapshot, fresh: false);
            }

            if (now < snapshot.FailureUntilUtc)
            {
                return NotFound();
            }
        }

        var refreshed = await RefreshAsync(url, cancellationToken).ConfigureAwait(false);
        if (refreshed is null || refreshed.Url != url || refreshed.Bytes.Length == 0)
        {
            return NotFound();
        }

        return ServeLogo(refreshed, fresh: DateTime.UtcNow - refreshed.FetchedUtc < LogoFreshFor);
    }

    /// <summary>
    /// Gets the stylesheet.
    /// </summary>
    /// <returns>The css file.</returns>
    [HttpGet("jellyflix.css")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetCss() => Asset("jellyflix.css", "text/css");

    /// <summary>
    /// Gets the script.
    /// </summary>
    /// <returns>The js file.</returns>
    [HttpGet("jellyflix.js")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetJs() => Asset("jellyflix.js", "application/javascript");

    /// <summary>
    /// Gets Jellyfin's default banner logo (mark and wordmark), used when the
    /// administrator configured neither a brand logo nor a brand name.
    /// Served from this plugin so it stays self-origin (CSP-safe) and looks
    /// the same on desktop, mobile, TV and the sign-in page.
    /// </summary>
    /// <returns>The png file.</returns>
    [HttpGet("jellyfin-logo.png")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetJellyfinLogo()
    {
        var stream = WebAssets.Open("jellyfin-logo.png");
        if (stream is null)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = Request.Query.ContainsKey("v") ? AssetImmutableCacheControl : "public, max-age=3600";
        return File(stream, "image/png");
    }

    /// <summary>
    /// Gets the bundled Inter font (SIL Open Font License). Cross-origin
    /// requests are allowed because TV stylesheets may live on another origin;
    /// only versioned requests are cached as immutable.
    /// </summary>
    /// <returns>The woff2 file.</returns>
    [HttpGet("fonts/InterVariable.woff2")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetFont()
    {
        var stream = WebAssets.Open("fonts.InterVariable.woff2");
        if (stream is null)
        {
            return NotFound();
        }

        Response.Headers.AccessControlAllowOrigin = "*";
        Response.Headers.CacheControl = Request.Query.ContainsKey("v") ? AssetImmutableCacheControl : "no-cache";
        return File(stream, "font/woff2");
    }

    /// <summary>
    /// Gets the settings the web client needs. This is an explicit allowlist of
    /// display preferences; secrets (TMDb API key, poster wall library ids) are
    /// never included. Absolute remote logo URLs are rewritten to the local
    /// proxy path so their host and query tokens stay private.
    /// </summary>
    /// <returns>The public settings.</returns>
    [HttpGet("Config")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<PublicJellyflixConfig> GetConfig()
    {
        Response.Headers.CacheControl = "no-cache";
        var config = Plugin.Instance?.Configuration ?? new PluginConfiguration();
        return PublicJellyflixConfig.From(config);
    }

    /// <summary>
    /// Gets random movie and series ids that have a primary image, for the
    /// sign-in page poster wall. Returns an empty list unless the poster wall is
    /// selected and at least one top-level library is explicitly allowed in
    /// <c>PosterWallLibraryIds</c>. Only titles rated 13 or under are used;
    /// unrated titles are skipped. The candidate pool is cached for 10 minutes
    /// and each request shuffles it in memory.
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Item ids.</returns>
    [HttpGet("LoginBackdrops")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<string[]>> GetLoginBackdrops(CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        var c = Plugin.Instance?.Configuration;
        if (c is null || !string.Equals(c.LoginBackground, "PosterWall", StringComparison.Ordinal))
        {
            return Array.Empty<string>();
        }

        var allowed = ConfigValidation.ParseGuids(c.PosterWallLibraryIds);
        if (allowed.Length == 0)
        {
            return Array.Empty<string>();
        }

        try
        {
            var ids = await PosterWallService.GetShuffledAsync(_libraryManager, allowed, cancellationToken).ConfigureAwait(false);
            Response.Headers.CacheControl = "public, max-age=60";
            return ids;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: poster wall query failed");
            Response.Headers.CacheControl = "no-store";
            return Array.Empty<string>();
        }
    }

    /// <summary>
    /// Gets the CSS-only stylesheet for Samsung Tizen and TV apps that cannot
    /// inject the script (their own Jellyfin web package, where custom CSS from
    /// Dashboard &gt; General is applied). Import it with
    /// <c>@import url("https://your-server/Jellyflix/tv.css");</c>.
    /// Returns an empty stylesheet when the plugin is disabled.
    /// </summary>
    /// <returns>The stylesheet.</returns>
    [HttpGet("tv.css")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetTvCss()
    {
        Response.Headers.AccessControlAllowOrigin = "*";
        var config = Plugin.Instance?.Configuration;
        if (config is null || !config.Enabled)
        {
            Response.Headers.CacheControl = "no-cache";
            return Content(string.Empty, "text/css; charset=utf-8");
        }

        var css = ReadTvCss();
        Response.Headers.CacheControl = Request.Query.ContainsKey("v")
            ? "public, max-age=3600"
            : "public, max-age=300";
        return Content(css, "text/css; charset=utf-8");
    }

    private static string ReadTvCss()
    {
        using var tv = WebAssets.Open("tv.css");
        if (tv is not null)
        {
            using var tvReader = new StreamReader(tv);
            return tvReader.ReadToEnd();
        }

        return BuildFallbackTvCss();
    }

    private static string BuildFallbackTvCss()
    {
        using var stream = WebAssets.Open("jellyflix.css");
        if (stream is null)
        {
            return string.Empty;
        }

        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        // No script on TV apps: drop the boot curtain (it waits for the script).
        css = Regex.Replace(css, @"html:not\(\.amb-ready\)[^{]*\{[^}]*\}", string.Empty);

        // Scope to the TV layout (set by the web client itself, no script needed).
        css = css.Replace("html.jellyflix", "html.layout-tv", StringComparison.Ordinal);

        // TV-app-only layout tweaks for the stock screens (header, rows, details, grids).
        using (var extra = WebAssets.Open("tv-extra.css"))
        {
            if (extra is not null)
            {
                using var er = new StreamReader(extra);
                css += "\n" + er.ReadToEnd();
            }
        }

        return "/* Jellyflix " + typeof(JellyflixController).Assembly.GetName().Version + " - CSS-only build for TV apps */\n" + css;
    }

    private ActionResult Asset(string name, string contentType)
    {
        var stream = WebAssets.Open(name);
        if (stream is null)
        {
            return NotFound();
        }

        // The url carries a content hash, so a long cache is safe.
        Response.Headers.CacheControl = Request.Query.ContainsKey("v") ? AssetImmutableCacheControl : "no-cache";
        return File(stream, contentType + "; charset=utf-8");
    }

    private ActionResult ServeLogo(LogoSnapshot snapshot, bool fresh)
    {
        var etag = snapshot.ETag;
        Response.Headers.ETag = etag;
        Response.Headers.CacheControl = fresh ? LogoFreshCacheControl : LogoStaleCacheControl;
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
        if (IsNotModified(Request.Headers.IfNoneMatch, etag))
        {
            Response.ContentLength = null;
            return StatusCode(StatusCodes.Status304NotModified);
        }

        return File(snapshot.Bytes, snapshot.ContentType);
    }

    private async Task<LogoSnapshot?> RefreshAsync(string url, CancellationToken callerToken)
    {
        await LogoRefreshLock.WaitAsync(callerToken).ConfigureAwait(false);
        try
        {
            var config = Plugin.Instance?.Configuration;
            if (config is not null && !string.Equals((config.BrandLogoUrl ?? string.Empty).Trim(), url, StringComparison.Ordinal))
            {
                // The configured URL changed while this refresh was queued: never
                // store or serve bytes for the old URL.
                return _logo;
            }

            var now = DateTime.UtcNow;
            var current = _logo;
            if (current is not null && current.Url == url)
            {
                if (current.Bytes.Length > 0 && now - current.FetchedUtc < LogoFreshFor)
                {
                    return current;
                }

                if (now < current.FailureUntilUtc)
                {
                    return current;
                }
            }

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(callerToken);
            timeoutCts.CancelAfter(LogoFetchTimeout);
            try
            {
                var fetched = await FetchLogoAsync(url, timeoutCts.Token).ConfigureAwait(false);
                if (fetched is not null)
                {
                    now = DateTime.UtcNow;
                    var success = new LogoSnapshot(
                        url,
                        fetched.Bytes,
                        fetched.ContentType,
                        BuildETag(fetched.Bytes),
                        now,
                        DateTime.MinValue);
                    _logo = success;
                    return success;
                }

                _logger.LogWarning("Jellyflix: brand logo response rejected or unavailable");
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
                _logger.LogWarning(ex, "Jellyflix: brand logo fetch failed");
            }

            now = DateTime.UtcNow;
            current = _logo;
            LogoSnapshot failed;
            if (current is not null && current.Url == url)
            {
                failed = current with { FailureUntilUtc = now + LogoFailureBackoff };
            }
            else
            {
                failed = new LogoSnapshot(url, Array.Empty<byte>(), string.Empty, string.Empty, DateTime.MinValue, now + LogoFailureBackoff);
            }

            _logo = failed;
            return failed;
        }
        finally
        {
            LogoRefreshLock.Release();
        }
    }

    private async Task<FetchedLogo?> FetchLogoAsync(string url, CancellationToken token)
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
            ConnectTimeout = LogoConnectTimeout
        };
        using var client = new HttpClient(handler, disposeHandler: true)
        {
            Timeout = Timeout.InfiniteTimeSpan
        };
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        var version = typeof(JellyflixController).Assembly.GetName().Version?.ToString() ?? "1.0";
        request.Headers.TryAddWithoutValidation("User-Agent", "Jellyflix/" + version);
        request.Headers.TryAddWithoutValidation("Accept", "image/png,image/jpeg,image/gif,image/webp,image/avif");
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Jellyflix: brand logo host answered {Status}", (int)response.StatusCode);
            return null;
        }

        if (response.Content.Headers.ContentLength is > MaxLogoBytes)
        {
            _logger.LogWarning("Jellyflix: brand logo is larger than {Max} bytes", MaxLogoBytes);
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

            if (buffer.Length + read > MaxLogoBytes)
            {
                _logger.LogWarning("Jellyflix: brand logo exceeded {Max} bytes while downloading", MaxLogoBytes);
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
            _logger.LogWarning("Jellyflix: brand logo is not a supported raster image");
            return null;
        }

        return new FetchedLogo(bytes, type);
    }

    private void TriggerBackgroundRefresh(string url)
    {
        lock (BackgroundGate)
        {
            if (_backgroundRefresh is { IsCompleted: false })
            {
                return;
            }

            _backgroundRefresh = Task.Run(async () =>
            {
                try
                {
                    await RefreshAsync(url, CancellationToken.None).ConfigureAwait(false);
                }
                catch (OperationCanceledException)
                {
                    // Timeout or shutdown; the failure backoff was already recorded.
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Jellyflix: brand logo background refresh failed");
                }
            });
        }
    }

    private static string BuildETag(byte[] bytes)
    {
        var hash = SHA256.HashData(bytes);
        return "\"" + Convert.ToHexString(hash.AsSpan(0, 8)).ToLowerInvariant() + "\"";
    }

    private static bool IsNotModified(StringValues ifNoneMatch, string etag)
    {
        if (StringValues.IsNullOrEmpty(ifNoneMatch) || string.IsNullOrEmpty(etag))
        {
            return false;
        }

        var expected = NormalizeETag(etag);
        foreach (var header in ifNoneMatch)
        {
            if (string.IsNullOrEmpty(header))
            {
                continue;
            }

            foreach (var part in header.Split(','))
            {
                var token = part.Trim();
                if (token == "*" || string.Equals(NormalizeETag(token), expected, StringComparison.Ordinal))
                {
                    return true;
                }
            }
        }

        return false;
    }

    private static string NormalizeETag(string value)
    {
        var trimmed = value.Trim();
        return trimmed.StartsWith("W/", StringComparison.OrdinalIgnoreCase) ? trimmed[2..].Trim() : trimmed;
    }

    private sealed record LogoSnapshot(
        string Url,
        byte[] Bytes,
        string ContentType,
        string ETag,
        DateTime FetchedUtc,
        DateTime FailureUntilUtc);

    private sealed record FetchedLogo(byte[] Bytes, string ContentType);
}
