using System;
using System.Collections.Generic;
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

    private static Episode MakeEpisode(
        int season,
        int number,
        DateTime? premiere,
        bool isVirtual,
        string? name = null,
        int? indexNumberEnd = null)
    {
        var seasonId = Guid.NewGuid();
        return new TestEpisode
        {
            Id = Guid.NewGuid(),
            Name = name ?? string.Empty,
            IndexNumber = number,
            IndexNumberEnd = indexNumberEnd,
            ParentIndexNumber = season,
            PremiereDate = premiere,
            Path = isVirtual ? null : "/media/episode.mkv",
            SeasonId = seasonId,
            SeasonName = "Season " + season,
            Overview = "Overview " + season + "x" + number
        };
    }

    [Fact]
    public void SelectUpcoming_IncludesUpcomingAndAiredVirtualEpisodesSorted()
    {
        var today = DateTime.Today;
        var s3 = MakeEpisode(1, 3, today.AddDays(8), true, "Episode Three", 4);
        var s2 = MakeEpisode(1, 2, today.AddDays(1), true);
        var s4 = MakeEpisode(2, 1, today.AddDays(30), true, "Next Season");
        var aired = MakeEpisode(1, 1, today.AddDays(-3), true, "Missed");
        var physical = MakeEpisode(1, 4, today.AddDays(10), false, "File already there");
        var undated = MakeEpisode(1, 5, null, true);

        var result = JellyflixUpcomingController.SelectUpcoming(
            [s4, aired, s3, physical, s2, undated],
            "12345",
            today);

        Assert.Equal(4, result.Count);
        Assert.Equal(
            new[] { aired.Id.ToString("N"), s2.Id.ToString("N"), s3.Id.ToString("N"), s4.Id.ToString("N") },
            result.Select(e => e.Id).ToArray());
        Assert.Equal(new[] { 1, 2, 3, 1 }, result.Select(e => e.IndexNumber!.Value).ToArray());
        Assert.Equal(new[] { 1, 1, 1, 2 }, result.Select(e => e.ParentIndexNumber!.Value).ToArray());

        Assert.False(result[0].IsUpcoming);
        Assert.True(result[1].IsUpcoming);
        Assert.True(result[2].IsUpcoming);
        Assert.True(result[3].IsUpcoming);
        Assert.All(result, e => Assert.Equal("12345", e.SeriesTmdbId));

        Assert.Equal(today.AddDays(-3).ToString("yyyy-MM-dd"), result[0].AirDate);
        Assert.Equal(today.AddDays(8).ToString("yyyy-MM-dd"), result[2].AirDate);
        Assert.Equal(4, result[2].IndexNumberEnd);
        Assert.Null(result[1].IndexNumberEnd);

        Assert.Equal(string.Empty, result[1].Name);
        Assert.Equal("Episode Three", result[2].Name);
        Assert.Equal("Season 1", result[2].SeasonName);
        Assert.Equal(s3.SeasonId.ToString("N"), result[2].SeasonId);
        Assert.Equal(s3.PremiereDate, result[2].PremiereDate);
        Assert.Equal("Overview 1x3", result[2].Overview);
    }

    [Fact]
    public void SelectUpcoming_EmptyWhenNone()
    {
        var now = DateTime.Now;
        var physical = MakeEpisode(1, 1, now.AddDays(5), false, "Physical");
        var undated = MakeEpisode(1, 2, null, true, "Undated");
        Assert.Empty(JellyflixUpcomingController.SelectUpcoming([physical, undated]));
        Assert.Empty(JellyflixUpcomingController.SelectUpcoming([]));
    }

    [Theory]
    [InlineData(2025, 51, 2026)]
    [InlineData(50, 2026, 51)]
    public void KeepSameNumbering_DropsPlaceholdersNumberedAnotherWay(int owned, int other, int next)
    {
        var day = DateTime.Today.AddDays(5);
        Episode[] episodes =
        [
            MakeEpisode(owned, 1, null, false),
            MakeEpisode(0, 1, day, true),
            MakeEpisode(other, 1, day, true),
            MakeEpisode(next, 1, day, true)
        ];

        var kept = JellyflixUpcomingController.KeepSameNumbering(
            JellyflixUpcomingController.SelectUpcoming(episodes),
            JellyflixUpcomingController.CollectPresentEpisodes(episodes));

        Assert.Equal([0, next], kept.Select(e => e.ParentIndexNumber!.Value));
    }

    [Fact]
    public void CollectPresentEpisodes_UsesPhysicalEpisodesAndExpandsRanges()
    {
        var episodes = new[]
        {
            MakeEpisode(1, 1, null, false, indexNumberEnd: 2),
            MakeEpisode(1, 3, null, false),
            MakeEpisode(1, 4, null, true),
            MakeEpisode(2, 5, null, false),
            MakeEpisode(2, 6, null, false, indexNumberEnd: 6)
        };

        var result = JellyflixUpcomingController.CollectPresentEpisodes(episodes);

        Assert.Equal(2, result.Count);
        Assert.Equal(new HashSet<int> { 1, 2, 3 }, result[1]);
        Assert.Equal(new HashSet<int> { 5, 6 }, result[2]);
    }

    [Fact]
    public void CollectPresentEpisodes_BoundsHugeRangesAndIgnoresNegatives()
    {
        var episodes = new[]
        {
            MakeEpisode(1, 1, null, false, indexNumberEnd: int.MaxValue),
            MakeEpisode(1, 5, null, false, indexNumberEnd: -5),
            MakeEpisode(1, -2, null, false),
            MakeEpisode(2, 3, null, false, indexNumberEnd: 2000),
            MakeEpisode(3, int.MaxValue - 2, null, false, indexNumberEnd: int.MaxValue)
        };

        var result = JellyflixUpcomingController.CollectPresentEpisodes(episodes);

        Assert.Equal(1000, result[1].Count);
        Assert.Contains(1, result[1]);
        Assert.Contains(1000, result[1]);
        Assert.DoesNotContain(1001, result[1]);
        Assert.Contains(5, result[1]);
        Assert.DoesNotContain(-2, result[1]);

        Assert.Equal(1000, result[2].Count);
        Assert.Contains(3, result[2]);
        Assert.Contains(1002, result[2]);
        Assert.DoesNotContain(1003, result[2]);

        Assert.Equal(
            new HashSet<int> { int.MaxValue - 2, int.MaxValue - 1, int.MaxValue },
            result[3]);
    }

    [Fact]
    public void SelectUpcoming_AppliesClientTimezoneToLocalAirDate()
    {
        var utcPremiere = new DateTime(2027, 1, 2, 2, 0, 0, DateTimeKind.Utc);
        var episode = MakeEpisode(1, 1, utcPremiere, true, "New Year");

        var utcResult = JellyflixUpcomingController.SelectUpcoming(
            [episode], "42", new DateTime(2027, 1, 2), 0);
        var estResult = JellyflixUpcomingController.SelectUpcoming(
            [episode], "42", new DateTime(2027, 1, 1), 300);
        var plusFiveResult = JellyflixUpcomingController.SelectUpcoming(
            [episode], "42", new DateTime(2027, 1, 2), -300);

        Assert.Equal("2027-01-02", utcResult[0].AirDate);
        Assert.Equal("2027-01-01", estResult[0].AirDate);
        Assert.Equal("2027-01-02", plusFiveResult[0].AirDate);
        Assert.Equal("42", estResult[0].SeriesTmdbId);
    }

    [Fact]
    public void MergeUpcoming_PrefersLocalAndSortsBySeasonAndEpisode()
    {
        var local = new[]
        {
            new UpcomingEpisodeDto
            {
                Id = "local-1-2",
                Name = "Local Two",
                ParentIndexNumber = 1,
                IndexNumber = 2,
                IsUpcoming = true
            },
            new UpcomingEpisodeDto
            {
                Id = "local-2-1",
                Name = "Local Next Season",
                ParentIndexNumber = 2,
                IndexNumber = 1,
                IsUpcoming = true
            }
        };
        var remote = new[]
        {
            new UpcomingEpisodeDto
            {
                Id = "tmdb-1-1",
                Name = "Missing One",
                ParentIndexNumber = 1,
                IndexNumber = 1,
                IsUpcoming = false
            },
            new UpcomingEpisodeDto
            {
                Id = "tmdb-1-2",
                Name = "Remote Two",
                ParentIndexNumber = 1,
                IndexNumber = 2,
                IsUpcoming = true
            },
            new UpcomingEpisodeDto
            {
                Id = "tmdb-1-3",
                Name = "Remote Three",
                ParentIndexNumber = 1,
                IndexNumber = 3,
                IsUpcoming = true
            }
        };

        var result = JellyflixUpcomingController.MergeUpcoming(local, remote, "42");

        Assert.Equal(4, result.Count);
        Assert.Equal(new[] { "tmdb-1-1", "local-1-2", "tmdb-1-3", "local-2-1" }, result.Select(e => e.Id).ToArray());
        Assert.Equal(new[] { false, true, true, true }, result.Select(e => e.IsUpcoming).ToArray());
        Assert.Equal("Local Two", result[1].Name);
        Assert.All(result, e => Assert.Equal("42", e.SeriesTmdbId));
    }
}
