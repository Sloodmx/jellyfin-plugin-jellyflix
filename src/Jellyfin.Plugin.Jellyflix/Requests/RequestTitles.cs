using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Requests the titles of <see cref="RequestsChannel"/> and finds others in Seerr.
/// </summary>
public class RequestTitles : IDisposable
{
    private const string SearchPrefix = "search|";
    private const int MaxFound = 16;
    private const int MaxAnswers = 200;

    // The app shows nothing, not even the library, before this has answered.
    private static readonly TimeSpan SearchTimeout = TimeSpan.FromSeconds(2);
    private static readonly TimeSpan KeepAnswer = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan KeepFound = TimeSpan.FromDays(7);

    private readonly ConcurrentDictionary<string, (Task<IReadOnlyList<SeerrClient.SeerrTitle>> Titles, DateTime Until)> _answers = new(StringComparer.Ordinal);
    private readonly SemaphoreSlim _creating = new(1, 1);
    private readonly SeerrClient _seerr;
    private readonly RequestsChannel _channel;
    private readonly ILibraryManager _library;
    private readonly IUserManager _users;
    private readonly IUserDataManager _userData;
    private readonly IDtoService _dtos;
    private readonly ILogger<RequestTitles> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestTitles"/> class.
    /// </summary>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="channel">The section.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="userData">User data manager.</param>
    /// <param name="dtos">DTO service.</param>
    /// <param name="logger">Logger.</param>
    public RequestTitles(
        SeerrClient seerr,
        RequestsChannel channel,
        ILibraryManager library,
        IUserManager users,
        IUserDataManager userData,
        IDtoService dtos,
        ILogger<RequestTitles> logger)
    {
        _seerr = seerr;
        _channel = channel;
        _library = library;
        _users = users;
        _userData = userData;
        _dtos = dtos;
        _logger = logger;
    }

    /// <summary>
    /// Requests a title for a user, and remembers the answer.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="item">The title.</param>
    /// <returns>Whether it is requested now.</returns>
    public async Task<bool> RequestAsync(Guid userId, BaseItem item)
    {
        ArgumentNullException.ThrowIfNull(item);
        if (!RequestsChannel.TryParseId(item.ExternalId, out var isSeries, out var tmdbId))
        {
            return false;
        }

        SeerrClient.Outcome outcome;
        try
        {
            // Not tied to the app: a request that left must be remembered.
            outcome = await _seerr.RequestAsync(userId, isSeries, tmdbId, CancellationToken.None).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: could not request {Title}", item.Name);
            outcome = SeerrClient.Outcome.Failed;
        }

        _answers.Clear();
        _channel.SetOutcome(userId, item.ExternalId, outcome);
        var requested = outcome is SeerrClient.Outcome.Sent or SeerrClient.Outcome.AlreadyRequested;
        if (_users.GetUserById(userId) is { } user)
        {
            // The same title can be in several lists, as different items.
            var key = RequestsChannel.GetTitleKey(item.ExternalId);
            foreach (var copy in GetItems(item.ChannelId).Where(i => i.ExternalId?.EndsWith(key, StringComparison.Ordinal) == true))
            {
                // The shared instance carries the user data that the apps are given.
                var shared = _library.GetItemById(copy.Id) ?? copy;
                var data = _userData.GetUserData(user, shared)!;
                data.IsFavorite = requested;

                // Also sent to the apps that listen: keeps the button of RequestsCss.
                data.Likes = requested;
                _userData.SaveUserData(user, shared, data, UserDataSaveReason.Import, CancellationToken.None);
            }
        }

        return requested;
    }

