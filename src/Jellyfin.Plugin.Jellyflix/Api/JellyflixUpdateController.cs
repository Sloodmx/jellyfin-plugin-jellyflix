using System;
using System.Net.Mime;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Administrator-only endpoints to check for and install Jellyflix plugin
/// updates from the fixed GitHub release channels. Nothing runs automatically;
/// both actions require an explicit request and responses are never cached.
/// </summary>
[ApiController]
[Route("Jellyflix/Update")]
[Authorize]
public class JellyflixUpdateController : ControllerBase
{
    private readonly PluginUpdateService _updateService;
    private readonly ILogger<JellyflixUpdateController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixUpdateController"/> class.
    /// </summary>
    /// <param name="updateService">Plugin update service.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixUpdateController(PluginUpdateService updateService, ILogger<JellyflixUpdateController> logger)
    {
        _updateService = updateService;
        _logger = logger;
    }

    /// <summary>
    /// Checks the requested (or configured) update channel for a newer plugin
    /// release, or for a dev build with a different DLL hash.
    /// </summary>
    /// <param name="channel">Optional channel: "latest" or "dev"; omitted uses the configured channel.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Update status.</returns>
    [HttpGet("Check")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(typeof(PluginUpdateStatusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status502BadGateway)]
    public async Task<ActionResult<PluginUpdateStatusDto>> Check(
        [FromQuery] string? channel,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        if (!AvatarGuardFilter.IsAdministrator(HttpContext.User))
        {
            return Error(StatusCodes.Status403Forbidden, "Forbidden", "Administrator access is required.");
        }

        string resolved;
        if (channel is null)
        {
            resolved = PluginUpdateService.ResolveConfiguredChannel();
        }
        else if (!PluginUpdateService.TryParseRequestedChannel(channel, out resolved))
        {
            return Error(StatusCodes.Status400BadRequest, "Invalid channel", "channel must be 'latest' or 'dev'.");
        }

        try
        {
            var status = await _updateService.CheckAsync(resolved, cancellationToken).ConfigureAwait(false);
            return Ok(status);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (PluginUpdateException ex)
        {
            _logger.LogWarning(ex, "Jellyflix update check failed for channel {Channel}", resolved);
            return Error(StatusCodes.Status502BadGateway, "Update check failed", ex.Message);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Jellyflix update check failed unexpectedly for channel {Channel}", resolved);
            return Error(StatusCodes.Status502BadGateway, "Update check failed", "The update service encountered an unexpected error.");
        }
    }

    /// <summary>
    /// Downloads, verifies and installs the available update for the requested
    /// (or configured) channel, keeping a backup of the current plugin folder.
    /// </summary>
    /// <param name="channel">Optional channel: "latest" or "dev"; omitted uses the configured channel.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Installation result.</returns>
    [HttpPost("Install")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(typeof(PluginInstallResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status502BadGateway)]
    public async Task<ActionResult<PluginInstallResultDto>> Install(
        [FromQuery] string? channel,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "no-store";
        if (!AvatarGuardFilter.IsAdministrator(HttpContext.User))
        {
            return Error(StatusCodes.Status403Forbidden, "Forbidden", "Administrator access is required.");
        }

        string resolved;
        if (channel is null)
        {
            resolved = PluginUpdateService.ResolveConfiguredChannel();
        }
        else if (!PluginUpdateService.TryParseRequestedChannel(channel, out resolved))
        {
            return Error(StatusCodes.Status400BadRequest, "Invalid channel", "channel must be 'latest' or 'dev'.");
        }

        try
        {
            var result = await _updateService.InstallAsync(resolved, cancellationToken).ConfigureAwait(false);
            return Ok(result);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (PluginUpdateException ex) when (ex.IsConflict)
        {
            _logger.LogWarning(ex, "Jellyflix update install conflict for channel {Channel}", resolved);
            return Error(StatusCodes.Status409Conflict, "Update already in progress", ex.Message);
        }
        catch (PluginUpdateException ex)
        {
            _logger.LogWarning(ex, "Jellyflix update install failed for channel {Channel}", resolved);
            return Error(StatusCodes.Status502BadGateway, "Update installation failed", ex.Message);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Jellyflix update install failed unexpectedly for channel {Channel}", resolved);
            return Error(StatusCodes.Status502BadGateway, "Update installation failed", "The update service encountered an unexpected error.");
        }
    }

    private ObjectResult Error(int statusCode, string title, string detail)
    {
        return StatusCode(statusCode, new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail
        });
    }
}
