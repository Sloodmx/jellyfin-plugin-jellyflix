using System;
using System.IO;
using System.Linq;
using Jellyfin.Plugin.Jellyflix.Requests;
using MediaBrowser.Common.Extensions;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Serves the CSS-only stylesheet of the TV apps that cannot load the script.
/// </summary>
[ApiController]
[Route("Jellyflix")]
[AllowAnonymous]
public class JellyflixTvController : ControllerBase
{
    private readonly ILibraryManager _libraryManager;
    private readonly IUserManager _userManager;
    private readonly KnownAddressStore _addresses;
    private readonly RequestsChannel _requests;
    private readonly ILogger<JellyflixTvController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixTvController"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="userManager">User manager.</param>
    /// <param name="addresses">Addresses users have signed in from.</param>
    /// <param name="requests">The requests section.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixTvController(
        ILibraryManager libraryManager,
        IUserManager userManager,
        KnownAddressStore addresses,
        RequestsChannel requests,
        ILogger<JellyflixTvController> logger)
    {
        _libraryManager = libraryManager;
        _userManager = userManager;
        _addresses = addresses;
        _requests = requests;
        _logger = logger;
    }

    /// <summary>
    /// Gets the CSS-only stylesheet for Samsung Tizen and TV apps that cannot
    /// inject the script (their own Jellyfin web package, where custom CSS from
    /// Dashboard &gt; General is applied). Import it with
    /// <c>@import url("https://your-server/Jellyflix/tv.css");</c>.
    /// Served even when the skin is off: only that import line uses it.
    /// The title art is only added for addresses a user has signed in from: the
    /// one asking, or the one <see cref="BrandingTokenFilter"/> put in <c>k</c>.
    /// </summary>
    /// <returns>The stylesheet.</returns>
    [HttpGet("tv.css")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetTvCss()
    {
        Response.Headers.AccessControlAllowOrigin = "*";

        // Depends on who asks: no proxy or CDN may keep a copy.
        Response.Headers.CacheControl = "private, no-store";
        return Content(ReadTvCss() + TvLogoCss.Build(Plugin.Instance?.Configuration) + ReadRequests() + ReadArt(), "text/css; charset=utf-8");
    }

    private string ReadRequests()
        => Plugin.Instance?.Configuration is { TvRequests: true } ? RequestsCss.Build(_requests.IsFrench) : string.Empty;

    private string ReadArt()
    {
        if (Plugin.Instance?.Configuration is not { TvArt: true })
        {
            return string.Empty;
        }

        try
        {
            var users = _addresses.GetUsers(HttpContext.GetNormalizedRemoteIP())
                .Union(_addresses.GetUsers(Request.Query["k"].ToString()))
                .ToArray();
            return users.Length == 0 ? string.Empty : TvArtService.GetCss(_libraryManager, _userManager, users);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: TV art query failed");
            return string.Empty;
        }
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
        // Fail closed: if the generated tv.css is missing, only serve the
        // curated CSS-only layer (no script-only selectors from jellyflix.css).
        using var extra = WebAssets.Open("tv-extra.css");
        if (extra is null)
        {
            return string.Empty;
        }

        using var reader = new StreamReader(extra);
        var css = reader.ReadToEnd();
        return "/* Jellyflix " + typeof(JellyflixTvController).Assembly.GetName().Version + " - CSS-only fallback for TV apps */\n" + css;
    }
}
