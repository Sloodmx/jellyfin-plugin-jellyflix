using System;
using System.Collections.Generic;
using System.Linq;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class CalendarEndpointsTests
{
    private sealed class TestEpisode : Episode
    {
        public override SourceType SourceType => SourceType.Library;
    }

    private static Episode MakeEpisode(int season, int number, DateTime? premiere, bool isVirtual, string? name = null)
    {
        return new TestEpisode
        {
            Id = Guid.NewGuid(),
            Name = name ?? string.Empty,
            IndexNumber = number,
            ParentIndexNumber = season,
            PremiereDate = premiere,
            Path = isVirtual ? null : "/media/episode.mkv",
            SeasonId = Guid.NewGuid(),
            SeasonName = "Season " + season
        };
    }

    [Theory]
    [InlineData(2026, 12, 21, 2026, 12, 21)]
    [InlineData(2026, 12, 26, 2026, 12, 21)]
    [InlineData(2026, 12, 27, 2026, 12, 21)]
    [InlineData(2027, 1, 1, 2026, 12, 28)]
    public void StartOfWeekMonday_ReturnsMondayOfContainingWeek(
        int year, int month, int day,
        int expectedYear, int expectedMonth, int expectedDay)
    {
        Assert.Equal(
            new DateTime(expectedYear, expectedMonth, expectedDay),
            JellyflixCalendarController.StartOfWeekMonday(new DateTime(year, month, day, 15, 30, 0)));
    }

    [Fact]
    public void TryParseCalendarStart_DefaultsValidatesAndRejectsBadDates()
    {
        var today = new DateTime(2026, 12, 26);

        Assert.True(JellyflixCalendarController.TryParseCalendarStart(null, today, out var defaultStart));
        Assert.Equal(new DateTime(2026, 12, 21), defaultStart);

        Assert.True(JellyflixCalendarController.TryParseCalendarStart("  ", today, out var blankStart));
        Assert.Equal(new DateTime(2026, 12, 21), blankStart);

        Assert.True(JellyflixCalendarController.TryParseCalendarStart(" 2027-01-05 ", today, out var parsedStart));
        Assert.Equal(new DateTime(2027, 1, 5), parsedStart);

        Assert.False(JellyflixCalendarController.TryParseCalendarStart("2027-1-5", today, out _));
        Assert.False(JellyflixCalendarController.TryParseCalendarStart("2027-02-30", today, out _));
        Assert.False(JellyflixCalendarController.TryParseCalendarStart("tomorrow", today, out _));
    }

    [Theory]
    [InlineData(null, 7)]
    [InlineData("", 7)]
    [InlineData("abc", 7)]
    [InlineData("0", 1)]
    [InlineData("-5", 1)]
    [InlineData("1", 1)]
    [InlineData("10", 10)]
    [InlineData("14", 14)]
    [InlineData("99", 14)]
    public void ParseCalendarDays_DefaultsAndClamps(string? raw, int expected)
    {
        Assert.Equal(expected, JellyflixCalendarController.ParseCalendarDays(raw));
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("", false)]
    [InlineData("following", false)]
    [InlineData("follower", false)]
    [InlineData("all", true)]
    [InlineData(" ALL ", true)]
    public void IsAllFilter_OnlyAcceptsAll(string? raw, bool expected)
    {
        Assert.Equal(expected, JellyflixCalendarController.IsAllFilter(raw));
    }

    [Theory]
    [InlineData(null, "following")]
    [InlineData("", "following")]
    [InlineData("following", "following")]
    [InlineData("unknown", "following")]
    [InlineData("all", "all")]
    [InlineData(" ALL ", "all")]
    [InlineData("trending", "following")]
    public void ParseCalendarFilter_NormalizesKnownValues(string? raw, string expected)
    {
        Assert.Equal(expected, JellyflixCalendarController.ParseCalendarFilter(raw));
    }

    [Fact]
    public void TryParseLibraryFilter_AcceptsGuidOrBlankAndRejectsInvalid()
    {
        var id = Guid.NewGuid();
        Assert.True(JellyflixCalendarController.TryParseLibraryFilter(null, out var absent));
        Assert.Null(absent);
        Assert.True(JellyflixCalendarController.TryParseLibraryFilter("  ", out var blank));
        Assert.Null(blank);
        Assert.True(JellyflixCalendarController.TryParseLibraryFilter(id.ToString("N"), out var parsed));
        Assert.Equal(id, parsed);
        Assert.True(JellyflixCalendarController.TryParseLibraryFilter(" " + id.ToString("D") + " ", out var parsedD));
        Assert.Equal(id, parsedD);
        Assert.False(JellyflixCalendarController.TryParseLibraryFilter("not-a-guid", out _));
        Assert.False(JellyflixCalendarController.TryParseLibraryFilter(Guid.Empty.ToString("N"), out _));
    }

    [Fact]
    public void IsCalendarDateInWindow_UsesHalfOpenDateRange()
    {
        var start = new DateTime(2026, 12, 21);

        Assert.True(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 21), start, 7));
        Assert.True(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 26, 23, 59, 59), start, 7));
        Assert.True(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 27), start, 7));
        Assert.False(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 20), start, 7));
        Assert.False(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 28), start, 7));
        Assert.False(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 21), start, 0));
        Assert.True(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(2026, 12, 28), start, 8));
    }

    [Theory]
    [InlineData("2026-12-21", true)]
    [InlineData("2026-12-26", true)]
    [InlineData("2026-12-27", true)]
    [InlineData("2026-12-28", false)]
    [InlineData("2026-12-20", false)]
    [InlineData(null, false)]
    [InlineData("", false)]
    [InlineData("2026-12-26T12:00:00", false)]
    [InlineData("bad", false)]
    public void IsIsoDateInWindow_ValidatesAndChecksWindow(string? isoDate, bool expected)
    {
        var start = new DateTime(2026, 12, 21);
        Assert.Equal(expected, JellyflixCalendarController.IsIsoDateInWindow(isoDate, start, 7));
    }

    [Fact]
    public void IsCalendarDateInWindow_HandlesMaxValueNearEndWithoutOverflow()
    {
        var start = new DateTime(9999, 12, 31);
        Assert.True(JellyflixCalendarController.IsCalendarDateInWindow(start, start, 7));
        Assert.True(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(9999, 12, 31, 23, 59, 59), start, 7));
        Assert.False(JellyflixCalendarController.IsCalendarDateInWindow(new DateTime(9999, 12, 30), start, 7));
        Assert.False(JellyflixCalendarController.IsCalendarDateInWindow(start, start, 0));
        Assert.True(JellyflixCalendarController.IsIsoDateInWindow("9999-12-31", start, 7));
        Assert.False(JellyflixCalendarController.IsIsoDateInWindow("9999-12-30", start, 7));
        Assert.True(JellyflixCalendarController.TryParseCalendarStart("9999-12-31", new DateTime(2026, 12, 26), out var parsed));
        Assert.Equal(start, parsed);
    }

    [Fact]
    public void ResolveTodayAndClientDate_HonorJavaScriptTimezoneOffset()
    {
        var utc = new DateTime(2026, 12, 27, 2, 0, 0, DateTimeKind.Utc);

        Assert.Equal(utc.ToLocalTime().Date, JellyflixCalendarController.ResolveToday(utc, null));
        Assert.Equal(new DateTime(2026, 12, 27), JellyflixCalendarController.ResolveToday(utc, 0));
        Assert.Equal(new DateTime(2026, 12, 26), JellyflixCalendarController.ResolveToday(utc, 300));
        Assert.Equal(new DateTime(2026, 12, 27), JellyflixCalendarController.ResolveToday(utc, -300));

        Assert.Null(JellyflixCalendarController.NormalizeTzOffset(null));
        Assert.Equal(300, JellyflixCalendarController.NormalizeTzOffset(300).GetValueOrDefault());
        Assert.Equal(840, JellyflixCalendarController.NormalizeTzOffset(9999).GetValueOrDefault());
        Assert.Equal(-840, JellyflixCalendarController.NormalizeTzOffset(-9999).GetValueOrDefault());

        Assert.Equal(new DateTime(2026, 12, 26), JellyflixCalendarController.ResolveClientDate(utc, 300));
        Assert.Equal(new DateTime(2026, 12, 27), JellyflixCalendarController.ResolveClientDate(utc, 0));
        Assert.Equal(new DateTime(2026, 12, 27), JellyflixCalendarController.ResolveClientDate(utc, -300));
        Assert.Equal(new DateTime(2026, 12, 26), JellyflixCalendarController.ResolveClientDate(utc.ToLocalTime(), 300));
        Assert.Equal(
            new DateTime(2026, 12, 26),
            JellyflixCalendarController.ResolveClientDate(new DateTime(2026, 12, 27, 2, 0, 0, DateTimeKind.Unspecified), 300));
    }

    [Fact]
    public void ParseSeriesIds_ParsesDedupesIgnoresInvalidAndCapsAtThirty()
    {
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();
        var third = Guid.NewGuid();

        var parsed = JellyflixCalendarController.ParseSeriesIds(
            " " + first.ToString("N") + ",not-a-guid," + second.ToString("D") + "," + first.ToString("D") + ",, " + third.ToString("N") + " ");

        Assert.Equal(new[] { first, second, third }, parsed.ToArray());

        Assert.Empty(JellyflixCalendarController.ParseSeriesIds(null));
        Assert.Empty(JellyflixCalendarController.ParseSeriesIds("bad," + Guid.Empty));

        var many = Enumerable.Range(1, 35).Select(i => $"00000000-0000-0000-0000-{i:D12}").ToArray();
        var capped = JellyflixCalendarController.ParseSeriesIds(string.Join(",", many));
        Assert.Equal(30, capped.Count);
        Assert.Equal(many.Take(30).Select(s => Guid.Parse(s)), capped);
    }

    [Fact]
    public void SelectNextUpcoming_PicksSoonestUpcomingFromToday()
    {
        var today = new DateTime(2026, 12, 26);
        var episodes = new[]
        {
            new UpcomingEpisodeDto
            {
                Id = "missing",
                ParentIndexNumber = 1,
                IndexNumber = 1,
                AirDate = "2026-12-20",
                IsUpcoming = false
            },
            new UpcomingEpisodeDto
            {
                Id = "stale",
                ParentIndexNumber = 1,
                IndexNumber = 2,
                AirDate = "2026-12-25",
                IsUpcoming = true
            },
            new UpcomingEpisodeDto
            {
                Id = "next",
                ParentIndexNumber = 2,
                IndexNumber = 2,
                AirDate = "2026-12-26",
                IsUpcoming = true
            },
            new UpcomingEpisodeDto
            {
                Id = "later",
                ParentIndexNumber = 1,
                IndexNumber = 1,
                AirDate = "2027-01-02",
                IsUpcoming = true
            }
        };

        var next = JellyflixCalendarController.SelectNextUpcoming(episodes, today);

        Assert.NotNull(next);
        Assert.Equal("next", next!.Id);

        var tied = new[]
        {
            new UpcomingEpisodeDto
            {
                Id = "season2",
                ParentIndexNumber = 2,
                IndexNumber = 1,
                AirDate = "2027-01-02",
                IsUpcoming = true
            },
            new UpcomingEpisodeDto
            {
                Id = "season1",
                ParentIndexNumber = 1,
                IndexNumber = 3,
                AirDate = "2027-01-02",
                IsUpcoming = true
            }
        };

        Assert.Equal("season1", JellyflixCalendarController.SelectNextUpcoming(tied, today)!.Id);
        Assert.Null(JellyflixCalendarController.SelectNextUpcoming([], today));
        Assert.Null(JellyflixCalendarController.SelectNextUpcoming([episodes[0], episodes[1]], today));
    }

    [Fact]
    public void SelectNextLocalEpisode_IgnoresPhysicalAiredAndMissingEpisodes()
    {
        var today = DateTime.Today;
        var aired = MakeEpisode(1, 1, today.AddDays(-3), true, "Aired Missing");
        var physical = MakeEpisode(1, 2, today.AddDays(1), false, "Physical");
        var todayEpisode = MakeEpisode(1, 3, today, true, "Today");
        var future = MakeEpisode(2, 1, today.AddDays(5), true, "Future");

        var next = JellyflixCalendarController.SelectNextLocalEpisode(
            [future, aired, physical, todayEpisode],
            "123",
            today);

        Assert.NotNull(next);
        Assert.Equal(todayEpisode.Id.ToString("N"), next!.Id);
        Assert.Equal("Today", next.Name);
        Assert.Equal("123", next.SeriesTmdbId);

        Assert.Null(JellyflixCalendarController.SelectNextLocalEpisode([future, physical], "123", today.AddDays(10)));
        Assert.Null(JellyflixCalendarController.SelectNextLocalEpisode([], null, today));
    }

    [Fact]
    public void ParseRequests_KeepsWellFormedTitlesOnly()
    {
        Assert.Equal([(true, "12"), (false, "34")], JellyflixCalendarController.ParseRequests("movie:12, tv:34,movie:12,person:5,movie:,movie:1x,tv:1:2,../x").Order().Reverse());
        Assert.Empty(JellyflixCalendarController.ParseRequests(null));
        Assert.Equal(200, JellyflixCalendarController.ParseRequests(string.Join(',', Enumerable.Range(1, 500).Select(i => "tv:" + i))).Count);
    }
}
