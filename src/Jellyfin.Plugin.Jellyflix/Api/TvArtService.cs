using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Writes the CSS that gives each title its art in the TV apps. The stock
/// client only draws art when a setting kept on each TV is on, so the
/// stylesheet carries the address of the pictures: one short rule per title,
/// matched on the item id the details page already holds.
/// </summary>
internal static class TvArtService
{
    private const int MaxTitles = 5000;
    private const int HomeTitles = 20;
    private const int MaxCacheEntries = 50;
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(1);
    private static readonly ConcurrentDictionary<string, CacheEntry> Cache = new();

    /// <summary>
    /// Gets the art rules for the titles these users may see.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="userManager">User manager.</param>
    /// <param name="userIds">Users of the calling address.</param>
    /// <returns>The CSS, empty without any title.</returns>
    public static string GetCss(ILibraryManager libraryManager, IUserManager userManager, Guid[] userIds)
    {
        var key = string.Join(',', userIds.OrderBy(id => id));
        if (!Cache.TryGetValue(key, out var entry) || DateTime.UtcNow >= entry.ExpiresUtc)
        {
            entry = new CacheEntry(Query(libraryManager, userManager, userIds), DateTime.UtcNow + CacheTtl);
            if (Cache.Count >= MaxCacheEntries)
            {
                Cache.Clear();
            }

            Cache[key] = entry;
        }

        return Build(entry.Titles, Random.Shared.Next());
    }

    /// <summary>
    /// Writes the rules. Addresses are relative to <c>/Jellyflix/tv.css</c>, so
    /// they also work behind a base path.
    /// </summary>
    /// <param name="titles">Titles, latest first.</param>
    /// <param name="seed">Picks the Home picture.</param>
    /// <returns>The CSS.</returns>
    internal static string Build(IReadOnlyList<Title> titles, int seed)
    {
        if (titles.Count == 0)
        {
            return string.Empty;
        }

        var css = new StringBuilder(titles.Count * 160);
        var home = titles.Where(t => t.OnHome).Take(HomeTitles).ToArray();
        if (home.Length > 0)
        {
            css.Append("html.layout-tv:not(.jellyflix){--amb-home-on:\"\";--amb-home-top:10vw;--amb-home-pad:7vw;--amb-home-art:");
            AppendUrl(css, home[(seed & int.MaxValue) % home.Length].Id);
            css.Append("}\n");
        }

        foreach (var title in titles)
        {
            var id = title.Id.ToString("N", CultureInfo.InvariantCulture);
            css.Append(".btnPlaystate[data-id=\"").Append(id).Append("\"]");
            if (title.IsSeries)
            {
                // Seasons and episodes link to their series.
                css.Append(",.parentName a[data-id=\"").Append(id).Append("\"]");
            }

            css.Append("{--amb-art-on:\"\";--amb-art:");
            AppendUrl(css, title.Id);
            css.Append("}\n");
        }

        return css.ToString();
    }

    private static void AppendUrl(StringBuilder css, Guid id)
        => css.Append("url(../Items/")
            .Append(id.ToString("N", CultureInfo.InvariantCulture))
            .Append("/Images/Backdrop?maxWidth=1920&quality=80)");

    private static List<Title> Query(ILibraryManager libraryManager, IUserManager userManager, Guid[] userIds)
    {
        var titles = new List<Title>();
        var seen = new HashSet<Guid>();
        foreach (var userId in userIds)
        {
            var user = userManager.GetUserById(userId);
            if (user is null)
            {
                continue;
            }

            var items = libraryManager.GetItemList(new InternalItemsQuery(user)
            {
                IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Series, BaseItemKind.BoxSet],
                Recursive = true,
                IsVirtualItem = false,
                ImageTypes = [ImageType.Backdrop],
                OrderBy = [(ItemSortBy.DateCreated, SortOrder.Descending)],
                Limit = MaxTitles,
                DtoOptions = new DtoOptions(false)
                {
                    EnableImages = false,
                    EnableUserData = false,
                    Fields = Array.Empty<ItemFields>()
                }
            });
            foreach (var item in items)
            {
                if (titles.Count < MaxTitles && seen.Add(item.Id))
                {
                    var kind = item.GetBaseItemKind();
                    titles.Add(new Title(item.Id, kind == BaseItemKind.Series, kind != BaseItemKind.BoxSet));
                }
            }
        }

        return titles;
    }

    /// <summary>
    /// A title with art.
    /// </summary>
    /// <param name="Id">Item id.</param>
    /// <param name="IsSeries">Whether seasons and episodes use it too.</param>
    /// <param name="OnHome">Whether Home may show it.</param>
    internal sealed record Title(Guid Id, bool IsSeries, bool OnHome);

    private sealed record CacheEntry(List<Title> Titles, DateTime ExpiresUtc);
}
