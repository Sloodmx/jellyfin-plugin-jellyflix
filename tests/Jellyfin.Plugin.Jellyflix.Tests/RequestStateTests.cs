using System;
using System.Linq;
using System.Text.Json;
using Jellyfin.Plugin.Jellyflix.Requests;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class RequestStateTests
{
    private static readonly DateTime Now = new(2027, 1, 1, 12, 0, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData(1, 2, "pending")]
    [InlineData(2, 3, "searching")]
    [InlineData(3, 1, "declined")]
    [InlineData(4, 3, "failed")]
    [InlineData(2, 4, "partial")]
    [InlineData(5, 5, "available")]
    [InlineData(5, 4, "available")]
    [InlineData(5, 7, null)]
    [InlineData(2, 7, "searching")]
    [InlineData(null, 3, "searching")]
    [InlineData(null, 1, null)]
    public void Read_FollowsSeerr(int? request, int media, string? expected)
        => Assert.Equal(expected, Read(request, $$"""{"status":{{media}},"downloadStatus":[]}""")?.Status);

    [Fact]
    public void Read_Follows4kApart()
    {
        using var json = JsonDocument.Parse("""{"results":[{"id":1,"status":2,"is4k":true,"media":{"tmdbId":5,"status":5,"status4k":3,"downloadStatus":[],"downloadStatus4k":[{"title":"x","size":100,"sizeLeft":60}]}}]}""");
        Assert.Equal(40, Assert.Single(SeerrClient.ParseRequests(json.RootElement)).Read(null, Now)!.Progress);
        Assert.Equal("declined", Read(3, """{"status":3,"downloadStatus":[{"title":"x","size":100,"sizeLeft":60}]}""")!.Status);
    }

    [Theory]
    [InlineData("Le Parrain", "Le Parrain")]
    [InlineData("Le Seigneur des anneaux : La Communauté de l'anneau", "Le Seigneur des anneaux : La Communauté…")]
    public void Shorten_StopsAtAWord(string name, string expected) => Assert.Equal(expected, RequestTitles.Shorten(name));

    [Fact]
    public void Read_CountsASeasonPackOnce()
    {
        var state = Read(2, """{"status":3,"downloadStatus":[{"downloadId":"a","size":100,"sizeLeft":50,"timeLeft":"01:30:00"},{"downloadId":"a","size":100,"sizeLeft":50,"timeLeft":"01:30:00"},{"downloadId":"b","size":300,"sizeLeft":50,"timeLeft":"1.00:00:00"}]}""")!;
        Assert.Equal(("downloading", 75d, 1440), (state.Status, state.Progress, state.MinutesLeft));
    }

    [Fact]
    public void Read_UsesTheEndWhenThereIsNoTime()
    {
        var state = Read(2, """{"status":3,"downloadStatus":[{"title":"x","size":100,"sizeLeft":90,"timeLeft":null,"estimatedCompletionTime":"2027-01-01T12:20:00Z"}]}""")!;
        Assert.Equal(20, state.MinutesLeft);
        Assert.Equal("importing", Read(2, """{"status":3,"downloadStatus":[{"title":"x","size":100,"sizeLeft":0}]}""")!.Status);
        Assert.Null(Read(2, """{"status":3,"downloadStatus":[{"title":"x","size":0,"sizeLeft":0}]}""")!.Progress);
    }

    [Theory]
    [InlineData(12, "Téléchargement 55 % · encore 12 min", "55 % · encore 12 min")]
    [InlineData(130, "Téléchargement 55 % · encore 2 h 10", "55 % · encore 2 h 10")]
    [InlineData(4320, "Téléchargement 55 % · encore 3 j", "55 % · encore 3 j")]
    public void Describe_SaysTheTimeLeft(int minutes, string full, string brief)
    {
        var state = new RequestState(RequestState.Downloading, 55, minutes);
        Assert.Equal(full, state.Describe(true, Now));
        Assert.Equal(brief, state.Describe(true, Now, true));
    }

    [Fact]
    public void Describe_SaysWhenItComesOut()
    {
        using var json = JsonDocument.Parse("""{"status":3}""");
        var state = RequestState.Read(2, json.RootElement, new DateTime(2027, 3, 26, 0, 0, 0, DateTimeKind.Utc), Now)!;
        Assert.Equal("Sortie le 26 mars 2027", state.Describe(true, Now));
        Assert.Equal("Out Mar 26, 2027", state.Describe(false, Now));
    }

    [Fact]
    public void Details_WaitForTheDigitalRelease()
    {
        using var json = JsonDocument.Parse("""
            {"id":7,"title":"Film","overview":"Text","releaseDate":"2026-12-20","runtime":120,"voteAverage":7.26,"genres":[{"name":"Action"}],
             "credits":{"cast":[{"id":1,"name":"A","character":"B","profilePath":"/a.jpg"},{"id":1,"name":"A"},{"id":2,"name":""}],"crew":[{"id":3,"name":"D","job":"Director"},{"id":4,"name":"E","job":"Editor"}]},
             "releases":{"results":[{"iso_3166_1":"US","release_dates":[{"type":3,"certification":"PG","release_date":"2026-12-20T00:00:00.000Z"}]},{"iso_3166_1":"CA","release_dates":[{"type":4,"certification":"G","release_date":"2027-02-10T00:00:00.000Z"}]}]},
             "mediaInfo":{"status":3,"requests":[{"id":1,"status":3},{"id":2,"status":2}]}}
            """);
        var details = SeerrDetails.Parse(json.RootElement, false, "CA", Now);
        Assert.Equal(("unreleased", 120, "G", 7.3f), (details.State!.Status, details.Minutes, details.Certification, details.Rating));
        Assert.Equal(["A"], details.Cast.Select(p => p.Name));
        Assert.Equal(["D"], details.Makers.Select(p => p.Name));
        Assert.Null(SeerrDetails.Parse(JsonDocument.Parse("{}").RootElement, true, null, Now).State);
    }

    [Fact]
    public void People_KeepTheirIdInTheAddress()
    {
        Assert.True(RequestPages.TryGetPerson(RequestPages.GetPersonId(10297), out var id));
        Assert.Equal(10297, id);
        Assert.False(RequestPages.TryGetPerson(Guid.NewGuid(), out _));
    }

    [Fact]
    public void ParseRequests_SkipsWhatItCannotRead()
    {
        using var json = JsonDocument.Parse("""{"results":[{"id":1,"status":2,"type":"tv","createdAt":"2026-12-31T10:00:00.000Z","media":{"tmdbId":5,"mediaType":"tv","status":3}},{"id":2,"status":2,"media":null},{"id":3}]}""");
        var request = Assert.Single(SeerrClient.ParseRequests(json.RootElement));
        Assert.Equal((1, true, 5), (request.Id, request.IsSeries, request.TmdbId));
    }

    private static RequestState? Read(int? request, string media)
    {
        using var json = JsonDocument.Parse(media);
        return RequestState.Read(request, json.RootElement, null, Now);
    }
}
