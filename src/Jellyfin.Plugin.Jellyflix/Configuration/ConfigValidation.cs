using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Jellyflix.Configuration;

/// <summary>
/// Server-side validation and normalization for <see cref="PluginConfiguration"/>.
/// The configuration page is only a convenience: values sent through the API are
/// always clamped or replaced with safe defaults here.
/// </summary>
internal static class ConfigValidation
{
    /// <summary>Default row order.</summary>
    public const string DefaultRowOrder = "continue,requests,latest,top10,seasonal,mylist,because,liked,neweps,featured,coming,genres";

    /// <summary>Default accent color.</summary>
    public const string DefaultAccent = "#e50914";

    /// <summary>Default update channel.</summary>
    internal const string DefaultUpdateChannel = "latest";

    /// <summary>Most pages the welcome guide can have.</summary>
    internal const int MaxWelcomePages = 12;

    private static readonly string[] KnownRowKeys = ["continue", "requests", "latest", "top10", "seasonal", "mylist", "because", "liked", "neweps", "featured", "coming", "genres"];
    private static readonly string[] KnownRecipeKeys = ["4k", "dv", "hidden", "short", "returning", "newmonth", "acclaimed", "trending"];
    private static readonly string[] KnownLanguages = ["en", "fr", "es", "pt", "it", "de", "nl", "sv", "no", "da", "pl", "ru", "tr", "ar", "hi", "ja", "ko", "zh", "th", "id"];
    private static readonly Regex AccentColorRegex = new("^#[0-9a-fA-F]{6}$", RegexOptions.CultureInvariant | RegexOptions.Compiled);

    /// <summary>
    /// Clamps, trims and validates every setting in place.
    /// </summary>
    /// <param name="c">Configuration to normalize.</param>
    public static void Normalize(PluginConfiguration c)
    {
        ArgumentNullException.ThrowIfNull(c);

        c.BrandLogoSize = Math.Clamp(c.BrandLogoSize, 20, 100);
        c.HeroItemCount = Math.Clamp(c.HeroItemCount, 1, 20);
        c.HeroIntervalSeconds = Math.Clamp(c.HeroIntervalSeconds, 4, 60);
        c.PauseScreenDelay = Math.Clamp(c.PauseScreenDelay, 2, 60);
        c.GenreRowCount = Math.Clamp(c.GenreRowCount, 1, 8);
        c.NewBadgeDays = Math.Clamp(c.NewBadgeDays, 0, 90);

        if (!Enum.IsDefined(typeof(HeroSource), c.HeroSource))
        {
            c.HeroSource = HeroSource.Latest;
        }

        var accent = (c.AccentColor ?? string.Empty).Trim();
        c.AccentColor = AccentColorRegex.IsMatch(accent) ? accent : DefaultAccent;

        c.BrandName = CleanText(c.BrandName, 60);
        c.BrandLogoUrl = SafeLogoUrl(c.BrandLogoUrl) ?? string.Empty;
        c.TvLogoUrl = SafeLogoUrl(c.TvLogoUrl) ?? string.Empty;
        c.FeaturedTag = CleanText(c.FeaturedTag, 80);
        c.FeaturedTitle = CleanText(c.FeaturedTitle, 80);
        c.ForgotPasswordUrl = SafeHttpUrl(c.ForgotPasswordUrl) ?? string.Empty;

        c.DefaultAudio = (c.DefaultAudio ?? string.Empty).Trim().ToUpperInvariant() switch
        {
            "VFQ" => "VFQ",
            "VFF" => "VFF",
            "VO" => "VO",
            _ => string.Empty
        };

        c.Top10Source = (c.Top10Source ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "local" => "Local",
            _ => "Trending"
        };

        c.CardSize = (c.CardSize ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "small" => "Small",
            "large" => "Large",
            _ => "Medium"
        };

        c.LoginBackground = (c.LoginBackground ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "posterwall" => "PosterWall",
            "plain" => "Plain",
            _ => "Jellyfin"
        };

        var key = (c.TmdbApiKey ?? string.Empty).Trim();
        c.TmdbApiKey = IsValidTmdbKey(key) && key.Length == 32 ? key : string.Empty;

        c.PosterWallLibraryIds = NormalizeLibraryIds(c.PosterWallLibraryIds);
        c.RowOrder = NormalizeRowOrder(c.RowOrder);
        c.RowRecipes = NormalizeKeys(c.RowRecipes, KnownRecipeKeys);
        c.TvTrendingLanguages = NormalizeKeys(c.TvTrendingLanguages, KnownLanguages);
        c.UpdateChannel = NormalizeUpdateChannel(c.UpdateChannel);
        c.WelcomePages = NormalizeWelcomePages(c.WelcomePages);
    }

