using System;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Net.Mime;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Dto;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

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
    private static readonly SemaphoreSlim LogoLock = new(1, 1);
    private static string? _logoUrl;
    private static byte[]? _logoBytes;
    private static string _logoType = "image/png";
    private static DateTime _logoFetched;

    private readonly ILibraryManager _libraryManager;
    private readonly IHttpClientFactory _httpClientFactory;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixController"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="httpClientFactory">Http client factory.</param>
    public JellyflixController(ILibraryManager libraryManager, IHttpClientFactory httpClientFactory)
    {
        _libraryManager = libraryManager;
        _httpClientFactory = httpClientFactory;
    }

    /// <summary>
    /// Gets the configured brand logo through this server, so the web client
    /// can read its pixels and crop the empty margins. Only the address set in
    /// the plugin settings is fetched: this is not an open proxy.
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The image.</returns>
    [HttpGet("BrandLogo")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult> GetBrandLogo(CancellationToken cancellationToken)
    {
        var url = (Plugin.Instance?.Configuration.BrandLogoUrl ?? string.Empty).Trim();
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
        {
            return NotFound();
        }

        await LogoLock.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            if (_logoBytes is null || _logoUrl != url || DateTime.UtcNow - _logoFetched > TimeSpan.FromHours(6))
            {
                var client = _httpClientFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(15);
                using var resp = await client.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, cancellationToken).ConfigureAwait(false);
                var type = resp.Content.Headers.ContentType?.MediaType ?? string.Empty;
                if (!resp.IsSuccessStatusCode || !type.StartsWith("image/", StringComparison.OrdinalIgnoreCase)
                    || (resp.Content.Headers.ContentLength ?? 0) > MaxLogoBytes)
                {
                    return NotFound();
                }

                var bytes = await resp.Content.ReadAsByteArrayAsync(cancellationToken).ConfigureAwait(false);
                if (bytes.Length > MaxLogoBytes)
                {
                    return NotFound();
                }

                _logoBytes = bytes;
                _logoType = type;
                _logoUrl = url;
                _logoFetched = DateTime.UtcNow;
            }

            Response.Headers.CacheControl = "public, max-age=3600";
            return File(_logoBytes, _logoType);
        }
        catch (HttpRequestException)
        {
            return NotFound();
        }
        catch (TaskCanceledException)
        {
            return NotFound();
        }
        finally
        {
            LogoLock.Release();
        }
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
    /// Gets the bundled Inter font (SIL Open Font License).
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

        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        return File(stream, "font/woff2");
    }

    /// <summary>
    /// Gets the settings the web client needs. Contains no secret.
    /// </summary>
    /// <returns>The public settings.</returns>
    [HttpGet("Config")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<PluginConfiguration> GetConfig()
    {
        // Every setting is a display preference: nothing here is secret, so
        // the web client gets the whole object and new settings need no
        // change in this controller.
        Response.Headers.CacheControl = "no-cache";
        return Plugin.Instance?.Configuration ?? new PluginConfiguration();
    }

    /// <summary>
    /// Gets random movie and series ids that have a backdrop, for the sign-in page.
    /// Returns an empty list unless the administrator enabled the option.
    /// Parental ratings above "teen" are skipped because nobody is signed in yet.
    /// </summary>
    /// <returns>Item ids.</returns>
    [HttpGet("LoginBackdrops")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<string[]> GetLoginBackdrops()
    {
        Response.Headers.CacheControl = "no-store";
        var c = Plugin.Instance?.Configuration;
        if (c is null || !string.Equals(c.LoginBackground, "PosterWall", System.StringComparison.Ordinal))
        {
            return System.Array.Empty<string>();
        }

        var items = _libraryManager.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Series],
            Recursive = true,
            IsVirtualItem = false,
            DtoOptions = new DtoOptions(false),
            ImageTypes = [ImageType.Primary],
            MaxParentalRating = new MediaBrowser.Model.Entities.ParentalRatingScore(13, null),
            OrderBy = [(ItemSortBy.Random, SortOrder.Ascending)],
            Limit = 40
        });

        return items.Select(i => i.Id.ToString("N", System.Globalization.CultureInfo.InvariantCulture)).ToArray();
    }

    /// <summary>
    /// Gets a CSS-only version of the skin for TV apps that run the web client
    /// from their own package (Samsung Tizen, LG webOS): the script cannot be
    /// injected there, but Jellyfin's custom CSS (Branding) is applied. Import
    /// it from Dashboard > General > Custom CSS with
    /// <c>@import url("https://your-server/Jellyflix/tv.css");</c>.
    /// Rules are scoped to the TV layout, so browsers are not affected.
    /// </summary>
    /// <returns>The stylesheet.</returns>
    [HttpGet("tv.css")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetTvCss()
    {
        var css = TvCss.Value;
        Response.Headers.CacheControl = "public, max-age=3600";
        Response.Headers.AccessControlAllowOrigin = "*";
        return Content(css, "text/css; charset=utf-8");
    }

    private static readonly Lazy<string> TvCss = new(BuildTvCss);

    private static string BuildTvCss()
    {
        using var stream = WebAssets.Open("jellyflix.css");
        if (stream is null)
        {
            return string.Empty;
        }

        using var reader = new System.IO.StreamReader(stream);
        var css = reader.ReadToEnd();

        // No script on TV apps: drop the boot curtain (it waits for the script).
        css = System.Text.RegularExpressions.Regex.Replace(css, @"html:not\(\.amb-ready\)[^{]*\{[^}]*\}", string.Empty);

        // Settings the script would turn on by default. Not .amb-hide-mymedia:
        // without the script's menu, the library tiles are the only way to
        // reach Movies and TV Shows (tv-extra.css turns them into buttons).
        foreach (var flag in new[] { ".amb-player-skin", ".amb-episodes", ".amb-newbadges", ".amb-pause-screen" })
        {
            css = css.Replace("html.jellyflix" + flag, "html.jellyflix", StringComparison.Ordinal);
        }

        // Scope to the TV layout (set by the web client itself, no script needed).
        css = css.Replace("html.jellyflix", "html.layout-tv", StringComparison.Ordinal);

        // TV-app-only layout tweaks for the stock screens (header, rows, details, grids).
        using (var extra = WebAssets.Open("tv-extra.css"))
        {
            if (extra is not null)
            {
                using var er = new System.IO.StreamReader(extra);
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
        Response.Headers.CacheControl = Request.Query.ContainsKey("v") ? "public, max-age=31536000, immutable" : "no-cache";
        return File(stream, contentType + "; charset=utf-8");
    }
}
