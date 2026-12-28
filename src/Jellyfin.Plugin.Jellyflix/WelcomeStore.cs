using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Which edition of the welcome guide each user has closed, kept in
/// <c>DataPath/jellyflix/welcome.json</c> so it shows once per person and not
/// once per device.
/// </summary>
public class WelcomeStore
{
    private readonly ILogger<WelcomeStore> _logger;
    private readonly string _path;
    private readonly object _lock = new();
    private Dictionary<Guid, int>? _seen;

    /// <summary>
    /// Initializes a new instance of the <see cref="WelcomeStore"/> class.
    /// </summary>
    /// <param name="logger">Logger.</param>
    /// <param name="applicationPaths">Server application paths.</param>
    public WelcomeStore(ILogger<WelcomeStore> logger, IApplicationPaths applicationPaths)
    {
        _logger = logger;
        _path = Path.Combine(applicationPaths.DataPath, "jellyflix", "welcome.json");
    }

    /// <summary>
    /// Whether a user has closed this edition of the guide.
    /// </summary>
    /// <param name="userId">User id.</param>
    /// <param name="revision">Edition of the guide.</param>
    /// <returns>True when it must not open by itself again.</returns>
    public bool HasSeen(Guid userId, int revision)
    {
        lock (_lock)
        {
            try
            {
                return Load().TryGetValue(userId, out var seen) && seen == revision;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                // Unknown: better silent than a guide that comes back at every visit.
                _logger.LogWarning(ex, "Jellyflix: could not read {Path}", _path);
                return true;
            }
        }
    }

    /// <summary>
    /// Remembers that a user has closed this edition of the guide.
    /// </summary>
    /// <param name="userId">User id.</param>
    /// <param name="revision">Edition of the guide.</param>
    public void MarkSeen(Guid userId, int revision)
    {
        lock (_lock)
        {
            var next = new Dictionary<Guid, int>(Load()) { [userId] = revision };
            Directory.CreateDirectory(Path.GetDirectoryName(_path)!);
            var temp = _path + ".tmp";
            File.WriteAllText(temp, JsonSerializer.Serialize(next));
            File.Move(temp, _path, overwrite: true);
            _seen = next;
        }
    }

    private Dictionary<Guid, int> Load()
    {
        if (_seen is not null)
        {
            return _seen;
        }

        if (!File.Exists(_path))
        {
            return _seen = [];
        }

        try
        {
            _seen = JsonSerializer.Deserialize<Dictionary<Guid, int>>(File.ReadAllText(_path)) ?? [];
        }
        catch (JsonException ex)
        {
            // Worst case, the guide opens once more.
            _logger.LogWarning(ex, "Jellyflix: {Path} is not valid, starting over", _path);
            _seen = [];
        }

        return _seen;
    }
}
