using System;
using System.Linq;
using System.Net.Http;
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
    private const string LogoCacheControl = "no-cache";
    private const string AssetImmutableCacheControl = "public, max-age=31536000, immutable";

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
    public Task<ActionResult> GetBrandLogo(CancellationToken cancellationToken)
        => GetLogoAsync(LogoProxy.Brand, cancellationToken);

    /// <summary>
    /// Gets the logo of the TV layout: the TV logo, or the brand logo when no
    /// TV logo is set. Same rules as <see cref="GetBrandLogo"/>.
    /// </summary>
    /// <param name="fallback">Whether to answer with Jellyfin's logo when the image
    /// is unavailable. A stylesheet cannot tell, and would leave an empty space.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The image.</returns>
    [HttpGet("TvLogo")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetTvLogo([FromQuery] bool fallback, CancellationToken cancellationToken)
    {
        var proxy = string.IsNullOrWhiteSpace(Plugin.Instance?.Configuration.TvLogoUrl) ? LogoProxy.Brand : LogoProxy.Tv;
        var result = await GetLogoAsync(proxy, cancellationToken).ConfigureAwait(false);
        if (fallback && result is NotFoundResult)
        {
            result = GetJellyfinLogo();
            Response.Headers.CacheControl = "no-store";
        }

        return result;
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
        if (c is null
            || !c.Enabled
            || !string.Equals(c.LoginBackground, "PosterWall", StringComparison.Ordinal))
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

    private async Task<ActionResult> GetLogoAsync(LogoProxy proxy, CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        var snapshot = await proxy.GetAsync(_logger, cancellationToken).ConfigureAwait(false);
        return snapshot is null ? NotFound() : ServeLogo(snapshot);
    }

    private ActionResult ServeLogo(LogoProxy.Snapshot snapshot)
    {
        var etag = snapshot.ETag;
        Response.Headers.ETag = etag;
        Response.Headers.CacheControl = LogoCacheControl;
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
        if (IsNotModified(Request.Headers.IfNoneMatch, etag))
        {
            Response.ContentLength = null;
            return StatusCode(StatusCodes.Status304NotModified);
        }

        return File(snapshot.Bytes, snapshot.ContentType);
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
}
