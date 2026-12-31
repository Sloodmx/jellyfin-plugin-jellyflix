using System;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Api;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Controller.Library;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public class TvLogoTests
{
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2];

    [Theory]
    [InlineData("https://cdn.example.com/logo.png?token=secret", "", "url(\"../Jellyflix/TvLogo?fallback=true&v=")]
    [InlineData("", "https://cdn.example.com/logo.png?token=secret", "url(\"../Jellyflix/TvLogo?fallback=true&v=")]
    [InlineData("/tv.png", "/brand.png", "url(\"/tv.png\")")]
    [InlineData("", "/brand.png", "url(\"/brand.png\")")]
    public void Css_UsesTheTvLogoThenTheBrandLogo(string tv, string brand, string expected)
    {
        var css = TvLogoCss.Build(new PluginConfiguration { TvLogoUrl = tv, BrandLogoUrl = brand });

        Assert.Contains(expected, css, StringComparison.Ordinal);
        Assert.DoesNotContain("example.com", css, StringComparison.Ordinal);
        Assert.DoesNotContain("secret", css, StringComparison.Ordinal);
    }

    [Fact]
    public void Css_IsEmptyWithoutALogo()
    {
        Assert.Empty(TvLogoCss.Build(null));
        Assert.Empty(TvLogoCss.Build(new PluginConfiguration()));
        Assert.Empty(TvLogoCss.Build(new PluginConfiguration { TvLogoUrl = "javascript:alert(1)" }));
    }

    [Fact]
    public void Css_ChangesAddressWithTheSetting()
        => Assert.NotEqual(
            TvLogoCss.Build(new PluginConfiguration { TvLogoUrl = "https://example.com/a.png" }),
            TvLogoCss.Build(new PluginConfiguration { TvLogoUrl = "https://example.com/b.png" }));

    [Fact]
    public void Css_CannotBeInjected()
    {
        var css = TvLogoCss.Build(new PluginConfiguration { TvLogoUrl = "/a\")}*{color:red}/*</style>'\u00e9.png" });

        Assert.Contains("url(\"/a\\22 \\29 \\7d \\2a \\7b color:red\\7d /\\2a \\3c /style\\3e \\27 \\e9 .png\")", css, StringComparison.Ordinal);
        Assert.Equal(1, css.Split('{').Length - 1);
        Assert.Equal(1, css.Split('}').Length - 1);
    }

    [Fact]
    public async Task Logos_AreFetchedOnceAndKeptApart()
    {
        using var host = new LogoHost();
        using var plugin = new PluginScope(c =>
        {
            c.BrandLogoUrl = host.Url + "brand.png";
            c.TvLogoUrl = host.Url + "tv.png";
        });

        for (var i = 0; i < 2; i++)
        {
            Assert.Equal('b', LastByte(await NewController().GetBrandLogo(CancellationToken.None)));
            Assert.Equal('t', LastByte(await NewController().GetTvLogo(false, CancellationToken.None)));
        }

        Assert.Equal(2, host.Requests);
    }

    [Fact]
    public async Task TvLogo_UsesTheBrandLogoWhenEmpty()
    {
        using var host = new LogoHost();
        using var plugin = new PluginScope(c => c.BrandLogoUrl = host.Url + "brand.png");

        Assert.Equal('b', LastByte(await NewController().GetTvLogo(true, CancellationToken.None)));
    }

    [Theory]
    [InlineData("missing.png")]
    [InlineData("page.html")]
    [InlineData("moved.png")]
    public async Task TvLogo_FallsBackToJellyfinOnlyWhenAsked(string file)
    {
        using var host = new LogoHost();
        using var plugin = new PluginScope(c => c.TvLogoUrl = host.Url + file);

        Assert.IsType<NotFoundResult>(await NewController().GetTvLogo(false, CancellationToken.None));
        var controller = NewController();
        var result = await controller.GetTvLogo(true, CancellationToken.None);

        Assert.Equal("image/png", Assert.IsType<FileStreamResult>(result).ContentType);
        Assert.Equal("no-store", controller.Response.Headers.CacheControl.ToString());
        Assert.Equal(1, host.Requests);
    }

    private static char LastByte(ActionResult result)
        => (char)Assert.IsType<FileContentResult>(result).FileContents[^1];

    private static JellyflixController NewController()
        => new(DispatchProxy.Create<ILibraryManager, DelegateLibraryProxy>(), null!, NullLogger<JellyflixController>.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };

    /// <summary>A local image host: one port per test, so nothing is cached between tests.</summary>
    private sealed class LogoHost : IDisposable
    {
        private readonly HttpListener _listener = new();
        private int _requests;

        public LogoHost()
        {
            using (var probe = new TcpListener(IPAddress.Loopback, 0))
            {
                probe.Start();
                Url = $"http://127.0.0.1:{((IPEndPoint)probe.LocalEndpoint).Port}/";
            }

            _listener.Prefixes.Add(Url);
            _listener.Start();
            _ = Task.Run(ServeAsync);
        }

        public string Url { get; }

        public int Requests => Volatile.Read(ref _requests);

        public void Dispose() => _listener.Close();

        private async Task ServeAsync()
        {
            while (_listener.IsListening)
            {
                HttpListenerContext context;
                try
                {
                    context = await _listener.GetContextAsync();
                }
                catch (Exception ex) when (ex is HttpListenerException or ObjectDisposedException)
                {
                    return;
                }

                Interlocked.Increment(ref _requests);
                byte[] body = [];
                switch (context.Request.Url!.AbsolutePath)
                {
                    case "/brand.png":
                        body = [.. Png, (byte)'b'];
                        break;
                    case "/tv.png":
                        body = [.. Png, (byte)'t'];
                        break;
                    case "/page.html":
                        body = Encoding.UTF8.GetBytes("<html></html>");
                        break;
                    case "/moved.png":
                        context.Response.StatusCode = 302;
                        context.Response.RedirectLocation = Url + "tv.png";
                        break;
                    default:
                        context.Response.StatusCode = 404;
                        break;
                }

                context.Response.OutputStream.Write(body);
                context.Response.Close();
            }
        }
    }
}
