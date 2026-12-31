using System;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Claims;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public sealed class TvArtTests : IDisposable
{
    private static readonly IPAddress Home = IPAddress.Parse("203.0.113.7");
    private static readonly DateTime Now = new(2026, 12, 31, 12, 0, 0, DateTimeKind.Utc);
    private readonly string _root = Directory.CreateTempSubdirectory("jellyflix-tv-").FullName;

    public void Dispose() => Directory.Delete(_root, true);

    [Fact]
    public void Store_KnowsOnlyAddressesOfUsers()
    {
        var user = Guid.NewGuid();
        var store = NewStore();
        store.Remember(Home, user, Now);

        Assert.Equal([user], store.GetUsers(Home, Now));
        Assert.Equal([user], store.GetUsers(Home.MapToIPv6(), Now));
        Assert.Empty(store.GetUsers(IPAddress.Parse("203.0.113.8"), Now));
    }

    [Fact]
    public void Store_TreatsOneIpv6NetworkAsOneHome()
    {
        var store = NewStore();
        store.Remember(IPAddress.Parse("2001:db8:1:2:aaaa::1"), Guid.NewGuid(), Now);

        Assert.Single(store.GetUsers(IPAddress.Parse("2001:db8:1:2:bbbb::9"), Now));
        Assert.Empty(store.GetUsers(IPAddress.Parse("2001:db8:1:3:aaaa::1"), Now));
    }

    [Fact]
    public void Store_SurvivesRestartAndForgetsAfter30Days()
    {
        var user = Guid.NewGuid();
        NewStore().Remember(Home, user, Now);

        Assert.Equal([user], NewStore().GetUsers(Home, Now.AddDays(29)));
        Assert.Empty(NewStore().GetUsers(Home, Now.AddDays(31)));
    }

    [Fact]
    public void Store_ClearAndUnreadableFileLeaveNothing()
    {
        var store = NewStore();
        store.Remember(Home, Guid.NewGuid(), Now);
        store.Clear();
        Assert.Empty(NewStore().GetUsers(Home, Now));

        File.WriteAllText(Path.Combine(_root, "data", "jellyflix", "addresses.json"), "{broken");
        Assert.Empty(NewStore().GetUsers(Home, Now));
    }

    [Theory]
    [InlineData(true, true, 1)]
    [InlineData(false, true, 0)]
    [InlineData(true, false, 0)]
    public void Filter_RemembersSignedInUsersOnly(bool art, bool signedIn, int expected)
    {
        using var plugin = new PluginScope(c => c.TvArt = art);
        var store = NewStore();
        var http = new DefaultHttpContext();
        http.Connection.RemoteIpAddress = Home;
        var claims = new[] { new Claim("Jellyfin-UserId", Guid.NewGuid().ToString("N")) };
        http.User = new ClaimsPrincipal(signedIn ? new ClaimsIdentity(claims, "test") : new ClaimsIdentity(claims));

        new KnownAddressFilter(store).OnActionExecuting(new ActionExecutingContext(
            new ActionContext(http, new RouteData(), new ActionDescriptor()), [], new System.Collections.Generic.Dictionary<string, object?>(), new object()));

        Assert.Equal(expected, store.GetUsers(Home).Length);
    }

    [Fact]
    public void Filter_IgnoresApiKeys()
        => Assert.Null(KnownAddressFilter.GetUserId(new ClaimsPrincipal(new ClaimsIdentity([new Claim("Jellyfin-UserId", Guid.Empty.ToString("N"))], "test"))));

    [Fact]
    public void Build_WritesOneRulePerTitle()
    {
        var movie = new TvArtService.Title(Guid.NewGuid(), false, true);
        var series = new TvArtService.Title(Guid.NewGuid(), true, true);
        var set = new TvArtService.Title(Guid.NewGuid(), false, false);
        var css = TvArtService.Build([set, movie, series], 0);

        Assert.Contains($"--amb-home-art:url(../Items/{movie.Id:N}/Images/Backdrop", css, StringComparison.Ordinal);
        Assert.Contains($".btnPlaystate[data-id=\"{movie.Id:N}\"]{{", css, StringComparison.Ordinal);
        Assert.Contains($".btnPlaystate[data-id=\"{series.Id:N}\"],.parentName a[data-id=\"{series.Id:N}\"]{{", css, StringComparison.Ordinal);
        Assert.Contains($".btnPlaystate[data-id=\"{set.Id:N}\"]{{", css, StringComparison.Ordinal);
        Assert.DoesNotContain("--amb-home-art", TvArtService.Build([set], 0), StringComparison.Ordinal);
        Assert.Empty(TvArtService.Build([], 0));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void TvCss_IsServedToStrangersWithoutArtEvenWhenTheSkinIsOff(bool enabled)
    {
        using var plugin = new PluginScope(c => c.Enabled = enabled);
        var library = DispatchProxy.Create<ILibraryManager, DelegateLibraryProxy>();
        ((DelegateLibraryProxy)(object)library).OnGetItemList = () => throw new InvalidOperationException("a stranger must not reach the library");
        var logger = new CapturingLogger<JellyflixTvController>();
        var controller = new JellyflixTvController(library, null!, NewStore(), logger)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };
        controller.HttpContext.Connection.RemoteIpAddress = Home;

        var css = Assert.IsType<ContentResult>(controller.GetTvCss()).Content!;

        Assert.Contains("html.layout-tv", css, StringComparison.Ordinal);
        Assert.DoesNotContain(".btnPlaystate[data-id", css, StringComparison.Ordinal);
        Assert.Equal("private, no-store", controller.Response.Headers.CacheControl.ToString());
        Assert.Equal("*", controller.Response.Headers.AccessControlAllowOrigin.ToString());
        Assert.Empty(logger.Entries);
    }

    private KnownAddressStore NewStore()
        => new(NullLogger<KnownAddressStore>.Instance, new FakeApplicationPaths(_root));
}
