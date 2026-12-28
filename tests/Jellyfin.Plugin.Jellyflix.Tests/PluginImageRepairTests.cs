using System;
using System.IO;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public sealed class PluginImageRepairTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), "jellyflix-image-" + Guid.NewGuid().ToString("N"));
    private readonly string _current;
    private readonly string _previous;

    public PluginImageRepairTests()
    {
        _current = Directory.CreateDirectory(Path.Combine(_root, "Jellyflix_2")).FullName;
        _previous = Directory.CreateDirectory(Path.Combine(_root, "Jellyflix_1")).FullName;
        foreach (var dir in new[] { _current, _previous })
        {
            File.WriteAllText(Path.Combine(dir, "logo.png"), "x");
            File.WriteAllText(Path.Combine(dir, "icon.png"), "x");
        }
    }

    public void Dispose() => Directory.Delete(_root, true);

    [Fact]
    public void KeepsThePictureOfTheRunningVersion()
    {
        Assert.False(PluginImageRepair.IsStale(Path.Combine(_current, "logo.png"), _current));
        Assert.False(PluginImageRepair.IsStale("logo.png", _current));
        Assert.False(PluginImageRepair.IsStale(null, _current));
        Assert.False(PluginImageRepair.IsStale(string.Empty, _current));
    }

    [Fact]
    public void ClearsAnotherFolderAMissingFileAndThePreviousLogo()
    {
        Assert.True(PluginImageRepair.IsStale(Path.Combine(_previous, "logo.png"), _current));
        Assert.True(PluginImageRepair.IsStale(Path.Combine(_current, "gone.png"), _current));
        Assert.True(PluginImageRepair.IsStale(Path.Combine(_current, "icon.png"), _current));
    }
}
