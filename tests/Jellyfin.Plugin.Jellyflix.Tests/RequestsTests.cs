using System.Linq;
using System.Net;
using System.Security.Claims;
using System.Text.Json;
using Jellyfin.Plugin.Jellyflix.Requests;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class RequestsTests
{
    [Theory]
    [InlineData("movies|movie|603", true, false, 603)]
    [InlineData("trending|tv|1396", true, true, 1396)]
    [InlineData("movies", false, false, 0)]
    [InlineData("movies|person|5", false, false, 0)]
    [InlineData("movies|movie|-5", false, false, 0)]
    [InlineData("movies|movie|603|1", false, false, 0)]
    [InlineData(null, false, false, 0)]
    public void TryParseId_OnlyReadsTitles(string? id, bool expected, bool isSeries, int tmdbId)
    {
        Assert.Equal(expected, RequestsChannel.TryParseId(id, out var series, out var tmdb));
        if (expected)
        {
            Assert.Equal((isSeries, tmdbId), (series, tmdb));
        }
    }

    [Theory]
    [InlineData("", "en,ko,cn,fr,")]
    [InlineData("fr,en", "en,fr")]
    [InlineData("zh", "cn")]
    public void FilterLanguages_KeepsTheChosenOnes(string languages, string expected)
    {
        using var json = System.Text.Json.JsonDocument.Parse("""
            {"results":[
              {"id":1,"mediaType":"movie","title":"A","posterPath":"/a.jpg","originalLanguage":"en"},
              {"id":2,"mediaType":"tv","name":"B","posterPath":"/b.jpg","originalLanguage":"ko"},
              {"id":3,"mediaType":"movie","title":"C","posterPath":"/c.jpg","originalLanguage":"cn"},
              {"id":4,"mediaType":"tv","name":"D","posterPath":"/d.jpg","originalLanguage":"fr"},
              {"id":5,"mediaType":"movie","title":"E","posterPath":"/e.jpg"}]}
            """);
        Assert.Equal(expected, string.Join(',', RequestsChannel.FilterLanguages(SeerrClient.Parse(json.RootElement), languages).Select(t => t.Language)));
    }

    [Fact]
    public void TitleKey_IsTheSameInEveryList()
    {
        Assert.Equal("|movie|603", RequestsChannel.GetTitleKey("movies|movie|603"));
        Assert.Equal(RequestsChannel.GetTitleKey("movies|movie|603"), RequestsChannel.GetTitleKey("trending|movie|603"));
    }

    [Theory]
    [InlineData(HttpStatusCode.Created, SeerrClient.Outcome.Sent)]
    [InlineData(HttpStatusCode.Accepted, SeerrClient.Outcome.AlreadyRequested)]
    [InlineData(HttpStatusCode.Conflict, SeerrClient.Outcome.AlreadyRequested)]
    [InlineData(HttpStatusCode.Forbidden, SeerrClient.Outcome.Refused)]
    [InlineData(HttpStatusCode.InternalServerError, SeerrClient.Outcome.Failed)]
    public void ToOutcome_ReadsTheStatus(HttpStatusCode status, SeerrClient.Outcome expected)
        => Assert.Equal(expected, SeerrClient.ToOutcome(status));

    [Fact]
    public void Parse_LeavesOutWhatCannotBeRequested()
    {
        using var json = JsonDocument.Parse("""
            {"results":[
              {"id":1,"mediaType":"movie","title":"Kept","posterPath":"/a.jpg","releaseDate":"1999-10-15","voteAverage":8.43,"overview":"Text"},
              {"id":2,"mediaType":"movie","title":"In the library","posterPath":"/a.jpg","mediaInfo":{"status":5}},
              {"id":3,"mediaType":"movie","title":"Requested","posterPath":"/a.jpg","mediaInfo":{"status":2}},
              {"id":4,"mediaType":"tv","name":"Deleted","posterPath":"/a.jpg","firstAirDate":"","mediaInfo":{"status":7}},
              {"id":5,"mediaType":"movie","title":"No poster","posterPath":null},
              {"id":6,"mediaType":"person","name":"Somebody","posterPath":"/a.jpg"}
            ]}
            """);

        var titles = SeerrClient.Parse(json.RootElement).ToList();

        Assert.Equal(["Kept", "Deleted"], titles.Select(t => t.Name));
        Assert.Equal((1999, 8.4f), (titles[0].Date!.Value.Year, titles[0].Rating!.Value));
        Assert.True(titles[1].IsSeries);
        Assert.Null(titles[1].Date);
    }

    [Fact]
    public void Parse_KeepsRequestedTitlesInTheSearch()
    {
        using var json = JsonDocument.Parse("""
            {"results":[
              {"id":1,"mediaType":"movie","title":"New","posterPath":"/a.jpg"},
              {"id":2,"mediaType":"movie","title":"Pending","posterPath":"/a.jpg","mediaInfo":{"status":2}},
              {"id":3,"mediaType":"movie","title":"Processing","posterPath":"/a.jpg","mediaInfo":{"status":3}},
              {"id":4,"mediaType":"movie","title":"Partly there","posterPath":"/a.jpg","mediaInfo":{"status":4}},
              {"id":5,"mediaType":"movie","title":"There","posterPath":"/a.jpg","mediaInfo":{"status":5}},
              {"id":6,"mediaType":"movie","title":"Blocked","posterPath":"/a.jpg","mediaInfo":{"status":6}}
            ]}
            """);

        Assert.Equal(
            [("New", false), ("Pending", true), ("Processing", true)],
            SeerrClient.Parse(json.RootElement, true).Select(t => (t.Name, t.IsRequested)));
    }

    [Fact]
    public void Css_NamesTheButtonInBothLanguages()
    {
        Assert.Contains("content:\"Demander\"", RequestsCss.Build(true), System.StringComparison.Ordinal);
        Assert.Contains("content:\"Request\"", RequestsCss.Build(false), System.StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("[]")]
    [InlineData("""{"results":null}""")]
    public void Parse_AcceptsAnythingElse(string text)
    {
        using var json = JsonDocument.Parse(text);
        Assert.Empty(SeerrClient.Parse(json.RootElement));
    }

    [Theory]
    [InlineData("Jellyfin for Tizen", true)]
    [InlineData("Jellyfin for WebOS", true)]
    [InlineData("Jellyfin Android TV", true)]
    [InlineData("Jellyfin Web", false)]
    [InlineData(null, false)]
    public void IsTvApp_ReadsTheClient(string? client, bool expected)
    {
        var claims = client is null ? [] : new[] { new Claim("Jellyfin-Client", client) };
        Assert.Equal(expected, RequestsFilter.IsTvApp(new ClaimsPrincipal(new ClaimsIdentity(claims))));
    }
}
