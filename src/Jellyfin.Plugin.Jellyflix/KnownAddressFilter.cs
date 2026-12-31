using System;
using System.Security.Claims;
using MediaBrowser.Common.Extensions;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Notes the address of signed-in users while <c>TvArt</c> is on, and forgets
/// them all once it is off. Runs after authentication, so only a valid session
/// counts.
/// </summary>
public class KnownAddressFilter : IActionFilter
{
    private readonly KnownAddressStore _addresses;

    /// <summary>
    /// Initializes a new instance of the <see cref="KnownAddressFilter"/> class.
    /// </summary>
    /// <param name="addresses">Address store.</param>
    public KnownAddressFilter(KnownAddressStore addresses)
    {
        _addresses = addresses;
    }

    /// <inheritdoc />
    public void OnActionExecuting(ActionExecutingContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        if (Plugin.Instance?.Configuration is not { } config)
        {
            return;
        }

        if (!config.TvArt)
        {
            _addresses.Clear();
            return;
        }

        if (GetUserId(context.HttpContext.User) is { } userId)
        {
            _addresses.Remember(context.HttpContext.GetNormalizedRemoteIP(), userId);
        }
    }

    /// <inheritdoc />
    public void OnActionExecuted(ActionExecutedContext context)
    {
    }

    /// <summary>
    /// Gets the signed-in user, null for anonymous requests and API keys.
    /// </summary>
    /// <param name="principal">The request principal.</param>
    /// <returns>The user id.</returns>
    internal static Guid? GetUserId(ClaimsPrincipal? principal)
        => principal?.Identity?.IsAuthenticated == true
            && Guid.TryParse(principal.FindFirst("Jellyfin-UserId")?.Value, out var id)
            && id != Guid.Empty
                ? id
                : null;
}
