using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class ImageMagicTests
{
    [Fact]
    public void Detect_RecognizesSupportedRasterFormats()
    {
        Assert.Equal("image/png", ImageMagic.Detect([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]));
        Assert.Equal("image/jpeg", ImageMagic.Detect([0xFF, 0xD8, 0xFF, 0xE0, 0x00]));
        Assert.Equal("image/gif", ImageMagic.Detect(Encoding.ASCII.GetBytes("GIF87a...")));
        Assert.Equal("image/gif", ImageMagic.Detect(Encoding.ASCII.GetBytes("GIF89a...")));
        Assert.Equal("image/webp", ImageMagic.Detect(Encoding.ASCII.GetBytes("RIFF1234WEBP")));
        Assert.Equal("image/avif", ImageMagic.Detect(BuildAvif("avif", "mif1")));
        Assert.Equal("image/avif", ImageMagic.Detect(BuildAvif("mif1", "avif")));
        Assert.Equal("image/avif", ImageMagic.Detect(BuildAvif("avis", "msf1")));
    }

    [Theory]
    [InlineData("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>")]
    [InlineData("<!doctype html><html></html>")]
    [InlineData("")]
    [InlineData("RIFF1234WAVE")]
    [InlineData("GIF88a")]
    public void Detect_RejectsSvgAndUnknownData(string content)
    {
        Assert.Null(ImageMagic.Detect(Encoding.UTF8.GetBytes(content)));
    }

    [Fact]
    public void Detect_RejectsTruncatedAvif()
    {
        var bytes = new byte[12];
        BinaryPrimitives.WriteUInt32BigEndian(bytes, 12);
        Encoding.ASCII.GetBytes("ftyp").CopyTo(bytes, 4);
        Encoding.ASCII.GetBytes("avif").CopyTo(bytes, 8);
        Assert.Equal("image/avif", ImageMagic.Detect(bytes));

        Assert.Null(ImageMagic.Detect([0x00, 0x00, 0x00, 0x10, (byte)'f', (byte)'t', (byte)'y', (byte)'p']));
    }

    private static byte[] BuildAvif(string major, string compatible)
    {
        var bytes = new byte[24];
        BinaryPrimitives.WriteUInt32BigEndian(bytes, 24);
        Encoding.ASCII.GetBytes("ftyp").CopyTo(bytes, 4);
        Encoding.ASCII.GetBytes(major).CopyTo(bytes, 8);
        Encoding.ASCII.GetBytes("mif1").CopyTo(bytes, 16);
        Encoding.ASCII.GetBytes(compatible).CopyTo(bytes, 20);
        return bytes;
    }
}

public class TrendingServiceTests
{
    private const string Key = "0123456789abcdef0123456789abcdef";

