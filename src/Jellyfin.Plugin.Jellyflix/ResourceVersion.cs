using System;
using System.IO;
using System.Security.Cryptography;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Short hash of the embedded web assets, used to bust browser caches on upgrade.
/// </summary>
internal static class ResourceVersion
{
    private static readonly Lazy<string> _value = new(Compute);

    /// <summary>
    /// Gets the hash.
    /// </summary>
    public static string Value => _value.Value;

    private static string Compute()
    {
        using var sha = SHA256.Create();
        using var all = new MemoryStream();
        foreach (var name in new[] { "jellyflix.css", "jellyflix.js", "tv.css" })
        {
            using var s = WebAssets.Open(name);
            s?.CopyTo(all);
        }

        all.Position = 0;
        return Convert.ToHexString(sha.ComputeHash(all))[..10].ToLowerInvariant();
    }
}
