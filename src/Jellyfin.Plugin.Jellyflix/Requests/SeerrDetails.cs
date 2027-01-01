using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// What Seerr knows of a title, for its page.
/// </summary>
public sealed record SeerrDetails
{
    /// <summary>Gets a value indicating whether it is a series.</summary>
    public bool IsSeries { get; init; }

    /// <summary>Gets the TMDb id.</summary>
    public int TmdbId { get; init; }

    /// <summary>Gets the name.</summary>
    public string Name { get; init; } = string.Empty;

    /// <summary>Gets the summary.</summary>
    public string Overview { get; init; } = string.Empty;

    /// <summary>Gets the TMDb path of the poster.</summary>
    public string Poster { get; init; } = string.Empty;

    /// <summary>Gets the TMDb path of the wide picture.</summary>
    public string Backdrop { get; init; } = string.Empty;

    /// <summary>Gets the first release.</summary>
    public DateTime? Date { get; init; }

    /// <summary>Gets the first day the title can be found: digital or disc for a movie.</summary>
    public DateTime? Release { get; init; }

    /// <summary>Gets the rating out of ten.</summary>
    public float? Rating { get; init; }

    /// <summary>Gets the length, in minutes.</summary>
    public int? Minutes { get; init; }

    /// <summary>Gets the number of seasons.</summary>
    public int Seasons { get; init; }

    /// <summary>Gets the genres.</summary>
    public IReadOnlyList<string> Genres { get; init; } = [];

    /// <summary>Gets the age rating.</summary>
    public string Certification { get; init; } = string.Empty;

    /// <summary>Gets the actors.</summary>
    public IReadOnlyList<Person> Cast { get; init; } = [];

    /// <summary>Gets the directors, or the creators of a series.</summary>
    public IReadOnlyList<Person> Makers { get; init; } = [];

    /// <summary>Gets how far its request is, null when nobody asked.</summary>
    public RequestState? State { get; init; }

    /// <summary>
    /// Reads the details of a title.
    /// </summary>
    /// <param name="root">Seerr's answer.</param>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="country">Country of the age rating and of the releases, such as CA.</param>
    /// <param name="now">Current time, UTC.</param>
    /// <returns>The details.</returns>
    internal static SeerrDetails Parse(JsonElement root, bool isSeries, string? country, DateTime now)
    {
        var date = Day(root, isSeries ? "firstAirDate" : "releaseDate");
        var releases = isSeries ? [] : ReadReleases(root, country);
        var home = releases.Where(r => r.Type is 4 or 5 or 6).Select(r => (DateTime?)r.Date).Min();
        var release = isSeries ? date : home ?? (date > now ? date : null);
        var media = root.TryGetProperty("mediaInfo", out var info) ? info : default;
        var (request, is4k) = ReadRequest(media);
        var credits = root.TryGetProperty("credits", out var all) ? all : default;
        var minutes = isSeries ? List(root, "episodeRunTime").Select(m => m.TryGetNumber(out var n) ? n : 0).FirstOrDefault() : Number(root, "runtime");
        return new SeerrDetails
        {
            IsSeries = isSeries,
            TmdbId = Number(root, "id"),
            Name = Text(root, isSeries ? "name" : "title"),
            Overview = Text(root, "overview"),
            Poster = Text(root, "posterPath"),
            Backdrop = Text(root, "backdropPath"),
            Date = date,
            Release = release,
            Rating = root.TryGetProperty("voteAverage", out var vote) && vote.ValueKind == JsonValueKind.Number && vote.TryGetSingle(out var rating) && rating > 0 ? MathF.Round(rating, 1) : null,
            Minutes = minutes > 0 ? minutes : null,
            Seasons = isSeries ? Number(root, "numberOfSeasons") : 0,
            Genres = List(root, "genres").Select(g => Text(g, "name")).Where(g => g.Length > 0).ToList(),
            Certification = ReadCertification(root, isSeries, country, releases),
            Cast = People(List(credits, "cast"), "character").Take(20).ToList(),
            Makers = (isSeries ? People(List(root, "createdBy"), null) : People(List(credits, "crew").Where(c => Text(c, "job") == "Director"), null)).Take(5).ToList(),
            State = RequestState.Read(request, media, release, now, is4k)
        };
    }

    // The last one counts: a declined title can be requested again.
    private static (int? Status, bool Is4k) ReadRequest(JsonElement media)
        => List(media, "requests")
            .Select(r => (Id: Number(r, "id"), Status: (int?)Number(r, "status"), Is4k: r.TryGetProperty("is4k", out var high) && high.ValueKind == JsonValueKind.True))
            .OrderBy(r => r.Status == 3)
            .ThenBy(r => r.Is4k)
            .ThenByDescending(r => r.Id)
            .Select(r => (r.Status, r.Is4k))
            .FirstOrDefault();

    private static List<(DateTime Date, int Type, string Certification)> ReadReleases(JsonElement root, string? country)
    {
        var countries = List(root.TryGetProperty("releases", out var releases) ? releases : default, "results").ToList();
        var mine = Pick(countries, country);
        return List(mine, "release_dates")
            .Select(r => (Date: Day(r, "release_date"), Type: Number(r, "type"), Certification: Text(r, "certification")))
            .Where(r => r.Date is not null)
            .Select(r => (r.Date!.Value, r.Type, r.Certification))
            .ToList();
    }

    private static string ReadCertification(JsonElement root, bool isSeries, string? country, List<(DateTime Date, int Type, string Certification)> releases)
        => isSeries
            ? Text(Pick(List(root.TryGetProperty("contentRatings", out var ratings) ? ratings : default, "results").ToList(), country), "rating")
            : releases.Select(r => r.Certification).FirstOrDefault(c => c.Length > 0) ?? string.Empty;

    private static JsonElement Pick(List<JsonElement> countries, string? country)
    {
        var mine = countries.FirstOrDefault(c => string.Equals(Text(c, "iso_3166_1"), country, StringComparison.OrdinalIgnoreCase));
        return mine.ValueKind == JsonValueKind.Object ? mine : countries.FirstOrDefault(c => Text(c, "iso_3166_1") == "US");
    }

    private static IEnumerable<Person> People(IEnumerable<JsonElement> people, string? role)
        => people.Select(p => new Person(Number(p, "id"), Text(p, "name"), role is null ? string.Empty : Text(p, role), Text(p, "profilePath")))
            .Where(p => p.Id > 0 && p.Name.Length > 0)
            .DistinctBy(p => p.Id);

    private static IEnumerable<JsonElement> List(JsonElement item, string name)
        => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Array ? value.EnumerateArray() : [];

    private static int Number(JsonElement item, string name)
        => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value) && value.TryGetNumber(out var number) ? number : 0;

    private static string Text(JsonElement item, string name)
        => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : string.Empty;

    private static DateTime? Day(JsonElement item, string name)
        => DateTime.TryParse(Text(item, name), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var day) ? day : null;

    /// <summary>Somebody of the cast or the crew.</summary>
    /// <param name="Id">TMDb id.</param>
    /// <param name="Name">Name.</param>
    /// <param name="Role">Character.</param>
    /// <param name="Photo">TMDb path of the photo.</param>
    public sealed record Person(int Id, string Name, string Role, string Photo);
}
