using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix;
using Jellyfin.Plugin.Jellyflix.Configuration;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Primitives;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class IndexInjectionTests
{
    private const string Page = "<!doctype html><html><head><title>Jellyfin</title></head><body></body></html>";

    private sealed class MiddlewareResult
    {
        public required DefaultHttpContext Context { get; init; }

        public required MemoryStream Body { get; init; }

        public required bool NextCalled { get; init; }

        public required string SeenAcceptEncoding { get; init; }
    }

    [Fact]
    public void Inject_AddsTagsBeforeHeadEnd()
    {
        var result = IndexInjectionMiddleware.Inject(Page, "abc");
        Assert.Contains("../Jellyflix/jellyflix.css?v=abc", result);
        Assert.Contains("../Jellyflix/jellyflix.js?v=abc", result);
        Assert.True(result.IndexOf("jellyflix.js", System.StringComparison.Ordinal) < result.IndexOf("</head>", System.StringComparison.Ordinal));
    }

    [Fact]
    public void Inject_IsIdempotent()
    {
        var once = IndexInjectionMiddleware.Inject(Page, "abc");
        Assert.Same(once, IndexInjectionMiddleware.Inject(once, "abc"));
    }

    [Fact]
    public void Inject_LeavesPagesWithoutHeadUntouched()
    {
        const string fragment = "<div>no head here</div>";
        Assert.Same(fragment, IndexInjectionMiddleware.Inject(fragment, "abc"));
    }

    [Theory]
    [InlineData("GET", "/web/", true)]
    [InlineData("GET", "/web/index.html", true)]
    [InlineData("GET", "/jellyfin/web/", true)]
    [InlineData("GET", "/jellyfin/web/index.html", true)]
    [InlineData("HEAD", "/web/", false)]
    [InlineData("POST", "/web/", false)]
    [InlineData("GET", "/web/main.jellyfin.bundle.js", false)]
    [InlineData("GET", "/Items", false)]
    public void IsIndexRequest_MatchesOnlyTheIndexPage(string method, string path, bool expected)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = method;
        context.Request.Path = path;
        Assert.Equal(expected, IndexInjectionMiddleware.IsIndexRequest(context.Request));
    }

    [Fact]
    public void Inject_KeepsTheRestOfThePage()
    {
        var result = IndexInjectionMiddleware.Inject(Page, "abc");
        Assert.StartsWith("<!doctype html><html><head><title>Jellyfin</title>", result, System.StringComparison.Ordinal);
        Assert.EndsWith("</head><body></body></html>", result, System.StringComparison.Ordinal);
    }

    [Fact]
    public void Inject_UsesTheVersionForCacheBusting()
    {
        Assert.NotEqual(IndexInjectionMiddleware.Inject(Page, "a1"), IndexInjectionMiddleware.Inject(Page, "b2"));
    }

    [Fact]
    public void Inject_FindsUpperCaseHeadTag()
    {
        const string upper = "<html><HEAD><title>x</title></HEAD><body></body></html>";
        var result = IndexInjectionMiddleware.Inject(upper, "v1");
        Assert.Contains("data-jellyflix", result);
        Assert.True(result.IndexOf("jellyflix.js", StringComparison.Ordinal) < result.IndexOf("</HEAD>", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("gzip", "gzip")]
    [InlineData("br", "br")]
    [InlineData("deflate", "deflate")]
    [InlineData("gzip, deflate, br", "br")]
    [InlineData("br;q=0, gzip;q=0.5", "gzip")]
    [InlineData("identity", null)]
    [InlineData("*", "br")]
    public void SelectEncoding_ChoosesSupportedEncoding(string header, string? expected)
    {
        Assert.Equal(expected, IndexInjectionMiddleware.SelectEncoding(new StringValues(header)));
    }

    [Theory]
    [InlineData("br;q=0, *;q=0.5", "gzip")]
    [InlineData("br;q=0, gzip;q=0, *;q=0.5", "deflate")]
    [InlineData("br;q=0, gzip;q=0, deflate;q=0, *;q=0.5", null)]
    [InlineData("*;q=0", null)]
    [InlineData("br;q=0, gzip;q=0.8", "gzip")]
    [InlineData("x-gzip", "gzip")]
    [InlineData("x-gzip;q=0, *;q=0.5", "br")]
    [InlineData("br;q=0, x-gzip;q=0, *;q=0.5", "deflate")]
    [InlineData("gzip;q=0, deflate;q=0.5, *;q=0.8", "br")]
    public void SelectEncoding_RespectsExplicitZeroAndWildcard(string header, string? expected)
    {
        Assert.Equal(expected, IndexInjectionMiddleware.SelectEncoding(new StringValues(header)));
    }

    [Theory]
    [InlineData("gzip")]
    [InlineData("br")]
    [InlineData("deflate")]
    public async Task Middleware_CompressesPatchedHtmlForAcceptedEncoding(string encoding)
    {
        var result = await RunAsync(Page, acceptEncoding: encoding);
        Assert.Equal(200, result.Context.Response.StatusCode);
        Assert.Equal(encoding, result.Context.Response.Headers.ContentEncoding.ToString());
        Assert.Contains("Accept-Encoding", result.Context.Response.Headers.Vary.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.Equal("no-cache", result.Context.Response.Headers.CacheControl.ToString());
        Assert.StartsWith("text/html", result.Context.Response.ContentType, StringComparison.OrdinalIgnoreCase);
        Assert.False(string.IsNullOrEmpty(result.Context.Response.Headers.ETag.ToString()));

        // Upstream was asked for an uncompressed body, then the original header was restored.
        Assert.Equal(string.Empty, result.SeenAcceptEncoding);
        Assert.Equal(encoding, result.Context.Request.Headers.AcceptEncoding.ToString());

        var compressed = result.Body.ToArray();
        Assert.Equal(compressed.Length, result.Context.Response.ContentLength);
        var decompressed = Decompress(compressed, encoding);
        var html = Encoding.UTF8.GetString(decompressed);
        Assert.Contains("data-jellyflix", html, StringComparison.Ordinal);
        Assert.Contains("../Jellyflix/jellyflix.css", html, StringComparison.Ordinal);
        Assert.Contains("../Jellyflix/jellyflix.js", html, StringComparison.Ordinal);
        Assert.True(html.IndexOf("jellyflix.js", StringComparison.Ordinal) < html.IndexOf("</head>", StringComparison.Ordinal));
        Assert.StartsWith("<!doctype html><html><head><title>Jellyfin</title>", html, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Middleware_IdentityWhenNoEncodingAccepted()
    {
        var result = await RunAsync(Page);
        Assert.Equal(200, result.Context.Response.StatusCode);
        Assert.True(StringValues.IsNullOrEmpty(result.Context.Response.Headers.ContentEncoding));
        var html = Encoding.UTF8.GetString(result.Body.ToArray());
        Assert.Contains("data-jellyflix", html, StringComparison.Ordinal);
        Assert.Equal(result.Body.Length, result.Context.Response.ContentLength);
        Assert.Equal("no-cache", result.Context.Response.Headers.CacheControl.ToString());
        Assert.False(string.IsNullOrEmpty(result.Context.Response.Headers.ETag.ToString()));
    }

    [Theory]
    [InlineData("gzip")]
    [InlineData("br")]
    public async Task Middleware_EtagIsStableAndIfNoneMatchReturns304(string encoding)
    {
        var first = await RunAsync(Page, acceptEncoding: encoding);
        var etag = first.Context.Response.Headers.ETag.ToString();
        Assert.False(string.IsNullOrEmpty(etag));

        var second = await RunAsync(Page, acceptEncoding: encoding);
        Assert.Equal(etag, second.Context.Response.Headers.ETag.ToString());

        var third = await RunAsync(Page, acceptEncoding: encoding, ifNoneMatch: etag);
        Assert.Equal(304, third.Context.Response.StatusCode);
        Assert.Equal(etag, third.Context.Response.Headers.ETag.ToString());
        Assert.Equal("no-cache", third.Context.Response.Headers.CacheControl.ToString());
        Assert.Equal(0, third.Body.Length);
        Assert.Null(third.Context.Response.ContentLength);
        Assert.True(StringValues.IsNullOrEmpty(third.Context.Response.Headers.ContentEncoding));
        Assert.True(third.NextCalled);
    }

    [Fact]
    public async Task Middleware_DifferentContentHasDifferentEtag()
    {
        var first = await RunAsync(Page);
        var second = await RunAsync("<!doctype html><html><head><title>Other</title></head><body></body></html>");
        Assert.NotEqual(first.Context.Response.Headers.ETag.ToString(), second.Context.Response.Headers.ETag.ToString());
    }

    [Fact]
    public async Task Middleware_DisabledDoesNotInject()
    {
        var result = await RunAsync(Page, acceptEncoding: "gzip", enabled: false);
        Assert.Equal(Page, Encoding.UTF8.GetString(result.Body.ToArray()));
        Assert.True(StringValues.IsNullOrEmpty(result.Context.Response.Headers.ContentEncoding));
        Assert.True(StringValues.IsNullOrEmpty(result.Context.Response.Headers.ETag));
        Assert.Equal("gzip", result.SeenAcceptEncoding);
    }

    [Fact]
    public async Task Middleware_DoesNotPatchNonHtml()
    {
        var result = await RunAsync("plain body", acceptEncoding: "gzip", contentType: "text/plain");
        Assert.Equal("plain body", Encoding.UTF8.GetString(result.Body.ToArray()));
        Assert.True(StringValues.IsNullOrEmpty(result.Context.Response.Headers.ContentEncoding));
        Assert.True(StringValues.IsNullOrEmpty(result.Context.Response.Headers.ETag));
    }

    [Fact]
    public async Task Middleware_PassesThroughUpstreamCompressedResponse()
    {
        var raw = Encoding.UTF8.GetBytes(Page);
        byte[] compressed;
        using (var ms = new MemoryStream())
        {
            using (var gz = new GZipStream(ms, CompressionLevel.Fastest, leaveOpen: true))
            {
                gz.Write(raw, 0, raw.Length);
            }

            compressed = ms.ToArray();
        }

        var context = new DefaultHttpContext();
        context.Request.Method = "GET";
        context.Request.Path = "/web/";
        context.Request.Headers.AcceptEncoding = "gzip";
        var body = new MemoryStream();
        context.Response.Body = body;
        RequestDelegate next = c =>
        {
            c.Response.StatusCode = 200;
            c.Response.ContentType = "text/html; charset=utf-8";
            c.Response.Headers.ContentEncoding = "gzip";
            return c.Response.Body.WriteAsync(compressed, 0, compressed.Length);
        };
        var middleware = new IndexInjectionMiddleware(next, NullLogger<IndexInjectionMiddleware>.Instance);
        await middleware.HandleAsync(context, new PluginConfiguration { Enabled = true });
        Assert.Equal(compressed, body.ToArray());
        Assert.Equal("gzip", context.Response.Headers.ContentEncoding.ToString());
    }

    private static async Task<MiddlewareResult> RunAsync(
        string html,
        string? acceptEncoding = null,
        string? ifNoneMatch = null,
        bool enabled = true,
        string contentType = "text/html; charset=utf-8")
    {
        var context = new DefaultHttpContext();
        context.Request.Method = "GET";
        context.Request.Path = "/web/";
        if (acceptEncoding is not null)
        {
            context.Request.Headers.AcceptEncoding = acceptEncoding;
        }

        if (ifNoneMatch is not null)
        {
            context.Request.Headers.IfNoneMatch = ifNoneMatch;
        }

        var body = new MemoryStream();
        context.Response.Body = body;
        var seenAcceptEncoding = string.Empty;
        RequestDelegate next = c =>
        {
            seenAcceptEncoding = c.Request.Headers.AcceptEncoding.ToString();
            c.Response.StatusCode = 200;
            c.Response.ContentType = contentType;
            if (contentType.StartsWith("text/html", StringComparison.OrdinalIgnoreCase))
            {
                var bytes = Encoding.UTF8.GetBytes(html);
                c.Response.ContentLength = bytes.Length;
                return c.Response.Body.WriteAsync(bytes, 0, bytes.Length);
            }

            var plain = Encoding.UTF8.GetBytes(html);
            c.Response.ContentLength = plain.Length;
            return c.Response.Body.WriteAsync(plain, 0, plain.Length);
        };

        var middleware = new IndexInjectionMiddleware(next, NullLogger<IndexInjectionMiddleware>.Instance);
        await middleware.HandleAsync(context, new PluginConfiguration { Enabled = enabled });
        return new MiddlewareResult
        {
            Context = context,
            Body = body,
            NextCalled = true,
            SeenAcceptEncoding = seenAcceptEncoding
        };
    }

    private static byte[] Decompress(byte[] data, string encoding)
    {
        using var input = new MemoryStream(data);
        using Stream decompressor = encoding switch
        {
            "br" => new BrotliStream(input, CompressionMode.Decompress),
            "gzip" => new GZipStream(input, CompressionMode.Decompress),
            _ => new ZLibStream(input, CompressionMode.Decompress)
        };
        using var output = new MemoryStream();
        decompressor.CopyTo(output);
        return output.ToArray();
    }
}
