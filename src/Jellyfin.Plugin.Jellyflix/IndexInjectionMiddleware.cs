using System;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Primitives;
using Microsoft.Net.Http.Headers;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Adds the Jellyflix stylesheet and script to the web client's index.html.
/// The file on disk is never modified: the tags are added to the response only,
/// so uninstalling or disabling the plugin restores the stock page at once.
/// The HTML is fetched uncompressed from upstream, patched, then compressed for
/// clients that accept Brotli, gzip or deflate. Responses carry an ETag and are
/// revalidated (Cache-Control: no-cache), so unchanged pages return 304 without
/// a body.
/// </summary>
public class IndexInjectionMiddleware
{
    private const string Marker = "data-jellyflix";
    private readonly RequestDelegate _next;
    private readonly ILogger<IndexInjectionMiddleware> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="IndexInjectionMiddleware"/> class.
    /// </summary>
    /// <param name="next">Next delegate in the pipeline.</param>
    /// <param name="logger">Logger.</param>
    public IndexInjectionMiddleware(RequestDelegate next, ILogger<IndexInjectionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    /// <summary>
    /// Processes one request.
    /// </summary>
    /// <param name="context">HTTP context.</param>
    /// <returns>A task.</returns>
    public Task InvokeAsync(HttpContext context)
        => HandleAsync(context, Plugin.Instance?.Configuration);

    /// <summary>
    /// Processes one request with an explicit configuration (used by tests).
    /// </summary>
    /// <param name="context">HTTP context.</param>
    /// <param name="config">Plugin configuration, or null when the plugin is not loaded.</param>
    /// <returns>A task.</returns>
    internal async Task HandleAsync(HttpContext context, PluginConfiguration? config)
    {
        if (config is null || !config.Enabled || !IsIndexRequest(context.Request))
        {
            await _next(context).ConfigureAwait(false);
            return;
        }

        await ProcessAsync(context).ConfigureAwait(false);
    }

    private async Task ProcessAsync(HttpContext context)
    {
        var request = context.Request;
        var response = context.Response;

        // Ask upstream for an uncompressed, unconditional response so the body
        // can be edited; the client's real headers are restored afterwards.
        var acceptEncoding = request.Headers[HeaderNames.AcceptEncoding];
        var ifNoneMatch = request.Headers[HeaderNames.IfNoneMatch];
        var ifModifiedSince = request.Headers[HeaderNames.IfModifiedSince];
        request.Headers.Remove(HeaderNames.AcceptEncoding);
        request.Headers.Remove(HeaderNames.IfNoneMatch);
        request.Headers.Remove(HeaderNames.IfModifiedSince);

        var originalBody = response.Body;
        await using var buffer = new MemoryStream();
        response.Body = buffer;
        try
        {
            try
            {
                await _next(context).ConfigureAwait(false);
            }
            finally
            {
                response.Body = originalBody;
                request.Headers[HeaderNames.AcceptEncoding] = acceptEncoding;
                request.Headers[HeaderNames.IfNoneMatch] = ifNoneMatch;
                request.Headers[HeaderNames.IfModifiedSince] = ifModifiedSince;
            }

            buffer.Position = 0;
            var contentType = response.ContentType ?? string.Empty;
            if (response.StatusCode != StatusCodes.Status200OK
                || !contentType.StartsWith("text/html", StringComparison.OrdinalIgnoreCase)
                || !StringValues.IsNullOrEmpty(response.Headers.ContentEncoding))
            {
                await buffer.CopyToAsync(originalBody).ConfigureAwait(false);
                return;
            }

            string html;
            using (var reader = new StreamReader(buffer, Encoding.UTF8, detectEncodingFromByteOrderMarks: false, bufferSize: 4096, leaveOpen: true))
            {
                html = await reader.ReadToEndAsync().ConfigureAwait(false);
            }

            var patched = Inject(html, VersionTag());
            if (ReferenceEquals(patched, html) && html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase) < 0)
            {
                _logger.LogWarning("Jellyflix: no </head> found in index.html, skin not injected");
            }

            var bytes = Encoding.UTF8.GetBytes(patched);
            var etag = ComputeETag(bytes);
            var encoding = SelectEncoding(acceptEncoding);

            response.Headers.ETag = etag;
            response.Headers.Remove(HeaderNames.LastModified);
            response.Headers.CacheControl = "no-cache";
            AddVary(response, "Accept-Encoding");

            if (IsNotModified(ifNoneMatch, etag))
            {
                response.StatusCode = StatusCodes.Status304NotModified;
                response.ContentLength = null;
                response.Headers.Remove(HeaderNames.ContentEncoding);
                return;
            }

            byte[] output;
            if (encoding is not null)
            {
                output = Compress(bytes, encoding);
                response.Headers.ContentEncoding = encoding;
            }
            else
            {
                output = bytes;
                response.Headers.Remove(HeaderNames.ContentEncoding);
            }

            response.ContentLength = output.Length;
            await originalBody.WriteAsync(output).ConfigureAwait(false);
        }
        finally
        {
            response.Body = originalBody;
        }
    }

    /// <summary>
    /// Inserts the stylesheet and script tags before the closing head tag.
    /// Returns the same instance when nothing was injected.
    /// </summary>
    /// <param name="html">Original index.html.</param>
    /// <param name="version">Cache-busting token.</param>
    /// <returns>Patched html.</returns>
    public static string Inject(string html, string version)
    {
        ArgumentNullException.ThrowIfNull(html);
        if (html.Contains(Marker, StringComparison.Ordinal))
        {
            return html;
        }

        var idx = html.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
        if (idx < 0)
        {
            return html;
        }

        var tags = "<link rel=\"stylesheet\" " + Marker + " href=\"../Jellyflix/jellyflix.css?v=" + version + "\">"
            + "<script defer " + Marker + " src=\"../Jellyflix/jellyflix.js?v=" + version + "\"></script>";
        return html.Insert(idx, tags);
    }

