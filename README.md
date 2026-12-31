<img src="assets/icon.svg" alt="" width="96" height="96">

# Jellyflix

**English** | [Français](README.fr.md)

**A Netflix-style skin for the Jellyfin web client, shipped as a server plugin.** Install it once on the server and every browser, plus the official apps that load the web client from the server, gets the new look. Nothing to install on the clients; disable the plugin and the stock interface is back at the next page load. The only file the plugin writes is a small per-user preferences file in its own data folder.

Not affiliated with Netflix, Inc., The Movie Database (TMDb) or the Jellyfin project.

![Home](assets/screens/home.webp)

| Hover preview | Top 10 |
|---|---|
| ![Hover preview](assets/screens/preview.webp) | ![Top 10](assets/screens/top10.webp) |

| Details | My List |
|---|---|
| ![Details](assets/screens/details.webp) | ![My List](assets/screens/mylist.webp) |

| Library | Sign-in |
|---|---|
| ![Library](assets/screens/library.webp) | ![Sign-in](assets/screens/login.webp) |

| Player (paused) | Phone |
|---|---|
| ![Player paused](assets/screens/player.webp) | ![Phone](assets/screens/phone.webp) |

| Settings |
|---|
| ![Settings](assets/screens/settings.webp) |

## Features

### Look and navigation
- Netflix layout: top navigation bar (bottom tab bar on phones), dark palette, one accent colour (Netflix red `#e50914` by default) applied across the whole skin, bundled Inter font.
- Navigation order: Movies, TV Shows, My List, then any tab added by the Custom Tabs plugin. Collections are left out.
- Branding: your own name or logo in the top-left corner and on the sign-in page.
- Back button in the top bar, edge swipe to go back on phones, logo as the home button.
- Header search that keeps the focus while you type.

### Home
- Billboard with the title logo, Play, More info and My List, optional muted trailer (poster card on phones). The billboard honours reduced motion: with `prefers-reduced-motion` it does not auto-advance or autoplay trailers, and it holds still while the mouse or the keyboard focus is on it.
- Full-width poster rows: Continue Watching, New Movies / New TV Shows, Top 10, seasonal row, Coming Soon, My List, Because You Watched, Because You Liked, New Episodes, a hand-picked row and genre rows. Every built-in row - including Continue Watching, New Movies / New TV Shows, Coming Soon and the hand-picked row - can be ticked on or off and reordered in the settings. Optional **recipe rows** (4K & HDR, Dolby Vision, Hidden Gems, Short & Sweet, Returning Shows, New This Month, Critically Acclaimed, Trending This Week) can be enabled in the Rows tab.
- **Row arrows like Netflix**: the last poster shown becomes the first one after a click, with an eased glide. Shift+wheel and trackpad scrolling on desktop, free momentum swiping on phones.
- **Top 10**: what is hot right now on TMDb — daily trends, weekly trends, and popular movies/series — matched to your library (fetched server-side and refreshed hourly; daily trends rank above weekly, which rank above popular picks), topped up with the most played titles only if fewer than 10 library matches exist. One line on desktop, giant outlined numerals. The **Trending** source requires a TMDb API v3 key set by the administrator (`TmdbApiKey`); without a key (or when TMDb is unreachable) the row falls back to the most played titles on the server. Choose **Local** to never call TMDb.
- **Seasonal row**: Christmas in December, Halloween in October, Valentine's Day, Easter and summer, picked from metadata tags/keywords (two matching keywords or the holiday in the title, so a film with a single Christmas scene stays out).
- **Hand-picked row**: tag movies or series (Edit metadata > Tags) to give them their own row.
- **Coming Soon**: upcoming episodes of followed series in the next 7 days, with an air-date pill, episode code and a **See all** button that opens the full week calendar.
- **Next episode badges**: series cards show the date of their next upcoming episode ("Today", "Tomorrow" or the short date), with season, episode and title in the tooltip.
- Continue Watching holds the titles in progress and the next episode of each started series, last watched first.
- Badges: "Recently added" ribbon, a watched check mark, time left on Continue Watching.

### Hover preview (desktop)
- Hovering a poster opens a card with the backdrop, title logo, year, rating, runtime, "Ends at" time and quality.
- Quick actions: Play / Resume, My List (+, fills to ✓ when in the list), watched (check, white when watched), Remove from Continue Watching, Jellyfin's item menu and More info.
- Opens even when the pointer was already on the poster (after a scroll or a reload).

