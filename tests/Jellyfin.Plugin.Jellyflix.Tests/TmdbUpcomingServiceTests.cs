using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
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

    private sealed class AsyncHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> _responder;
        private int _requestCount;

        public AsyncHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> responder)
        {
            _responder = responder;
        }

        public int RequestCount => Volatile.Read(ref _requestCount);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _requestCount);
            return _responder(request, cancellationToken);
        }
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK)
        => new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static string SeriesJson(string tmdbId, int season)
        => "{\"id\":" + tmdbId + ",\"status\":\"Returning Series\",\"number_of_seasons\":"
            + season.ToString(CultureInfo.InvariantCulture)
            + ",\"next_episode_to_air\":{\"season_number\":" + season.ToString(CultureInfo.InvariantCulture)
            + "},\"seasons\":[{\"season_number\":" + season.ToString(CultureInfo.InvariantCulture)
            + ",\"name\":\"Season " + season.ToString(CultureInfo.InvariantCulture)
            + "\",\"air_date\":\"2027-01-01\"}]}";

    private static string SeasonJson(int season)
        => "{\"name\":\"Season " + season.ToString(CultureInfo.InvariantCulture)
            + "\",\"episodes\":[{\"episode_number\":1,\"air_date\":\"2027-01-02\",\"name\":\"One\",\"overview\":\"\"}]}";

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

    [Theory]
    [InlineData(new[] { 2024, 2025 }, new[] { 49, 50, 51 }, true)]
    [InlineData(new[] { 1, 2025 }, new[] { 1, 2, 3 }, true)]
    [InlineData(new[] { 49 }, new[] { 2024, 2025 }, true)]
    [InlineData(new[] { 2024 }, new[] { 2024, 2025 }, false)]
    [InlineData(new[] { 2 }, new[] { 1, 2, 3 }, false)]
    [InlineData(new[] { 0 }, new[] { 1, 2 }, false)]
    [InlineData(new int[0], new[] { 1, 2 }, false)]
    [InlineData(new[] { 1 }, new int[0], false)]
    public void UsesOtherNumbering_ComparesTheSeasons(int[] local, int[] remote, bool expected)
        => Assert.Equal(expected, TmdbUpcomingService.UsesOtherNumbering(remote, local.ToDictionary(n => n, _ => new HashSet<int> { 1 })));

    [Fact]
    public async Task GetAsync_SeasonsSortedByYear_AddsNoSeasonCountedByTmdb()
    {
        var today = new DateTime(2026, 12, 26);
        var tmdbId = "900004";
        var handler = new FakeHandler(req => req.RequestUri!.AbsolutePath.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal)
            ? Json("{\"status\":\"Returning Series\",\"number_of_seasons\":51,\"seasons\":["
                + "{\"season_number\":49,\"air_date\":\"2024-01-01\",\"episode_count\":5},"
                + "{\"season_number\":50,\"air_date\":\"2025-01-01\",\"episode_count\":5},"
                + "{\"season_number\":51,\"air_date\":\"2026-01-01\",\"episode_count\":5}]}")
            : Json("{\"episodes\":[{\"episode_number\":1,\"air_date\":\"2025-01-01\"},{\"episode_number\":2,\"air_date\":\"2027-01-05\"}]}"));
        var factory = new FakeFactory(handler);
        var byYear = new Dictionary<int, HashSet<int>> { [2024] = [1], [2025] = [1] };
        var counted = new Dictionary<int, HashSet<int>> { [49] = [1], [50] = [1] };

        Assert.Empty(await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today, byYear));
        Assert.Contains(
            await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today, counted),
            e => e.ParentIndexNumber == 51);
    }

    [Fact]
    public async Task GetAsync_CancelledCallerDoesNotKillSharedFetch()
    {
        var tmdbId = "900101";
        var today = new DateTime(2026, 12, 26);
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new AsyncHandler(async (req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal))
            {
                entered.TrySetResult();
                await release.Task.ConfigureAwait(false);
                return Json(SeriesJson(tmdbId, 2));
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/2", StringComparison.Ordinal))
            {
                return Json(SeasonJson(2));
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var factory = new FakeFactory(handler);
        using var cancelledCts = new CancellationTokenSource();

        var cancelledCall = TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", cancelledCts.Token, today);
        await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var sharedCall = TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today);

        cancelledCts.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => cancelledCall);
        release.TrySetResult();

        var items = await sharedCall.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Single(items);
        Assert.Equal(1, items[0].IndexNumber);
        Assert.Equal(2, handler.RequestCount);

        var cached = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today);
        Assert.Single(cached);
        Assert.Equal(2, handler.RequestCount);
    }

    [Fact]
    public async Task GetAsync_DifferentSeriesFetchConcurrently()
    {
        var firstId = "900102";
        var secondId = "900103";
        var today = new DateTime(2026, 12, 26);
        var firstEntered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var releaseFirst = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new AsyncHandler(async (req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + firstId, StringComparison.Ordinal))
            {
                firstEntered.TrySetResult();
                await releaseFirst.Task.ConfigureAwait(false);
                return Json(SeriesJson(firstId, 1));
            }

            if (path.EndsWith("/tv/" + secondId, StringComparison.Ordinal))
            {
                return Json(SeriesJson(secondId, 1));
            }

            if (path.EndsWith("/tv/" + firstId + "/season/1", StringComparison.Ordinal))
            {
                return Json(SeasonJson(1));
            }

            if (path.EndsWith("/tv/" + secondId + "/season/1", StringComparison.Ordinal))
            {
                return Json(SeasonJson(1));
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var factory = new FakeFactory(handler);

        var firstCall = TmdbUpcomingService.GetAsync(factory, Key, firstId, "en-US", CancellationToken.None, today);
        await firstEntered.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var secondCall = TmdbUpcomingService.GetAsync(factory, Key, secondId, "en-US", CancellationToken.None, today);

        var secondItems = await secondCall.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Single(secondItems);
        Assert.False(firstCall.IsCompleted);

        releaseFirst.TrySetResult();
        var firstItems = await firstCall.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Single(firstItems);
    }

    [Fact]
    public async Task GetAsync_PartialSeasonFailureUsesShortFailureTtl()
    {
        var tmdbId = "900104";
        var today = new DateTime(2026, 12, 26);
        var handler = new AsyncHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal))
            {
                return Task.FromResult(Json(
                    "{\"id\":900104,\"status\":\"Returning Series\",\"number_of_seasons\":2,"
                    + "\"next_episode_to_air\":{\"season_number\":1},"
                    + "\"seasons\":[{\"season_number\":1,\"name\":\"Season 1\",\"air_date\":\"2027-01-01\"},"
                    + "{\"season_number\":2,\"name\":\"Season 2\",\"air_date\":\"2027-02-01\"}]}"));
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/1", StringComparison.Ordinal))
            {
                return Task.FromResult(Json(SeasonJson(1)));
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/2", StringComparison.Ordinal))
            {
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.InternalServerError));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var factory = new FakeFactory(handler);

        var items = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today);

        Assert.Single(items);
        Assert.Equal(1, items[0].ParentIndexNumber);
        Assert.Equal(1, items[0].IndexNumber);
        Assert.Equal(3, handler.RequestCount);

        var cacheKey = TmdbUpcomingService.BuildCacheKey(tmdbId, "en-US", today, Key, null);
        var expiresAt = TmdbUpcomingService.GetCacheExpiresAtUtcForTests(cacheKey);
        Assert.NotNull(expiresAt);
        var remaining = expiresAt!.Value - DateTime.UtcNow;
        Assert.True(remaining > TimeSpan.Zero);
        Assert.True(remaining <= TimeSpan.FromMinutes(15) + TimeSpan.FromSeconds(5));

        var cached = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today);
        Assert.Single(cached);
        Assert.Equal(3, handler.RequestCount);
    }

    [Fact]
    public async Task GetAsync_PartialSeasonIOExceptionIsReturnedAsPartial()
    {
        var tmdbId = "900105";
        var today = new DateTime(2026, 12, 26);
        var handler = new AsyncHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal))
            {
                return Task.FromResult(Json(
                    "{\"id\":900105,\"status\":\"Returning Series\",\"number_of_seasons\":2,"
                    + "\"next_episode_to_air\":{\"season_number\":1},"
                    + "\"seasons\":[{\"season_number\":1,\"name\":\"Season 1\",\"air_date\":\"2027-01-01\"},"
                    + "{\"season_number\":2,\"name\":\"Season 2\",\"air_date\":\"2027-02-01\"}]}"));
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/1", StringComparison.Ordinal))
            {
                return Task.FromResult(Json(SeasonJson(1)));
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/2", StringComparison.Ordinal))
            {
                return Task.FromException<HttpResponseMessage>(new IOException("network down"));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var factory = new FakeFactory(handler);

        var items = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today);
        Assert.Single(items);

        var cacheKey = TmdbUpcomingService.BuildCacheKey(tmdbId, "en-US", today, Key, null);
        var expiresAt = TmdbUpcomingService.GetCacheExpiresAtUtcForTests(cacheKey);
        Assert.NotNull(expiresAt);
        Assert.True(expiresAt!.Value - DateTime.UtcNow <= TimeSpan.FromMinutes(15) + TimeSpan.FromSeconds(5));
    }

    [Fact]
    public async Task GetAsync_CatchesIOExceptionFromSeriesRequestAndBacksOff()
    {
        var tmdbId = "900106";
        var today = new DateTime(2026, 12, 26);
        var handler = new AsyncHandler((_, _) => Task.FromException<HttpResponseMessage>(new IOException("network down")));
        var factory = new FakeFactory(handler);

        var ex = await Assert.ThrowsAnyAsync<Exception>(
            () => TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today));
        Assert.True(ex is IOException or HttpRequestException, ex.GetType().Name);
        var after = await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, today);

        Assert.Empty(after);
        Assert.Equal(1, handler.RequestCount);
    }

    [Fact]
    public void BuildCacheKey_IncludesDayAndKeyFingerprintWithoutLeakingKey()
    {
        var day = new DateTime(2026, 12, 26);
        const string otherKey = "fedcba9876543210fedcba9876543210";
        var baseline = TmdbUpcomingService.BuildCacheKey("42", "en-US", day, Key, null);

        Assert.Equal(baseline, TmdbUpcomingService.BuildCacheKey("42", "en-US", day, Key, null));
        Assert.NotEqual(baseline, TmdbUpcomingService.BuildCacheKey("42", "en-US", day.AddDays(1), Key, null));
        Assert.NotEqual(baseline, TmdbUpcomingService.BuildCacheKey("42", "en-US", day, otherKey, null));
        Assert.NotEqual(baseline, TmdbUpcomingService.BuildCacheKey("42", "fr-FR", day, Key, null));
        Assert.NotEqual(
            baseline,
            TmdbUpcomingService.BuildCacheKey("42", "en-US", day, Key, new Dictionary<int, HashSet<int>> { [1] = new() { 1 } }));

        Assert.Contains("2026-12-26", baseline, StringComparison.Ordinal);
        Assert.DoesNotContain(Key, baseline, StringComparison.Ordinal);
        Assert.DoesNotContain(otherKey, TmdbUpcomingService.BuildCacheKey("42", "en-US", day, otherKey, null), StringComparison.Ordinal);
    }

    [Fact]
    public async Task GetAsync_CacheIsSeparatedByTodayAndApiKey()
    {
        var tmdbId = "900107";
        const string otherKey = "fedcba9876543210fedcba9876543210";
        var day = new DateTime(2026, 12, 26);
        var handler = new AsyncHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/tv/" + tmdbId, StringComparison.Ordinal))
            {
                return Task.FromResult(Json(SeriesJson(tmdbId, 1)));
            }

            if (path.EndsWith("/tv/" + tmdbId + "/season/1", StringComparison.Ordinal))
            {
                return Task.FromResult(Json(SeasonJson(1)));
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
        });
        var factory = new FakeFactory(handler);

        Assert.Single(await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, day));
        Assert.Equal(2, handler.RequestCount);
        Assert.Single(await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, day));
        Assert.Equal(2, handler.RequestCount);
        Assert.Single(await TmdbUpcomingService.GetAsync(factory, Key, tmdbId, "en-US", CancellationToken.None, day.AddDays(1)));
        Assert.Equal(4, handler.RequestCount);
        Assert.Single(await TmdbUpcomingService.GetAsync(factory, otherKey, tmdbId, "en-US", CancellationToken.None, day));
        Assert.Equal(6, handler.RequestCount);
    }
}
