using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Sends less to the Samsung and LG apps. No blurred previews: they draw each one
/// on a canvas that stays behind the picture, hundreds of layers to handle at each
/// press on the remote. And lighter pictures on the cards, which they ask for at
/// a quality of 96.
/// </summary>
public class TvLightFilter : IAsyncActionFilter
{
    /// <summary>Highest quality of the picture of a card: half the size of 96.</summary>
    internal const int CardQuality = 80;

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        if (IsCard(context))
        {
            context.ActionArguments["quality"] = CardQuality;
            context.HttpContext.Response.Headers.Append("Vary", "User-Agent");
        }

        var executed = await next().ConfigureAwait(false);
        if (executed.Result is ObjectResult { Value: { } value } && SeriesPosterFilter.IsWebTvApp(context.HttpContext.User))
        {
            Lighten(value);
        }
    }

    // The apps do not say who they are when they ask for a picture. Art behind a
    // page comes without a box to fill, and keeps its quality.
    private static bool IsCard(ActionExecutingContext context)
        => (context.ActionDescriptor as ControllerActionDescriptor)?.ActionName is "GetItemImage" or "GetItemImageByIndex"
            && context.HttpContext.Request.Headers.UserAgent.ToString() is var agent
            && (agent.Contains("Tizen", StringComparison.OrdinalIgnoreCase) || agent.Contains("Web0S", StringComparison.OrdinalIgnoreCase))
            && context.ActionArguments.TryGetValue("imageType", out var type) && type is ImageType.Primary or ImageType.Thumb or ImageType.Backdrop
            && ((context.ActionArguments.TryGetValue("fillWidth", out var width) && width is int) || (context.ActionArguments.TryGetValue("fillHeight", out var height) && height is int))
            && context.ActionArguments.TryGetValue("quality", out var quality) && quality is > CardQuality;

    /// <summary>
    /// Removes the previews of an answer.
    /// </summary>
    /// <param name="value">The answer.</param>
    internal static void Lighten(object value)
    {
        switch (value)
        {
            case BaseItemDto item:
                item.ImageBlurHashes = [];
                foreach (var person in item.People ?? [])
                {
                    person.ImageBlurHashes = [];
                }

                break;
            case QueryResult<BaseItemDto> list:
                Lighten(list.Items);
                break;
            case IReadOnlyCollection<BaseItemDto> items:
                foreach (var item in items)
                {
                    Lighten(item);
                }

                break;
            case IReadOnlyCollection<RecommendationDto> groups:
                foreach (var group in groups)
                {
                    Lighten(group.Items ?? []);
                }

                break;
        }
    }
}
