using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Configuration;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// Result of checking the configured GitHub release channel for a Jellyflix
/// update. Nothing is downloaded automatically; this is only produced on an
/// administrator's request.
/// </summary>
public class PluginUpdateStatusDto
{
    /// <summary>Gets or sets the requested channel ("latest" or "dev").</summary>
    public string Channel { get; set; } = string.Empty;

    /// <summary>Gets or sets the currently running plugin version.</summary>
    public string CurrentVersion { get; set; } = string.Empty;

    /// <summary>Gets or sets the running version as shown to people, such as "v1.4.0.3-dev" for a dev build.</summary>
    public string CurrentVersionName { get; set; } = string.Empty;

    /// <summary>Gets or sets the SHA-256 of the currently running plugin DLL, or empty when unreadable.</summary>
    public string CurrentDllSha256 { get; set; } = string.Empty;

    /// <summary>Gets or sets the version published on the requested channel.</summary>
    public string RemoteVersion { get; set; } = string.Empty;

    /// <summary>Gets or sets the published version as shown to people.</summary>
    public string RemoteVersionName { get; set; } = string.Empty;

    /// <summary>Gets or sets the remote release commit, when published in build-info.json.</summary>
    public string? RemoteCommit { get; set; }

    /// <summary>Gets or sets the remote DLL SHA-256, when published in build-info.json.</summary>
    public string? RemoteDllSha256 { get; set; }

    /// <summary>Gets or sets a value indicating whether an update is available.</summary>
    public bool Available { get; set; }

    /// <summary>Gets or sets a value indicating whether a previously installed update awaits a restart.</summary>
    public bool RestartRequired { get; set; }
}

/// <summary>
/// Result of an administrator-requested plugin update installation.
/// </summary>
public class PluginInstallResultDto
{
    /// <summary>Gets or sets a value indicating whether a new version was installed.</summary>
    public bool Installed { get; set; }

    /// <summary>Gets or sets a value indicating whether the installation was skipped as already up to date.</summary>
    public bool AlreadyUpToDate { get; set; }

    /// <summary>Gets or sets a value indicating whether Jellyfin must be restarted to load the update.</summary>
    public bool RestartRequired { get; set; }

    /// <summary>Gets or sets the requested channel ("latest" or "dev").</summary>
    public string Channel { get; set; } = string.Empty;

    /// <summary>Gets or sets the installed (or remote, when already up to date) version.</summary>
    public string Version { get; set; } = string.Empty;

    /// <summary>Gets or sets that version as shown to people, such as "v1.4.0.3-dev" for a dev build.</summary>
    public string VersionName { get; set; } = string.Empty;

    /// <summary>Gets or sets the installed (or remote) commit, when known.</summary>
    public string? Commit { get; set; }

    /// <summary>Gets or sets the backup archive file name created before installation.</summary>
    public string? BackupFile { get; set; }

    /// <summary>Gets or sets an optional human-readable message.</summary>
    public string? Message { get; set; }
}

/// <summary>
/// Error raised when checking or installing a Jellyflix update fails. When
/// <see cref="IsConflict"/> is true, another installation is already running.
/// </summary>
public class PluginUpdateException : Exception
{
    /// <summary>
    /// Initializes a new instance of the <see cref="PluginUpdateException"/> class.
    /// </summary>
    /// <param name="message">Human-readable error message.</param>
    /// <param name="inner">Optional inner exception.</param>
    /// <param name="isConflict">Whether the failure is a concurrent installation conflict.</param>
    public PluginUpdateException(string message, Exception? inner = null, bool isConflict = false)
        : base(message, inner)
    {
        IsConflict = isConflict;
    }

    /// <summary>
    /// Gets a value indicating whether the failure is a concurrent installation conflict.
    /// </summary>
    public bool IsConflict { get; }
}

/// <summary>
/// Checks the fixed <c>Sloodmx/jellyfin-plugin-jellyflix</c> GitHub releases for
/// the <c>latest</c> and <c>dev</c> channels and installs a verified update on
/// explicit administrator request. Network downloads are bounded, the package
/// is validated before any file is touched, a zip backup of the current plugin
/// folder is always kept, and new versions are staged next to the current one.
/// </summary>
public class PluginUpdateService
{
    private const string Repo = "Sloodmx/jellyfin-plugin-jellyflix";
    private const string ApiBase = "https://api.github.com/repos/" + Repo;
    private const string DownloadBase = "https://github.com/" + Repo + "/releases/download";
    private const string UserAgent = "Jellyflix-Plugin";
    private const string ApiAccept = "application/vnd.github+json";
    private const string BuildInfoAssetName = "build-info.json";
    private const string MetaFileName = "meta.json";
    private const string DllFileName = "Jellyfin.Plugin.Jellyflix.dll";
    private const int MaxReleaseBytes = 1024 * 1024;
    private const int MaxBuildInfoBytes = 64 * 1024;
    private const int MaxZipBytes = 64 * 1024 * 1024;
    private const int MaxZipEntries = 32;
    private const long MaxZipUncompressedBytes = 64L * 1024 * 1024;
    private const int MaxRedirects = 5;
    private const int MaxMetaBytes = 64 * 1024;
    private const string DefaultPluginGuid = "4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60";

    private static readonly TimeSpan ApiTimeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan BuildInfoTimeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan ZipTimeout = TimeSpan.FromSeconds(120);

