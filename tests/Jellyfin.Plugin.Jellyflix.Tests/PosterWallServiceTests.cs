using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.Movies;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class PosterWallLibraryProxy : DispatchProxy
{
    public Dictionary<Guid, BaseItem> Items { get; } = [];

    public List<InternalItemsQuery> Queries { get; } = [];

    public List<BaseItem> Results { get; } = [];

    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
    {
        switch (targetMethod?.Name)
        {
            case nameof(ILibraryManager.GetItemById):
                return Items.GetValueOrDefault((Guid)args![0]!);
            case nameof(ILibraryManager.GetItemList):
                Queries.Add((InternalItemsQuery)args![0]!);
                return Results;
            default:
                throw new NotSupportedException(targetMethod?.Name);
        }
    }
}

[Collection("PluginStatics")]
public sealed class PosterWallServiceTests : IDisposable
{
    private static readonly Guid LibraryId = Guid.NewGuid();
    private static readonly Guid FolderA = Guid.NewGuid();
    private static readonly Guid FolderB = Guid.NewGuid();
    private static readonly Guid EmptyLibraryId = Guid.NewGuid();

    private readonly ILibraryManager _library = DispatchProxy.Create<ILibraryManager, PosterWallLibraryProxy>();

    public PosterWallServiceTests()
    {
        ResetState();
        Proxy.Items[LibraryId] = new CollectionFolder { Id = LibraryId, PhysicalFolderIds = [FolderA, FolderB] };
        Proxy.Items[EmptyLibraryId] = new CollectionFolder { Id = EmptyLibraryId, PhysicalFolderIds = [] };
        Proxy.Items[FolderA] = new Folder { Id = FolderA };
        Proxy.Items[FolderB] = new Folder { Id = FolderB };
    }

    private PosterWallLibraryProxy Proxy => (PosterWallLibraryProxy)(object)_library;

    public void Dispose() => ResetState();

    [Fact]
    public async Task LibraryId_QueriesOnlyItsPhysicalFolders()
    {
        await Get(LibraryId);

        Assert.Equal(Sorted(FolderA, FolderB), Sorted(Assert.Single(Proxy.Queries).TopParentIds));
    }

    [Fact]
    public async Task PhysicalFolderId_KeepsWorkingAndSelectsThatFolderOnly()
    {
        await Get(FolderA);

        Assert.Equal([FolderA], Assert.Single(Proxy.Queries).TopParentIds);
    }

    [Fact]
    public async Task LibraryAndItsFolder_AreNotDuplicated()
    {
        await Get(FolderA, LibraryId);

        Assert.Equal(Sorted(FolderA, FolderB), Sorted(Assert.Single(Proxy.Queries).TopParentIds));
    }

    [Fact]
    public async Task LibraryWithoutFolder_NeverRunsAnUnfilteredQuery()
    {
        Proxy.Results.Add(new Movie { Id = Guid.NewGuid() });

        Assert.Empty(await Get(EmptyLibraryId));
        Assert.Empty(await Get(Guid.Empty));
        Assert.Empty(Proxy.Queries);
    }

    [Fact]
    public async Task EmptyLibraryBesideAnother_DoesNotWidenTheQuery()
    {
        await Get(EmptyLibraryId, FolderB);

        Assert.Equal([FolderB], Assert.Single(Proxy.Queries).TopParentIds);
    }

    [Fact]
    public async Task Query_KeepsTheTypeRatingAndPosterLimits()
    {
        await Get(LibraryId);

        var query = Assert.Single(Proxy.Queries);
        Assert.Equal([BaseItemKind.Movie, BaseItemKind.Series], query.IncludeItemTypes);
        Assert.Equal([ImageType.Primary], query.ImageTypes);
        Assert.Equal(13, query.MaxParentalRating!.Score);
        Assert.Equal(Enum.GetValues<UnratedItem>(), query.BlockUnratedItems);
        Assert.False(query.IsVirtualItem);
    }

    [Fact]
    public async Task Results_AreCappedAt40()
    {
        Proxy.Results.AddRange(Enumerable.Range(0, 60).Select(_ => new Movie { Id = Guid.NewGuid() }));

        Assert.Equal(40, (await Get(LibraryId)).Distinct().Count());
    }

    private static Guid[] Sorted(params Guid[] ids) => ids.OrderBy(id => id).ToArray();

    private static void ResetState()
    {
        foreach (var name in new[] { "_pool", "_buildTask" })
        {
            typeof(PosterWallService).GetField(name, BindingFlags.NonPublic | BindingFlags.Static)!.SetValue(null, null);
        }
    }

    private Task<string[]> Get(params Guid[] ids) => PosterWallService.GetShuffledAsync(_library, ids, CancellationToken.None);
}
