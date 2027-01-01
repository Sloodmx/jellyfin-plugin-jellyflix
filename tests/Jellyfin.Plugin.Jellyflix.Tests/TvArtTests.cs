using System;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Claims;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Branding;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Controllers;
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
        var movie = new TvArtService.Title(Guid.NewGuid(), false);
        var series = new TvArtService.Title(Guid.NewGuid(), true);
        var set = new TvArtService.Title(Guid.NewGuid(), false);
        var css = TvArtService.Build([set, movie, series]);

        Assert.Contains($".btnPlaystate[data-id=\"{movie.Id:N}\"]{{", css, StringComparison.Ordinal);
        Assert.Contains($".btnPlaystate[data-id=\"{series.Id:N}\"],.parentName a[data-id=\"{series.Id:N}\"]{{", css, StringComparison.Ordinal);
        Assert.Contains($".btnPlaystate[data-id=\"{set.Id:N}\"]{{", css, StringComparison.Ordinal);
        Assert.Empty(TvArtService.Build([]));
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
        var controller = new JellyflixTvController(library, null!, NewStore(), null!, logger)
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

    [Fact]
    public void Token_GivesTheUsersOfItsAddressOnly()
    {
        var user = Guid.NewGuid();
        var store = NewStore();
        var token = store.CreateToken(Home, Now);
        Assert.Empty(store.GetUsers(token, Now));

        store.Remember(Home, user, Now);
        store.Remember(IPAddress.Parse("203.0.113.8"), Guid.NewGuid(), Now);

        Assert.Equal([user], store.GetUsers(token, Now));
        Assert.Empty(store.GetUsers(store.CreateToken(IPAddress.Parse("198.51.100.1"), Now), Now));
        Assert.DoesNotContain("203.0.113", token, StringComparison.Ordinal);
        Assert.Matches("^[0-9A-F.]+$", token);
    }

    [Fact]
    public void Token_SurvivesRestartAndExpires()
    {
        var store = NewStore();
        store.Remember(Home, Guid.NewGuid(), Now);
        var token = store.CreateToken(Home, Now);

        Assert.Single(NewStore().GetUsers(token, Now.AddDays(6)));
        Assert.Empty(NewStore().GetUsers(token, Now.AddDays(14)));

        // Another server, another key.
        File.Delete(Path.Combine(_root, "data", "jellyflix", "tv.key"));
        Assert.Empty(NewStore().GetUsers(token, Now));
    }

    [Fact]
    public void Token_ChangedOrMalformedGivesNothing()
    {
        var store = NewStore();
        store.Remember(Home, Guid.NewGuid(), Now);
        var token = store.CreateToken(Home, Now);
        var parts = token.Split('.');
        var later = (int.Parse(parts[0], System.Globalization.CultureInfo.InvariantCulture) - 1).ToString(System.Globalization.CultureInfo.InvariantCulture);

        foreach (var bad in new[] { null, string.Empty, ".", parts[0], parts[0] + ".", later + "." + parts[1], token + "0", token[..^1], new string('9', 200), "-1." + parts[1], "99999999999." + parts[1] })
        {
            Assert.Empty(store.GetUsers(bad, Now));
        }
    }

    [Theory]
    [InlineData("@import url(\"https://h/Jellyflix/tv.css\");", "@import url(\"https://h/Jellyflix/tv.css?k=T\");")]
    [InlineData("@import url('https://h/base/Jellyflix/tv.css');", "@import url('https://h/base/Jellyflix/tv.css?k=T');")]
    [InlineData("@import url(https://h/Jellyflix/tv.css);", "@import url(https://h/Jellyflix/tv.css?k=T);")]
    [InlineData("@IMPORT \"https://h/jellyflix/TV.css\" screen;", "@IMPORT \"https://h/jellyflix/TV.css?k=T\" screen;")]
    [InlineData("@import url( \"https://h/Jellyflix/tv.css?v=2&k=old\" );\r\na{}", "@import url( \"https://h/Jellyflix/tv.css?v=2&k=T\" );\r\na{}")]
    [InlineData("@import url(https://h/Jellyflix/tv.css?#x)", "@import url(https://h/Jellyflix/tv.css?k=T#x)")]
    [InlineData("@import url(a/Jellyflix/tv.css);@import 'b/Jellyflix/tv.css'", "@import url(a/Jellyflix/tv.css?k=T);@import 'b/Jellyflix/tv.css?k=T'")]
    [InlineData("/* @import url(https://h/Jellyflix/tv.css); */ a { b: url(/Jellyflix/tv.css) }", null)]
    [InlineData("@import url(https://h/Jellyflix/tv.css.map); @import url(https://h/other.css);\n  a  {}", null)]
    public void Branding_AddsTheTokenToTheImportOnly(string css, string? expected)
    {
        Assert.Equal(expected ?? css, BrandingTokenFilter.SetToken(css, "T"));
        Assert.DoesNotContain("k=T", BrandingTokenFilter.SetToken(expected ?? css, null)!, StringComparison.Ordinal);
    }

    [Fact]
    public void Branding_RemovingATokenLeavesOtherCssAsWritten()
    {
        const string Css = "@import url(https://h/Jellyflix/tv.css?);\r\n@import 'https://h/Jellyflix/tv.css?a=1&&b=2';\n";
        Assert.Equal(Css, BrandingTokenFilter.SetToken(Css, null));
        Assert.Null(BrandingTokenFilter.SetToken(null, "T"));
    }

    [Theory]
    [InlineData("Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 76.0.3809.146/6.0 TV Safari/537.36", true, true)]
    [InlineData("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36", true, false)]
    [InlineData("Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0)", false, false)]
    public void Branding_OnlyChangesTheResponseSentToASamsungTv(string agent, bool art, bool changed)
    {
        using var plugin = new PluginScope(c => c.TvArt = art);
        const string Css = "@import url(\"https://h/Jellyflix/tv.css\");";
        var store = NewStore();
        store.Remember(Home, Guid.NewGuid());
        var saved = new BrandingOptionsDto { CustomCss = Css, LoginDisclaimer = "hello", SplashscreenEnabled = true };
        foreach (var value in new object[] { saved, Css })
        {
            var http = new DefaultHttpContext();
            http.Connection.RemoteIpAddress = Home;
            http.Request.Headers.UserAgent = agent;
            var action = new ActionContext(http, new RouteData(), new ControllerActionDescriptor { ControllerName = "Branding" });
            var context = new ActionExecutedContext(action, [], new object()) { Result = new ObjectResult(value) };

            new BrandingTokenFilter(store, NewStylesheets()).OnActionExecuted(context);

            var sent = ((ObjectResult)context.Result).Value;
            var css = sent as string ?? ((BrandingOptionsDto)sent!).CustomCss!;
            Assert.Equal(changed, css != Css);
            Assert.Equal(changed ? "private, no-store" : string.Empty, http.Response.Headers.CacheControl.ToString());
            Assert.Equal(Css, saved.CustomCss);
            if (changed)
            {
                Assert.Single(store.GetUsers(css.Split("k=")[1].Split('"')[0]));
            }

            if (sent is BrandingOptionsDto dto)
            {
                Assert.Equal("hello", dto.LoginDisclaimer);
                Assert.True(dto.SplashscreenEnabled);
            }
        }
    }

    [Fact]
    public void Branding_NeverSavesAToken()
    {
        var branding = new BrandingOptionsDto { CustomCss = "@import url(https://h/Jellyflix/tv.css?k=1.AB);" };
        new BrandingTokenFilter(NewStore(), NewStylesheets()).OnActionExecuting(new ActionExecutingContext(
            new ActionContext(new DefaultHttpContext(), new RouteData(), new ActionDescriptor()),
            [],
            new System.Collections.Generic.Dictionary<string, object?> { ["configuration"] = branding },
            new object()));

        Assert.Equal("@import url(https://h/Jellyflix/tv.css);", branding.CustomCss);
    }

    [Fact]
    public void Stylesheets_AreCurrentOnceTheAppStarted()
    {
        var other = System.Net.IPAddress.Parse("192.0.2.44");
        var store = NewStylesheets();
        Assert.False(store.IsCurrent(Home, "tv"));
        store.Remember(Home);
        Assert.False(store.IsCurrent(other, "tv"));
        Assert.True(store.IsCurrent(Home, "tv"));

        // The same TV from another address or after a restart, then another TV, then another version.
        Assert.True(store.IsCurrent(other, "tv"));
        Assert.True(NewStylesheets().IsCurrent(other, "tv"));
        Assert.False(NewStylesheets().IsCurrent(Home, "tv 2"));
        var file = System.IO.Path.Combine(new FakeApplicationPaths(_root).DataPath, "jellyflix", "tv-css.json");
        System.IO.File.WriteAllText(file, """{"Build":"old","Known":["tv"]}""");
        Assert.False(NewStylesheets().IsCurrent(Home, "tv"));
    }

    private TvStylesheetStore NewStylesheets()
        => new(new FakeApplicationPaths(_root), NullLogger<TvStylesheetStore>.Instance);

    private KnownAddressStore NewStore()
        => new(NullLogger<KnownAddressStore>.Instance, new FakeApplicationPaths(_root));
}
