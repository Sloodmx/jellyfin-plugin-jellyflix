using System;
using System.Collections.Generic;
using System.Reflection;
using System.Security.Claims;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public class SeriesPosterFilterTests
{
    private const string Tizen = "Jellyfin for Tizen";

    private static readonly Guid SeriesId = Guid.NewGuid();

    private static BaseItemDto Episode() => new()
    {
        Id = Guid.NewGuid(),
        Type = BaseItemKind.Episode,
        Name = "Episode 4",
        SeriesId = SeriesId,
        SeriesPrimaryImageTag = "series",
        ParentPrimaryImageItemId = Guid.NewGuid(),
        ParentPrimaryImageTag = "season",
        PrimaryImageAspectRatio = 16d / 9,
        ImageTags = new Dictionary<ImageType, string> { [ImageType.Primary] = "still", [ImageType.Thumb] = "thumb" }
    };

    private static async Task<CapturingLogger<SeriesPosterFilter>> RunAsync(
        BaseItemDto item,
        string client = Tizen,
        string template = "Items/Latest",
        CollectionType? library = CollectionType.tvshows,
        BaseItemKind[]? types = null,
        Func<BaseItem?>? parent = null)
    {
        var http = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity([new Claim("Jellyfin-Client", client)], "TestAuth"))
        };
        var descriptor = new ControllerActionDescriptor { AttributeRouteInfo = new AttributeRouteInfo { Template = template } };
        var action = new ActionContext(http, new RouteData(), descriptor);
        var arguments = new Dictionary<string, object?> { ["parentId"] = Guid.NewGuid(), ["includeItemTypes"] = types ?? [] };
        var context = new ActionExecutingContext(action, [], arguments, new object());
        var proxy = DispatchProxy.Create<ILibraryManager, ParentLibraryProxy>();
        ((ParentLibraryProxy)(object)proxy).Parent = parent ?? (() => new CollectionFolder { CollectionType = library });
        var logger = new CapturingLogger<SeriesPosterFilter>();

        await new SeriesPosterFilter(proxy, logger).OnActionExecutionAsync(
            context,
            () => Task.FromResult(new ActionExecutedContext(action, [], new object()) { Result = new OkObjectResult(new[] { item }) }));
        return logger;
    }

    [Theory]
    [InlineData(Tizen, "Items/Latest")]
    [InlineData(Tizen, "Users/{userId}/Items/Latest")]
    [InlineData("Jellyfin for WebOS", "Items/Latest")]
    public async Task LoneEpisode_GetsTheSeriesPoster(string client, string template)
    {
        using var plugin = new PluginScope(_ => { });
        var item = Episode();
        var id = item.Id;
        var tags = item.ImageTags;

        await RunAsync(item, client, template);

        Assert.Equal([ImageType.Thumb], item.ImageTags.Keys);
        Assert.Equal(2, tags.Count);
        Assert.Equal(SeriesId, item.ParentPrimaryImageItemId);
        Assert.Equal("series", item.ParentPrimaryImageTag);
        Assert.Equal(2d / 3, item.PrimaryImageAspectRatio);
        Assert.Equal(id, item.Id);
        Assert.Equal(BaseItemKind.Episode, item.Type);
        Assert.Equal("Episode 4", item.Name);
    }

    [Theory]
    [InlineData("Jellyfin Web", "Items/Latest", CollectionType.tvshows)]
    [InlineData("Jellyfin Android TV", "Items/Latest", CollectionType.tvshows)]
    [InlineData(Tizen, "Items/{itemId}", CollectionType.tvshows)]
    [InlineData(Tizen, "Items/Latest", CollectionType.homevideos)]
    [InlineData(Tizen, "Items/Latest", null)]
    public async Task OtherRequests_AreLeftAlone(string client, string template, CollectionType? library)
    {
        using var plugin = new PluginScope(_ => { });
        var item = Episode();

        await RunAsync(item, client, template, library);

        Assert.Equal("still", item.ImageTags[ImageType.Primary]);
        Assert.Equal("season", item.ParentPrimaryImageTag);
    }

    [Fact]
    public async Task WideEpisodeRow_IsLeftAlone()
    {
        using var plugin = new PluginScope(_ => { });
        var item = Episode();

        await RunAsync(item, types: [BaseItemKind.Episode]);

        Assert.Equal("still", item.ImageTags[ImageType.Primary]);
    }

    [Fact]
    public async Task SettingOff_IsLeftAlone()
    {
        using var plugin = new PluginScope(c => c.TvSeriesPosters = false);
        var item = Episode();

        await RunAsync(item);

        Assert.Equal("still", item.ImageTags[ImageType.Primary]);
    }

    [Fact]
    public async Task OtherItems_AreLeftAlone()
    {
        using var plugin = new PluginScope(_ => { });
        var noPoster = Episode();
        noPoster.SeriesPrimaryImageTag = null;
        var season = Episode();
        season.Type = BaseItemKind.Season;

        await RunAsync(noPoster);
        await RunAsync(season);

        Assert.Equal("still", noPoster.ImageTags[ImageType.Primary]);
        Assert.Equal("still", season.ImageTags[ImageType.Primary]);
    }

    [Fact]
    public async Task Errors_DoNotBreakTheResponse()
    {
        using var plugin = new PluginScope(_ => { });
        var item = Episode();

        var logger = await RunAsync(item, parent: () => throw new InvalidOperationException("library"));

        Assert.Equal("still", item.ImageTags[ImageType.Primary]);
        Assert.Contains(logger.Entries, e => e.Level == LogLevel.Warning);
    }
}

public class ParentLibraryProxy : DispatchProxy
{
    public Func<BaseItem?>? Parent { get; set; }

    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
        => targetMethod?.Name == nameof(ILibraryManager.GetItemById) ? Parent?.Invoke() : null;
}
