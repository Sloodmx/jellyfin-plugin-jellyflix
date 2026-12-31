using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Jellyflix.TvHome;

/// <summary>
/// The holiday of the seasonal row. Same rules as <c>30-home-rows.js</c>.
/// </summary>
/// <param name="Key">Name of the holiday.</param>
/// <param name="From">First day, for a year.</param>
/// <param name="To">Last day, for a year.</param>
/// <param name="Tags">Metadata tags (TMDb keywords).</param>
/// <param name="Title">Names that are enough on their own.</param>
/// <param name="Genres">Genres that fill the row.</param>
internal sealed record TvSeason(string Key, Func<int, DateTime> From, Func<int, DateTime> To, string[] Tags, Regex? Title, string[] Genres)
{
    private static readonly TvSeason[] All =
    [
        new(
            "christmas",
            y => new DateTime(y, 12, 1),
            y => new DateTime(y, 12, 31),
            ["christmas", "xmas", "christmas eve", "christmas party", "christmas tree", "santa claus", "santa", "christmas spirit", "holiday season", "holiday", "north pole", "elf", "snowman", "noël", "saving christmas", "christmas wish", "letter to santa claus", "holiday comedy", "reindeer", "grinch"],
            Match("no[eë]l|christmas|xmas|santa|grinch|sapin|scrooge"),
            []),
        new(
            "valentine",
            y => new DateTime(y, 2, 1),
            y => new DateTime(y, 2, 14),
            ["valentine's day", "romantic comedy", "love at first sight", "romance", "true love", "saint valentin"],
            Match("valentin"),
            ["Romance"]),
        new(
            "easter",
            y => GetEaster(y).AddDays(-10),
            y => GetEaster(y).AddDays(1),
            ["easter", "easter bunny", "easter egg", "bunny", "rabbit", "pâques"],
            null,
            []),
        new(
            "summer",
            y => new DateTime(y, 7, 1),
            y => new DateTime(y, 8, 31),
            ["summer", "summer vacation", "summer camp", "beach", "road trip", "vacation", "surfing", "été"],
            null,
            []),
        new(
            "halloween",
            y => new DateTime(y, 10, 1),
            y => new DateTime(y, 10, 31),
            ["halloween", "haunted house", "ghost", "witch", "zombie", "vampire", "werewolf", "monster", "trick or treating", "pumpkin", "slasher", "possession"],
            Match("halloween"),
            ["Horror", "Horreur", "Horror Film", "Terror"])
    ];

    /// <summary>
    /// Gets the holiday of a day.
    /// </summary>
    /// <param name="day">The day.</param>
    /// <returns>The holiday, or null.</returns>
    internal static TvSeason? Get(DateTime day)
        => Array.Find(All, s => day.Date >= s.From(day.Year) && day.Date <= s.To(day.Year));

    /// <summary>
    /// Whether a title is about the holiday: its name says so, or two tags do.
    /// One is not enough, a single scene at Christmas gives it.
    /// </summary>
    /// <param name="name">Name.</param>
    /// <param name="tags">Tags.</param>
    /// <returns>True for a title of the row.</returns>
    internal bool Fits(string? name, IEnumerable<string>? tags)
        => Title?.IsMatch(name ?? string.Empty) == true
            || (tags ?? []).Count(t => Tags.Contains(t, StringComparer.OrdinalIgnoreCase)) >= 2;

    private static Regex Match(string pattern) => new(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));

    private static DateTime GetEaster(int y)
    {
        int a = y % 19, b = y / 100, c = y % 100, d = b / 4, e = b % 4;
        int g = (b - ((b + 8) / 25) + 1) / 3;
        int h = ((19 * a) + b - d - g + 15) % 30, i = c / 4, k = c % 4;
        int l = (32 + (2 * e) + (2 * i) - h - k) % 7, m = (a + (11 * h) + (22 * l)) / 451;
        var n = h + l - (7 * m) + 114;
        return new DateTime(y, n / 31, (n % 31) + 1);
    }
}
