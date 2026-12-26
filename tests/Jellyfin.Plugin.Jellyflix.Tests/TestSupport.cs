using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Model.Serialization;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Jellyfin.Plugin.Jellyflix.Tests;

internal sealed class FakeApplicationPaths : IApplicationPaths
{
    public FakeApplicationPaths(string root)
    {
        Root = root;
    }

    public string Root { get; }

    public string ProgramDataPath => Root;

    public string WebPath => Path.Combine(Root, "web");

    public string ProgramSystemPath => Root;

    public string DataPath => Path.Combine(Root, "data");

    public string ImageCachePath => Path.Combine(Root, "metadata");

    public string PluginsPath => Path.Combine(Root, "plugins");

    public string PluginConfigurationsPath => Path.Combine(Root, "config");

    public string LogDirectoryPath => Path.Combine(Root, "log");

    public string ConfigurationDirectoryPath => Path.Combine(Root, "config");

    public string SystemConfigurationFilePath => Path.Combine(Root, "config", "system.xml");

    public string CachePath => Path.Combine(Root, "cache");

    public string TempDirectory => Path.Combine(Root, "temp");

    public string VirtualDataPath => "%AppDataPath%";

    public string TrickplayPath => Path.Combine(Root, "metadata");

    public string BackupPath => Path.Combine(Root, "backup");

    public void MakeSanityCheckOrThrow()
    {
    }

    public void CreateAndCheckMarker(string path, string marker, bool createIfNotExists)
    {
    }
}

internal sealed class FakeXmlSerializer : IXmlSerializer
{
    public object DeserializeFromStream(Type type, Stream stream) => Activator.CreateInstance(type)!;

    public object DeserializeFromFile(Type type, string file) => Activator.CreateInstance(type)!;

    public object DeserializeFromBytes(Type type, byte[] buffer) => Activator.CreateInstance(type)!;

    public void SerializeToStream(object obj, Stream stream)
    {
    }

    public void SerializeToFile(object obj, string file)
    {
    }
}

/// <summary>
/// Creates a real <see cref="Plugin"/> with a temporary configuration, and
/// restores <see cref="Plugin.Instance"/> on dispose.
/// </summary>
internal sealed class PluginScope : IDisposable
{
    private static readonly PropertyInfo InstanceProperty =
        typeof(Plugin).GetProperty(nameof(Plugin.Instance), BindingFlags.Public | BindingFlags.Static)!;

    private readonly Plugin? _previous;
    private readonly string _root;
    private readonly bool _ownsRoot;

    public PluginScope(Action<PluginConfiguration> configure, string? root = null)
    {
        _previous = Plugin.Instance;
        _ownsRoot = root is null;
        _root = root ?? Directory.CreateTempSubdirectory("jellyflix-tests-").FullName;
        var plugin = new Plugin(new FakeApplicationPaths(_root), new FakeXmlSerializer(), NullLogger<Plugin>.Instance);
        configure(plugin.Configuration);
    }

    public void Dispose()
    {
        InstanceProperty.SetValue(null, _previous);
        if (_ownsRoot)
        {
            try
            {
                Directory.Delete(_root, true);
            }
            catch (IOException)
            {
            }
            catch (UnauthorizedAccessException)
            {
            }
        }
    }
}

internal sealed class CapturingLogger<T> : ILogger<T>
{
    public List<(LogLevel Level, string Message)> Entries { get; } = [];

    public IDisposable? BeginScope<TState>(TState state)
        where TState : notnull
        => null;

    public bool IsEnabled(LogLevel logLevel) => true;

    public void Log<TState>(
        LogLevel logLevel,
        EventId eventId,
        TState state,
        Exception? exception,
        Func<TState, Exception?, string> formatter)
        => Entries.Add((logLevel, formatter(state, exception)));
}
