using System.Net.Mime;
using System.Threading.Tasks;
using MediaBrowser.Controller.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// The signed-in user's own Jellyflix choices. A user can only reach theirs.
/// </summary>
[ApiController]
[Route("Jellyflix/Me")]
[Authorize]
public class JellyflixUserController : ControllerBase
{
    private readonly UserPreferenceStore _store;
    private readonly IAuthorizationContext _auth;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixUserController"/> class.
    /// </summary>
    /// <param name="store">Preference store.</param>
    /// <param name="auth">Authorization context.</param>
    public JellyflixUserController(UserPreferenceStore store, IAuthorizationContext auth)
    {
        _store = store;
        _auth = auth;
    }

    /// <summary>
    /// Gets the choices.
    /// </summary>
    /// <returns>The choices.</returns>
    [HttpGet]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UserChoices>> Get()
    {
        Response.Headers.CacheControl = "no-store";
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        return info.User is null ? Forbid() : new UserChoices { Audio = _store.GetAudio(info.User.Id) };
    }

    /// <summary>
    /// Saves the choices. The audio version must be present (empty explicitly
    /// means automatic); a missing or null <see cref="UserChoices.Audio"/> is
    /// rejected instead of overwriting the administrator default.
    /// </summary>
    /// <param name="choices">New choices.</param>
    /// <returns>No content.</returns>
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult> Set([FromBody] UserChoices choices)
    {
        Response.Headers.CacheControl = "no-store";
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        if (info.User is null)
        {
            return Forbid();
        }

        if (choices?.Audio is not { } audio || !UserPreferenceStore.IsValid(audio))
        {
            return BadRequest();
        }

        _store.SetAudio(info.User.Id, audio);
        return NoContent();
    }

    /// <summary>
    /// What a user can choose.
    /// </summary>
    public class UserChoices
    {
        /// <summary>
        /// Gets or sets the audio version: empty (automatic), VFQ, VFF or VO.
        /// A missing property is not the same as an explicit empty string.
        /// </summary>
        public string? Audio { get; set; }
    }
}
