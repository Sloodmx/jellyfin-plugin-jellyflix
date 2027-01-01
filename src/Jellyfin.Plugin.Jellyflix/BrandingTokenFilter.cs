using System;
using System.Linq;
using System.Text.RegularExpressions;
using MediaBrowser.Common.Extensions;
using MediaBrowser.Model.Branding;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// A TV often reaches the server by its local address and tv.css by the public
/// one, so the address of the stylesheet request is not the one its user signed
/// in from. The custom CSS sent to a Samsung TV therefore carries a token for
/// the address that asked for it, added to the tv.css import. Only the response
/// changes, never the saved CSS.
/// </summary>
public partial class BrandingTokenFilter : IActionFilter
{
    private readonly KnownAddressStore _addresses;
    private readonly TvStylesheetStore _stylesheets;

    /// <summary>
    /// Initializes a new instance of the <see cref="BrandingTokenFilter"/> class.
    /// </summary>
    /// <param name="addresses">Address store.</param>
    /// <param name="stylesheets">Which TVs are up to date.</param>
    public BrandingTokenFilter(KnownAddressStore addresses, TvStylesheetStore stylesheets)
    {
        _addresses = addresses;
        _stylesheets = stylesheets;
    }

    /// <inheritdoc />
    public void OnActionExecuting(ActionExecutingContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        // Branding page opened on the TV itself: do not save the token.
        foreach (var branding in context.ActionArguments.Values.OfType<BrandingOptionsDto>())
        {
            branding.CustomCss = SetToken(branding.CustomCss, null);
        }
    }

    /// <inheritdoc />
    public void OnActionExecuted(ActionExecutedContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        var http = context.HttpContext;

        // The client sends no account and no app name with this request.
        if (context.ActionDescriptor is not ControllerActionDescriptor { ControllerName: "Branding" }
            || context.Result is not ObjectResult result
            || !http.Request.Headers.UserAgent.ToString().Contains("Tizen", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        // The app asks for this when it starts, then reads the stylesheet.
        _stylesheets.Remember(http.GetNormalizedRemoteIP());
        if (Plugin.Instance?.Configuration is not { TvArt: true })
        {
            return;
        }

        var branding = result.Value as BrandingOptionsDto;
        var css = branding?.CustomCss ?? result.Value as string;
        if (css is null || !TvImport().IsMatch(css))
        {
            return;
        }

        css = SetToken(css, _addresses.CreateToken(http.GetNormalizedRemoteIP()));
        result.Value = branding is null
            ? css
            : new BrandingOptionsDto
            {
                LoginDisclaimer = branding.LoginDisclaimer,
                CustomCss = css,
                SplashscreenEnabled = branding.SplashscreenEnabled
            };
        http.Response.Headers.CacheControl = "private, no-store";
    }

    /// <summary>
    /// Sets the token of every tv.css import, or removes it. Everything else
    /// stays as written.
    /// </summary>
    /// <param name="css">Custom CSS.</param>
    /// <param name="token">Token, null to remove it.</param>
    /// <returns>The CSS.</returns>
    internal static string? SetToken(string? css, string? token)
        => css is null ? null : TvImport().Replace(css, match =>
        {
            if (!match.Groups["url"].Success)
            {
                return match.Value;
            }

            var query = match.Groups["query"].Value.Split('&', StringSplitOptions.RemoveEmptyEntries)
                .Where(p => !p.StartsWith("k=", StringComparison.Ordinal));
            if (token is not null)
            {
                query = query.Append("k=" + token);
            }
            else if (!match.Groups["query"].Value.Contains("k=", StringComparison.Ordinal))
            {
                return match.Value;
            }

            var joined = string.Join('&', query);
            return match.Groups["url"].Value + (joined.Length == 0 ? string.Empty : "?" + joined);
        });

    // Comments match first, without a group, so imports inside them are left alone.
    [GeneratedRegex("""/\*.*?\*/|(?<url>@import\s*(?:url\(\s*)?["']?[^"'()\s;?#]*/Jellyflix/tv\.css)(?=["')\s;?#]|$)(?:\?(?<query>[^"'()\s;#]*))?""", RegexOptions.IgnoreCase | RegexOptions.Singleline | RegexOptions.CultureInvariant)]
    private static partial Regex TvImport();
}
