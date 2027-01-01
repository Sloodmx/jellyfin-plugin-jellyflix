using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Makes the search of the web based TV apps quick. At each pause in the typing they
/// ask for up to 800 titles of all kinds and draw every card, which freezes a TV for
/// seconds, and episodes can fill the 800 before any movie. They get the best
/// matches of each kind instead.
/// </summary>
public class TvSearchFilter : IAsyncActionFilter
{
    private const int MaxTitles = 24;
    private const int MaxOthers = 12;
    private readonly ISearchManager _search;
    private readonly ILibraryManager _library;
    private readonly IUserManager _users;
    private readonly IDtoService _dtos;
    private readonly ILogger<TvSearchFilter> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="TvSearchFilter"/> class.
    /// </summary>
    /// <param name="search">Search manager.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="dtos">DTO service.</param>
    /// <param name="logger">Logger.</param>
    public TvSearchFilter(ISearchManager search, ILibraryManager library, IUserManager users, IDtoService dtos, ILogger<TvSearchFilter> logger)
    {
        _search = search;
        _library = library;
        _users = users;
        _dtos = dtos;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var action = (context.ActionDescriptor as ControllerActionDescriptor)?.ActionName;
        var arguments = context.ActionArguments;
        var principal = context.HttpContext.User;
        if (action is not ("GetItems" or "GetItemsByUserIdLegacy" or "GetPersons" or "GetArtists")
            || !arguments.TryGetValue("searchTerm", out var typed) || typed is not string term || string.IsNullOrWhiteSpace(term)
            || principal.FindFirst("Jellyfin-Client")?.Value is not ("Jellyfin for Tizen" or "Jellyfin for WebOS"))
        {
            await next().ConfigureAwait(false);
            return;
        }

        // The library is only searched once this has answered.
        if (action == "GetArtists" && !HasMusic())
        {
            context.Result = new OkObjectResult(new QueryResult<BaseItemDto>([]));
            return;
        }

        var limit = arguments.TryGetValue("limit", out var asked) ? asked as int? : null;
        var types = arguments.TryGetValue("includeItemTypes", out var kinds) ? kinds as BaseItemKind[] ?? [] : [];
        if (action.StartsWith("GetItems", StringComparison.Ordinal) && types.Length > 1 && limit > 100
            && Guid.TryParse(principal.FindFirst("Jellyfin-UserId")?.Value, out var userId)
            && _users.GetUserById(userId) is { } user)
        {
            try
            {
                var fields = arguments.TryGetValue("fields", out var wanted) ? wanted as ItemFields[] ?? [] : [];
                var parent = arguments.TryGetValue("parentId", out var inside) ? inside as Guid? : null;
                context.Result = new OkObjectResult(new QueryResult<BaseItemDto>(await FindAsync(term, types, parent, fields, user, context.HttpContext.RequestAborted).ConfigureAwait(false)));
                return;
            }
            catch (Exception ex) when (!context.HttpContext.RequestAborted.IsCancellationRequested)
            {
                _logger.LogWarning(ex, "Jellyflix: this TV search is left to Jellyfin");
            }
        }

        arguments["limit"] = Math.Min(limit ?? MaxTitles, MaxTitles);
        await next().ConfigureAwait(false);
    }

    /// <summary>
    /// Splits the kinds of items into searches, so that none hides another.
    /// </summary>
    /// <param name="types">What the app asks for.</param>
    /// <returns>Kinds, and how many items to look for.</returns>
    internal static List<(BaseItemKind[] Types, int Limit)> Split(IReadOnlyCollection<BaseItemKind> types)
    {
        var searches = new List<(BaseItemKind[] Types, int Limit)>();
        foreach (var type in types.Where(t => t is BaseItemKind.Movie or BaseItemKind.Series or BaseItemKind.Episode).Distinct())
        {
            searches.Add(([type], GetMax(type)));
        }

        var others = types.Where(t => t is not (BaseItemKind.Movie or BaseItemKind.Series or BaseItemKind.Episode)).Distinct().ToArray();
        if (others.Length > 0)
        {
            searches.Add((others, MaxOthers * 4));
        }

        return searches;
    }

    private static int GetMax(BaseItemKind type) => type is BaseItemKind.Movie or BaseItemKind.Series ? MaxTitles : MaxOthers;

    private async Task<IReadOnlyList<BaseItemDto>> FindAsync(string term, BaseItemKind[] types, Guid? parentId, ItemFields[] fields, User user, CancellationToken cancellationToken)
    {
        var answers = await Task.WhenAll(Split(types).Select(s => _search.GetSearchResultsAsync(
            new SearchProviderQuery { SearchTerm = term, UserId = user.Id, IncludeItemTypes = s.Types, ParentId = parentId, Limit = s.Limit },
            cancellationToken))).ConfigureAwait(false);
        var scores = answers.SelectMany(a => a).DistinctBy(r => r.ItemId).ToDictionary(r => r.ItemId, r => r.Score);
        if (scores.Count == 0)
        {
            return [];
        }

        var items = _library.GetItemList(new InternalItemsQuery(user) { ItemIds = [.. scores.Keys], Recursive = true, CollapseBoxSetItems = false, DtoOptions = new DtoOptions(false) })
            .OrderByDescending(i => scores.GetValueOrDefault(i.Id))
            .ThenBy(i => i.SortName, StringComparer.OrdinalIgnoreCase)
            .GroupBy(i => i.GetBaseItemKind())
            .SelectMany(g => g.Take(GetMax(g.Key)))
            .ToList();
        return _dtos.GetBaseItemDtos(items, new DtoOptions(false) { Fields = fields, EnableImages = true, ImageTypeLimit = 1, EnableUserData = true }, user);
    }

    // A library without a type can hold anything.
    private bool HasMusic()
        => _library.GetVirtualFolders().Any(f => f.CollectionType is null or CollectionTypeOptions.music or CollectionTypeOptions.musicvideos or CollectionTypeOptions.mixed);
}
