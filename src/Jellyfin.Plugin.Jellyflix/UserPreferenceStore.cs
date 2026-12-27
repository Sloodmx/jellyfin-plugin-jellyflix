using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Per-user choices, kept in users.json under the server's data folder
/// (<c>DataPath/jellyflix/users.json</c>). Only holds the audio version for
/// now: "", VFQ, VFF or VO.
/// </summary>
public class UserPreferenceStore
{
    private readonly ILogger<UserPreferenceStore> _logger;
    private readonly IApplicationPaths _applicationPaths;
    private readonly object _lock = new();
    private ConcurrentDictionary<Guid, string>? _audio;

    /// <summary>
    /// Initializes a new instance of the <see cref="UserPreferenceStore"/> class.
    /// </summary>
    /// <param name="logger">Logger.</param>
    /// <param name="applicationPaths">Server application paths.</param>
    public UserPreferenceStore(ILogger<UserPreferenceStore> logger, IApplicationPaths applicationPaths)
    {
        _logger = logger;
        _applicationPaths = applicationPaths;
    }

    /// <summary>
    /// Whether a value is a known audio preference.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <returns>True when it can be stored.</returns>
    public static bool IsValid(string? value)
        => value is "" or FrenchDub.Vfq or FrenchDub.Vff or FrenchDub.Original;

    /// <summary>
    /// Gets the audio version a user prefers.
    /// </summary>
    /// <param name="userId">User id.</param>
    /// <returns>The user's choice, else the server default. Empty for Jellyfin's own rules.</returns>
    public string GetAudio(Guid userId)
    {
        var fallback = Plugin.Instance?.Configuration.DefaultAudio;
        try
        {
            var all = GetSnapshot();
            return Resolve(all.TryGetValue(userId, out var v) ? v : null, fallback);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Never cache a read failure: the next call tries the file again.
            return Resolve(null, fallback);
        }
    }

    /// <summary>
    /// Combines a user's choice with the server default. "Automatic" is a
    /// choice too, so an empty value is not the same as none.
    /// </summary>
    /// <param name="chosen">What the user chose, null when nothing.</param>
    /// <param name="fallback">Server default.</param>
    /// <returns>The version to use.</returns>
    public static string Resolve(string? chosen, string? fallback)
        => IsValid(chosen)
            ? chosen!
            : (IsValid(fallback) ? fallback! : string.Empty);

    /// <summary>
    /// Saves the audio version a user prefers.
    /// </summary>
    /// <param name="userId">User id.</param>
    /// <param name="value">A valid preference.</param>
    public void SetAudio(Guid userId, string value)
    {
        if (!IsValid(value))
        {
            throw new ArgumentException("Audio preference must be '', 'VFQ', 'VFF' or 'VO'.", nameof(value));
        }

        lock (_lock)
        {
            // Fails without touching memory or disk when the existing file
            // cannot be read (and therefore must not be overwritten).
            var current = GetSnapshotLocked();
            var next = new ConcurrentDictionary<Guid, string>(current)
            {
                [userId] = value
            };

            var path = FilePath;
            var directory = System.IO.Path.GetDirectoryName(path)!;
            var temp = path + ".tmp-" + Guid.NewGuid().ToString("N", CultureInfo.InvariantCulture);
            try
            {
                Directory.CreateDirectory(directory);
                using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    JsonSerializer.Serialize(stream, new Dictionary<Guid, string>(next));
                    stream.Flush(flushToDisk: true);
                }

                File.Move(temp, path, overwrite: true);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                try
                {
                    if (File.Exists(temp))
                    {
                        File.Delete(temp);
                    }
                }
                catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException)
                {
                    _logger.LogWarning(cleanup, "Jellyflix: could not remove temporary preferences file {Path}", temp);
                }

                _logger.LogWarning(ex, "Jellyflix: could not save user preferences to {Path}", path);
                throw;
            }

