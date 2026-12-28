using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Mime;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Controller.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// The welcome guide. Signed-in users only: its pages may hold private addresses.
/// </summary>
[ApiController]
[Route("Jellyflix/Welcome")]
[Authorize]
public class JellyflixWelcomeController : ControllerBase
{
    private readonly WelcomeStore _store;
    private readonly IAuthorizationContext _auth;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixWelcomeController"/> class.
    /// </summary>
    /// <param name="store">Who has seen the guide.</param>
    /// <param name="auth">Authorization context.</param>
    public JellyflixWelcomeController(WelcomeStore store, IAuthorizationContext auth)
    {
        _store = store;
        _auth = auth;
    }

    /// <summary>
    /// Gets the pages to show, and whether the guide should open by itself.
    /// </summary>
    /// <returns>The guide.</returns>
    [HttpGet]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<WelcomeGuide>> Get()
    {
        Response.Headers.CacheControl = "no-store";
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        if (info.User is null)
        {
            return Forbid();
        }

        var config = Plugin.Instance?.Configuration;
        var pages = VisiblePages(config);
        return new WelcomeGuide
        {
            Pages = pages,
            Revision = config?.WelcomeRevision ?? 0,
            Open = pages.Count > 0 && !_store.HasSeen(info.User.Id, config!.WelcomeRevision)
        };
    }

    /// <summary>
    /// Remembers that the user has closed the guide.
    /// </summary>
    /// <param name="revision">Edition the user was shown.</param>
    /// <returns>No content.</returns>
    [HttpPost("Seen")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult> Seen([FromQuery] int revision)
    {
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        if (info.User is null)
        {
            return Forbid();
        }

        _store.MarkSeen(info.User.Id, revision);
        return NoContent();
    }

    /// <summary>
    /// Pages users may see: none while the guide is off.
    /// </summary>
    /// <param name="config">Plugin configuration.</param>
    /// <returns>The pages, in order.</returns>
    internal static IReadOnlyList<WelcomePage> VisiblePages(PluginConfiguration? config)
        => config is { WelcomeEnabled: true, WelcomePages: not null }
            ? config.WelcomePages.Where(p => p.Enabled).ToArray()
            : Array.Empty<WelcomePage>();

    /// <summary>
    /// The guide, as sent to the web client.
    /// </summary>
    public class WelcomeGuide
    {
        /// <summary>
        /// Gets or sets a value indicating whether the user has yet to see it.
        /// </summary>
        public bool Open { get; set; }

        /// <summary>
        /// Gets or sets the edition, sent back once closed.
        /// </summary>
        public int Revision { get; set; }

        /// <summary>
        /// Gets or sets the pages, in order.
        /// </summary>
        public IReadOnlyList<WelcomePage> Pages { get; set; } = Array.Empty<WelcomePage>();
    }
}
