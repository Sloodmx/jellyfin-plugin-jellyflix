using System;
using System.Linq;
using System.Text.Json;
using Jellyfin.Plugin.Jellyflix.Api;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class PublicConfigTests
{
    [Fact]
    public void From_CoversEveryDisplaySettingAndExcludesSecrets()
    {
        var config = new PluginConfiguration
        {
            TmdbApiKey = "0123456789abcdef0123456789abcdef",
            PosterWallLibraryIds = "11111111-1111-1111-1111-111111111111",
            RowContinue = false,
            RowLatest = false,
            RowFeatured = false,
            RowComing = false,
            RowRecipes = "4k,hidden",
            HeroTrailers = true,
            UpdateChannel = "dev"
        };
        var dto = PublicJellyflixConfig.From(config);

        var configProps = typeof(PluginConfiguration).GetProperties().Select(p => p.Name).ToHashSet();
        var dtoProps = typeof(PublicJellyflixConfig).GetProperties().Select(p => p.Name).ToHashSet();
        var secrets = new[] { "TmdbApiKey", "PosterWallLibraryIds", "UpdateChannel" };

        Assert.DoesNotContain("TmdbApiKey", dtoProps);
        Assert.DoesNotContain("PosterWallLibraryIds", dtoProps);
        Assert.DoesNotContain("UpdateChannel", dtoProps);
        foreach (var name in configProps)
        {
            if (secrets.Contains(name))
            {
                continue;
            }

            Assert.Contains(name, dtoProps);
        }

        foreach (var name in dtoProps)
        {
            Assert.Contains(name, configProps);
        }

        Assert.False(dto.RowContinue);
        Assert.False(dto.RowLatest);
        Assert.False(dto.RowFeatured);
        Assert.False(dto.RowComing);
        Assert.Equal("4k,hidden", dto.RowRecipes);
        Assert.True(dto.HeroTrailers);

        var json = JsonSerializer.Serialize(dto);
        Assert.DoesNotContain(config.TmdbApiKey, json, StringComparison.Ordinal);
        Assert.DoesNotContain(config.PosterWallLibraryIds, json, StringComparison.Ordinal);
        Assert.DoesNotContain("TmdbApiKey", json, StringComparison.Ordinal);
        Assert.DoesNotContain("PosterWallLibraryIds", json, StringComparison.Ordinal);
        Assert.DoesNotContain("UpdateChannel", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"dev\"", json, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("https://cdn.example.com/logo.png?token=secret", "Jellyflix/BrandLogo")]
    [InlineData("http://cdn.example.com/logo.png", "Jellyflix/BrandLogo")]
    [InlineData("/logo.png", "/logo.png")]
    [InlineData("logo.png", "logo.png")]
    [InlineData("", "")]
    public void From_RewritesRemoteLogoUrlAndKeepsLocalPaths(string configured, string expected)
    {
        var config = new PluginConfiguration { BrandLogoUrl = configured };
        var dto = PublicJellyflixConfig.From(config);
        Assert.Equal(expected, dto.BrandLogoUrl);

        var json = JsonSerializer.Serialize(dto);
        Assert.DoesNotContain("token=secret", json, StringComparison.Ordinal);
        Assert.DoesNotContain("cdn.example.com", json, StringComparison.Ordinal);
    }

    [Fact]
    public void From_RejectsDangerousLogoAndForgotPasswordUrls()
    {
        var config = new PluginConfiguration
        {
            BrandLogoUrl = "javascript:alert(1)",
            ForgotPasswordUrl = "javascript:alert(1)"
        };
        var dto = PublicJellyflixConfig.From(config);
        Assert.Equal(string.Empty, dto.BrandLogoUrl);
        Assert.Equal(string.Empty, dto.ForgotPasswordUrl);

        config.BrandLogoUrl = "//evil.example/logo.png";
        config.ForgotPasswordUrl = "https://ldap.example/reset";
        dto = PublicJellyflixConfig.From(config);
        Assert.Equal(string.Empty, dto.BrandLogoUrl);
        Assert.Equal("https://ldap.example/reset", dto.ForgotPasswordUrl);
    }

    [Fact]
    public void From_ExtremeValuesDoNotLeakIntoJson()
    {
        var config = new PluginConfiguration();
        config.TmdbApiKey = "secret-key-value";
        config.PosterWallLibraryIds = "11111111-1111-1111-1111-111111111111";
        var json = JsonSerializer.Serialize(PublicJellyflixConfig.From(config));
        Assert.DoesNotContain("secret-key-value", json, StringComparison.Ordinal);
        Assert.DoesNotContain("11111111-1111-1111-1111-111111111111", json, StringComparison.Ordinal);
    }
}
