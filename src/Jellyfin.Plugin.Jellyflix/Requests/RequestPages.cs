using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Fills the page of a title to request: summary, length, rating, genres, cast,
/// pictures and how far the request is. Actors who are not in the library get a page too.
/// </summary>
public partial class RequestPages
{
    private const string PersonPrefix = "0ae91c0d20";
    private const int MaxPictures = 5000;
    private const int MaxBytes = 5 * 1024 * 1024;
    private static readonly TimeSpan MaxWait = TimeSpan.FromSeconds(4);
    private static readonly TimeSpan PageAge = TimeSpan.FromSeconds(20);

    // Only pictures of titles and people that were shown: anybody can ask for a picture.
    private readonly ConcurrentDictionary<Guid, string> _photos = new();
    private readonly ConcurrentDictionary<Guid, string> _backdrops = new();
    private readonly MyRequests _requests;
    private readonly SeerrClient _seerr;
    private readonly RequestsChannel _channel;
    private readonly ILibraryManager _library;
    private readonly IServerApplicationHost _host;
    private readonly IHttpClientFactory _http;
    private readonly ILogger<RequestPages> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestPages"/> class.
    /// </summary>
    /// <param name="requests">Requests and details.</param>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="channel">The section.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="host">Server host, for its id.</param>
    /// <param name="http">HTTP client factory, for the pictures.</param>
    /// <param name="logger">Logger.</param>
    public RequestPages(MyRequests requests, SeerrClient seerr, RequestsChannel channel, ILibraryManager library, IServerApplicationHost host, IHttpClientFactory http, ILogger<RequestPages> logger)
    {
        _requests = requests;
        _seerr = seerr;
        _channel = channel;
        _library = library;
        _host = host;
        _http = http;
        _logger = logger;
    }

    /// <summary>
    /// Whether an id is the one of an actor of a page.
    /// </summary>
    /// <param name="id">Id.</param>
    /// <param name="tmdbId">TMDb id of the actor.</param>
    /// <returns>True for an actor.</returns>
    internal static bool TryGetPerson(Guid id, out int tmdbId)
    {
        var text = id.ToString("N");
        tmdbId = 0;
        return text.StartsWith(PersonPrefix, StringComparison.Ordinal)
            && int.TryParse(text.AsSpan(PersonPrefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out tmdbId);
    }

    /// <summary>
    /// Gets the id of the page of an actor.
    /// </summary>
    /// <param name="tmdbId">TMDb id.</param>
    /// <returns>The id.</returns>
    internal static Guid GetPersonId(int tmdbId)
        => Guid.ParseExact(PersonPrefix + tmdbId.ToString("D22", CultureInfo.InvariantCulture), "N");

    /// <summary>
    /// Completes the page of a title. Left as is when Seerr does not answer.
    /// </summary>
    /// <param name="page">The page.</param>
    /// <param name="externalId">Id of the title in the section.</param>
    /// <param name="user">User.</param>
    /// <param name="server">Address of the server for an app that shows formatted summaries, null for the others.</param>
    /// <param name="problem">Why the last request did not work, or null.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Whether the title is requested, null when Seerr does not say.</returns>
    public async Task<bool?> FillAsync(BaseItemDto page, string? externalId, User user, string? server, string? problem, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(page);
        ArgumentNullException.ThrowIfNull(user);
        if (!RequestsChannel.TryParseId(externalId, out var isSeries, out var tmdbId))
        {
            return null;
        }

        SeerrDetails details;
        try
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            limit.CancelAfter(MaxWait);
            details = await _requests.GetDetailsAsync(isSeries, tmdbId, PageAge, limit.Token).ConfigureAwait(false);
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Jellyflix: no details for {Title}", page.Name);
            page.Overview = ((problem is null ? string.Empty : problem + "\n\n") + page.Overview).Trim();
            return null;
        }

        var french = _channel.IsFrench;
        var facts = new List<string>();
        if (details.Seasons > 0)
        {
            facts.Add(details.Seasons.ToString(CultureInfo.InvariantCulture) + (french ? " saison" : " season") + (details.Seasons > 1 ? "s" : string.Empty));
        }

        facts.AddRange(details.Genres.Take(3));
        var makers = string.Join(", ", details.Makers.Select(m => m.Name));
        var by = makers.Length == 0 ? string.Empty : (isSeries ? (french ? "Création : " : "Created by ") : french ? "Réalisation : " : "Directed by ") + makers;
        var overview = details.Overview.Length > 0 ? details.Overview : page.Overview ?? string.Empty;
        if (overview.Length == 0)
        {
            overview = french ? "Pas encore de résumé." : "No summary yet.";
        }

        var state = details.State;
        var requested = state is { IsActive: true };
        problem = requested ? null : problem;
        var art = Keep(_backdrops, page.Id, details.Backdrop);
        page.Overview = server is not null
            ? (art ? $"<div class=\"request-art\" style=\"--amb-art:url({Encode(server)}/Items/{page.Id:N}/Images/Backdrop?tag={GetTag(details.Backdrop)})\"></div>\n\n" : string.Empty)
                + (problem is null ? string.Empty : $"<p class=\"request-state request-failed\">{Encode(problem)}</p>\n\n")
                + (state is null ? string.Empty : $"<p class=\"request-state request-{state.Status}\">{Encode(state.Describe(french, DateTime.Today))}</p>{Bar(state)}\n\n")
                + (facts.Count == 0 && by.Length == 0 ? string.Empty : $"<p class=\"request-facts\">{Encode(string.Join(" · ", facts.Append(by).Where(t => t.Length > 0)))}</p>\n\n")
                + $"<p class=\"request-summary\">{Encode(overview)}</p>"
            : string.Join("\n\n", new[] { problem ?? string.Empty, state?.Describe(french, DateTime.Today) ?? string.Empty, string.Join(" · ", facts), overview, by }.Where(t => t.Length > 0));
        page.ProductionYear = details.Date?.Year ?? page.ProductionYear;
        page.PremiereDate = details.Date ?? page.PremiereDate;
        page.CommunityRating = details.Rating ?? page.CommunityRating;
        page.OfficialRating = details.Certification.Length > 0 ? details.Certification : page.OfficialRating;
        page.RunTimeTicks = details.Minutes is { } minutes ? TimeSpan.FromMinutes(minutes).Ticks : page.RunTimeTicks;
        page.Genres = [.. details.Genres];
        page.People = details.Cast.Select(p => ToPerson(p, user)).ToArray();
        if (art)
        {
            page.BackdropImageTags = [GetTag(details.Backdrop)];
        }

        if (page.UserData is { } data)
        {
            data.IsFavorite = requested;
            data.Likes = requested || problem is null;
        }

        return requested;
    }

