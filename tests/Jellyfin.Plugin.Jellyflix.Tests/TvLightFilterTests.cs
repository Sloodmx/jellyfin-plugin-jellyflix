using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class TvLightFilterTests
{
    private const string Samsung = "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36";
    private const string Lg = "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36";
    private const string Pc = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";

    private static BaseItemDto Item() => new()
    {
        ImageBlurHashes = new() { [ImageType.Primary] = new() { ["tag"] = "hash" } },
        People = [new BaseItemPerson { ImageBlurHashes = new() { [ImageType.Primary] = new() { ["tag"] = "hash" } } }]
    };

    private static async Task<IDictionary<string, object?>> RunAsync(string action, object? value, string? client = null, string agent = Samsung, Dictionary<string, object?>? arguments = null)
    {
        var http = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(client is null ? [] : [new Claim("Jellyfin-Client", client)], "TestAuth")) };
        http.Request.Headers.UserAgent = agent;
        var context = new ActionContext(http, new RouteData(), new ControllerActionDescriptor { ActionName = action });
        var executing = new ActionExecutingContext(context, [], arguments ?? [], new object());
        await new TvLightFilter().OnActionExecutionAsync(
            executing,
            () => Task.FromResult(new ActionExecutedContext(context, [], new object()) { Result = new ObjectResult(value) }));
        return executing.ActionArguments;
    }

    [Theory]
    [InlineData("Jellyfin for Tizen", true)]
    [InlineData("Jellyfin for WebOS", true)]
    [InlineData("Jellyfin Web", false)]
    [InlineData("Jellyfin Android TV", false)]
    public async Task Previews_AreOnlyLeftOutForWebTvApps(string client, bool removed)
    {
        var items = Enumerable.Range(0, 5).Select(_ => Item()).ToArray();
        await RunAsync("GetItem", items[0], client);
        await RunAsync("GetItems", new QueryResult<BaseItemDto>([items[1]]), client);
        await RunAsync("GetLatestMedia", new List<BaseItemDto> { items[2] }, client);
        await RunAsync("GetLatestMedia", new[] { items[3] }, client);
        await RunAsync("GetMovieRecommendations", new List<RecommendationDto> { new() { Items = [items[4]] } }, client);

        Assert.All(items, item =>
        {
            Assert.Equal(removed, item.ImageBlurHashes.Count == 0);
            Assert.Equal(removed, item.People[0].ImageBlurHashes.Count == 0);
        });
    }

    [Theory]
    [InlineData(Samsung, ImageType.Primary, 300, 96, 80)]
    [InlineData(Lg, ImageType.Thumb, 300, 96, 80)]
    [InlineData(Samsung, ImageType.Primary, 300, 70, 70)]
    [InlineData(Samsung, ImageType.Backdrop, null, 96, 96)]
    [InlineData(Samsung, ImageType.Logo, 300, 96, 96)]
    [InlineData(Pc, ImageType.Primary, 300, 96, 96)]
    public async Task Cards_GetLighterPictures(string agent, ImageType type, int? width, int quality, int expected)
    {
        var arguments = await RunAsync("GetItemImage", null, null, agent, new() { ["imageType"] = type, ["fillWidth"] = width, ["quality"] = quality });
        Assert.Equal(expected, arguments["quality"]);
    }

    [Fact]
    public async Task NothingIsAddedWithoutAQuality()
    {
        var arguments = await RunAsync("GetItemImage", null, null, Samsung, new() { ["imageType"] = ImageType.Primary, ["fillWidth"] = 300 });
        Assert.False(arguments.ContainsKey("quality"));
    }
}
