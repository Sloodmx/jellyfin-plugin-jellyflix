using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using MediaBrowser.Common.Plugins;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Jellyfin downloads the plugin picture once and keeps its path in meta.json. An update made by
/// Jellyflix copies that file, so the path can name the folder of the previous version, or the
/// previous logo. Such a path is cleared: Jellyfin then shows the catalog picture and downloads it.
/// </summary>
public sealed class PluginImageRepair : IHostedService
{
    private const string OldLogoFileName = "icon.png";

    private readonly IPluginManager _pluginManager;
    private readonly ILogger<PluginImageRepair> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="PluginImageRepair"/> class.
    /// </summary>
    /// <param name="pluginManager">Instance of the <see cref="IPluginManager"/> interface.</param>
    /// <param name="logger">Logger.</param>
    public PluginImageRepair(IPluginManager pluginManager, ILogger<PluginImageRepair> logger)
    {
        _pluginManager = pluginManager;
        _logger = logger;
    }

    /// <summary>
    /// Tells whether Jellyfin can no longer serve a saved picture, or would serve the previous logo.
    /// </summary>
    /// <param name="imagePath">Picture path saved in meta.json.</param>
    /// <param name="pluginPath">Folder of the running plugin.</param>
    /// <returns>True when the path must be cleared.</returns>
    public static bool IsStale(string? imagePath, string pluginPath)
    {
        if (string.IsNullOrWhiteSpace(imagePath))
        {
            return false;
        }

        // Same rule as Jellyfin: the picture must be inside the plugin folder.
        var root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(pluginPath)) + Path.DirectorySeparatorChar;
        var full = Path.GetFullPath(imagePath, root);
        return !full.StartsWith(root, StringComparison.OrdinalIgnoreCase)
            || !File.Exists(full)
            || string.Equals(Path.GetFileName(full), OldLogoFileName, StringComparison.OrdinalIgnoreCase);
    }

    /// <inheritdoc />
    public Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            var plugin = Plugin.Instance is { } instance ? _pluginManager.GetPlugin(instance.Id, instance.Version) : null;
            if (plugin is not null && !string.IsNullOrEmpty(plugin.Path) && IsStale(plugin.Manifest.ImagePath, plugin.Path))
            {
                plugin.Manifest.ImagePath = string.Empty;
                _pluginManager.SaveManifest(plugin.Manifest, plugin.Path);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        {
            _logger.LogWarning(ex, "Jellyflix: could not refresh the plugin picture");
        }

        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
