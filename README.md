# Jellyflix

**A Netflix-style skin for the Jellyfin web client, shipped as a server plugin.** Install it once on the server and every browser, plus the official apps that load the web client from the server, gets the new look. Nothing to install on the clients, nothing written to disk: disable the plugin and the stock interface is back at the next page load.

![Home](assets/home.png)

| Hover preview | Top 10 |
|---|---|
| ![Hover preview](assets/preview.png) | ![Top 10](assets/top10.png) |

| Details | My List |
|---|---|
| ![Details](assets/details.png) | ![My List](assets/mylist.png) |

| Library | Sign-in |
|---|---|
| ![Library](assets/library.png) | ![Sign-in](assets/login.png) |

| Player (paused) | Phone |
|---|---|
| ![Player paused](assets/player.png) | ![Phone](assets/phone.png) |

| Settings |
|---|
| ![Settings](assets/settings.png) |

## Features

### Look and navigation
- Netflix layout: top navigation bar (bottom tab bar on phones), dark palette, one accent color (Netflix red by default), bundled Inter font.
- Navigation order: Movies, TV Shows, My List, then any tab added by the Custom Tabs plugin. Collections are left out.
- Branding: your own name or logo in the top-left corner and on the sign-in page.
- Back button in the top bar, edge swipe to go back on phones, logo as the home button.
- Header search that keeps the focus while you type.

### Home
- Billboard with the title logo, Play, More info and My List, optional muted trailer (poster card on phones).
- Full-width poster rows: Continue Watching, New Movies, New TV Shows, Top 10, seasonal row, My List, Because You Watched, Because You Liked, New Episodes, a hand-picked row and genre rows. Tick and order them in the settings.
- **Row arrows like Netflix**: the last poster shown becomes the first one after a click, with an eased glide. Shift+wheel and trackpad scrolling on desktop, free momentum swiping on phones.
- **Top 10**: this week's TMDb trends that are in your library (refreshed every 6 hours), topped up with the most played titles. One line on desktop, giant outlined numerals.
- **Seasonal row**: Christmas in December, Halloween in October, Valentine's Day, Easter and summer, picked from TMDb keywords (two matching keywords or the holiday in the title, so a film with a single Christmas scene stays out).
- **Hand-picked row**: tag movies or series (Edit metadata > Tags) to give them their own row.
- Badges: "Recently added" ribbon, a watched check mark, time left on Continue Watching.

### Hover preview (desktop)
- Hovering a poster opens a card with the backdrop, title logo, year, rating, runtime, "Ends at" time and quality.
- Quick actions: Play / Resume, My List (+, white when in the list), watched (check, white when watched), Remove from Continue Watching, Jellyfin's item menu and More info.
- Opens even when the pointer was already on the poster (after a scroll or a reload).

### My List
- A real list page like Movies and TV Shows: big title with the count, Play All, Shuffle, sort and filter, movies and TV shows under their own headings.

### Libraries
- Movies and TV Shows pages with a clean poster grid, the view menu (Movies, Suggestions, Genres...) as a chevron next to the title, no buttons over the posters (the hover preview has them).

### Details page
- Title logo over the backdrop (localized and original titles hidden when a logo exists), quality chips (4K, HDR, Dolby Vision, Atmos, 5.1, CC), "Ends at" time.
- "Play S1:E4" on series, redesigned episode list with optional spoiler blur.

### Player
- Restyled controls, skip button and next-episode card.
- Quality menu with the resolution next to each bitrate ("1080p · 8 Mbps"), capped at the source resolution.
- Pause screen with the title logo, summary and end time.

### Sign-in page
- Centered dark card over Jellyfin's splash screen (or an optional poster wall).
- Works with password managers, optional external "Forgot password" link.

### Works with other plugins
- **Jellyfin Enhanced (Seerr)**: the Recommendations page fits the skin (no extra title, readable filter pills, no sticky band), and studio, network and genre pages open correctly from a Custom Tabs tab.
- **Custom Tabs**: its tabs are listed in the Jellyflix navigation.

### Made for each user

- **Audio version:** Quebec French, France French or original version, chosen once in the profile menu. The server applies it, so TV and mobile apps follow it too.
- **Thumbs up / down:** likes feed a "Because You Liked" row; a thumbs down keeps a title out of the suggestions. Asked once when a movie or show ends.
- **Watch history** by day, with a check to take a title out or put it back.
- **Are you still watching?** Asked after 3 episodes without input, adjustable or off.

