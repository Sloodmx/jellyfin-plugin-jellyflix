using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Api;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class TmdbUpcomingServiceTests
{
    private const string Key = "0123456789abcdef0123456789abcdef";

    private sealed class FakeFactory : IHttpClientFactory
    {
        private readonly HttpMessageHandler _handler;

        public FakeFactory(HttpMessageHandler handler)
        {
            _handler = handler;
        }

        public HttpClient CreateClient(string name) => new(_handler, disposeHandler: false);
    }

    private sealed class FakeHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _responder;

        public FakeHandler(Func<HttpRequestMessage, HttpResponseMessage> responder)
        {
            _responder = responder;
        }

        public List<Uri> Requests { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!);
            return Task.FromResult(_responder(request));
        }
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK)
        => new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public void CandidateSeasons_PicksFutureTbdNextAndLatestOngoingOnly()
    {
        var today = new DateTime(2026, 12, 26);
        using var doc = JsonDocument.Parse(
            "{\"status\":\"Returning Series\",\"number_of_seasons\":3,"
            + "\"next_episode_to_air\":{\"season_number\":2},"
            + "\"seasons\":["
            + "{\"season_number\":1,\"air_date\":\"2025-01-01\"},"
            + "{\"season_number\":2,\"air_date\":\"2026-11-01\"},"
            + "{\"season_number\":3,\"air_date\":null},"
            + "{\"season_number\":4,\"air_date\":\"2027-05-01\"},"
            + "{\"season_number\":5,\"air_date\":\"2027-09-01\"},"
            + "{\"season_number\":6,\"air_date\":\"2028-01-01\"}"
            + "]}");
        Assert.Equal(new[] { 2, 3, 4, 5 }, TmdbUpcomingService.CandidateSeasons(doc.RootElement, today));
    }

    [Fact]
    public void CandidateSeasons_EndedShowDoesNotAddLatestPastSeason()
    {
        var today = new DateTime(2026, 12, 26);
        using var doc = JsonDocument.Parse(
            "{\"status\":\"Ended\",\"number_of_seasons\":2,\"seasons\":["
            + "{\"season_number\":1,\"air_date\":\"2020-01-01\"},"
            + "{\"season_number\":2,\"air_date\":\"2021-01-01\"}"
            + "]}");
        Assert.Empty(TmdbUpcomingService.CandidateSeasons(doc.RootElement, today));

        using var endedWithFuture = JsonDocument.Parse(
            "{\"status\":\"Canceled\",\"number_of_seasons\":2,\"seasons\":["
            + "{\"season_number\":1,\"air_date\":\"2020-01-01\"},"
            + "{\"season_number\":2,\"air_date\":\"2027-02-01\"}"
            + "]}");
        Assert.Equal(new[] { 2 }, TmdbUpcomingService.CandidateSeasons(endedWithFuture.RootElement, today));
    }

    [Fact]
    public async Task GetAsync_FetchesSeasonEpisodesFiltersPastAndCaches()
    {
        var today = new DateTime(2026, 12, 26);
        var tmdbId = "900001";
        var handler = new FakeHandler(req =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal))
            {
                return Json("{\"id\":900001,\"status\":\"Returning Series\",\"number_of_seasons\":2,"
                    + "\"next_episode_to_air\":{\"season_number\":2},"
                    + "\"seasons\":[{\"season_number\":1,\"name\":\"Season 1\",\"air_date\":\"2025-01-01\"},"
                    + "{\"season_number\":2,\"name\":\"Season 2\",\"air_date\":\"2027-01-01\"}]}");
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/2", StringComparison.Ordinal))
            {
                return Json("{\"name\":\"Season 2\",\"episodes\":["
                    + "{\"episode_number\":1,\"air_date\":\"2026-12-20\",\"name\":\"Past\",\"overview\":\"old\"},"
                    + "{\"episode_number\":2,\"air_date\":\"2027-01-03\",\"name\":\"\",\"overview\":\"one\"},"
                    + "{\"episode_number\":3,\"air_date\":\"2027-01-10\",\"name\":\"Next\",\"overview\":\"two\"},"
                    + "{\"episode_number\":4,\"air_date\":null,\"name\":\"Undated\",\"overview\":\"\"}"
                    + "]}");
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var factory = new FakeFactory(handler);

        var first = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "fr-FR", CancellationToken.None, today);
        Assert.Equal(2, first.Count);
        Assert.Equal(new[] { 2, 3 }, first.Select(e => e.IndexNumber!.Value).ToArray());
        Assert.All(first, e => Assert.Equal(2, e.ParentIndexNumber!.Value));
        Assert.All(first, e => Assert.Null(e.SeasonId));
        Assert.Equal("Season 2", first[0].SeasonName);
        Assert.Equal("", first[0].Name);
        Assert.Equal("Next", first[1].Name);
        Assert.Equal("2027-01-03", first[0].AirDate);
        Assert.Equal(new DateTime(2027, 1, 3), first[0].PremiereDate!.Value.Date);
        Assert.Equal("tmdb-" + tmdbId + "-2-2", first[0].Id);
        Assert.True(first[0].IsUpcoming);
        Assert.Equal(2, handler.Requests.Count);
        Assert.All(handler.Requests, u => Assert.Contains("api_key=" + Key, u.Query, StringComparison.Ordinal));
        Assert.All(handler.Requests, u => Assert.Contains("language=fr-FR", u.Query, StringComparison.Ordinal));

        var second = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "fr-FR", CancellationToken.None, today);
        Assert.Equal(2, second.Count);
        Assert.Equal(2, handler.Requests.Count);
    }

    [Fact]
    public async Task GetAsync_BacksOffAfterFailureAndDoesNotLeakEmptyKey()
    {
        var tmdbId = "900002";
        var handler = new FakeHandler(_ => new HttpResponseMessage(HttpStatusCode.InternalServerError));
        var factory = new FakeFactory(handler);
        await Assert.ThrowsAsync<HttpRequestException>(
            () => TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, new DateTime(2026, 12, 26)));
        var after = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, new DateTime(2026, 12, 26));
        Assert.Empty(after);
        Assert.Single(handler.Requests);

        var none = await TmdbUpcomingService.GetAsync(factory, "", "123", "en-US", CancellationToken.None, new DateTime(2026, 12, 26));
        Assert.Empty(none);
        Assert.Single(handler.Requests);
    }

    [Fact]
    public void GapSeasons_SelectsAtMostThreeLatestPastOrLocalGaps()
    {
        var today = new DateTime(2026, 12, 26);
        using var doc = JsonDocument.Parse(
            "{\"seasons\":["
            + "{\"season_number\":1,\"air_date\":\"2020-01-01\",\"episode_count\":10},"
            + "{\"season_number\":2,\"air_date\":\"2021-01-01\",\"episode_count\":10},"
            + "{\"season_number\":3,\"air_date\":\"2022-01-01\",\"episode_count\":8},"
            + "{\"season_number\":4,\"air_date\":\"2023-01-01\",\"episode_count\":8},"
            + "{\"season_number\":5,\"air_date\":\"2024-01-01\",\"episode_count\":8},"
            + "{\"season_number\":6,\"air_date\":\"2027-01-01\",\"episode_count\":5},"
            + "{\"season_number\":7,\"air_date\":\"2027-06-01\",\"episode_count\":5},"
            + "{\"season_number\":8,\"air_date\":\"2025-01-01\",\"episode_count\":2}"
            + "]}");
        var present = new Dictionary<int, HashSet<int>>
        {
            [2] = Enumerable.Range(1, 10).ToHashSet(),
            [5] = Enumerable.Range(1, 8).ToHashSet(),
            [6] = new HashSet<int> { 1 },
            [8] = new HashSet<int> { 1, 2 }
        };

        Assert.Equal(new[] { 3, 4, 6 }, TmdbUpcomingService.GapSeasons(doc.RootElement, today, present));
        Assert.Empty(TmdbUpcomingService.GapSeasons(doc.RootElement, today, null));
    }

    [Fact]
    public async Task GetAsync_DiscoversMissingAiredEpisodesAndKeepsFutureOnes()
    {
        var today = new DateTime(2026, 12, 26);
        var tmdbId = "900003";
        var handler = new FakeHandler(req =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal))
            {
                return Json("{\"id\":900003,\"status\":\"Returning Series\",\"number_of_seasons\":1,"
                    + "\"next_episode_to_air\":{\"season_number\":1},"
                    + "\"seasons\":[{\"season_number\":1,\"name\":\"Season 1\",\"air_date\":\"2025-01-01\",\"episode_count\":5}]}");
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/1", StringComparison.Ordinal))
            {
                return Json("{\"name\":\"Season 1\",\"episodes\":["
                    + "{\"episode_number\":1,\"air_date\":\"2025-01-01\",\"name\":\"One\",\"overview\":\"o1\"},"
                    + "{\"episode_number\":2,\"air_date\":\"2025-01-08\",\"name\":\"Two\",\"overview\":\"o2\"},"
                    + "{\"episode_number\":3,\"air_date\":\"2025-01-15\",\"name\":\"Three\",\"overview\":\"o3\"},"
                    + "{\"episode_number\":4,\"air_date\":\"2025-01-22\",\"name\":\"Four\",\"overview\":\"o4\"},"
                    + "{\"episode_number\":5,\"air_date\":\"2027-01-05\",\"name\":\"Five\",\"overview\":\"o5\"}"
                    + "]}");
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var factory = new FakeFactory(handler);
        var present = new Dictionary<int, HashSet<int>> { [1] = new HashSet<int> { 1, 2 } };

        var first = await TmdbUpcomingService.GetAsync(
            factory, Key, tmdbId, "en-US", CancellationToken.None, today, present);

        Assert.Equal(3, first.Count);
        Assert.Equal(new[] { 3, 4, 5 }, first.Select(e => e.IndexNumber!.Value).ToArray());
        Assert.Equal(new[] { false, false, true }, first.Select(e => e.IsUpcoming).ToArray());
        Assert.All(first, e => Assert.Equal(1, e.ParentIndexNumber!.Value));
        Assert.All(first, e => Assert.Equal("Season 1", e.SeasonName));
        Assert.All(first, e => Assert.Equal(tmdbId, e.SeriesTmdbId));
        Assert.All(first, e => Assert.Null(e.SeasonId));

        var missing = first[0];
        Assert.Equal("2025-01-15", missing.AirDate);
        Assert.Equal(new DateTime(2025, 1, 15), missing.PremiereDate!.Value);
        Assert.Equal(DateTimeKind.Unspecified, missing.PremiereDate!.Value.Kind);
        Assert.Equal("Three", missing.Name);
        Assert.Equal("o3", missing.Overview);
        Assert.Equal("tmdb-" + tmdbId + "-1-3", missing.Id);

        var future = first[2];
        Assert.Equal("2027-01-05", future.AirDate);
        Assert.Equal(DateTimeKind.Unspecified, future.PremiereDate!.Value.Kind);
        Assert.Equal("Five", future.Name);
        Assert.Equal(2, handler.Requests.Count);

        var fullerPresent = new Dictionary<int, HashSet<int>> { [1] = new HashSet<int> { 1, 2, 3, 4 } };
        var second = await TmdbUpcomingService.GetAsync(
            factory, Key, tmdbId, "en-US", CancellationToken.None, today, fullerPresent);

        Assert.Single(second);
        Assert.Equal(5, second[0].IndexNumber!.Value);
        Assert.True(second[0].IsUpcoming);
        Assert.Equal(4, handler.Requests.Count);
    }
}
