using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MediaBrowser.Controller.Channels;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Opens the lists of the requests section before anybody does. Jellyfin keeps
/// them for three hours, then asks Seerr again while a TV waits.
/// </summary>
public class RequestsWarmup : BackgroundService
{
    private static readonly TimeSpan Start = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan Every = TimeSpan.FromMinutes(10);
    private readonly RequestsChannel _channel;
    private readonly IChannelManager _channels;
    private readonly IUserManager _users;
    private readonly ILogger<RequestsWarmup> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="RequestsWarmup"/> class.
    /// </summary>
    /// <param name="channel">The section.</param>
    /// <param name="channels">Channel manager.</param>
    /// <param name="users">User manager.</param>
    /// <param name="logger">Logger.</param>
    public RequestsWarmup(RequestsChannel channel, IChannelManager channels, IUserManager users, ILogger<RequestsWarmup> logger)
    {
        _channel = channel;
        _channels = channels;
        _users = users;
        _logger = logger;
    }

    /// <inheritdoc />
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(Start, stoppingToken).ConfigureAwait(false);
        using var timer = new PeriodicTimer(Every);
        do
        {
            try
            {
                await WarmAsync(stoppingToken).ConfigureAwait(false);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogDebug(ex, "Jellyflix: the requests section was not prepared");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
    }

    /// <summary>
    /// Opens every list as a user who sees the section.
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>A task.</returns>
    internal async Task WarmAsync(CancellationToken cancellationToken)
    {
        if (_users.GetUsers().FirstOrDefault(u => _channel.IsEnabledFor(u.Id.ToString("N"))) is not { } user)
        {
            return;
        }

        InternalItemsQuery Query(Guid parent) => new(user) { ChannelIds = [_channel.Id], ParentId = parent, DtoOptions = new DtoOptions(false) };
        var lists = await _channels.GetChannelItems(Query(Guid.Empty), cancellationToken).ConfigureAwait(false);
        foreach (var list in lists.Items)
        {
            await _channels.GetChannelItems(Query(list.Id), cancellationToken).ConfigureAwait(false);
        }
    }
}
