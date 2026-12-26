using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public class AvatarGuardFilterTests
{
    private static ClaimsPrincipal Principal(params Claim[] claims)
        => new(new ClaimsIdentity(claims, "TestAuth"));

    private static ClaimsPrincipal NonAdmin()
        => Principal(new Claim(ClaimTypes.Name, "bob"), new Claim(ClaimTypes.Role, "User"));

    private static ClaimsPrincipal Admin()
        => Principal(new Claim(ClaimTypes.Name, "root"), new Claim(ClaimTypes.Role, "Administrator"));

    private static ClaimsPrincipal ApiKey()
        => Principal(new Claim(ClaimTypes.Name, "key"), new Claim("Jellyfin-IsApiKey", "true"));

    private static ClaimsPrincipal Anonymous()
        => new(new ClaimsIdentity());

    private static async Task<(ActionExecutingContext Context, bool NextCalled)> RunAsync(
        string method,
        string controller,
        string action,
        ClaimsPrincipal user,
        string path = "/UserImage",
        string? template = null)
    {
        var http = new DefaultHttpContext { User = user };
        http.Request.Method = method;
        http.Request.Path = path;
        var descriptor = new ControllerActionDescriptor
        {
            ControllerName = controller,
            ActionName = action,
            AttributeRouteInfo = template is null ? null : new AttributeRouteInfo { Template = template }
        };
        var actionContext = new ActionContext(http, new RouteData(), descriptor);
        var filters = new List<IFilterMetadata>();
        var arguments = new Dictionary<string, object?>();
        var context = new ActionExecutingContext(actionContext, filters, arguments, new object());
        var nextCalled = false;
        Task<ActionExecutedContext> Next()
        {
            nextCalled = true;
            return Task.FromResult(new ActionExecutedContext(actionContext, filters, context.Controller));
        }

        var filter = new AvatarGuardFilter(NullLogger<AvatarGuardFilter>.Instance);
        await filter.OnActionExecutionAsync(context, Next);
        return (context, nextCalled);
    }

    [Theory]
    [InlineData("POST", "PostUserImage", "/UserImage", null)]
    [InlineData("DELETE", "DeleteUserImage", "/UserImage", null)]
    [InlineData("POST", "PostUserImage", "/UserImage/", null)]
    [InlineData("POST", "PostUserImage", "/userimage/", null)]
    [InlineData("POST", "PostUserImageLegacy", "/Users/abc/Images/Primary", "Users/{userId}/Images/{imageType}")]
    [InlineData("DELETE", "DeleteUserImageLegacy", "/Users/abc/Images/UserImage", "Users/{userId}/Images/{imageType}")]
    [InlineData("DELETE", "DeleteUserImageByIndexLegacy", "/Users/abc/Images/Profile/0", "Users/{userId}/Images/{imageType}/{index}")]
    public async Task BlocksNonAdminAvatarWrites(
        string method,
        string action,
        string path,
        string? template)
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = true;
            c.HideAvatarChange = true;
        });

        var (context, nextCalled) = await RunAsync(method, "Image", action, NonAdmin(), path, template);

        var result = Assert.IsType<StatusCodeResult>(context.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, result.StatusCode);
        Assert.False(nextCalled);
    }

    [Fact]
    public async Task BlocksWhenSkinIsDisabledButHideAvatarChangeIsOn()
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = false;
            c.HideAvatarChange = true;
        });

        var (context, nextCalled) = await RunAsync("POST", "Image", "PostUserImage", NonAdmin());

        var result = Assert.IsType<StatusCodeResult>(context.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, result.StatusCode);
        Assert.False(nextCalled);
    }

    [Fact]
    public async Task AllowsAdministratorClaims()
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = true;
            c.HideAvatarChange = true;
        });

        var (context, nextCalled) = await RunAsync("POST", "Image", "PostUserImage", Admin());

        Assert.Null(context.Result);
        Assert.True(nextCalled);
    }

    [Fact]
    public async Task AllowsApiKeyClaims()
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = true;
            c.HideAvatarChange = true;
        });

        var (context, nextCalled) = await RunAsync("DELETE", "Image", "DeleteUserImage", ApiKey());

        Assert.Null(context.Result);
        Assert.True(nextCalled);
    }

    [Fact]
    public async Task BlocksAnonymousCallers()
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = true;
            c.HideAvatarChange = true;
        });

        var (context, nextCalled) = await RunAsync("POST", "Image", "PostUserImage", Anonymous());

        var result = Assert.IsType<StatusCodeResult>(context.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, result.StatusCode);
        Assert.False(nextCalled);
    }

    [Fact]
    public async Task AllowsNonAdminWhenHideAvatarChangeIsOff()
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = true;
            c.HideAvatarChange = false;
        });

        var (context, nextCalled) = await RunAsync("POST", "Image", "PostUserImage", NonAdmin());

        Assert.Null(context.Result);
        Assert.True(nextCalled);
    }

    [Theory]
    [InlineData("GET", "Image", "GetUserImage", "/UserImage", null)]
    [InlineData("POST", "Image", "PostItemImage", "/Items/abc/Images/Primary", "Items/{itemId}/Images/{imageType}")]
    [InlineData("DELETE", "Image", "DeleteItemImage", "/Items/abc/Images/Primary", "Items/{itemId}/Images/{imageType}")]
    [InlineData("POST", "Image", "PostBrandingSplashscreen", "/Branding/Splashscreen", "Branding/Splashscreen")]
    [InlineData("POST", "Items", "PostUserImage", "/UserImage", null)]
    public async Task AllowsReadsAndUnrelatedActions(
        string method,
        string controller,
        string action,
        string path,
        string? template)
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = true;
            c.HideAvatarChange = true;
        });

        var (context, nextCalled) = await RunAsync(method, controller, action, NonAdmin(), path, template);

        Assert.Null(context.Result);
        Assert.True(nextCalled);
    }

    [Fact]
    public void IsAdministrator_UsesAuthenticatedClaimsOnly()
    {
        Assert.True(AvatarGuardFilter.IsAdministrator(Admin()));
        Assert.True(AvatarGuardFilter.IsAdministrator(ApiKey()));
        Assert.False(AvatarGuardFilter.IsAdministrator(NonAdmin()));
        Assert.False(AvatarGuardFilter.IsAdministrator(Anonymous()));
        Assert.False(AvatarGuardFilter.IsAdministrator(null));

        var unauthenticatedAdminClaim = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Role, "Administrator")]));
        Assert.False(AvatarGuardFilter.IsAdministrator(unauthenticatedAdminClaim));
    }
}
