using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Jellyflix.TvHome;
using MediaBrowser.Common.Extensions;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using MediaBrowser.Model.Search;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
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
    private readonly RequestTitles _titles;
    private readonly IChannelManager _channels;
    private readonly IUserManager _users;
    private readonly RequestPages _pages;
    private readonly SeerrClient _seerr;
    private readonly TvStylesheetStore _stylesheets;
    private readonly ILogger<RequestsFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestsFilter"/> class.
    /// </summary>
    /// <param name="channel">The section.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="titles">Requests and search.</param>
    /// <param name="channels">Channel manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="pages">Pages of titles and actors.</param>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="stylesheets">Which TVs are up to date.</param>
    /// <param name="logger">Logger.</param>
    public RequestsFilter(RequestsChannel channel, ILibraryManager library, RequestTitles titles, IChannelManager channels, IUserManager users, RequestPages pages, SeerrClient seerr, TvStylesheetStore stylesheets, ILogger<RequestsFilter> logger)
    {
        _channel = channel;
        _library = library;
        _titles = titles;
        _channels = channels;
        _users = users;
        _pages = pages;
        _seerr = seerr;
        _stylesheets = stylesheets;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var user = context.HttpContext.User;
        _ = Guid.TryParse(user.FindFirst("Jellyfin-UserId")?.Value, out var userId);
        if (await PressAsync(context, userId).ConfigureAwait(false) is { } pressed)
        {
            context.Result = new OkObjectResult(pressed);
            return;
        }

        if (await AnswerAsync(context, userId).ConfigureAwait(false) is { } answer)
        {
            context.Result = answer;
            return;
        }

        // Asked together with the library, so that the search is not slower.
        var search = GetSearchTerm(context.HttpContext) is { } term && IsTvApp(user)
            ? _titles.SearchAsync(userId, term, context.HttpContext.RequestAborted)
            : null;
        var executed = await next().ConfigureAwait(false);
        if (executed.Result is not ObjectResult result)
        {
            return;
        }

        try
        {
            if (search is not null && result.Value is QueryResult<BaseItemDto> library)
            {
                var found = await search.ConfigureAwait(false);
                foreach (var item in found)
                {
                    Finish(item, userId);
                }

                var own = library.Items.Where(i => !IsOurs(i)).ToList();
                result.Value = new QueryResult<BaseItemDto>(library.StartIndex, own.Count + found.Count, [.. own, .. found]);
                return;
            }

            switch (result.Value)
            {
                case BaseItemDto single when IsOurs(single):
                    Finish(single, userId);
                    if (IsTitle(single) && _channel.IsEnabledFor(userId.ToString("N")) && _users.GetUserById(userId) is { } reader && _library.GetItemById(single.Id) is { } title)
                    {
                        var samsung = HasStylesheet(context.HttpContext);
                        var saved = single.UserData.IsFavorite;
                        var requested = await _pages.FillAsync(
                            single,
                            title.ExternalId,
                            reader,
                            samsung ? GetServer(context.HttpContext.Request) : null,
                            _channel.GetProblem(userId, title.ExternalId),
                            context.HttpContext.RequestAborted).ConfigureAwait(false);
                        if (requested is { } now)
                        {
                            _channel.SetKnown(title.ExternalId, now);
                            if (saved && !now)
                            {
                                // Refused or removed in Seerr since: it can be requested again.
                                _titles.Mark(userId, title, false);
                            }
                        }

                        if (samsung)
                        {
                            // The app only asks for titles alike on the page of a movie.
                            single.Type = BaseItemKind.Movie;
                        }
                    }

                    break;
                case QueryResult<BaseItemDto> list when list.Items.Any(IsOurs):
                    var inside = IsInside(context.HttpContext.Request.Query["parentId"]) && _channel.IsEnabledFor(userId.ToString("N"));
                    var items = Arrange(list.Items, IsTvApp(user), inside, userId);
                    if (inside && HasStylesheet(context.HttpContext))
                    {
                        items.AddRange(await GetFirstListAsync(items, userId, context.HttpContext.RequestAborted).ConfigureAwait(false));
                    }

                    result.Value = new QueryResult<BaseItemDto>(list.StartIndex, list.TotalRecordCount - list.Items.Count + items.Count, items);
                    break;
                case IReadOnlyList<BaseItemDto> row when Guid.TryParse(context.HttpContext.Request.Query["parentId"], out var rowId) && TvHomeRows.IsRow(rowId):
                    foreach (var item in row.Where(IsOurs))
                    {
                        Finish(item, userId);
                    }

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

    // As the app reached it: behind a proxy, the scheme is in a header.
    private static string GetServer(HttpRequest request)
        => (request.Headers["X-Forwarded-Proto"].ToString().StartsWith("https", StringComparison.OrdinalIgnoreCase) ? "https" : request.Scheme)
            + "://" + request.Host.ToUriComponent() + request.PathBase.ToUriComponent();

    // What the page of the Samsung app needs rules for.
    private bool HasStylesheet(HttpContext context)
        => context.User.FindFirst("Jellyfin-Client")?.Value == "Jellyfin for Tizen"
            && _stylesheets.IsCurrent(context.GetNormalizedRemoteIP(), context.User.FindFirst("Jellyfin-DeviceId")?.Value);

    /// <summary>
    /// Answers what Jellyfin does not have: the requests of the user, actors, their
    /// pictures and titles alike.
    /// </summary>
    private async Task<IActionResult?> AnswerAsync(ActionExecutingContext context, Guid userId)
    {
        var action = (context.ActionDescriptor as ControllerActionDescriptor)?.ActionName;
        var arguments = context.ActionArguments;
        var cancellationToken = context.HttpContext.RequestAborted;
        if (action is "GetItemImage" or "GetItemImageByIndex" or "GetItemImage2")
        {
            if (arguments.TryGetValue("itemId", out var owner) && owner is Guid ownerId && arguments.TryGetValue("imageType", out var kind) && kind is ImageType type
                && await _pages.GetPictureAsync(ownerId, type, cancellationToken).ConfigureAwait(false) is { } picture)
            {
                context.HttpContext.Response.Headers.CacheControl = "public, max-age=2592000";
                return new FileContentResult(picture.Bytes, picture.Type);
            }

            return null;
        }

        if (action is not ("GetItem" or "GetItemLegacy" or "GetItems" or "GetItemsByUserIdLegacy" or "GetSimilarItems")
            || Plugin.Instance?.Configuration is not { TvRequests: true }
            || !IsTvApp(context.HttpContext.User)
            || _users.GetUserById(userId) is not { } user
            || !_channel.IsEnabledFor(userId.ToString("N")))
        {
            return null;
        }

        try
        {
            if (action is "GetItems" or "GetItemsByUserIdLegacy")
            {
                if (arguments.TryGetValue("personIds", out var people) && people is Guid[] { Length: 1 } actor && RequestPages.TryGetPerson(actor[0], out _))
                {
                    return new OkObjectResult(new QueryResult<BaseItemDto>([]));
                }

                if (!arguments.TryGetValue("parentId", out var parent) || parent is not Guid folderId || folderId == Guid.Empty
                    || _library.GetItemById(folderId) is not { ExternalId: RequestsChannel.Mine } folder || !IsOurs(folder.ChannelId))
                {
                    return null;
                }

                var mine = arguments.TryGetValue("startIndex", out var start) && start is > 0
                    ? []
                    : await _titles.GetMineAsync(user, false, cancellationToken).ConfigureAwait(false);
                foreach (var item in mine)
                {
                    Finish(item, userId);
                }

                return new OkObjectResult(new QueryResult<BaseItemDto>(mine));
            }

            if (!arguments.TryGetValue("itemId", out var value) || value is not Guid id || id == Guid.Empty)
            {
                return null;
            }

            if (action != "GetSimilarItems")
            {
                return RequestPages.TryGetPerson(id, out var tmdbId)
                    ? new OkObjectResult(await _pages.GetPersonAsync(id, tmdbId, cancellationToken).ConfigureAwait(false))
                    : null;
            }

            if (_library.GetItemById(id) is not Video title || !IsOurs(title.ChannelId) || !RequestsChannel.TryParseId(title.ExternalId, out var isSeries, out var number))
            {
                return null;
            }

            var found = await _titles.ToItemsAsync((await _seerr.GetSimilarAsync(isSeries, number, _channel.Language, cancellationToken).ConfigureAwait(false)).Take(12), user, cancellationToken).ConfigureAwait(false);
            foreach (var item in found)
            {
                Finish(item, userId);
            }

            return new OkObjectResult(new QueryResult<BaseItemDto>(found));
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Jellyflix: Seerr did not answer a TV");
            return action is "GetItem" or "GetItemLegacy" ? null : new OkObjectResult(new QueryResult<BaseItemDto>([]));
        }
    }

    private static bool IsTitle(BaseItemDto item) => item.Type == BaseItemKind.Video;

    // Elsewhere, such as in the search or the favorites, only what can be played.
    private List<BaseItemDto> Arrange(IReadOnlyList<BaseItemDto> items, bool tv, bool inside, Guid userId)
    {
        if (!inside)
        {
            return items.Where(i => !IsOurs(i) || (tv && i.Type == BaseItemKind.Channel)).OrderBy(IsOurs).ToList();
        }

        foreach (var item in items)
        {
            Finish(item, userId);
        }

        return items.OrderBy(i => _channel.GetRank(_library.GetItemById(i.Id)?.ExternalId)).ToList();
    }

    // The section itself only has the lists: the titles of the first one fill its page.
    private async Task<List<BaseItemDto>> GetFirstListAsync(List<BaseItemDto> lists, Guid userId, CancellationToken cancellationToken)
    {
        if (lists.Count == 0 || lists.Any(IsTitle) || lists[0].ChannelId is not { } channelId || _users.GetUserById(userId) is not { } user)
        {
            return [];
        }

        try
        {
            var query = new InternalItemsQuery(user) { ChannelIds = [channelId], ParentId = lists[0].Id, DtoOptions = new DtoOptions() };
            var titles = await _channels.GetChannelItems(query, cancellationToken).ConfigureAwait(false);
            return Arrange(titles.Items, true, true, userId).Where(IsTitle).ToList();
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Jellyflix: the requests section only shows its lists");
            return [];
        }
    }

    // Without a place and a media type the apps leave out what plays or marks as watched.
    private void Finish(BaseItemDto item, Guid userId)
    {
        if (!IsTitle(item))
        {
            return;
        }

        var id = GetExternalId(item);
        item.LocationType = LocationType.Virtual;
        item.MediaType = MediaType.Unknown;
        item.PrimaryImageAspectRatio = 2d / 3;
        item.UserData ??= new UserItemDataDto { Key = item.Id.ToString("N"), ItemId = item.Id };
        item.UserData.IsFavorite |= _channel.IsRequested(id);
        item.UserData.Likes = item.UserData.IsFavorite || _channel.GetProblem(userId, id) is null;
    }

    private string? GetExternalId(BaseItemDto item) => _library.GetItemById(item.Id)?.ExternalId;

    /// <summary>
    /// Handles the button of a title to request, which is the favorite button of the
    /// apps. They show the state that comes back; pressing again
    /// asks Seerr again rather than taking the request back.
    /// </summary>
    private async Task<UserItemDataDto?> PressAsync(ActionExecutingContext context, Guid userId)
    {
        var action = (context.ActionDescriptor as ControllerActionDescriptor)?.ActionName;
        if (action is not ("MarkFavoriteItem" or "MarkFavoriteItemLegacy" or "UnmarkFavoriteItem" or "UnmarkFavoriteItemLegacy")
            || !context.ActionArguments.TryGetValue("itemId", out var value) || value is not Guid id || id == Guid.Empty
            || _library.GetItemById(id) is not Video item || !IsOurs(item.ChannelId)
            || !_channel.IsEnabledFor(userId.ToString("N")))
        {
            return null;
        }

        var requested = _channel.IsRequested(item.ExternalId) || await _titles.RequestAsync(userId, item).ConfigureAwait(false);
        return new UserItemDataDto { Key = item.Id.ToString("N"), ItemId = item.Id, IsFavorite = requested, Likes = requested };
    }

    // The search of the web based apps asks for every kind of video in a query of its own.
    private static string? GetSearchTerm(HttpContext context)
    {
        var query = context.Request.Query;
        return HttpMethods.IsGet(context.Request.Method)
            && query["searchTerm"].ToString() is { Length: > 0 } term
            && string.Equals(query["mediaTypes"], "Video", StringComparison.OrdinalIgnoreCase)
            && query["excludeItemTypes"].ToString().Contains("Movie", StringComparison.OrdinalIgnoreCase)
            && query["parentId"].ToString().Length == 0
            ? term
            : null;
    }

    private bool IsInside(string? parentId)
        => Guid.TryParse(parentId, out var id) && id != Guid.Empty && _library.GetItemById(id) is { } parent
            && IsOurs(parent is Channel ? parent.Id : parent.ChannelId);

    private bool IsOurs(BaseItemDto item) => IsOurs(item.Type == BaseItemKind.Channel ? item.Id : item.ChannelId);

    private bool IsOurs(Guid? channelId)
        => channelId is { } id && id != Guid.Empty && _library.GetItemById(id) is Channel channel && channel.Name == _channel.Name;
}
