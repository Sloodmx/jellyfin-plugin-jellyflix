using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix;

/// <summary>
/// Jellyflix: a streaming-style skin for the Jellyfin web client.
/// </summary>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    private readonly ILogger<Plugin>? _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="Plugin"/> class.
    /// </summary>
    /// <param name="applicationPaths">Instance of the <see cref="IApplicationPaths"/> interface.</param>
    /// <param name="xmlSerializer">Instance of the <see cref="IXmlSerializer"/> interface.</param>
    /// <param name="logger">Logger for the plugin.</param>
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer, ILogger<Plugin> logger)
        : base(applicationPaths, xmlSerializer)
    {
        _logger = logger;
        MigrateLegacyConfiguration(applicationPaths.PluginConfigurationsPath, logger);
        Instance = this;
    }

    /// <summary>
    /// The plugin was called Amberfin before 1.2.0.0: carry its settings file over
    /// once, so updating from the catalog keeps the admin's settings. The copy is
    /// written to a temporary file in the same folder and moved into place
    /// atomically, so a crash or full disk never leaves a half-written config.
    /// </summary>
    /// <param name="configurationsPath">Jellyfin plugin configurations folder.</param>
    /// <returns>True when the legacy file was copied.</returns>
    public static bool MigrateLegacyConfiguration(string configurationsPath)
        => MigrateLegacyConfiguration(configurationsPath, null);

    /// <inheritdoc />
    public override void UpdateConfiguration(BasePluginConfiguration configuration)
    {
        if (configuration is PluginConfiguration config)
        {
            ConfigValidation.Normalize(config);
        }

        base.UpdateConfiguration(configuration);
    }

    /// <inheritdoc />
    public override string Name => "Jellyflix";

    /// <inheritdoc />
    public override Guid Id => Guid.Parse("4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60");

    /// <inheritdoc />
    public override string Description => "A streaming-style skin for the Jellyfin web client.";

    /// <summary>
    /// Gets the current plugin instance.
    /// </summary>
    public static Plugin? Instance { get; private set; }

    /// <inheritdoc />
    public IEnumerable<PluginPageInfo> GetPages()
    {
        return
        [
            new PluginPageInfo
            {
                Name = Name,
                EmbeddedResourcePath = string.Format(CultureInfo.InvariantCulture, "{0}.Configuration.configPage.html", GetType().Namespace)
            }
        ];
    }

    private static bool MigrateLegacyConfiguration(string configurationsPath, ILogger? logger)
    {
        string? temp = null;
        try
        {
            var current = Path.Combine(configurationsPath, "Jellyfin.Plugin.Jellyflix.xml");
            var legacy = Path.Combine(configurationsPath, "Jellyfin.Plugin.Amberfin.xml");
            if (File.Exists(current) || !File.Exists(legacy))
            {
                return false;
            }

            temp = current + ".tmp-" + Guid.NewGuid().ToString("N", CultureInfo.InvariantCulture);
            File.Copy(legacy, temp, overwrite: false);
            File.Move(temp, current, overwrite: false);
            temp = null;
            return true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            logger?.LogWarning(ex, "Jellyflix: could not migrate legacy Amberfin configuration");
            return false;
        }
        finally
        {
            if (temp is not null)
            {
                try
                {
                    if (File.Exists(temp))
                    {
                        File.Delete(temp);
                    }
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    logger?.LogDebug(ex, "Jellyflix: could not clean up temporary configuration file");
                }
            }
        }
    }
}