    /// <summary>
    /// Cleans the pages of the welcome guide and drops the empty ones.
    /// </summary>
    /// <param name="pages">Raw pages.</param>
    /// <returns>The pages worth showing, in order.</returns>
    internal static WelcomePage[] NormalizeWelcomePages(WelcomePage?[]? pages)
    {
        var result = new List<WelcomePage>();
        foreach (var page in pages ?? [])
        {
            if (page is null || result.Count == MaxWelcomePages)
            {
                continue;
            }

            var clean = new WelcomePage
            {
                Enabled = page.Enabled,
                Title = CleanText(page.Title, 80),
                Text = CleanMultiline(page.Text, 2000),
                ImageUrl = SafeLinkUrl(page.ImageUrl),
                Link1Label = CleanText(page.Link1Label, 40),
                Link1Url = SafeLinkUrl(page.Link1Url),
                Link2Label = CleanText(page.Link2Label, 40),
                Link2Url = SafeLinkUrl(page.Link2Url)
            };
            if (clean.Title.Length + clean.Text.Length + clean.ImageUrl.Length + clean.Link1Url.Length + clean.Link2Url.Length > 0)
            {
                result.Add(clean);
            }
        }

        return result.ToArray();
    }

    /// <summary>
    /// Normalizes the update channel: trimmed and lowercased; "dev" is kept,
    /// anything else falls back to "latest" (stable).
    /// </summary>
    /// <param name="value">Raw setting.</param>
    /// <returns>"dev" or "latest".</returns>
    internal static string NormalizeUpdateChannel(string? value)
    {
        var channel = (value ?? string.Empty).Trim().ToLowerInvariant();
        return channel == "dev" ? "dev" : DefaultUpdateChannel;
    }

    /// <summary>
    /// True when the key is empty or exactly 32 hexadecimal characters.
    /// </summary>
    /// <param name="key">API key to check.</param>
    /// <returns>True when valid.</returns>
    public static bool IsValidTmdbKey(string? key)
    {
        if (string.IsNullOrEmpty(key))
        {
            return true;
        }

        if (key.Length != 32)
        {
            return false;
        }

        foreach (var ch in key)
        {
            if (!Uri.IsHexDigit(ch))
            {
                return false;
            }
        }

        return true;
    }

    /// <summary>
    /// Returns the trimmed URL when it is an absolute http(s) URL of at most 300
    /// characters without whitespace or control characters; otherwise null.
    /// </summary>
    /// <param name="url">URL to check.</param>
    /// <returns>The safe URL or null.</returns>
    public static string? SafeHttpUrl(string? url)
    {
        var raw = (url ?? string.Empty).Trim();
        if (raw.Length == 0 || raw.Length > 300 || !IsAbsoluteHttpUrl(raw))
        {
            return null;
        }

        return raw;
    }

