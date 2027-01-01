using System.Linq;
using Jellyfin.Data.Enums;
using Xunit;

namespace Jellyfin.Plugin.Jellyflix.Tests;

public class TvSearchFilterTests
{
    [Fact]
    public void Split_KeepsEpisodesFromHidingTheRest()
    {
        var searches = TvSearchFilter.Split([BaseItemKind.Movie, BaseItemKind.Series, BaseItemKind.Episode, BaseItemKind.Playlist, BaseItemKind.BoxSet]);

        Assert.Equal(4, searches.Count);
        Assert.Equal([BaseItemKind.Movie], searches[0].Types);
        Assert.Equal([BaseItemKind.Series], searches[1].Types);
        Assert.Equal([BaseItemKind.Episode], searches[2].Types);
        Assert.Equal([BaseItemKind.Playlist, BaseItemKind.BoxSet], searches[3].Types);
        Assert.True(searches.Sum(s => s.Limit) <= 120);
    }

    [Fact]
    public void Split_OnlySearchesWhatIsAsked()
        => Assert.Equal([BaseItemKind.Series, BaseItemKind.Episode], TvSearchFilter.Split([BaseItemKind.Series, BaseItemKind.Episode]).SelectMany(s => s.Types));
}
