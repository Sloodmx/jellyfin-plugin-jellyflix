using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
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
    private static readonly TimeSpan MineTimeout = TimeSpan.FromSeconds(5);
    private static readonly TimeSpan KeepAnswer = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan KeepFound = TimeSpan.FromDays(7);

    private readonly ConcurrentDictionary<string, (Task<IReadOnlyList<SeerrClient.SeerrTitle>> Titles, DateTime Until)> _answers = new(StringComparer.Ordinal);
    private readonly ConcurrentDictionary<(Guid User, string Title), Task<bool>> _asking = new();
    private readonly SemaphoreSlim _creating = new(1, 1);
    private readonly SeerrClient _seerr;
    private readonly RequestsChannel _channel;
    private readonly MyRequests _mine;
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
    /// <param name="mine">Requests of each user.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="userData">User data manager.</param>
    /// <param name="dtos">DTO service.</param>
    /// <param name="logger">Logger.</param>
    public RequestTitles(
        SeerrClient seerr,
        RequestsChannel channel,
        MyRequests mine,
        ILibraryManager library,
        IUserManager users,
        IUserDataManager userData,
        IDtoService dtos,
        ILogger<RequestTitles> logger)
    {
        _seerr = seerr;
        _channel = channel;
        _mine = mine;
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

        // Pressed again while Seerr is slow: the same request.
        var key = (userId, RequestsChannel.GetTitleKey(item.ExternalId ?? string.Empty));
        var mine = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var first = _asking.GetOrAdd(key, mine.Task);
        if (first != mine.Task)
        {
            return await first.ConfigureAwait(false);
        }

        var requested = false;
        try
        {
            requested = await SendAsync(userId, item).ConfigureAwait(false);
        }
        finally
        {
            _asking.TryRemove(key, out _);
            mine.SetResult(requested);
        }

        return requested;
    }

    /// <summary>
    /// Keeps whether a title is requested, for the button of its page.
    /// </summary>
    /// <param name="userId">User.</param>
    /// <param name="item">The title.</param>
    /// <param name="requested">Whether it is requested.</param>
    public void Mark(Guid userId, BaseItem item, bool requested)
    {
        ArgumentNullException.ThrowIfNull(item);
        if (_users.GetUserById(userId) is not { } user)
        {
            return;
        }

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

    private async Task<bool> SendAsync(Guid userId, BaseItem item)
    {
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
            outcome = await IsRequestedAsync(isSeries, tmdbId).ConfigureAwait(false) ? SeerrClient.Outcome.Sent : SeerrClient.Outcome.Failed;
        }

        _answers.Clear();
        _mine.Forget(userId);
        _mine.Expire(isSeries, tmdbId);
        _channel.SetOutcome(userId, item.ExternalId, outcome);
        var requested = outcome is SeerrClient.Outcome.Sent or SeerrClient.Outcome.AlreadyRequested;
        Mark(userId, item, requested);
        return requested;
    }

    // Seerr can take the request and answer too late.
    private async Task<bool> IsRequestedAsync(bool isSeries, int tmdbId)
    {
        try
        {
            using var limit = new CancellationTokenSource(SearchTimeout);
            return (await _mine.GetDetailsAsync(isSeries, tmdbId, TimeSpan.Zero, limit.Token).ConfigureAwait(false)).State is { IsActive: true };
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Jellyflix: Seerr does not say whether {Id} is requested", tmdbId);
            return false;
        }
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
            return await ToItemsAsync(titles.Take(MaxFound), user, limit.Token).ConfigureAwait(false);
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

    /// <summary>
    /// Makes items of titles, so that the apps can open them.
    /// </summary>
    /// <param name="titles">The titles.</param>
    /// <param name="user">User.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The items, in the same order.</returns>
    public async Task<IReadOnlyList<BaseItemDto>> ToItemsAsync(IEnumerable<SeerrClient.SeerrTitle> titles, User user, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(titles);
        var wanted = titles.ToList();
        if (wanted.Count == 0 || GetChannel() is not { } channel)
        {
            return [];
        }

        var items = new List<BaseItem>();
        await _creating.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            RemoveOld(channel);
            foreach (var title in wanted)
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

    /// <summary>
    /// Gets the requests of a user as items: what they are about, and how far they are.
    /// </summary>
    /// <param name="user">User.</param>
    /// <param name="inRow">For a row of Home, which has a line for the title and one for the state.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The items.</returns>
    public async Task<IReadOnlyList<BaseItemDto>> GetMineAsync(User user, bool inRow, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(user);
        if (!_channel.IsEnabledFor(user.Id.ToString("N")))
        {
            return [];
        }

        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(MineTimeout);
        var entries = (await _mine.GetAsync(user.Id, limit.Token).ConfigureAwait(false)).Where(e => e.Details.Poster.StartsWith('/')).ToList();
        var items = await ToItemsAsync(
            entries.Select(e => new SeerrClient.SeerrTitle(e.Details.IsSeries, e.Details.TmdbId, e.Details.Name, e.Details.Overview, e.Details.Poster, e.Details.Date, e.Details.Rating, e.State.IsActive)),
            user,
            cancellationToken).ConfigureAwait(false);
        for (var i = 0; i < items.Count; i++)
        {
            var state = entries[i].State;
            var text = state.Describe(_channel.IsFrench, DateTime.Today, true);
            var name = Shorten(items[i].Name);
            items[i].SeriesName = inRow ? name : null;
            items[i].Name = inRow ? text : name + "\n" + text;
            items[i].ProductionYear = null;
            items[i].UserData ??= new UserItemDataDto { Key = items[i].Id.ToString("N"), ItemId = items[i].Id };
            items[i].UserData.PlayedPercentage = state.Progress is > 0 and < 100 ? state.Progress : null;
            if (entries[i].ItemId is { } here)
            {
                // In the library: the card opens what can be played.
                items[i].Id = here;
            }
        }

        return items;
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

    // Two lines under a poster.
    internal static string Shorten(string name)
    {
        const int Max = 40;
        if (name.Length <= Max)
        {
            return name;
        }

        var space = name.LastIndexOf(' ', Max);
        return name[..(space > Max / 2 ? space : Max)].TrimEnd(' ', ',', ':', '-', '.') + "…";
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
