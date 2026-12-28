using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.Jellyflix.Api;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public class PluginUpdateServiceTests
{
    private const string DllName = "Jellyfin.Plugin.Jellyflix.dll";
    private const string Commit = "0123456789abcdef0123456789abcdef01234567";
    private const string LatestReleaseUrl = "https://api.github.com/repos/Sloodmx/jellyfin-plugin-jellyflix/releases/latest";
    private const string DevReleaseUrl = "https://api.github.com/repos/Sloodmx/jellyfin-plugin-jellyflix/releases/tags/dev-latest";
    private const string DownloadBase = "https://github.com/Sloodmx/jellyfin-plugin-jellyflix/releases/download";

    private sealed class FakeFactory : IHttpClientFactory
    {
        private readonly HttpMessageHandler _handler;

        public FakeFactory(HttpMessageHandler handler)
        {
            _handler = handler;
        }

        public HttpClient CreateClient(string name) => new(_handler, disposeHandler: false);
    }

    private sealed record RecordedRequest(string Method, Uri Uri, string? UserAgent, string? Accept);

    private sealed class FakeHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> _responder;

        public FakeHandler(Func<HttpRequestMessage, HttpResponseMessage> responder)
            : this((request, _) => Task.FromResult(responder(request)))
        {
        }

        public FakeHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> responder)
        {
            _responder = responder;
        }

        public List<RecordedRequest> Requests { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            string? userAgent = request.Headers.TryGetValues("User-Agent", out var ua) ? string.Join(" ", ua) : null;
            string? accept = request.Headers.TryGetValues("Accept", out var values) ? string.Join(",", values) : null;
            lock (Requests)
            {
                Requests.Add(new RecordedRequest(request.Method.Method, request.RequestUri!, userAgent, accept));
            }

            return _responder(request, cancellationToken);
        }
    }

    private sealed class TestEnvironment : IDisposable
    {
        public TestEnvironment()
        {
            PluginUpdateService.ResetRestartRequired();
            Root = Directory.CreateTempSubdirectory("jellyflix-update-tests-").FullName;
            Paths = new FakeApplicationPaths(Root);
            Directory.CreateDirectory(Paths.PluginsPath);
            Directory.CreateDirectory(Paths.DataPath);
        }

        public string Root { get; }

        public FakeApplicationPaths Paths { get; }

        public CapturingLogger<PluginUpdateService> Logger { get; } = new();

        public PluginUpdateService CreateService(FakeHandler handler)
            => new(new FakeFactory(handler), Paths, Logger);

        public string BackupDirectory => Path.Combine(Paths.DataPath, "jellyflix", "backups");

        public void Dispose()
        {
            PluginUpdateService.ResetRestartRequired();
            try
            {
                Directory.Delete(Root, true);
            }
            catch (IOException)
            {
            }
            catch (UnauthorizedAccessException)
            {
            }
        }
    }

    private static string Sha256Hex(byte[] bytes)
        => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();

    private static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK)
        => new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    private static HttpResponseMessage BytesResponse(byte[] bytes, HttpStatusCode status = HttpStatusCode.OK)
        => new(status) { Content = new ByteArrayContent(bytes) };

    private static byte[] BuildZip(params (string Name, byte[] Bytes)[] entries)
    {
        using var stream = new MemoryStream();
        using (var archive = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var (name, bytes) in entries)
            {
                var entry = archive.CreateEntry(name, CompressionLevel.Optimal);
                using var entryStream = entry.Open();
                entryStream.Write(bytes, 0, bytes.Length);
            }
        }

        return stream.ToArray();
    }

    private static string BuildInfoJson(
        string channel = "latest",
        string version = "1.3.2.7",
        string? commit = null,
        string? dllSha = null,
        string? zipSha = null,
        string? zipName = null,
        string builtAt = "2026-12-26T10:00:00Z")
    {
        var fields = new Dictionary<string, string>
        {
            ["channel"] = channel,
            ["version"] = version,
            ["commit"] = commit ?? Commit,
            ["dllSha256"] = dllSha ?? new string('a', 64),
            ["zipSha256"] = zipSha ?? new string('b', 64),
            ["zipName"] = zipName ?? (channel == "dev" ? "jellyflix-dev.zip" : $"jellyflix_{version}.zip"),
            ["builtAt"] = builtAt
        };
        return JsonSerializer.Serialize(fields);
    }

    private static string ReleaseJson(string tag, params (string Name, string? Digest)[] assets)
    {
        using var stream = new MemoryStream();
        using (var writer = new Utf8JsonWriter(stream))
        {
            writer.WriteStartObject();
            writer.WriteString("tag_name", tag);
            writer.WriteString("html_url", "https://github.com/Sloodmx/jellyfin-plugin-jellyflix/releases/tag/" + tag);
            writer.WriteStartArray("assets");
            foreach (var (name, digest) in assets)
            {
                writer.WriteStartObject();
                writer.WriteString("name", name);
                writer.WriteString("browser_download_url", "https://evil.example.invalid/" + name);
                if (digest is not null)
                {
                    writer.WriteString("digest", digest);
                }

                writer.WriteEndObject();
            }

            writer.WriteEndArray();
            writer.WriteEndObject();
        }

        return Encoding.UTF8.GetString(stream.ToArray());
    }

    private static string ReleaseUrlFor(string channel)
        => channel == "dev" ? DevReleaseUrl : LatestReleaseUrl;

    private static (string ReleaseJson, Dictionary<string, byte[]> Downloads) CreateFeed(        string version,
        byte[] dllBytes,
        string channel = "latest",
        (string Name, byte[] Bytes)[]? extraZipEntries = null,
        bool includeBuildInfo = true,
        bool includeZipAsset = true,
        bool includeDigest = true)
    {
        var zipName = channel == "dev" ? "jellyflix-dev.zip" : $"jellyflix_{version}.zip";
        var tag = channel == "dev" ? "dev-latest" : "v" + version;
        var entries = new List<(string Name, byte[] Bytes)> { (DllName, dllBytes) };
        if (extraZipEntries is not null)
        {
            entries.AddRange(extraZipEntries);
        }

        var zipBytes = BuildZip(entries.ToArray());
        var zipSha = Sha256Hex(zipBytes);
        var dllSha = Sha256Hex(dllBytes);
        var downloads = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        var assets = new List<(string Name, string? Digest)>();

        if (includeBuildInfo)
        {
            var info = BuildInfoJson(channel, version, Commit, dllSha, zipSha, zipName);
            downloads[$"{DownloadBase}/{tag}/build-info.json"] = Encoding.UTF8.GetBytes(info);
            assets.Add(("build-info.json", null));
        }

        if (includeZipAsset)
        {
            downloads[$"{DownloadBase}/{tag}/{zipName}"] = zipBytes;
            assets.Add((zipName, includeDigest ? "sha256:" + zipSha : null));
        }

        return (ReleaseJson(tag, assets.ToArray()), downloads);
    }

    private static FakeHandler FeedHandler(string channel, string releaseJson, IReadOnlyDictionary<string, byte[]> downloads)
    {
        var releaseUrl = ReleaseUrlFor(channel);
        return new FakeHandler(request =>
        {
            var uri = request.RequestUri!;
            if (uri.AbsoluteUri == releaseUrl)
            {
                return JsonResponse(releaseJson);
            }

            if (downloads.TryGetValue(uri.AbsoluteUri, out var bytes))
            {
                return BytesResponse(bytes);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
    }

    private static string CreateCurrentPlugin(
        TestEnvironment env,
        byte[] dllBytes,
        string version = "1.3.2.6",
        string? metaJson = null,
        string? extraFileName = null,
        byte[]? extraFileBytes = null)
    {
        var currentDir = Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.6");
        Directory.CreateDirectory(currentDir);
        File.WriteAllBytes(Path.Combine(currentDir, DllName), dllBytes);
        if (metaJson is not null)
        {
            File.WriteAllText(Path.Combine(currentDir, "meta.json"), metaJson);
        }

        if (extraFileName is not null)
        {
            File.WriteAllBytes(Path.Combine(currentDir, extraFileName), extraFileBytes ?? Array.Empty<byte>());
        }

        return currentDir;
    }

    private static Dictionary<string, byte[]> ReadZipEntries(string zipPath)
    {
        var result = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        using var stream = File.OpenRead(zipPath);
        using var archive = new ZipArchive(stream, ZipArchiveMode.Read);
        foreach (var entry in archive.Entries)
        {
            using var entryStream = entry.Open();
            using var buffer = new MemoryStream();
            entryStream.CopyTo(buffer);
            result[entry.FullName] = buffer.ToArray();
        }

        return result;
    }

    [Theory]
    [InlineData("1.4.0.3-dev", "v1.4.0.3-dev")]
    [InlineData("1.4.0.3", "v1.4.0.3")]
    [InlineData(null, "v1.4.0.3")]
    public void VersionName_MarksOnlyDevBuilds(string? informationalVersion, string expected)
    {
        var channel = PluginUpdateService.ChannelOfBuild(informationalVersion);
        Assert.Equal(expected, PluginUpdateService.FormatVersionName("1.4.0.3", channel));
    }

    [Theory]
    [InlineData("latest", "latest", true)]
    [InlineData("LATEST", "latest", true)]
    [InlineData(" dev ", "dev", true)]
    [InlineData("Dev", "dev", true)]
    [InlineData("stable", "", false)]
    [InlineData("", "", false)]
    [InlineData(null, "", false)]
    public void TryParseRequestedChannel_ValidatesCaseInsensitively(string? value, string expected, bool valid)
    {
        var result = PluginUpdateService.TryParseRequestedChannel(value, out var channel);
        Assert.Equal(valid, result);
        Assert.Equal(expected, channel);
    }

    [Fact]
    public void ResolveConfiguredChannel_UsesConfigurationAndFallsBackToLatest()
    {
        using (new PluginScope(c => c.UpdateChannel = "dev"))
        {
            Assert.Equal("dev", PluginUpdateService.ResolveConfiguredChannel());
            Assert.Equal("dev", PluginUpdateService.ResolveChannel(null));
        }

        using (new PluginScope(c => c.UpdateChannel = "invalid-value"))
        {
            Assert.Equal("latest", PluginUpdateService.ResolveConfiguredChannel());
        }

        Assert.Equal("latest", PluginUpdateService.ResolveChannel("LaTeSt"));
        Assert.Equal("dev", PluginUpdateService.ResolveChannel(" DEV "));
        Assert.Throws<ArgumentException>(() => PluginUpdateService.ResolveChannel(string.Empty));
        Assert.Throws<ArgumentException>(() => PluginUpdateService.ResolveChannel("beta"));
    }

    [Theory]
    [InlineData("1.3.2.6", true)]
    [InlineData("0.0.0.0", true)]
    [InlineData("1.3.2", false)]
    [InlineData("1.3.2.6.1", false)]
    [InlineData("v1.3.2.6", false)]
    [InlineData("1.3.x.6", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void TryParsePluginVersion_RequiresFourNumericParts(string? value, bool valid)
    {
        Assert.Equal(valid, PluginUpdateService.TryParsePluginVersion(value, out var version));
        Assert.Equal(valid, version is not null);
    }

    [Fact]
    public void IsUpdateAvailable_ComparesVersionsAndHashes()
    {
        var hashA = new string('a', 64);
        var hashB = new string('b', 64);

        Assert.True(PluginUpdateService.IsUpdateAvailable("1.3.2.6", hashA, "1.3.2.7", null));
        Assert.False(PluginUpdateService.IsUpdateAvailable("1.3.2.7", hashA, "1.3.2.6", hashA));
        Assert.True(PluginUpdateService.IsUpdateAvailable("unknown", hashA, "1.3.2.7", null));
        Assert.False(PluginUpdateService.IsUpdateAvailable("1.3.2.7", hashA, "not-a-version", null));

        Assert.True(PluginUpdateService.IsUpdateAvailable("1.3.2.7", hashA, "1.3.2.7", hashB));
        Assert.False(PluginUpdateService.IsUpdateAvailable("1.3.2.7", hashA, "1.3.2.7", hashA));
        Assert.False(PluginUpdateService.IsUpdateAvailable("1.3.2.7", hashA, "1.3.2.7", null));
        Assert.False(PluginUpdateService.IsUpdateAvailable("1.3.2.7", string.Empty, "1.3.2.7", hashB));
    }

    [Fact]
    public void ParseBuildInfo_AcceptsValidSchema()
    {
        var json = BuildInfoJson(
            "latest",
            "1.3.2.7",
            Commit,
            new string('a', 64),
            new string('b', 64),
            "jellyflix_1.3.2.7.zip");
        var info = PluginUpdateService.ParseBuildInfo(Encoding.UTF8.GetBytes(json), "latest");

        Assert.Equal("latest", info.Channel);
        Assert.Equal("1.3.2.7", info.Version);
        Assert.Equal(Commit, info.Commit);
        Assert.Equal(new string('a', 64), info.DllSha256);
        Assert.Equal(new string('b', 64), info.ZipSha256);
        Assert.Equal("jellyflix_1.3.2.7.zip", info.ZipName);
        Assert.Equal("2026-12-26T10:00:00Z", info.BuiltAt);

        var invalidDevJson = BuildInfoJson(
            "dev",
            "1.3.2.8-dev",
            zipName: "jellyflix-dev.zip");
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ParseBuildInfo(Encoding.UTF8.GetBytes(invalidDevJson), "dev"));

        var validDev = BuildInfoJson(
            "dev",
            "1.3.2.8",
            Commit,
            new string('c', 64),
            new string('d', 64),
            "jellyflix-dev.zip");
        Assert.Equal("jellyflix-dev.zip", PluginUpdateService.ParseBuildInfo(Encoding.UTF8.GetBytes(validDev), "dev").ZipName);
    }

    [Fact]
    public void ParseBuildInfo_RejectsInvalidAndUnexpectedFields()
    {
        Dictionary<string, object?> ValidFields() => new()
        {
            ["channel"] = "latest",
            ["version"] = "1.3.2.7",
            ["commit"] = Commit,
            ["dllSha256"] = new string('a', 64),
            ["zipSha256"] = new string('b', 64),
            ["zipName"] = "jellyflix_1.3.2.7.zip",
            ["builtAt"] = "2026-12-26T10:00:00Z"
        };

        void AssertInvalid(Action<Dictionary<string, object?>> mutate, string channel = "latest")
        {
            var fields = ValidFields();
            mutate(fields);
            var json = JsonSerializer.Serialize(fields);
            Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ParseBuildInfo(Encoding.UTF8.GetBytes(json), channel));
        }

        AssertInvalid(fields => fields.Remove("builtAt"));
        AssertInvalid(fields => fields["channel"] = "dev");
        AssertInvalid(fields => fields["version"] = "1.3.2");
        AssertInvalid(fields => fields["commit"] = "abc123");
        AssertInvalid(fields => fields["dllSha256"] = new string('A', 64));
        AssertInvalid(fields => fields["zipSha256"] = "short");
        AssertInvalid(fields => fields["zipName"] = "other.zip");
        AssertInvalid(fields => fields["zipName"] = "../evil.zip");
        AssertInvalid(fields => fields["builtAt"] = "not-a-date");
        AssertInvalid(fields => fields["builtAt"] = "12/26/2026 10:00:00");
        AssertInvalid(fields => fields["version"] = 123);
        AssertInvalid(fields => fields["extra"] = "nope");
        AssertInvalid(fields => fields["channel"] = "dev", "dev");

        var devWithStableZip = ValidFields();
        devWithStableZip["channel"] = "dev";
        devWithStableZip["zipName"] = "jellyflix_1.3.2.7.zip";
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ParseBuildInfo(
            Encoding.UTF8.GetBytes(JsonSerializer.Serialize(devWithStableZip)), "dev"));

        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ParseBuildInfo(Encoding.UTF8.GetBytes("{broken"), "latest"));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ParseBuildInfo(Encoding.UTF8.GetBytes("[]"), "latest"));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ParseBuildInfo(Array.Empty<byte>(), "latest"));
    }

    [Fact]
    public async Task CheckCoreAsync_ReturnsStatusAndUsesFixedRequestsAndHeaders()
    {
        using var env = new TestEnvironment();
        var newDll = Encoding.UTF8.GetBytes("new plugin bytes");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        var handler = FeedHandler("latest", releaseJson, downloads);
        var service = env.CreateService(handler);

        var status = await service.CheckCoreAsync("latest", "1.3.2.6", new string('f', 64), CancellationToken.None);

        Assert.Equal("latest", status.Channel);
        Assert.Equal("1.3.2.6", status.CurrentVersion);
        Assert.Equal("v" + status.RemoteVersion + (status.Channel == "dev" ? "-dev" : string.Empty), status.RemoteVersionName);
        Assert.Equal(new string('f', 64), status.CurrentDllSha256);
        Assert.Equal("1.3.2.7", status.RemoteVersion);
        Assert.Equal(Commit, status.RemoteCommit);
        Assert.Equal(Sha256Hex(newDll), status.RemoteDllSha256);
        Assert.True(status.Available);
        Assert.False(status.RestartRequired);

        Assert.Equal(2, handler.Requests.Count);
        Assert.Equal(LatestReleaseUrl, handler.Requests[0].Uri.AbsoluteUri);
        Assert.Equal("Jellyflix-Plugin", handler.Requests[0].UserAgent);
        Assert.Equal("application/vnd.github+json", handler.Requests[0].Accept);
        Assert.Equal($"{DownloadBase}/v1.3.2.7/build-info.json", handler.Requests[1].Uri.AbsoluteUri);
        Assert.Equal("Jellyflix-Plugin", handler.Requests[1].UserAgent);
        Assert.All(handler.Requests, r => Assert.DoesNotContain("evil.example.invalid", r.Uri.AbsoluteUri, StringComparison.Ordinal));
    }

    [Fact]
    public async Task CheckCoreAsync_DetectsSameVersionHashChangeAndOlderRelease()
    {
        using var env = new TestEnvironment();
        var newDll = Encoding.UTF8.GetBytes("new plugin bytes");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        var handler = FeedHandler("latest", releaseJson, downloads);
        var service = env.CreateService(handler);
        var remoteHash = Sha256Hex(newDll);

        var changed = await service.CheckCoreAsync("latest", "1.3.2.7", new string('f', 64), CancellationToken.None);
        Assert.True(changed.Available);

        var same = await service.CheckCoreAsync("latest", "1.3.2.7", remoteHash, CancellationToken.None);
        Assert.False(same.Available);

        var older = await service.CheckCoreAsync("latest", "1.3.2.8", remoteHash, CancellationToken.None);
        Assert.False(older.Available);
    }

    [Fact]
    public async Task CheckCoreAsync_DevUsesDevEndpointAndRequiresBuildInfo()
    {
        using var env = new TestEnvironment();
        var newDll = Encoding.UTF8.GetBytes("dev plugin bytes");
        var (releaseJson, downloads) = CreateFeed("1.3.2.8", newDll, channel: "dev");
        var handler = FeedHandler("dev", releaseJson, downloads);
        var service = env.CreateService(handler);

        var status = await service.CheckCoreAsync("dev", "1.3.2.6", new string('f', 64), CancellationToken.None);
        Assert.Equal("dev", status.Channel);
        Assert.Equal("1.3.2.8", status.RemoteVersion);
        Assert.Equal(Commit, status.RemoteCommit);
        Assert.True(status.Available);
        Assert.Equal(DevReleaseUrl, handler.Requests[0].Uri.AbsoluteUri);
        Assert.Equal($"{DownloadBase}/dev-latest/build-info.json", handler.Requests[1].Uri.AbsoluteUri);

        var (legacyRelease, legacyDownloads) = CreateFeed(
            "1.3.2.8",
            newDll,
            channel: "dev",
            includeBuildInfo: false,
            includeDigest: true);
        var legacyHandler = FeedHandler("dev", legacyRelease, legacyDownloads);
        var legacyService = env.CreateService(legacyHandler);
        var ex = await Assert.ThrowsAsync<PluginUpdateException>(
            () => legacyService.CheckCoreAsync("dev", "1.3.2.6", new string('f', 64), CancellationToken.None));
        Assert.Contains("build-info", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task CheckCoreAsync_OldStableWithoutBuildInfoFallsBackToTagAndVersion()
    {
        using var env = new TestEnvironment();
        var newDll = Encoding.UTF8.GetBytes("legacy bytes");
        var (releaseJson, downloads) = CreateFeed(
            "1.3.2.7",
            newDll,
            includeBuildInfo: false,
            includeDigest: true);
        var handler = FeedHandler("latest", releaseJson, downloads);
        var service = env.CreateService(handler);

        var status = await service.CheckCoreAsync("latest", "1.3.2.6", new string('f', 64), CancellationToken.None);
        Assert.Equal("1.3.2.7", status.RemoteVersion);
        Assert.Null(status.RemoteCommit);
        Assert.Null(status.RemoteDllSha256);
        Assert.True(status.Available);
        Assert.Single(handler.Requests);
        Assert.Equal(LatestReleaseUrl, handler.Requests[0].Uri.AbsoluteUri);

        var same = await service.CheckCoreAsync("latest", "1.3.2.7", new string('f', 64), CancellationToken.None);
        Assert.False(same.Available);
    }

    [Fact]
    public void ValidatePackage_AcceptsFlatFilesAndRequiredDll()
    {
        var dll = Encoding.UTF8.GetBytes("dll bytes");
        var zip = BuildZip(
            (DllName, dll),
            ("LICENSE", Encoding.UTF8.GetBytes("license")),
            ("THIRD_PARTY_NOTICES.txt", Encoding.UTF8.GetBytes("notices")));
        var buildInfo = new PluginUpdateService.BuildInfoData(
            "latest",
            "1.3.2.7",
            Commit,
            Sha256Hex(dll),
            new string('b', 64),
            "jellyflix_1.3.2.7.zip",
            "2026-12-26T10:00:00Z");

        var files = PluginUpdateService.ValidatePackage(zip, buildInfo);
        Assert.Equal(3, files.Count);
        Assert.Equal(dll, files[DllName]);
        Assert.Equal("license", Encoding.UTF8.GetString(files["LICENSE"]));
    }

    [Fact]
    public void ValidatePackage_RejectsTraversalNestedDirectoriesAndMissingDll()
    {
        var dll = Encoding.UTF8.GetBytes("dll bytes");
        byte[] Marker() => Encoding.UTF8.GetBytes("evil");

        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            BuildZip((DllName, dll), ("../evil.txt", Marker())), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            BuildZip((DllName, dll), ("sub/file.txt", Marker())), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            BuildZip((DllName, dll), ("/etc/evil", Marker())), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            BuildZip((DllName, dll), ("sub\\file.txt", Marker())), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            BuildZip((DllName, dll), ("dir/", Array.Empty<byte>())), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            BuildZip(("LICENSE", Marker())), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(new byte[] { 1, 2, 3 }, null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(Array.Empty<byte>(), null));
    }

    [Fact]
    public void ValidatePackage_RejectsWrongDllHashOversizedEntryAndTooManyEntries()
    {
        var dll = Encoding.UTF8.GetBytes("dll bytes");
        var extra = Encoding.UTF8.GetBytes(new string('x', 200));
        var zip = BuildZip(
            (DllName, dll),
            ("LICENSE", extra),
            ("README.txt", new byte[] { 1, 2, 3 }));
        var wrongHash = new PluginUpdateService.BuildInfoData(
            "latest",
            "1.3.2.7",
            Commit,
            new string('a', 64),
            new string('b', 64),
            "jellyflix_1.3.2.7.zip",
            "2026-12-26T10:00:00Z");

        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(zip, wrongHash));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(zip, null, maxUncompressedBytes: 100));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(zip, null, maxEntries: 2));
        Assert.Equal(3, PluginUpdateService.ValidatePackage(zip, null, maxEntries: 32, maxUncompressedBytes: 4096).Count);
    }

    private static byte[] PatchZipHeaderFields(byte[] zipBytes, ushort? encryptionFlags, ushort? compressionMethod)
    {
        var copy = (byte[])zipBytes.Clone();
        for (var i = 0; i <= copy.Length - 4; i++)
        {
            var signature = BinaryPrimitives.ReadUInt32LittleEndian(copy.AsSpan(i, 4));
            if (signature == 0x04034b50)
            {
                if (encryptionFlags.HasValue)
                {
                    var current = BinaryPrimitives.ReadUInt16LittleEndian(copy.AsSpan(i + 6, 2));
                    BinaryPrimitives.WriteUInt16LittleEndian(copy.AsSpan(i + 6, 2), (ushort)(current | encryptionFlags.Value));
                }

                if (compressionMethod.HasValue)
                {
                    BinaryPrimitives.WriteUInt16LittleEndian(copy.AsSpan(i + 8, 2), compressionMethod.Value);
                }
            }
            else if (signature == 0x02014b50)
            {
                if (encryptionFlags.HasValue)
                {
                    var current = BinaryPrimitives.ReadUInt16LittleEndian(copy.AsSpan(i + 8, 2));
                    BinaryPrimitives.WriteUInt16LittleEndian(copy.AsSpan(i + 8, 2), (ushort)(current | encryptionFlags.Value));
                }

                if (compressionMethod.HasValue)
                {
                    BinaryPrimitives.WriteUInt16LittleEndian(copy.AsSpan(i + 10, 2), compressionMethod.Value);
                }
            }
        }

        return copy;
    }

    [Fact]
    public void ValidatePackage_RejectsEncryptedAndUnsupportedEntries()
    {
        var dll = Encoding.UTF8.GetBytes("dll bytes");
        var zip = BuildZip((DllName, dll));

        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            PatchZipHeaderFields(zip, encryptionFlags: 0x0001, compressionMethod: null), null));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ValidatePackage(
            PatchZipHeaderFields(zip, encryptionFlags: null, compressionMethod: 12), null));
    }

    [Fact]
    public async Task InstallCoreAsync_SameVersionInstallsInPlacePreservesMetaAndBacksUp()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old plugin dll");
        var newDll = Encoding.UTF8.GetBytes("new plugin dll payload");
        var oldMeta = "{\n  \"guid\": \"11111111-1111-1111-1111-111111111111\",\n  \"name\": \"Custom Jellyflix\",\n  \"version\": \"1.3.2.6\",\n  \"status\": \"Active\",\n  \"autoUpdate\": true,\n  \"custom\": \"keep\"\n}";
        var keep = Encoding.UTF8.GetBytes("keep me");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: oldMeta, extraFileName: "keep.txt", extraFileBytes: keep);
        var (releaseJson, downloads) = CreateFeed(
            "1.3.2.6",
            newDll,
            extraZipEntries: new[] { ("LICENSE", Encoding.UTF8.GetBytes("license text")) });
        var handler = FeedHandler("latest", releaseJson, downloads);
        var service = env.CreateService(handler);

        var result = await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);

        Assert.True(result.Installed);
        Assert.False(result.AlreadyUpToDate);
        Assert.True(result.RestartRequired);
        Assert.Equal("latest", result.Channel);
        Assert.Equal("1.3.2.6", result.Version);
        Assert.Equal(Commit, result.Commit);
        Assert.NotNull(result.BackupFile);
        Assert.Matches(new Regex(@"^jellyflix-backup-1\.3\.2\.6-\d{8}-\d{6}(-\d+)?\.zip$"), result.BackupFile);
        Assert.True(PluginUpdateService.RestartRequired);

        Assert.Equal(newDll, File.ReadAllBytes(Path.Combine(currentDir, DllName)));
        Assert.Equal("license text", File.ReadAllText(Path.Combine(currentDir, "LICENSE")));
        Assert.Equal(oldMeta, File.ReadAllText(Path.Combine(currentDir, "meta.json")));
        Assert.Equal(keep, File.ReadAllBytes(Path.Combine(currentDir, "keep.txt")));
        Assert.DoesNotContain(Directory.GetFiles(currentDir), f => Path.GetFileName(f).Contains(".tmp-", StringComparison.Ordinal));

        var backupPath = Path.Combine(env.BackupDirectory, result.BackupFile!);
        Assert.True(File.Exists(backupPath));
        var backupEntries = ReadZipEntries(backupPath);
        Assert.Equal(oldDll, backupEntries[DllName]);
        Assert.Equal(oldMeta, Encoding.UTF8.GetString(backupEntries["meta.json"]));
        Assert.Equal(keep, backupEntries["keep.txt"]);
        Assert.Equal(3, backupEntries.Count);

        Assert.Equal(3, handler.Requests.Count);
        Assert.Equal($"{DownloadBase}/v1.3.2.6/jellyflix_1.3.2.6.zip", handler.Requests[2].Uri.AbsoluteUri);
        Assert.All(handler.Requests, r => Assert.Equal("Jellyflix-Plugin", r.UserAgent));
    }

    [Fact]
    public async Task InstallCoreAsync_SameVersionWithoutMetaWritesDefaultMeta()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old");
        var newDll = Encoding.UTF8.GetBytes("new");
        var currentDir = CreateCurrentPlugin(env, oldDll);
        var (releaseJson, downloads) = CreateFeed("1.3.2.6", newDll);
        var service = env.CreateService(FeedHandler("latest", releaseJson, downloads));

        var result = await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);

        Assert.True(result.Installed);
        using var meta = JsonDocument.Parse(File.ReadAllText(Path.Combine(currentDir, "meta.json")));
        Assert.Equal("4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60", meta.RootElement.GetProperty("guid").GetString());
        Assert.Equal("Jellyflix", meta.RootElement.GetProperty("name").GetString());
        Assert.Equal("1.3.2.6", meta.RootElement.GetProperty("version").GetString());
        Assert.Equal("12.0.0.0", meta.RootElement.GetProperty("targetAbi").GetString());
        Assert.Equal("Active", meta.RootElement.GetProperty("status").GetString());
        Assert.False(meta.RootElement.GetProperty("autoUpdate").GetBoolean());

        var backupEntries = ReadZipEntries(Path.Combine(env.BackupDirectory, result.BackupFile!));
        Assert.Contains(DllName, backupEntries.Keys);
        Assert.DoesNotContain("meta.json", backupEntries.Keys);
    }

    [Fact]
    public async Task InstallCoreAsync_NewVersionCreatesFolderUpdatesMetaDeletesOldAndKeepsBackup()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old stable dll");
        var newDll = Encoding.UTF8.GetBytes("new stable dll");
        var oldMeta = "{\n  \"guid\": \"22222222-2222-2222-2222-222222222222\",\n  \"name\": \"My Jellyflix\",\n  \"version\": \"1.3.2.6\",\n  \"targetAbi\": \"12.0.0.0\",\n  \"status\": \"Active\",\n  \"autoUpdate\": false,\n  \"custom\": 42\n}";
        var note = Encoding.UTF8.GetBytes("old note");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: oldMeta, extraFileName: "note.txt", extraFileBytes: note);
        var (releaseJson, downloads) = CreateFeed(
            "1.3.2.7",
            newDll,
            extraZipEntries: new[] { ("LICENSE", Encoding.UTF8.GetBytes("license")) });
        var service = env.CreateService(FeedHandler("latest", releaseJson, downloads));

        var result = await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);

        Assert.True(result.Installed);
        Assert.True(result.RestartRequired);
        Assert.Equal("1.3.2.7", result.Version);
        Assert.Equal(Commit, result.Commit);
        Assert.NotNull(result.BackupFile);

        var targetDir = Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7");
        Assert.True(Directory.Exists(targetDir));
        Assert.False(Directory.Exists(currentDir));
        Assert.Equal(newDll, File.ReadAllBytes(Path.Combine(targetDir, DllName)));
        Assert.Equal("license", File.ReadAllText(Path.Combine(targetDir, "LICENSE")));
        Assert.False(File.Exists(Path.Combine(targetDir, "note.txt")));

        using (var meta = JsonDocument.Parse(File.ReadAllText(Path.Combine(targetDir, "meta.json"))))
        {
            Assert.Equal("22222222-2222-2222-2222-222222222222", meta.RootElement.GetProperty("guid").GetString());
            Assert.Equal("My Jellyflix", meta.RootElement.GetProperty("name").GetString());
            Assert.Equal("1.3.2.7", meta.RootElement.GetProperty("version").GetString());
            Assert.Equal("Active", meta.RootElement.GetProperty("status").GetString());
            Assert.False(meta.RootElement.GetProperty("autoUpdate").GetBoolean());
            Assert.Equal(42, meta.RootElement.GetProperty("custom").GetInt32());
        }

        var backupPath = Path.Combine(env.BackupDirectory, result.BackupFile!);
        Assert.True(File.Exists(backupPath));
        var backupEntries = ReadZipEntries(backupPath);
        Assert.Equal(oldDll, backupEntries[DllName]);
        Assert.Equal(oldMeta, Encoding.UTF8.GetString(backupEntries["meta.json"]));
        Assert.Equal(note, backupEntries["note.txt"]);
    }

    [Fact]
    public async Task InstallCoreAsync_NewVersionWithInvalidMetaWritesDefaultMeta()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old");
        var newDll = Encoding.UTF8.GetBytes("new");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{not valid json");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        var service = env.CreateService(FeedHandler("latest", releaseJson, downloads));

        await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);

        var targetDir = Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7");
        using var meta = JsonDocument.Parse(File.ReadAllText(Path.Combine(targetDir, "meta.json")));
        Assert.Equal("4f3b7a52-8f0e-4c7a-9a8e-5b1d2c3e4f60", meta.RootElement.GetProperty("guid").GetString());
        Assert.Equal("Jellyflix", meta.RootElement.GetProperty("name").GetString());
        Assert.Equal("1.3.2.7", meta.RootElement.GetProperty("version").GetString());
        Assert.Equal("12.0.0.0", meta.RootElement.GetProperty("targetAbi").GetString());
        Assert.Equal("Active", meta.RootElement.GetProperty("status").GetString());
        Assert.False(meta.RootElement.GetProperty("autoUpdate").GetBoolean());
    }

    [Fact]
    public async Task InstallCoreAsync_LegacyStableWithoutBuildInfoUsesAssetDigest()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old");
        var newDll = Encoding.UTF8.GetBytes("legacy new");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{\"guid\":\"abc\",\"version\":\"1.3.2.6\"}");
        var (releaseJson, downloads) = CreateFeed(
            "1.3.2.7",
            newDll,
            includeBuildInfo: false,
            includeDigest: true);
        var handler = FeedHandler("latest", releaseJson, downloads);
        var service = env.CreateService(handler);

        var result = await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);

        Assert.True(result.Installed);
        Assert.Equal("1.3.2.7", result.Version);
        Assert.Null(result.Commit);
        Assert.NotNull(result.BackupFile);
        var targetDir = Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7");
        Assert.Equal(newDll, File.ReadAllBytes(Path.Combine(targetDir, DllName)));
        Assert.False(Directory.Exists(currentDir));
        Assert.Equal(2, handler.Requests.Count);
        Assert.Equal(LatestReleaseUrl, handler.Requests[0].Uri.AbsoluteUri);
        Assert.Equal($"{DownloadBase}/v1.3.2.7/jellyflix_1.3.2.7.zip", handler.Requests[1].Uri.AbsoluteUri);
        Assert.True(File.Exists(Path.Combine(env.BackupDirectory, result.BackupFile!)));
    }

    [Fact]
    public async Task InstallCoreAsync_RejectsMissingChecksumAndHashMismatchBeforeChangingFiles()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old dll");
        var newDll = Encoding.UTF8.GetBytes("new dll");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{\"version\":\"1.3.2.6\"}");

        var (noDigestRelease, noDigestDownloads) = CreateFeed(
            "1.3.2.7",
            newDll,
            includeBuildInfo: false,
            includeDigest: false);
        var noDigestService = env.CreateService(FeedHandler("latest", noDigestRelease, noDigestDownloads));
        await Assert.ThrowsAsync<PluginUpdateException>(() => noDigestService.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None));
        Assert.Equal(oldDll, File.ReadAllBytes(Path.Combine(currentDir, DllName)));
        Assert.False(Directory.Exists(Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7")));
        Assert.False(Directory.Exists(env.BackupDirectory));

        var wrongDigestRelease = ReleaseJson(
            "v1.3.2.7",
            ("jellyflix_1.3.2.7.zip", "sha256:" + new string('0', 64)));
        var zipBytes = BuildZip((DllName, newDll));
        var wrongDigestDownloads = new Dictionary<string, byte[]>
        {
            [$"{DownloadBase}/v1.3.2.7/jellyflix_1.3.2.7.zip"] = zipBytes
        };
        var mismatchService = env.CreateService(FeedHandler("latest", wrongDigestRelease, wrongDigestDownloads));
        await Assert.ThrowsAsync<PluginUpdateException>(() => mismatchService.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None));
        Assert.Equal(oldDll, File.ReadAllBytes(Path.Combine(currentDir, DllName)));
        Assert.False(Directory.Exists(Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7")));
        Assert.False(Directory.Exists(env.BackupDirectory));
    }

    [Fact]
    public async Task InstallCoreAsync_NoUpdateReturnsAlreadyUpToDateWithoutDownloadingZip()
    {
        using var env = new TestEnvironment();
        var currentDll = Encoding.UTF8.GetBytes("current dll");
        var currentDir = CreateCurrentPlugin(env, currentDll, metaJson: "{\"version\":\"1.3.2.6\"}");
        var (releaseJson, downloads) = CreateFeed("1.3.2.6", currentDll);
        var handler = FeedHandler("latest", releaseJson, downloads);
        var service = env.CreateService(handler);

        var result = await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(currentDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);

        Assert.False(result.Installed);
        Assert.True(result.AlreadyUpToDate);
        Assert.False(result.RestartRequired);
        Assert.Equal("latest", result.Channel);
        Assert.Equal("1.3.2.6", result.Version);
        Assert.Equal(Commit, result.Commit);
        Assert.Null(result.BackupFile);
        Assert.False(PluginUpdateService.RestartRequired);
        Assert.False(Directory.Exists(env.BackupDirectory));
        Assert.Equal(2, handler.Requests.Count);
        Assert.All(handler.Requests, r => Assert.DoesNotContain("jellyflix_1.3.2.6.zip", r.Uri.AbsoluteUri, StringComparison.Ordinal));
        Assert.Equal(currentDll, File.ReadAllBytes(Path.Combine(currentDir, DllName)));
    }

    [Fact]
    public async Task InstallCoreAsync_RejectsMaliciousZipBeforeTouchingFiles()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old dll");
        var newDll = Encoding.UTF8.GetBytes("new dll");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{\"version\":\"1.3.2.6\"}");
        var maliciousZip = BuildZip((DllName, newDll), ("../escape.txt", Encoding.UTF8.GetBytes("evil")));
        var zipSha = Sha256Hex(maliciousZip);
        var buildInfo = BuildInfoJson(
            "latest",
            "1.3.2.7",
            Commit,
            Sha256Hex(newDll),
            zipSha,
            "jellyflix_1.3.2.7.zip");
        var release = ReleaseJson(
            "v1.3.2.7",
            ("build-info.json", null),
            ("jellyflix_1.3.2.7.zip", "sha256:" + zipSha));
        var downloads = new Dictionary<string, byte[]>
        {
            [$"{DownloadBase}/v1.3.2.7/build-info.json"] = Encoding.UTF8.GetBytes(buildInfo),
            [$"{DownloadBase}/v1.3.2.7/jellyflix_1.3.2.7.zip"] = maliciousZip
        };
        var service = env.CreateService(FeedHandler("latest", release, downloads));

        await Assert.ThrowsAsync<PluginUpdateException>(() => service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None));

        Assert.Equal(oldDll, File.ReadAllBytes(Path.Combine(currentDir, DllName)));
        Assert.False(Directory.Exists(Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7")));
        Assert.False(Directory.Exists(env.BackupDirectory));
        Assert.False(File.Exists(Path.Combine(env.Paths.PluginsPath, "escape.txt")));
    }

    [Fact]
    public async Task InstallCoreAsync_FollowsAllowedRedirectsAndRejectsOtherHosts()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old");
        var newDll = Encoding.UTF8.GetBytes("new");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{\"version\":\"1.3.2.6\"}");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        var infoUrl = $"{DownloadBase}/v1.3.2.7/build-info.json";
        var zipUrl = $"{DownloadBase}/v1.3.2.7/jellyflix_1.3.2.7.zip";
        var infoBytes = downloads[infoUrl];
        var zipBytes = downloads[zipUrl];
        const string InfoRedirect = "https://objects.githubusercontent.com/build-info.json";
        const string ZipRedirect = "https://release-assets.githubusercontent.com/package.zip";

        var handler = new FakeHandler(request =>
        {
            var uri = request.RequestUri!.AbsoluteUri;
            if (uri == LatestReleaseUrl)
            {
                return JsonResponse(releaseJson);
            }

            if (uri == infoUrl)
            {
                return Redirect(InfoRedirect);
            }

            if (uri == InfoRedirect)
            {
                return BytesResponse(infoBytes);
            }

            if (uri == zipUrl)
            {
                return Redirect(ZipRedirect);
            }

            if (uri == ZipRedirect)
            {
                return BytesResponse(zipBytes);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var service = env.CreateService(handler);

        var result = await service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);
        Assert.True(result.Installed);
        Assert.Contains(handler.Requests, r => r.Uri.AbsoluteUri == InfoRedirect);
        Assert.Contains(handler.Requests, r => r.Uri.AbsoluteUri == ZipRedirect);
        Assert.All(handler.Requests, r => Assert.Equal("Jellyflix-Plugin", r.UserAgent));

        var oldDll2 = Encoding.UTF8.GetBytes("old2");
        var currentDir2 = CreateCurrentPlugin(env, oldDll2, metaJson: "{\"version\":\"1.3.2.6\"}");
        var evilHandler = new FakeHandler(request =>
        {
            var uri = request.RequestUri!.AbsoluteUri;
            if (uri == LatestReleaseUrl)
            {
                return JsonResponse(releaseJson);
            }

            if (uri == infoUrl)
            {
                return Redirect("https://evil.example.invalid/build-info.json");
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var evilService = env.CreateService(evilHandler);
        await Assert.ThrowsAsync<PluginUpdateException>(() => evilService.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll2),
            currentDir2,
            env.Paths.PluginsPath,
            CancellationToken.None));
        Assert.DoesNotContain(evilHandler.Requests, r => r.Uri.Host == "evil.example.invalid");
        Assert.Equal(oldDll2, File.ReadAllBytes(Path.Combine(currentDir2, DllName)));
    }

    private static HttpResponseMessage Redirect(string location)
    {
        var response = new HttpResponseMessage(HttpStatusCode.Found);
        response.Headers.Location = new Uri(location, UriKind.Absolute);
        return response;
    }

    [Fact]
    public async Task InstallCoreAsync_RejectsPluginsRootAndNonJellyflixFoldersWithoutDeleting()
    {
        using var env = new TestEnvironment();
        var handler = new FakeHandler(_ => throw new InvalidOperationException("HTTP should not be called"));
        var service = env.CreateService(handler);
        var marker = Path.Combine(env.Paths.PluginsPath, "keep.txt");
        File.WriteAllText(marker, "keep");
        var otherDir = Path.Combine(env.Paths.PluginsPath, "OtherPlugin");
        Directory.CreateDirectory(otherDir);
        var otherFile = Path.Combine(otherDir, "plugin.dll");
        File.WriteAllText(otherFile, "other");
        var outsideDir = Path.Combine(env.Root, "Jellyflix");
        Directory.CreateDirectory(outsideDir);
        var outsideFile = Path.Combine(outsideDir, "keep.txt");
        File.WriteAllText(outsideFile, "outside");

        await Assert.ThrowsAsync<PluginUpdateException>(() => service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            new string('a', 64),
            env.Paths.PluginsPath,
            env.Paths.PluginsPath,
            CancellationToken.None));
        await Assert.ThrowsAsync<PluginUpdateException>(() => service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            new string('a', 64),
            otherDir,
            env.Paths.PluginsPath,
            CancellationToken.None));
        await Assert.ThrowsAsync<PluginUpdateException>(() => service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            new string('a', 64),
            outsideDir,
            env.Paths.PluginsPath,
            CancellationToken.None));

        Assert.True(File.Exists(marker));
        Assert.True(File.Exists(otherFile));
        Assert.True(File.Exists(outsideFile));
        Assert.Empty(handler.Requests);
        Assert.False(Directory.Exists(env.BackupDirectory));
    }

    [Fact]
    public void ResolveTargetDirectory_AppendsSafeSuffixAndRejectsUnsafeValues()
    {
        using var env = new TestEnvironment();

        Assert.Equal(
            Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.6"),
            PluginUpdateService.ResolveTargetDirectory(env.Paths.PluginsPath, "1.3.2.6"));
        Assert.Equal(
            Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.6_0123abcd"),
            PluginUpdateService.ResolveTargetDirectory(env.Paths.PluginsPath, "1.3.2.6", "0123abcd"));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ResolveTargetDirectory(
            env.Paths.PluginsPath,
            "1.3.2.6",
            "../escape"));
        Assert.Throws<PluginUpdateException>(() => PluginUpdateService.ResolveTargetDirectory(
            env.Paths.PluginsPath,
            "../escape"));
    }

    [Fact]
    public async Task InstallCoreAsync_NewVersionWarnsWhenOldFolderCannotBeDeleted()
    {
        if (OperatingSystem.IsWindows())
        {
            return;
        }

        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old dll");
        var newDll = Encoding.UTF8.GetBytes("new dll");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{\"version\":\"1.3.2.6\"}");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        var service = env.CreateService(FeedHandler("latest", releaseJson, downloads));

        File.SetUnixFileMode(currentDir, UnixFileMode.UserRead | UnixFileMode.UserExecute);
        try
        {
            var result = await service.InstallCoreAsync(
                "latest",
                "1.3.2.6",
                Sha256Hex(oldDll),
                currentDir,
                env.Paths.PluginsPath,
                CancellationToken.None);

            Assert.True(result.Installed);
            Assert.True(result.RestartRequired);
            Assert.NotNull(result.Message);
            Assert.True(Directory.Exists(Path.Combine(env.Paths.PluginsPath, "Jellyflix_1.3.2.7")));
            if (Directory.Exists(currentDir))
            {
                Assert.Contains("previous plugin folder could not be removed", result.Message!, StringComparison.OrdinalIgnoreCase);
            }
            else
            {
                Assert.Contains("Restart Jellyfin", result.Message!, StringComparison.Ordinal);
            }
        }
        finally
        {
            if (Directory.Exists(currentDir))
            {
                File.SetUnixFileMode(
                    currentDir,
                    UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute
                        | UnixFileMode.GroupRead | UnixFileMode.GroupExecute
                        | UnixFileMode.OtherRead | UnixFileMode.OtherExecute);
            }
        }
    }

    [Fact]
    public async Task CheckCoreAsync_FollowsRelativeRedirectsWithinAllowedHost()
    {
        using var env = new TestEnvironment();
        var newDll = Encoding.UTF8.GetBytes("redirected bytes");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        const string RedirectedReleaseUrl = "https://api.github.com/redirected-release";
        var handler = new FakeHandler(request =>
        {
            var uri = request.RequestUri!.AbsoluteUri;
            if (uri == LatestReleaseUrl)
            {
                var response = new HttpResponseMessage(HttpStatusCode.Found);
                response.Headers.Location = new Uri("/redirected-release", UriKind.Relative);
                return response;
            }

            if (uri == RedirectedReleaseUrl)
            {
                return JsonResponse(releaseJson);
            }

            if (downloads.TryGetValue(uri, out var bytes))
            {
                return BytesResponse(bytes);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var service = env.CreateService(handler);

        var status = await service.CheckCoreAsync("latest", "1.3.2.6", new string('f', 64), CancellationToken.None);

        Assert.True(status.Available);
        Assert.Equal("1.3.2.7", status.RemoteVersion);
        Assert.Contains(handler.Requests, r => r.Uri.AbsoluteUri == RedirectedReleaseUrl);
    }

    [Fact]
    public async Task CheckCoreAsync_RejectsTooManyRedirects()
    {
        using var env = new TestEnvironment();
        var handler = new FakeHandler(request =>
        {
            var uri = request.RequestUri!.AbsoluteUri;
            if (uri.StartsWith("https://api.github.com/", StringComparison.Ordinal))
            {
                return Redirect(LatestReleaseUrl);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var service = env.CreateService(handler);

        var ex = await Assert.ThrowsAsync<PluginUpdateException>(
            () => service.CheckCoreAsync("latest", "1.3.2.6", new string('f', 64), CancellationToken.None));

        Assert.Contains("redirected too many times", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task InstallCoreAsync_ConcurrentInstallReturnsConflict()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old");
        var newDll = Encoding.UTF8.GetBytes("new");
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: "{\"version\":\"1.3.2.6\"}");
        var (releaseJson, downloads) = CreateFeed("1.3.2.7", newDll);
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new FakeHandler(async (request, cancellationToken) =>
        {
            var uri = request.RequestUri!.AbsoluteUri;
            if (uri == LatestReleaseUrl)
            {
                entered.TrySetResult();
                await gate.Task.WaitAsync(cancellationToken);
                return JsonResponse(releaseJson);
            }

            if (downloads.TryGetValue(uri, out var bytes))
            {
                return BytesResponse(bytes);
            }

            return new HttpResponseMessage(HttpStatusCode.NotFound);
        });
        var service = env.CreateService(handler);
        var firstTask = service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None);
        try
        {
            await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            var conflict = await Assert.ThrowsAsync<PluginUpdateException>(() => service.InstallCoreAsync(
                "latest",
                "1.3.2.6",
                Sha256Hex(oldDll),
                currentDir,
                env.Paths.PluginsPath,
                CancellationToken.None));
            Assert.True(conflict.IsConflict);
        }
        finally
        {
            gate.TrySetResult();
        }

        var result = await firstTask;
        Assert.True(result.Installed);
    }

    [Fact]
    public async Task InstallCoreAsync_FailedSameVersionWriteRestoresBackup()
    {
        using var env = new TestEnvironment();
        var oldDll = Encoding.UTF8.GetBytes("old dll");
        var newDll = Encoding.UTF8.GetBytes("new dll");
        var oldMeta = "{\"guid\":\"123\",\"version\":\"1.3.2.6\"}";
        var currentDir = CreateCurrentPlugin(env, oldDll, metaJson: oldMeta);
        var (releaseJson, downloads) = CreateFeed("1.3.2.6", newDll);
        var service = env.CreateService(FeedHandler("latest", releaseJson, downloads));

        // Make the meta path a directory with content so the default meta write
        // (or the next write) fails only after the DLL has been replaced.
        File.Delete(Path.Combine(currentDir, "meta.json"));
        Directory.CreateDirectory(Path.Combine(currentDir, "meta.json"));
        File.WriteAllText(Path.Combine(currentDir, "meta.json", "block"), "x");

        await Assert.ThrowsAsync<PluginUpdateException>(() => service.InstallCoreAsync(
            "latest",
            "1.3.2.6",
            Sha256Hex(oldDll),
            currentDir,
            env.Paths.PluginsPath,
            CancellationToken.None));

        Assert.Equal(oldDll, File.ReadAllBytes(Path.Combine(currentDir, DllName)));
        Assert.True(Directory.Exists(Path.Combine(currentDir, "meta.json")));
        var backups = Directory.Exists(env.BackupDirectory) ? Directory.GetFiles(env.BackupDirectory) : Array.Empty<string>();
        Assert.Single(backups);
        var backupEntries = ReadZipEntries(backups[0]);
        Assert.Equal(oldDll, backupEntries[DllName]);
        Assert.DoesNotContain(DllName + ".tmp", backupEntries.Keys);
    }

    [Fact]
    public async Task Controller_EnforcesAdministratorRoleChannelValidationAndNoStore()
    {
        using var env = new TestEnvironment();
        var handler = new FakeHandler(_ => throw new InvalidOperationException("HTTP should not be called"));
        var service = env.CreateService(handler);
        var controller = new JellyflixUpdateController(service, NullLogger<JellyflixUpdateController>.Instance);

        var user = new ClaimsPrincipal(new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.Name, "bob"), new Claim(ClaimTypes.Role, "User") },
            "TestAuth"));
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = user } };

        var checkDenied = await controller.Check(null, CancellationToken.None);
        var checkObject = Assert.IsType<ObjectResult>(checkDenied.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, checkObject.StatusCode);
        Assert.Equal("no-store", controller.Response.Headers.CacheControl.ToString());
        var checkProblem = Assert.IsType<ProblemDetails>(checkObject.Value);
        Assert.Equal(StatusCodes.Status403Forbidden, checkProblem.Status);

        var installDenied = await controller.Install(null, CancellationToken.None);
        var installObject = Assert.IsType<ObjectResult>(installDenied.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, installObject.StatusCode);
        Assert.Equal("no-store", controller.Response.Headers.CacheControl.ToString());

        var apiKeyUser = new ClaimsPrincipal(new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.Name, "key"), new Claim("Jellyfin-IsApiKey", "true") },
            "TestAuth"));
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = apiKeyUser } };

        var invalidCheck = await controller.Check("stable", CancellationToken.None);
        var invalidCheckObject = Assert.IsType<ObjectResult>(invalidCheck.Result);
        Assert.Equal(StatusCodes.Status400BadRequest, invalidCheckObject.StatusCode);
        Assert.Equal("no-store", controller.Response.Headers.CacheControl.ToString());

        var emptyCheck = await controller.Check(string.Empty, CancellationToken.None);
        var emptyCheckObject = Assert.IsType<ObjectResult>(emptyCheck.Result);
        Assert.Equal(StatusCodes.Status400BadRequest, emptyCheckObject.StatusCode);

        var invalidInstall = await controller.Install("LATEST2", CancellationToken.None);
        var invalidInstallObject = Assert.IsType<ObjectResult>(invalidInstall.Result);
        Assert.Equal(StatusCodes.Status400BadRequest, invalidInstallObject.StatusCode);

        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task Controller_CheckUsesConfiguredChannelAndReturnsStatusForAdmin()
    {
        using var env = new TestEnvironment();
        using var plugin = new PluginScope(c => c.UpdateChannel = "dev");
        var newDll = Encoding.UTF8.GetBytes("dev release dll");
        var (releaseJson, downloads) = CreateFeed("9.9.9.9", newDll, channel: "dev");
        var handler = FeedHandler("dev", releaseJson, downloads);
        var service = env.CreateService(handler);
        var controller = new JellyflixUpdateController(service, NullLogger<JellyflixUpdateController>.Instance);
        var admin = new ClaimsPrincipal(new ClaimsIdentity(
            new[] { new Claim(ClaimTypes.Name, "root"), new Claim(ClaimTypes.Role, "Administrator") },
            "TestAuth"));
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = admin } };

        var result = await controller.Check(null, CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result.Result);
        var status = Assert.IsType<PluginUpdateStatusDto>(ok.Value);
        Assert.Equal("dev", status.Channel);
        Assert.Equal("9.9.9.9", status.RemoteVersion);
        Assert.Equal(Commit, status.RemoteCommit);
        Assert.True(status.Available);
        Assert.False(status.RestartRequired);
        Assert.Equal("no-store", controller.Response.Headers.CacheControl.ToString());
        Assert.Equal(DevReleaseUrl, handler.Requests[0].Uri.AbsoluteUri);
        Assert.Equal("application/vnd.github+json", handler.Requests[0].Accept);
        Assert.Equal("Jellyflix-Plugin", handler.Requests[0].UserAgent);
    }
}
