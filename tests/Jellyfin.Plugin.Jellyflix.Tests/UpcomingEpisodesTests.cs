using System;
using System.Linq;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class UpcomingEpisodesTests
{
    private sealed class TestEpisode : Episode
    {
        public override SourceType SourceType => SourceType.Library;
    }

    private static Episode MakeEpisode(int season, int number, DateTime? premiere, bool missing, string? name = null)
    {
        var seasonId = Guid.NewGuid();
        return new TestEpisode
        {
            Id = Guid.NewGuid(),
            Name = name ?? string.Empty,
            IndexNumber = number,
            ParentIndexNumber = season,
            PremiereDate = premiere,
            Path = missing ? null : "/media/episode.mkv",
            SeasonId = seasonId,
            SeasonName = "Season " + season,
            Overview = "Overview " + season + "x" + number
        };
    }

    [Fact]
    public void SelectUpcoming_KeepsOnlyVirtualUnairedEpisodesSorted()
    {
        var now = DateTime.Now;
        var s3 = MakeEpisode(1, 3, now.AddDays(8), true, "Episode Three");
        var s2 = MakeEpisode(1, 2, now.AddDays(1), true);
        var s4 = MakeEpisode(2, 1, now.AddDays(30), true, "Next Season");
        var aired = MakeEpisode(1, 1, now.AddDays(-3), true);
        var physical = MakeEpisode(1, 4, now.AddDays(10), false, "File already there");
        var undated = MakeEpisode(1, 5, null, true);

        var result = JellyflixUpcomingController.SelectUpcoming([s4, aired, s3, physical, s2, undated]);

        Assert.Equal(3, result.Count);
        Assert.Equal(new[] { s2.Id.ToString("N"), s3.Id.ToString("N"), s4.Id.ToString("N") }, result.Select(e => e.Id).ToArray());
        Assert.Equal(new[] { 2, 3, 1 }, result.Select(e => e.IndexNumber!.Value).ToArray());
        Assert.Equal(new[] { 1, 1, 2 }, result.Select(e => e.ParentIndexNumber!.Value).ToArray());

        Assert.True(result[0].IsUpcoming);
        Assert.Equal(string.Empty, result[0].Name);
        Assert.Equal("Episode Three", result[1].Name);
        Assert.Equal("Season 1", result[1].SeasonName);
        Assert.Equal(s3.SeasonId.ToString("N"), result[1].SeasonId);
        Assert.Equal(s3.PremiereDate, result[1].PremiereDate);
        Assert.Equal("Overview 1x3", result[1].Overview);
    }

    [Fact]
    public void SelectUpcoming_EmptyWhenNone()
    {
        var now = DateTime.Now;
        var physical = MakeEpisode(1, 1, now.AddDays(5), false, "Physical");
        Assert.Empty(JellyflixUpcomingController.SelectUpcoming([physical]));
        Assert.Empty(JellyflixUpcomingController.SelectUpcoming([]));
    }
}
