<img src="assets/icon.svg" alt="" width="96" height="96">

# Jellyflix

**English** | [Français](README.fr.md)

**A Netflix-style skin for Jellyfin, shipped as a server plugin.** Install it once on the server: browsers and the apps that load the web client from it get the new look, on computers, phones and TVs. Nothing to install on the devices. Turn it off and the stock interface is back at the next page load.

**[Install](#install)** · **[TVs](#tv-apps-samsung-tizen)** · **[Settings](#settings)** · **[Privacy](#privacy)** · **[Changelog](CHANGELOG.md)**

Requires **Jellyfin 12.4 or later**. Not affiliated with Netflix, Inc., The Movie Database (TMDb) or the Jellyfin project.

![Home](assets/screens/home.webp)

| Hover preview | Top 10 |
|---|---|
| ![Hover preview](assets/screens/preview.webp) | ![Top 10](assets/screens/top10.webp) |

| Movie page | Series page |
|---|---|
| ![Movie page](assets/screens/details.webp) | ![Series page](assets/screens/episodes.webp) |

| Library | My List |
|---|---|
| ![Library](assets/screens/library.webp) | ![My List](assets/screens/mylist.webp) |

| Player | Sign-in |
|---|---|
| ![Player](assets/screens/player.webp) | ![Sign-in](assets/screens/login.webp) |

| TV (LG, TV browsers) | TV (Samsung app) |
|---|---|
| ![TV interface](assets/screens/tv.webp) | ![Samsung app](assets/screens/tv-samsung.webp) |

| Phone |
|---|
| ![Phone: home, movie page and library](assets/screens/phone.webp) |

| Settings |
|---|
| ![Settings](assets/screens/settings.webp) |

## New in 1.5

- **Samsung TVs:** every screen is redrawn, with title art on the title pages. Users have nothing to set on their TV.
- **Continue Watching** also shows the next episode of each series you have started.
- **Back arrow:** returns to the page you came from, where you left it.
- **Player:** the end time is next to the volume, and there is only one pause screen when Jellyfin Enhanced is installed.
- **Phones:** many fixes in search, My List, Seerr pages, title pages and the player.

Everything else is in the [changelog](CHANGELOG.md).

## Features

### Home
- **Billboard** with the title logo, Play, More info and My List. Muted trailers are optional. It holds still while the mouse or the keyboard focus is on it.
- **Rows:** Continue Watching, My Requests, New Movies, New TV Shows, Top 10, Coming Soon, My List, Because You Watched, Because You Liked, New Episodes, a seasonal row (Christmas, Halloween...), a hand-picked row and genres. Each one can be turned off or moved.
- **Extra rows,** off by default: 4K & HDR, Dolby Vision, Hidden Gems, Short & Sweet, Returning Shows, New This Month, Critically Acclaimed, Trending This Week.
- **Top 10** from TMDb trends found in your library, or from the most played titles on your server. Trends need a TMDb API key.
- **Hover preview** on computers: art, rating, runtime, end time and quality, with Play, My List, watched and remove buttons.

### Movies and series
- Title logo over the art, quality badges (4K, HDR, Dolby Vision, Atmos...), end time, and a version picker when a title has several files.
- Redesigned episode list with watched toggles. Pictures and summaries of unwatched episodes can be blurred.
- **Upcoming and missing episodes** are shown with their air date. With Jellyfin Enhanced and Seerr, a **Request** button asks for the missing season.
- **My List is Jellyfin's Favorites list,** so it follows you on every Jellyfin app.

### Player
- One settings menu for quality, audio and subtitles, with one entry per resolution.
- Full-screen **Playing Next**, skip button, and a pause screen with the logo, summary and end time.
- **Unstable connection:** after repeated stalls in automatic quality, the player lowers the bitrate and offers to restore it. It never overrides a quality you picked yourself.
- **Are you still watching?** after 3 episodes without input, adjustable or off.

### For each user
- **Audio version:** Quebec French (VFQ), France French (VFF) or original version, chosen once and applied on every device. The server can set a default.
- **Calendar** of the week: episodes of every series in the library, what Radarr and Sonarr are waiting for, and Seerr requests (through Jellyfin Enhanced). Without Radarr or Sonarr, TMDb's releases take their place and need an API key.
- **Thumbs up and down,** watch history, and **Refine my recommendations** to pick titles you like.
- **Welcome guide:** pages you write yourself, shown once to each user. Off by default.

### Phones and TVs
- **Phones:** bottom tab bar, swipe back, full-width Play button and stacked title pages.
- **TVs:** a menu and rows made for the remote. What each TV can show depends on its app:

| Device | What you get |
|---|---|
| LG (webOS app), TV browsers | The full Jellyflix TV interface, automatically |
| Samsung (Tizen app) | The Jellyflix look, with [one line of custom CSS](#tv-apps-samsung-tizen) |
| Android TV, Google TV, Fire TV, Apple TV, Roku | Nothing: these apps draw their own interface |

### For the administrator
- Your own name, logo and accent colour, and an optional poster wall on the sign-in page.
- Settings page in the dashboard, applied at the next page load, with updates from the same page.
- Optional: stop users from changing their profile picture.
- No analytics or tracking. See [Privacy](#privacy).

### With other plugins
- **Jellyfin Enhanced (Seerr):** the Recommendations page and its studio, network and genre pages fit the skin and load in the background.
- **Custom Tabs:** its tabs are in the Jellyflix menu.
- Found a conflict? [Report it](https://github.com/Sloodmx/jellyfin-plugin-jellyflix/issues) with your list of plugins.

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

Nothing is downloaded or installed automatically. The `dev` channel points to the rolling `dev-latest` pre-release built from the `dev` branch (shown as `v1.5.0.0-dev`, while a stable release is `v1.5.0.0`; Jellyfin's own plugin page only shows the number. The updater compares the DLL fingerprint). Before replacing files, the plugin saves a ZIP backup of the current plugin folder in `<DataPath>/jellyflix/backups/`. The plugin folder must be writable by Jellyfin; Docker users may need to fix ownership if the button reports a write error.

## TV apps (Samsung Tizen)

The Samsung Tizen app ships its own copy of the web client, so the plugin script cannot be injected into it. It does apply Jellyfin's custom CSS, and the plugin serves a CSS-only build of the skin for that case. (The **LG webOS app loads the web client from your server**, so it receives the script automatically and does **not** need this import. The same applies to any TV app or browser that loads your server's web client.)

1. Dashboard > Branding (General on older versions) > **Custom CSS**, add this line (use the address your TV connects to):
   ```css
   @import url("https://your-server.example/Jellyflix/tv.css");
   ```
2. Save and restart the app on the TV.

Use this import only for TV apps that **cannot load the web client from your server** and therefore cannot receive the injected script. The build is scoped to the TV layout, so browsers are not affected. It restyles colours, fonts, cards, details pages and the player; the parts built by the script (billboard, streaming rows, Top 10, hover preview) need the script. It also works with **Enable the skin** turned off.

Title art on the details pages shows by itself, with nothing to set on the TV, once a user has signed in from the same IP address in the last 30 days. After the very first sign-in, or when the IP address changes, close and reopen the app. A title added while the app is open gets its art at the next start. Behind a reverse proxy, set Jellyfin's **Known proxies** first: otherwise every visitor seems to have the same address and would receive the art. **Title art in TV apps** in the TV tab turns it off (see [Privacy](#privacy)).

To put your own logo at the top left of the TV, set **TV logo URL** in the same tab. Other TV settings are there too, with the import line ready to copy.

## Settings

Dashboard > Plugins > Jellyflix. The page is split into tabs (Brand, Home, Rows, Details, Player, Sign-in, Guide, TV, Advanced). Changes apply at the next page load (F5), no restart needed.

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
| Row list | all on | Tick each row on/off and set its order with the arrows: Continue Watching (`RowContinue`), My Requests (`RowRequests`), New Movies / New TV Shows (`RowLatest`), Top 10, Seasonal row, My List, Because You Watched, Because You Liked, New Episodes, Hand-picked row (`RowFeatured`), Coming Soon (`RowComing`), Genre rows. Turning Continue Watching off hides the row without touching Jellyfin's resume data. My Requests shows each user their own Seerr requests, how far they are and the time left. It needs Jellyfin Enhanced linked to Seerr, and only appears when there is something to show. |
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
| **TV** | | |
| TV logo URL (`TvLogoUrl`) | empty | Optional image (https://... or /path) shown top left on TVs, square or wide. Empty uses the brand logo, or Jellyfin's own when there is none. |
| Series poster for new episodes (`TvSeriesPosters`) | on | In the recently added rows, a single new episode shows the poster of its series instead of its own picture. |
| Jellyflix rows on Samsung TVs (`TvRows`) | on | Adds the rows turned on in the Rows tab to the Home of the Samsung app, in the same order: Top 10, holidays, My List, Because You Watched, Because You Liked, new episodes, Staff Picks, coming this week and genres. Each user only sees titles they have access to. Needs the import line in the custom CSS, and the recently added section on the user's Home (there by default). The extra row recipes stay on computers and phones. |
| Upcoming episodes on Samsung TVs (`TvUpcoming`) | on | Lists the episodes that have not aired yet in the season page of the Samsung app, with their air date. The dates come from Jellyfin, and from TMDb when an API key is set. |
| Requests on TVs, experimental (`TvRequests`) | **off** | Adds a Requests section to the TV apps, with titles from the Seerr server set in Jellyfin Enhanced. In the Samsung app, the search also finds titles that are not in the library. The **Request** button of a title (the heart in apps that draw their own interface) requests it as that user (a series with all its seasons). The page of a title shows its summary, length, rating, genres and cast, and how far its request is, with the time left during a download (from Radarr or Sonarr, through Seerr). My Requests lists what the user asked for, in the section and on Home in the Samsung app. Users with a parental limit do not see it. After an update of the plugin, close the Samsung app completely and open it again to get what is new. The server downloads the posters, backdrops and photos from TMDb (`image.tmdb.org`). |
| Languages of the Trending list (`TvTrendingLanguages`) | all | Original languages of the titles in the Trending list of the Requests section. Nothing ticked lists every language. The other lists and the search are not filtered. |
| Title art in TV apps (`TvArt`) | on | For TVs using the `tv.css` import line: art on the details pages. Only sent to IP addresses a user has signed in from - see [Privacy](#privacy). |
| **Advanced** | | |
| Enable the skin | on | Turn off to get the stock web client back without uninstalling. |
| Search in the header | on | Search icon in the top bar that opens a search field. |
| Update channel (`UpdateChannel`) | `latest` | `latest`: stable GitHub releases. `dev`: rolling build from the `dev` branch (`dev-latest`). Only used by the **Check for updates** / **Install update** buttons below it; never updates automatically. |

**TMDb API key (`TmdbApiKey`):** optional TMDb API v3 key used **server-side** for the Trending Top 10 source, the Trending This Week recipe, the calendar and next-episode lookups, and for fetching upcoming or missing episodes of a series when Jellyfin lacks virtual placeholders. It also finds the description of Seerr cards that have none. It is kept on the server, never sent to browsers and never included in `/Jellyflix/Config`. Needed for Top 10 Trending and the direct TMDb lookups; without it (or if the key is rejected) Top 10 falls back to local most-played titles and the episode list/calendar/next-episode badges simply show what Jellyfin already knows.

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
- **Brand logo proxy (server-side).** When `BrandLogoUrl` or `TvLogoUrl` is an absolute
  `http(s)` address, the browser does not fetch it directly: the plugin's server
  fetches only that configured URL (`GET /Jellyflix/BrandLogo` or `GET /Jellyflix/TvLogo`), checks it is an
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
- **Descriptions of Seerr cards (server-side).** When a signed-in user opens a
  Seerr card (Jellyfin Enhanced) that has no description and Seerr has none
  either, your Jellyflix server asks TMDb for it (`GET /Jellyflix/Overview/{type}/{id}`)
  with the same API key. TMDb gets the title's number, not who asked. The answer is
  kept for up to 6 hours. Without a key, TMDb is not asked.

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
  `/Jellyflix/BrandLogo` and `/Jellyflix/TvLogo` (configured logos only) and `/Jellyflix/LoginBackdrops`
  (empty unless the poster wall is enabled).
- **TV title art** (`TvArt`, on by default): a stylesheet request carries no account, so `/Jellyflix/tv.css` lists title ids (movies, series and collections those users may see) only for IP addresses a user has signed in from in the last 30 days; anyone else gets the style alone. A TV may use the server's local address for the app and its public one for the stylesheet. So when the Samsung app asks for the custom CSS, the server adds a signed code to the `tv.css` address in its answer; the CSS you saved does not change. The code stands for the address the TV asked from, does not show it, works for 7 to 14 days and gives nothing if no user has signed in from there. Someone on the same network as a user, or who gets hold of that code, can therefore read that list. The addresses and user ids are kept in `DataPath/jellyflix/addresses.json` on the server and deleted when the option is turned off. The key that signs the codes is in `tv.key`, in the same folder.
- **Signed-in endpoints:** `GET /Jellyflix/Top10`, `GET /Jellyflix/Upcoming/{seriesId}`, `GET /Jellyflix/Calendar`, `GET /Jellyflix/Requests`, `GET /Jellyflix/NextEpisodes` and `GET /Jellyflix/Overview/{type}/{id}` require a signed-in user; the browser then loads the matched library items with that user's Jellyfin token, so Jellyfin's own permissions apply. `GET`/`POST /Jellyflix/Me` requires a signed-in user and only reads/updates that user's own audio-version choice. `GET /Jellyflix/Update/Check` and `POST /Jellyflix/Update/Install` additionally require a Jellyfin administrator.
- **Buffering quality limit:** stored only in the browser's `localStorage` (`jellyflix-buffer-limit-v1`) with the user id, target bitrate, previous bitrate, network type (local or remote) and a 2-hour expiry; no personal data or tokens. While it applies, Jellyfin's own saved quality setting in this browser holds the limited bitrate; it goes back to automatic when the limit is restored or expires.
- **My Requests row:** the browser's `localStorage` (`jellyflix-requests-` and the user id) only remembers that the row was there last time, to keep its place while it loads.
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
- `GET /Jellyflix/Config` returns display settings to the web client (no secrets). `GET /Jellyflix/BrandLogo` and `GET /Jellyflix/TvLogo` proxy only the configured logos. `GET /Jellyflix/LoginBackdrops` serves the opt-in poster wall list. `GET /Jellyflix/Top10` returns TMDb-trending library IDs for signed-in users. `GET /Jellyflix/Upcoming/{seriesId}` returns upcoming and aired-missing episodes (Jellyfin virtual episodes, or TMDb when `TmdbApiKey` is set) for signed-in users. `GET /Jellyflix/Calendar` returns calendar events for a date window (`filter=following|trending|all`, optional `library`) and `GET /Jellyflix/NextEpisodes` returns next upcoming episodes for up to 30 series ids. `GET /Jellyflix/Overview/{type}/{id}` returns the TMDb description of a movie, series or collection to signed-in users. `GET /Jellyflix/Update/Check` and `POST /Jellyflix/Update/Install` are administrator-only update helpers for the `latest` / `dev` channels.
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
