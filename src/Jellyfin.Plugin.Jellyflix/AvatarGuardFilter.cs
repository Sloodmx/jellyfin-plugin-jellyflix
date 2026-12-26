using System;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// When <c>HideAvatarChange</c> is on, refuses profile picture uploads and
/// deletions (POST/DELETE <c>/UserImage</c> and the legacy
/// <c>/Users/{id}/Images/...</c> routes) for non-administrators. Runs as an
/// MVC action filter, after routing, authentication and Jellyfin's own checks,
/// and reads the caller from <see cref="HttpContext.User"/> claims.
/// </summary>
public class AvatarGuardFilter : IAsyncActionFilter
{
    private readonly ILogger<AvatarGuardFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="AvatarGuardFilter"/> class.
    /// </summary>
    /// <param name="logger">Logger.</param>
    public AvatarGuardFilter(ILogger<AvatarGuardFilter> logger)
    {
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var cfg = Plugin.Instance?.Configuration;
        if (cfg is { HideAvatarChange: true }
            && IsAvatarWrite(context.ActionDescriptor, context.HttpContext.Request)
            && !IsAdministrator(context.HttpContext.User))
        {
            var name = context.HttpContext.User?.Identity?.Name;
            _logger.LogInformation(
                "Jellyflix: profile picture change refused for {User}",
                string.IsNullOrEmpty(name) ? "anonymous" : name);
            context.Result = new StatusCodeResult(StatusCodes.Status403Forbidden);
            return;
        }

        await next().ConfigureAwait(false);
    }

    /// <summary>
    /// Whether the matched action writes a user profile image. Routing removes
    /// trailing slashes and normalizes casing before the action is selected, so
    /// the matched action descriptor is authoritative.
    /// </summary>
    /// <param name="descriptor">The matched action descriptor.</param>
    /// <param name="request">The request.</param>
    /// <returns>True for avatar uploads and deletions.</returns>
    public static bool IsAvatarWrite(ActionDescriptor? descriptor, HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!HttpMethods.IsPost(request.Method) && !HttpMethods.IsDelete(request.Method))
        {
            return false;
        }

        if (descriptor is not ControllerActionDescriptor controller
            || !string.Equals(controller.ControllerName, "Image", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        return controller.ActionName.Contains("UserImage", StringComparison.OrdinalIgnoreCase)
            || controller.AttributeRouteInfo?.Template?.Contains("UserImage", StringComparison.OrdinalIgnoreCase) == true;
    }

    /// <summary>
    /// Whether the principal is a Jellyfin administrator or an API key, from
    /// the claims Jellyfin's authentication handler puts on the request.
    /// </summary>
    /// <param name="user">The request principal.</param>
    /// <returns>True for administrators and API keys.</returns>
    public static bool IsAdministrator(ClaimsPrincipal? user)
    {
        if (user?.Identity?.IsAuthenticated != true)
        {
            return false;
        }

        foreach (var claim in user.Claims)
        {
            if (string.Equals(claim.Type, "Jellyfin-IsApiKey", StringComparison.OrdinalIgnoreCase)
                && bool.TryParse(claim.Value, out var isApiKey) && isApiKey)
            {
                return true;
            }

            if ((string.Equals(claim.Type, ClaimTypes.Role, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(claim.Type, "role", StringComparison.OrdinalIgnoreCase))
                && string.Equals(claim.Value, "Administrator", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }
}
