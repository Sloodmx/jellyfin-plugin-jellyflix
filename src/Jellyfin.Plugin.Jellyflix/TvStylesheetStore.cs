using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text.Json;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Knows which TVs have the stylesheet of this version. The Samsung app reads it
/// once, when it starts, and a TV keeps the app asleep for days: after an update,
/// what needs new rules must wait until the app is started again. The app does not
/// say which TV it is when it reads the stylesheet: only the address is known, and
/// behind a proxy it can be the same for every TV. So it only counts for a moment,
/// the time for the TV to say its name.
/// </summary>
public class TvStylesheetStore
{
    private const int Max = 2000;
    private static readonly TimeSpan Starting = TimeSpan.FromMinutes(10);
    private readonly ConcurrentDictionary<string, DateTime> _started = new(StringComparer.Ordinal);
    private readonly IApplicationPaths _paths;
    private readonly ILogger<TvStylesheetStore> _logger;
    private readonly object _lock = new();
    private readonly string _build = typeof(TvStylesheetStore).Assembly.ManifestModule.ModuleVersionId.ToString("N");
    private HashSet<string>? _known;

    /// <summary>
    /// Initializes a new instance of the <see cref="TvStylesheetStore"/> class.
    /// </summary>
    /// <param name="paths">Application paths.</param>
    /// <param name="logger">Logger.</param>
    public TvStylesheetStore(IApplicationPaths paths, ILogger<TvStylesheetStore> logger)
    {
        _paths = paths;
        _logger = logger;
    }

    private string FilePath => Path.Combine(_paths.DataPath, "jellyflix", "tv-css.json");

    /// <summary>
    /// Remembers that an app starts, and so reads the stylesheet.
    /// </summary>
    /// <param name="address">Its address.</param>
    public void Remember(IPAddress address)
    {
        foreach (var old in _started.Where(s => DateTime.UtcNow - s.Value > Starting))
        {
            _started.TryRemove(old);
        }

        _started[KnownAddressStore.GetKey(address)] = DateTime.UtcNow;
    }

    /// <summary>
    /// Whether an app has the current stylesheet.
    /// </summary>
    /// <param name="address">Its address.</param>
    /// <param name="device">Its device id.</param>
    /// <returns>True when it was started since the last update.</returns>
    public bool IsCurrent(IPAddress address, string? device)
    {
        if (string.IsNullOrEmpty(device))
        {
            return false;
        }

        device = device[..Math.Min(device.Length, 200)];
        lock (_lock)
        {
            if (Load().Contains(device))
            {
                return true;
            }
        }

        if (!_started.TryGetValue(KnownAddressStore.GetKey(address), out var start) || DateTime.UtcNow - start > Starting)
        {
            return false;
        }

        Add(device);
        return true;
    }

    private void Add(string key)
    {
        lock (_lock)
        {
            var known = Load();
            if (known.Contains(key))
            {
                return;
            }

            if (known.Count >= Max)
            {
                known.Clear();
            }

            known.Add(key);
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
                File.WriteAllText(FilePath, JsonSerializer.Serialize(new Saved(_build, [.. known])));
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger.LogWarning(ex, "Jellyflix: could not save which TVs are up to date");
            }
        }
    }

    private HashSet<string> Load()
    {
        if (_known is not null)
        {
            return _known;
        }

        _known = new HashSet<string>(StringComparer.Ordinal);
        try
        {
            if (File.Exists(FilePath) && JsonSerializer.Deserialize<Saved>(File.ReadAllText(FilePath)) is { Known: not null } saved && saved.Build == _build)
            {
                _known.UnionWith(saved.Known.Where(k => k is not null));
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not read which TVs are up to date");
        }

        return _known;
    }

    private sealed record Saved(string Build, string[] Known);
}
