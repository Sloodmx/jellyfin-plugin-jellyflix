namespace Jellyfin.Plugin.Jellyflix.Requests;

/// <summary>
/// Turns the heart of a title to request into a button that says so.
/// <see cref="RequestsFilter"/> marks these titles with <c>Likes</c>, which the
/// apps copy to the button and do not use otherwise.
/// </summary>
internal static class RequestsCss
{
    /// <summary>
    /// Builds the rules.
    /// </summary>
    /// <param name="french">Whether the texts are in French.</param>
    /// <returns>The CSS.</returns>
    internal static string Build(bool french)
    {
        // The second class leaves alone a library title that was liked in an old app.
        const string Button = "html.layout-tv:not(.jellyflix) .itemDetailPage .mainDetailButtons > .btnPlaystate.hide ~ .detailButton.btnUserRating";
        const string Found = "html.layout-tv:not(.jellyflix) .verticalSection:has(.itemsContainer > .card[data-type=\"Video\"][data-mediatype=\"Unknown\"]:first-child) > .sectionTitle";
        const string First = "html.layout-tv:not(.jellyflix) .libraryPage .card[data-type=\"ChannelFolderItem\"] + .card[data-type=\"Video\"]";
        return Button + "[data-likes=\"true\"]," + Button + "[data-likes=\"false\"]{width:auto!important;min-width:0!important;padding:0 2vw!important;border-radius:.3vw!important}\n"
            + Button + "[data-likes=\"true\"]:not(:focus):not([data-isfavorite=\"true\"]){background:#e50914!important}\n"
            + Button + "[data-likes=\"true\"] .detailButton-icon," + Button + "[data-likes=\"false\"] .detailButton-icon{display:none!important}\n"
            + Button + "[data-likes] .detailButton-content::after{font-size:1.35vw;font-weight:600;line-height:1;white-space:nowrap}\n"
            + Button + "[data-likes=\"true\"] .detailButton-content::after{content:\"" + (french ? "Demander" : "Request") + "\"}\n"
            + Button + "[data-likes=\"true\"][data-isfavorite=\"true\"] .detailButton-content::after{content:\"" + (french ? "Demandé" : "Requested") + "\"}\n"
            + Button + "[data-likes=\"false\"] .detailButton-content::after{content:\"" + (french ? "Demande impossible" : "Request failed") + "\"}\n"
            + First + "::before{content:\"" + (french ? "Tendances" : "Trending") + "\"}\n"
            + Found + "{font-size:0!important}\n"
            + Found + "::after{content:\"" + (french ? "À demander" : "To request") + "\";font-size:1.5vw}\n";
    }
}
