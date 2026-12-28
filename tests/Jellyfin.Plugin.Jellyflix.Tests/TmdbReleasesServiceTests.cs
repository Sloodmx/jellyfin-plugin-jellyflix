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
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class TmdbReleasesServiceTests
{
    private const string Key = "0123456789abcdef0123456789abcdef";
    private static readonly DateTime Monday = new(2026, 12, 28);

    private sealed class Tmdb(Func<Uri, string?> answer) : HttpMessageHandler, IHttpClientFactory
    {
        public ConcurrentQueue<Uri> Requests { get; } = new();

        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Enqueue(request.RequestUri!);
            var json = answer(request.RequestUri!);
            return Task.FromResult(json is null
                ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
                : new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
        }
    }

    private static string Dates(params (string Country, int Type, string Date)[] releases)
        => JsonSerializer.Serialize(new
        {
            results = releases.GroupBy(r => r.Country).Select(g => new
            {
                iso_3166_1 = g.Key,
                release_dates = g.Select(r => new { type = r.Type, release_date = r.Date + "T00:00:00.000Z" })
            })
        });

    private static (string Date, bool Home)[] Pick(string region, params (string Country, int Type, string Date)[] releases)
    {
        using var doc = JsonDocument.Parse(Dates(releases));
        return TmdbReleasesService.PickReleases(doc.RootElement, region, Monday, 7).ToArray();
    }

    [Fact]
    public void PickReleases_KeepsTheRegionAndTheWeek()
    {
        Assert.Equal([("2026-12-30", false)], Pick("FR", ("FR", 3, "2026-12-30"), ("US", 3, "2026-12-29")));
        Assert.Empty(Pick("FR", ("US", 3, "2026-12-29")));
        Assert.Equal([("2026-12-29", false)], Pick("CA", ("US", 3, "2026-12-29")));
        Assert.Empty(Pick("US", ("US", 3, "2027-01-04"), ("US", 1, "2026-12-29")));
        Assert.Equal([("2026-12-28", false), ("2027-01-03", true)], Pick("US", ("US", 3, "2026-12-28"), ("US", 4, "2027-01-03")));
    }

    [Fact]
    public void PickReleases_PrefersDigitalToDiscs()
    {
        // Out digitally months ago: the disc is not news.
        Assert.Empty(Pick("US", ("US", 4, "2026-10-01"), ("US", 5, "2026-12-29")));
        Assert.Empty(Pick("FR", ("US", 4, "2026-10-01"), ("FR", 5, "2026-12-29")));
        Assert.Equal([("2026-12-29", true)], Pick("US", ("US", 5, "2026-12-29")));
        Assert.Equal([("2026-12-29", true)], Pick("FR", ("US", 4, "2026-12-29")));
    }

    [Fact]
    public async Task GetAsync_ReadsMoviesAndShowsOnceAndRemembersPosters()
    {
        var tmdb = new Tmdb(url => url.AbsolutePath switch
        {
            "/3/discover/movie" => "{\"results\":[{\"id\":7,\"title\":\"Film\",\"poster_path\":\"/film.jpg\",\"popularity\":9},{\"id\":8,\"title\":\"Bad poster\",\"poster_path\":\"/../x.jpg\",\"popularity\":90},{\"id\":10,\"title\":\"Obscure\",\"poster_path\":\"/obscure.jpg\",\"popularity\":2.1}]}",
            "/3/discover/tv" => "{\"results\":[{\"id\":9,\"name\":\"Show\",\"poster_path\":\"/show.jpg\",\"popularity\":60},{\"id\":11,\"name\":\"Obscure show\",\"poster_path\":\"/o.jpg\",\"popularity\":9}]}",
            _ => Dates(("CA", 3, "2026-12-30"))
        });

        var releases = await TmdbReleasesService.GetAsync(tmdb, Key, Monday, 7, "ca", "fr", CancellationToken.None);
        Assert.Equal("7", Assert.Single(releases.Movies).TmdbId);
        Assert.Equal("2026-12-30", releases.Movies[0].Date);
        Assert.Equal("Show", Assert.Single(releases.Shows).Title);
        Assert.True(TmdbReleasesService.IsKnownPoster("film.jpg"));
        Assert.False(TmdbReleasesService.IsKnownPoster("other.jpg"));
        Assert.False(TmdbReleasesService.IsKnownPoster(null));

        var count = tmdb.Requests.Count;
        await TmdbReleasesService.GetAsync(tmdb, Key, Monday, 7, "CA", "fr", CancellationToken.None);
        Assert.Equal(count, tmdb.Requests.Count);
        Assert.DoesNotContain(tmdb.Requests, u => u.AbsolutePath.Contains("discover", StringComparison.Ordinal) && !u.Query.Contains("include_adult=false", StringComparison.Ordinal));
    }

    [Fact]
    public async Task GetAsync_IsEmptyWhenTmdbFails()
    {
        var releases = await TmdbReleasesService.GetAsync(new Tmdb(_ => null), Key, Monday, 6, "CA", "fr", CancellationToken.None);
        Assert.Empty(releases.Movies);
        Assert.Empty(releases.Shows);
    }

    [Fact]
    public async Task GetTitleAsync_ReadsARequestedMovieOnceHoweverObscure()
    {
        var tmdb = new Tmdb(url => url.AbsolutePath == "/3/movie/501"
            ? "{\"title\":\"Requested\",\"popularity\":0.1,\"poster_path\":\"/requested.jpg\",\"release_dates\":" + Dates(("US", 4, "2026-12-31")) + "}"
            : null);

        for (var i = 0; i < 2; i++)
        {
            var title = await TmdbReleasesService.GetTitleAsync(tmdb, Key, "501", true, "CA", "fr");
            var release = Assert.Single(TmdbReleasesService.ReleasesOf(title!, "CA", Monday, 7));
            Assert.Equal(("Requested", "2026-12-31", true), (release.Title, release.Date, release.Home));
            Assert.Empty(TmdbReleasesService.ReleasesOf(title!, "CA", Monday.AddDays(7), 7));
        }

        Assert.Single(tmdb.Requests);
        Assert.Null(await TmdbReleasesService.GetTitleAsync(tmdb, Key, "502", false, "CA", "fr"));
    }
}
