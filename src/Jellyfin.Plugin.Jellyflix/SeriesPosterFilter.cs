using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// While <c>TvSeriesPosters</c> is on, a lone new episode in the "recently
/// added" shows row of the Samsung and LG apps is sent without its own picture,
/// so the app draws the poster of the series. Everything else in the item stays
/// the episode's.
/// </summary>
public class SeriesPosterFilter : IAsyncActionFilter
{
    private readonly ILibraryManager _library;
    private readonly ILogger<SeriesPosterFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="SeriesPosterFilter"/> class.
    /// </summary>
    /// <param name="library">Library manager.</param>
    /// <param name="logger">Logger.</param>
    public SeriesPosterFilter(ILibraryManager library, ILogger<SeriesPosterFilter> logger)
    {
        _library = library;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var executed = await next().ConfigureAwait(false);
        if (Plugin.Instance?.Configuration is not { TvSeriesPosters: true }
            || !IsLatestItems(context.ActionDescriptor.AttributeRouteInfo?.Template)
            || !IsWebTvApp(context.HttpContext.User)
            || executed.Result is not ObjectResult { Value: IReadOnlyList<BaseItemDto> items })
        {
            return;
        }

        try
        {
            if (IsShowsRow(context.ActionArguments))
            {
                foreach (var item in items)
                {
                    UseSeriesPoster(item);
                }
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: series posters left out of the recently added row");
        }
    }

    /// <summary>
    /// Whether the route is <c>/Items/Latest</c> or its legacy
    /// <c>/Users/{userId}/Items/Latest</c> form.
    /// </summary>
    /// <param name="template">The route template of the matched action.</param>
    /// <returns>True for the latest items routes.</returns>
    internal static bool IsLatestItems(string? template)
        => template?.EndsWith("Items/Latest", StringComparison.OrdinalIgnoreCase) == true;

    /// <summary>
    /// Whether the caller is a TV app built on jellyfin-web, which falls back to
    /// the series poster. Native apps (Android TV, Roku) draw episodes in wide
    /// cards and would show an empty one.
    /// </summary>
    /// <param name="user">The request principal.</param>
    /// <returns>True for the Samsung and LG apps.</returns>
    internal static bool IsWebTvApp(ClaimsPrincipal? user)
        => user?.FindFirst("Jellyfin-Client")?.Value is { } client
            && (client.Equals("Jellyfin for Tizen", StringComparison.OrdinalIgnoreCase)
                || client.Equals("Jellyfin for WebOS", StringComparison.OrdinalIgnoreCase));

    /// <summary>
    /// Makes jellyfin-web draw the series poster for an episode. Items without
    /// one are left alone.
    /// </summary>
    /// <param name="item">The item, created for this response only.</param>
    internal static void UseSeriesPoster(BaseItemDto item)
    {
        if (item.Type != BaseItemKind.Episode
            || item.SeriesId is null
            || string.IsNullOrEmpty(item.SeriesPrimaryImageTag)
            || item.ImageTags is null)
        {
            return;
        }

        item.ImageTags = item.ImageTags.Where(t => t.Key != ImageType.Primary).ToDictionary(t => t.Key, t => t.Value);
        item.PrimaryImageAspectRatio = 2d / 3;

        // jellyfin-web 12 looks here first, and would pick the season.
        item.ParentPrimaryImageItemId = item.SeriesId;
        item.ParentPrimaryImageTag = item.SeriesPrimaryImageTag;
    }

    /// <summary>
    /// Only the home row of a shows library has poster cards: the row of new
    /// episodes inside the library asks for an item type, and mixed libraries
    /// get wide cards.
    /// </summary>
    private bool IsShowsRow(IDictionary<string, object?> arguments)
        => !(arguments.TryGetValue("includeItemTypes", out var types) && types is BaseItemKind[] { Length: > 0 })
            && arguments.TryGetValue("parentId", out var parent)
            && parent is Guid parentId
            && _library.GetItemById(parentId) is IHasCollectionType { CollectionType: CollectionType.tvshows };
}
