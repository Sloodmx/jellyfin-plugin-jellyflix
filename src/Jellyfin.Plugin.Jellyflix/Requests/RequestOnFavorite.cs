using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Session;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// The heart on a title of <see cref="RequestsChannel"/> requests it. The answer
/// shows on the TV as a message, and the heart goes out when Seerr said no.
/// </summary>
public class RequestOnFavorite : IHostedService
{
    private readonly IUserDataManager _userData;
    private readonly IUserManager _users;
    private readonly ILibraryManager _library;
    private readonly ISessionManager _sessions;
    private readonly SeerrClient _seerr;
    private readonly RequestsChannel _channel;
    private readonly ILogger<RequestOnFavorite> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestOnFavorite"/> class.
    /// </summary>
    /// <param name="userData">User data manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="library">Library manager.</param>
    /// <param name="sessions">Session manager.</param>
    /// <param name="seerr">Seerr client.</param>
    /// <param name="channel">The section.</param>
    /// <param name="logger">Logger.</param>
    public RequestOnFavorite(
        IUserDataManager userData,
        IUserManager users,
        ILibraryManager library,
        ISessionManager sessions,
        SeerrClient seerr,
        RequestsChannel channel,
        ILogger<RequestOnFavorite> logger)
    {
        _userData = userData;
        _users = users;
        _library = library;
        _sessions = sessions;
        _seerr = seerr;
        _channel = channel;
        _logger = logger;
    }

    /// <inheritdoc />
    public Task StartAsync(CancellationToken cancellationToken)
    {
        _userData.UserDataSaved += OnSaved;
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public Task StopAsync(CancellationToken cancellationToken)
    {
        _userData.UserDataSaved -= OnSaved;
        return Task.CompletedTask;
    }

    private void OnSaved(object? sender, UserDataSaveEventArgs e)
    {
        if (e.SaveReason == UserDataSaveReason.UpdateUserRating
            && e.UserData.IsFavorite
            && RequestsChannel.TryParseId(e.Item.ExternalId, out var isSeries, out var tmdbId)
            && _library.GetItemById(e.Item.ChannelId) is Channel channel
            && channel.Name == _channel.Name
            && _channel.IsEnabledFor(e.UserId.ToString("N")))
        {
            _ = Task.Run(() => RequestAsync(e, isSeries, tmdbId));
        }
    }

    private async Task RequestAsync(UserDataSaveEventArgs e, bool isSeries, int tmdbId)
    {
        SeerrClient.Outcome outcome;
        try
        {
            outcome = await _seerr.RequestAsync(e.UserId, isSeries, tmdbId, CancellationToken.None).ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: could not request {Title}", e.Item.Name);
            outcome = SeerrClient.Outcome.Failed;
        }

        _channel.SetOutcome(e.UserId, e.Item.ExternalId, outcome);
        try
        {
            if (_users.GetUserById(e.UserId) is { } user)
            {
                // The same title can be in several lists, as different items.
                var id = RequestsChannel.GetTitleKey(e.Item.ExternalId);
                var copies = _library.GetItemList(new InternalItemsQuery { ChannelIds = [e.Item.ChannelId], IncludeItemTypes = [BaseItemKind.Video] });
                foreach (var copy in copies.Where(i => i.ExternalId?.EndsWith(id, StringComparison.Ordinal) == true))
                {
                    // The shared instance carries the user data that the apps are given.
                    var item = _library.GetItemById(copy.Id) ?? copy;
                    var data = _userData.GetUserData(user, item)!;
                    data.IsFavorite = outcome is SeerrClient.Outcome.Sent or SeerrClient.Outcome.AlreadyRequested;
                    _userData.SaveUserData(user, item, data, UserDataSaveReason.Import, CancellationToken.None);
                }
            }

            // The event does not say which device: the one used last.
            var session = _sessions.Sessions.Where(s => s.UserId == e.UserId).MaxBy(s => s.LastActivityDate);
            if (session is not null)
            {
                await _sessions.SendMessageCommand(
                    null!,
                    session.Id,
                    new MessageCommand { Header = e.Item.Name, Text = _channel.Describe(outcome), TimeoutMs = 5000 },
                    CancellationToken.None).ConfigureAwait(false);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Jellyflix: could not show the answer to a request");
        }
    }
}