    [Fact]
    public async Task Fetch_StopsAtTotalPagesAndParsesEntries()
    {
        var handler = new FakeHandler((req, page) => req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal)
            ? page switch
            {
                1 => Json("{\"total_pages\":2,\"page\":1,\"results\":[{\"id\":100,\"media_type\":\"movie\"},{\"id\":\"200\",\"media_type\":\"tv\"}]}"),
                2 => Json("{\"total_pages\":2,\"page\":2,\"results\":[{\"id\":300,\"media_type\":\"movie\"}]}"),
                _ => Json("{\"total_pages\":2,\"results\":[]}")
            }
            : Json("{\"total_pages\":1,\"results\":[]}"));
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.True(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Equal(5, handler.Requests.Count);
        Assert.Equal(
            new (bool Movie, string Id)[] { (true, "100"), (false, "200"), (true, "300") },
            result.Trends.ToArray());
        Assert.All(handler.Requests, u => Assert.Contains("api_key=" + Key, u.Query, StringComparison.Ordinal));
        Assert.Subset(
            new HashSet<string>(handler.Requests.Select(u => u.AbsolutePath), StringComparer.Ordinal),
            new HashSet<string>(StringComparer.Ordinal)
            {
                "/3/trending/all/day",
                "/3/trending/all/week",
                "/3/movie/popular",
                "/3/tv/popular"
            });
        Assert.Equal(2, handler.Requests.Count(u => u.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal)));
        Assert.Contains(handler.Requests, u => u.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal)
            && u.Query.Contains("page=2", StringComparison.Ordinal));
        Assert.All(handler.Requests, u => Assert.Contains("page=", u.Query, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Fetch_RanksDailyThenWeeklyThenPopularAndDeduplicatesTitles()
    {
        var handler = new FakeHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":1,\"media_type\":\"movie\"},{\"id\":2,\"media_type\":\"tv\"}]}");
            }

            if (path.EndsWith("/trending/all/week", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":3,\"media_type\":\"movie\"},{\"id\":2,\"media_type\":\"tv\"}]}");
            }

            if (path.EndsWith("/movie/popular", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":3},{\"id\":4}]}");
            }

            return Json("{\"total_pages\":1,\"results\":[{\"id\":2},{\"id\":5}]}");
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.True(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Equal(
            new (bool Movie, string Id)[]
            {
                (true, "1"),
                (false, "2"),
                (true, "3"),
                (true, "4"),
                (false, "5")
            },
            result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_ScoreBlendsSourceWeightAndRank()
    {
        var dayEntries = string.Join(
            ",",
            Enumerable.Range(1, 55).Select(i => "{\"id\":" + i.ToString(CultureInfo.InvariantCulture) + ",\"media_type\":\"movie\"}"));
        var handler = new FakeHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[" + dayEntries + "]}");
            }

            if (path.EndsWith("/trending/all/week", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":900,\"media_type\":\"movie\"}]}");
            }

            return Json("{\"total_pages\":1,\"results\":[]}");
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.True(result.Complete);
        Assert.Equal(56, result.Trends.Count);
        Assert.Equal("51", result.Trends[50].Id);
        Assert.Equal("900", result.Trends[51].Id);
        Assert.Equal("52", result.Trends[52].Id);
    }

    [Fact]
    public async Task Fetch_KeepsMovieAndTvWithSameNumericIdSeparate()
    {
        var handler = new FakeHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/movie/popular", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":777}]}");
            }

            if (path.EndsWith("/tv/popular", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":777}]}");
            }

            return Json("{\"total_pages\":1,\"results\":[]}");
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.True(result.Complete);
        Assert.Equal(
            new (bool Movie, string Id)[] { (true, "777"), (false, "777") },
            result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_SkipsMalformedJsonValuesWithoutThrowing()
    {
        const string payload = "{\"total_pages\":1,\"results\":["
            + "{\"id\":12.5,\"media_type\":\"movie\"},"
            + "{\"id\":\"12.5\",\"media_type\":\"movie\"},"
            + "{\"id\":true,\"media_type\":\"movie\"},"
            + "{\"id\":5,\"media_type\":123},"
            + "{\"id\":6,\"media_type\":\"person\"},"
            + "\"not-an-object\","
            + "{\"id\":7,\"media_type\":\"movie\"},"
            + "{\"id\":\"8\",\"media_type\":\"tv\"},"
            + "{\"id\":9}"
            + "]}";
        var handler = new FakeHandler((req, _) => req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal)
            ? Json(payload)
            : Json("{\"total_pages\":1,\"results\":[]}"));
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.True(result.Complete);
        Assert.Equal(
            new (bool Movie, string Id)[] { (true, "7"), (false, "8") },
            result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_PartialWhenLaterPageReturnsError()
    {
        var handler = new FakeHandler((req, page) =>
        {
            if (!req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[]}");
            }

            return page == 1
                ? Json("{\"total_pages\":5,\"results\":[{\"id\":1,\"media_type\":\"movie\"}]}")
                : new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.False(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Equal(5, handler.Requests.Count);
        Assert.Equal(new (bool Movie, string Id)[] { (true, "1") }, result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_PartialWhenOneSourceFailsKeepsOtherSources()
    {
        var handler = new FakeHandler((req, _) =>
        {
            var path = req.RequestUri!.AbsolutePath;
            if (path.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":1,\"media_type\":\"movie\"}]}");
            }

            if (path.EndsWith("/movie/popular", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[{\"id\":2}]}");
            }

            if (path.EndsWith("/trending/all/week", StringComparison.Ordinal)
                || path.EndsWith("/tv/popular", StringComparison.Ordinal))
            {
                return new HttpResponseMessage(HttpStatusCode.InternalServerError);
            }

            return Json("{\"total_pages\":1,\"results\":[]}");
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.False(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Equal(4, handler.Requests.Count);
        Assert.Equal(
            new (bool Movie, string Id)[] { (true, "1"), (true, "2") },
            result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_PartialOnInvalidJsonPage()
    {
        var handler = new FakeHandler((req, page) =>
        {
            if (!req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[]}");
            }

            return page == 1
                ? Json("{\"total_pages\":3,\"results\":[{\"id\":1,\"media_type\":\"movie\"}]}")
                : new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("not json", Encoding.UTF8, "application/json") };
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.False(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Equal(new (bool Movie, string Id)[] { (true, "1") }, result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_IncompleteWhenPayloadIsUnexpected()
    {
        var handler = new FakeHandler((_, _) => Json("{\"results\":[]}"));
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.False(result.Complete);
        Assert.False(result.AnyPageSucceeded);
        Assert.Empty(result.Trends);
        Assert.Equal(4, handler.Requests.Count);
    }

    [Fact]
    public async Task Fetch_CompleteAfterAllRequestedPagesWhenTotalPagesIsHigher()
    {
        var handler = new FakeHandler((_, page) => Json("{\"total_pages\":999,\"results\":[{\"id\":" + page.ToString(CultureInfo.InvariantCulture) + ",\"media_type\":\"movie\"}]}"));
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.True(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Equal(20, handler.Requests.Count);
        Assert.Equal(10, result.Trends.Count);
        Assert.Equal(
            new (bool Movie, string Id)[]
            {
                (true, "1"),
                (true, "2"),
                (true, "3"),
                (true, "4"),
                (true, "5"),
                (false, "1"),
                (false, "2"),
                (false, "3"),
                (false, "4"),
                (false, "5")
            },
            result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_StopsOnHttpExceptionAndMarksPartial()
    {
        var handler = new FakeHandler((req, page) =>
        {
            if (!req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[]}");
            }

            if (page == 1)
            {
                return Json("{\"total_pages\":4,\"results\":[{\"id\":1,\"media_type\":\"movie\"}]}");
            }

            throw new HttpRequestException("boom");
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, CancellationToken.None);

        Assert.False(result.Complete);
        Assert.True(result.AnyPageSucceeded);
        Assert.Single(result.Trends);
        Assert.Equal(new (bool Movie, string Id)[] { (true, "1") }, result.Trends.ToArray());
    }

    [Fact]
    public async Task Fetch_InvalidKeyReturnsEmptyAndMakesNoHttpCalls()
    {
        var handler = new FakeHandler((_, _) => throw new InvalidOperationException("must not call TMDb"));
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, "bad-key", CancellationToken.None);

        Assert.False(result.Complete);
        Assert.False(result.AnyPageSucceeded);
        Assert.Empty(result.Trends);
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task Fetch_CancelledTokenReturnsIncompleteWithoutThrowing()
    {
        using var cts = new CancellationTokenSource();
        cts.Cancel();
        var handler = new FakeHandler((_, _, ct) =>
        {
            ct.ThrowIfCancellationRequested();
            return Task.FromResult(Json("{\"total_pages\":1,\"results\":[]}"));
        });
        var result = await TrendingService.FetchTrendsAsync(new FakeFactory(handler), NullLogger.Instance, Key, cts.Token);

        Assert.False(result.Complete);
        Assert.False(result.AnyPageSucceeded);
        Assert.Empty(result.Trends);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-a-key")]
    [InlineData("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz")]
    public async Task GetIds_WithoutValidKeyReturnsEmptyAndDoesNotCallTmdb(string key)
    {
        var handler = new FakeHandler((_, _) => throw new InvalidOperationException("must not call TMDb"));
        var ids = await TrendingService.GetIdsAsync(
            null!,
            new FakeFactory(handler),
            NullLogger.Instance,
            key,
            CancellationToken.None);
        Assert.Empty(ids);
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task GetIds_CompleteFetchCachesForOneHour()
    {
        ResetTrendingState();
        var handler = new FakeHandler((_, _) => Json("{\"total_pages\":1,\"results\":[]}"));
        var factory = new FakeFactory(handler);
        var library = CreateEmptyLibrary();
        var before = DateTime.UtcNow;
        var first = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);
        var after = DateTime.UtcNow;

        Assert.Empty(first);
        Assert.Equal(4, handler.Requests.Count);
        var snapshot = GetSnapshot();
        Assert.True(snapshot.HasComplete);
        Assert.InRange(snapshot.ExpiresUtc, before.AddMinutes(59), after.AddMinutes(61));

        var second = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);
        Assert.Empty(second);
        Assert.Equal(4, handler.Requests.Count);
    }

    [Fact]
    public async Task GetIds_FailedRefreshKeepsCompleteSnapshotAndBacksOff()
    {
        ResetTrendingState();
        var oldIds = new[] { "staleid" };
        SetSnapshot(oldIds, true, DateTime.UtcNow.AddMinutes(-1), DateTime.MinValue);
        var handler = new FakeHandler((_, _) => new HttpResponseMessage(HttpStatusCode.InternalServerError));
        var factory = new FakeFactory(handler);
        var library = CreateEmptyLibrary();
        var before = DateTime.UtcNow;
        var ids = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);

        Assert.Equal(oldIds, ids);
        await WaitForRefreshAsync();
        var after = DateTime.UtcNow;
        var snapshot = GetSnapshot();
        Assert.True(snapshot.HasComplete);
        Assert.Equal(oldIds, snapshot.Ids);
        Assert.InRange(snapshot.RetryAfterUtc, before.AddMinutes(19), after.AddMinutes(21));
        Assert.Equal(4, handler.Requests.Count);

        var again = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);
        Assert.Equal(oldIds, again);
        Assert.Equal(4, handler.Requests.Count);
    }

    [Fact]
    public async Task GetIds_PartialRefreshKeepsCompleteSnapshotAndBacksOffFifteenMinutes()
    {
        ResetTrendingState();
        var oldIds = new[] { "goodid" };
        SetSnapshot(oldIds, true, DateTime.UtcNow.AddMinutes(-1), DateTime.MinValue);
        var handler = new FakeHandler((req, page) =>
        {
            if (!req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[]}");
            }

            return page == 1
                ? Json("{\"total_pages\":5,\"results\":[{\"id\":1,\"media_type\":\"movie\"}]}")
                : new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        });
        var factory = new FakeFactory(handler);
        var library = CreateEmptyLibrary();
        var before = DateTime.UtcNow;
        var ids = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);

        Assert.Equal(oldIds, ids);
        await WaitForRefreshAsync();
        var after = DateTime.UtcNow;
        var snapshot = GetSnapshot();
        Assert.True(snapshot.HasComplete);
        Assert.Equal(oldIds, snapshot.Ids);
        Assert.InRange(snapshot.RetryAfterUtc, before.AddMinutes(14), after.AddMinutes(16));
        Assert.Equal(5, handler.Requests.Count);

        var again = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);
        Assert.Equal(oldIds, again);
        Assert.Equal(5, handler.Requests.Count);
    }

    [Fact]
    public async Task GetIds_PartialWithoutCompleteSnapshotIsServedForFifteenMinutes()
    {
        ResetTrendingState();
        var handler = new FakeHandler((req, page) =>
        {
            if (!req.RequestUri!.AbsolutePath.EndsWith("/trending/all/day", StringComparison.Ordinal))
            {
                return Json("{\"total_pages\":1,\"results\":[]}");
            }

            return page == 1
                ? Json("{\"total_pages\":5,\"results\":[{\"id\":1,\"media_type\":\"movie\"}]}")
                : new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        });
        var factory = new FakeFactory(handler);
        var library = CreateEmptyLibrary();
        var before = DateTime.UtcNow;
        var ids = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);
        var after = DateTime.UtcNow;

        Assert.Empty(ids);
        var snapshot = GetSnapshot();
        Assert.False(snapshot.HasComplete);
        Assert.InRange(snapshot.ExpiresUtc, before.AddMinutes(14), after.AddMinutes(16));
        Assert.InRange(snapshot.RetryAfterUtc, before.AddMinutes(14), after.AddMinutes(16));
        Assert.Equal(5, handler.Requests.Count);

        var again = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);
        Assert.Empty(again);
        Assert.Equal(5, handler.Requests.Count);
    }

    [Fact]
    public async Task GetIds_CallerCancellationDoesNotAbortSharedRefresh()
    {
        ResetTrendingState();
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new FakeHandler(async (_, _, ct) =>
        {
            entered.TrySetResult();
            await release.Task.WaitAsync(ct);
            return Json("{\"total_pages\":1,\"results\":[]}");
        });
        var factory = new FakeFactory(handler);
        var library = CreateEmptyLibrary();
        using var cts = new CancellationTokenSource();
        var first = TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, cts.Token);
        await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
        cts.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first);

        release.SetResult();
        var ids = await TrendingService.GetIdsAsync(library, factory, NullLogger.Instance, Key, CancellationToken.None);

        Assert.Empty(ids);
        Assert.True(GetSnapshot().HasComplete);
        Assert.Equal(4, handler.Requests.Count);
    }

    private static void ResetTrendingState()
    {
        SetSnapshot(Array.Empty<string>(), false, DateTime.MinValue, DateTime.MinValue);
        typeof(TrendingService)
            .GetField("_refreshTask", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!
            .SetValue(null, null);
    }

    private static void SetSnapshot(string[] ids, bool hasComplete, DateTime expiresUtc, DateTime retryAfterUtc)
    {
        var field = typeof(TrendingService)
            .GetField("_snapshot", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!;
        var snapshot = Activator.CreateInstance(
            field.FieldType,
            System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.NonPublic,
            null,
            new object[] { ids, hasComplete, expiresUtc, retryAfterUtc },
            null)!;
        field.SetValue(null, snapshot);
    }

    private static (string[] Ids, bool HasComplete, DateTime ExpiresUtc, DateTime RetryAfterUtc) GetSnapshot()
    {
        var field = typeof(TrendingService)
            .GetField("_snapshot", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!;
        var snapshot = field.GetValue(null)!;
        var type = snapshot.GetType();
        return (
            (string[])type.GetProperty("Ids")!.GetValue(snapshot)!,
            (bool)type.GetProperty("HasComplete")!.GetValue(snapshot)!,
            (DateTime)type.GetProperty("ExpiresUtc")!.GetValue(snapshot)!,
            (DateTime)type.GetProperty("RetryAfterUtc")!.GetValue(snapshot)!);
    }

    private static async Task WaitForRefreshAsync()
    {
        var field = typeof(TrendingService)
            .GetField("_refreshTask", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!;
        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (DateTime.UtcNow < deadline)
        {
            if (field.GetValue(null) is Task { IsCompleted: true })
            {
                return;
            }

            await Task.Delay(10);
        }

        throw new TimeoutException("Trending refresh did not complete in time.");
    }

    private static ILibraryManager CreateEmptyLibrary()
        => System.Reflection.DispatchProxy.Create<ILibraryManager, EmptyLibraryProxy>();

    public class EmptyLibraryProxy : System.Reflection.DispatchProxy
    {
        protected override object? Invoke(System.Reflection.MethodInfo? targetMethod, object?[]? args)
        {
            if (targetMethod?.Name == nameof(ILibraryManager.GetItemList))
            {
                return new List<MediaBrowser.Controller.Entities.BaseItem>();
            }

            var returnType = targetMethod?.ReturnType;
            if (returnType is null || returnType == typeof(void))
            {
                return null;
            }

            if (returnType == typeof(Task))
            {
                return Task.CompletedTask;
            }

            return returnType.IsValueType ? Activator.CreateInstance(returnType) : null;
        }
    }

    private static HttpResponseMessage Json(string json)
        => new(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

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
        private readonly Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> _responder;
        private readonly object _gate = new();
        private readonly List<Uri> _requests = new();

        public FakeHandler(Func<HttpRequestMessage, int, HttpResponseMessage> responder)
            : this((request, page, _) => Task.FromResult(responder(request, page)))
        {
        }

        public FakeHandler(Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> responder)
        {
            _responder = responder;
        }

        public List<Uri> Requests
        {
            get
            {
                lock (_gate)
                {
                    return new List<Uri>(_requests);
                }
            }
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var uri = request.RequestUri!;
            lock (_gate)
            {
                _requests.Add(uri);
            }

            var query = uri.Query;
            var marker = "page=";
            var index = query.IndexOf(marker, StringComparison.Ordinal);
            var page = index >= 0
                ? int.Parse(query[(index + marker.Length)..].Split('&')[0], CultureInfo.InvariantCulture)
                : 1;
            return _responder(request, page, cancellationToken);
        }
    }
}

public class ControllerHardeningTests
{
    [Fact]
    public void GetFont_AllowsCrossOriginAndOnlyImmutableWhenVersioned()
    {
        var controller = new JellyflixController(null!, null!, NullLogger<JellyflixController>.Instance);
        var context = new DefaultHttpContext();
        controller.ControllerContext = new ControllerContext { HttpContext = context };
        var result = controller.GetFont();
        Assert.IsType<FileStreamResult>(result);
        Assert.Equal("*", context.Response.Headers.AccessControlAllowOrigin.ToString());
        Assert.Equal("no-cache", context.Response.Headers.CacheControl.ToString());

        var versionedController = new JellyflixController(null!, null!, NullLogger<JellyflixController>.Instance);
        var versionedContext = new DefaultHttpContext();
        versionedContext.Request.QueryString = new QueryString("?v=abc");
        versionedController.ControllerContext = new ControllerContext { HttpContext = versionedContext };
        var versionedResult = versionedController.GetFont();
        Assert.IsType<FileStreamResult>(versionedResult);
        Assert.Equal("*", versionedContext.Response.Headers.AccessControlAllowOrigin.ToString());
        Assert.Contains("immutable", versionedContext.Response.Headers.CacheControl.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public void Shuffle_ReturnsOnlyPoolItemsWithRequestedSize()
    {
        var pool = Enumerable.Range(0, 100).Select(i => i.ToString(CultureInfo.InvariantCulture)).ToArray();
        var result = PosterWallService.Shuffle(pool, 40);
        Assert.Equal(40, result.Length);
        Assert.Equal(40, result.Distinct().Count());
        Assert.All(result, id => Assert.Contains(id, pool));

        var small = new[] { "a", "b" };
        var shuffledSmall = PosterWallService.Shuffle(small, 40);
        Assert.Equal(2, shuffledSmall.Length);
        Assert.Equal(small.OrderBy(x => x), shuffledSmall.OrderBy(x => x));
        Assert.Empty(PosterWallService.Shuffle(Array.Empty<string>(), 40));
    }
}

public class DelegateLibraryProxy : DispatchProxy
{
    public Func<List<MediaBrowser.Controller.Entities.BaseItem>>? OnGetItemList { get; set; }

    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
    {
        if (targetMethod?.Name == nameof(ILibraryManager.GetItemList))
        {
            return OnGetItemList?.Invoke() ?? new List<MediaBrowser.Controller.Entities.BaseItem>();
        }

        var returnType = targetMethod?.ReturnType;
        if (returnType is null || returnType == typeof(void))
        {
            return null;
        }

        if (returnType == typeof(Task))
        {
            return Task.CompletedTask;
        }

        return returnType.IsValueType ? Activator.CreateInstance(returnType) : null;
    }
}

[Collection("PluginStatics")]
public class AuditControllerTests
{
    [Fact]
    public async Task GetLoginBackdrops_ReturnsEmptyWhenPluginDisabled()
    {
        using var plugin = new PluginScope(c =>
        {
            c.Enabled = false;
            c.LoginBackground = "PosterWall";
            c.PosterWallLibraryIds = Guid.NewGuid().ToString("D");
        });
        var library = DispatchProxy.Create<ILibraryManager, DelegateLibraryProxy>();
        ((DelegateLibraryProxy)(object)library).OnGetItemList = () => throw new InvalidOperationException("library query must not run");
        var controller = new JellyflixController(library, null!, NullLogger<JellyflixController>.Instance);
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };

        var result = await controller.GetLoginBackdrops(CancellationToken.None);

        Assert.NotNull(result.Value);
        Assert.Empty(result.Value!);
        Assert.Equal("no-store", controller.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task GetBrandLogo_UsesRevalidatingCacheControlAndConditionalRequests()
    {
        using var plugin = new PluginScope(c => c.BrandLogoUrl = "https://example.com/logo.png");
        var snapshotType = typeof(JellyflixController).GetNestedType("LogoSnapshot", BindingFlags.NonPublic)!;
        var constructor = snapshotType
            .GetConstructors(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)
            .Single(c => c.GetParameters().Length == 6);
        var png = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00 };
        var snapshot = constructor.Invoke(new object[]
        {
            "https://example.com/logo.png",
            png,
            "image/png",
            "\"etag1\"",
            DateTime.UtcNow,
            DateTime.MinValue
        });
        var field = typeof(JellyflixController).GetField("_logo", BindingFlags.NonPublic | BindingFlags.Static)!;
        var previous = field.GetValue(null);
        field.SetValue(null, snapshot);
        try
        {
            var library = DispatchProxy.Create<ILibraryManager, DelegateLibraryProxy>();
            var controller = new JellyflixController(library, null!, NullLogger<JellyflixController>.Instance);
            controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };

            var result = await controller.GetBrandLogo(CancellationToken.None);

            Assert.Equal("no-cache", controller.Response.Headers.CacheControl.ToString());
            Assert.Equal("\"etag1\"", controller.Response.Headers.ETag.ToString());
            var file = Assert.IsType<FileContentResult>(result);
            Assert.Equal(png, file.FileContents);

            var secondContext = new DefaultHttpContext();
            secondContext.Request.Headers.IfNoneMatch = "\"etag1\"";
            controller.ControllerContext = new ControllerContext { HttpContext = secondContext };
            var second = await controller.GetBrandLogo(CancellationToken.None);
            var notModified = Assert.IsType<StatusCodeResult>(second);
            Assert.Equal(StatusCodes.Status304NotModified, notModified.StatusCode);
            Assert.Equal("no-cache", secondContext.Response.Headers.CacheControl.ToString());
        }
        finally
        {
            field.SetValue(null, previous);
        }
    }

    [Fact]
    public async Task PosterWall_CancelledCallerDoesNotAllowConcurrentBuilds()
    {
        ResetPosterWallState();
        var entered = new ManualResetEventSlim(false);
        var release = new ManualResetEventSlim(false);
        var builds = 0;
        var concurrent = 0;
        var maxConcurrent = 0;
        var library = DispatchProxy.Create<ILibraryManager, DelegateLibraryProxy>();
        ((DelegateLibraryProxy)(object)library).OnGetItemList = () =>
        {
            Interlocked.Increment(ref builds);
            var current = Interlocked.Increment(ref concurrent);
            int observed;
            do
            {
                observed = Volatile.Read(ref maxConcurrent);
                if (current <= observed)
                {
                    break;
                }
            }
            while (Interlocked.CompareExchange(ref maxConcurrent, current, observed) != observed);
            entered.Set();
            release.Wait(TimeSpan.FromSeconds(5));
            Interlocked.Decrement(ref concurrent);
            return new List<MediaBrowser.Controller.Entities.BaseItem>();
        };
        var allowed = new[] { Guid.NewGuid() };
        try
        {
            using var cts = new CancellationTokenSource();
            var first = PosterWallService.GetShuffledAsync(library, allowed, cts.Token);
            Assert.True(entered.Wait(TimeSpan.FromSeconds(5)));
            cts.Cancel();
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first);

            var second = PosterWallService.GetShuffledAsync(library, allowed, CancellationToken.None);
            await Task.Delay(50);
            Assert.Equal(1, Volatile.Read(ref builds));
            Assert.Equal(1, Volatile.Read(ref concurrent));

            release.Set();
            var result = await second.WaitAsync(TimeSpan.FromSeconds(5));
            Assert.Empty(result);
            Assert.Equal(1, Volatile.Read(ref builds));
            Assert.Equal(1, Volatile.Read(ref maxConcurrent));
        }
        finally
        {
            release.Set();
            ResetPosterWallState();
        }
    }

    private static void ResetPosterWallState()
    {
        var type = typeof(PosterWallService);
        type.GetField("_pool", BindingFlags.NonPublic | BindingFlags.Static)!.SetValue(null, null);
        type.GetField("_buildTask", BindingFlags.NonPublic | BindingFlags.Static)!.SetValue(null, null);
    }
}