    /// <summary>
    /// Gets the page of an actor.
    /// </summary>
    /// <param name="id">Id of the page.</param>
    /// <param name="tmdbId">TMDb id.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The page.</returns>
    public async Task<BaseItemDto> GetPersonAsync(Guid id, int tmdbId, CancellationToken cancellationToken)
    {
        var page = new BaseItemDto
        {
            Id = id,
            ServerId = _host.SystemId,
            Name = _channel.IsFrench ? "Acteur" : "Actor",
            Type = BaseItemKind.Person,
            ImageTags = [],
            BackdropImageTags = [],
            UserData = new UserItemDataDto { Key = id.ToString("N"), ItemId = id }
        };
        try
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            limit.CancelAfter(MaxWait);
            var person = await _seerr.GetPersonAsync(tmdbId, _channel.Language, limit.Token).ConfigureAwait(false);
            page.Name = person.Name.Length > 0 ? person.Name : page.Name;
            page.Overview = person.Biography.Length > 0 || _channel.Language == "en"
                ? person.Biography
                : (await _seerr.GetPersonAsync(tmdbId, "en", limit.Token).ConfigureAwait(false)).Biography;
            page.PremiereDate = DateTime.TryParseExact(person.Born, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var born) ? born.AddHours(12) : null;
            page.ProductionLocations = person.Place.Length > 0 ? [person.Place] : [];
            if (Keep(_photos, id, person.Photo))
            {
                page.ImageTags[ImageType.Primary] = GetTag(person.Photo);
                page.PrimaryImageAspectRatio = 2d / 3;
            }
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Jellyflix: no page for the actor {Id}", tmdbId);
        }

        return page;
    }

    /// <summary>
    /// Gets a picture of a page from TMDb.
    /// </summary>
    /// <param name="id">Id of the actor or of the title.</param>
    /// <param name="type">Kind of picture.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The picture, null when it is not one of these pages.</returns>
    public async Task<(byte[] Bytes, string Type)?> GetPictureAsync(Guid id, ImageType type, CancellationToken cancellationToken)
    {
        string? path = null;
        var size = type == ImageType.Backdrop ? "w1280" : "w342";
        if (!(type == ImageType.Primary && _photos.TryGetValue(id, out path)) && !(type == ImageType.Backdrop && _backdrops.TryGetValue(id, out path)))
        {
            return null;
        }

        try
        {
            using var client = _http.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
            client.MaxResponseContentBufferSize = MaxBytes;
            using var answer = await client.GetAsync(new Uri("https://image.tmdb.org/t/p/" + size + path), cancellationToken).ConfigureAwait(false);
            return answer.IsSuccessStatusCode && answer.Content.Headers.ContentType?.MediaType is "image/jpeg" or "image/png" or "image/webp"
                ? (await answer.Content.ReadAsByteArrayAsync(cancellationToken).ConfigureAwait(false), answer.Content.Headers.ContentType!.MediaType!)
                : null;
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Jellyflix: a picture of TMDb did not come");
            return null;
        }
    }

    // TMDb paths are a name and an extension: nothing else goes in an address.
    [GeneratedRegex(@"\A/[A-Za-z0-9_-]{1,100}\.(jpg|jpeg|png|webp)\z", RegexOptions.CultureInvariant)]
    private static partial Regex PicturePath();

    private static string GetTag(string path) => path.Trim('/').Split('.')[0];

    private static string Encode(string text) => WebUtility.HtmlEncode(text).ReplaceLineEndings(" ");

    private static string Bar(RequestState state)
        => state.Progress is { } progress
            ? string.Create(CultureInfo.InvariantCulture, $"<div class=\"request-bar\"><div style=\"width:{Math.Round(progress)}%\"></div></div>")
            : string.Empty;

    private static bool Keep(ConcurrentDictionary<Guid, string> pictures, Guid id, string path)
    {
        if (!PicturePath().IsMatch(path))
        {
            return false;
        }

        if (pictures.Count >= MaxPictures)
        {
            pictures.Clear();
        }

        pictures[id] = path;
        return true;
    }

    // Somebody of the library has a better page: with their titles.
    private BaseItemPerson ToPerson(SeerrDetails.Person person, User user)
    {
        var known = _library.GetPerson(person.Name);
        if (known is not null && known.HasImage(ImageType.Primary) && known.IsVisible(user))
        {
            return new BaseItemPerson { Id = known.Id, Name = person.Name, Role = person.Role, Type = PersonKind.Actor, PrimaryImageTag = known.Id.ToString("N") };
        }

        var id = GetPersonId(person.Id);
        return new BaseItemPerson { Id = id, Name = person.Name, Role = person.Role, Type = PersonKind.Actor, PrimaryImageTag = Keep(_photos, id, person.Photo) ? GetTag(person.Photo) : null };
    }
}
