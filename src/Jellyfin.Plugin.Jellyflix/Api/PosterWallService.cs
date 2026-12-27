using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Builds and caches the candidate pool for the anonymous sign-in poster wall.
/// Only movies and series from the explicitly allowed top-level libraries,
/// rated 13 or under, unrated items skipped, and having a primary image are included.
/// The pool lives for 10 minutes; each request shuffles it in memory so no
/// database query runs per visitor.
/// </summary>
internal static class PosterWallService
{
    private const int MaxResults = 40;
    private static readonly TimeSpan PoolTtl = TimeSpan.FromMinutes(10);
    private static readonly object Gate = new();
    private static Task? _buildTask;
    private static CacheEntry? _pool;

    /// <summary>
    /// Gets a shuffled subset of poster ids (N format) for the allowed libraries.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="allowedLibraryIds">Allowed top-level library ids.</param>
    /// <param name="cancellationToken">Cancellation token for the caller only; cancelling it never aborts the shared build.</param>
    /// <returns>Up to 40 distinct item ids.</returns>
    public static async Task<string[]> GetShuffledAsync(
        ILibraryManager libraryManager,
        Guid[] allowedLibraryIds,
        CancellationToken cancellationToken)
    {
        if (allowedLibraryIds.Length == 0)
        {
            return Array.Empty<string>();
        }

        var fingerprint = string.Join(
            ",",
            allowedLibraryIds.OrderBy(id => id).Select(id => id.ToString("N", CultureInfo.InvariantCulture)));
        while (true)
        {
            var current = Volatile.Read(ref _pool);
            if (current is not null && current.Fingerprint == fingerprint && DateTime.UtcNow < current.ExpiresUtc)
            {
                return Shuffle(current.Ids, MaxResults);
            }

            cancellationToken.ThrowIfCancellationRequested();
            var buildTask = EnsureBuild(libraryManager, allowedLibraryIds, fingerprint);
            await buildTask.WaitAsync(cancellationToken).ConfigureAwait(false);

            current = Volatile.Read(ref _pool);
            if (current is not null && current.Fingerprint == fingerprint && DateTime.UtcNow < current.ExpiresUtc)
            {
                return Shuffle(current.Ids, MaxResults);
            }
        }
    }

    private static Task EnsureBuild(ILibraryManager libraryManager, Guid[] allowedLibraryIds, string fingerprint)
    {
        lock (Gate)
        {
            if (_buildTask is { IsCompleted: false })
            {
                return _buildTask;
            }

            var allowed = (Guid[])allowedLibraryIds.Clone();
            _buildTask = Task.Run(() =>
            {
                var ids = BuildPool(libraryManager, allowed);
                Volatile.Write(ref _pool, new CacheEntry(fingerprint, ids, DateTime.UtcNow + PoolTtl));
            });
            return _buildTask;
        }
    }

    /// <summary>
    /// Returns up to <paramref name="max"/> distinct entries in random order
    /// without modifying the source array.
    /// </summary>
    /// <param name="ids">Pool ids.</param>
    /// <param name="max">Maximum results.</param>
    /// <returns>Shuffled subset.</returns>
    public static string[] Shuffle(string[] ids, int max)
    {
        var count = Math.Min(max, ids.Length);
        if (count <= 0)
        {
            return Array.Empty<string>();
        }

        var copy = (string[])ids.Clone();
        for (var i = 0; i < count; i++)
        {
            var j = Random.Shared.Next(i, copy.Length);
            (copy[i], copy[j]) = (copy[j], copy[i]);
        }

        var result = new string[count];
        Array.Copy(copy, result, count);
        return result;
    }

    /// <summary>
    /// Converts the selected library ids to the ids Jellyfin stores as
    /// <c>TopParentId</c>: a library is a virtual folder, its titles belong to
    /// its physical folders. Any other id is kept as is, so a physical folder
    /// id still selects that folder only.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="libraryIds">Library ids selected by the administrator.</param>
    /// <returns>Distinct physical folder ids, possibly empty.</returns>
    internal static Guid[] ResolveTopParentIds(ILibraryManager libraryManager, Guid[] libraryIds)
    {
        var result = new HashSet<Guid>();
        foreach (var id in libraryIds)
        {
            if (libraryManager.GetItemById(id) is CollectionFolder library)
            {
                result.UnionWith(library.PhysicalFolderIds ?? Array.Empty<Guid>());
            }
            else
            {
                result.Add(id);
            }
        }

        result.Remove(Guid.Empty);
        return result.ToArray();
    }

    private static string[] BuildPool(ILibraryManager libraryManager, Guid[] allowedLibraryIds)
    {
        var topParentIds = ResolveTopParentIds(libraryManager, allowedLibraryIds);
        if (topParentIds.Length == 0)
        {
            // An empty TopParentIds means "no filter" to Jellyfin: every library would leak.
            return Array.Empty<string>();
        }

        var items = libraryManager.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [BaseItemKind.Movie, BaseItemKind.Series],
            Recursive = true,
            IsVirtualItem = false,
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false,
                Fields = Array.Empty<ItemFields>()
            },
            ImageTypes = [ImageType.Primary],
            MaxParentalRating = new ParentalRatingScore(13, null),
            BlockUnratedItems = Enum.GetValues<UnratedItem>(),
            TopParentIds = topParentIds
        });

        var result = new List<string>(items.Count);
        foreach (var item in items)
        {
            result.Add(item.Id.ToString("N", CultureInfo.InvariantCulture));
        }

        return result.ToArray();
    }

    private sealed record CacheEntry(string Fingerprint, string[] Ids, DateTime ExpiresUtc);
}
