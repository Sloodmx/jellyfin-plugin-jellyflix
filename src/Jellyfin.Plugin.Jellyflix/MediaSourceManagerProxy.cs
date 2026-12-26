using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Globalization;
using MediaBrowser.Model.MediaInfo;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Sits in front of Jellyfin's media source manager and only changes which
/// audio track is the default one, following the user's Jellyflix choice.
/// Done on the server so every client follows it, TV apps included. Every
/// other call goes straight through, and any failure keeps Jellyfin's choice.
/// </summary>
public class MediaSourceManagerProxy : DispatchProxy
{
    private IMediaSourceManager _inner = null!;
    private IServiceProvider _services = null!;

    /// <summary>
    /// Replaces the registered media source manager with a proxy around it.
    /// </summary>
    /// <param name="services">Service collection.</param>
    /// <returns>False when the registration is not the expected one: nothing is changed then.</returns>
    public static bool Register(IServiceCollection services)
    {
        var original = services.LastOrDefault(d => d.ServiceType == typeof(IMediaSourceManager));
        if (original?.ImplementationType is null || original.Lifetime != ServiceLifetime.Singleton)
        {
            // The host shape changed: keep the server running, but make the
            // failure visible in the Jellyfin log at startup.
            services.AddSingleton<IStartupFilter>(sp => new ProxyRegistrationReporter(sp.GetRequiredService<ILogger<MediaSourceManagerProxy>>()));
            return false;
        }

        var type = original.ImplementationType;
        services.Remove(original);
        services.AddSingleton(type);
        services.AddSingleton(sp => Wrap((IMediaSourceManager)sp.GetRequiredService(type), sp));
        return true;
    }

    /// <summary>
    /// Wraps a manager.
    /// </summary>
    /// <param name="inner">The real manager.</param>
    /// <param name="services">Service provider.</param>
    /// <returns>The proxy.</returns>
    public static IMediaSourceManager Wrap(IMediaSourceManager inner, IServiceProvider services)
    {
        var proxy = Create<IMediaSourceManager, MediaSourceManagerProxy>();
        var self = (MediaSourceManagerProxy)(object)proxy;
        self._inner = inner;
        self._services = services;
        return proxy;
    }

    /// <inheritdoc />
    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
    {
        ArgumentNullException.ThrowIfNull(targetMethod);
        object? result;
        try
        {
            result = targetMethod.Invoke(_inner, args);
        }
        catch (TargetInvocationException ex) when (ex.InnerException is not null)
        {
            ExceptionDispatchInfo.Capture(ex.InnerException).Throw();
            throw;
        }

        switch (targetMethod.Name)
        {
            case nameof(IMediaSourceManager.GetStaticMediaSources) when result is IReadOnlyList<MediaSourceInfo> list:
                Apply(list, args);
                break;
            case nameof(IMediaSourceManager.GetPlaybackMediaSources) when result is Task<IReadOnlyList<MediaSourceInfo>> task:
                return ApplyLater(task, args);
        }

        return result;
    }

    private async Task<IReadOnlyList<MediaSourceInfo>> ApplyLater(Task<IReadOnlyList<MediaSourceInfo>> task, object?[]? args)
    {
        var list = await task.ConfigureAwait(false);
        Apply(list, args);
        return list;
    }

    private void Apply(IReadOnlyList<MediaSourceInfo> sources, object?[]? args)
    {
        try
        {
            var user = args?.OfType<User>().FirstOrDefault();
            var item = args?.OfType<BaseItem>().FirstOrDefault();
            if (user is null || item is not Video)
            {
                return;
            }

            // Audio version choices are independent from the visual skin toggle.
            var wanted = _services.GetRequiredService<UserPreferenceStore>().GetAudio(user.Id);
            if (wanted.Length == 0)
            {
                return;
            }

            var data = _services.GetRequiredService<IUserDataManager>().GetUserData(user, item);
            var original = Languages(item.GetInheritedOriginalLanguage());
            ApplyPreferences(
                sources,
                wanted,
                data,
                user.SubtitleMode,
                user.SubtitleLanguagePreference,
                Languages,
                original.Count == 0 ? null : l => l is not null && Languages(l).Overlaps(original),
                (source, ex) => _services.GetService<ILogger<MediaSourceManagerProxy>>()?.LogWarning(
                    ex,
                    "Jellyflix: audio preference not applied to source {Source}",
                    source.Path ?? source.Id));
        }
        catch (Exception ex)
        {
            _services.GetService<ILogger<MediaSourceManagerProxy>>()?.LogWarning(ex, "Jellyflix: audio preference not applied");
        }
    }

