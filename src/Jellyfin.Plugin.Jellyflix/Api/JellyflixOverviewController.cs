using System.Net.Http;
using System.Net.Mime;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using MediaBrowser.Controller.Configuration;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Summary of a title that is not in the library, for the Seerr cards that have none.
/// </summary>
[ApiController]
[Route("Jellyflix/Overview")]
[Authorize]
public class JellyflixOverviewController : ControllerBase
{
    private static readonly Regex LanguageCode = new("^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}\\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IServerConfigurationManager _serverConfig;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixOverviewController"/> class.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory.</param>
    /// <param name="serverConfig">Server configuration, for the default language.</param>
    public JellyflixOverviewController(IHttpClientFactory httpClientFactory, IServerConfigurationManager serverConfig)
    {
        _httpClientFactory = httpClientFactory;
        _serverConfig = serverConfig;
    }

    /// <summary>
    /// Gets the summary of a TMDb title in the user's language, else in English,
    /// else in the title's own language. Empty when there is none or when no TMDb
    /// API key is set.
    /// </summary>
    /// <param name="type">tv, movie or collection.</param>
    /// <param name="id">TMDb id.</param>
    /// <param name="language">Language of the page, such as fr-CA.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The summary.</returns>
    [HttpGet("{type}/{id:int}")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status502BadGateway)]
    public async Task<ActionResult<OverviewDto>> Get(
        [FromRoute] string type,
        [FromRoute] int id,
        [FromQuery] string? language,
        CancellationToken cancellationToken)
    {
        if (!TmdbOverviewService.IsKnownType(type) || id <= 0)
        {
            return BadRequest();
        }

        Response.Headers.CacheControl = "no-store";
        var apiKey = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        if (apiKey.Length == 0)
        {
            return new OverviewDto();
        }

        var overview = await TmdbOverviewService
            .GetAsync(_httpClientFactory, apiKey, type, id, LanguageOr(language, _serverConfig.Configuration.PreferredMetadataLanguage), cancellationToken)
            .ConfigureAwait(false);
        return overview is null ? StatusCode(StatusCodes.Status502BadGateway) : new OverviewDto { Overview = overview };
    }

    /// <summary>
    /// Picks the first usable language code.
    /// </summary>
    /// <param name="language">Language asked for.</param>
    /// <param name="fallback">Language of the server.</param>
    /// <returns>A language code.</returns>
    internal static string LanguageOr(string? language, string? fallback)
        => language is not null && LanguageCode.IsMatch(language) ? language
            : fallback is not null && LanguageCode.IsMatch(fallback) ? fallback
            : "en";

    /// <summary>
    /// The answer.
    /// </summary>
    public class OverviewDto
    {
        /// <summary>Gets or sets the summary, empty when there is none.</summary>
        public string Overview { get; set; } = string.Empty;
    }
}
