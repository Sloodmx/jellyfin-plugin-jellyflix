using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Requests;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// The Seerr requests of the signed-in user.
/// </summary>
[ApiController]
[Route("Jellyflix")]
[Authorize]
public class JellyflixRequestsController : ControllerBase
{
    private static readonly TimeSpan MaxWait = TimeSpan.FromSeconds(10);
    private readonly MyRequests _requests;
    private readonly SeerrClient _seerr;
    private readonly ILogger<JellyflixRequestsController> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="JellyflixRequestsController"/> class.
    /// </summary>
    /// <param name="requests">The requests.</param>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="logger">Logger.</param>
    public JellyflixRequestsController(MyRequests requests, SeerrClient seerr, ILogger<JellyflixRequestsController> logger)
    {
        _requests = requests;
        _seerr = seerr;
        _logger = logger;
    }

    /// <summary>
    /// Gets the requests of the caller and how long is left for each.
    /// </summary>
    /// <param name="refresh">Whether to ask Seerr again: the user may just have requested something.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The requests, marked as failed when Seerr does not answer.</returns>
    [HttpGet("Requests")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<ActionResult<RequestListDto>> GetRequests([FromQuery] bool refresh, CancellationToken cancellationToken)
    {
        Response.Headers.CacheControl = "private, no-store";
        if (KnownAddressFilter.GetUserId(User) is not { } userId)
        {
            return Forbid();
        }

        var enabled = _seerr.IsConfigured && Plugin.Instance?.Configuration is not null;
        if (!enabled)
        {
            return Ok(new RequestListDto(false, []));
        }

        try
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            limit.CancelAfter(MaxWait);
            var entries = await _requests.GetAsync(userId, limit.Token, refresh).ConfigureAwait(false);
            return Ok(new RequestListDto(true, entries.Select(ToDto).ToList()));
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Jellyflix: Seerr did not give the requests");
            return Ok(new RequestListDto(true, [], true));
        }
    }

    private static RequestDto ToDto(MyRequests.Entry entry) => new(
        entry.Details.IsSeries ? "tv" : "movie",
        entry.Details.TmdbId,
        entry.Details.Name,
        entry.Details.Date?.Year,
        TmdbReleasesService.AddPoster(entry.Details.Poster) is { } poster ? "/" + poster : null,
        entry.State.Status,
        entry.State.Progress,
        entry.State.MinutesLeft,
        entry.State.ReleaseDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        entry.Created,
        entry.ItemId?.ToString("N"));
}

/// <summary>Requests of a user.</summary>
/// <param name="Enabled">Whether there is a Seerr server.</param>
/// <param name="Items">The requests, the ones to come first.</param>
/// <param name="Failed">Whether Seerr did not answer: not the same as no requests.</param>
public sealed record RequestListDto(bool Enabled, IReadOnlyList<RequestDto> Items, bool Failed = false);

/// <summary>A request.</summary>
/// <param name="Type">movie or tv.</param>
/// <param name="TmdbId">TMDb id.</param>
/// <param name="Title">Name.</param>
/// <param name="Year">Year of the first release.</param>
/// <param name="Poster">TMDb path of the poster.</param>
/// <param name="Status">See <see cref="RequestState"/>.</param>
/// <param name="Progress">Downloaded part, in percent.</param>
/// <param name="MinutesLeft">Minutes before the download ends.</param>
/// <param name="ReleaseDate">When a title that is not out can be found.</param>
/// <param name="RequestedAt">When it was requested.</param>
/// <param name="ItemId">The title in the library.</param>
public sealed record RequestDto(
    string Type,
    int TmdbId,
    string Title,
    int? Year,
    string? Poster,
    string Status,
    double? Progress,
    int? MinutesLeft,
    string? ReleaseDate,
    DateTime RequestedAt,
    string? ItemId);