    /// <summary>
    /// Applies the wanted audio version to each source, rolling a source back
    /// on its own when anything goes wrong there.
    /// </summary>
    internal static void ApplyPreferences(
        IReadOnlyList<MediaSourceInfo> sources,
        string wanted,
        UserItemData? data,
        SubtitlePlaybackMode subtitleMode,
        string? subtitleLanguagePreference,
        Func<string?, HashSet<string>> languages,
        Func<string?, bool>? isOriginal,
        Action<MediaSourceInfo, Exception>? onError = null)
    {
        if (string.IsNullOrEmpty(wanted))
        {
            return;
        }

        // Half-way through a title: keep the track it was started with. Only
        // the playback position tells us it started; AudioStreamIndex is null
        // when the user disabled "remember audio selections".
        var started = data is { PlaybackPositionTicks: > 0 };

        foreach (var source in sources)
        {
            var streams = source.MediaStreams;
            if (streams is null || (started && source.DefaultAudioIndexSource.HasFlag(AudioIndexSource.User)))
            {
                continue;
            }

            var previousAudio = source.DefaultAudioStreamIndex;
            var previousSubtitle = source.DefaultSubtitleStreamIndex;
            var previousAudioSource = source.DefaultAudioIndexSource;
            var subtitleScores = streams
                .Where(s => s.Type == MediaStreamType.Subtitle)
                .Select(s => (Stream: s, Score: s.Score))
                .ToList();

            try
            {
                var pick = FrenchDub.Pick(source, wanted, isOriginal);
                if (pick is null)
                {
                    continue;
                }

                var before = streams.FirstOrDefault(s => s.Type == MediaStreamType.Audio && s.Index == source.DefaultAudioStreamIndex);
                source.DefaultAudioStreamIndex = pick.Index;
                // Marked as chosen by the user, or the stream builder may swap
                // it for another track of the same language.
                source.DefaultAudioIndexSource = AudioIndexSource.User;
                FixSubtitles(source, streams, subtitleMode, subtitleLanguagePreference, wanted, before?.Language, pick.Language, languages);

                // Jellyfin's stream builder trusts a subtitle Score over
                // DefaultSubtitleStreamIndex; clearing them makes our pick win.
                foreach (var subtitle in subtitleScores)
                {
                    subtitle.Stream.Score = null;
                }
            }
            catch (Exception ex)
            {
                source.DefaultAudioStreamIndex = previousAudio;
                source.DefaultSubtitleStreamIndex = previousSubtitle;
                source.DefaultAudioIndexSource = previousAudioSource;
                foreach (var subtitle in subtitleScores)
                {
                    subtitle.Stream.Score = subtitle.Score;
                }

                onError?.Invoke(source, ex);
            }
        }
    }

    /* Smart subtitles depend on the audio language, which may just have changed. */
    private static void FixSubtitles(
        MediaSourceInfo source,
        IReadOnlyList<MediaStream> streams,
        SubtitlePlaybackMode subtitleMode,
        string? subtitleLanguagePreference,
        string wanted,
        string? before,
        string? after,
        Func<string?, HashSet<string>> languages)
    {
        if (subtitleMode == SubtitlePlaybackMode.Smart && !languages(before).Overlaps(languages(after)))
        {
            var mine = languages(subtitleLanguagePreference);
            var foreign = mine.Count > 0 && !mine.Overlaps(languages(after));
            source.DefaultSubtitleStreamIndex = streams
                .Where(s => s.Type == MediaStreamType.Subtitle
                    && s.IsForced != foreign
                    && languages(s.Language).Overlaps(foreign ? mine : languages(after)))
                .OrderBy(s => s.IsHearingImpaired)
                .FirstOrDefault()?.Index;
        }

        if (wanted != FrenchDub.Original)
        {
            var better = FrenchDub.MatchSubtitle(source, wanted);
            if (better is not null)
            {
                source.DefaultSubtitleStreamIndex = better.Index;
            }
        }
    }

    private HashSet<string> Languages(string? code)
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(code))
        {
            return set;
        }

        set.Add(code);
        foreach (var name in _services.GetRequiredService<ILocalizationManager>().FindLanguageInfo(code)?.ThreeLetterISOLanguageNames ?? [])
        {
            set.Add(name);
        }

        return set;
    }
}

/// <summary>
/// Logs at startup when the media source manager proxy could not be registered.
/// </summary>
public sealed class ProxyRegistrationReporter : IStartupFilter
{
    private readonly ILogger<MediaSourceManagerProxy> _logger;
    private int _logged;

    /// <summary>
    /// Initializes a new instance of the <see cref="ProxyRegistrationReporter"/> class.
    /// </summary>
    /// <param name="logger">Logger.</param>
    public ProxyRegistrationReporter(ILogger<MediaSourceManagerProxy> logger)
    {
        _logger = logger;
    }

    /// <inheritdoc />
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        if (Interlocked.Exchange(ref _logged, 1) == 0)
        {
            _logger.LogWarning("Jellyflix: the audio preference proxy could not be registered with Jellyfin's media source manager; saved audio and subtitle choices will not be applied.");
        }

        return next;
    }
}
