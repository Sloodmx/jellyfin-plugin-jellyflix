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
            RowRequests = false,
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
        var secrets = new[] { "TmdbApiKey", "PosterWallLibraryIds", "UpdateChannel", "WelcomePages", "WelcomeRevision", "TvArt", "TvSeriesPosters", "TvUpcoming", "TvRows", "TvRequests", "TvTrendingLanguages" };
        var computedProps = new[] { "HasTmdb" };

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
            if (computedProps.Contains(name))
            {
                continue;
            }

            Assert.Contains(name, configProps);
        }

        Assert.False(dto.RowContinue);
        Assert.False(dto.RowRequests);
        Assert.False(dto.RowLatest);
        Assert.False(dto.RowFeatured);
        Assert.False(dto.RowComing);
        Assert.Equal("4k,hidden", dto.RowRecipes);
        Assert.True(dto.HeroTrailers);
        Assert.True(dto.HasTmdb);

        var json = JsonSerializer.Serialize(dto);
        Assert.DoesNotContain(config.TmdbApiKey, json, StringComparison.Ordinal);
        Assert.DoesNotContain(config.PosterWallLibraryIds, json, StringComparison.Ordinal);
        Assert.DoesNotContain("TmdbApiKey", json, StringComparison.Ordinal);
        Assert.DoesNotContain("PosterWallLibraryIds", json, StringComparison.Ordinal);
        Assert.DoesNotContain("UpdateChannel", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"dev\"", json, StringComparison.Ordinal);
        Assert.Contains("\"HasTmdb\":true", json, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("secret-key-value")]
    [InlineData("0123456789abcdef0123456789abcde")]
    [InlineData("0123456789abcdef0123456789abcdef0")]
    [InlineData("0123456789abcdef0123456789abcdeg")]
    public void From_HasTmdbIsFalseForEmptyOrInvalidKeyAndNeverExposesIt(string key)
    {
        var config = new PluginConfiguration { TmdbApiKey = key };
        var dto = PublicJellyflixConfig.From(config);

        Assert.False(dto.HasTmdb);
        var json = JsonSerializer.Serialize(dto);
        Assert.Contains("\"HasTmdb\":false", json, StringComparison.Ordinal);
        if (key.Trim().Length > 0)
        {
            Assert.DoesNotContain(key.Trim(), json, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void From_HasTmdbIsTrueForValidTrimmedKeyWithoutExposingIt()
    {
        const string key = "0123456789abcdef0123456789abcdef";
        var config = new PluginConfiguration { TmdbApiKey = "  " + key + "  " };
        var dto = PublicJellyflixConfig.From(config);

        Assert.True(dto.HasTmdb);
        var json = JsonSerializer.Serialize(dto);
        Assert.Contains("\"HasTmdb\":true", json, StringComparison.Ordinal);
        Assert.DoesNotContain(key, json, StringComparison.Ordinal);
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
        Assert.Equal(expected.Replace("BrandLogo", "TvLogo", StringComparison.Ordinal), PublicJellyflixConfig.From(new PluginConfiguration { TvLogoUrl = configured }).TvLogoUrl);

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
        var dto = PublicJellyflixConfig.From(config);
        var json = JsonSerializer.Serialize(dto);
        Assert.False(dto.HasTmdb);
        Assert.DoesNotContain("secret-key-value", json, StringComparison.Ordinal);
        Assert.DoesNotContain("11111111-1111-1111-1111-111111111111", json, StringComparison.Ordinal);
    }
}