### Phones and TVs
- Phones: stacked details, full-width Play, bottom tab bar, readable Top 10 numerals.
- TV layout (LG webOS app, TV browsers): a ten-foot interface built for the remote. Full-screen billboard, then rows with the focused title's art, logo and summary above them, a top menu with search, libraries, clock and profile, and rows that remember where you were.
- Samsung (Tizen) app: CSS-only build, see [TV apps](#tv-apps-samsung-tizen).
- Honours reduced motion.

### Privacy and permissions
- Optional: stop non-administrators from changing their profile picture (button hidden and upload refused by the server).
- The account list on the sign-in page is hidden by default.

## Compatibility

- Jellyfin **12.4** (target ABI `12.4.0.0`, .NET 10).
- Restyled: the **web client** served by Jellyfin, in browsers and in the official apps that load it from the server (Jellyfin for Android, Jellyfin for iOS, Jellyfin Media Player).
- Partly restyled: TV apps that ship their own copy of the web client (Samsung Tizen), through Jellyfin's custom CSS (see below).
- Not affected: fully native apps (Android TV, Google TV, Swiftfin, Roku...) draw their own interface.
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
2. Extract `Jellyfin.Plugin.Jellyflix.dll` into `<config>/plugins/Jellyflix_<version>/`.
3. Restart Jellyfin.

## TV apps (Samsung Tizen)

These apps run their own copy of the web client, so the plugin script is not injected. They do apply Jellyfin's custom CSS, and the plugin serves a CSS-only build of the skin for them:

1. Dashboard > General (Branding) > **Custom CSS**, add this line (use the address your TV connects to):
   ```css
   @import url("https://your-server.example/Jellyflix/tv.css");
   ```
2. Save and restart the app on the TV.

The build is scoped to the TV layout, so browsers are not affected. It restyles colors, fonts, cards, details pages and the player; the parts built by the script (billboard, streaming rows, Top 10, hover preview) need the script. For title art on the details page, turn on **Settings > Display > Backdrops** on the TV; without it the poster is shown.

## Settings

Dashboard > Plugins > Jellyflix. The page is split into tabs. Changes apply at the next page load (F5), no restart needed.

| Setting | Default | Description |
|---|---|---|
| **Brand** | | |
| Brand name | empty | Text shown top left and on the sign-in page. Empty uses the server name. |
| Brand logo URL | empty | Optional image (https://... or /path) shown instead of the brand name. |
| Logo height (px) | `44` | Height of the logo in the top bar; the sign-in page shows it twice as large. |
| Accent color | `#e50914` | Buttons, progress bars and highlights. |
| Poster size | Medium | Size of the cards in rows and libraries. |
| **Home** | | |
| Billboard | on | Large featured title at the top of the home page. |
| Billboard on phones too | off | Poster-style billboard card on screens 800 px wide or less. |
| Billboard items | Recently added | Where the billboard picks its titles (recently added, random, random not watched yet). |
| Number of billboard items | `8` | How many titles the billboard rotates through. |
| Seconds per billboard item | `9` | Delay before the billboard moves to the next title. |
| Play trailers in the billboard | on | Muted YouTube trailer (youtube-nocookie.com), desktop only, never with reduced motion. |
| Streaming-style rows | on | Replaces the stock home sections with full-width rows. |
| Hide the large library tiles | on | The top menu already lists the libraries. |
| Preview card on hover | on | Desktop only: hovering a card opens the preview with details and quick actions. |
| My List buttons | on | Adds a + button to the billboard and previews. |
| NEW badge duration (days) | `7` | Titles added in the last N days get a ribbon. 0 turns it off. |
| Dot on unwatched titles | off | Small accent dot on movies and episodes not watched yet. |
| **Rows** | | |
| Row list | all on | Tick the rows to show and set their order with the arrows: Continue Watching, New Movies / New TV Shows, Top 10, Seasonal row, My List, Because You Watched, Because You Liked, New Episodes, Hand-picked row, Genre rows. |
| Top 10 source | Trending | Trending: this week's TMDb trends found in the library, topped up with the most played titles (uses Jellyfin's built-in TMDb access, nothing to configure). Local: most played titles. |
| Number of genre rows | `3` | How many genre rows to show. |
| Hand-picked row tag | `jellyflix-featured` | Tag movies or series with this (Edit metadata > Tags) to show them in a row. Empty hides the row. |
| Hand-picked row title | empty | Empty uses "Staff Picks" in the user's language. |
| **Details** | | |
| Redesigned episode list | on | Thumbnails, runtimes and summaries on series and season pages. |
| Blur unwatched episode thumbnails | off | Revealed on hover or focus. |
| Blur unwatched episode summaries too | off | Only applies when thumbnail blur is on. |
| **Player** | | |
| Restyled player controls | on | Seek bar, buttons, skip intro and the next-episode card. |
| Pause screen | on | Shows the title, summary and end time after the video has been paused for a while. |
| Pause screen delay (seconds) | `10` | How long the video stays paused before the pause screen appears. |
| Default audio version | Automatic | Quebec French (VFQ), France French (VFF) or original version for users who have not chosen one. Each user can change theirs in the profile menu. |
| **Sign-in** | | |
| Background | Jellyfin default | Jellyfin's splash screen, a plain background, or a poster wall (random posters, ratings above 13 skipped). |
| Forgot password link | empty | Optional https:// page (for example an LDAP self-service portal). Empty keeps Jellyfin's own reset flow. |
| Show account tiles (Who's watching) | off | Off: always ask for username and password. On: users not hidden from the login screen appear as tiles. |
| Hide the profile picture change button | off | Hides the picture buttons on the profile page and makes the server refuse uploads from non-administrators. |
| **Advanced** | | |
| Enable the skin | on | Turn off to get the stock web client back without uninstalling. |
| Search in the header | on | Search icon in the top bar that opens a search field. |

## Privacy

- **Account list hidden by default**: the sign-in page always asks for a username and password unless account tiles are enabled.
- **Poster wall off by default**: it shows random posters to visitors who are not signed in, so it is opt-in.
- `GET /Jellyflix/Config` and `GET /Jellyflix/tv.css` are anonymous because the sign-in page and TV apps need them; they only contain display settings and styles, never a secret.
- `GET /Jellyflix/Top10` requires a signed-in user. The server asks TMDb for its weekly trends (with Jellyfin's own TMDb key) at most every 6 hours; browsers never contact TMDb.
- Trailers load from `youtube-nocookie.com` on desktop browsers only, and can be turned off.

## Uninstall

Dashboard > Plugins > Jellyflix > Uninstall, then restart Jellyfin and reload the page. To switch the look off without uninstalling, untick **Enable the skin** in the Advanced tab. If you added the TV import line to the custom CSS, remove it too.

## How it works

- A middleware adds one `<link>` and one `<script>` tag to the web client's `index.html` as it is served. The file on disk is not modified.
- `GET /Jellyflix/jellyflix.css` and `GET /Jellyflix/jellyflix.js` serve the embedded assets; URLs carry a content hash, so upgrades bust the browser cache.
- The script only adds classes and a few elements. It never patches the web client's code, so an unexpected web client change degrades to the stock look instead of breaking the page.
- `GET` / `POST /Jellyflix/Me` (signed in) reads and saves the user's audio version, kept in `users.json` in the plugin's data folder. A thin proxy in front of Jellyfin's media source manager only changes the default audio track (and the matching subtitle); if anything fails, Jellyfin's own choice stays.
- `GET /Jellyflix/tv.css` is the same stylesheet rewritten for the TV layout, without the parts that need the script.

## Build

```bash
dotnet build src/Jellyfin.Plugin.Jellyflix -c Release -o out
dotnet test tests/Jellyfin.Plugin.Jellyflix.Tests
```

Releases: push a tag `vX.Y.Z.W`. The `Release` workflow builds the zip, publishes the GitHub release and updates `manifest.json` on the `manifest` branch. See [CHANGELOG.md](CHANGELOG.md).

## Credits

Parts of the visual design are adapted from StreamFlix for Jellyfin (https://github.com/streamflix-dev/jellyfin-streamflix), GPLv3.

## License

GPL-3.0. Not affiliated with Netflix, Inc. or the Jellyfin project.
