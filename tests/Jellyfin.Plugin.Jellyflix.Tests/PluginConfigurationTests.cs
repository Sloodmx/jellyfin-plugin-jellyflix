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
        Assert.Equal("continue,requests,latest,top10,seasonal,mylist,because,liked,neweps,featured,coming,genres", c.RowOrder);
        Assert.Equal(string.Empty, c.RowRecipes);
        Assert.True(c.RowSeasonal);
        Assert.True(c.RowComing);
        Assert.False(c.HeroOnPhone);
        Assert.True(c.StreamingHome);
        Assert.False(c.HeroTrailers);
        Assert.True(c.RowContinue);
        Assert.True(c.RowRequests);
        Assert.True(c.RowLatest);
        Assert.True(c.RowFeatured);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(string.Empty, c.PosterWallLibraryIds);
        Assert.Equal("latest", c.UpdateChannel);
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
        foreach (var key in new[] { "RowContinue", "RowRequests", "RowLatest", "RowFeatured", "RowComing", "RowRecipes", "TmdbApiKey", "PosterWallLibraryIds" })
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
        foreach (var key in new[] { "RowContinue", "RowRequests", "RowLatest", "RowFeatured", "ShowTop10", "RowSeasonal", "RowMyList", "RowBecauseYouWatched", "RowBecauseYouLiked", "RowNewEpisodes", "RowComing", "RowGenres" })
        {
            Assert.Contains("id=\"" + key + "\"", rows, StringComparison.Ordinal);
            Assert.Contains("for=\"" + key + "\"", rows, StringComparison.Ordinal);
        }

        // Checkbox labels must contain a real accessible name, not an empty span.
        var labels = Regex.Matches(rows, "<label class=\"emby-checkbox-label\">(.*?)</label>", RegexOptions.Singleline);
        Assert.Equal(12, labels.Count);
        foreach (Match label in labels)
        {
            var text = Regex.Replace(label.Groups[1].Value, "<[^>]+>", string.Empty).Trim();
            Assert.False(string.IsNullOrWhiteSpace(text));
        }
    }

    [Fact]
    public void ConfigPage_HasAccessibleRecipeCheckboxesAndLabels()
    {
        var html = ReadConfigPage();
        Assert.Contains("Extra home rows (recipes)", html, StringComparison.Ordinal);
        Assert.Contains("id=\"RowRecipes\" name=\"RowRecipes\" type=\"hidden\"", html, StringComparison.Ordinal);
        var start = html.IndexOf("<fieldset class=\"amb-cfg-recipes\"", StringComparison.Ordinal);
        var end = html.IndexOf("</fieldset>", start, StringComparison.Ordinal);
        Assert.True(start > 0 && end > start);
        var recipes = html[start..end];

        var expected = new[]
        {
            ("Recipe4k", "4K &amp; HDR"),
            ("RecipeDv", "Dolby Vision"),
            ("RecipeHidden", "Hidden Gems"),
            ("RecipeShort", "Short &amp; Sweet (&lt;100 min)"),
            ("RecipeReturning", "Returning Shows"),
            ("RecipeNewMonth", "New This Month"),
            ("RecipeAcclaimed", "Critically Acclaimed"),
            ("RecipeTrending", "Trending This Week")
        };
        Assert.Equal(expected.Length, Regex.Matches(recipes, "type=\"checkbox\"").Count);
        foreach (var (id, label) in expected)
        {
            Assert.Contains("id=\"" + id + "\"", recipes, StringComparison.Ordinal);
            Assert.Contains("<span>" + label + "</span>", recipes, StringComparison.Ordinal);
            Assert.Contains("aria-describedby=\"" + id + "Desc\"", recipes, StringComparison.Ordinal);
            Assert.Contains("id=\"" + id + "Desc\"", recipes, StringComparison.Ordinal);
        }

        var labels = Regex.Matches(recipes, "<label class=\"emby-checkbox-label\">(.*?)</label>", RegexOptions.Singleline);
        Assert.Equal(expected.Length, labels.Count);
        foreach (Match label in labels)
        {
            var text = Regex.Replace(label.Groups[1].Value, "<[^>]+>", string.Empty).Trim();
            Assert.False(string.IsNullOrWhiteSpace(text));
        }

        Assert.Contains("setRecipeChecks(config.RowRecipes)", html, StringComparison.Ordinal);
        Assert.Contains("values.RowRecipes = collectRowRecipes()", html, StringComparison.Ordinal);
    }

    [Fact]
    public void ConfigPage_BlocksSavingUntilTheSettingsAreLoaded()
    {
        var html = ReadConfigPage();
        Assert.Matches("<button[^>]*type=\"submit\"[^>]* disabled>", html);
        Assert.Contains("id=\"JellyflixRetryBtn\"", html, StringComparison.Ordinal);

        var submit = html.IndexOf("form.addEventListener('submit'", StringComparison.Ordinal);
        var guard = html.IndexOf("if (!loaded || saving)", submit, StringComparison.Ordinal);
        var write = html.IndexOf("ApiClient.updatePluginConfiguration(", StringComparison.Ordinal);
        Assert.True(submit > 0 && guard > submit && write > guard);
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
    public void ConfigPage_KeepsTheTvSettingsInTheTvTab()
    {
        var html = ReadConfigPage();
        var start = html.IndexOf("id=\"amb-cfg-panel-tv\"", StringComparison.Ordinal);
        var end = html.IndexOf("id=\"amb-cfg-panel-advanced\"", StringComparison.Ordinal);
        Assert.True(start > 0 && end > start);
        foreach (var id in new[] { "TvLogoUrl", "TvLogoUrlError", "TvArt", "TvSeriesPosters", "TvUpcoming", "TvRows", "TvRequests", "TvImportLine", "TvImportCopy" })
        {
            Assert.InRange(html.IndexOf($" id=\"{id}\"", StringComparison.Ordinal), start, end);
        }

        Assert.Contains("aria-controls=\"amb-cfg-panel-tv\"", html, StringComparison.Ordinal);
    }

    [Fact]
    public void ConfigPage_OffersTheLanguagesTheServerKeeps()
    {
        var offered = System.Text.RegularExpressions.Regex.Matches(ReadConfigPage(), "data-trend-lang=\"([a-z]+)\"").Select(m => m.Groups[1].Value).ToList();
        Assert.Contains("fr", offered);
        var c = new PluginConfiguration { TvTrendingLanguages = " FR,xx,fr," + string.Join(',', offered) };
        ConfigValidation.Normalize(c);
        Assert.Equal(offered.Order(), c.TvTrendingLanguages.Split(',').Order());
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
        var c = new PluginConfiguration { BrandLogoUrl = url, TvLogoUrl = url };
        ConfigValidation.Normalize(c);
        Assert.Equal(url, c.BrandLogoUrl);
        Assert.Equal(url, c.TvLogoUrl);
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
        var c = new PluginConfiguration { BrandLogoUrl = url, TvLogoUrl = url };
        ConfigValidation.Normalize(c);
        Assert.Equal(string.Empty, c.BrandLogoUrl);
        Assert.Equal(string.Empty, c.TvLogoUrl);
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

    [Theory]
    [InlineData("", "")]
    [InlineData("   ", "")]
    [InlineData("4k, hidden, short, returning, newmonth, acclaimed", "4k,hidden,short,returning,newmonth,acclaimed")]
    [InlineData("ACCLAIMED, bogus, 4K, DV, trending, hidden, 4k, Short, newmonth, returning", "acclaimed,4k,dv,trending,hidden,short,newmonth,returning")]
    [InlineData("returning,returning,,newmonth,", "returning,newmonth")]
    [InlineData("not-a-recipe, also-bad", "")]
    public void Normalize_RowRecipes_KeepsValidDistinctKeysInOrder(string input, string expected)
    {
        var c = new PluginConfiguration { RowRecipes = input };
        ConfigValidation.Normalize(c);
        Assert.Equal(expected, c.RowRecipes);
    }

    [Fact]
    public void Normalize_NullRowRecipesBecomesEmpty()
    {
        var c = new PluginConfiguration { RowRecipes = null! };
        ConfigValidation.Normalize(c);
        Assert.Equal(string.Empty, c.RowRecipes);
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
            TvLogoUrl = null!,
            DefaultAudio = null!,
            Top10Source = null!,
            RowOrder = null!,
            RowRecipes = null!,
            FeaturedTag = null!,
            FeaturedTitle = null!,
            CardSize = null!,
            LoginBackground = null!,
            ForgotPasswordUrl = null!,
            TmdbApiKey = null!,
            PosterWallLibraryIds = null!,
            UpdateChannel = null!
        };
        ConfigValidation.Normalize(c);
        Assert.Equal("#e50914", c.AccentColor);
        Assert.Equal(string.Empty, c.BrandName);
        Assert.Equal(string.Empty, c.BrandLogoUrl);
        Assert.Equal(string.Empty, c.DefaultAudio);
        Assert.Equal("Trending", c.Top10Source);
        Assert.Equal(ConfigValidation.DefaultRowOrder, c.RowOrder);
        Assert.Equal(string.Empty, c.RowRecipes);
        Assert.Equal(string.Empty, c.FeaturedTag);
        Assert.Equal(string.Empty, c.FeaturedTitle);
        Assert.Equal("Medium", c.CardSize);
        Assert.Equal("Jellyfin", c.LoginBackground);
        Assert.Equal(string.Empty, c.ForgotPasswordUrl);
        Assert.Equal(string.Empty, c.TmdbApiKey);
        Assert.Equal(string.Empty, c.PosterWallLibraryIds);
        Assert.Equal("latest", c.UpdateChannel);
    }

    [Theory]
    [InlineData(null, "latest")]
    [InlineData("", "latest")]
    [InlineData("   ", "latest")]
    [InlineData("latest", "latest")]
    [InlineData("dev", "dev")]
    [InlineData(" DEV ", "dev")]
    [InlineData("Dev", "dev")]
    [InlineData("junk", "latest")]
    public void Normalize_UpdateChannel_NormalizesAndFallsBackToLatest(string? input, string expected)
    {
        var c = new PluginConfiguration { UpdateChannel = input! };
        ConfigValidation.Normalize(c);
        Assert.Equal(expected, c.UpdateChannel);
        Assert.Equal(expected, ConfigValidation.NormalizeUpdateChannel(input));
    }

    [Fact]
    public void ConfigPage_HasUpdateChannelSelectorAndUpdaterControls()
    {
        var html = ReadConfigPage();

        Assert.Contains("\"UpdateChannel\"", html, StringComparison.Ordinal);
        Assert.Contains("selects: [\"CardSize\", \"HeroSource\", \"LoginBackground\", \"Top10Source\", \"DefaultAudio\", \"UpdateChannel\"]", html, StringComparison.Ordinal);

        var advancedMatch = System.Text.RegularExpressions.Regex.Match(
            html,
            "<div\\b[^>]*class=\"verticalSection amb-cfg-section\"[^>]*data-tab=\"advanced\"[^>]*>",
            System.Text.RegularExpressions.RegexOptions.CultureInvariant);
        var advancedStart = advancedMatch.Success ? advancedMatch.Index : -1;
        var advancedEnd = html.IndexOf("<div class=\"amb-cfg-save\">", Math.Max(0, advancedStart), StringComparison.Ordinal);
        Assert.True(advancedStart > 0 && advancedEnd > advancedStart);
        var advanced = html[advancedStart..advancedEnd];

        Assert.Contains("<select is=\"emby-select\" id=\"UpdateChannel\" name=\"UpdateChannel\" label=\"Update channel\">", advanced, StringComparison.Ordinal);
        Assert.Contains("<option value=\"latest\">Latest stable release</option>", advanced, StringComparison.Ordinal);
        Assert.Contains("<option value=\"dev\">Dev build (GitHub dev-latest)</option>", advanced, StringComparison.Ordinal);
        Assert.Contains("id=\"CheckUpdateBtn\"", advanced, StringComparison.Ordinal);
        Assert.Contains("id=\"InstallUpdateBtn\"", advanced, StringComparison.Ordinal);
        Assert.Contains("id=\"UpdateStatus\"", advanced, StringComparison.Ordinal);
        Assert.Contains("role=\"status\"", advanced, StringComparison.Ordinal);
        Assert.Contains("id=\"UpdateError\"", advanced, StringComparison.Ordinal);
        Assert.Contains("role=\"alert\"", advanced, StringComparison.Ordinal);
        Assert.Contains("id=\"UpdateRestart\"", advanced, StringComparison.Ordinal);
        Assert.Matches("<button[^>]*type=\"button\"[^>]*id=\"CheckUpdateBtn\"", advanced);
        Assert.Matches("<button[^>]*type=\"button\"[^>]*id=\"InstallUpdateBtn\"[^>]*\\bhidden\\b", advanced);
        Assert.Contains("Nothing is downloaded or installed automatically", advanced, StringComparison.Ordinal);

        // No automatic update call on load: check/install are only invoked from the click handlers.
        Assert.Contains("ApiClient.getUrl('Jellyflix/Update/Check', { channel: channel })", html, StringComparison.Ordinal);
        Assert.Contains("ApiClient.getUrl('Jellyflix/Update/Install', { channel: channel })", html, StringComparison.Ordinal);
        Assert.Contains("type: 'GET'", html, StringComparison.Ordinal);
        Assert.Contains("type: 'POST'", html, StringComparison.Ordinal);
        Assert.Contains("checkUpdateBtn.addEventListener('click'", html, StringComparison.Ordinal);
        Assert.Contains("installUpdateBtn.addEventListener('click'", html, StringComparison.Ordinal);
        Assert.Equal(2, Regex.Matches(html, @"\bcheckUpdate\(\)").Count);
        Assert.Equal(2, Regex.Matches(html, @"\binstallUpdate\(\)").Count);
        Assert.DoesNotContain("setInterval", html, StringComparison.Ordinal);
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
