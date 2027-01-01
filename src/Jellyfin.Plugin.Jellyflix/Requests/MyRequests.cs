using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Api;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// The requests of a user and the details of titles, as Seerr has them.
/// </summary>
public class MyRequests
{
    private const int MaxRequests = 30;
    private const int MaxDetails = 1000;
    private static readonly TimeSpan KeepList = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan KeepFresh = TimeSpan.FromSeconds(3);
    private static readonly TimeSpan KeepDetails = TimeSpan.FromHours(6);
    private static readonly TimeSpan ShowAvailable = TimeSpan.FromDays(3);
    private static readonly TimeSpan ShowDeclined = TimeSpan.FromDays(7);

    // Downloading first, what needs nothing anymore last.
    private static readonly string[] Order =
    [
        RequestState.Importing, RequestState.Downloading, RequestState.Available, RequestState.Partial, RequestState.Searching,
        RequestState.Pending, RequestState.Unreleased, RequestState.Failed, RequestState.Declined
    ];

    private readonly ConcurrentDictionary<Guid, (Task<IReadOnlyList<Entry>> Entries, DateTime Until)> _lists = new();
    private readonly ConcurrentDictionary<(bool Series, int Id, string Language), (SeerrDetails Details, DateTime Read)> _details = new();
    private readonly SeerrClient _seerr;
    private readonly ILibraryManager _library;
    private readonly IUserManager _users;
    private readonly IServerConfigurationManager _config;
    private readonly IHttpClientFactory _http;
    private readonly ILogger<MyRequests> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="MyRequests"/> class.
    /// </summary>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="config">Server configuration, for the language and the country.</param>
    /// <param name="http">HTTP client factory, for TMDb.</param>
    /// <param name="logger">Logger.</param>
    public MyRequests(SeerrClient seerr, ILibraryManager library, IUserManager users, IServerConfigurationManager config, IHttpClientFactory http, ILogger<MyRequests> logger)
    {
        _seerr = seerr;
        _library = library;
        _users = users;
        _config = config;
        _http = http;
        _logger = logger;
    }

    private string Language => (_config.Configuration.UICulture ?? "en").Split('-', '_')[0].ToLowerInvariant();

    /// <summary>
    /// Gets the requests of a user, without the old ones.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="cancellationToken">Stops waiting, not the shared question.</param>
    /// <param name="fresh">Whether the user may just have requested something elsewhere.</param>
    /// <returns>The requests, empty without a Seerr account.</returns>
    public Task<IReadOnlyList<Entry>> GetAsync(Guid userId, CancellationToken cancellationToken, bool fresh = false)
    {
        if (!_seerr.IsConfigured)
        {
            return Task.FromResult<IReadOnlyList<Entry>>([]);
        }

        if (!_lists.TryGetValue(userId, out var known) || known.Until < DateTime.UtcNow || known.Entries.IsFaulted
            || (fresh && known.Entries.IsCompleted && known.Until - KeepList + KeepFresh < DateTime.UtcNow))
        {
            known = (LoadAsync(userId), DateTime.UtcNow + KeepList);
            _lists[userId] = known;
        }

        return known.Entries.WaitAsync(cancellationToken);
    }

    /// <summary>
    /// Forgets the requests of a user, who just made one.
    /// </summary>
    /// <param name="userId">User.</param>
    public void Forget(Guid userId) => _lists.TryRemove(userId, out _);

    /// <summary>
    /// Asks Seerr again about a title the next time. Its texts stay, for when Seerr is down.
    /// </summary>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="tmdbId">TMDb id.</param>
    public void Expire(bool isSeries, int tmdbId)
    {
        var key = (isSeries, tmdbId, Language);
        if (_details.TryGetValue(key, out var known))
        {
            _details.TryUpdate(key, (known.Details, DateTime.MinValue), known);
        }
    }

