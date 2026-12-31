using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using MediaBrowser.Model.Search;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Finishes what a Jellyfin channel cannot say about <see cref="RequestsChannel"/>:
/// it only shows in TV apps, after the libraries, its titles keep Seerr's order
/// and have nothing to play.
/// </summary>
public class RequestsFilter : IAsyncActionFilter
{
    private readonly RequestsChannel _channel;
    private readonly ILibraryManager _library;
    private readonly ILogger<RequestsFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestsFilter"/> class.
    /// </summary>
    /// <param name="channel">The section.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="logger">Logger.</param>
    public RequestsFilter(RequestsChannel channel, ILibraryManager library, ILogger<RequestsFilter> logger)
    {
        _channel = channel;
        _library = library;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var executed = await next().ConfigureAwait(false);
        if (executed.Result is not ObjectResult result)
        {
            return;
        }

        try
        {
            var user = context.HttpContext.User;
            _ = Guid.TryParse(user.FindFirst("Jellyfin-UserId")?.Value, out var userId);
            switch (result.Value)
            {
                case BaseItemDto single when IsOurs(single):
                    Finish(single);
                    if (IsTitle(single))
                    {
                        single.Overview = (_channel.GetHint(userId, _library.GetItemById(single.Id)?.ExternalId, single.UserData?.IsFavorite == true) + "\n\n" + single.Overview).Trim();
                    }

                    break;
                case QueryResult<BaseItemDto> list when list.Items.Any(IsOurs):
                    var inside = IsInside(context.HttpContext.Request.Query["parentId"]) && _channel.IsEnabledFor(userId.ToString("N"));
                    var items = Arrange(list.Items, IsTvApp(user), inside);
                    result.Value = new QueryResult<BaseItemDto>(list.StartIndex, list.TotalRecordCount - (list.Items.Count - items.Count), items);
                    break;
                case IReadOnlyList<BaseItemDto> plain when plain.Any(IsOurs):
                    result.Value = plain.Where(i => !IsOurs(i)).ToList();
                    break;
                case SearchHintResult hints when hints.SearchHints.Any(h => IsOurs(h.ChannelId)):
                    var found = hints.SearchHints.Where(h => !IsOurs(h.ChannelId)).ToList();
                    result.Value = new SearchHintResult(found, hints.TotalRecordCount - (hints.SearchHints.Count - found.Count));
                    break;
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: the requests section was left as is");
        }
    }

    /// <summary>
    /// Whether the caller is an app made for televisions.
    /// </summary>
    /// <param name="user">The request principal.</param>
    /// <returns>True for a TV app.</returns>
    internal static bool IsTvApp(ClaimsPrincipal? user)
        => user?.FindFirst("Jellyfin-Client")?.Value is { } client
            && new[] { "Tizen", "WebOS", "TV", "Roku" }.Any(name => client.Contains(name, StringComparison.OrdinalIgnoreCase));

    private static bool IsTitle(BaseItemDto item) => item.Type == BaseItemKind.Video;

    // Elsewhere, such as in the search or the favorites, only what can be played.
    private List<BaseItemDto> Arrange(IReadOnlyList<BaseItemDto> items, bool tv, bool inside)
    {
        if (!inside)
        {
            return items.Where(i => !IsOurs(i) || (tv && i.Type == BaseItemKind.Channel)).OrderBy(IsOurs).ToList();
        }

        foreach (var item in items)
        {
            Finish(item);
        }

        return items.OrderBy(i => _channel.GetRank(_library.GetItemById(i.Id)?.ExternalId)).ToList();
    }

    // Without a place and a media type the apps leave out what plays or marks as watched.
    private static void Finish(BaseItemDto item)
    {
        if (IsTitle(item))
        {
            item.LocationType = LocationType.Virtual;
            item.MediaType = MediaType.Unknown;
            item.PrimaryImageAspectRatio = 2d / 3;
        }
    }

    private bool IsInside(string? parentId)
        => Guid.TryParse(parentId, out var id) && id != Guid.Empty && _library.GetItemById(id) is { } parent
            && IsOurs(parent is Channel ? parent.Id : parent.ChannelId);

    private bool IsOurs(BaseItemDto item) => IsOurs(item.Type == BaseItemKind.Channel ? item.Id : item.ChannelId);

    private bool IsOurs(Guid? channelId)
        => channelId is { } id && id != Guid.Empty && _library.GetItemById(id) is Channel channel && channel.Name == _channel.Name;
}
