using System;
using System.IO;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Access to the embedded web assets. <c>jellyflix.js</c>, <c>jellyflix.css</c>
/// and <c>tv.css</c> are produced at build time by <c>scripts/build-web.mjs</c>
/// from the explicit manifest in <c>scripts/web-assets.json</c> and embedded
/// under Web/ together with the Inter font.
/// </summary>
internal static class WebAssets
{
    private const string Prefix = "Jellyfin.Plugin.Jellyflix.Web.";

    /// <summary>
    /// Opens an embedded web asset.
    /// </summary>
    /// <param name="fileName">File name under Web/, dots for folders.</param>
    /// <returns>The stream, or null when missing.</returns>
    public static Stream? Open(string fileName)
    {
        if (string.IsNullOrEmpty(fileName))
        {
            return null;
        }

        // Callers address assets by flat name (for example fonts.InterVariable.woff2).
        // Reject path traversal, but dots inside names are expected.
        if (fileName.IndexOf('/') >= 0
            || fileName.IndexOf('\\') >= 0
            || fileName.Contains("..", StringComparison.Ordinal))
        {
            return null;
        }

        return typeof(WebAssets).Assembly.GetManifestResourceStream(Prefix + fileName);
    }
}