            // Publish only after the file is safely in place.
            Volatile.Write(ref _audio, next);
        }
    }

    private string FilePath
        => System.IO.Path.Combine(_applicationPaths.DataPath, "jellyflix", "users.json");

    private ConcurrentDictionary<Guid, string> GetSnapshot()
    {
        var snapshot = Volatile.Read(ref _audio);
        if (snapshot is not null)
        {
            return snapshot;
        }

        lock (_lock)
        {
            return GetSnapshotLocked();
        }
    }

    private ConcurrentDictionary<Guid, string> GetSnapshotLocked()
    {
        var snapshot = Volatile.Read(ref _audio);
        if (snapshot is not null)
        {
            return snapshot;
        }

        snapshot = LoadFromDisk();
        Volatile.Write(ref _audio, snapshot);
        return snapshot;
    }

    private ConcurrentDictionary<Guid, string> LoadFromDisk()
    {
        var path = FilePath;
        MigrateLegacyLocked(path);

        var all = new ConcurrentDictionary<Guid, string>();
        if (!File.Exists(path))
        {
            return all;
        }

        string text;
        try
        {
            text = File.ReadAllText(path);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not read user preferences from {Path}", path);
            throw;
        }

        Dictionary<Guid, string>? parsed;
        try
        {
            parsed = JsonSerializer.Deserialize<Dictionary<Guid, string>>(text);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Jellyflix: user preferences file {Path} is not valid JSON; moving it aside", path);
            QuarantineCorruptFile(path);
            return all;
        }

        if (parsed is null)
        {
            _logger.LogWarning("Jellyflix: user preferences file {Path} is empty or null; moving it aside", path);
            QuarantineCorruptFile(path);
            return all;
        }

        foreach (var pair in parsed)
        {
            if (IsValid(pair.Value))
            {
                all[pair.Key] = pair.Value;
            }
        }

        return all;
    }

    private void QuarantineCorruptFile(string path)
    {
        var stamp = DateTime.UtcNow.ToString("yyyyMMdd'T'HHmmssfff'Z'", CultureInfo.InvariantCulture);
        var quarantine = path + ".corrupt-" + stamp;
        var suffix = 1;
        while (File.Exists(quarantine))
        {
            quarantine = path + ".corrupt-" + stamp + "-" + suffix.ToString(CultureInfo.InvariantCulture);
            suffix++;
        }

        try
        {
            File.Move(path, quarantine);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not move corrupt user preferences {Path} aside; refusing to overwrite it", path);
            throw;
        }

        _logger.LogWarning("Jellyflix: kept corrupt user preferences aside at {Path}", quarantine);
    }

    /// <summary>
    /// Moves users.json from the old plugin data folder into the data folder
    /// once, atomically, so updating or uninstalling the plugin no longer loses it.
    /// </summary>
    private void MigrateLegacyLocked(string path)
    {
        if (File.Exists(path))
        {
            return;
        }

        foreach (var legacy in LegacyPaths(path))
        {
            if (!File.Exists(legacy))
            {
                continue;
            }

            var directory = System.IO.Path.GetDirectoryName(path)!;
            var temp = path + ".tmp-" + Guid.NewGuid().ToString("N", CultureInfo.InvariantCulture);
            try
            {
                Directory.CreateDirectory(directory);
                using (var source = new FileStream(legacy, FileMode.Open, FileAccess.Read, FileShare.Read))
                using (var destination = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    source.CopyTo(destination);
                    destination.Flush(flushToDisk: true);
                }

                File.Move(temp, path, overwrite: false);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                try
                {
                    if (File.Exists(temp))
                    {
                        File.Delete(temp);
                    }
                }
                catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException)
                {
                    _logger.LogWarning(cleanup, "Jellyflix: could not remove temporary preferences file {Path}", temp);
                }

                _logger.LogWarning(ex, "Jellyflix: could not move legacy user preferences from {Legacy} to {Path}", legacy, path);
                throw;
            }

            try
            {
                File.Delete(legacy);
                TryDeleteEmptyDirectory(System.IO.Path.GetDirectoryName(legacy));
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger.LogWarning(ex, "Jellyflix: copied legacy user preferences but could not remove {Legacy}", legacy);
            }

            _logger.LogInformation("Jellyflix: moved user preferences from {Legacy} to {Path}", legacy, path);
            return;
        }
    }

    private IEnumerable<string> LegacyPaths(string currentPath)
    {
        var candidates = new List<string>();
        var pluginFolder = Plugin.Instance?.DataFolderPath;
        if (!string.IsNullOrWhiteSpace(pluginFolder))
        {
            candidates.Add(System.IO.Path.Combine(pluginFolder, "users.json"));
        }

        if (!string.IsNullOrWhiteSpace(_applicationPaths.PluginsPath))
        {
            candidates.Add(System.IO.Path.Combine(_applicationPaths.PluginsPath, "Jellyfin.Plugin.Jellyflix", "users.json"));
        }

        var fullCurrent = System.IO.Path.GetFullPath(currentPath);
        return candidates
            .Where(p => !string.Equals(System.IO.Path.GetFullPath(p), fullCurrent, StringComparison.Ordinal))
            .Distinct(StringComparer.Ordinal);
    }

    private void TryDeleteEmptyDirectory(string? directory)
    {
        if (string.IsNullOrEmpty(directory) || !Directory.Exists(directory))
        {
            return;
        }

        try
        {
            if (!Directory.EnumerateFileSystemEntries(directory).Any())
            {
                Directory.Delete(directory);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogDebug(ex, "Jellyflix: could not remove legacy preferences folder {Directory}", directory);
        }
    }
}
