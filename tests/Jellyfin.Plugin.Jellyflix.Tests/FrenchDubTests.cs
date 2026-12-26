using System.Linq;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class FrenchDubTests
{
    private static MediaSourceInfo File(string path, params MediaStream[] streams)
        => new() { Path = path, MediaStreams = streams.ToList() };

    private static MediaStream Audio(int index, string language, string? title, bool isDefault = false)
        => new() { Type = MediaStreamType.Audio, Index = index, Language = language, Title = title, IsDefault = isDefault, Channels = 6 };

    private static MediaStream Sub(int index, string? title, bool forced)
        => new() { Type = MediaStreamType.Subtitle, Index = index, Language = "fre", Title = title, IsForced = forced };

    [Theory]
    [InlineData("VFQ AC3 2.0", "VFQ")]
    [InlineData("VQ AAC 2.0", "VFQ")]
    [InlineData("CA AC3 5.1", "VFQ")]
    [InlineData("French (Canadien)", "VFQ")]
    [InlineData("Français Québecois", "VFQ")]
    [InlineData("AC3-5.1-VFF", "VFF")]
    [InlineData("French (France)", "VFF")]
    [InlineData("FR VFi : AC3 5.1", "VFI")]
    [InlineData("French", "")]
    [InlineData("VF", "")]
    [InlineData(null, "")]
    public void Of_ReadsTheTitle(string? title, string expected)
    {
        var s = Audio(1, "fre", title);
        Assert.Equal(expected, FrenchDub.Of(s, File("/x/Film - Multi.mkv", s, Audio(2, "fre", "other"))));
    }

    [Theory]
    [InlineData("/x/Show - S01E01 - WEBDL-1080p - VFQ - Pack.mkv", "VFQ")]
    [InlineData("/x/Film.VFF.VFQ.mkv", "")]
    [InlineData("/VFQ/Film.mkv", "")]
    public void Of_ReadsTheFileNameOfASingleTrack(string path, string expected)
    {
        var s = Audio(1, "fre", null);
        Assert.Equal(expected, FrenchDub.Of(s, File(path, s)));
    }

    [Fact]
    public void Pick_FollowsThePreference()
    {
        var f = File("/x/a.mkv", Audio(1, "fre", "VFF", true), Audio(2, "fre", "VFQ AD"), Audio(3, "fre", "VFQ"), Audio(4, "eng", null));
        Assert.Equal(3, FrenchDub.Pick(f, "VFQ", _ => false)!.Index);
        Assert.Equal(1, FrenchDub.Pick(f, "VFF", _ => false)!.Index);
        Assert.Equal(4, FrenchDub.Pick(f, "VO", l => l == "eng")!.Index);
    }

    [Fact]
    public void Pick_FallsBackToAnotherFrenchTrack()
    {
        var f = File("/x/a.mkv", Audio(1, "eng", null, true), Audio(2, "fre", "VFF"));
        Assert.Equal(2, FrenchDub.Pick(f, "VFQ", _ => false)!.Index);
    }

    [Fact]
    public void Pick_LeavesTheRestAlone()
    {
        Assert.Null(FrenchDub.Pick(File("/x/a.mkv", Audio(1, "eng", null), Audio(2, "jpn", null)), "VFQ", _ => false));
        Assert.Null(FrenchDub.Pick(File("/x/a.mkv", Audio(1, "eng", null), Audio(2, "fre", "VFQ")), "VO", _ => false));
        Assert.Null(FrenchDub.Pick(File("/x/a.mkv", Audio(1, "fre", "VFF"), Audio(2, "fre", "VFQ")), string.Empty, _ => false));
    }

    [Fact]
    public void Pick_OriginalWithoutMetadata()
    {
        var one = File("/x/a.mkv", Audio(1, "fre", "VFF", true), Audio(2, "eng", null));
        Assert.Equal(2, FrenchDub.Pick(one, "VO", null)!.Index);
        Assert.Null(FrenchDub.Pick(File("/x/a.mkv", Audio(1, "fre", "VFF"), Audio(2, "eng", null), Audio(3, "jpn", null)), "VO", null));
        Assert.Equal(1, FrenchDub.Pick(one, "VO", l => l == "fre")!.Index);
    }

    [Fact]
    public void Pick_OriginalUnknownLanguage_ComparesLanguageCodesCaseInsensitively()
    {
        var higher = Audio(3, "eng", null);
        higher.Channels = 8;
        var f = File(
            "/x/a.mkv",
            Audio(1, "fre", "VFF", true),
            Audio(2, "ENg", null),
            higher);

        Assert.Equal(3, FrenchDub.Pick(f, "VO", null)!.Index);
    }

    [Fact]
    public void NullMediaStreams_DoesNotThrow()
    {
        var source = new MediaSourceInfo { Path = "/x/a.mkv", MediaStreams = null! };
        var audio = Audio(1, "fre", null);
        var sub = Sub(2, "VFQ", false);

        Assert.Equal(string.Empty, FrenchDub.Of(audio, source));
        Assert.Equal("VFQ", FrenchDub.Of(sub, source));
        Assert.Null(FrenchDub.Pick(source, "VFQ", null));
        Assert.Null(FrenchDub.MatchSubtitle(source, "VFQ"));
    }

    [Fact]
    public void MatchSubtitle_KeepsTheRole()
    {
        var f = File("/x/a.mkv", Sub(1, "VFF Forced", true), Sub(2, "VFQ", false), Sub(3, "VFQ Forced", true));
        f.DefaultSubtitleStreamIndex = 1;
        Assert.Equal(3, FrenchDub.MatchSubtitle(f, "VFQ")!.Index);
    }

    [Theory]
    [InlineData(null, "VFQ", "VFQ")]
    [InlineData("", "VFQ", "")]
    [InlineData("VFF", "VFQ", "VFF")]
    [InlineData(null, "", "")]
    [InlineData(null, "nonsense", "")]
    [InlineData(null, null, "")]
    public void Store_UserChoiceWinsOverTheServerDefault(string? chosen, string? fallback, string expected)
        => Assert.Equal(expected, UserPreferenceStore.Resolve(chosen, fallback));

    [Theory]
    [InlineData("VFQ", true)]
    [InlineData("", true)]
    [InlineData("vfq", false)]
    [InlineData("../x", false)]
    [InlineData(null, false)]
    public void Store_OnlyAcceptsKnownValues(string? value, bool ok) => Assert.Equal(ok, UserPreferenceStore.IsValid(value));
}
