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
    }

    [Fact]
    public void Defaults_KeepPrivacy()
    {
        var c = new PluginConfiguration();
        // No account tiles and no poster wall for visitors who are not signed in.
        Assert.False(c.ShowProfilePicker);
        Assert.Equal("Jellyfin", c.LoginBackground);
        Assert.Equal(string.Empty, c.ForgotPasswordUrl);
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
    public void Config_SurvivesXmlRoundTrip()
    {
        var c = new PluginConfiguration { BrandName = "Home Cinema", BrandLogoUrl = "/logo.png", NewBadgeDays = 3 };
        var serializer = new System.Xml.Serialization.XmlSerializer(typeof(PluginConfiguration));
        using var ms = new MemoryStream();
        serializer.Serialize(ms, c);
        ms.Position = 0;
        var back = (PluginConfiguration)serializer.Deserialize(ms)!;
        Assert.Equal("Home Cinema", back.BrandName);
        Assert.Equal("/logo.png", back.BrandLogoUrl);
        Assert.Equal(3, back.NewBadgeDays);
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
