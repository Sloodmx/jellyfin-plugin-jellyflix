using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Jellyflix.Configuration;

/// <summary>
/// Where the home page spotlight takes its items from.
/// </summary>
public enum HeroSource
{
    /// <summary>Most recently added movies and series.</summary>
    Latest,

    /// <summary>A random selection.</summary>
    Random,

    /// <summary>A random selection of items the user has not watched.</summary>
    Unwatched
}

/// <summary>
/// Jellyflix settings, editable from the plugin page in the dashboard.
/// </summary>
public class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>
    /// Gets or sets a value indicating whether the skin is injected at all.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Gets or sets the accent color, as #rrggbb.
    /// </summary>
    public string AccentColor { get; set; } = "#e50914";

    /// <summary>
    /// Gets or sets the name shown in the top-left corner and on the sign-in page.
    /// Empty uses the server name.
    /// </summary>
    public string BrandName { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets an absolute http(s) or server-relative image address used as the logo
    /// instead of the brand name. Empty shows the brand name as text.
    /// </summary>
    public string BrandLogoUrl { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the brand logo height in the header, in pixels (20 to 100).
    /// The sign-in page shows it twice as large.
    /// </summary>
    public int BrandLogoSize { get; set; } = 44;

    /// <summary>
    /// Gets or sets a value indicating whether a search box is shown in the header.
    /// </summary>
    public bool ShowSearchBox { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a spotlight carousel.
    /// </summary>
    public bool ShowHero { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page uses streaming-style rows instead of the stock sections.
    /// </summary>
    public bool StreamingHome { get; set; } = true;

    /// <summary>
    /// Gets or sets the number of spotlight items.
    /// </summary>
    public int HeroItemCount { get; set; } = 8;

    /// <summary>
    /// Gets or sets the delay between two spotlight items, in seconds.
    /// </summary>
    public int HeroIntervalSeconds { get; set; } = 9;

    /// <summary>
    /// Gets or sets where spotlight items come from.
    /// </summary>
    public HeroSource HeroSource { get; set; } = HeroSource.Latest;

    /// <summary>
    /// Gets or sets a value indicating whether the spotlight is also shown on phones.
    /// </summary>
    public bool HeroOnPhone { get; set; } = false;

    /// <summary>
    /// Gets or sets a value indicating whether the spotlight plays muted YouTube trailers (desktop only).
    /// Off by default: no external YouTube connection unless the administrator opts in.
    /// </summary>
    public bool HeroTrailers { get; set; } = false;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a Top 10 row.
    /// </summary>
    public bool ShowTop10 { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether hovering a poster opens a preview card (desktop only).
    /// </summary>
    public bool HoverPreview { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether unwatched movies and episodes get an accent dot.
    /// </summary>
    public bool UnwatchedDots { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether the video player controls are restyled.
    /// </summary>
    public bool PlayerSkin { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether pausing shows a title screen after a delay.
    /// </summary>
    public bool PauseScreen { get; set; } = true;

    /// <summary>
    /// Gets or sets the pause screen delay, in seconds.
    /// </summary>
    public int PauseScreenDelay { get; set; } = 10;

    /// <summary>
    /// Gets or sets the audio version for users who have not chosen one themselves:
    /// empty (Jellyfin's language settings), VFQ, VFF or VO.
    /// </summary>
    public string DefaultAudio { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether season pages show the redesigned episode list.
    /// </summary>
    public bool EpisodeList { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether thumbnails of unwatched episodes are blurred.
    /// </summary>
    public bool SpoilerBlur { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether summaries of unwatched episodes are blurred too.
    /// </summary>
    public bool SpoilerBlurText { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows "Because you watched" rows.
    /// </summary>
    public bool RowBecauseYouWatched { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a "Because you liked" row (thumbs up).
    /// </summary>
    public bool RowBecauseYouLiked { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a "New episodes" row.
    /// </summary>
    public bool RowNewEpisodes { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a seasonal row
    /// (Halloween in October, Christmas in December, Valentine's Day, ...).
    /// </summary>
    public bool RowSeasonal { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a "Coming soon"
    /// row with the episodes of the library's series that air this week.
    /// </summary>
    public bool RowComing { get; set; } = true;

    /// <summary>
    /// Gets or sets what ranks the Top 10: "Trending" (this week's TMDb trends
    /// found in the library, topped up with local plays) or "Local" (most played).
    /// </summary>
    public string Top10Source { get; set; } = "Trending";

    /// <summary>
    /// Gets or sets the order of the home rows, as comma-separated keys:
    /// continue, requests, latest, top10, seasonal, mylist, because, liked, neweps, featured, coming, genres.
    /// Missing keys follow in the default order.
    /// </summary>
    public string RowOrder { get; set; } = "continue,requests,latest,top10,seasonal,mylist,because,liked,neweps,featured,coming,genres";

    /// <summary>
    /// Gets or sets optional extra home rows ("recipes"), as comma-separated keys in
    /// display order: 4k, dv, hidden, short, returning, newmonth, acclaimed, trending. Empty shows none.
    /// </summary>
    public string RowRecipes { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows genre rows.
    /// </summary>
    public bool RowGenres { get; set; } = true;

    /// <summary>
    /// Gets or sets how many genre rows the home page shows.
    /// </summary>
    public int GenreRowCount { get; set; } = 3;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows a "My List" row (favorites).
    /// </summary>
    public bool RowMyList { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows the Continue Watching row.
    /// </summary>
    public bool RowContinue { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows the user's own Seerr
    /// requests and how far they are.
    /// </summary>
    public bool RowRequests { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows the "New Movies" and
    /// "New TV Shows" rows.
    /// </summary>
    public bool RowLatest { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the home page shows the hand-picked Featured row.
    /// </summary>
    public bool RowFeatured { get; set; } = true;

    /// <summary>
    /// Gets or sets the tag that marks hand-picked items for the "Featured" row. Empty disables the row.
    /// </summary>
    public string FeaturedTag { get; set; } = "jellyflix-featured";

    /// <summary>
    /// Gets or sets the title of the hand-picked row. Empty uses "Staff picks".
    /// </summary>
    public string FeaturedTitle { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets how many days an item keeps its "New" badge. 0 disables the badge.
    /// </summary>
    public int NewBadgeDays { get; set; } = 7;

    /// <summary>
    /// Gets or sets a value indicating whether a "My List" button is shown in the spotlight and previews.
    /// </summary>
    public bool MyListButton { get; set; } = true;

    /// <summary>
    /// Gets or sets the poster size: Small, Medium or Large.
    /// </summary>
    public string CardSize { get; set; } = "Medium";

    /// <summary>
    /// Gets or sets the sign-in page background: Jellyfin (stock, follows Dashboard branding),
    /// PosterWall or Plain.
    /// </summary>
    public string LoginBackground { get; set; } = "Jellyfin";

    /// <summary>
    /// Gets or sets an external page for "Forgot password" (for example an LDAP self-service
    /// portal). Empty keeps Jellyfin's own reset flow.
    /// </summary>
    public string ForgotPasswordUrl { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether the sign-in page may show account tiles
    /// ("Who's watching?") for users not hidden from the login screen.
    /// </summary>
    public bool ShowProfilePicker { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether the "add / delete image" buttons are hidden
    /// on the user profile page, so users cannot change their profile picture from the web client.
    /// </summary>
    public bool HideAvatarChange { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether tv.css shows title art on the details
    /// pages. Only sent to addresses a user has signed in from during the last 30 days.
    /// </summary>
    public bool TvArt { get; set; } = true;

    /// <summary>
    /// Gets or sets an absolute http(s) or server-relative image address used as the logo
    /// on TVs. Empty keeps the brand logo, or Jellyfin's when there is none.
    /// </summary>
    public string TvLogoUrl { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether a newly added episode shows the poster of
    /// its series, instead of its own picture, in the "recently added" rows of TV apps.
    /// </summary>
    public bool TvSeriesPosters { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the season page of the Samsung app
    /// also lists the episodes that have not aired yet.
    /// </summary>
    public bool TvUpcoming { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the Home of the Samsung app gets the
    /// rows of the Jellyflix home that are turned on (Top 10, genres, holidays...).
    /// </summary>
    public bool TvRows { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether TV apps get a section to request titles from
    /// the Seerr server set in Jellyfin Enhanced.
    /// </summary>
    public bool TvRequests { get; set; }

    /// <summary>
    /// Gets or sets the comma-separated original languages (fr,en...) of the titles in the
    /// Trending list of the requests section. Empty keeps every language.
    /// </summary>
    public string TvTrendingLanguages { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether the large library tiles row on the home page is hidden.
    /// </summary>
    public bool HideMyMediaRow { get; set; } = true;

    /// <summary>
    /// Gets or sets the administrator's TMDb API key (32 hexadecimal characters) used by the
    /// Trending Top 10 source. Empty disables the Trending source: the Top 10 then falls back
    /// to the most played titles on this server (the Local source), which needs no key.
    /// This value is never returned by the public config endpoint.
    /// </summary>
    public string TmdbApiKey { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the comma-separated GUIDs of the top-level libraries that may appear as
    /// posters on the sign-in wall. Empty means no posters are shown (safe default).
    /// </summary>
    public string PosterWallLibraryIds { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets the update channel: "latest" (stable release) or "dev" (rolling dev
    /// build). Only used when the administrator clicks update check or install; nothing
    /// is downloaded or updated automatically.
    /// </summary>
    public string UpdateChannel { get; set; } = "latest";

    /// <summary>
    /// Gets or sets a value indicating whether the welcome guide opens the first time a user signs in.
    /// </summary>
    public bool WelcomeEnabled { get; set; }

    /// <summary>
    /// Gets or sets the pages of the welcome guide, in order. Only sent to signed-in users.
    /// </summary>
    public WelcomePage[] WelcomePages { get; set; } = [];

    /// <summary>
    /// Gets or sets the edition of the guide. Raising it shows the guide to everyone again.
    /// </summary>
    public int WelcomeRevision { get; set; }
}