    /// <summary>
    /// Searches Seerr. The titles become items, so that the apps can open them.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="term">What the user typed.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The titles, empty when Seerr does not answer.</returns>
    public async Task<IReadOnlyList<BaseItemDto>> SearchAsync(Guid userId, string term, CancellationToken cancellationToken)
    {
        if (term.Trim().Length < 3 || !_channel.IsEnabledFor(userId.ToString("N")) || _users.GetUserById(userId) is not { } user)
        {
            return [];
        }

        try
        {
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            limit.CancelAfter(SearchTimeout);
            var titles = await AskAsync(term.Trim()).WaitAsync(limit.Token).ConfigureAwait(false);
            if (titles.Count == 0 || GetChannel() is not { } channel)
            {
                return [];
            }

            var items = new List<BaseItem>();
            await _creating.WaitAsync(limit.Token).ConfigureAwait(false);
            try
            {
                RemoveOld(channel);
                foreach (var title in titles.Take(MaxFound))
                {
                    items.Add(GetOrCreate(channel, title));
                    _channel.SetKnown(items[^1].ExternalId, title.IsRequested);
                }
            }
            finally
            {
                _creating.Release();
            }

            return _dtos.GetBaseItemDtos(items, new DtoOptions(), user);
        }
        catch (Exception ex)
        {
            if (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning(ex, "Jellyflix: could not search in Seerr");
            }

            return [];
        }
    }

    /// <inheritdoc />
    public void Dispose()
    {
        Dispose(true);
        GC.SuppressFinalize(this);
    }

    /// <summary>
    /// Releases resources.
    /// </summary>
    /// <param name="disposing">Whether managed resources are released.</param>
    protected virtual void Dispose(bool disposing)
    {
        if (disposing)
        {
            _creating.Dispose();
        }
    }

    // An answer that comes too late is there for the next time.
    private Task<IReadOnlyList<SeerrClient.SeerrTitle>> AskAsync(string term)
    {
        var key = _channel.Language + term.ToUpperInvariant();
        if (_answers.TryGetValue(key, out var known) && known.Until > DateTime.UtcNow && !known.Titles.IsFaulted && !known.Titles.IsCanceled)
        {
            return known.Titles;
        }

        if (_answers.Count >= MaxAnswers)
        {
            _answers.Clear();
        }

        var titles = _seerr.SearchAsync(term, _channel.Language, CancellationToken.None);
        _answers[key] = (titles, DateTime.UtcNow + KeepAnswer);
        return titles;
    }

    private Channel? GetChannel()
        => _library.GetItemList(new InternalItemsQuery { IncludeItemTypes = [BaseItemKind.Channel] })
            .OfType<Channel>().FirstOrDefault(c => c.Name == _channel.Name);

    private IReadOnlyList<BaseItem> GetItems(Guid channelId)
        => _library.GetItemList(new InternalItemsQuery { ChannelIds = [channelId], IncludeItemTypes = [BaseItemKind.Video], GroupByPresentationUniqueKey = false });

    // No parent: opening a list of the section removes the children it does not know.
    private BaseItem GetOrCreate(Channel channel, SeerrClient.SeerrTitle title)
    {
        var externalId = SearchPrefix + (title.IsSeries ? "tv|" : "movie|") + title.TmdbId.ToString(CultureInfo.InvariantCulture);
        var id = _library.GetNewItemId("Jellyflix " + _channel.Language + externalId, typeof(Video));
        if (_library.GetItemById(id) is { } known)
        {
            return known;
        }

        var item = new Video
        {
            Id = id,
            Name = title.Name,
            Overview = title.Overview,
            ExternalId = externalId,
            ChannelId = channel.Id,
            ProductionYear = title.Date?.Year,
            PremiereDate = title.Date,
            CommunityRating = title.Rating,
            DateCreated = DateTime.UtcNow,
            DateModified = DateTime.UtcNow
        };
        item.SetImagePath(ImageType.Primary, RequestsChannel.PosterBase + title.Poster);
        item.OnMetadataChanged();
        _library.CreateItem(item, null);
        return item;
    }

    private void RemoveOld(Channel channel)
    {
        var limit = DateTime.UtcNow - KeepFound;
        foreach (var item in GetItems(channel.Id).Where(i => i.DateCreated < limit && i.ExternalId?.StartsWith(SearchPrefix, StringComparison.Ordinal) == true))
        {
            _library.DeleteItem(item, new DeleteOptions { DeleteFileLocation = false, DeleteFromExternalProvider = false });
        }
    }
}
