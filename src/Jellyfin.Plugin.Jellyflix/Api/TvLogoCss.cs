using System;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Jellyfin.Plugin.Jellyflix.Configuration;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Writes the rule that puts the configured logo in the header of the TV apps
/// that only read <c>tv.css</c>.
/// </summary>
internal static class TvLogoCss
{
    /// <summary>
    /// Builds the rule. <c>content</c> turns the empty title into the image
    /// itself, so its width follows the shape of the logo: a square one stays
    /// narrow, a wordmark stops at the maximum width.
    /// </summary>
    /// <param name="config">Plugin settings.</param>
    /// <returns>The CSS, empty without a TV or brand logo.</returns>
    internal static string Build(PluginConfiguration? config)
    {
        var setting = string.IsNullOrWhiteSpace(config?.TvLogoUrl) ? config?.BrandLogoUrl : config.TvLogoUrl;
        const string Proxy = "Jellyflix/TvLogo";
        var url = ConfigValidation.PublicLogoUrl(setting, Proxy);
        if (url.Length == 0)
        {
            return string.Empty;
        }

        if (url == Proxy)
        {
            url += "?fallback=true&v=" + Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(setting!.Trim())).AsSpan(0, 6));
        }

        // Relative to /Jellyflix/tv.css, so it also works behind a base path.
        if (url[0] != '/')
        {
            url = "../" + url;
        }

        return "html.layout-tv:not(.jellyflix) .skinHeader .pageTitle.pageTitleWithDefaultLogo{content:url(\"" + Escape(url)
            + "\")!important;flex:none;width:auto!important;max-width:12vw!important;height:4vw!important;"
            + "background:none!important;object-fit:contain;object-position:left center}\n";
    }

    /// <summary>
    /// Escapes a value for a quoted CSS string: only plain address characters
    /// are kept as they are.
    /// </summary>
    private static string Escape(string value)
    {
        var css = new StringBuilder(value.Length);
        foreach (var ch in value)
        {
            if (char.IsAsciiLetterOrDigit(ch) || "/._-~%?&=+:,@".Contains(ch, StringComparison.Ordinal) || char.IsSurrogate(ch))
            {
                css.Append(ch);
            }
            else
            {
                css.Append('\\').Append(((int)ch).ToString("x", CultureInfo.InvariantCulture)).Append(' ');
            }
        }

        return css.ToString();
    }
}