    private static readonly Regex VersionRegex = new(@"\A[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex BuiltAtRegex = new(@"\A[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,7})?(Z|[+-][0-9]{2}:[0-9]{2})\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex LegacyTagRegex = new(@"\Av((?:[0-9]+\.){3}[0-9]+)\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex SafeNameRegex = new(@"\A[A-Za-z0-9._-]+\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex CommitRegex = new(@"\A[0-9a-fA-F]{40}\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex LowerHex64Regex = new(@"\A[0-9a-f]{64}\z", RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly string[] BuildInfoKeys =
    [
        "channel",
        "version",
        "commit",
        "dllSha256",
        "zipSha256",
        "zipName",
        "builtAt"
    ];

    private static readonly string[] ApiAllowedHosts = ["api.github.com"];
    private static readonly string[] DownloadAllowedHosts =
    [
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com"
    ];

    private static readonly SemaphoreSlim InstallLock = new(1, 1);
    private static int _restartRequired;

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IApplicationPaths _applicationPaths;
    private readonly ILogger<PluginUpdateService> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="PluginUpdateService"/> class.
    /// </summary>
    /// <param name="httpClientFactory">HTTP client factory for GitHub requests.</param>
    /// <param name="applicationPaths">Server application paths (plugins and data folders).</param>
    /// <param name="logger">Logger.</param>
    public PluginUpdateService(
        IHttpClientFactory httpClientFactory,
        IApplicationPaths applicationPaths,
        ILogger<PluginUpdateService> logger)
    {
        _httpClientFactory = httpClientFactory;
        _applicationPaths = applicationPaths;
        _logger = logger;
    }

    /// <summary>
    /// Gets a value indicating whether an update has been installed and Jellyfin
    /// must be restarted to load it.
    /// </summary>
    public static bool RestartRequired => Volatile.Read(ref _restartRequired) != 0;

    /// <summary>
    /// Clears the restart flag between tests.
    /// </summary>
    internal static void ResetRestartRequired()
    {
        Interlocked.Exchange(ref _restartRequired, 0);
    }

    /// <summary>
    /// Parses an explicit update channel case-insensitively. Only "latest" and
    /// "dev" are accepted.
    /// </summary>
    /// <param name="value">Raw channel value.</param>
    /// <param name="channel">Normalized channel when valid.</param>
    /// <returns>True when the value names a supported channel.</returns>
    internal static bool TryParseRequestedChannel(string? value, out string channel)
    {
        var normalized = (value ?? string.Empty).Trim().ToLowerInvariant();
        if (normalized == "latest" || normalized == "dev")
        {
            channel = normalized;
            return true;
        }

        channel = string.Empty;
        return false;
    }

    /// <summary>
    /// Resolves the channel from the plugin configuration, falling back to
    /// "latest" when missing or invalid.
    /// </summary>
    /// <returns>"latest" or "dev".</returns>
    internal static string ResolveConfiguredChannel()
    {
        return ConfigValidation.NormalizeUpdateChannel(Plugin.Instance?.Configuration.UpdateChannel);
    }

    /// <summary>
    /// Resolves an optional requested channel: null uses the configuration,
    /// anything else must explicitly name a supported channel.
    /// </summary>
    /// <param name="channel">Raw requested channel.</param>
    /// <returns>Normalized channel.</returns>
    internal static string ResolveChannel(string? channel)
    {
        if (channel is null)
        {
            return ResolveConfiguredChannel();
        }

        if (!TryParseRequestedChannel(channel, out var normalized))
        {
            throw new ArgumentException("channel must be 'latest' or 'dev'.", nameof(channel));
        }

        return normalized;
    }

    /// <summary>
    /// Parses a four-part numeric plugin version.
    /// </summary>
    /// <param name="value">Version text.</param>
    /// <param name="version">Parsed version when valid.</param>
    /// <returns>True when valid.</returns>
    internal static bool TryParsePluginVersion(string? value, out Version? version)
    {
        version = null;
        if (string.IsNullOrEmpty(value) || !VersionRegex.IsMatch(value))
        {
            return false;
        }

        var parts = value.Split('.');
        if (parts.Length != 4)
        {
            return false;
        }

        var numbers = new int[4];
        for (var i = 0; i < parts.Length; i++)
        {
            if (!int.TryParse(parts[i], NumberStyles.None, CultureInfo.InvariantCulture, out numbers[i]))
            {
                return false;
            }
        }

        version = new Version(numbers[0], numbers[1], numbers[2], numbers[3]);
        return true;
    }

    /// <summary>
    /// Decides whether a remote release is an update. A newer version is always
    /// an update; an older one is never. The same version is an update only when
    /// both DLL hashes are present and differ.
    /// </summary>
    /// <param name="currentVersion">Installed version.</param>
    /// <param name="currentDllSha256">SHA-256 of the installed DLL, or empty.</param>
    /// <param name="remoteVersion">Remote version.</param>
    /// <param name="remoteDllSha256">SHA-256 from build-info.json, or null.</param>
    /// <returns>True when an update should be offered.</returns>
    internal static bool IsUpdateAvailable(
        string? currentVersion,
        string? currentDllSha256,
        string remoteVersion,
        string? remoteDllSha256)
    {
        if (!TryParsePluginVersion(remoteVersion, out var remote) || remote is null)
        {
            return false;
        }

        if (!TryParsePluginVersion(currentVersion, out var current) || current is null)
        {
            return true;
        }

        var compare = remote.CompareTo(current);
        if (compare > 0)
        {
            return true;
        }

        if (compare < 0)
        {
            return false;
        }

        var currentHash = (currentDllSha256 ?? string.Empty).Trim();
        var remoteHash = (remoteDllSha256 ?? string.Empty).Trim();
        return currentHash.Length == 64
            && remoteHash.Length == 64
            && !string.Equals(currentHash, remoteHash, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Formats a version for people. Jellyfin only accepts numeric plugin
    /// versions, so the channel is added here and never to the real number.
    /// </summary>
    /// <param name="version">Four-part numeric version.</param>
    /// <param name="channel">Channel the build comes from.</param>
    /// <returns>"v1.4.0.3" for a stable build, "v1.4.0.3-dev" for a dev build.</returns>
    internal static string FormatVersionName(string? version, string? channel)
    {
        return string.IsNullOrEmpty(version)
            ? string.Empty
            : "v" + version + (string.Equals(channel, "dev", StringComparison.Ordinal) ? "-dev" : string.Empty);
    }

    /// <summary>
    /// Reads the channel of the running build from its informational version,
    /// which scripts/build.sh ends with "-dev" for dev builds.
    /// </summary>
    /// <param name="informationalVersion">Informational version of the assembly.</param>
    /// <returns>"dev" or "latest".</returns>
    internal static string ChannelOfBuild(string? informationalVersion)
    {
        return (informationalVersion ?? string.Empty).EndsWith("-dev", StringComparison.Ordinal) ? "dev" : "latest";
    }

    private static string RunningBuildChannel()
    {
        return ChannelOfBuild(typeof(Plugin).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion);
    }

    /// <summary>
    /// Reads the running plugin version and the SHA-256 of its assembly file.
    /// Missing or unreadable files produce an empty hash.
    /// </summary>
    /// <returns>Current version and lowercase DLL SHA-256 (or empty).</returns>
    internal static (string Version, string DllSha256) GetCurrentPluginInfo()
    {
        var version = Plugin.Instance?.Version?.ToString()
            ?? typeof(Plugin).Assembly.GetName().Version?.ToString()
            ?? string.Empty;
        var path = Plugin.Instance?.AssemblyFilePath;
        return (version, ComputeFileSha256OrEmpty(path));
    }

    /// <summary>
    /// Checks the requested channel (or the configured channel when null) for an
    /// update. Throws <see cref="PluginUpdateException"/> for GitHub/network or
    /// package metadata errors.
    /// </summary>
    /// <param name="channel">Optional explicit channel ("latest" or "dev").</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Update status.</returns>
    public async Task<PluginUpdateStatusDto> CheckAsync(string? channel, CancellationToken cancellationToken)
    {
        var resolved = ResolveChannel(channel);
        var current = GetCurrentPluginInfo();
        return await CheckCoreAsync(resolved, current.Version, current.DllSha256, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Checks a channel against explicit current version/hash values. Used by
    /// tests and by <see cref="CheckAsync"/>.
    /// </summary>
    /// <param name="channel">Explicit normalized channel.</param>
    /// <param name="currentVersion">Installed version.</param>
    /// <param name="currentDllSha256">Installed DLL SHA-256 (or empty).</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Update status.</returns>
    internal async Task<PluginUpdateStatusDto> CheckCoreAsync(
        string channel,
        string currentVersion,
        string currentDllSha256,
        CancellationToken cancellationToken)
    {
        if (!TryParseRequestedChannel(channel, out var normalized))
        {
            throw new ArgumentException("channel must be 'latest' or 'dev'.", nameof(channel));
        }

        RemoteRelease remote;
        try
        {
            remote = await FetchRemoteReleaseAsync(normalized, cancellationToken).ConfigureAwait(false);
        }
        catch (PluginUpdateException ex)
        {
            _logger.LogWarning(ex, "Jellyflix update: check failed for channel {Channel}", normalized);
            throw;
        }

        return new PluginUpdateStatusDto
        {
            Channel = normalized,
            CurrentVersion = currentVersion ?? string.Empty,
            CurrentVersionName = FormatVersionName(currentVersion, RunningBuildChannel()),
            CurrentDllSha256 = currentDllSha256 ?? string.Empty,
            RemoteVersion = remote.Version,
            RemoteVersionName = FormatVersionName(remote.Version, normalized),
            RemoteCommit = remote.Commit,
            RemoteDllSha256 = remote.DllSha256,
            Available = IsUpdateAvailable(currentVersion, currentDllSha256, remote.Version, remote.DllSha256),
            RestartRequired = RestartRequired
        };
    }

    /// <summary>
    /// Downloads, verifies and installs the latest update for the requested
    /// channel (or the configured channel when null). When no update is
    /// available, returns <see cref="PluginInstallResultDto.AlreadyUpToDate"/>.
    /// </summary>
    /// <param name="channel">Optional explicit channel ("latest" or "dev").</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Installation result.</returns>
    public async Task<PluginInstallResultDto> InstallAsync(string? channel, CancellationToken cancellationToken)
    {
        var resolved = ResolveChannel(channel);
        var current = GetCurrentPluginInfo();
        var assemblyPath = Plugin.Instance?.AssemblyFilePath;
        if (string.IsNullOrWhiteSpace(assemblyPath))
        {
            throw new PluginUpdateException("The current plugin location is unknown, so the update cannot be installed.");
        }

        string? currentDirectory;
        try
        {
            currentDirectory = Path.GetDirectoryName(assemblyPath);
        }
        catch (Exception ex) when (ex is ArgumentException or PathTooLongException or NotSupportedException)
        {
            currentDirectory = null;
        }

        if (string.IsNullOrWhiteSpace(currentDirectory) || !Directory.Exists(currentDirectory))
        {
            throw new PluginUpdateException("The current plugin folder was not found, so the update cannot be installed.");
        }

        return await InstallCoreAsync(
            resolved,
            current.Version,
            current.DllSha256,
            currentDirectory,
            _applicationPaths.PluginsPath,
            cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Installs an update using explicit local paths and current plugin
    /// information. Used by <see cref="InstallAsync"/> and tests.
    /// </summary>
    /// <param name="channel">Explicit channel.</param>
    /// <param name="currentVersion">Installed version.</param>
    /// <param name="currentDllSha256">Installed DLL SHA-256 (or empty).</param>
    /// <param name="currentDir">Current plugin folder.</param>
    /// <param name="pluginsPath">Plugins root folder.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Installation result.</returns>
    internal async Task<PluginInstallResultDto> InstallCoreAsync(
        string channel,
        string currentVersion,
        string? currentDllSha256,
        string currentDir,
        string pluginsPath,
        CancellationToken cancellationToken)
    {
        if (!TryParseRequestedChannel(channel, out var normalized))
        {
            throw new ArgumentException("channel must be 'latest' or 'dev'.", nameof(channel));
        }

        if (string.IsNullOrWhiteSpace(currentDir))
        {
            throw new PluginUpdateException("The current plugin folder is unknown, so the update cannot be installed.");
        }

        string fullCurrentDir;
        try
        {
            fullCurrentDir = Path.GetFullPath(currentDir);
        }
        catch (Exception ex) when (ex is ArgumentException or PathTooLongException or NotSupportedException)
        {
            throw new PluginUpdateException("The current plugin folder path is invalid.", ex);
        }

        if (!Directory.Exists(fullCurrentDir))
        {
            throw new PluginUpdateException("The current plugin folder was not found, so the update cannot be installed.");
        }

        if (string.IsNullOrWhiteSpace(pluginsPath))
        {
            throw new PluginUpdateException("The plugins folder path is unknown, so the update cannot be installed.");
        }

        string fullPluginsPath;
        try
        {
            fullPluginsPath = Path.GetFullPath(pluginsPath);
        }
        catch (Exception ex) when (ex is ArgumentException or PathTooLongException or NotSupportedException)
        {
            throw new PluginUpdateException("The plugins folder path is invalid.", ex);
        }

        if (!await InstallLock.WaitAsync(0, cancellationToken).ConfigureAwait(false))
        {
            throw new PluginUpdateException("Another update installation is already in progress.", isConflict: true);
        }

        try
        {
            return await InstallCoreLockedAsync(
                normalized,
                currentVersion ?? string.Empty,
                currentDllSha256,
                fullCurrentDir,
                fullPluginsPath,
                cancellationToken).ConfigureAwait(false);
        }
        catch (PluginUpdateException ex)
        {
            _logger.LogWarning(ex, "Jellyflix update: installation failed on channel {Channel}", normalized);
            throw;
        }
        finally
        {
            InstallLock.Release();
        }
    }

    /// <summary>
    /// Parses and validates build-info.json for the requested channel.
    /// </summary>
    /// <param name="bytes">Raw JSON bytes.</param>
    /// <param name="requestedChannel">Channel requested ("latest" or "dev").</param>
    /// <returns>Validated build info.</returns>
    internal static BuildInfoData ParseBuildInfo(byte[] bytes, string requestedChannel)
    {
        if (bytes.Length == 0 || bytes.Length > MaxBuildInfoBytes)
        {
            throw new PluginUpdateException("The build-info.json file has an invalid size.");
        }

        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(bytes, new JsonDocumentOptions { MaxDepth = 8 });
        }
        catch (JsonException ex)
        {
            throw new PluginUpdateException("The build-info.json file is not valid JSON.", ex);
        }

        using (doc)
        {
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                throw new PluginUpdateException("The build-info.json file must be a JSON object.");
            }

            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (var prop in root.EnumerateObject())
            {
                if (Array.IndexOf(BuildInfoKeys, prop.Name) < 0)
                {
                    throw new PluginUpdateException("The build-info.json file contains an unexpected field.");
                }

                if (!seen.Add(prop.Name))
                {
                    throw new PluginUpdateException("The build-info.json file contains duplicate fields.");
                }

                if (prop.Value.ValueKind != JsonValueKind.String)
                {
                    throw new PluginUpdateException("The build-info.json file contains a non-string field.");
                }
            }

            if (seen.Count != BuildInfoKeys.Length)
            {
                throw new PluginUpdateException("The build-info.json file is missing required fields.");
            }

            var channel = root.GetProperty("channel").GetString()!;
            var version = root.GetProperty("version").GetString()!;
            var commit = root.GetProperty("commit").GetString()!;
            var dllSha256 = root.GetProperty("dllSha256").GetString()!;
            var zipSha256 = root.GetProperty("zipSha256").GetString()!;
            var zipName = root.GetProperty("zipName").GetString()!;
            var builtAt = root.GetProperty("builtAt").GetString()!;

            if (!string.Equals(channel, requestedChannel, StringComparison.Ordinal))
            {
                throw new PluginUpdateException("The build-info.json channel does not match the requested channel.");
            }

            if (!TryParsePluginVersion(version, out _))
            {
                throw new PluginUpdateException("The build-info.json file has an invalid version.");
            }

            if (!CommitRegex.IsMatch(commit))
            {
                throw new PluginUpdateException("The build-info.json file has an invalid commit.");
            }

            if (!LowerHex64Regex.IsMatch(dllSha256) || !LowerHex64Regex.IsMatch(zipSha256))
            {
                throw new PluginUpdateException("The build-info.json file has an invalid SHA-256 hash.");
            }

            if (!IsSafeFileName(zipName))
            {
                throw new PluginUpdateException("The build-info.json file has an invalid package name.");
            }

            var expectedZipName = string.Equals(channel, "dev", StringComparison.Ordinal)
                ? "jellyflix-dev.zip"
                : $"jellyflix_{version}.zip";
            if (!string.Equals(zipName, expectedZipName, StringComparison.Ordinal))
            {
                throw new PluginUpdateException("The build-info.json file has an unexpected package name.");
            }

            if (builtAt.Length == 0
                || builtAt.Length > 64
                || !BuiltAtRegex.IsMatch(builtAt)
                || !DateTimeOffset.TryParse(builtAt, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out _))
            {
                throw new PluginUpdateException("The build-info.json file has an invalid builtAt timestamp.");
            }

            return new BuildInfoData(
                channel,
                version,
                commit.ToLowerInvariant(),
                dllSha256,
                zipSha256,
                zipName,
                builtAt);
        }
    }

    /// <summary>
    /// Parses and validates a SHA-256 digest from a GitHub release asset's
    /// <c>digest</c> field.
    /// </summary>
    /// <param name="raw">Raw digest, for example "sha256:abc...".</param>
    /// <returns>Lowercase 64-hex hash, or null when the field is absent.</returns>
    internal static string? ParseAssetDigestSha256(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        const string prefix = "sha256:";
        if (!raw.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
        {
            throw new PluginUpdateException("The release asset digest is not a SHA-256 digest.");
        }

        var hex = raw.Substring(prefix.Length);
        if (hex.Length != 64 || !hex.All(Uri.IsHexDigit))
        {
            throw new PluginUpdateException("The release asset digest is malformed.");
        }

        return hex.ToLowerInvariant();
    }

    /// <summary>
    /// Fully validates an update zip before any filesystem change: bounded flat
    /// root entries, no directories/traversal, bounded uncompressed size, the
    /// required DLL, and the DLL hash against build-info.json when present.
    /// </summary>
    /// <param name="zipBytes">Downloaded zip bytes.</param>
    /// <param name="buildInfo">Build info for the release, or null for legacy stable releases.</param>
    /// <param name="maxUncompressedBytes">Maximum total uncompressed size.</param>
    /// <param name="maxEntries">Maximum number of entries.</param>
    /// <returns>Map of validated file name to bytes.</returns>
    internal static IReadOnlyDictionary<string, byte[]> ValidatePackage(
        byte[] zipBytes,
        BuildInfoData? buildInfo,
        long maxUncompressedBytes = MaxZipUncompressedBytes,
        int maxEntries = MaxZipEntries)
    {
        if (zipBytes.Length == 0 || zipBytes.Length > MaxZipBytes)
        {
            throw new PluginUpdateException("The update package has an invalid size.");
        }

        if (maxEntries <= 0 || maxUncompressedBytes <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(maxEntries));
        }

        ValidateZipDirectory(zipBytes, maxEntries);
        var files = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        try
        {
            using var archive = new ZipArchive(new MemoryStream(zipBytes, writable: false), ZipArchiveMode.Read, leaveOpen: false);
            if (archive.Entries.Count == 0 || archive.Entries.Count > maxEntries)
            {
                throw new PluginUpdateException("The update package contains too many files.");
            }

            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            long total = 0;
            foreach (var entry in archive.Entries)
            {
                var name = entry.FullName;
                if (IsDirectoryEntry(entry)
                    || string.IsNullOrEmpty(name)
                    || !IsSafeFileName(name)
                    || !string.Equals(entry.Name, name, StringComparison.Ordinal))
                {
                    throw new PluginUpdateException("The update package contains an unsafe or nested file name.");
                }

                if (!seen.Add(name))
                {
                    throw new PluginUpdateException("The update package contains duplicate file names.");
                }

                if (entry.Length < 0 || entry.Length > maxUncompressedBytes - total)
                {
                    throw new PluginUpdateException("The update package exceeds the uncompressed size limit.");
                }

                using var entryStream = entry.Open();
                using var buffer = new MemoryStream();
                var chunk = new byte[81920];
                int read;
                while ((read = entryStream.Read(chunk, 0, chunk.Length)) > 0)
                {
                    if (buffer.Length + read > maxUncompressedBytes - total)
                    {
                        throw new PluginUpdateException("The update package exceeds the uncompressed size limit.");
                    }

                    buffer.Write(chunk, 0, read);
                }

                total += buffer.Length;
                if (total > maxUncompressedBytes)
                {
                    throw new PluginUpdateException("The update package exceeds the uncompressed size limit.");
                }

                files[name] = buffer.ToArray();
            }
        }
        catch (PluginUpdateException)
        {
            throw;
        }
        catch (Exception ex) when (ex is InvalidDataException or NotSupportedException or IOException or UnauthorizedAccessException or ArgumentException)
        {
            throw new PluginUpdateException("The update package is invalid, encrypted or uses an unsupported compression method.", ex);
        }

        if (!files.TryGetValue(DllFileName, out var dll))
        {
            throw new PluginUpdateException("The update package does not contain " + DllFileName + ".");
        }

        if (buildInfo is not null
            && !string.Equals(ComputeSha256Hex(dll), buildInfo.DllSha256, StringComparison.Ordinal))
        {
            throw new PluginUpdateException("The plugin DLL in the update package does not match build-info.json.");
        }

        return files;
    }

    private static void ValidateZipDirectory(byte[] zipBytes, int maxEntries)
    {
        const int EocdSize = 22;
        const uint CentralSignature = 0x02014b50;
        const uint LocalSignature = 0x04034b50;

        if (zipBytes.Length < EocdSize)
        {
            throw new PluginUpdateException("The update package is not a valid zip archive.");
        }

        var eocd = -1;
        var minimum = Math.Max(0, zipBytes.Length - EocdSize - 0xFFFF);
        for (var i = zipBytes.Length - EocdSize; i >= minimum; i--)
        {
            if (zipBytes[i] == 0x50
                && zipBytes[i + 1] == 0x4b
                && zipBytes[i + 2] == 0x05
                && zipBytes[i + 3] == 0x06)
            {
                var commentLength = BinaryPrimitives.ReadUInt16LittleEndian(zipBytes.AsSpan(i + 20, 2));
                if (i + EocdSize + commentLength == zipBytes.Length)
                {
                    eocd = i;
                    break;
                }
            }
        }

        if (eocd < 0)
        {
            throw new PluginUpdateException("The update package is not a valid zip archive.");
        }

        var eocdSpan = zipBytes.AsSpan(eocd, EocdSize);
        var diskNumber = BinaryPrimitives.ReadUInt16LittleEndian(eocdSpan.Slice(4, 2));
        var centralDisk = BinaryPrimitives.ReadUInt16LittleEndian(eocdSpan.Slice(6, 2));
        var entriesOnDisk = BinaryPrimitives.ReadUInt16LittleEndian(eocdSpan.Slice(8, 2));
        var totalEntries = BinaryPrimitives.ReadUInt16LittleEndian(eocdSpan.Slice(10, 2));
        var centralSize = BinaryPrimitives.ReadUInt32LittleEndian(eocdSpan.Slice(12, 4));
        var centralOffset = BinaryPrimitives.ReadUInt32LittleEndian(eocdSpan.Slice(16, 4));

        if (diskNumber != 0 || centralDisk != 0 || entriesOnDisk != totalEntries)
        {
            throw new PluginUpdateException("The update package uses an unsupported multi-disk zip layout.");
        }

        if (totalEntries == 0xFFFF
            || entriesOnDisk == 0xFFFF
            || centralSize == 0xFFFFFFFF
            || centralOffset == 0xFFFFFFFF)
        {
            throw new PluginUpdateException("The update package uses an unsupported ZIP64 layout.");
        }

        if (totalEntries == 0 || totalEntries > maxEntries)
        {
            throw new PluginUpdateException("The update package contains too many files.");
        }

        var centralEnd = (long)centralOffset + centralSize;
        if (centralEnd > zipBytes.Length)
        {
            throw new PluginUpdateException("The update package central directory is invalid.");
        }

        long position = centralOffset;
        for (var index = 0; index < totalEntries; index++)
        {
            if (position + 46 > centralEnd)
            {
                throw new PluginUpdateException("The update package central directory is invalid.");
            }

            var entrySpan = zipBytes.AsSpan((int)position, 46);
            if (BinaryPrimitives.ReadUInt32LittleEndian(entrySpan.Slice(0, 4)) != CentralSignature)
            {
                throw new PluginUpdateException("The update package central directory is invalid.");
            }

            var flags = BinaryPrimitives.ReadUInt16LittleEndian(entrySpan.Slice(8, 2));
            var method = BinaryPrimitives.ReadUInt16LittleEndian(entrySpan.Slice(10, 2));
            if ((flags & 0x0001) != 0 || (flags & 0x0040) != 0)
            {
                throw new PluginUpdateException("Encrypted update packages are not supported.");
            }

            if (method != 0 && method != 8)
            {
                throw new PluginUpdateException("The update package uses an unsupported compression method.");
            }

            var nameLength = BinaryPrimitives.ReadUInt16LittleEndian(entrySpan.Slice(28, 2));
            var extraLength = BinaryPrimitives.ReadUInt16LittleEndian(entrySpan.Slice(30, 2));
            var commentLength = BinaryPrimitives.ReadUInt16LittleEndian(entrySpan.Slice(32, 2));
            var localOffset = BinaryPrimitives.ReadUInt32LittleEndian(entrySpan.Slice(42, 4));
            if (localOffset == 0xFFFFFFFF)
            {
                throw new PluginUpdateException("The update package uses an unsupported ZIP64 layout.");
            }

            if ((long)localOffset + 30 > zipBytes.Length)
            {
                throw new PluginUpdateException("The update package local header is invalid.");
            }

            var localSpan = zipBytes.AsSpan((int)localOffset, 30);
            if (BinaryPrimitives.ReadUInt32LittleEndian(localSpan.Slice(0, 4)) != LocalSignature)
            {
                throw new PluginUpdateException("The update package local header is invalid.");
            }

            var localFlags = BinaryPrimitives.ReadUInt16LittleEndian(localSpan.Slice(6, 2));
            var localMethod = BinaryPrimitives.ReadUInt16LittleEndian(localSpan.Slice(8, 2));
            if ((localFlags & 0x0001) != 0 || (localFlags & 0x0040) != 0)
            {
                throw new PluginUpdateException("Encrypted update packages are not supported.");
            }

            if (localMethod != method || (localMethod != 0 && localMethod != 8))
            {
                throw new PluginUpdateException("The update package uses an unsupported compression method.");
            }

            var next = position + 46 + nameLength + extraLength + commentLength;
            if (next > centralEnd)
            {
                throw new PluginUpdateException("The update package central directory is invalid.");
            }

            position = next;
        }

        if (position != centralEnd)
        {
            throw new PluginUpdateException("The update package central directory is invalid.");
        }
    }

    private static bool IsDirectoryEntry(ZipArchiveEntry entry)
    {
        if (entry.FullName.EndsWith("/", StringComparison.Ordinal)
            || entry.FullName.EndsWith("\\", StringComparison.Ordinal))
        {
            return true;
        }

        var attributes = entry.ExternalAttributes;
        if ((attributes & 0x10) != 0)
        {
            return true;
        }

        var unixMode = (attributes >> 16) & 0xF000;
        return unixMode == 0x4000;
    }

    private async Task<PluginInstallResultDto> InstallCoreLockedAsync(
        string channel,
        string currentVersion,
        string? currentDllSha256,
        string currentDir,
        string pluginsPath,
        CancellationToken cancellationToken)
    {
        ValidateCurrentPluginDirectory(currentDir, pluginsPath);
        var remote = await FetchRemoteReleaseAsync(channel, cancellationToken).ConfigureAwait(false);
        if (!IsUpdateAvailable(currentVersion, currentDllSha256, remote.Version, remote.DllSha256))
        {
            return new PluginInstallResultDto
            {
                Installed = false,
                AlreadyUpToDate = true,
                RestartRequired = RestartRequired,
                Channel = channel,
                Version = remote.Version,
                VersionName = FormatVersionName(remote.Version, channel),
                Commit = remote.Commit,
                BackupFile = null
            };
        }

        var zipName = remote.BuildInfo?.ZipName ?? $"jellyflix_{remote.Version}.zip";
        if (!remote.Assets.TryGetValue(zipName, out var zipAsset))
        {
            throw new PluginUpdateException("The release does not contain the expected plugin package.");
        }

        string? expectedZipHash;
        if (remote.BuildInfo is { } buildInfo)
        {
            var digestHash = ParseAssetDigestSha256(zipAsset.Digest);
            if (digestHash is not null
                && !string.Equals(digestHash, buildInfo.ZipSha256, StringComparison.Ordinal))
            {
                throw new PluginUpdateException("The release asset digest does not match build-info.json.");
            }

            expectedZipHash = buildInfo.ZipSha256;
        }
        else
        {
            expectedZipHash = ParseAssetDigestSha256(zipAsset.Digest);
        }

        if (expectedZipHash is null)
        {
            throw new PluginUpdateException("The release does not publish a SHA-256 checksum for the plugin package.");
        }

        var zipUri = BuildDownloadUri(remote.TagName, zipName);
        var zipBytes = await GetBytesAsync(zipUri, null, MaxZipBytes, ZipTimeout, isApi: false, cancellationToken).ConfigureAwait(false);
        if (!string.Equals(ComputeSha256Hex(zipBytes), expectedZipHash, StringComparison.Ordinal))
        {
            throw new PluginUpdateException("The downloaded update package failed SHA-256 verification.");
        }

        var files = ValidatePackage(zipBytes, remote.BuildInfo);

        var backupPath = CreateBackup(currentDir, currentVersion);
        var backupFileName = Path.GetFileName(backupPath);
        var isSameVersion = TryParsePluginVersion(currentVersion, out var parsedCurrent)
            && parsedCurrent is not null
            && TryParsePluginVersion(remote.Version, out var parsedRemote)
            && parsedRemote is not null
            && parsedRemote.CompareTo(parsedCurrent) == 0;

        var oldDirectoryRemoved = true;
        if (isSameVersion && !OperatingSystem.IsWindows())
        {
            InstallIntoCurrentDirectory(currentDir, files, remote.Version, backupPath);
        }
        else
        {
            var targetSuffix = isSameVersion
                ? ShortHash(remote.DllSha256 ?? expectedZipHash)
                : null;
            oldDirectoryRemoved = InstallIntoNewDirectory(
                currentDir,
                pluginsPath,
                files,
                remote.Version,
                backupFileName,
                targetSuffix);
        }

        Interlocked.Exchange(ref _restartRequired, 1);
        var message = oldDirectoryRemoved
            ? "Update installed. Restart Jellyfin to load the new version."
            : "Update installed. Restart Jellyfin to load the new version. The previous plugin folder could not be removed and was kept until the next server restart.";
        return new PluginInstallResultDto
        {
            Installed = true,
            AlreadyUpToDate = false,
            RestartRequired = true,
            Channel = channel,
            Version = remote.Version,
            VersionName = FormatVersionName(remote.Version, channel),
            Commit = remote.Commit,
            BackupFile = backupFileName,
            Message = message
        };
    }

    private static void ValidateCurrentPluginDirectory(string currentDir, string pluginsPath)
    {
        string fullCurrent;
        string fullPlugins;
        try
        {
            fullCurrent = NormalizeDirectoryPath(Path.GetFullPath(currentDir));
            fullPlugins = NormalizeDirectoryPath(Path.GetFullPath(pluginsPath));
        }
        catch (Exception ex) when (ex is ArgumentException or PathTooLongException or NotSupportedException)
        {
            throw new PluginUpdateException("The plugin folder path is invalid.", ex);
        }

        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        if (string.Equals(fullCurrent, fullPlugins, comparison))
        {
            throw new PluginUpdateException("Refusing to update the plugins root folder itself.");
        }

        var pluginsPrefix = fullPlugins.EndsWith(Path.DirectorySeparatorChar.ToString(), StringComparison.Ordinal)
            ? fullPlugins
            : fullPlugins + Path.DirectorySeparatorChar;
        if (!fullCurrent.StartsWith(pluginsPrefix, comparison) || fullCurrent.Length <= pluginsPrefix.Length)
        {
            throw new PluginUpdateException("The current plugin folder is not inside the plugins directory.");
        }

        var folderName = Path.GetFileName(fullCurrent);
        if (string.IsNullOrEmpty(folderName)
            || folderName.IndexOf("jellyflix", StringComparison.OrdinalIgnoreCase) < 0)
        {
            throw new PluginUpdateException("Refusing to update a folder that is not a dedicated Jellyflix plugin folder.");
        }
    }

    private static string NormalizeDirectoryPath(string path)
    {
        var root = Path.GetPathRoot(path);
        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        if (!string.IsNullOrEmpty(root) && string.Equals(path, root, comparison))
        {
            return path;
        }

        return path.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
    }

    private void InstallIntoCurrentDirectory(
        string currentDir,
        IReadOnlyDictionary<string, byte[]> files,
        string remoteVersion,
        string backupPath)
    {
        var metaPath = Path.Combine(currentDir, MetaFileName);
        var hadMeta = File.Exists(metaPath);
        var created = new List<string>();
        try
        {
            foreach (var file in files)
            {
                if (string.Equals(file.Key, MetaFileName, StringComparison.Ordinal))
                {
                    continue;
                }

                var target = Path.Combine(currentDir, file.Key);
                var existed = File.Exists(target);
                WriteFileAtomic(currentDir, file.Key, file.Value);
                if (!existed)
                {
                    created.Add(file.Key);
                }
            }

            if (!hadMeta)
            {
                WriteFileAtomic(currentDir, MetaFileName, SerializeJson(CreateDefaultMeta(remoteVersion)));
                created.Add(MetaFileName);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException or PluginUpdateException)
        {
            foreach (var name in created)
            {
                try
                {
                    var path = Path.Combine(currentDir, name);
                    if (File.Exists(path))
                    {
                        File.Delete(path);
                    }
                }
                catch (Exception cleanupEx) when (cleanupEx is IOException or UnauthorizedAccessException)
                {
                    _logger.LogDebug(cleanupEx, "Jellyflix update: could not remove partially written file {File}", name);
                }
            }

            var restored = TryRestoreBackup(backupPath, currentDir);
            if (!restored)
            {
                _logger.LogError(ex, "Jellyflix update: restoring from backup {Backup} failed", Path.GetFileName(backupPath));
                throw new PluginUpdateException(
                    "Installing the update failed and the automatic restore from the backup did not complete. Restore the plugin folder from the backup archive.",
                    ex);
            }

            throw new PluginUpdateException(
                "Installing the update failed. The previous plugin files were restored from the backup.",
                ex);
        }
    }

    private bool InstallIntoNewDirectory(
        string currentDir,
        string pluginsPath,
        IReadOnlyDictionary<string, byte[]> files,
        string remoteVersion,
        string backupFileName,
        string? targetSuffix = null)
    {
        var target = ResolveTargetDirectory(pluginsPath, remoteVersion, targetSuffix);
        if (Directory.Exists(target) || File.Exists(target))
        {
            throw new PluginUpdateException("The target plugin folder already exists: " + Path.GetFileName(target) + ".");
        }

        var targetCreated = false;
        try
        {
            targetCreated = true;
            Directory.CreateDirectory(target);
            foreach (var file in files)
            {
                if (string.Equals(file.Key, MetaFileName, StringComparison.Ordinal))
                {
                    continue;
                }

                WriteFileAtomic(target, file.Key, file.Value);
            }

            WriteFileAtomic(target, MetaFileName, BuildMetaForNewVersion(currentDir, remoteVersion));
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException or PluginUpdateException)
        {
            if (targetCreated)
            {
                TryDeleteDirectory(target, "new plugin folder");
            }

            throw new PluginUpdateException(
                "Could not write the new plugin version. The current installation was left unchanged.",
                ex);
        }

        if (!IsSamePath(currentDir, target))
        {
            try
            {
                Directory.Delete(currentDir, recursive: true);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger.LogWarning(
                    ex,
                    "Jellyflix update: the old plugin folder could not be removed; backup {Backup} was kept",
                    backupFileName);
                return false;
            }
        }

        return true;
    }

    /// <summary>
    /// Resolves the sibling folder used to stage a new plugin version.
    /// </summary>
    /// <param name="pluginsPath">Plugins root folder.</param>
    /// <param name="remoteVersion">Safe remote version.</param>
    /// <param name="targetSuffix">Optional safe suffix, for example a short hash.</param>
    /// <returns>The absolute target folder path.</returns>
    internal static string ResolveTargetDirectory(string pluginsPath, string remoteVersion, string? targetSuffix = null)
    {
        if (!IsSafeFileName(remoteVersion))
        {
            throw new PluginUpdateException("The remote version is not a safe folder name.");
        }

        if (!string.IsNullOrEmpty(targetSuffix) && !IsSafeSegment(targetSuffix))
        {
            throw new PluginUpdateException("The update target folder suffix is invalid.");
        }

        var root = Path.GetFullPath(pluginsPath);
        if (!root.EndsWith(Path.DirectorySeparatorChar.ToString(), StringComparison.Ordinal))
        {
            root += Path.DirectorySeparatorChar;
        }

        var folderName = "Jellyflix_" + remoteVersion;
        if (!string.IsNullOrEmpty(targetSuffix))
        {
            folderName += "_" + targetSuffix;
        }

        var target = Path.GetFullPath(Path.Combine(root, folderName));
        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        if (!target.StartsWith(root, comparison) || target.Length <= root.Length)
        {
            throw new PluginUpdateException("The update target folder is outside the plugins directory.");
        }

        return target;
    }

    private static string ShortHash(string? value)
    {
        var raw = (value ?? string.Empty).Trim().ToLowerInvariant();
        var builder = new StringBuilder(8);
        foreach (var ch in raw)
        {
            if (Uri.IsHexDigit(ch))
            {
                builder.Append(char.ToLowerInvariant(ch));
                if (builder.Length == 8)
                {
                    return builder.ToString();
                }
            }
        }

        return ComputeSha256Hex(Encoding.UTF8.GetBytes(raw))[..8];
    }

    private byte[] BuildMetaForNewVersion(string currentDir, string remoteVersion)
    {
        var metaPath = Path.Combine(currentDir, MetaFileName);
        JsonObject? meta = null;
        try
        {
            if (File.Exists(metaPath))
            {
                var info = new FileInfo(metaPath);
                if (info.Length > 0 && info.Length <= MaxMetaBytes)
                {
                    var text = Encoding.UTF8.GetString(File.ReadAllBytes(metaPath));
                    if (JsonNode.Parse(text) is JsonObject obj)
                    {
                        meta = obj;
                    }
                }
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or NotSupportedException or ArgumentException)
        {
            _logger.LogWarning(ex, "Jellyflix update: could not read the current meta.json; using default metadata");
        }

        if (meta is null)
        {
            meta = CreateDefaultMeta(remoteVersion);
        }
        else
        {
            meta["version"] = remoteVersion;
        }

        return SerializeJson(meta);
    }

    private static JsonObject CreateDefaultMeta(string version)
    {
        return new JsonObject
        {
            ["guid"] = DefaultPluginGuid,
            ["name"] = "Jellyflix",
            ["version"] = version,
            ["targetAbi"] = "12.0.0.0",
            ["status"] = "Active",
            ["autoUpdate"] = false
        };
    }

    private static byte[] SerializeJson(JsonNode node)
    {
        var options = new JsonSerializerOptions { WriteIndented = true };
        return Encoding.UTF8.GetBytes(node.ToJsonString(options) + "\n");
    }

    private string CreateBackup(string currentDir, string currentVersion)
    {
        var backupDir = Path.Combine(_applicationPaths.DataPath, "jellyflix", "backups");
        var tempPath = string.Empty;
        try
        {
            Directory.CreateDirectory(backupDir);
            var safeVersion = SanitizeFileNamePart(currentVersion);
            var stamp = DateTime.UtcNow.ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
            var baseName = $"jellyflix-backup-{safeVersion}-{stamp}";
            var backupPath = Path.Combine(backupDir, baseName + ".zip");
            var counter = 1;
            while (File.Exists(backupPath))
            {
                backupPath = Path.Combine(backupDir, baseName + "-" + counter.ToString(CultureInfo.InvariantCulture) + ".zip");
                counter++;
            }

            tempPath = Path.Combine(backupDir, "." + baseName + ".tmp-" + Guid.NewGuid().ToString("N"));
            var root = Path.GetFullPath(currentDir);
            using (var fileStream = new FileStream(tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            using (var archive = new ZipArchive(fileStream, ZipArchiveMode.Create, leaveOpen: false))
            {
                foreach (var file in Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories))
                {
                    var relative = Path.GetRelativePath(root, file);
                    if (Path.IsPathRooted(relative) || relative.StartsWith("..", StringComparison.Ordinal))
                    {
                        throw new PluginUpdateException("The current plugin folder contains an unsupported path.");
                    }

                    var entryName = relative
                        .Replace(Path.DirectorySeparatorChar, '/')
                        .Replace(Path.AltDirectorySeparatorChar, '/');
                    var entry = archive.CreateEntry(entryName, CompressionLevel.Optimal);
                    using var entryStream = entry.Open();
                    using var source = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                    source.CopyTo(entryStream);
                }
            }

            File.Move(tempPath, backupPath, overwrite: false);
            tempPath = string.Empty;
            return backupPath;
        }
        catch (PluginUpdateException)
        {
            throw;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException or ArgumentException)
        {
            throw new PluginUpdateException("Could not create the plugin backup before installing the update.", ex);
        }
        finally
        {
            if (!string.IsNullOrEmpty(tempPath))
            {
                try
                {
                    if (File.Exists(tempPath))
                    {
                        File.Delete(tempPath);
                    }
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                {
                    _logger.LogDebug(ex, "Jellyflix update: could not clean up temporary backup file");
                }
            }
        }
    }

    private bool TryRestoreBackup(string backupPath, string currentDir)
    {
        try
        {
            using var fileStream = new FileStream(backupPath, FileMode.Open, FileAccess.Read, FileShare.Read);
            using var archive = new ZipArchive(fileStream, ZipArchiveMode.Read, leaveOpen: false);
            foreach (var entry in archive.Entries)
            {
                if (IsDirectoryEntry(entry))
                {
                    continue;
                }

                var relative = NormalizeBackupEntryPath(entry.FullName);
                using var entryStream = entry.Open();
                using var buffer = new MemoryStream();
                entryStream.CopyTo(buffer);
                WriteFileAtomic(currentDir, relative, buffer.ToArray());
            }

            return true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidDataException or NotSupportedException or ArgumentException or PluginUpdateException)
        {
            _logger.LogError(ex, "Jellyflix update: backup restore failed");
            return false;
        }
    }

    private static string NormalizeBackupEntryPath(string entryName)
    {
        var normalized = entryName.Replace('\\', '/');
        if (normalized.Length == 0 || normalized.StartsWith("/", StringComparison.Ordinal) || normalized.Contains("..", StringComparison.Ordinal))
        {
            throw new PluginUpdateException("The backup archive contains an unsafe path.");
        }

        var segments = normalized.Split('/');
        foreach (var segment in segments)
        {
            if (segment.Length == 0 || segment == "." || segment == ".." || !IsSafeFileName(segment))
            {
                throw new PluginUpdateException("The backup archive contains an unsafe path.");
            }
        }

        return string.Join(Path.DirectorySeparatorChar, segments);
    }

    private static void WriteFileAtomic(string directory, string relativeName, byte[] bytes)
    {
        var root = Path.GetFullPath(directory);
        var rootPrefix = root.EndsWith(Path.DirectorySeparatorChar.ToString(), StringComparison.Ordinal)
            ? root
            : root + Path.DirectorySeparatorChar;
        var target = Path.GetFullPath(Path.Combine(root, relativeName));
        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        if (!target.StartsWith(rootPrefix, comparison))
        {
            throw new PluginUpdateException("The update target path is outside the plugin folder.");
        }

        var parent = Path.GetDirectoryName(target)
            ?? throw new PluginUpdateException("The update target path is invalid.");
        Directory.CreateDirectory(parent);
        var temp = Path.Combine(parent, "." + Path.GetFileName(target) + ".tmp-" + Guid.NewGuid().ToString("N"));
        try
        {
            File.WriteAllBytes(temp, bytes);
            File.Move(temp, target, overwrite: true);
        }
        finally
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
                // Best effort cleanup of the temporary file.
            }
        }
    }

    private void TryDeleteDirectory(string path, string description)
    {
        try
        {
            if (Directory.Exists(path))
            {
                Directory.Delete(path, recursive: true);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Jellyflix update: could not remove {Description} {Path}", description, path);
        }
    }

    private async Task<RemoteRelease> FetchRemoteReleaseAsync(string channel, CancellationToken cancellationToken)
    {
        try
        {
            var releaseUri = new Uri(
                channel == "dev"
                    ? ApiBase + "/releases/tags/dev-latest"
                    : ApiBase + "/releases/latest",
                UriKind.Absolute);
            var releaseBytes = await GetBytesAsync(
                releaseUri,
                ApiAccept,
                MaxReleaseBytes,
                ApiTimeout,
                isApi: true,
                cancellationToken).ConfigureAwait(false);

            string tagName;
            var assets = new Dictionary<string, ReleaseAsset>(StringComparer.Ordinal);
            using (var doc = ParseJson(releaseBytes, "release metadata"))
            {
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object)
                {
                    throw new PluginUpdateException("The update server returned invalid release metadata.");
                }

                tagName = GetRequiredString(root, "tag_name", "release metadata");
                if (!IsSafeSegment(tagName))
                {
                    throw new PluginUpdateException("The update release has an invalid tag.");
                }

                if (!root.TryGetProperty("assets", out var assetsElement)
                    || assetsElement.ValueKind != JsonValueKind.Array)
                {
                    throw new PluginUpdateException("The update release has no assets.");
                }

                foreach (var assetElement in assetsElement.EnumerateArray())
                {
                    if (assetElement.ValueKind != JsonValueKind.Object)
                    {
                        throw new PluginUpdateException("The update release has invalid asset metadata.");
                    }

                    var name = GetRequiredString(assetElement, "name", "release asset");
                    if (!IsSafeFileName(name))
                    {
                        throw new PluginUpdateException("The update release contains an asset with an unsafe name.");
                    }

                    string? digest = null;
                    if (assetElement.TryGetProperty("digest", out var digestElement))
                    {
                        if (digestElement.ValueKind == JsonValueKind.String)
                        {
                            digest = digestElement.GetString();
                        }
                        else if (digestElement.ValueKind != JsonValueKind.Null)
                        {
                            throw new PluginUpdateException("The update release has an invalid asset digest.");
                        }
                    }

                    if (!assets.TryAdd(name, new ReleaseAsset(name, digest)))
                    {
                        throw new PluginUpdateException("The update release lists duplicate assets.");
                    }
                }
            }

            if (channel == "dev" && !string.Equals(tagName, "dev-latest", StringComparison.Ordinal))
            {
                throw new PluginUpdateException("The dev release has an unexpected tag.");
            }

            if (assets.ContainsKey(BuildInfoAssetName))
            {
                var buildInfoUri = BuildDownloadUri(tagName, BuildInfoAssetName);
                var buildInfoBytes = await GetBytesAsync(
                    buildInfoUri,
                    null,
                    MaxBuildInfoBytes,
                    BuildInfoTimeout,
                    isApi: false,
                    cancellationToken).ConfigureAwait(false);
                var buildInfo = ParseBuildInfo(buildInfoBytes, channel);
                if (!assets.ContainsKey(buildInfo.ZipName))
                {
                    throw new PluginUpdateException("The release does not contain the package named by build-info.json.");
                }

                return new RemoteRelease(
                    channel,
                    buildInfo.Version,
                    buildInfo.Commit,
                    buildInfo.DllSha256,
                    buildInfo,
                    tagName,
                    assets);
            }

            if (channel == "dev")
            {
                throw new PluginUpdateException("The dev release is missing build-info.json.");
            }

            var match = LegacyTagRegex.Match(tagName);
            if (!match.Success || !TryParsePluginVersion(match.Groups[1].Value, out _))
            {
                throw new PluginUpdateException("The stable release has no build-info.json and its tag is not a valid version.");
            }

            var version = match.Groups[1].Value;
            var legacyZip = $"jellyflix_{version}.zip";
            if (!assets.ContainsKey(legacyZip))
            {
                throw new PluginUpdateException("The stable release does not contain " + legacyZip + ".");
            }

            return new RemoteRelease(channel, version, null, null, null, tagName, assets);
        }
        catch (PluginUpdateException)
        {
            throw;
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or UriFormatException or ArgumentException)
        {
            throw new PluginUpdateException("The update server returned unexpected release metadata.", ex);
        }
    }

    private static JsonDocument ParseJson(byte[] bytes, string description)
    {
        try
        {
            return JsonDocument.Parse(bytes, new JsonDocumentOptions { MaxDepth = 32 });
        }
        catch (JsonException ex)
        {
            throw new PluginUpdateException($"The {description} is not valid JSON.", ex);
        }
    }

    private static string GetRequiredString(JsonElement element, string property, string description)
    {
        if (!element.TryGetProperty(property, out var value) || value.ValueKind != JsonValueKind.String)
        {
            throw new PluginUpdateException($"The {description} is missing {property}.");
        }

        return value.GetString() ?? throw new PluginUpdateException($"The {description} is missing {property}.");
    }

    private static Uri BuildDownloadUri(string tagName, string assetName)
    {
        if (!IsSafeSegment(tagName) || !IsSafeFileName(assetName))
        {
            throw new PluginUpdateException("The update release contains an unsafe download name.");
        }

        return new Uri(DownloadBase + "/" + tagName + "/" + assetName, UriKind.Absolute);
    }

    private HttpClient CreateHttpClient()
    {
        // IHttpClientFactory's default factory wraps a handler that follows
        // redirects automatically, which would bypass the manual loop and host
        // allowlist below. Production uses a dedicated handler with redirects
        // disabled; injected factories (tests) are still honored.
        var factoryType = _httpClientFactory.GetType();
        if (string.Equals(factoryType.Name, "DefaultHttpClientFactory", StringComparison.Ordinal))
        {
            var handler = new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                UseCookies = false
            };
            return new HttpClient(handler, disposeHandler: true)
            {
                Timeout = Timeout.InfiniteTimeSpan
            };
        }

        var client = _httpClientFactory.CreateClient();
        client.Timeout = Timeout.InfiniteTimeSpan;
        return client;
    }

    private async Task<byte[]> GetBytesAsync(
        Uri initialUri,
        string? accept,
        int maxBytes,
        TimeSpan timeout,
        bool isApi,
        CancellationToken cancellationToken)
    {
        using var client = CreateHttpClient();
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(timeout);
        var token = timeoutCts.Token;
        var uri = initialUri;

        try
        {
            for (var redirects = 0; ; redirects++)
            {
                ValidateUri(uri, isApi);
                using var request = new HttpRequestMessage(HttpMethod.Get, uri);
                request.Headers.TryAddWithoutValidation("User-Agent", UserAgent);
                if (!string.IsNullOrEmpty(accept))
                {
                    request.Headers.TryAddWithoutValidation("Accept", accept);
                }

                using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token).ConfigureAwait(false);
                var finalUri = response.RequestMessage?.RequestUri ?? uri;
                ValidateUri(finalUri, isApi);

                if (IsRedirect(response.StatusCode))
                {
                    if (redirects >= MaxRedirects)
                    {
                        throw new PluginUpdateException("The update server redirected too many times.");
                    }

                    var location = response.Headers.Location;
                    if (location is null)
                    {
                        throw new PluginUpdateException("The update server redirected without a target.");
                    }

                    uri = location.IsAbsoluteUri ? location : new Uri(finalUri, location);
                    ValidateUri(uri, isApi);
                    continue;
                }

                if (!response.IsSuccessStatusCode)
                {
                    throw new PluginUpdateException($"The update server returned HTTP {(int)response.StatusCode}.");
                }

                return await ReadBoundedAsync(response.Content, maxBytes, token).ConfigureAwait(false);
            }
        }
        catch (PluginUpdateException)
        {
            throw;
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new PluginUpdateException("The update server request timed out.");
        }
        catch (HttpRequestException ex)
        {
            throw new PluginUpdateException("Could not contact the update server: " + ex.Message, ex);
        }
        catch (IOException ex)
        {
            throw new PluginUpdateException("Could not read the update server response: " + ex.Message, ex);
        }
    }

    private static void ValidateUri(Uri uri, bool isApi)
    {
        if (!uri.IsAbsoluteUri
            || !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)
            || !string.IsNullOrEmpty(uri.UserInfo)
            || (!uri.IsDefaultPort && uri.Port != 443))
        {
            throw new PluginUpdateException("The update server returned an insecure download address.");
        }

        var allowed = isApi ? ApiAllowedHosts : DownloadAllowedHosts;
        foreach (var host in allowed)
        {
            if (string.Equals(host, uri.Host, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
        }

        throw new PluginUpdateException("The update server returned a download address on an untrusted host.");
    }

    private static async Task<byte[]> ReadBoundedAsync(HttpContent content, int maxBytes, CancellationToken cancellationToken)
    {
        if (content.Headers.ContentLength is long length && length > maxBytes)
        {
            throw new PluginUpdateException("The update server response exceeds the allowed size.");
        }

        await using var stream = await content.ReadAsStreamAsync(cancellationToken).ConfigureAwait(false);
        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        int read;
        while ((read = await stream.ReadAsync(chunk.AsMemory(0, chunk.Length), cancellationToken).ConfigureAwait(false)) > 0)
        {
            if (buffer.Length + read > maxBytes)
            {
                throw new PluginUpdateException("The update server response exceeds the allowed size.");
            }

            buffer.Write(chunk, 0, read);
        }

        return buffer.ToArray();
    }

    private static bool IsRedirect(HttpStatusCode statusCode)
    {
        return statusCode is HttpStatusCode.MovedPermanently
            or HttpStatusCode.Redirect
            or HttpStatusCode.RedirectMethod
            or HttpStatusCode.TemporaryRedirect
            or HttpStatusCode.PermanentRedirect;
    }

    private static bool IsSafeSegment(string? value)
    {
        return !string.IsNullOrEmpty(value)
            && value.Length <= 128
            && value != "."
            && value != ".."
            && !value.Contains("..", StringComparison.Ordinal)
            && SafeNameRegex.IsMatch(value);
    }

    private static bool IsSafeFileName(string? value)
    {
        return !string.IsNullOrEmpty(value)
            && value.Length <= 200
            && value != "."
            && value != ".."
            && !value.Contains("..", StringComparison.Ordinal)
            && SafeNameRegex.IsMatch(value);
    }

    private static string SanitizeFileNamePart(string? value)
    {
        var raw = (value ?? string.Empty).Trim();
        var builder = new StringBuilder(raw.Length);
        foreach (var ch in raw)
        {
            builder.Append(char.IsAsciiLetterOrDigit(ch) || ch is '.' or '_' or '-' ? ch : '_');
        }

        var result = builder.ToString().Trim('.');
        if (result.Length == 0 || result.Contains("..", StringComparison.Ordinal))
        {
            result = "unknown";
        }

        return result.Length > 64 ? result[..64] : result;
    }

    private static bool IsSamePath(string first, string second)
    {
        var comparison = OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;
        return string.Equals(
            Path.GetFullPath(first).TrimEnd(Path.DirectorySeparatorChar),
            Path.GetFullPath(second).TrimEnd(Path.DirectorySeparatorChar),
            comparison);
    }

    private static string ComputeFileSha256OrEmpty(string? path)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            return string.Empty;
        }

        try
        {
            using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            return ComputeSha256Hex(stream);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException or ArgumentException)
        {
            return string.Empty;
        }
    }

    private static string ComputeSha256Hex(byte[] bytes)
    {
        return Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    }

    private static string ComputeSha256Hex(Stream stream)
    {
        return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
    }

    internal sealed record BuildInfoData(
        string Channel,
        string Version,
        string Commit,
        string DllSha256,
        string ZipSha256,
        string ZipName,
        string BuiltAt);

    private sealed record ReleaseAsset(string Name, string? Digest);

    private sealed record RemoteRelease(
        string Channel,
        string Version,
        string? Commit,
        string? DllSha256,
        BuildInfoData? BuildInfo,
        string TagName,
        IReadOnlyDictionary<string, ReleaseAsset> Assets);
}