    /// <summary>
    /// Gets the details of a title, with a summary in another language when it has none.
    /// </summary>
    /// <param name="isSeries">Whether it is a series.</param>
    /// <param name="tmdbId">TMDb id.</param>
    /// <param name="maxAge">How old a known answer may be.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The details.</returns>
    public async Task<SeerrDetails> GetDetailsAsync(bool isSeries, int tmdbId, TimeSpan maxAge, CancellationToken cancellationToken)
    {
        var language = Language;
        var key = (isSeries, tmdbId, language);
        if (_details.TryGetValue(key, out var known) && DateTime.UtcNow - known.Read < maxAge)
        {
            return known.Details;
        }

        var country = _config.Configuration.MetadataCountryCode;
        var details = await _seerr.GetDetailsAsync(isSeries, tmdbId, language, country, cancellationToken).ConfigureAwait(false);
        if (details.Overview.Length == 0)
        {
            details = details with { Overview = known.Details?.Overview is { Length: > 0 } before ? before : await FindOverviewAsync(isSeries, tmdbId, language, country, cancellationToken).ConfigureAwait(false) };
        }

        if (_details.Count >= MaxDetails)
        {
            _details.Clear();
        }

        _details[key] = (details, DateTime.UtcNow);
        return details;
    }

    private async Task<string> FindOverviewAsync(bool isSeries, int tmdbId, string language, string? country, CancellationToken cancellationToken)
    {
        try
        {
            if (language != "en" && (await _seerr.GetDetailsAsync(isSeries, tmdbId, "en", country, cancellationToken).ConfigureAwait(false)).Overview is { Length: > 0 } english)
            {
                return english;
            }

            var apiKey = (Plugin.Instance?.Configuration.TmdbApiKey ?? string.Empty).Trim();
            return apiKey.Length == 0
                ? string.Empty
                : await TmdbOverviewService.GetAsync(_http, apiKey, isSeries ? "tv" : "movie", tmdbId, language, cancellationToken).ConfigureAwait(false) ?? string.Empty;
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Jellyflix: no summary for {Id}", tmdbId);
            return string.Empty;
        }
    }

    private async Task<IReadOnlyList<Entry>> LoadAsync(Guid userId)
    {
        var requests = await _seerr.GetRequestsAsync(userId, CancellationToken.None).ConfigureAwait(false);
        var user = _users.GetUserById(userId);
        var now = DateTime.UtcNow;
        var entries = await Task.WhenAll(requests
            .OrderBy(r => r.Status == 3)
            .ThenByDescending(r => r.Id)
            .Where(r => r.Read(null, now) is { } state
                && !(state.Status == RequestState.Available && now - r.Updated > ShowAvailable)
                && !(state.Status is RequestState.Declined or RequestState.Failed && now - r.Updated > ShowDeclined))
            .DistinctBy(r => (r.IsSeries, r.TmdbId))
            .Take(MaxRequests)
            .Select(async request =>
            {
                SeerrDetails? details = null;
                try
                {
                    details = await GetDetailsAsync(request.IsSeries, request.TmdbId, KeepDetails, CancellationToken.None).ConfigureAwait(false);
                }
                catch (Exception ex)
                {
                    _logger.LogDebug(ex, "Jellyflix: no details for the request {Id}", request.Id);
                    details = _details.TryGetValue((request.IsSeries, request.TmdbId, Language), out var old) ? old.Details : null;
                }

                return details is null ? null : new Entry(details, request.Read(details.Release, now)!, request.Created, FindItem(request.ItemId, user));
            })).ConfigureAwait(false);
        if (entries.Contains(null))
        {
            // One is missing: ask again next time.
            Forget(userId);
        }

        return entries.OfType<Entry>()
            .OrderBy(e => Array.IndexOf(Order, e.State.Status))
            .ThenBy(e => e.State.MinutesLeft ?? int.MaxValue)
            .ThenBy(e => e.State.ReleaseDate ?? DateTime.MinValue)
            .ThenByDescending(e => e.Created)
            .ToList();
    }

    private Guid? FindItem(string id, Jellyfin.Database.Implementations.Entities.User? user)
        => Guid.TryParse(id, CultureInfo.InvariantCulture, out var item) && user is not null && _library.GetItemById<BaseItem>(item, user) is not null ? item : null;

    /// <summary>A request.</summary>
    /// <param name="Details">The title.</param>
    /// <param name="State">How far it is.</param>
    /// <param name="Created">When it was made.</param>
    /// <param name="ItemId">The title in the library, when this user may see it.</param>
    public sealed record Entry(SeerrDetails Details, RequestState State, DateTime Created, Guid? ItemId);
}
