using System;

namespace Jellyfin.Plugin.Jellyflix.Api;

/// <summary>
/// The settings the web client may read without being signed in. This is an
/// explicit allowlist of display preferences: secrets and server-only settings
/// such as <c>TmdbApiKey</c>, <c>PosterWallLibraryIds</c> and <c>UpdateChannel</c>
/// are never part of it.
/// </summary>
public class PublicJellyflixConfig
{
    /// <summary>Gets or sets the accent color, as #rrggbb.</summary>
    public string AccentColor { get; set; } = ConfigDefaults.AccentColor;

    /// <summary>Gets or sets the brand name.</summary>
    public string BrandName { get; set; } = string.Empty;

    /// <summary>Gets or sets the brand logo URL (public, proxied for remote images).</summary>
    public string BrandLogoUrl { get; set; } = string.Empty;

    /// <summary>Gets or sets the brand logo height in pixels.</summary>
    public int BrandLogoSize { get; set; } = 44;

    /// <summary>Gets or sets the TV logo URL (public, proxied for remote images).</summary>
    public string TvLogoUrl { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating whether the home page uses streaming-style rows.</summary>
    public bool StreamingHome { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the header shows a search box.</summary>
    public bool ShowSearchBox { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the home page shows the billboard.</summary>
    public bool ShowHero { get; set; } = true;

    /// <summary>Gets or sets the number of billboard items.</summary>
    public int HeroItemCount { get; set; } = 8;

    /// <summary>Gets or sets the billboard rotation delay in seconds.</summary>
    public int HeroIntervalSeconds { get; set; } = 9;

    /// <summary>Gets or sets the billboard source.</summary>
    public Configuration.HeroSource HeroSource { get; set; } = Configuration.HeroSource.Latest;

    /// <summary>Gets or sets a value indicating whether the billboard is shown on phones.</summary>
    public bool HeroOnPhone { get; set; }

    /// <summary>Gets or sets a value indicating whether the billboard plays trailers.</summary>
    public bool HeroTrailers { get; set; }

    /// <summary>Gets or sets a value indicating whether the home page shows Top 10.</summary>
    public bool ShowTop10 { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether hover previews are enabled.</summary>
    public bool HoverPreview { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether unwatched items show an accent dot.</summary>
    public bool UnwatchedDots { get; set; }

    /// <summary>Gets or sets a value indicating whether the player controls are restyled.</summary>
    public bool PlayerSkin { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the pause screen is enabled.</summary>
    public bool PauseScreen { get; set; } = true;

    /// <summary>Gets or sets the pause screen delay in seconds.</summary>
    public int PauseScreenDelay { get; set; } = 10;

    /// <summary>Gets or sets the default audio version.</summary>
    public string DefaultAudio { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating whether the episode list is restyled.</summary>
    public bool EpisodeList { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether unwatched episode thumbnails are blurred.</summary>
    public bool SpoilerBlur { get; set; }

    /// <summary>Gets or sets a value indicating whether unwatched episode summaries are blurred.</summary>
    public bool SpoilerBlurText { get; set; }

    /// <summary>Gets or sets a value indicating whether the "Because you watched" row is enabled.</summary>
    public bool RowBecauseYouWatched { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the "Because you liked" row is enabled.</summary>
    public bool RowBecauseYouLiked { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the "New episodes" row is enabled.</summary>
    public bool RowNewEpisodes { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the seasonal row is enabled.</summary>
    public bool RowSeasonal { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the upcoming-episodes row is enabled.</summary>
    public bool RowComing { get; set; } = true;

    /// <summary>Gets or sets the Top 10 ranking source.</summary>
    public string Top10Source { get; set; } = "Trending";

    /// <summary>Gets or sets the home row order.</summary>
    public string RowOrder { get; set; } = "continue,requests,latest,top10,seasonal,mylist,because,liked,neweps,featured,coming,genres";

    /// <summary>Gets or sets the optional extra home rows, as comma-separated recipe keys.</summary>
    public string RowRecipes { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating whether genre rows are enabled.</summary>
    public bool RowGenres { get; set; } = true;

    /// <summary>Gets or sets the number of genre rows.</summary>
    public int GenreRowCount { get; set; } = 3;

    /// <summary>Gets or sets a value indicating whether the "My List" row is enabled.</summary>
    public bool RowMyList { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the Continue Watching row is enabled.</summary>
    public bool RowContinue { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the "My Requests" row is enabled.</summary>
    public bool RowRequests { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the latest rows are enabled.</summary>
    public bool RowLatest { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the featured row is enabled.</summary>
    public bool RowFeatured { get; set; } = true;

    /// <summary>Gets or sets the tag that marks featured items.</summary>
    public string FeaturedTag { get; set; } = "jellyflix-featured";

    /// <summary>Gets or sets the featured row title.</summary>
    public string FeaturedTitle { get; set; } = string.Empty;

    /// <summary>Gets or sets how many days a "New" badge is shown.</summary>
    public int NewBadgeDays { get; set; } = 7;

    /// <summary>Gets or sets a value indicating whether My List buttons are shown.</summary>
    public bool MyListButton { get; set; } = true;

    /// <summary>Gets or sets the poster size.</summary>
    public string CardSize { get; set; } = "Medium";

    /// <summary>Gets or sets the sign-in background mode.</summary>
    public string LoginBackground { get; set; } = "Jellyfin";

    /// <summary>Gets or sets the external forgot password URL.</summary>
    public string ForgotPasswordUrl { get; set; } = string.Empty;

    /// <summary>Gets or sets a value indicating whether account tiles are shown on sign-in.</summary>
    public bool ShowProfilePicker { get; set; }

    /// <summary>Gets or sets a value indicating whether profile picture edit buttons are hidden.</summary>
    public bool HideAvatarChange { get; set; }

    /// <summary>Gets or sets a value indicating whether the large library tiles are hidden.</summary>
    public bool HideMyMediaRow { get; set; } = true;

    /// <summary>Gets or sets a value indicating whether the skin is enabled.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether a valid TMDb API key is configured
    /// on the server. The key itself is never exposed.
    /// </summary>
    public bool HasTmdb { get; set; }

    /// <summary>
    /// Gets or sets a value indicating whether there is a welcome guide to show.
    /// Its pages are only sent to signed-in users.
    /// </summary>
    public bool WelcomeEnabled { get; set; }

    /// <summary>
    /// Builds the public settings from the full configuration.
    /// </summary>
    /// <param name="c">Plugin configuration.</param>
    /// <returns>The public allowlisted DTO.</returns>
    public static PublicJellyflixConfig From(Configuration.PluginConfiguration c)
    {
        ArgumentNullException.ThrowIfNull(c);
        var tmdbKey = (c.TmdbApiKey ?? string.Empty).Trim();
        return new PublicJellyflixConfig
        {
            AccentColor = c.AccentColor,
            BrandName = c.BrandName,
            BrandLogoUrl = Configuration.ConfigValidation.PublicLogoUrl(c.BrandLogoUrl, "Jellyflix/BrandLogo"),
            BrandLogoSize = c.BrandLogoSize,
            TvLogoUrl = Configuration.ConfigValidation.PublicLogoUrl(c.TvLogoUrl, "Jellyflix/TvLogo"),
            StreamingHome = c.StreamingHome,
            ShowSearchBox = c.ShowSearchBox,
            ShowHero = c.ShowHero,
            HeroItemCount = c.HeroItemCount,
            HeroIntervalSeconds = c.HeroIntervalSeconds,
            HeroSource = c.HeroSource,
            HeroOnPhone = c.HeroOnPhone,
            HeroTrailers = c.HeroTrailers,
            ShowTop10 = c.ShowTop10,
            HoverPreview = c.HoverPreview,
            UnwatchedDots = c.UnwatchedDots,
            PlayerSkin = c.PlayerSkin,
            PauseScreen = c.PauseScreen,
            PauseScreenDelay = c.PauseScreenDelay,
            DefaultAudio = c.DefaultAudio,
            EpisodeList = c.EpisodeList,
            SpoilerBlur = c.SpoilerBlur,
            SpoilerBlurText = c.SpoilerBlurText,
            RowBecauseYouWatched = c.RowBecauseYouWatched,
            RowBecauseYouLiked = c.RowBecauseYouLiked,
            RowNewEpisodes = c.RowNewEpisodes,
            RowSeasonal = c.RowSeasonal,
            RowComing = c.RowComing,
            Top10Source = c.Top10Source,
            RowOrder = c.RowOrder,
            RowRecipes = c.RowRecipes,
            RowGenres = c.RowGenres,
            GenreRowCount = c.GenreRowCount,
            RowMyList = c.RowMyList,
            RowContinue = c.RowContinue,
            RowRequests = c.RowRequests,
            RowLatest = c.RowLatest,
            RowFeatured = c.RowFeatured,
            FeaturedTag = c.FeaturedTag,
            FeaturedTitle = c.FeaturedTitle,
            NewBadgeDays = c.NewBadgeDays,
            MyListButton = c.MyListButton,
            CardSize = c.CardSize,
            LoginBackground = c.LoginBackground,
            ForgotPasswordUrl = Configuration.ConfigValidation.SafeHttpUrl(c.ForgotPasswordUrl) ?? string.Empty,
            ShowProfilePicker = c.ShowProfilePicker,
            HideAvatarChange = c.HideAvatarChange,
            HideMyMediaRow = c.HideMyMediaRow,
            Enabled = c.Enabled,
            WelcomeEnabled = JellyflixWelcomeController.VisiblePages(c).Count > 0,
            HasTmdb = tmdbKey.Length > 0 && Configuration.ConfigValidation.IsValidTmdbKey(tmdbKey)
        };
    }

    private static class ConfigDefaults
    {
        public const string AccentColor = "#e50914";
    }
}
