using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using Jellyfin.Plugin.Jellyflix;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.MediaInfo;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public class MediaSourceProxyTests
{
    private static MediaStream Audio(int index, string language, string? title, bool isDefault = false, int channels = 6)
        => new()
        {
            Type = MediaStreamType.Audio,
            Index = index,
            Language = language,
            Title = title,
            IsDefault = isDefault,
            Channels = channels
        };

    private static MediaStream Sub(int index, string title, int? score = null, bool forced = false)
        => new()
        {
            Type = MediaStreamType.Subtitle,
            Index = index,
            Language = "fre",
            Title = title,
            Codec = "subrip",
            IsForced = forced,
            Score = score
        };

    private static MediaSourceInfo Source(params MediaStream[] streams)
        => new()
        {
            Id = Guid.NewGuid().ToString("N"),
            Path = "/media/test.mkv",
            MediaStreams = streams.ToList(),
            DefaultAudioIndexSource = AudioIndexSource.Default
        };

    private static void ApplyPreferences(
        MediaSourceInfo[] sources,
        string wanted,
        UserItemData? data = null,
        SubtitlePlaybackMode subtitleMode = SubtitlePlaybackMode.Default,
        string? subtitleLanguagePreference = null,
        Func<string?, bool>? isOriginal = null,
        Action<MediaSourceInfo, Exception>? onError = null,
        Func<string?, HashSet<string>>? languages = null)
    {
        var method = typeof(MediaSourceManagerProxy).GetMethod("ApplyPreferences", BindingFlags.NonPublic | BindingFlags.Static)!;
        languages ??= code => new HashSet<string>(StringComparer.OrdinalIgnoreCase) { code ?? string.Empty };
        try
        {
            method.Invoke(null, new object?[] { sources, wanted, data, subtitleMode, subtitleLanguagePreference, languages, isOriginal, onError });
        }
        catch (TargetInvocationException ex) when (ex.InnerException is not null)
        {
            ExceptionDispatchInfo.Capture(ex.InnerException).Throw();
        }
    }

    [Fact]
    public void ApplyPreferences_PicksVfqAudioAndSubtitleAndClearsSubtitleScores()
    {
        var source = Source(
            Audio(1, "fre", "VFF", isDefault: true),
            Audio(2, "fre", "VFQ"),
            Sub(3, "VFF", score: 100),
            Sub(4, "VFQ", score: 100));
        source.DefaultAudioStreamIndex = 1;
        source.DefaultSubtitleStreamIndex = 3;
        source.DefaultAudioIndexSource = AudioIndexSource.Default;

        ApplyPreferences([source], FrenchDub.Vfq, new UserItemData { Key = string.Empty, PlaybackPositionTicks = 0 });

        Assert.Equal(2, source.DefaultAudioStreamIndex);
        Assert.Equal(AudioIndexSource.User, source.DefaultAudioIndexSource);
        Assert.Equal(4, source.DefaultSubtitleStreamIndex);
        Assert.All(
            source.MediaStreams.Where(s => s.Type == MediaStreamType.Subtitle),
            s => Assert.Null(s.Score));
    }

    [Fact]
    public void ApplyPreferences_DoesNotOverrideResumedSourceWithUserChoiceEvenWhenAudioStreamIndexIsNull()
    {
        var source = Source(
            Audio(1, "fre", "VFF"),
            Audio(2, "fre", "VFQ"),
            Sub(3, "VFF", score: 42));
        source.DefaultAudioStreamIndex = 1;
        source.DefaultSubtitleStreamIndex = 3;
        source.DefaultAudioIndexSource = AudioIndexSource.User;
        var data = new UserItemData
        {
            Key = string.Empty,
            PlaybackPositionTicks = 5_000_000,
            AudioStreamIndex = null
        };

        ApplyPreferences([source], FrenchDub.Vfq, data);

        Assert.Equal(1, source.DefaultAudioStreamIndex);
        Assert.Equal(AudioIndexSource.User, source.DefaultAudioIndexSource);
        Assert.Equal(3, source.DefaultSubtitleStreamIndex);
        Assert.Equal(42, source.MediaStreams.Single(s => s.Index == 3).Score);
    }

    [Fact]
    public void ApplyPreferences_DoesNotSkipStartOfPlaybackWhenAudioStreamIndexIsNull()
    {
        var source = Source(
            Audio(1, "fre", "VFF", isDefault: true),
            Audio(2, "fre", "VFQ"));
        source.DefaultAudioStreamIndex = 1;
        var data = new UserItemData
        {
            Key = string.Empty,
            PlaybackPositionTicks = 0,
            AudioStreamIndex = null
        };

        ApplyPreferences([source], FrenchDub.Vfq, data);

        Assert.Equal(2, source.DefaultAudioStreamIndex);
        Assert.Equal(AudioIndexSource.User, source.DefaultAudioIndexSource);
    }

    [Fact]
    public void ApplyPreferences_EmptyWantedChangesNothing()
    {
        var source = Source(
            Audio(1, "fre", "VFF", isDefault: true),
            Audio(2, "fre", "VFQ"),
            Sub(3, "VFF", score: 12));
        source.DefaultAudioStreamIndex = 1;
        source.DefaultSubtitleStreamIndex = 3;
        source.DefaultAudioIndexSource = AudioIndexSource.Default;

        ApplyPreferences([source], string.Empty, new UserItemData { Key = string.Empty, PlaybackPositionTicks = 100 });

        Assert.Equal(1, source.DefaultAudioStreamIndex);
        Assert.Equal(AudioIndexSource.Default, source.DefaultAudioIndexSource);
        Assert.Equal(3, source.DefaultSubtitleStreamIndex);
        Assert.Equal(12, source.MediaStreams.Single(s => s.Index == 3).Score);
    }

    [Fact]
    public void ApplyPreferences_RollsBackOnlyTheFailingSourceAndContinues()
    {
        var first = Source(
            Audio(1, "fre", "VFF", isDefault: true),
            Audio(2, "fre", "VFQ"),
            Sub(3, "VFF", score: 7));
        first.DefaultAudioStreamIndex = 1;
        first.DefaultSubtitleStreamIndex = 3;
        first.DefaultAudioIndexSource = AudioIndexSource.Default;

        var second = Source(
            Audio(1, "fre", "VFF", isDefault: true),
            Audio(2, "fre", "VFQ"),
            Sub(3, "VFF", score: 7),
            Sub(4, "VFQ", score: 7));
        second.DefaultAudioStreamIndex = 1;
        second.DefaultSubtitleStreamIndex = 3;
        second.DefaultAudioIndexSource = AudioIndexSource.Default;

        var calls = 0;
        var errors = new List<MediaSourceInfo>();
        Func<string?, HashSet<string>> languages = code =>
        {
            if (Interlocked.Increment(ref calls) == 1)
            {
                throw new InvalidOperationException("boom");
            }

            return new HashSet<string>(StringComparer.OrdinalIgnoreCase) { code ?? string.Empty };
        };

        ApplyPreferences(
            [first, second],
            FrenchDub.Vfq,
            new UserItemData { Key = string.Empty, PlaybackPositionTicks = 0 },
            SubtitlePlaybackMode.Smart,
            null,
            null,
            (source, _) => errors.Add(source),
            languages);

        Assert.Single(errors);
        Assert.Same(first, errors[0]);
        Assert.Equal(1, first.DefaultAudioStreamIndex);
        Assert.Equal(AudioIndexSource.Default, first.DefaultAudioIndexSource);
        Assert.Equal(3, first.DefaultSubtitleStreamIndex);
        Assert.Equal(7, first.MediaStreams.Single(s => s.Index == 3).Score);

        Assert.Equal(2, second.DefaultAudioStreamIndex);
        Assert.Equal(AudioIndexSource.User, second.DefaultAudioIndexSource);
        Assert.Equal(4, second.DefaultSubtitleStreamIndex);
        Assert.All(
            second.MediaStreams.Where(s => s.Type == MediaStreamType.Subtitle),
            s => Assert.Null(s.Score));
    }

    [Fact]
    public void Apply_StillAppliesAudioPreferenceWhenSkinIsDisabled()
    {
        var root = Directory.CreateTempSubdirectory("jellyflix-proxy-").FullName;
        try
        {
            using var plugin = new PluginScope(c =>
            {
                c.Enabled = false;
                c.DefaultAudio = string.Empty;
            }, root);
            var paths = new FakeApplicationPaths(root);
            var store = new UserPreferenceStore(NullLogger<UserPreferenceStore>.Instance, paths);
            var user = new User("alice", "test", "test")
            {
                Id = Guid.NewGuid(),
                SubtitleMode = SubtitlePlaybackMode.Default
            };
            store.SetAudio(user.Id, FrenchDub.Vfq);

            var video = new Video { OriginalLanguage = null };
            var manager = new FakeUserDataManager
            {
                Data = new UserItemData { Key = string.Empty, PlaybackPositionTicks = 0 }
            };
            var services = new ServiceCollection();
            services.AddSingleton<ILogger<MediaSourceManagerProxy>>(NullLogger<MediaSourceManagerProxy>.Instance);
            services.AddSingleton(store);
            services.AddSingleton<IUserDataManager>(manager);
            using var provider = services.BuildServiceProvider();
            var proxy = (MediaSourceManagerProxy)(object)MediaSourceManagerProxy.Wrap(null!, provider);

            var source = Source(
                Audio(1, "fre", "VFF", isDefault: true),
                Audio(2, "fre", "VFQ"));
            source.DefaultAudioStreamIndex = 1;

            var apply = typeof(MediaSourceManagerProxy).GetMethod("Apply", BindingFlags.NonPublic | BindingFlags.Instance)!;
            apply.Invoke(proxy, new object?[] { new[] { source }, new object?[] { user, video } });

            Assert.Equal(2, source.DefaultAudioStreamIndex);
            Assert.Equal(AudioIndexSource.User, source.DefaultAudioIndexSource);
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void Register_FailureAddsStartupReporterThatLogsOneWarning()
    {
        var services = new ServiceCollection();
        var logger = new CapturingLogger<MediaSourceManagerProxy>();
        services.AddSingleton<ILogger<MediaSourceManagerProxy>>(logger);

        Assert.False(MediaSourceManagerProxy.Register(services));

        using var provider = services.BuildServiceProvider();
        var reporter = Assert.IsType<ProxyRegistrationReporter>(provider.GetRequiredService<IStartupFilter>());
        reporter.Configure(_ => { });
        reporter.Configure(_ => { });

        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Warning, entry.Level);
        Assert.Contains("could not be registered", entry.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Register_SuccessWrapsManagerWithoutReporter()
    {
        var services = new ServiceCollection();
        services.AddSingleton(typeof(IMediaSourceManager), typeof(object));

        Assert.True(MediaSourceManagerProxy.Register(services));
        Assert.DoesNotContain(services, d => d.ServiceType == typeof(IStartupFilter));
        Assert.Contains(services, d => d.ServiceType == typeof(IMediaSourceManager) && d.ImplementationFactory is not null);
        Assert.Contains(services, d => d.ServiceType == typeof(object) && d.ImplementationType == typeof(object));
    }

    [Fact]
    public void ServiceRegistrator_RegistersFilterAndStore()
    {
        var services = new ServiceCollection();
        new PluginServiceRegistrator().RegisterServices(services, null!);

        Assert.Contains(services, d => d.ServiceType == typeof(AvatarGuardFilter));
        Assert.Contains(services, d => d.ServiceType == typeof(UserPreferenceStore));

        using var provider = services.BuildServiceProvider();
        var options = provider.GetRequiredService<IOptions<MvcOptions>>().Value;
        Assert.Contains(
            options.Filters,
            f => f is TypeFilterAttribute type && type.ImplementationType == typeof(AvatarGuardFilter));
    }

    private sealed class FakeUserDataManager : IUserDataManager
    {
        public UserItemData Data { get; set; } = new() { Key = string.Empty };

#pragma warning disable CS0067
        public event EventHandler<UserDataSaveEventArgs>? UserDataSaved;
#pragma warning restore CS0067

        public UserItemData GetUserData(User user, BaseItem item) => Data;

        public UserItemDataDto GetUserDataDto(BaseItem item, User user) => new() { Key = string.Empty };

        public UserItemDataDto GetUserDataDto(BaseItem item, BaseItemDto? itemDto, User user, DtoOptions options) => new() { Key = string.Empty };

        public Dictionary<Guid, UserItemData> GetUserDataBatch(IReadOnlyList<BaseItem> items, User user)
            => new();

        public VersionResumeData GetResumeUserData(User user, BaseItem item) => null!;

        public IReadOnlyDictionary<Guid, VersionResumeData> GetResumeUserDataBatch(IReadOnlyList<BaseItem> items, User user)
            => new Dictionary<Guid, VersionResumeData>();

        public bool UpdatePlayState(BaseItem item, UserItemData data, long? reportedPositionTicks) => false;

        public void SaveUserData(User user, BaseItem item, UserItemData userData, UserDataSaveReason reason, CancellationToken cancellationToken)
        {
        }

        public void SaveUserData(User user, BaseItem item, UpdateUserItemDataDto userDataDto, UserDataSaveReason reason)
        {
        }

        public void ResetPlaybackStreamSelections(User user, BaseItem item)
        {
        }
    }
}
