using System;
using System.Globalization;
using System.Linq;
using Jellyfin.Plugin.Jellyflix.TvHome;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class TvHomeTests
{
    [Theory]
    [InlineData("2026-12-01", "christmas")]
    [InlineData("2026-12-31", "christmas")]
    [InlineData("2027-01-01", null)]
    [InlineData("2027-02-14", "valentine")]
    [InlineData("2027-02-15", null)]
    [InlineData("2027-03-17", null)]
    [InlineData("2027-03-18", "easter")]
    [InlineData("2027-03-29", "easter")]
    [InlineData("2027-03-30", null)]
    [InlineData("2027-08-31", "summer")]
    [InlineData("2027-10-31", "halloween")]
    [InlineData("2027-11-01", null)]
    public void Season_FollowsTheDate(string day, string? key)
        => Assert.Equal(key, TvSeason.Get(DateTime.Parse(day, CultureInfo.InvariantCulture))?.Key);

    [Fact]
    public void Season_NeedsItsNameOrTwoTags()
    {
        var christmas = TvSeason.Get(new DateTime(2026, 12, 24))!;
        Assert.True(christmas.Fits("Le Père Noël est une ordure", null));
        Assert.True(christmas.Fits("Home Alone", ["Christmas", "holiday"]));
        Assert.False(christmas.Fits("Die Hard", ["christmas", "police"]));
        Assert.False(christmas.Fits(null, null));
    }

    [Theory]
    [InlineData(null, "continue,requests,latest,top10,seasonal,mylist,because,liked,neweps,featured,coming,genres")]
    [InlineData("genres,top10,nope,top10,latest", "continue,requests,genres,top10,seasonal,mylist,because,liked,neweps,featured,coming,latest")]
    public void Order_KeepsTheSettingAndAddsTheRest(string? saved, string expected)
        => Assert.Equal(expected, string.Join(',', TvHomeRows.GetOrder(saved)));

    [Fact]
    public void Title_IsTheMiddleLineOfThree()
    {
        var lines = ("Recently Added in " + TvHomeRows.ToName("Because You Watched\nDune")).Split('\n');
        Assert.Equal(3, lines.Length);
        Assert.Equal("Because You Watched Dune", lines[1]);
    }

    [Theory]
    [InlineData("fr", "Top 10 sur Maison")]
    [InlineData("fr-CA", "Top 10 sur Maison")]
    [InlineData("en-US", "Top 10 on Maison")]
    [InlineData("it", "Top 10 on Maison")]
    [InlineData(null, "Top 10 on Maison")]
    public void Text_FollowsTheServerLanguage(string? language, string expected)
        => Assert.Equal(expected, TvHomeText.Get("top10", language, "Maison"));

    [Fact]
    public void OnlyRowIdsAreRows()
    {
        Assert.True(TvHomeRows.IsRow(Guid.ParseExact(TvHomeRows.RowPrefix + new string('1', 22), "N")));
        Assert.False(TvHomeRows.IsRow(Guid.Empty));
        Assert.All(Enumerable.Range(0, 20), _ => Assert.False(TvHomeRows.IsRow(Guid.NewGuid())));
    }
}
