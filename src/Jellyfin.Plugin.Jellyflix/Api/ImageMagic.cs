using System;
using System.Buffers.Binary;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Content sniffing for the brand logo proxy: only raster image formats are
/// accepted, regardless of the remote Content-Type header. SVG and HTML are
/// deliberately rejected because they can carry scripts.
/// </summary>
internal static class ImageMagic
{
    /// <summary>
    /// Returns the image MIME type detected from magic bytes, or null when the
    /// data is not a supported raster image (PNG, JPEG, GIF, WebP, AVIF).
    /// </summary>
    /// <param name="data">File bytes.</param>
    /// <returns>Detected MIME type or null.</returns>
    public static string? Detect(ReadOnlySpan<byte> data)
    {
        if (data.Length >= 8
            && data[0] == 0x89 && data[1] == 0x50 && data[2] == 0x4E && data[3] == 0x47
            && data[4] == 0x0D && data[5] == 0x0A && data[6] == 0x1A && data[7] == 0x0A)
        {
            return "image/png";
        }

        if (data.Length >= 3 && data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF)
        {
            return "image/jpeg";
        }

        if (data.Length >= 6 && Ascii(data.Slice(0, 4), "GIF8") && (data[4] == (byte)'7' || data[4] == (byte)'9') && data[5] == (byte)'a')
        {
            return "image/gif";
        }

        if (data.Length >= 12 && Ascii(data.Slice(0, 4), "RIFF") && Ascii(data.Slice(8, 4), "WEBP"))
        {
            return "image/webp";
        }

        if (data.Length >= 12 && Ascii(data.Slice(4, 4), "ftyp")
            && (Ascii(data.Slice(8, 4), "avif") || Ascii(data.Slice(8, 4), "avis") || IsAvifCompatible(data)))
        {
            return "image/avif";
        }

        return null;
    }

    private static bool IsAvifCompatible(ReadOnlySpan<byte> data)
    {
        if (data.Length < 16)
        {
            return false;
        }

        var boxSize = BinaryPrimitives.ReadUInt32BigEndian(data.Slice(0, 4));
        var end = boxSize >= 16 && boxSize <= (uint)data.Length ? (int)boxSize : data.Length;
        if (end < 16)
        {
            return false;
        }

        for (var offset = 16; offset + 4 <= end; offset += 4)
        {
            if (Ascii(data.Slice(offset, 4), "avif") || Ascii(data.Slice(offset, 4), "avis"))
            {
                return true;
            }
        }

        return false;
    }

    private static bool Ascii(ReadOnlySpan<byte> data, string text)
    {
        if (data.Length != text.Length)
        {
            return false;
        }

        for (var i = 0; i < text.Length; i++)
        {
            if (data[i] != (byte)text[i])
            {
                return false;
            }
        }

        return true;
    }
}
