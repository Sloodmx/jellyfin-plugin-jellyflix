using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Threading.Tasks;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Globalization;
using MediaBrowser.Model.MediaInfo;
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
            if (user is null || item is not Video || Plugin.Instance?.Configuration.Enabled != true)
            {
                return;
            }

            var wanted = _services.GetRequiredService<UserPreferenceStore>().GetAudio(user.Id);
            if (wanted.Length == 0)
            {
                return;
            }

            // Half-way through a title: keep the track it was started with.
            var data = _services.GetRequiredService<IUserDataManager>().GetUserData(user, item);
            var started = data is { PlaybackPositionTicks: > 0, AudioStreamIndex: not null };
            var original = Languages(item.GetInheritedOriginalLanguage());

            foreach (var source in sources)
            {
                if (source.MediaStreams is null || (started && source.DefaultAudioIndexSource.HasFlag(AudioIndexSource.User)))
                {
                    continue;
                }

                var pick = FrenchDub.Pick(source, wanted, original.Count == 0 ? null : l => l is not null && Languages(l).Overlaps(original));
                if (pick is null)
                {
                    continue;
                }

                var before = source.MediaStreams.FirstOrDefault(s => s.Type == MediaStreamType.Audio && s.Index == source.DefaultAudioStreamIndex);
                source.DefaultAudioStreamIndex = pick.Index;
                // Marked as chosen by the user, or the stream builder may swap
                // it for another track of the same language.
                source.DefaultAudioIndexSource = AudioIndexSource.User;
                FixSubtitles(source, user, wanted, before?.Language, pick.Language);
            }
        }
        catch (Exception ex)
        {
            _services.GetService<ILogger<MediaSourceManagerProxy>>()?.LogWarning(ex, "Jellyflix: audio preference not applied");
        }
    }

    /* Smart subtitles depend on the audio language, which may just have changed. */
    private void FixSubtitles(MediaSourceInfo source, User user, string wanted, string? before, string? after)
    {
        if (user.SubtitleMode == SubtitlePlaybackMode.Smart && !Languages(before).Overlaps(Languages(after)))
        {
            var mine = Languages(user.SubtitleLanguagePreference);
            var foreign = mine.Count > 0 && !mine.Overlaps(Languages(after));
            source.DefaultSubtitleStreamIndex = source.MediaStreams
                .Where(s => s.Type == MediaStreamType.Subtitle
                    && s.IsForced != foreign
                    && Languages(s.Language).Overlaps(foreign ? mine : Languages(after)))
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
