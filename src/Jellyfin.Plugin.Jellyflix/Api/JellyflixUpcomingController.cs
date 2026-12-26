using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Net.Mime;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Net;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Upcoming (unaired) episodes for a series, for the signed-in user.
/// </summary>
[ApiController]
[Route("Jellyflix/Upcoming")]
[Authorize]
public class JellyflixUpcomingController : ControllerBase
{
    private readonly ILibraryManager _libraryManager;
    private readonly IAuthorizationContext _auth;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<JellyflixUpcomingController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixUpcomingController"/> class.
    /// </summary>
    /// <param name="libraryManager">Library manager.</param>
    /// <param name="auth">Authorization context used to resolve the signed-in user.</param>
    /// <param name="httpClientFactory">HTTP client factory for the TMDb fallback.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixUpcomingController(
        ILibraryManager libraryManager,
        IAuthorizationContext auth,
        IHttpClientFactory httpClientFactory,
        ILogger<JellyflixUpcomingController> logger)
    {
        _libraryManager = libraryManager;
        _auth = auth;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    /// <summary>
    /// Gets the unaired episodes of a series that Jellyfin's metadata providers
    /// created as virtual placeholders (for example TMDb's import of upcoming
    /// episodes). Returned even when the user has not enabled "show missing
    /// episodes" in Jellyfin, so they can be shown with their air date.
    /// </summary>
    /// <param name="seriesId">Series id.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Upcoming episodes, soonest first.</returns>
    [HttpGet("{seriesId:guid}")]
    [Produces(MediaTypeNames.Application.Json)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<IReadOnlyList<UpcomingEpisodeDto>>> GetUpcoming(
        [FromRoute] Guid seriesId,
        CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "private, no-cache";
        var info = await _auth.GetAuthorizationInfo(HttpContext).ConfigureAwait(false);
        var user = info.User;
        if (user is null)
        {
            return Forbid();
        }

        var series = _libraryManager.GetItemById<Series>(seriesId, user);
        if (series is null || !series.IsVisibleStandalone(user))
        {
            return Ok(Array.Empty<UpcomingEpisodeDto>());
        }

        var query = new InternalItemsQuery(user)
        {
            AncestorWithPresentationUniqueKey = null,
            SeriesPresentationUniqueKey = series.GetPresentationUniqueKey(),
            IncludeItemTypes = [BaseItemKind.Episode],
            OrderBy =
            [
                (ItemSortBy.ParentIndexNumber, SortOrder.Ascending),
                (ItemSortBy.IndexNumber, SortOrder.Ascending)
            ],
            DtoOptions = new DtoOptions(false)
            {
                EnableImages = false,
                EnableUserData = false
            }
        };

        cancellationToken.ThrowIfCancellationRequested();
        var episodes = _libraryManager.GetItemList(query).OfType<Episode>();
        var local = SelectUpcoming(episodes);
        if (local.Count > 0)
        {
            return Ok(local);
        }

        var apiKey = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
        if (apiKey.Length > 0
            && series.TryGetProviderId(MediaBrowser.Model.Entities.MetadataProvider.Tmdb, out var tmdbId)
            && !string.IsNullOrWhiteSpace(tmdbId))
        {
            try
            {
                var language = series.GetPreferredMetadataLanguage();
                if (string.IsNullOrWhiteSpace(language))
                {
                    language = "en-US";
                }

                var remote = await TmdbUpcomingService
                    .GetAsync(_httpClientFactory, apiKey, tmdbId!, language, cancellationToken)
                    .ConfigureAwait(false);
                if (remote.Count > 0)
                {
                    return Ok(remote);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex) when (ex is HttpRequestException or JsonException or OperationCanceledException or InvalidOperationException)
            {
                _logger.LogWarning(ex, "Jellyflix Upcoming: TMDb fallback unavailable");
            }
        }

        return Ok(local);
    }

    /// <summary>
    /// Keeps virtual unaired episodes and converts them into the small DTO
    /// consumed by the web client.
    /// </summary>
    /// <param name="episodes">Candidate episodes.</param>
    /// <returns>Upcoming episodes, sorted by season and episode number.</returns>
    internal static IReadOnlyList<UpcomingEpisodeDto> SelectUpcoming(IEnumerable<Episode> episodes)
    {
        ArgumentNullException.ThrowIfNull(episodes);
        return episodes
            .Where(e => string.IsNullOrEmpty(e.Path) && e.IsUnaired && e.PremiereDate.HasValue)
            .OrderBy(e => e.ParentIndexNumber ?? int.MaxValue)
            .ThenBy(e => e.IndexNumber ?? int.MaxValue)
            .ThenBy(e => e.PremiereDate)
            .Select(e =>
            {
                var seasonId = e.SeasonId;
                if (seasonId == Guid.Empty)
                {
                    seasonId = e.FindSeasonId();
                }

                var seasonName = string.IsNullOrWhiteSpace(e.SeasonName) ? e.FindSeasonName() : e.SeasonName;
                return new UpcomingEpisodeDto
                {
                    Id = e.Id.ToString("N", CultureInfo.InvariantCulture),
                    Name = e.Name ?? string.Empty,
                    IndexNumber = e.IndexNumber,
                    ParentIndexNumber = e.ParentIndexNumber,
                    SeasonId = seasonId == Guid.Empty ? null : seasonId.ToString("N", CultureInfo.InvariantCulture),
                    SeasonName = seasonName,
                    PremiereDate = e.PremiereDate,
                    AirDate = e.PremiereDate.GetValueOrDefault().ToLocalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    Overview = e.Overview ?? string.Empty
                };
            })
            .ToList();
    }
}

/// <summary>
/// One upcoming episode, with only what the episode list needs.
/// </summary>
public class UpcomingEpisodeDto
{
    /// <summary>Gets or sets the item id.</summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>Gets or sets the episode title (empty when metadata has none yet).</summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>Gets or sets the episode number in its season.</summary>
    public int? IndexNumber { get; set; }

    /// <summary>Gets or sets the season number.</summary>
    public int? ParentIndexNumber { get; set; }

    /// <summary>Gets or sets the season id.</summary>
    public string? SeasonId { get; set; }

    /// <summary>Gets or sets the season name.</summary>
    public string? SeasonName { get; set; }

    /// <summary>Gets or sets the air date.</summary>
    public DateTime? PremiereDate { get; set; }

    /// <summary>Gets or sets the calendar air date (yyyy-MM-dd), free of timezone shifts.</summary>
    public string? AirDate { get; set; }

    /// <summary>Gets or sets the synopsis, when metadata has one.</summary>
    public string Overview { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating that this is a future placeholder, never playable.</summary>
    public bool IsUpcoming { get; set; } = true;
}
