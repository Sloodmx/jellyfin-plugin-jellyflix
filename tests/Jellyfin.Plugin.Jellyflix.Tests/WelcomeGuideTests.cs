using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Xml.Serialization;
using Jellyfin.Plugin.Jellyflix.Api;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class WelcomeGuideTests
{
    private static WelcomeStore NewStore(string root)
        => new(NullLogger<WelcomeStore>.Instance, new FakeApplicationPaths(root));

    [Fact]
    public void Store_RemembersTheEditionPerUserAcrossRestarts()
    {
        var root = Directory.CreateTempSubdirectory("jellyflix-welcome-").FullName;
        try
        {
            var user = Guid.NewGuid();
            var store = NewStore(root);
            Assert.False(store.HasSeen(user, 0));
            store.MarkSeen(user, 0);

            store = NewStore(root);
            Assert.True(store.HasSeen(user, 0));
            Assert.False(store.HasSeen(user, 1));
            Assert.False(store.HasSeen(Guid.NewGuid(), 0));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void Store_StartsOverWhenTheFileIsBroken()
    {
        var root = Directory.CreateTempSubdirectory("jellyflix-welcome-").FullName;
        try
        {
            var folder = Directory.CreateDirectory(Path.Combine(root, "data", "jellyflix")).FullName;
            File.WriteAllText(Path.Combine(folder, "welcome.json"), "{ nope");
            var user = Guid.NewGuid();
            var store = NewStore(root);
            Assert.False(store.HasSeen(user, 0));
            store.MarkSeen(user, 0);
            Assert.True(NewStore(root).HasSeen(user, 0));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void Normalize_CleansPagesAndDropsEmptyOnes()
    {
        var pages = ConfigValidation.NormalizeWelcomePages(
        [
            null,
            new WelcomePage { Link1Label = "Nowhere" },
            new WelcomePage
            {
                Title = " Phone \u0007",
                Text = "One\r\nTwo\n\nThree ",
                ImageUrl = "//evil.example/a.png",
                Link1Url = "javascript:alert(1)",
                Link2Url = " https://requests.example/ "
            }
        ]);

        var page = Assert.Single(pages);
        Assert.Equal("Phone", page.Title);
        Assert.Equal("One\nTwo\n\nThree", page.Text);
        Assert.Equal(string.Empty, page.ImageUrl);
        Assert.Equal(string.Empty, page.Link1Url);
        Assert.Equal("https://requests.example/", page.Link2Url);

        Assert.Empty(ConfigValidation.NormalizeWelcomePages(null));
        var many = Enumerable.Range(0, 40).Select(i => new WelcomePage { Title = "P" + i }).ToArray();
        Assert.Equal(ConfigValidation.MaxWelcomePages, ConfigValidation.NormalizeWelcomePages(many).Length);
    }

    [Fact]
    public void Pages_SurviveTheXmlConfigurationFile()
    {
        var serializer = new XmlSerializer(typeof(PluginConfiguration));
        var config = new PluginConfiguration { WelcomePages = [new WelcomePage { Title = "A", Text = "One\n\nTwo", Enabled = false }] };
        using var buffer = new MemoryStream();
        serializer.Serialize(buffer, config);
        buffer.Position = 0;

        var page = Assert.Single(((PluginConfiguration)serializer.Deserialize(buffer)!).WelcomePages);
        Assert.Equal("One\n\nTwo", page.Text);
        Assert.False(page.Enabled);
    }

    [Fact]
    public void Pages_AreNeverPublic()
    {
        var config = new PluginConfiguration
        {
            WelcomeEnabled = true,
            WelcomePages = [new WelcomePage { Title = "Secret title", Link1Url = "https://requests.example/" }, new WelcomePage { Enabled = false }]
        };
        var dto = PublicJellyflixConfig.From(config);
        Assert.True(dto.WelcomeEnabled);
        var json = JsonSerializer.Serialize(dto);
        Assert.DoesNotContain("Secret title", json, StringComparison.Ordinal);
        Assert.DoesNotContain("requests.example", json, StringComparison.Ordinal);
        Assert.Single(JellyflixWelcomeController.VisiblePages(config));
        Assert.NotEmpty(typeof(JellyflixWelcomeController).GetCustomAttributes(typeof(AuthorizeAttribute), true));

        config.WelcomePages[0].Enabled = false;
        Assert.False(PublicJellyflixConfig.From(config).WelcomeEnabled);
        config.WelcomePages[0].Enabled = true;
        config.WelcomeEnabled = false;
        Assert.Empty(JellyflixWelcomeController.VisiblePages(config));
    }
}
