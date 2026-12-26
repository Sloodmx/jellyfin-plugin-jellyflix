using Jellyfin.Plugin.Jellyflix;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Routing;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class AvatarGuardTests
{
    private static ControllerActionDescriptor Descriptor(
        string controller,
        string action,
        string? template = null)
        => new()
        {
            ControllerName = controller,
            ActionName = action,
            AttributeRouteInfo = template is null ? null : new AttributeRouteInfo { Template = template }
        };

    [Theory]
    [InlineData("POST", "Image", "PostUserImage", "/UserImage", null, true)]
    [InlineData("DELETE", "Image", "DeleteUserImage", "/UserImage", null, true)]
    [InlineData("POST", "Image", "PostUserImage", "/UserImage/", null, true)]
    [InlineData("POST", "Image", "PostUserImage", "/userimage/", null, true)]
    [InlineData("POST", "image", "PostUserImage", "/UserImage", null, true)]
    [InlineData("POST", "Image", "PostUserImageLegacy", "/Users/abc/Images/Primary", "Users/{userId}/Images/{imageType}", true)]
    [InlineData("DELETE", "Image", "DeleteUserImageLegacy", "/Users/abc/Images/UserImage", "Users/{userId}/Images/{imageType}", true)]
    [InlineData("DELETE", "Image", "DeleteUserImageByIndexLegacy", "/Users/abc/Images/Profile/0", "Users/{userId}/Images/{imageType}/{index}", true)]
    [InlineData("POST", "Image", "UploadAvatar", "/UserImage", "UserImage", true)]
    [InlineData("GET", "Image", "GetUserImage", "/UserImage", null, false)]
    [InlineData("HEAD", "Image", "GetUserImage", "/UserImage", null, false)]
    [InlineData("POST", "Items", "PostUserImage", "/UserImage", null, false)]
    [InlineData("POST", "Image", "PostItemImage", "/UserImage", null, false)]
    [InlineData("POST", "Image", "PostItemImage", "/Items/abc/Images/Primary", "Items/{itemId}/Images/{imageType}", false)]
    [InlineData("DELETE", "Image", "DeleteItemImage", "/Items/abc/Images/Primary", "Items/{itemId}/Images/{imageType}", false)]
    [InlineData("POST", "Image", "PostBrandingSplashscreen", "/Branding/Splashscreen", "Branding/Splashscreen", false)]
    [InlineData("POST", "Image", "PostUserImageLegacy", "/Users/abc/Policy", null, true)]
    public void IsAvatarWrite_MatchesOnlyMatchedAvatarWrites(
        string method,
        string controller,
        string action,
        string path,
        string? template,
        bool expected)
    {
        var ctx = new DefaultHttpContext();
        ctx.Request.Method = method;
        ctx.Request.Path = path;
        Assert.Equal(expected, AvatarGuardFilter.IsAvatarWrite(Descriptor(controller, action, template), ctx.Request));
    }

    [Fact]
    public void IsAvatarWrite_IgnoresNonControllerActionDescriptor()
    {
        var ctx = new DefaultHttpContext();
        ctx.Request.Method = "POST";
        ctx.Request.Path = "/UserImage";
        Assert.False(AvatarGuardFilter.IsAvatarWrite(new ActionDescriptor(), ctx.Request));
    }
}

public class LegacyConfigurationTests
{
    [Fact]
    public void Migrate_CopiesAmberfinSettingsOnce()
    {
        var dir = System.IO.Directory.CreateTempSubdirectory("jflix").FullName;
        try
        {
            var legacy = System.IO.Path.Combine(dir, "Jellyfin.Plugin.Amberfin.xml");
            var current = System.IO.Path.Combine(dir, "Jellyfin.Plugin.Jellyflix.xml");
            System.IO.File.WriteAllText(legacy, "<old/>");
            Assert.True(Plugin.MigrateLegacyConfiguration(dir));
            Assert.Equal("<old/>", System.IO.File.ReadAllText(current));
            System.IO.File.WriteAllText(current, "<new/>");
            Assert.False(Plugin.MigrateLegacyConfiguration(dir));
            Assert.Equal("<new/>", System.IO.File.ReadAllText(current));
        }
        finally
        {
            System.IO.Directory.Delete(dir, true);
        }
    }

    [Fact]
    public void Migrate_NoLegacyFile_DoesNothing()
    {
        var dir = System.IO.Directory.CreateTempSubdirectory("jflix").FullName;
        try
        {
            Assert.False(Plugin.MigrateLegacyConfiguration(dir));
        }
        finally
        {
            System.IO.Directory.Delete(dir, true);
        }
    }
}
