using System;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Reads the next episodes of the library on TMDb before anybody opens Home: the
/// row of the week covers every series, too many to ask for while a TV waits.
/// </summary>
public class ComingWarmup : BackgroundService
{
    private static readonly TimeSpan Start = TimeSpan.FromSeconds(20);
    private static readonly TimeSpan Every = TimeSpan.FromMinutes(10);
    private readonly ILibraryManager _library;
    private readonly IHttpClientFactory _http;
    private readonly ILogger<ComingWarmup> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="ComingWarmup"/> class.
    /// </summary>
    /// <param name="library">Library manager.</param>
    /// <param name="http">HTTP client factory.</param>
    /// <param name="logger">Logger.</param>
    public ComingWarmup(ILibraryManager library, IHttpClientFactory http, ILogger<ComingWarmup> logger)
    {
        _library = library;
        _http = http;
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
                _logger.LogDebug(ex, "Jellyflix: the episodes of the week were not prepared");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
    }

    // One series at a time, and only those whose answer is not kept any more.
    private async Task WarmAsync(CancellationToken cancellationToken)
    {
        if (Plugin.Instance?.Configuration is not { RowComing: true } settings || string.IsNullOrWhiteSpace(settings.TmdbApiKey))
        {
            return;
        }

        var series = _library.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [BaseItemKind.Series],
            Recursive = true,
            HasTmdbId = true,
            DtoOptions = new DtoOptions(true)
        }).OfType<Series>().Where(s => s.Status != SeriesStatus.Ended);
        foreach (var item in series)
        {
            if (JellyflixCalendarController.GetTmdbId(item) is not { } id)
            {
                continue;
            }

            try
            {
                await TmdbUpcomingService
                    .GetAsync(_http, settings.TmdbApiKey, id, JellyflixCalendarController.LanguageOr(item.GetPreferredMetadataLanguage()), cancellationToken)
                    .ConfigureAwait(false);
            }
            catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogDebug(ex, "Jellyflix: no upcoming episodes for {Name}", item.Name);
            }
        }
    }
}
