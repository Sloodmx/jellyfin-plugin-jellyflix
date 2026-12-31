using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class TmdbOverviewServiceTests
{
    private const string Key = "0123456789abcdef0123456789abcdef";

    private sealed class Tmdb(HttpStatusCode status, string json) : HttpMessageHandler, IHttpClientFactory
    {
        public ConcurrentQueue<Uri> Requests { get; } = new();

        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Enqueue(request.RequestUri!);
            return Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
        }
    }

    private static string Details(string original, string overview, params (string Language, string Country, string Overview)[] texts)
        => JsonSerializer.Serialize(new
        {
            original_language = original,
            overview,
            translations = new
            {
                translations = texts.Select(t => new { iso_639_1 = t.Language, iso_3166_1 = t.Country, data = new { overview = t.Overview } })
            }
        });

    private static string Pick(string language, string json)
    {
        using var doc = JsonDocument.Parse(json);
        return TmdbOverviewService.Pick(doc.RootElement, language);
    }

    [Fact]
    public void Pick_FollowsTheLanguages()
    {
        var all = Details("ja", "root", ("ja", "JP", "japonais"), ("en", "GB", "british"), ("en", "US", "english"), ("fr", "BE", "belge"), ("fr", "FR", "france"), ("fr", "CA", "québec"));
        Assert.Equal("québec", Pick("fr-CA", all));
        Assert.Equal("france", Pick("fr", all));
        Assert.Equal("france", Pick("fr-CH", all));
        Assert.Equal("english", Pick("de", all));

        Assert.Equal("belge", Pick("fr-CA", Details("ja", string.Empty, ("fr", "CA", "  "), ("fr", "BE", "belge"), ("en", "US", "english"))));
        Assert.Equal("english", Pick("fr-CA", Details("ja", string.Empty, ("fr", "FR", string.Empty), ("ja", "JP", "japonais"), ("en", "US", "english"))));
        Assert.Equal("japonais", Pick("fr-CA", Details("ja", string.Empty, ("ko", "KR", "coréen"), ("ja", "JP", "japonais"))));
    }

    [Fact]
    public void Pick_CopesWithMissingParts()
    {
        Assert.Equal("root", Pick("fr", "{\"overview\":\" root \"}"));
        Assert.Equal(string.Empty, Pick("fr", "{\"overview\":null,\"translations\":{\"translations\":[1,{\"iso_639_1\":\"fr\"},{\"data\":null}]}}"));
        Assert.Equal(string.Empty, Pick("fr", "{\"translations\":[]}"));
    }

    [Fact]
    public async Task GetAsync_AsksOnceAlsoWhenThereIsNoSummary()
    {
        var tmdb = new Tmdb(HttpStatusCode.OK, Details("en", string.Empty));
        Assert.Equal(string.Empty, await TmdbOverviewService.GetAsync(tmdb, Key, "tv", 7001, "fr-CA", CancellationToken.None));
        Assert.Equal(string.Empty, await TmdbOverviewService.GetAsync(tmdb, Key, "tv", 7001, "fr-ca", CancellationToken.None));
        var url = Assert.Single(tmdb.Requests);
        Assert.Equal("/3/tv/7001", url.AbsolutePath);
        Assert.Contains("append_to_response=translations", url.Query, StringComparison.Ordinal);

        // The movie with the same number is another title.
        await TmdbOverviewService.GetAsync(tmdb, Key, "movie", 7001, "fr-CA", CancellationToken.None);
        Assert.Equal(2, tmdb.Requests.Count);
    }

    [Fact]
    public async Task GetAsync_TellsAFailureFromAnUnknownTitle()
    {
        Assert.Equal(string.Empty, await TmdbOverviewService.GetAsync(new Tmdb(HttpStatusCode.NotFound, "{}"), Key, "movie", 7002, "fr", CancellationToken.None));
        Assert.Null(await TmdbOverviewService.GetAsync(new Tmdb(HttpStatusCode.TooManyRequests, "{}"), Key, "movie", 7003, "fr", CancellationToken.None));
        Assert.Null(await TmdbOverviewService.GetAsync(new Tmdb(HttpStatusCode.OK, "<html>"), Key, "movie", 7004, "fr", CancellationToken.None));
    }

    [Fact]
    public async Task Endpoint_IsForSignedInUsersAndChecksItsInput()
    {
        Assert.NotEmpty(typeof(JellyflixOverviewController).GetCustomAttributes(typeof(AuthorizeAttribute), true));
        var controller = new JellyflixOverviewController(new Tmdb(HttpStatusCode.OK, "{}"), null!);
        Assert.IsType<BadRequestResult>((await controller.Get("person", 1, "fr", CancellationToken.None)).Result);
        Assert.IsType<BadRequestResult>((await controller.Get("tv", 0, "fr", CancellationToken.None)).Result);
        Assert.Equal("fr-CA", JellyflixOverviewController.LanguageOr("fr-CA", "en"));
        Assert.Equal("de", JellyflixOverviewController.LanguageOr("fr&x=1", "de"));
        Assert.Equal("en", JellyflixOverviewController.LanguageOr(null, string.Empty));
    }
}