    /// <summary>
    /// Returns true for the requests that serve the web client's index.html.
    /// </summary>
    /// <param name="request">Request.</param>
    /// <returns>True when the request targets index.html.</returns>
    public static bool IsIndexRequest(HttpRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        // HEAD has no body to patch: let it through untouched.
        if (!HttpMethods.IsGet(request.Method))
        {
            return false;
        }

        var path = request.Path.Value ?? string.Empty;
        return path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Picks the best supported content encoding from an Accept-Encoding header.
    /// Returns null for identity.
    /// </summary>
    /// <param name="header">Accept-Encoding header values.</param>
    /// <returns>"br", "gzip", "deflate" or null.</returns>
    internal static string? SelectEncoding(StringValues header)
    {
        if (StringValues.IsNullOrEmpty(header))
        {
            return null;
        }

        var brSeen = false;
        var gzipSeen = false;
        var deflateSeen = false;
        double br = 0, gzip = 0, deflate = 0, star = 0;
        foreach (var raw in header)
        {
            if (string.IsNullOrEmpty(raw))
            {
                continue;
            }

            foreach (var part in raw.Split(','))
            {
                var segments = part.Split(';');
                var name = segments[0].Trim().ToLowerInvariant();
                if (name.Length == 0)
                {
                    continue;
                }

                double quality = 1.0;
                for (var i = 1; i < segments.Length; i++)
                {
                    var parameter = segments[i].Trim();
                    if (parameter.StartsWith("q=", StringComparison.OrdinalIgnoreCase)
                        && double.TryParse(parameter.AsSpan(2), NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed))
                    {
                        quality = parsed;
                    }
                }

                quality = Math.Clamp(quality, 0, 1);
                switch (name)
                {
                    case "br":
                        brSeen = true;
                        br = Math.Max(br, quality);
                        break;
                    case "gzip":
                    case "x-gzip":
                        gzipSeen = true;
                        gzip = Math.Max(gzip, quality);
                        break;
                    case "deflate":
                        deflateSeen = true;
                        deflate = Math.Max(deflate, quality);
                        break;
                    case "*":
                        star = Math.Max(star, quality);
                        break;
                }
            }
        }

        if (!brSeen)
        {
            br = star;
        }

        if (!gzipSeen)
        {
            gzip = star;
        }

        if (!deflateSeen)
        {
            deflate = star;
        }

        const double Epsilon = 0.0001;
        if (br > 0 && br >= gzip - Epsilon && br >= deflate - Epsilon)
        {
            return "br";
        }

        if (gzip > 0 && gzip >= deflate - Epsilon)
        {
            return "gzip";
        }

        return deflate > 0 ? "deflate" : null;
    }

    /// <summary>
    /// Computes a weak ETag from the patched (uncompressed) HTML bytes.
    /// </summary>
    /// <param name="bytes">Patched HTML.</param>
    /// <returns>Quoted weak ETag.</returns>
    internal static string ComputeETag(byte[] bytes)
    {
        var hash = SHA256.HashData(bytes);
        return "W/\"" + Convert.ToHexString(hash.AsSpan(0, 12)).ToLowerInvariant() + "\"";
    }

    /// <summary>
    /// Weak ETag comparison for If-None-Match.
    /// </summary>
    /// <param name="header">If-None-Match header values.</param>
    /// <param name="etag">Current ETag.</param>
    /// <returns>True when the cached representation is still valid.</returns>
    internal static bool IsNotModified(StringValues header, string etag)
    {
        if (StringValues.IsNullOrEmpty(header) || string.IsNullOrEmpty(etag))
        {
            return false;
        }

        var expected = NormalizeETag(etag);
        foreach (var raw in header)
        {
            if (string.IsNullOrEmpty(raw))
            {
                continue;
            }

            foreach (var part in raw.Split(','))
            {
                var token = part.Trim();
                if (token == "*" || string.Equals(NormalizeETag(token), expected, StringComparison.Ordinal))
                {
                    return true;
                }
            }
        }

        return false;
    }

    private static string NormalizeETag(string value)
    {
        var trimmed = value.Trim();
        return trimmed.StartsWith("W/", StringComparison.OrdinalIgnoreCase) ? trimmed[2..].Trim() : trimmed;
    }

    private static byte[] Compress(byte[] bytes, string encoding)
    {
        using var output = new MemoryStream();
        using (Stream compressor = encoding switch
        {
            "br" => new BrotliStream(output, CompressionLevel.Fastest, leaveOpen: true),
            "gzip" => new GZipStream(output, CompressionLevel.Fastest, leaveOpen: true),
            _ => new ZLibStream(output, CompressionLevel.Fastest, leaveOpen: true)
        })
        {
            compressor.Write(bytes, 0, bytes.Length);
        }

        return output.ToArray();
    }

    private static void AddVary(HttpResponse response, string value)
    {
        var existing = response.Headers.Vary.ToString();
        if (string.IsNullOrEmpty(existing))
        {
            response.Headers.Vary = value;
            return;
        }

        foreach (var part in existing.Split(','))
        {
            if (string.Equals(part.Trim(), value, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
        }

        response.Headers.Vary = existing + ", " + value;
    }

    private static string VersionTag()
    {
        return ResourceVersion.Value;
    }
}
