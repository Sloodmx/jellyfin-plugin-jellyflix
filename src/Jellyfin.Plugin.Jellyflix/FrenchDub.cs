using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Tells French dubs apart and picks the track a user prefers. Jellyfin only
/// stores "fre" for all of them, so the dub is read from the track title and,
/// for a file with a single French track, from the file name. Same rules as
/// Web/modules/05-tracks.js: no hint means unknown, never a guess.
/// </summary>
public static class FrenchDub
{
    /// <summary>Quebec French.</summary>
    public const string Vfq = "VFQ";

    /// <summary>France French.</summary>
    public const string Vff = "VFF";

    /// <summary>International French.</summary>
    public const string Vfi = "VFI";

    /// <summary>Original version.</summary>
    public const string Original = "VO";

    /// <summary>
    /// Whether a language code is French.
    /// </summary>
    /// <param name="language">Language code of a stream.</param>
    /// <returns>True for fr, fre, fra and their regional forms.</returns>
    public static bool IsFrench(string? language)
        => language is not null && Regex.IsMatch(language, "^(fr|fre|fra)([-_]|$)", RegexOptions.IgnoreCase);

    /// <summary>
    /// Reads the dub of a stream.
    /// </summary>
    /// <param name="stream">Audio or subtitle stream.</param>
    /// <param name="source">The file it belongs to.</param>
    /// <returns>VFQ, VFF, VFI, or an empty string when unknown.</returns>
    public static string Of(MediaStream stream, MediaSourceInfo source)
    {
        if (!IsFrench(stream.Language))
        {
            return string.Empty;
        }

        var found = Read(stream.Title, false);
        if (found.Length == 0 && Regex.IsMatch(stream.Language, "^fr[-_]ca$", RegexOptions.IgnoreCase))
        {
            found = Vfq;
        }
        else if (found.Length == 0 && Regex.IsMatch(stream.Language, "^fr[-_]fr$", RegexOptions.IgnoreCase))
        {
            found = Vff;
        }

        if (found.Length > 0 || stream.Type != MediaStreamType.Audio || IsSpecial(stream))
        {
            return found;
        }

        if (source.MediaStreams?.Count(s => s.Type == MediaStreamType.Audio && IsFrench(s.Language) && !IsSpecial(s)) != 1)
        {
            return string.Empty;
        }

        var text = (source.Path ?? string.Empty).Split('/', '\\').Last() + " " + source.Name;
        var named = new[] { "vfq|vq", "vff|truefrench", "vfi" }.Count(w => Has(text, w));
        return named == 1 ? Read(text, true) : string.Empty;
    }

    /// <summary>
    /// Picks the audio track for a preference.
    /// </summary>
    /// <param name="source">The file.</param>
    /// <param name="preference">VFQ, VFF or VO.</param>
    /// <param name="isOriginal">Tells whether a language code is the title's original language, null when Jellyfin does not know it.</param>
    /// <returns>The stream, or null to keep Jellyfin's own choice.</returns>
    public static MediaStream? Pick(MediaSourceInfo source, string? preference, Func<string?, bool>? isOriginal)
    {
        var audio = (source.MediaStreams ?? [])
            .Where(s => s.Type == MediaStreamType.Audio && !IsSpecial(s))
            .ToList();
        if (audio.Count < 2)
        {
            return null;
        }

        if (preference == Original)
        {
            var flagged = audio.FirstOrDefault(s => s.IsOriginal);
            if (flagged is not null || isOriginal is not null)
            {
                return flagged ?? Best(audio.Where(s => isOriginal!(s.Language)));
            }

            // Unknown original (most series): with French and a single other
            // language in the file, the other one is the original.
            var others = audio.Where(s => !IsFrench(s.Language)).ToList();
            return others.Count < audio.Count && others.Count > 0 && others.All(s => !string.IsNullOrEmpty(s.Language) && string.Equals(s.Language, others[0].Language, StringComparison.OrdinalIgnoreCase))
                ? Best(others)
                : null;
        }

        string[] order = preference switch
        {
            Vfq => [Vfq, string.Empty, Vfi, Vff],
            Vff => [Vff, Vfi, string.Empty, Vfq],
            _ => []
        };
        foreach (var dub in order)
        {
            var hit = Best(audio.Where(s => IsFrench(s.Language) && Of(s, source) == dub));
            if (hit is not null)
            {
                return hit;
            }
        }

        return null;
    }

    /// <summary>
    /// Finds the subtitle of the preferred dub that plays the same role
    /// (forced or full, hearing impaired or not) as the one Jellyfin chose.
    /// </summary>
    /// <param name="source">The file.</param>
    /// <param name="preference">VFQ or VFF.</param>
    /// <returns>The stream, or null when there is nothing better.</returns>
    public static MediaStream? MatchSubtitle(MediaSourceInfo source, string? preference)
    {
        var streams = source.MediaStreams ?? [];
        var current = streams.FirstOrDefault(s => s.Type == MediaStreamType.Subtitle && s.Index == source.DefaultSubtitleStreamIndex);
        if (current is null || !IsFrench(current.Language) || Of(current, source) == preference)
        {
            return null;
        }

        return streams.FirstOrDefault(s => s.Type == MediaStreamType.Subtitle
            && s.IsForced == current.IsForced
            && s.IsHearingImpaired == current.IsHearingImpaired
            && Of(s, source) == preference);
    }

    /// <summary>
    /// Whether a track is an audio description or a commentary.
    /// </summary>
    /// <param name="stream">The stream.</param>
    /// <returns>True when it must never be picked on its own.</returns>
    public static bool IsSpecial(MediaStream stream)
        => Has(stream.Title, "ad|audio ?description|descriptive|described|comment(ary|aires?|aries)");

    // The file's default track first, then the one with the most channels.
    private static MediaStream? Best(IEnumerable<MediaStream> streams)
        => streams.OrderByDescending(s => s.IsDefault).ThenByDescending(s => s.Channels ?? 0).FirstOrDefault();

    private static string Read(string? text, bool strict)
    {
        if (Has(text, "vfq|vq"))
        {
            return Vfq;
        }

        if (Has(text, "vff|truefrench"))
        {
            return Vff;
        }

        if (Has(text, "vfi"))
        {
            return Vfi;
        }

        if (strict)
        {
            return string.Empty;
        }

        if (Has(text, "qu[eé]b[eé]cois|qu[eé]bec|canad(a|ien|ienne|ian)|fr-ca|ca"))
        {
            return Vfq;
        }

        return Has(text, "france|parisien|fr-fr") ? Vff : string.Empty;
    }

    private static bool Has(string? text, string words)
        => !string.IsNullOrEmpty(text) && Regex.IsMatch(text, "(^|[^a-z0-9à-ÿ])(" + words + ")(?![a-z0-9à-ÿ])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
}
