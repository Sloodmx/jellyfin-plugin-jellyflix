using System;
using System.Linq;
using System.Threading.Tasks;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Extensions;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Branding;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Querying;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.TvHome;

/// <summary>
/// Gives the Samsung app the rows of the Jellyflix home. Its Home makes a
/// "recently added" row for each library, so each row is announced as one;
/// <c>tv.css</c> hides them from the library buttons.
/// </summary>
public class TvHomeFilter : IAsyncActionFilter
{
    private readonly TvHomeRows _rows;
    private readonly IUserManager _users;
    private readonly TvStylesheetStore _stylesheets;
    private readonly IServerConfigurationManager _config;
    private readonly ILogger<TvHomeFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="TvHomeFilter"/> class.
    /// </summary>
    /// <param name="rows">The rows.</param>
    /// <param name="users">User manager.</param>
    /// <param name="stylesheets">Which TVs are up to date.</param>
    /// <param name="config">Server configuration.</param>
    /// <param name="logger">Logger.</param>
    public TvHomeFilter(TvHomeRows rows, IUserManager users, TvStylesheetStore stylesheets, IServerConfigurationManager config, ILogger<TvHomeFilter> logger)
    {
        _rows = rows;
        _users = users;
        _stylesheets = stylesheets;
        _config = config;
        _logger = logger;
    }

    // Without the stylesheet they would be extra libraries with odd names.
    private bool HasStylesheet
        => _config.GetConfiguration<BrandingOptions>("branding").CustomCss?.Contains("/Jellyflix/tv.css", StringComparison.OrdinalIgnoreCase) == true;

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var action = (context.ActionDescriptor as ControllerActionDescriptor)?.ActionName;
        var principal = context.HttpContext.User;
        if (action is not ("GetUserViews" or "GetUserViewsLegacy" or "GetLatestMedia" or "GetLatestMediaLegacy")
            || principal.FindFirst("Jellyfin-Client")?.Value != "Jellyfin for Tizen"
            || !Guid.TryParse(principal.FindFirst("Jellyfin-UserId")?.Value, out var userId)
            || _users.GetUserById(userId) is not { } user)
        {
            await next().ConfigureAwait(false);
            return;
        }

        if (action.StartsWith("GetLatestMedia", StringComparison.Ordinal))
        {
            if (!context.ActionArguments.TryGetValue("parentId", out var value) || value is not Guid id || !TvHomeRows.IsRow(id))
            {
                await next().ConfigureAwait(false);
                return;
            }

            try
            {
                context.Result = new OkObjectResult(await _rows.GetItemsAsync(id, user, context).ConfigureAwait(false));
            }
            catch (Exception ex)
            {
                if (!context.HttpContext.RequestAborted.IsCancellationRequested)
                {
                    _logger.LogWarning(ex, "Jellyflix: a row of the TV home is empty");
                }

                context.Result = new OkObjectResult(Array.Empty<BaseItemDto>());
            }

            return;
        }

        var executed = await next().ConfigureAwait(false);
        if (Plugin.Instance?.Configuration is not { TvRows: true }
            || (context.ActionArguments.TryGetValue("includeHidden", out var hidden) && hidden is true)
            || executed.Result is not ObjectResult { Value: QueryResult<BaseItemDto> views } result
            || !HasStylesheet
            || !_stylesheets.IsCurrent(context.HttpContext.GetNormalizedRemoteIP(), principal.FindFirst("Jellyfin-DeviceId")?.Value))
        {
            return;
        }

        try
        {
            result.Value = new QueryResult<BaseItemDto>(await _rows.AddRowsAsync(views.Items, user, context.HttpContext.RequestAborted).ConfigureAwait(false));
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: the TV home only has its libraries");
        }
    }
}