### My List
- **My List is Jellyfin's Favorites list** (the same list as Jellyfin's native heart and Favorites tab), so it stays in sync across Jellyfin apps and devices. Nothing new is stored.
- The button shows **+** to add and **✓** once a title is in the list. Turning **My List buttons** off hides the buttons on the billboard, in hover previews and in similar titles.
- A real list page like Movies and TV Shows: big title with the count, Play All, Shuffle, sort and filter, movies and TV shows under their own headings.

### Libraries
- Movies and TV Shows pages with a clean poster grid, the view menu (Movies, Suggestions, Genres...) as a chevron next to the title, no buttons over the posters (the hover preview has them).

### Details page
- Title logo over the backdrop (localized and original titles hidden when a logo exists), quality chips (4K, HDR, Dolby Vision, Atmos, DTS:X, 5.1, CC), "Ends at" time.
- When a title has several versions, a **version/source selector** lets you pick one (for example 4K, 1080p or Director's Cut).
- "Play S1:E4" on series, redesigned episode list with optional spoiler blur (applies to the redesigned list) and watched toggles. Multi-episode files are labelled with their range (`S01E01-E02`); date-based daily shows are labelled by air date when they have no episode number.
- If the episode list fails to load, an error state with a **Retry** button appears instead of an empty page.
- Upcoming episodes: Jellyflix's series episode list shows unaired episodes as dashed placeholders with the air date, an **UPCOMING** badge and the days remaining; they are never playable and do not count in watched totals. Episodes come from Jellyfin's virtual unaired episodes when present; otherwise, if an administrator set `TmdbApiKey`, the plugin fetches them directly from TMDb. The library must carry a TMDb series id (from metadata).
- Missing episodes: already-aired episodes absent from the library appear as amber placeholders with an **AIRED** date, are never playable or counted in watched totals, and can be grouped when more than 3 consecutive episodes are missing (expand/fold the stack). When Jellyfin Enhanced/Seerr is installed, a **Request** button asks for that season using the series' TMDb id.

### Player
- Restyled controls, skip button and next-episode card; audio and subtitles are in the settings menu.
- Quality menu with one entry per resolution ("1080p", "720p"), which picks its highest bitrate; the entry in use shows the resolution actually playing, with audio tracks labelled correctly (no mismatched audio labels).
- Buffering-aware quality: after repeated significant stalls (or one long stall) during automatic playback, the player lowers the streaming bitrate and shows a **Restore quality** action. The temporary limit is remembered per user for up to 2 hours and can be restored at any time. It never overrides a quality you picked yourself, and needs an account allowed to transcode video.
- Full-screen **Playing Next** screen when the native next-episode prompt appears: backdrop, series and episode, air date, summary, countdown, Play and Watch credits.
- French dubs are told apart when the files allow it: "French (VFQ)", "French (VFF)", "French (VFI)".
- Pause screen with the title logo, summary and end time.

### Sign-in page
- Centered dark card over Jellyfin's splash screen (or an optional poster wall).
- Works with password managers, optional external "Forgot password" link.
- The poster wall is **off by default**, opt-in, and is only shown on the public sign-in page to visitors who are not signed in. It shows random posters from the movie and TV libraries you select (ratings above 13 are skipped); no posters are shown until at least one library is chosen with `PosterWallLibraryIds`.

### Works with other plugins
- **Jellyfin Enhanced (Seerr)**: the Recommendations page fits the skin (no extra title, readable filter pills, no sticky band), and studio, network and genre pages open correctly from a Custom Tabs tab. Its lists load in the background while the home page is idle.
- **Custom Tabs**: its tabs are listed in the Jellyflix navigation.
- **Coexistence**: DOM changes are guarded so plugins that also patch the web client (File Transformation, GetAvatar, etc.) keep working. If you find a conflict, please report it with your plugin list.

### Made for each user

- **Audio version:** Quebec French (VFQ), France French (VFF) or original version, chosen once in the profile menu. The server applies it, so TV and mobile apps follow it too. A server-side default can be set for users who have not chosen a version.
- **Thumbs up / down:** likes feed a "Because You Liked" row; a thumbs down keeps a title out of the suggestions. Asked once when a movie or show ends.
- **Watch history** by day, with a check to take a title out or put it back.
- **Calendar**: a full-screen week view (Monday to Sunday) of everything coming out, grouped by day. **All** holds the episodes of every series in your library, what **Radarr and Sonarr** are waiting for, with their dates and a check mark once downloaded, and your own requests. Titles that are not on the server yet are outlined and open their request page (Seerr), else their TMDb page. **My requests** keeps only what you asked for in Seerr. Radarr, Sonarr and Seerr are read through [Jellyfin Enhanced](https://github.com/n00bcodr/Jellyfin-Enhanced), where their addresses and keys are set: Jellyflix stores none. Without Radarr or Sonarr, the movies (cinema and digital, for the country set in Jellyfin) and popular scripted series TMDb announces take their place; little-known titles are left out. The library selector lists series and movie libraries; a movie library shows all upcoming movies. TMDb data needs a TMDb API key. Accounts with parental controls only see titles from the library. **See all** from the Coming Soon home row opens it.
- **Taste Seed**: "Refine my recommendations" in the profile menu lets you pick at least 3 titles you like; they are saved as Jellyfin thumbs up to seed your recommendations.
- **Welcome guide**: pages you write yourself (install the phone app, where to request a movie...) shown in a pop-up the first time each user signs in.
- **Are you still watching?** after 3 episodes without input, adjustable or off.
- **Per-user isolation:** preferences are saved in `DataPath/jellyflix/users.json` (moved there automatically from the old location) and cached data is isolated per signed-in user, so one user's choices never appear for another.

### Phones and TVs
- Phones: stacked details, full-width Play, bottom tab bar, readable Top 10 numerals.
- **TV layout** (LG webOS app, TV browsers): a ten-foot interface built for the remote. Full-screen billboard, then rows with the focused title's art, logo and summary above them, a top menu with search, libraries, clock and profile, and rows that remember where you were. The **LG webOS app loads the web client from your server**, so the plugin script is injected automatically and no CSS import is needed.
- **Samsung (Tizen) app**: ships its own copy of the web client and cannot receive the script, so it uses a CSS-only build imported through Jellyfin's custom CSS - see [TV apps (Samsung Tizen)](#tv-apps-samsung-tizen).
- Reduced motion is honoured everywhere: animations are skipped, the billboard does not auto-advance or autoplay trailers.

### Privacy and permissions
- Optional: stop non-administrators from changing their profile picture (button hidden and the server refuses uploads/deletes).
- The account list on the sign-in page is hidden by default.
- No analytics or tracking; see [Privacy](#privacy) for the full list of network requests.

## Compatibility

- **Jellyfin 12.4+** (`targetAbi: 12.4.0.0` in `build.yaml`, compiled against Jellyfin 12.4 packages and .NET 10). Check `build.yaml` for the exact `targetAbi` of the version you install. The visual suite runs against Jellyfin 12.4; older Jellyfin 12.0-12.3 and 10.11 servers are not supported.
- Restyled: the **web client** served by Jellyfin, in browsers and in the official apps that load it from the server (Jellyfin for Android, Jellyfin for iOS, Jellyfin Media Player, the LG webOS app).
- Partly restyled: TV apps that ship their own copy of the web client (Samsung Tizen), through Jellyfin's custom CSS (see below).
- Not affected: fully native apps (Android TV, Google TV, Swiftfin, Roku...) draw their own interface. Jellyflix does not draw a native app UI.
- Layouts: designed for Jellyfin's **Modern**, **Legacy** and **TV** (`layout-tv`) layouts.
- Supports the **Custom Tabs** plugin: its tabs appear in the Jellyflix navigation.
- Upgrading from **Amberfin** (the former name, up to 1.1.1.0): settings are carried over automatically on the first start; the old `Amberfin_*` plugin folder can then be deleted.

## Install

### From the plugin repository (recommended)

1. Dashboard > Plugins > Repositories > **+**, then add:
   ```
   https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/manifest/manifest.json
   ```
2. Dashboard > Plugins > Catalog > **Jellyflix** > Install.
3. Restart Jellyfin, then reload the web page (Ctrl+F5).

Updates then appear in the catalog like any other plugin.

### Manually

1. Download `jellyflix_<version>.zip` from the [releases](https://github.com/Sloodmx/jellyfin-plugin-jellyflix/releases).
2. Extract the **whole zip** into `<config>/plugins/Jellyflix_<version>/`: it contains `Jellyfin.Plugin.Jellyflix.dll` plus `LICENSE`, `THIRD_PARTY_NOTICES.txt` and `Inter-LICENSE.txt`.
3. Restart Jellyfin and reload the web page (Ctrl+F5).

### In-plugin updates (Latest / Dev)

Jellyfin's plugin catalog only follows stable releases. Jellyflix also has an admin update button for a `dev` channel:

1. Dashboard > Plugins > Jellyflix > **Advanced** > **Plugin updates**.
2. Choose **Update channel**: **Latest stable release** or **Dev build (GitHub dev-latest)**.
3. Click **Check for updates**, then **Install update** when a new build is offered.
4. Restart Jellyfin to load the new plugin DLL.

Nothing is downloaded or installed automatically. The `dev` channel points to the rolling `dev-latest` pre-release built from the `dev` branch (shown as `v1.4.0.3-dev`, while a stable release is `v1.4.0.3`; Jellyfin's own plugin page only shows the number. The updater compares the DLL fingerprint). Before replacing files, the plugin saves a ZIP backup of the current plugin folder in `<DataPath>/jellyflix/backups/`. The plugin folder must be writable by Jellyfin; Docker users may need to fix ownership if the button reports a write error.

## TV apps (Samsung Tizen)

The Samsung Tizen app ships its own copy of the web client, so the plugin script cannot be injected into it. It does apply Jellyfin's custom CSS, and the plugin serves a CSS-only build of the skin for that case. (The **LG webOS app loads the web client from your server**, so it receives the script automatically and does **not** need this import. The same applies to any TV app or browser that loads your server's web client.)

1. Dashboard > General (Branding) > **Custom CSS**, add this line (use the address your TV connects to):
   ```css
   @import url("https://your-server.example/Jellyflix/tv.css");
   ```
2. Save and restart the app on the TV.

Use this import only for TV apps that **cannot load the web client from your server** and therefore cannot receive the injected script. The build is scoped to the TV layout, so browsers are not affected. It restyles colours, fonts, cards, details pages and the player; the parts built by the script (billboard, streaming rows, Top 10, hover preview) need the script. It also works with **Enable the skin** turned off.

Title art on Home and the details pages shows by itself, with nothing to set on the TV, once a user has signed in from the same IP address in the last 30 days. After the very first sign-in, or when the IP address changes, close and reopen the app. A title added while the app is open gets its art at the next start. Behind a reverse proxy, set Jellyfin's **Known proxies** first: otherwise every visitor seems to have the same address and would receive the art. **Title art in TV apps** in the Advanced tab turns it off (see [Privacy](#privacy)).

## Settings

Dashboard > Plugins > Jellyflix. The page is split into tabs (Brand, Home, Rows, Details, Player, Sign-in, Guide, Advanced). Changes apply at the next page load (F5), no restart needed.

| Setting | Default | Description |
|---|---|---|
| **Brand** | | |
| Brand name | empty | Text shown top left and on the sign-in page. Empty uses the server name. |
| Brand logo URL | empty | Optional image (https://... or /path) shown instead of the brand name. Absolute http(s) URLs are fetched and cached server-side by the plugin (see [Privacy](#privacy)). |
| Logo height (px) | `44` | Height of the logo in the top bar and on the sign-in page (phones cap it to fit). |
| Accent color | `#e50914` | Accent used everywhere: buttons, progress bars, focus, highlights. |
| Poster size | Medium | Size of the cards in rows and libraries. |
| **Home** | | |
| Billboard | on | Large featured title at the top of the home page. |
| Billboard on phones too | off | Poster-style billboard card on screens 800 px wide or less. |
| Billboard items | Recently added | Where the billboard picks its titles (recently added, random, random not watched yet). |
| Number of billboard items | `8` | How many titles the billboard rotates through. |
| Seconds per billboard item | `9` | Delay before the billboard moves to the next title. |
| Play trailers in the billboard (`HeroTrailers`) | **off** | Opt-in muted YouTube trailer (`youtube-nocookie.com`), desktop only, never with reduced motion. Sends visitor IP and your server's domain to YouTube - see [Privacy](#privacy). |
| Streaming-style rows | on | Replaces the stock home sections with full-width rows. |
| Hide the large library tiles | on | The top menu already lists the libraries. Only applies when Streaming-style rows is off. |
| Preview card on hover | on | Desktop only: hovering a card opens the preview with details and quick actions. |
| My List buttons | on | Adds + / ✓ buttons to the billboard, previews and similar titles. Off hides them everywhere. |
| NEW badge duration (days) | `7` | Titles added in the last N days get a ribbon. 0 turns it off. |
| Dot on unwatched titles | off | Small accent dot on movies and episodes not watched yet. |
| **Rows** | | |
| Row list | all on | Tick each row on/off and set its order with the arrows: Continue Watching (`RowContinue`), New Movies / New TV Shows (`RowLatest`), Top 10, Seasonal row, My List, Because You Watched, Because You Liked, New Episodes, Hand-picked row (`RowFeatured`), Coming Soon (`RowComing`), Genre rows. Turning Continue Watching off hides the row without touching Jellyfin's resume data. |
| Extra home rows (recipes) (`RowRecipes`) | none | Optional rows built from your library, in display order: 4K & HDR (`4k`), Dolby Vision (`dv`), Hidden Gems (`hidden`), Short & Sweet (`short`), Returning Shows (`returning`), New This Month (`newmonth`), Critically Acclaimed (`acclaimed`), Trending This Week (`trending`, needs a TMDb API key). |
| Top 10 source | Trending | **Trending**: today's and this week's TMDb trends plus popular movies and series found in the library, ranked with daily trends first, then weekly and popular picks, topped up with the most played titles if needed (requires a TMDb API key, see below; falls back to local plays if TMDb is unreachable or no key is set). **Local**: most played titles on this server. |
| Number of genre rows | `3` | How many genre rows to show. |
| Hand-picked row tag | `jellyflix-featured` | Tag movies or series with this (Edit metadata > Tags) to show them in a row. Empty hides the row. |
| Hand-picked row title | empty | Empty uses "Staff picks" in the user's language. |
| **Details** | | |
| Redesigned episode list | on | Thumbnails, runtimes and summaries on series and season pages. |
| Blur unwatched episode thumbnails | off | Revealed on hover or focus; applies to the redesigned episode list. |
| Blur unwatched episode summaries too | off | Only applies when thumbnail blur is on. |
| **Player** | | |
| Restyled player controls | on | Seek bar, buttons, skip intro and the next-episode card. |
| Pause screen | on | Shows the title, summary and end time after the video has been paused for a while. |
| Pause screen delay (seconds) | `10` | How long the video stays paused before the pause screen appears. |
| Default audio version | Automatic | Quebec French (VFQ), France French (VFF) or original version for users who have not chosen one. Each user can change theirs in the profile menu. |
| **Sign-in** | | |
| Background | Jellyfin default | Jellyfin's splash screen, a plain background, or a poster wall (random posters, ratings above 13 skipped). |
| Poster wall libraries (`PosterWallLibraryIds`) | empty (no posters) | Libraries whose posters may appear on the opt-in sign-in poster wall. Empty shows no posters (safe default), so select at least one library to enable the wall. Enter comma-separated library IDs: open a library, its ID is the `topParentId` or `parentId` value in the address bar. |
| Forgot password link | empty | Optional https:// page (for example an LDAP self-service portal). Empty keeps Jellyfin's own reset flow. |
| Show account tiles (Who's watching) | off | Off: always ask for username and password. On: users not hidden from the login screen appear as tiles. |
| Hide the profile picture change button | off | Hides the picture buttons on the profile page and makes the server refuse uploads/deletes from non-administrators. |
| **Guide** | | |
| Show the guide at first sign-in (`WelcomeEnabled`) | off | Opens the pages below once per user, on Home, whichever device they use first. It stays in the profile menu. |
| Pages (`WelcomePages`) | none | Up to 12 pages, each with a title, a text, an optional image and up to two buttons. Tick, reorder, delete and preview them. `{server}` in the text becomes the address the user is connected to. Ready-made pages for the phone app and for requests can be added in one click. |
| Show it again to everyone | - | Tick it before saving to open the guide once more for users who have already closed it. |
| **Advanced** | | |
| Enable the skin | on | Turn off to get the stock web client back without uninstalling. |
| Search in the header | on | Search icon in the top bar that opens a search field. |
| Title art in TV apps (`TvArt`) | on | For TVs using the `tv.css` import line: art on Home and the details pages. Only sent to IP addresses a user has signed in from - see [Privacy](#privacy). |
| Update channel (`UpdateChannel`) | `latest` | `latest`: stable GitHub releases. `dev`: rolling build from the `dev` branch (`dev-latest`). Only used by the **Check for updates** / **Install update** buttons below it; never updates automatically. |

**TMDb API key (`TmdbApiKey`):** optional TMDb API v3 key used **server-side** for the Trending Top 10 source, the Trending This Week recipe, the calendar and next-episode lookups, and for fetching upcoming or missing episodes of a series when Jellyfin lacks virtual placeholders. It is kept on the server, never sent to browsers and never included in `/Jellyflix/Config`. Needed for Top 10 Trending and the direct TMDb lookups; without it (or if the key is rejected) Top 10 falls back to local most-played titles and the episode list/calendar/next-episode badges simply show what Jellyfin already knows.

## Privacy

Jellyflix has **no analytics, telemetry, advertising or tracking**, and sets no
cookies of its own. The points below list every network request and public
endpoint it adds.

- **Trailers are off by default and opt-in.** If an administrator turns on
  **Play trailers in the billboard** (`HeroTrailers`, Home tab), desktop browsers
  load a muted YouTube iframe from `https://www.youtube-nocookie.com/embed/...`.
  Making that request connects the visitor's browser to YouTube/Google, which
  receives at least the **visitor's IP address** and the **domain/origin of your
  Jellyfin server** (HTTP `Referer`/`Origin`), plus normal request data such as
  user agent. Depending on YouTube's policy it may also use cookies or local
  storage. Trailers never load on phones or in the TV layout, and are skipped
  when the visitor prefers reduced motion. Leave the option off if you do not
  want any request to YouTube. YouTube/Google's terms and privacy policy apply to
  that request.
- **Brand logo proxy (server-side).** When `BrandLogoUrl` is an absolute
  `http(s)` address, the browser does not fetch it directly: the plugin's server
  fetches only that configured URL (`GET /Jellyflix/BrandLogo`), checks it is an
  image and at most 5 MB, caches it and serves it. It is **not an open proxy** and
  does not fetch any other URL. The plugin server makes the outbound request, so
  the logo host sees the server's IP, not each visitor's.
- **TMDb trends and upcoming episodes (server-side).** The Top 10 **Trending**
  source and the upcoming-episodes lookup (`GET /Jellyflix/Upcoming/{seriesId}`,
  when Jellyfin has no virtual unaired episodes) call the TMDb API
  (`api.themoviedb.org`) from your Jellyflix server, never from visitors'
  browsers. They use the administrator-provided **TMDb API key**
  (`TmdbApiKey`), which is kept server-side, never returned by
  `/Jellyflix/Config`, never logged and never sent to browsers. TMDb sees the
  server's IP and API key, not visitor IPs; matching against your library and
  per-user visibility happen on the server/client with the user's Jellyfin
  token. If no key is configured, or TMDb is unreachable, Top 10 falls back to
  local most-played titles and no remote upcoming episodes are added. Trending
  results (daily/weekly trends and popular movies/series) are cached for about
  1 hour; upcoming/missing-episode lookups are cached for up to 6 hours (with a
  shorter retry delay after failures).

  *This product uses the TMDb API but is not endorsed or certified by TMDb.*
  ![TMDb](assets/tmdb-logo.svg)
- **Plugin update check (admin click only).** When an administrator clicks **Check for updates** or **Install update** in the Jellyflix settings, the plugin server contacts GitHub (`api.github.com`, then downloads from `github.com` / GitHub's release storage) to read the release metadata, `build-info.json` and the selected plugin ZIP. This sends the server's IP to GitHub, not visitors' IPs; no GitHub token or Jellyfin secret is sent. Nothing is checked or downloaded automatically. The installed plugin backup is kept on the server under `<DataPath>/jellyflix/backups/`. `UpdateChannel` is server-only and is not included in `/Jellyflix/Config`.
- **Poster wall is opt-in and public/login only.** It is off by default
  (`Background: Jellyfin default`). When the administrator selects **Poster
  wall** and chooses one or more libraries in `PosterWallLibraryIds`,
  `GET /Jellyflix/LoginBackdrops` returns random IDs of movies and series
  (ratings above 13 skipped) from those libraries only; with no library
  selected no posters are shown. The wall is only used on the sign-in page for
  visitors who are not signed in; it is never served to signed-in sessions as a
  library replacement. Leave it off to avoid exposing any library poster IDs
  publicly.
- **Account list hidden by default.** The sign-in page always asks for a
  username and password unless **Show account tiles** is enabled.
- **Anonymous endpoints** are limited to what a signed-out page or a TV app
  needs: `GET /Jellyflix/CalendarPoster/{file}` (posters of the titles shown in the calendar only), `GET /Jellyflix/Config` (display settings only - never the TMDb API key
  or any other secret), `/Jellyflix/jellyflix.css`, `/Jellyflix/jellyflix.js`,
  `/Jellyflix/tv.css`, `/Jellyflix/fonts/InterVariable.woff2`,
  `/Jellyflix/BrandLogo` (configured logo only) and `/Jellyflix/LoginBackdrops`
  (empty unless the poster wall is enabled).
- **TV title art** (`TvArt`, on by default): a stylesheet request carries no account, so `/Jellyflix/tv.css` lists title ids (movies, series and collections those users may see) only for IP addresses a user has signed in from in the last 30 days; anyone else gets the style alone. Someone on the same network as a user can therefore read that list. The addresses and user ids are kept in `DataPath/jellyflix/addresses.json` on the server and deleted when the option is turned off.
- **Signed-in endpoints:** `GET /Jellyflix/Top10`, `GET /Jellyflix/Upcoming/{seriesId}`, `GET /Jellyflix/Calendar` and `GET /Jellyflix/NextEpisodes` require a signed-in user; the browser then loads the matched library items with that user's Jellyfin token, so Jellyfin's own permissions apply. `GET`/`POST /Jellyflix/Me` requires a signed-in user and only reads/updates that user's own audio-version choice. `GET /Jellyflix/Update/Check` and `POST /Jellyflix/Update/Install` additionally require a Jellyfin administrator.
- **Buffering quality limit:** stored only in the browser's `localStorage` (`jellyflix-buffer-limit-v1`) with the user id, target bitrate, previous bitrate, network type (local or remote) and a 2-hour expiry; no personal data or tokens. While it applies, Jellyfin's own saved quality setting in this browser holds the limited bitrate; it goes back to automatic when the limit is restored or expires.
- **Per-user data:** the audio-version choice is stored in
  `DataPath/jellyflix/users.json` on the server (not in the browser, not in a
  shared file) and caches are isolated per user. No passwords or tokens are
  stored there.
- **Profile pictures:** with **Hide the profile picture change button** enabled,
  the server refuses profile image uploads/deletes from non-administrators even
  if the button were bypassed.
- **Logs:** the plugin does not log tokens, passwords or the TMDb API key.
- **Other plugins/services:** Jellyfin itself, TMDb metadata providers, Jellyfin
  Enhanced/Seerr, Custom Tabs, YouTube or your reverse proxy may make their own
  requests under their own policies. Only Jellyflix's behaviour is described here.

Security reports: see [SECURITY.md](SECURITY.md).

## Uninstall

Dashboard > Plugins > Jellyflix > Uninstall, then restart Jellyfin and reload the page. To switch the look off without uninstalling, untick **Enable the skin** in the Advanced tab. If you added the TV import line to the custom CSS (Samsung Tizen), remove it too. User preferences live in `DataPath/jellyflix/users.json`; delete that folder if you want to remove them completely.

## How it works

- A middleware adds one `<link>` and one `<script>` tag to the web client's `index.html` as it is served. The file on disk is not modified.
- `GET /Jellyflix/jellyflix.css` and `GET /Jellyflix/jellyflix.js` serve the embedded assets; URLs carry a content hash, so upgrades bust the browser cache.
- The script only adds classes and a few elements. It never patches the web client's code, and DOM changes are guarded, so an unexpected web client change degrades to the stock look instead of breaking the page.
- `GET`/`POST /Jellyflix/Me` (signed in) reads and saves the user's audio version in `DataPath/jellyflix/users.json` (migrated automatically from the previous location). A thin proxy in front of Jellyfin's media source manager only changes the default audio track (and the matching subtitle); if anything fails, Jellyfin's own choice stays.
- `GET /Jellyflix/Welcome` returns the welcome guide and `POST /Jellyflix/Welcome/Seen` remembers that the user has closed it, in `DataPath/jellyflix/welcome.json`. Both need a signed-in user: the pages are never part of the public settings.
- `GET /Jellyflix/Config` returns display settings to the web client (no secrets). `GET /Jellyflix/BrandLogo` proxies only the configured brand logo. `GET /Jellyflix/LoginBackdrops` serves the opt-in poster wall list. `GET /Jellyflix/Top10` returns TMDb-trending library IDs for signed-in users. `GET /Jellyflix/Upcoming/{seriesId}` returns upcoming and aired-missing episodes (Jellyfin virtual episodes, or TMDb when `TmdbApiKey` is set) for signed-in users. `GET /Jellyflix/Calendar` returns calendar events for a date window (`filter=following|trending|all`, optional `library`) and `GET /Jellyflix/NextEpisodes` returns next upcoming episodes for up to 30 series ids. `GET /Jellyflix/Update/Check` and `POST /Jellyflix/Update/Install` are administrator-only update helpers for the `latest` / `dev` channels.
- `GET /Jellyflix/tv.css` is the same stylesheet rewritten for the TV layout, without the parts that need the script. It is intended for TV apps that ship their own web client (Samsung Tizen). TV apps that load the web client from your server (LG webOS) get the injected script and CSS directly.
- Builds are deterministic and the toolchain is pinned (`global.json`, `package-lock.json`/`npm ci`) so local output matches CI.

## Build and tests

Prerequisites: **.NET SDK 10.0.x** (pinned by `global.json`), **Node.js 24** and npm, **Python 3** for the manifest tests, **Docker** for the visual tests (they start a throwaway Jellyfin 12.4 container), and **ffmpeg** when generating visual test media locally (the visual setup also uses Jellyfin's bundled ffmpeg).

```bash
# Unified build entry point (release build, version checks, tests)
./scripts/build.sh

# .NET build and unit tests
dotnet build Jellyfin.Plugin.Jellyflix.slnx -c Release
dotnet test tests/Jellyfin.Plugin.Jellyflix.Tests -c Release

# JavaScript checks and tests (npm ci installs the pinned dev tooling)
npm ci
node --check src/Jellyfin.Plugin.Jellyflix/Web/jellyflix.js
npm run test:web                 # node --test tests/js/*.test.mjs
npm run lint
npm test                         # JS unit tests + manifest tests

# Manifest script tests alone (Python)
python3 -m unittest discover -s tests -p "test_*.py"

# Visual tests (Docker + Playwright; compares against tests/visual/baseline)
cd tests/visual
npm ci
npm test
```

Visual test setup, baseline updates and troubleshooting: [tests/visual/README.md](tests/visual/README.md).

Releases: push a tag `vX.Y.Z.W` on a commit reachable from `main`. The `Release` workflow builds the ZIP (assembly plus `LICENSE`, `THIRD_PARTY_NOTICES.txt` and `Inter-LICENSE.txt`), verifies build metadata and manifest immutability, publishes the GitHub release (in the optional approval-gated `release` environment) and updates `manifest.json` on the `manifest` branch. Contribution, branch and release rules are in [CONTRIBUTING.md](CONTRIBUTING.md); release notes are in [CHANGELOG.md](CHANGELOG.md).

## Credits and third-party notices

- **StreamFlix for Jellyfin** (https://github.com/streamflix-dev/jellyfin-streamflix), GPLv3: parts of the visual language and modules are adapted from it. Jellyflix itself is distributed under GPL-3.0 (see [LICENSE](LICENSE)).
- **Inter font** by The Inter Project Authors, SIL Open Font License 1.1: bundled in the plugin (`src/Jellyfin.Plugin.Jellyflix/Web/fonts/InterVariable.woff2`); the license is in [src/Jellyfin.Plugin.Jellyflix/Web/fonts/Inter-LICENSE.txt](src/Jellyfin.Plugin.Jellyflix/Web/fonts/Inter-LICENSE.txt) and in the release ZIP as `Inter-LICENSE.txt` (https://github.com/rsms/inter).
- **Jellyfin** (https://jellyfin.org), GPL-2.0: this is a plugin for the Jellyfin media server, not affiliated with or endorsed by the Jellyfin project.
- **The Movie Database (TMDb)** (https://www.themoviedb.org): Top 10 Trending uses the TMDb API; the TMDb logo is in `assets/tmdb-logo.svg` (and `assets/tmdb-logo.png`).

  *This product uses the TMDb API but is not endorsed or certified by TMDb.*
- **YouTube**: optional embedded trailers from `youtube-nocookie.com`, off by default.
- Full third-party notices are in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt), which is included in every release ZIP together with `LICENSE` and `Inter-LICENSE.txt`.

## License

GPL-3.0. Not affiliated with Netflix, Inc., The Movie Database (TMDb) or the Jellyfin project.
