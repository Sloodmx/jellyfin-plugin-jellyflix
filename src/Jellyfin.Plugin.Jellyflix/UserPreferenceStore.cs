using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Per-user choices, kept in users.json in the plugin's data folder.
/// Only holds the audio version for now: "", VFQ, VFF or VO.
/// </summary>
public class UserPreferenceStore
{
    private readonly ILogger<UserPreferenceStore> _logger;
    private readonly object _lock = new();
    private ConcurrentDictionary<Guid, string>? _audio;

    /// <summary>
    /// Initializes a new instance of the <see cref="UserPreferenceStore"/> class.
    /// </summary>
    /// <param name="logger">Logger.</param>
    public UserPreferenceStore(ILogger<UserPreferenceStore> logger)
    {
        _logger = logger;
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
        => Resolve(Load().TryGetValue(userId, out var v) ? v : null, Plugin.Instance?.Configuration.DefaultAudio);

    /// <summary>
    /// Combines a user's choice with the server default. "Automatic" is a
    /// choice too, so an empty value is not the same as none.
    /// </summary>
    /// <param name="chosen">What the user chose, null when nothing.</param>
    /// <param name="fallback">Server default.</param>
    /// <returns>The version to use.</returns>
    public static string Resolve(string? chosen, string? fallback)
        => chosen ?? (IsValid(fallback) ? fallback! : string.Empty);

    /// <summary>
    /// Saves the audio version a user prefers.
    /// </summary>
    /// <param name="userId">User id.</param>
    /// <param name="value">A valid preference.</param>
    public void SetAudio(Guid userId, string value)
    {
        var all = Load();
        lock (_lock)
        {
            all[userId] = value;

            var path = FilePath();
            if (path is null)
            {
                return;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var temp = path + ".tmp";
            File.WriteAllText(temp, JsonSerializer.Serialize(new Dictionary<Guid, string>(all)));
            File.Move(temp, path, true);
        }
    }

    private static string? FilePath()
        => Plugin.Instance is { } p ? Path.Combine(p.DataFolderPath, "users.json") : null;

    private ConcurrentDictionary<Guid, string> Load()
    {
        if (_audio is not null)
        {
            return _audio;
        }

        lock (_lock)
        {
            if (_audio is not null)
            {
                return _audio;
            }

            var path = FilePath();
            var all = new ConcurrentDictionary<Guid, string>();
            try
            {
                if (path is not null && File.Exists(path))
                {
                    foreach (var pair in JsonSerializer.Deserialize<Dictionary<Guid, string>>(File.ReadAllText(path)) ?? [])
                    {
                        if (IsValid(pair.Value))
                        {
                            all[pair.Key] = pair.Value;
                        }
                    }
                }
            }
            catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
            {
                _logger.LogWarning(ex, "Jellyflix: could not read the user preferences");
            }

            // Not cached before the plugin instance exists: there is no path yet.
            if (path is not null)
            {
                _audio = all;
            }

            return all;
        }
    }
}
