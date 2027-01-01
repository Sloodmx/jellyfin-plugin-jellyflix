using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// How far a requested title is, and how long is left.
/// </summary>
/// <param name="Status">One of the constants of this type.</param>
/// <param name="Progress">Downloaded part, in percent.</param>
/// <param name="MinutesLeft">Minutes before the download ends.</param>
/// <param name="ReleaseDate">When the title can be found, for one that is not out.</param>
public sealed record RequestState(string Status, double? Progress = null, int? MinutesLeft = null, DateTime? ReleaseDate = null)
{
    /// <summary>Waits for an administrator.</summary>
    internal const string Pending = "pending";

    /// <summary>Approved, nothing found yet.</summary>
    internal const string Searching = "searching";

    /// <summary>Approved, not out yet.</summary>
    internal const string Unreleased = "unreleased";

    /// <summary>Downloading.</summary>
    internal const string Downloading = "downloading";

    /// <summary>Downloaded, on its way to the library.</summary>
    internal const string Importing = "importing";

    /// <summary>A part of the series is in the library.</summary>
    internal const string Partial = "partial";

    /// <summary>In the library.</summary>
    internal const string Available = "available";

    /// <summary>Refused.</summary>
    internal const string Declined = "declined";

    /// <summary>Seerr could not pass it on.</summary>
    internal const string Failed = "failed";

    /// <summary>Gets a value indicating whether there is nothing to ask for.</summary>
    internal bool IsActive => Status is not (Declined or Failed);

    /// <summary>
    /// Reads the state of a title.
    /// </summary>
    /// <param name="request">Seerr status of the request: 1 pending, 2 approved, 3 declined, 4 failed, 5 completed. Null when nobody asked.</param>
    /// <param name="media">Seerr's media: status 4 partly and 5 fully in the library, and its downloads.</param>
    /// <param name="release">First day the title can be found, when known.</param>
    /// <param name="now">Current time, UTC.</param>
    /// <param name="is4k">Whether the request is for the 4K version, which Seerr follows apart.</param>
    /// <returns>The state, or null for a title that was not requested or was removed since.</returns>
    internal static RequestState? Read(int? request, JsonElement media, DateTime? release, DateTime now, bool is4k = false)
    {
        // Completed with a part of the series in the library: the seasons that were asked for.
        var status = Number(media, is4k ? "status4k" : "status");
        if (status == 5 || (request == 5 && status == 4))
        {
            return new RequestState(Available);
        }

        if (request == 5 && status == 7)
        {
            return null;
        }

        // Refused, even when it downloads for somebody else.
        if (request == 3)
        {
            return new RequestState(Declined);
        }

        if (ReadDownload(media, is4k ? "downloadStatus4k" : "downloadStatus", now) is { } download)
        {
            return download;
        }

        return request switch
        {
            null => status is 2 or 3 ? new RequestState(Searching) : status == 4 ? new RequestState(Partial) : null,
            4 => new RequestState(Failed),
            1 => new RequestState(Pending),
            _ when status == 4 => new RequestState(Partial),
            _ when release > now => new RequestState(Unreleased, null, null, release),
            _ => new RequestState(Searching)
        };
    }

    /// <summary>
    /// Says it in words.
    /// </summary>
    /// <param name="french">Whether in French.</param>
    /// <param name="today">Current day.</param>
    /// <param name="brief">For under a poster, where a line is short.</param>
    /// <returns>The sentence.</returns>
    internal string Describe(bool french, DateTime today, bool brief = false)
    {
        var percent = Progress is { } p ? " " + Math.Round(p).ToString(CultureInfo.InvariantCulture) + (french ? " %" : "%") : string.Empty;
        return Status switch
        {
            Pending => french ? "En attente d'approbation" : "Waiting for approval",
            Searching => french ? "Recherche en cours" : "Looking for it",
            Unreleased => (french ? "Sortie le " : "Out ") + UpcomingEpisodesFilter.Describe(ReleaseDate ?? today, today, french ? "fr" : "en").Date,
            Downloading when brief && percent.Length > 0 => percent.Trim() + (MinutesLeft is { } left ? " · " + DescribeLeft(left, french) : string.Empty),
            Downloading => (french ? "Téléchargement" : "Downloading") + percent + (MinutesLeft is { } wait ? " · " + DescribeLeft(wait, french) : string.Empty),
            Importing => french ? "Presque prêt" : "Almost ready",
            Partial => french ? "Disponible en partie" : "Partly available",
            Available => french ? "Disponible" : "Available",
            Declined => french ? "Demande refusée" : "Request declined",
            _ => french ? "La demande a échoué" : "The request failed"
        };
    }

    private static string DescribeLeft(int minutes, bool french)
    {
        var span = TimeSpan.FromMinutes(Math.Max(1, minutes));
        string time;
        if (span.TotalDays >= 2)
        {
            time = Math.Round(span.TotalDays).ToString(CultureInfo.InvariantCulture) + (french ? " j" : " d");
        }
        else if (span.TotalHours >= 1)
        {
            time = ((int)span.TotalHours).ToString(CultureInfo.InvariantCulture) + " h" + (span.Minutes > 0 ? " " + span.Minutes.ToString("00", CultureInfo.InvariantCulture) : string.Empty);
        }
        else
        {
            time = span.Minutes.ToString(CultureInfo.InvariantCulture) + " min";
        }

        return french ? "encore " + time : time + " left";
    }

    // A season pack is listed once per episode, each time with its full size.
    private static RequestState? ReadDownload(JsonElement media, string name, DateTime now)
    {
        if (media.ValueKind != JsonValueKind.Object || !media.TryGetProperty(name, out var list) || list.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        double size = 0, left = 0;
        TimeSpan? time = null;
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var item in list.EnumerateArray().Where(i => i.ValueKind == JsonValueKind.Object))
        {
            var id = Text(item, "downloadId") is { Length: > 0 } known ? known : Text(item, "title");
            if (id.Length > 0 && !seen.Add(id))
            {
                continue;
            }

            size += Real(item, "size");
            left += Real(item, "sizeLeft");
            var wait = TimeSpan.TryParse(Text(item, "timeLeft"), CultureInfo.InvariantCulture, out var span) && span > TimeSpan.Zero
                ? span
                : DateTime.TryParse(Text(item, "estimatedCompletionTime"), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var end) && end > now
                    ? end - now
                    : (TimeSpan?)null;
            time = wait > (time ?? TimeSpan.Zero) ? wait : time;
        }

        if (seen.Count == 0 && size <= 0)
        {
            return null;
        }

        if (size > 0 && left <= 0)
        {
            return new RequestState(Importing, 100);
        }

        return new RequestState(
            Downloading,
            size > 0 ? Math.Round(Math.Clamp(100 * (1 - (left / size)), 0, 100), 1) : null,
            time is { TotalDays: < 365 } t ? Math.Max(1, (int)Math.Ceiling(t.TotalMinutes)) : null);
    }

    private static int? Number(JsonElement item, string name)
        => item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value) && value.TryGetNumber(out var number) ? number : null;

    private static double Real(JsonElement item, string name)
        => item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var number) ? number : 0;

    private static string Text(JsonElement item, string name)
        => item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : string.Empty;
}

/// <summary>
/// Reading of JSON numbers.
/// </summary>
internal static class JsonNumbers
{
    /// <summary>
    /// Reads a whole number.
    /// </summary>
    /// <param name="value">Any value.</param>
    /// <param name="number">The number.</param>
    /// <returns>False for anything else.</returns>
    internal static bool TryGetNumber(this JsonElement value, out int number)
    {
        number = 0;
        return value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out number);
    }
}
