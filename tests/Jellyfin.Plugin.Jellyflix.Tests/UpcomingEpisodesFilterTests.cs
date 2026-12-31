using System;
using System.Collections.Generic;
using System.Linq;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class UpcomingEpisodesFilterTests
{
    private static readonly DateTime Today = new(2026, 12, 31);

    private static BaseItemDto Episode(int? number, LocationType location = LocationType.FileSystem, int season = 1, int? end = null)
        => new() { IndexNumber = number, IndexNumberEnd = end, ParentIndexNumber = season, LocationType = location };

    private static BaseItemDto Row(int number) => Episode(number, LocationType.Remote);

    [Theory]
    [InlineData("fr", 3, "3 janv. 2027", "Diffusion le 3 janv. 2027", "À VENIR", "dans 3 jours")]
    [InlineData("fr-CA", 1, "1 janv. 2027", "Diffusion le 1 janv. 2027", "À VENIR", "dans 1 jour")]
    [InlineData("en-US", 0, "Dec 31, 2026", "Airs Dec 31, 2026", "UPCOMING", "airs today")]
    [InlineData(null, 3, "Jan 3, 2027", "Airs Jan 3, 2027", "UPCOMING", "in 3 days")]
    public void Describe_WritesTheDate(string? language, int days, string date, string airs, string badge, string left)
        => Assert.Equal((date, airs, badge, left), UpcomingEpisodesFilter.Describe(Today.AddDays(days), Today, language));

    [Fact]
    public void Merge_KeepsTheOrder()
    {
        var merged = UpcomingEpisodesFilter.Merge([Episode(1), Episode(2), Episode(5)], [Row(3), Row(6)]);

        Assert.Equal([1, 2, 3, 5, 6], merged.Select(i => i.IndexNumber!.Value));
    }

    [Fact]
    public void Merge_ReplacesMissingEpisodesOfJellyfin()
    {
        var row = Row(2);
        var merged = UpcomingEpisodesFilter.Merge([Episode(1), Episode(2, LocationType.Virtual)], [row]);

        Assert.Equal(2, merged.Count);
        Assert.Same(row, merged[1]);
    }

    [Fact]
    public void Merge_LeavesOutWhatIsInTheLibrary()
        => Assert.Equal(2, UpcomingEpisodesFilter.Merge([Episode(1), Episode(2, end: 3)], [Row(1), Row(3)]).Count);

    [Fact]
    public void IsSeasonPage_LeavesThePlayerAlone()
    {
        Dictionary<string, object?> Arguments(params (string Name, object? Value)[] more)
        {
            var all = new Dictionary<string, object?> { ["seasonId"] = Guid.NewGuid(), ["fields"] = new[] { ItemFields.Overview } };
            foreach (var (name, value) in more)
            {
                all[name] = value;
            }

            return all;
        }

        Assert.True(UpcomingEpisodesFilter.IsSeasonPage(Arguments()));
        Assert.False(UpcomingEpisodesFilter.IsSeasonPage(Arguments(("isMissing", false))));
        Assert.False(UpcomingEpisodesFilter.IsSeasonPage(Arguments(("startItemId", Guid.NewGuid()))));
        Assert.False(UpcomingEpisodesFilter.IsSeasonPage(Arguments(("limit", 100))));
        Assert.False(UpcomingEpisodesFilter.IsSeasonPage(Arguments(("fields", new[] { ItemFields.Chapters }))));
        Assert.False(UpcomingEpisodesFilter.IsSeasonPage(Arguments(("seasonId", null))));
    }
}
