using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class PluginConfigurationTests
{
    [Fact]
    public void Defaults_AreSafe()
    {
        var c = new PluginConfiguration();
        Assert.True(c.Enabled);
        Assert.Equal("#e50914", c.AccentColor);
        Assert.Equal(string.Empty, c.BrandName);
        Assert.Equal(string.Empty, c.BrandLogoUrl);
        Assert.Equal(7, c.NewBadgeDays);
        Assert.Equal("Medium", c.CardSize);
        Assert.Equal(HeroSource.Latest, c.HeroSource);
        Assert.Equal("Trending", c.Top10Source);
        Assert.Equal("continue,latest,top10,seasonal,mylist,because,liked,neweps,featured,genres", c.RowOrder);
        Assert.True(c.RowSeasonal);
        Assert.False(c.HeroOnPhone);
        Assert.True(c.StreamingHome);
        Assert.False(c.HeroTrailers);
        Assert.True(c.RowContinue);
        Assert.True(c.RowLatest);
        Assert.True(c.RowFeatured);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(string.Empty, c.PosterWallLibraryIds);
    }

    [Fact]
    public void Defaults_KeepPrivacy()
    {
        var c = new PluginConfiguration();
        // No account tiles and no poster wall for visitors who are not signed in.
        Assert.False(c.ShowProfilePicker);
        Assert.Equal("Jellyfin", c.LoginBackground);
        Assert.Equal(string.Empty, c.ForgotPasswordUrl);
        // No external connections by default: no trailers, no TMDb scraping, no poster wall libraries.
        Assert.False(c.HeroTrailers);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(string.Empty, c.PosterWallLibraryIds);
    }

    [Fact]
    public void Defaults_StringsAreNeverNull()
    {
        var c = new PluginConfiguration();
        foreach (var p in typeof(PluginConfiguration).GetProperties().Where(p => p.PropertyType == typeof(string)))
        {
            Assert.NotNull(p.GetValue(c));
        }
    }

    [Fact]
    public void ConfigPage_HasAControlForEverySetting()
    {
        var html = ReadConfigPage();
        foreach (var p in typeof(PluginConfiguration).GetProperties(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
        {
            Assert.True(html.Contains("id=\"" + p.Name + "\"", StringComparison.Ordinal), "No control for " + p.Name);
        }
    }

    [Fact]
    public void ConfigPage_HasNoUnknownControls()
    {
        var html = ReadConfigPage();
        var names = typeof(PluginConfiguration).GetProperties().Select(p => p.Name).ToHashSet();
        foreach (Match m in Regex.Matches(html, "name=\"(\\w+)\""))
        {
            Assert.Contains(m.Groups[1].Value, names);
        }
    }

    [Fact]
    public void ConfigPage_LoadsAndSavesEveryNewSetting()
    {
        var html = ReadConfigPage();
        foreach (var key in new[] { "RowContinue", "RowLatest", "RowFeatured", "TmdbApiKey", "PosterWallLibraryIds" })
        {
            Assert.Contains("\"" + key + "\"", html, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void ConfigPage_HasAccessibleRowCheckboxesAndLabels()
    {
        var html = ReadConfigPage();
        Assert.DoesNotContain("<span></span>", html);
        var start = html.IndexOf("<ul id=\"RowOrder\"", StringComparison.Ordinal);
        var end = html.IndexOf("</ul>", start, StringComparison.Ordinal);
        Assert.True(start > 0 && end > start);
        var rows = html[start..end];
        foreach (var key in new[] { "RowContinue", "RowLatest", "RowFeatured", "ShowTop10", "RowSeasonal", "RowMyList", "RowBecauseYouWatched", "RowBecauseYouLiked", "RowNewEpisodes", "RowGenres" })
        {
            Assert.Contains("id=\"" + key + "\"", rows, StringComparison.Ordinal);
            Assert.Contains("for=\"" + key + "\"", rows, StringComparison.Ordinal);
        }

        // Checkbox labels must contain a real accessible name, not an empty span.
        var labels = Regex.Matches(rows, "<label class=\"emby-checkbox-label\">(.*?)</label>", RegexOptions.Singleline);
        Assert.Equal(10, labels.Count);
        foreach (Match label in labels)
        {
            var text = Regex.Replace(label.Groups[1].Value, "<[^>]+>", string.Empty).Trim();
            Assert.False(string.IsNullOrWhiteSpace(text));
        }
    }

    [Fact]
    public void ConfigPage_HasTmdbAttributionAndValidationFixes()
    {
        var html = ReadConfigPage();
        Assert.Contains("This product uses the TMDb API but is not endorsed or certified by TMDb.", html, StringComparison.Ordinal);
        Assert.Contains("aria-label=\"TMDb logo\"", html, StringComparison.Ordinal);
        Assert.Contains("https://www.themoviedb.org/settings/api", html, StringComparison.Ordinal);
        Assert.Contains("<form id=\"JellyflixConfigForm\" novalidate>", html, StringComparison.Ordinal);
        Assert.Contains("id=\"BrandLogoUrl\" name=\"BrandLogoUrl\" type=\"text\"", html, StringComparison.Ordinal);
        Assert.Contains("id=\"ForgotPasswordUrl\" name=\"ForgotPasswordUrl\" type=\"text\"", html, StringComparison.Ordinal);
        Assert.Contains("id=\"TmdbApiKey\" name=\"TmdbApiKey\" type=\"password\"", html, StringComparison.Ordinal);
        Assert.DoesNotContain("background: inherit", html, StringComparison.Ordinal);
        Assert.Contains("CSS.escape", html, StringComparison.Ordinal);
        Assert.Contains("hideLoadingMsg", html, StringComparison.Ordinal);
        // The TV documentation must mention Samsung Tizen, not claim LG needs the CSS-only workaround.
        Assert.Contains("Samsung Tizen", html, StringComparison.Ordinal);
        Assert.DoesNotContain("Samsung and LG TV apps", html, StringComparison.Ordinal);
    }

    [Fact]
    public void Config_SurvivesXmlRoundTrip()
    {
        var c = new PluginConfiguration
        {
            BrandName = "Home Cinema",
            BrandLogoUrl = "/logo.png",
            NewBadgeDays = 3,
            TmdbApiKey = "0123456789abcdef0123456789abcdef",
            PosterWallLibraryIds = "11111111-1111-1111-1111-111111111111"
        };
        var serializer = new System.Xml.Serialization.XmlSerializer(typeof(PluginConfiguration));
        using var ms = new MemoryStream();
        serializer.Serialize(ms, c);
        ms.Position = 0;
        var back = (PluginConfiguration)serializer.Deserialize(ms)!;
        Assert.Equal("Home Cinema", back.BrandName);
        Assert.Equal("/logo.png", back.BrandLogoUrl);
        Assert.Equal(3, back.NewBadgeDays);
        Assert.Equal(c.TmdbApiKey, back.TmdbApiKey);
        Assert.Equal(c.PosterWallLibraryIds, back.PosterWallLibraryIds);
    }

    [Fact]
    public void Normalize_ClampsNumbersAndEnumValues()
    {
        var c = new PluginConfiguration
        {
            BrandLogoSize = 1,
            HeroItemCount = 999,
            HeroIntervalSeconds = 1,
            PauseScreenDelay = 999,
            GenreRowCount = 0,
            NewBadgeDays = -5,
            AccentColor = "red",
            DefaultAudio = "DE",
            Top10Source = "nonsense",
            CardSize = "huge",
            LoginBackground = "void",
            HeroSource = (HeroSource)99
        };
        ConfigValidation.Normalize(c);
        Assert.Equal(20, c.BrandLogoSize);
        Assert.Equal(20, c.HeroItemCount);
        Assert.Equal(4, c.HeroIntervalSeconds);
        Assert.Equal(60, c.PauseScreenDelay);
        Assert.Equal(1, c.GenreRowCount);
        Assert.Equal(0, c.NewBadgeDays);
        Assert.Equal("#e50914", c.AccentColor);
        Assert.Equal(string.Empty, c.DefaultAudio);
        Assert.Equal("Trending", c.Top10Source);
        Assert.Equal("Medium", c.CardSize);
        Assert.Equal("Jellyfin", c.LoginBackground);
        Assert.Equal(HeroSource.Latest, c.HeroSource);
    }

    [Fact]
    public void Normalize_KeepsValidValues()
    {
        var c = new PluginConfiguration
        {
            BrandLogoSize = 100,
            HeroItemCount = 20,
            HeroIntervalSeconds = 60,
            PauseScreenDelay = 2,
            GenreRowCount = 8,
            NewBadgeDays = 90,
            AccentColor = "#A1B2C3",
            DefaultAudio = "vfq",
            Top10Source = "local",
            CardSize = "large",
            LoginBackground = "posterwall",
            HeroSource = HeroSource.Unwatched
        };
        ConfigValidation.Normalize(c);
        Assert.Equal(100, c.BrandLogoSize);
        Assert.Equal(20, c.HeroItemCount);
        Assert.Equal(60, c.HeroIntervalSeconds);
        Assert.Equal(2, c.PauseScreenDelay);
        Assert.Equal(8, c.GenreRowCount);
        Assert.Equal(90, c.NewBadgeDays);
        Assert.Equal("#A1B2C3", c.AccentColor);
        Assert.Equal("VFQ", c.DefaultAudio);
        Assert.Equal("Local", c.Top10Source);
        Assert.Equal("Large", c.CardSize);
        Assert.Equal("PosterWall", c.LoginBackground);
        Assert.Equal(HeroSource.Unwatched, c.HeroSource);
    }

    [Theory]
    [InlineData("")]
    [InlineData("/logo.png")]
    [InlineData("https://example.com/logo.png?token=abc")]
    [InlineData("http://example.com/logo.png")]
    public void Normalize_AcceptsSafeBrandLogoUrls(string url)
    {
        var c = new PluginConfiguration { BrandLogoUrl = url };
        ConfigValidation.Normalize(c);
        Assert.Equal(url, c.BrandLogoUrl);
    }

    [Theory]
    [InlineData("//evil.example/logo.png")]
    [InlineData("javascript:alert(1)")]
    [InlineData("data:image/svg+xml,abc")]
    [InlineData("https://example.com/a b.png")]
    [InlineData("/lo go.png")]
    [InlineData("/logo.png\u0000")]
    [InlineData("ftp://example.com/logo.png")]
    public void Normalize_RejectsUnsafeBrandLogoUrls(string url)
    {
        var c = new PluginConfiguration { BrandLogoUrl = url };
        ConfigValidation.Normalize(c);
        Assert.Equal(string.Empty, c.BrandLogoUrl);
    }

    [Fact]
    public void Normalize_RejectsTooLongAndUnsafeStrings()
    {
        var longName = new string('a', 100);
        var c = new PluginConfiguration
        {
            BrandName = "  " + longName + " ",
            FeaturedTag = longName,
            FeaturedTitle = longName,
            ForgotPasswordUrl = "javascript:alert(1)",
            TmdbApiKey = "not-a-key",
            BrandLogoUrl = "https://example.com/" + new string('x', 300)
        };
        ConfigValidation.Normalize(c);
        Assert.Equal(60, c.BrandName.Length);
        Assert.Equal(80, c.FeaturedTag.Length);
        Assert.Equal(80, c.FeaturedTitle.Length);
        Assert.Equal(string.Empty, c.ForgotPasswordUrl);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(string.Empty, c.BrandLogoUrl);
    }

    [Fact]
    public void Normalize_ValidatesUrlsKeysLibrariesAndRows()
    {
        var id1 = Guid.Parse("11111111-1111-1111-1111-111111111111");
        var id2 = Guid.Parse("22222222-2222-2222-2222-222222222222");
        var c = new PluginConfiguration
        {
            ForgotPasswordUrl = "https://ldap.example/reset",
            TmdbApiKey = "0123456789abcdef0123456789abcdef",
            PosterWallLibraryIds = "not-a-guid, " + id2.ToString("B") + "," + id1.ToString("N") + "," + id2.ToString("D"),
            RowOrder = "top10, continue,invalid,top10,mylist"
        };
        ConfigValidation.Normalize(c);
        Assert.Equal("https://ldap.example/reset", c.ForgotPasswordUrl);
        Assert.Equal("0123456789abcdef0123456789abcdef", c.TmdbApiKey);
        Assert.Equal(id2.ToString("D") + "," + id1.ToString("D"), c.PosterWallLibraryIds);
        Assert.Equal("top10,continue,mylist", c.RowOrder);

        c.TmdbApiKey = "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz";
        c.RowOrder = "bogus,also-bogus";
        c.PosterWallLibraryIds = "nope";
        ConfigValidation.Normalize(c);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(ConfigValidation.DefaultRowOrder, c.RowOrder);
        Assert.Equal(string.Empty, c.PosterWallLibraryIds);
    }

    [Fact]
    public void Normalize_NullStringsBecomeSafeDefaults()
    {
        var c = new PluginConfiguration
        {
            AccentColor = null!,
            BrandName = null!,
            BrandLogoUrl = null!,
            DefaultAudio = null!,
            Top10Source = null!,
            RowOrder = null!,
            FeaturedTag = null!,
            FeaturedTitle = null!,
            CardSize = null!,
            LoginBackground = null!,
            ForgotPasswordUrl = null!,
            TmdbApiKey = null!,
            PosterWallLibraryIds = null!
        };
        ConfigValidation.Normalize(c);
        Assert.Equal("#e50914", c.AccentColor);
        Assert.Equal(string.Empty, c.BrandName);
        Assert.Equal(string.Empty, c.BrandLogoUrl);
        Assert.Equal(string.Empty, c.DefaultAudio);
        Assert.Equal("Trending", c.Top10Source);
        Assert.Equal(ConfigValidation.DefaultRowOrder, c.RowOrder);
        Assert.Equal(string.Empty, c.FeaturedTag);
        Assert.Equal(string.Empty, c.FeaturedTitle);
        Assert.Equal("Medium", c.CardSize);
        Assert.Equal("Jellyfin", c.LoginBackground);
        Assert.Equal(string.Empty, c.ForgotPasswordUrl);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(string.Empty, c.PosterWallLibraryIds);
    }

    private static string ReadConfigPage()
    {
        var asm = typeof(PluginConfiguration).Assembly;
        var name = asm.GetManifestResourceNames().Single(n => n.EndsWith("configPage.html", StringComparison.Ordinal));
        using var s = asm.GetManifestResourceStream(name)!;
        using var r = new StreamReader(s);
        return r.ReadToEnd();
    }
}
