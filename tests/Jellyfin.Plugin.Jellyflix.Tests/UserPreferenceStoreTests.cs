using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Jellyfin.Plugin.Jellyflix;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

[Collection("PluginStatics")]
public class UserPreferenceStoreTests
{
    private static UserPreferenceStore NewStore(FakeApplicationPaths paths)
        => new(NullLogger<UserPreferenceStore>.Instance, paths);

    private static string NewRoot()
        => Directory.CreateTempSubdirectory("jellyflix-store-").FullName;

    [Fact]
    public void SetAudio_PersistsAcrossInstances()
    {
        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = string.Empty, root);
            var paths = new FakeApplicationPaths(root);
            var store = NewStore(paths);
            var user = Guid.NewGuid();
            var other = Guid.NewGuid();

            store.SetAudio(user, "VO");

            Assert.Equal("VO", store.GetAudio(user));
            Assert.Equal(string.Empty, store.GetAudio(other));

            var path = Path.Combine(paths.DataPath, "jellyflix", "users.json");
            Assert.True(File.Exists(path));
            Assert.Empty(Directory.GetFiles(Path.GetDirectoryName(path)!, "*.tmp-*"));

            var reloaded = NewStore(paths);
            Assert.Equal("VO", reloaded.GetAudio(user));
            Assert.Equal(string.Empty, reloaded.GetAudio(other));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void GetAudio_UsesServerDefaultOnlyUntilUserHasAChoice()
    {
        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = "VFF", root);
            var paths = new FakeApplicationPaths(root);
            var store = NewStore(paths);
            var user = Guid.NewGuid();
            var other = Guid.NewGuid();

            Assert.Equal("VFF", store.GetAudio(user));

            store.SetAudio(user, string.Empty);
            Assert.Equal(string.Empty, store.GetAudio(user));
            Assert.Equal("VFF", store.GetAudio(other));

            var reloaded = NewStore(paths);
            Assert.Equal(string.Empty, reloaded.GetAudio(user));
            Assert.Equal("VFF", reloaded.GetAudio(other));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void CorruptJson_IsQuarantinedAndNewSaveKeepsItAside()
    {
        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = string.Empty, root);
            var paths = new FakeApplicationPaths(root);
            var dir = Path.Combine(paths.DataPath, "jellyflix");
            Directory.CreateDirectory(dir);
            var path = Path.Combine(dir, "users.json");
            File.WriteAllText(path, "{not json");

            var store = NewStore(paths);
            var user = Guid.NewGuid();

            Assert.Equal(string.Empty, store.GetAudio(user));
            Assert.False(File.Exists(path));
            var quarantined = Directory.GetFiles(dir, "users.json.corrupt-*");
            Assert.Single(quarantined);
            Assert.Equal("{not json", File.ReadAllText(quarantined[0]));

            store.SetAudio(user, "VFQ");
            Assert.True(File.Exists(path));
            Assert.Equal("{not json", File.ReadAllText(quarantined[0]));
            Assert.Equal("VFQ", NewStore(paths).GetAudio(user));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void ReadFailure_IsNotCachedAndSetAudioDoesNotOverwrite()
    {
        if (!OperatingSystem.IsLinux())
        {
            return;
        }

        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = string.Empty, root);
            var paths = new FakeApplicationPaths(root);
            var dir = Path.Combine(paths.DataPath, "jellyflix");
            Directory.CreateDirectory(dir);
            var path = Path.Combine(dir, "users.json");
            File.CreateSymbolicLink(path, "/proc/self/mem");

            var store = NewStore(paths);
            var user = Guid.NewGuid();

            // A read failure falls back to the server default without caching it.
            Assert.Equal(string.Empty, store.GetAudio(user));

            var error = Record.Exception(() => store.SetAudio(user, "VFQ"));
            Assert.NotNull(error);
            Assert.True(error is IOException or UnauthorizedAccessException, error!.GetType().FullName);
            Assert.Equal("/proc/self/mem", new FileInfo(path).LinkTarget);
            Assert.Empty(Directory.GetFiles(dir, "*.tmp-*"));

            // Once the file is readable again, the same instance reads it: the
            // earlier failure was not remembered as an empty choice.
            File.Delete(path);
            File.WriteAllText(path, JsonSerializer.Serialize(new Dictionary<Guid, string> { [user] = "VFF" }));
            Assert.Equal("VFF", store.GetAudio(user));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void WriteFailure_LeavesMemoryUnchangedAndCleansTempFile()
    {
        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = string.Empty, root);
            var paths = new FakeApplicationPaths(root);
            var dir = Path.Combine(paths.DataPath, "jellyflix");
            var path = Path.Combine(dir, "users.json");
            var store = NewStore(paths);
            var first = Guid.NewGuid();
            var second = Guid.NewGuid();

            store.SetAudio(first, "VFQ");
            File.Delete(path);
            Directory.CreateDirectory(path);

            var error = Record.Exception(() => store.SetAudio(second, "VFF"));
            Assert.NotNull(error);
            Assert.True(error is IOException or UnauthorizedAccessException, error!.GetType().FullName);
            Assert.Equal("VFQ", store.GetAudio(first));
            Assert.Equal(string.Empty, store.GetAudio(second));
            Assert.Empty(Directory.GetFiles(dir, "*.tmp-*"));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Fact]
    public void SetAudio_RejectsInvalidValueWithoutWriting()
    {
        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = string.Empty, root);
            var paths = new FakeApplicationPaths(root);
            var store = NewStore(paths);
            var user = Guid.NewGuid();

            Assert.Throws<ArgumentException>(() => store.SetAudio(user, "XX"));
            Assert.Throws<ArgumentException>(() => store.SetAudio(user, null!));

            Assert.Equal(string.Empty, store.GetAudio(user));
            Assert.False(File.Exists(Path.Combine(paths.DataPath, "jellyflix", "users.json")));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }

    [Theory]
    [InlineData("bogus", "VFF", "VFF")]
    [InlineData(null, "VFF", "VFF")]
    [InlineData("VO", "VFF", "VO")]
    [InlineData("", "VFF", "")]
    [InlineData("bogus", "bad", "")]
    [InlineData("VO", "bad", "VO")]
    [InlineData(null, null, "")]
    public void Resolve_ValidatesChosenAndFallback(string? chosen, string? fallback, string expected)
    {
        Assert.Equal(expected, UserPreferenceStore.Resolve(chosen, fallback));
    }

    [Fact]
    public void LegacyPluginFolder_MigratesOnce()
    {
        var root = NewRoot();
        try
        {
            using var plugin = new PluginScope(c => c.DefaultAudio = string.Empty, root);
            var paths = new FakeApplicationPaths(root);
            var oldDir = Path.Combine(paths.PluginsPath, "Jellyfin.Plugin.Jellyflix");
            Directory.CreateDirectory(oldDir);
            var oldPath = Path.Combine(oldDir, "users.json");
            var user = Guid.NewGuid();
            File.WriteAllText(oldPath, JsonSerializer.Serialize(new Dictionary<Guid, string> { [user] = "VFF" }));

            var store = NewStore(paths);
            Assert.Equal("VFF", store.GetAudio(user));

            var newPath = Path.Combine(paths.DataPath, "jellyflix", "users.json");
            Assert.True(File.Exists(newPath));
            Assert.False(File.Exists(oldPath));
            Assert.False(Directory.Exists(oldDir));
            Assert.Equal("VFF", NewStore(paths).GetAudio(user));
        }
        finally
        {
            Directory.Delete(root, true);
        }
    }
}