    /// <summary>
    /// True when the value is an absolute http(s) URL of at most 300 characters
    /// without whitespace or control characters.
    /// </summary>
    /// <param name="url">URL to check.</param>
    /// <returns>True when safe.</returns>
    public static bool IsAbsoluteHttpUrl(string? url)
    {
        var raw = (url ?? string.Empty).Trim();
        if (raw.Length == 0 || raw.Length > 300 || ContainsUnsafeChars(raw))
        {
            return false;
        }

        return Uri.TryCreate(raw, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
            && !string.IsNullOrEmpty(uri.Host);
    }

    /// <summary>
    /// True when the value is a server-relative single-slash path ("/...").
    /// </summary>
    /// <param name="url">Path to check.</param>
    /// <returns>True when safe.</returns>
    public static bool IsServerRelativeUrl(string? url)
    {
        var raw = (url ?? string.Empty).Trim();
        if (raw.Length < 2 || raw.Length > 300 || raw[0] != '/' || raw[1] == '/' || ContainsUnsafeChars(raw))
        {
            return false;
        }

        return raw.IndexOf('\\', StringComparison.Ordinal) < 0;
    }

    /// <summary>
    /// Validates a configured logo URL: empty, absolute http(s) or a
    /// server-relative single-slash path. Returns null when invalid.
    /// </summary>
    /// <param name="url">URL to check.</param>
    /// <returns>The trimmed safe URL or null.</returns>
    public static string? SafeLogoUrl(string? url)
    {
        var raw = (url ?? string.Empty).Trim();
        if (raw.Length == 0 || raw.Length > 300 || ContainsUnsafeChars(raw))
        {
            return null;
        }

        if (IsServerRelativeUrl(raw) || IsAbsoluteHttpUrl(raw))
        {
            return raw;
        }

        return null;
    }

    /// <summary>
    /// Value exposed publicly for a logo. Absolute http(s) addresses are
    /// replaced with the local proxy path so the upstream host and any query
    /// tokens stay private. Server-relative and relative local paths are kept.
    /// </summary>
    /// <param name="url">Configured logo URL.</param>
    /// <param name="proxyPath">Path that serves the image, such as "Jellyflix/BrandLogo".</param>
    /// <returns>The public logo URL.</returns>
    public static string PublicLogoUrl(string? url, string proxyPath)
    {
        var raw = (url ?? string.Empty).Trim();
        if (raw.Length == 0 || ContainsUnsafeChars(raw))
        {
            return string.Empty;
        }

        if (IsServerRelativeUrl(raw))
        {
            return raw;
        }

        if (Uri.TryCreate(raw, UriKind.Absolute, out var uri))
        {
            return uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps
                ? proxyPath
                : string.Empty;
        }

        // Old configurations may hold a plain relative path such as "logo.png".
        if (raw[0] != '/' && raw[0] != '\\' && raw.IndexOf(':') < 0)
        {
            return raw;
        }

        return string.Empty;
    }

    /// <summary>
    /// Parses a comma-separated list of library GUIDs, dropping invalid entries.
    /// </summary>
    /// <param name="value">Raw setting.</param>
    /// <returns>Distinct valid GUIDs in order.</returns>
    public static Guid[] ParseGuids(string? value)
    {
        var result = new List<Guid>();
        var seen = new HashSet<Guid>();
        foreach (var part in (value ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (Guid.TryParse(part, out var id) && seen.Add(id))
            {
                result.Add(id);
            }
        }

        return result.ToArray();
    }

    private static string NormalizeLibraryIds(string? value)
    {
        var ids = ParseGuids(value);
        var parts = new List<string>(Math.Min(ids.Length, 256));
        for (var i = 0; i < ids.Length && parts.Count < 256; i++)
        {
            parts.Add(ids[i].ToString("D", CultureInfo.InvariantCulture));
        }

        return string.Join(',', parts);
    }

    private static string NormalizeRowOrder(string? value)
    {
        var result = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var part in (value ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var key = part.ToLowerInvariant();
            if (Array.IndexOf(KnownRowKeys, key) >= 0 && seen.Add(key))
            {
                result.Add(key);
            }
        }

        return result.Count == 0 ? DefaultRowOrder : string.Join(',', result);
    }

    private static string NormalizeKeys(string? value, string[] known)
    {
        var result = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var part in (value ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var key = part.ToLowerInvariant();
            if (Array.IndexOf(known, key) >= 0 && seen.Add(key))
            {
                result.Add(key);
            }
        }

        return string.Join(',', result);
    }

    private static string SafeLinkUrl(string? url)
        => IsServerRelativeUrl(url) ? url!.Trim() : SafeHttpUrl(url) ?? string.Empty;

    private static string CleanMultiline(string? value, int maxLength)
    {
        var lines = (value ?? string.Empty).ReplaceLineEndings("\n").Split('\n');
        var text = string.Join('\n', Array.ConvertAll(lines, line => CleanText(line, maxLength))).Trim();
        return text.Length <= maxLength ? text : text[..maxLength].TrimEnd();
    }

    private static string CleanText(string? value, int maxLength)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        var sb = new System.Text.StringBuilder(value.Length);
        foreach (var ch in value)
        {
            if (!char.IsControl(ch))
            {
                sb.Append(ch);
            }
        }

        var text = sb.ToString().Trim();
        return text.Length <= maxLength ? text : text[..maxLength].TrimEnd();
    }

    private static bool ContainsUnsafeChars(string value)
    {
        foreach (var ch in value)
        {
            if (char.IsWhiteSpace(ch) || char.IsControl(ch))
            {
                return true;
            }
        }

        return false;
    }
}
