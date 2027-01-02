# Changelog

All notable changes to Jellyflix. Versions follow the Jellyfin plugin format `X.Y.Z.W`.

## [1.6.0.2] - 2027-01-02

### Fixed
- Seerr cards, with a mouse: the summary and its shade fade in and out instead of popping up while the poster was still growing, and the Movie or Series badge stays bright.

## [1.6.0.1] - 2027-01-02

### Added
- TV apps: the administrator chooses the languages of the Trending list of the Requests section, in the TV tab (`TvTrendingLanguages`). Every language by default.

### Changed
- Coming Soon row: it shows every episode of the series in the library that airs in the next 7 days, the same for everyone. It only had the series each user followed. Users still see only the libraries they have access to.
- Computers and phones: the search and the plain lists hardly use the processor when nobody touches the page. A light moved on every picture that was not loaded yet, also out of the screen.
- Samsung and LG apps: moving around with the remote is much smoother. A light moved on every picture that was not loaded yet, also out of the screen, and kept the TV busy with nobody touching it. The blurred previews, which stayed on a layer of their own behind each picture, are no longer sent.
- Samsung and LG apps: the pictures of the cards are about half the size.
- Samsung app: Home no longer waits for Seerr or for a slow source of similar titles. It shows what it knew last time, and looks for news in the background.
- TV apps: the lists of the Requests section are prepared in advance, so the first visit is as fast as the next ones.

### Fixed
- LG app on TVs from 2022 and 2023, and older Android phones: Home showed Jellyfin's own rows on top of the Jellyflix ones, title pages had the audio and subtitle lists twice, and the sign-in labels sat on the text.
- LG app on TVs from 2021: Jellyflix did not start at all.
- LG app: the last episode of a season is no longer cut by the bottom of the screen, the remote no longer stops on a hidden link, the player menus let the picture through, the text of the season page is larger, and an episode without art shows its own picture.
- Phones held sideways: title pages show the title and the buttons, not only the art. My List opens at the top. The player settings no longer go under the notch.
- Small phones: the next page button, the dates of the calendar and the values of the player settings fit on the screen.
- Computers: the preview of a card closes when the card is gone or when a selection starts. Posters of the libraries and of the search line up with the logo. Firefox comes back to the exact place in a list. Long titles are no longer hyphenated.
- iPhone: in the player, the back arrow no longer sits on the title, and the buttons use the whole width. The room for the notch was counted twice.
- Samsung app: seasons and episodes of a series with a logo have their art again. Without any art, the picture of the episode fades into the page instead of being a small cropped card.
- Series page and Samsung season page: a series sorted by year (Season 2024, Season 2025) no longer lists seasons numbered another way by TMDb (Season 49, 50, 51).
- Samsung app: in the Top 10, each poster sits on its number, and covers half of the zero of 10. The numbers are drawn instead of written with the font of the TV, which showed extra lines inside the 6.
- Samsung app: the large empty space under the last row of the libraries and of the Requests section is gone.

## [1.6.0.0] - 2027-01-01

### Added
- Home, on computers and phones: a My Requests row with what each user asked for in Seerr, how far it is (waiting for approval, searching, release date, download progress) and the time left before it can be watched. Needs Jellyfin Enhanced. Can be turned off or moved in the Rows tab (`RowRequests`).
- TV apps, experimental: a Requests section with titles from Seerr (through Jellyfin Enhanced). A Request button on each title, and the search of the Samsung app also finds titles that are not in the library. The section opens on the trending titles, and has a My Requests list. The page of a title shows its summary, length, rating, genres, cast, titles alike and how far its request is. Off by default, in the TV tab (`TvRequests`).
- Samsung app: the season page lists the episodes that have not aired yet, with their air date. Can be turned off in the TV tab (`TvUpcoming`).
- Samsung app: Home shows the Jellyflix rows: Top 10 with its big numbers, holidays, My Requests, My List, Because You Watched, new episodes, coming this week and genres. They follow the Rows tab (which rows, their order), and can be turned off in the TV tab (`TvRows`).

### Changed
- Samsung and LG apps: the search is much faster on large libraries. The app asked for up to 800 titles at each pause in the typing and drew them all; it now gets the best matches of each kind, so movies are no longer hidden behind hundreds of episodes. Seerr has two seconds to answer before the library is shown without it.
- Samsung app: what needs the new stylesheet waits until the app is started again after an update. A TV that kept the app asleep showed broken rows.
- Samsung app on 2018 and 2019 TVs: the header, the art and the margins of the title pages are in their place.

## [1.5.0.3] - 2026-12-31

### Changed
- Samsung TVs: Home has a plain background, with the libraries and rows at the top. Title art stays on the movie and series pages.

## [1.5.0.2] - 2026-12-31

### Added
- Settings: a TV tab with everything about TVs, including the import line for the Samsung app with a copy button.
- TVs: a logo of your own at the top left, square or wide (`TvLogoUrl`). Empty, TVs use the brand logo, or Jellyfin's when there is none.
- Samsung and LG apps: in the recently added rows, a lone new episode shows the poster of its series instead of a crop of its own picture. Can be turned off in the TV tab.

### Changed
- Seerr cards of a title without any description show the poster and the request button instead of "No information available".

### Fixed
- Samsung apps built with Jellyfin's 10.11 client: cast, similar titles and the other rows of the details pages started in the middle of the screen. Colours and labels that stayed stock on that client now match.
- Samsung: title art was missing when the TV reaches the server by its local address and `tv.css` by the public one.
- Older Samsung TVs: spacing and positions that their browser did not understand.
- Seerr cards: titles described only in English still had no description when Seerr itself is set to another language. With a TMDb API key, Jellyflix now looks it up in the user's language, then English, then the original language.

## [1.5.0.1] - 2026-12-31

### Changed
- Search: the Seerr logo Jellyfin Enhanced puts in the search field is hidden, and the cross that clears the text takes its place. Seerr results are still listed.

### Fixed
- Seerr cards: a title could say "No information available" in one row and show its description in another. The description now comes from the title itself when the list has none.
- Phones, search: the names of the last suggested titles are no longer hidden by the bottom bar.
- Home and libraries on computers and phones: with Jellyfin's Backdrops setting on, film art no longer shows behind the rows.

## [1.5.0.0] - 2026-12-31

### Added
- Player: the controls show when the movie or episode ends, next to the volume.
- TV apps using only `tv.css` (Samsung): title art on Home and the details pages without turning on Backdrops on each TV. Only sent to IP addresses a user has signed in from in the last 30 days, and can be turned off in the Advanced tab. Behind a reverse proxy, Jellyfin's Known proxies must be set.

### Changed
- Continue Watching: also shows the next episode of each series you have started, sorted with the titles in progress by last watched. The row used to disappear as soon as the current episode was finished. A series that was only opened, with no episode watched, stays out. The title no longer has the user's name, and with a mouse the remove button is only in the hover card.
- TV apps using only `tv.css`: every screen is redrawn. Details fill the screen, with the title, summary, buttons and audio/subtitle choices at the lower left and the first row in sight. Home rows slide over the art instead of sharing the screen with it, grids have a plain background, and header, rows, search and player share the same margins.
- Home: the pause button of the billboard is gone. It already stops while the mouse or the keyboard focus is on it.

### Fixed
- `tv.css`: no more dark frame and double ring around the pictures, posters in collections have the normal size, the header photo matches the other buttons, less empty space under Home and above titles, watched and favorite no longer look like the focused button, and larger text, menus and settings.
- `tv.css` is no longer empty when the skin is turned off.
- Pause screen: the year, rating and length no longer touch the title's logo.
- `tv.css`: the focused Play button no longer covers the button next to it, and opening a title no longer scrolls its name out of the screen.
- Person, genre and studio pages: the posters Jellyfin Enhanced adds ("More with ...") all have the same size again.
- Player: the star of Jellyfin Enhanced's rating turned into a stray letter when the browser translated the page.
- Phones, search: tapping a Seerr poster no longer reopens the keyboard and jumps back to the top.
- Phones, Seerr pages (Netflix, a studio, a genre): the title sits right under the top bar, posters have the same size as in the libraries, the year and rating are no longer cut, and the sort menu stays on screen.
- Phones, My List: the card menu is a plain icon next to the year instead of a dark disc over the poster.
- Back arrow: returns to the page you came from, at the same scroll position (search, My List, libraries, titles, Seerr pages). It often went to Home.
- Home and Seerr recommendations open at the top from the logo, a tab or a link. Only Back restores the position.
- Home: the time left on Continue Watching posters and the bottom of letters like g in the billboard title are no longer cut. The search box closes when you go back to Home.
- Phones, Continue Watching: the remove button stays visible on the next poster after a removal.
- Title pages: a film added to My List from its second version is no longer lost, and the Version and Video menus look like the Audio and Subtitles ones. A long name no longer pushes the page off the screen.
- Title pages: requesting a missing episode shows its whole season as requested, and the episodes of a season marked as watched also show as watched on their own page.
- Title pages: long titles are aligned to the left on phones, the season title lines up with the rest, and the picture fades out on tablets and phones held sideways.
- Phones: the My List button no longer disappears from title pages after a playback.
- My List: same title position and size as Movies, buttons on one row on phones, and a removed title is gone when you come back to the list.
- Phones, TV Shows: the Episodes view shows the name and number of each episode.
- Search: tapping a recent search also shows the Seerr results, the clear button is no longer under the Seerr icon on phones, and "Explore titles related to" lines up with the page.
- Phones: the play button of a poster is no longer hidden behind the "Recently Added" ribbon.
- Seerr pages: plain background all the way down, readable summary on a tapped poster, title, year and rating lined up, and long titles end with "...".
- Player: subtitles stay white and clear of the controls, the Quality menu opens next to its button, long audio names keep their beginning, and the phone controls stay on one row.
- Phones: the avatar is centered in the profile menu and keeps its color on the settings page.
- Player: only one pause screen when Jellyfin Enhanced is installed. Its own is put away while the Jellyflix one is on.
- Plugin links (Seerr recommendations) stay in the header on every page, also after a reload, and open from any page.
- The New Collection and New Playlist buttons, and the plugin links on phones, are no longer white on white.
- Desktop: the hover preview no longer opens during a multi-selection, where a click opened the title instead of ticking it.
- Phones: genre, studio and person pages show three posters per row, like the libraries.
- TV: the title of a season page is no longer under the header.

## [1.4.0.8] - 2026-12-28

### Added
- Welcome guide: pages you write in the settings (Guide tab), shown in a pop-up the first time each user reaches Home, once per user and not per device. Each page has a title, a text, an optional image and up to two buttons. Pages can be ticked, reordered and previewed, and ready-made ones cover the phone app and requests. Users can open the guide again from the profile menu. Off by default.
- Calendar: movies (cinema and digital releases) and popular scripted series announced by TMDb for the week (little-known titles, game shows and children's programmes are left out), even when they are not on the server yet. Those are outlined, and open their request page when Jellyfin Enhanced/Seerr is installed, else their TMDb page. A My requests filter shows what the user asked for in Seerr (needs Jellyfin Enhanced), and movie libraries are in the library selector. Needs a TMDb API key; accounts with parental controls only see titles from the library.
- Calendar: what Radarr and Sonarr are waiting for, with their dates and a check mark once downloaded, when they are set up in Jellyfin Enhanced. TMDb's popular releases are then left out.

### Changed
- Calendar: opens on All. The Following and Trending filters are gone. Several episodes of a season on the same day share one card.

### Fixed
- Calendar: All only looked up a dozen favourite or in-progress series on TMDb. It now covers every series in the library that has not ended, and fills in by itself while TMDb is being read.
- Calendar and Coming Soon: a series you are up to date with counts as followed, not only one with an unfinished episode.

## [1.4.0.7] - 2026-12-28

### Changed
- New logo: a red jellyfish with a play button. The plugin card in the dashboard has its own 16:9 picture, so the logo is no longer cropped.

### Fixed
- Plugin card: after an update from the Jellyflix settings page, the card could keep the picture of the previous version or lose it.

## [1.4.0.6] - 2026-12-28

### Changed
- Seerr Recommendations (Jellyfin Enhanced tab or Custom Tabs): the lists and first posters load in the background once the home page is idle, so the tab opens at once instead of waiting for Seerr. Off on TV and with the browser's data saver.

## [1.4.0.5] - 2026-12-28

### Changed
- Player: audio and subtitles moved from the control bar to the settings menu, with the current track next to each. The repeat mode is gone from that menu.
- Player on phones: rewind, play and fast-forward are large buttons in the middle of the picture, and the next episode button has its name.
- Quality menu: one entry per resolution (1080p, 720p, 480p) instead of several bitrates for the same one. Each picks the highest bitrate of that resolution.
- Player: turning the volume up or down with a mouse or keyboard no longer opens a volume box over the picture.

### Removed
- Player: the chapter list and the previous and next chapter buttons. The chapter marks on the seek bar stay.

### Fixed
- Quality menu: the option in use shows the resolution actually playing. A 1080p film with a low bitrate was listed as 720p. The other entries are estimated with the scale of the Jellyfin 12.4 server.

## [1.4.0.4] - 2026-12-27

### Changed
- Plugin updates: dev builds are now named with a `-dev` suffix (`v1.4.0.3-dev`), stable releases keep the plain number (`v1.4.0.3`).
- Playing Next: the **Cancel** button is now called **Watch credits**. It never stopped the next episode, it only closes the screen.
- Buffering-aware quality now reaches Jellyfin 12.4's real playback manager. It had silently done nothing there. It stays off for accounts without the video transcoding right and puts the previous bitrate setting back when the limit ends.
- "Not interested" reads every title that is not liked while the panel is open, because Jellyfin has no filter for real dislikes.
- Touch screens 1000 px wide or less no longer show the player volume slider.
- Player: the favorite heart is gone from the video controls, on desktop, phones and TV.
- My List buttons keep their **+** once a title is in the list and fill with white, instead of turning into a check in the hover preview and similar titles.

### Fixed
- Settings: Save stays blocked until the settings are loaded, with an error and **Retry** at the top. Saving after a failed load used to replace every setting with blanks and turn the skin off. Out-of-range numbers are refused with a message, field errors are red, unsaved changes are flagged, a double click saves once, row arrows keep the keyboard focus and options without effect are greyed out.
- Home: the progress of a started title no longer covers the billboard in a red block that also blocked Resume. Rows that fail to load are retried, an empty home says so instead of staying black, **See all** in Coming Soon reacts to the mouse, the billboard stays clear of the first row and keeps its pause, and badges no longer overlap.
- Header: one line between 801 and 1100 px with many libraries, and the first click on the avatar no longer closes the menu that hovering just opened.
- Hover preview: keyboard users can tab from card to card without being trapped; long titles and French buttons fit.
- Hover preview: no more thin line under the title when the display is scaled (110, 125 or 150 %).
- Lists such as a genre page: the poster grid is centred again, and posters no longer show the watched, favorite and menu buttons after a click; the hover preview has them.
- Series and details: changing season no longer throws the page to its end, air dates are right west of UTC, the highlighted episode is the one Play launches, a slow Upcoming request no longer holds back the list, and pickers stay on screen and answer the arrow keys.
- My List and libraries: empty states, a correct title count, one progress colour, and old `#/home?tab=1` links work on a cold start.
- Player: all buttons fit on portrait tablets, Playing Next closes when seeking back and no longer loses the remote focus, subtitles are hidden behind the pause screen, the pause screen returns after a menu, the title shows on phones, and menus are readable.
- Profile panels: "Not interested" lists only titles with a thumbs down (it listed the whole library), the calendar opens on today with a compact opaque toolbar on phones, and focus returns to the avatar on close.
- Sign-in: the poster wall works with the library ID shown by Jellyfin, "Who's watching?" can be reached entirely with many accounts, and the password form, tiles, logo and focus rings are fixed.
- Phones: tapping outside the profile sheet no longer opens the title below it, more 44 px touch targets, and landscape content clears the notch.
- Phones: the next-episode date is back at the top left of the poster, clear of the episode count and of the title.
- Search: the Jellyfin Enhanced **Discover on Seerr** row no longer disappears just after it shows. Jellyfin replaced the results the row had been added to, and dropped it with them.
- Phones: tabs added by other plugins, such as a Custom Tabs **Recommendations** page, are back. The web client moves them to a drawer below 900 px, where Jellyflix did not look. The Seerr page and its request dialog also fit phones.
- Phones: the watched buttons on episodes, next to the season picker and in Watch history are small dark discs instead of large white ones, with the same touch area. Active buttons on title pages follow the same quiet style, except My List, which fills with white.
- Genre, studio and person pages: posters fill the whole line on desktop instead of the left half.
- Title pages: the thumbs up and down buttons no longer grow when clicked, like the other buttons.
- Cards: the white hover and keyboard focus ring is no longer cut off on episodes, cast and other rows.
- TV: the remote works on an empty home, the menu keeps the focused entry, clock and profile on screen with many libraries, library tabs stay out of the main menu, fast scrolling stops on a visible card, text scales on 4K screens, and long summaries open in full. The CSS-only `tv.css` shows a clear focus in the player.
- French, German and Spanish: missing translations for air dates and unknown episode titles.

### Tests
- The visual suite checks these regressions by measuring the page, and tests the buffering limit with the real playback manager instead of a fake one.

## [1.4.0.3] - 2026-12-27

### Changed
- Compatibility: raised `targetAbi` from `12.0.0.0` to `12.4.0.0`, matching the Jellyfin 12.4 NuGet packages the plugin is compiled against and the Jellyfin 12.4 visual test server. Jellyfin 12.4+ is now required (see `build.yaml`); version checks enforce that `targetAbi` matches the Jellyfin.Controller/Jellyfin.Model package versions.
- Phone navigation surfaces plugin pages such as Jellyfin Enhanced Recommendations through the top navigation and library chips; chips remain available on plugin and native Home tabs.
- Refreshed visual regression baselines for the updated desktop, phone and TV layouts.

### Fixed
- Backend and security: plugin updates validate a dedicated plugin folder before deleting anything, avoid overwriting a loaded DLL in place on Windows, apply the redirect allowlist with auto-redirect disabled, verify `build-info.json` before release uploads, enforce manifest immutability, prevent `q=0` being overwritten by a wildcard encoding, validate stored audio preferences, revalidate brand logos with ETags, and harden the poster wall cache and update workflows.
- TMDb and calendar: per-key single-flight requests replace the global lock, request concurrency and time budgets are bounded, partial failures use a short cache TTL, cache keys include the day and API key fingerprint, network `IOException` falls back to local data, extreme dates and `IndexNumberEnd` values cannot overflow, and client timezone offset keeps air dates aligned.
- Frontend: fixes multi-user Ask/Taste Seed/Undo actions leaking across profile changes, serializes likes/favorites/audio choices, removes empty live rows, retries failed details/player/hero/explore requests, cancels orphaned search timers, fixes billboard Pause, keyboard access to cards and the preview dialog, MUI modal guards, config save error visibility, version badge refresh, picker menus, calendar library filtering, and the Trending empty-state message when no TMDb key is configured.
- Seerr search: Jellyflix's library-only empty state no longer covers or hides Jellyfin Enhanced / Seerr search results.
- Mobile and TV: unified phone breakpoints and landscape handling, fixed the mobile player OSD overflow, search-clear padding, swipe handling over overlays, profile sheet scroll lock, 44 px touch targets, safe-area insets, details skeleton timeout, TV remote Back handling on pickers and Playing Next, hidden TV navigation, track label legibility and 10-foot scaling, and included the native TV module in `tv.css`.
- Tooling: fixed calendar/coming-soon and playback visual checks, deterministic packaging docs, CI release checks, visual baseline update staging, and visual test server loopback binding.

## [1.4.0.2] - 2026-12-27

### Fixed
- NEW ribbons now appear on every new card (including the New Movies / New TV Shows and New Episodes rows) instead of being capped at two per row or skipped once per page; a newly added series is considered new from whichever is newer, `DateCreated` or `DateLastMediaAdded`, and new episodes keep their own ribbon label.
- Jellyfin Enhanced Similar/Recommended rows on item details pages stay inside the phone viewport (no page-level horizontal overflow), get Jellyflix row paging/wrapping, and keep clear space above the bottom tab bar.

## [1.4.0.1] - 2026-12-27

### Fixed
- On phones, the next-episode date badge now sits at the bottom of posters instead of overlapping the top-right episode count bubble, and lifts above the centred NEW ribbon when a card has both.
- Visual regression checks allow the small font-antialiasing noise on dense search-page screenshots without relaxing the other screenshots.

## [1.4.0.0] - 2026-12-27

### Added
- Upcoming episodes in the series episode list: virtual unaired episodes created by Jellyfin's TMDb metadata show as dashed placeholders with their air date, an UPCOMING badge and days remaining, and are not playable. When Jellyfin has none, the plugin fetches them directly from TMDb with the configured `TmdbApiKey` (cached 6 h); `/Jellyflix/Upcoming/{seriesId}` serves them for all users even when "show missing episodes" is off.
- Missing aired episodes in the series episode list: amber non-playable cards with their air date, runs of more than 3 consecutive missing episodes folded into an expandable stack, and an optional Jellyfin Enhanced/Seerr **Request** action for the season.
- Multi-episode files (`S01E01-E02`) and date-based daily shows labelled by air date instead of episode number.
- Calendar: full-screen week view grouped by day with Following / Trending / All filters, library selector, week navigation and a Coming Soon home row; `/Jellyflix/Calendar` and `/Jellyflix/NextEpisodes` expose the data server-side.
- Next-episode badges on series cards across home rows and native library/search grids.
- Optional configurable home-row recipes (4K & HDR, Dolby Vision, Hidden Gems, Short & Sweet, Returning Shows, New This Month, Critically Acclaimed, Trending This Week) and a `RowComing` toggle/order entry.
- Taste Seed: pick at least 3 liked titles from the profile menu to seed recommendations through Jellyfin thumbs up.
- Buffering-aware player quality: repeated significant stalls lower the automatic streaming bitrate with a **Restore quality** action and a per-user temporary limit (2 h).
- Full-screen **Playing Next** screen when the native next-episode prompt appears, with backdrop, episode details, countdown, Play and Cancel.
- Admin in-plugin updates: `UpdateChannel` (`latest` stable releases or `dev` rolling builds published by the new dev release workflow as `dev-latest`), **Check for updates** / **Install update** buttons in the settings, a GitHub `build-info.json` fingerprint per release, automatic ZIP backup of the previous plugin folder under `<DataPath>/jellyflix/backups/`, and a restart-required notice. Nothing updates automatically.
- Top 10 Trending now combines TMDb daily trends, weekly trends and popular movies/series (weighted so daily #1 ranks first, refreshed hourly instead of every 6 hours) before matching the library, so newly released/anticipated series and current hits rank above old catalog titles.

### Changed
- README screenshots now use a real-film demo library (real posters, backdrops, plots and a cinematic player frame) while keeping the deterministic test fixture and visual baselines separate.

### Fixed
- The sign-in poster wall no longer logs `loaded is not defined` while probing its readiness.

## [1.3.2.6] - 2026-12-26

### Changed
- Rating controls (thumbs up/down) are shown only on the movie or series details page; cards no longer show a hover-only thumb.
- Jellyfin Enhanced's Recommendations page keeps clear space above the phone bottom tab bar.
- Visual regression checks sort genre rows by title, ignore non-fatal HLS stall messages, and update baselines through the CI runner.

### Fixed
- When neither a brand logo nor a brand name is configured, the default Jellyfin logo is used on desktop, mobile, TV and the sign-in page (served by the plugin, so it is not affected by CSP or browser image blocking).

## [1.3.2.5] - 2026-12-26

### Added
- Explicit, ordered asset manifest (`scripts/web-assets.json`) and a Node/esbuild build for `jellyflix.js`, `jellyflix.css` and the curated CSS-only `tv.css`, with a plain-concatenation fallback when esbuild is unavailable.
- Unit tests for the web build, the manifest updater, changelog extraction and version checks.
- Settings: optional TMDb API key for the Top 10 Trending source, explicit public libraries for the sign-in poster wall, and row toggles for Continue Watching, latest rows and the hand-picked row.
- "Not interested" list in the playback panel with Undo for thumbs down.
- TMDb attribution and logo (required by the TMDb API terms).

### Changed
- Each JavaScript module is wrapped in its own `try`/`catch` so one failing module cannot stop the modules after it.
- TV stylesheet is now a small curated CSS-only bundle scoped to `html.layout-tv:not(.jellyflix)` instead of the full script bundle.
- Reproducible builds: deterministic compiler settings, pinned .NET SDK (`global.json`), locked NuGet restores and deterministic ZIP packaging.
- Lowered `targetAbi` to `12.0.0.0` after compiling and testing the plugin against Jellyfin 12.0.0 packages.
- CI/release workflows pin GitHub Actions by commit SHA, use read-only default permissions and open visual baseline updates as a pull request.
- Release changelog is extracted from `CHANGELOG.md`; the release ZIP includes `LICENSE`, `Inter-LICENSE.txt` and `THIRD_PARTY_NOTICES.txt`.
- User audio preferences are stored under `DataPath/jellyflix/users.json` (old location migrated once).
- Hero trailers are off by default; the hero has a persistent pause/play control and honours reduced motion. The trailer iframe uses `no-referrer`.
- Accent colour applies to all progress bars, badges and buttons, with a computed contrasting text colour; the login page order matches keyboard order.
- Settings apply at the next page load including row toggles; the settings page has accessible labels, real row checkboxes, input validation and no more endless loading spinner on errors.
- My List = Jellyfin favourites, with a + / ✓ state, full pagination and a real total count.
- Continue Watching removal and season/series watched toggles can be undone/confirmed, with visible errors and focus restoration.
- Back/forward, search history and play actions no longer duplicate history entries or leave Jellyfin.
- Module observers, row listeners, TV timers and search suggestions are bounded/cleaned up; series prefetch is delayed and bounded.
- Removed `85-reco-warm.js` (offscreen Jellyfin Enhanced/Seerr pre-render).

### Fixed
- Release manifest updates refuse corrupt manifests and re-tagged versions, read metadata from `build.yaml`, sort versions numerically and write atomically.
- Changelog hygiene: merged duplicate headings, dated old unreleased sections and added the changelog section for release notes.
- Series page no longer loops API requests or leaves an empty custom episode list hiding the native one; errors show a Retry button with backoff.
- Per-user caches and undo state no longer leak between accounts; watched history keeps its original date.
- Movie/episode version selector (4K/1080p/Director's Cut) is visible again; audio/subtitle pill labels resync with Jellyfin's native selects.
- Audio quality menu no longer shows video resolutions ("720p · 2 Mbps").
- Server clears stale subtitle scores after changing the preferred audio version; resume protection no longer depends on `AudioStreamIndex`.
- Top 10 is filtered server-side by user library/age permissions; `/Jellyflix/Config` returns an explicit public DTO without secrets.
- Brand logo proxy only serves raster images by magic bytes, with bounded reads, no redirects, backoff and stale-while-revalidate.
- Avatar changes cannot bypass the lock with a trailing slash or casing; the guard is now an MVC action filter and works even when the skin is disabled.
- Sign-in poster wall only uses explicitly selected libraries, skips unrated titles and caches its pool.
- HTML injection compresses patched responses and keeps ETag/304; font CORS fixed for Tizen; `tv.css` respects the Enabled toggle.
- `/Jellyflix/Me` rejects null audio values and sends `no-store`.
- Accessibility: hidden preview buttons are no longer tabbable, episode card accessible names are distinct, and the client never overwrites the native login text for unsupported languages.

## [1.3.2.4] - 2026-12-22

### Added
- Setting "Default audio version" (Player tab): VFQ, VFF or original version for every user who has not chosen one. Personal choices still win, "Automatic" included.

### Removed
- "What to watch?".

## [1.3.2.3] - 2026-12-22

### Added
- TV layout (LG webOS, TV browsers): new ten-foot home. Full-screen billboard, and going down shows the focused title's art, logo, facts and summary above its row. Every row remembers its position, and coming back from a title returns to its card.
- TV layout: top menu with search, Movies, TV Shows, My List, custom tabs, clock and profile (libraries could not be reached from home before).
- TV layout: the remote's Play button starts the focused title, and OK on an episode plays it. Right on an episode reaches its watched check.
- French dubs are told apart: "French (VFQ)", "French (VFF)" or "French (VFI)" in the audio and subtitle menus (details page and player), and as a badge on movies and episodes. Read from the track title, or from the file name when there is a single French track.
- Audio version per user: Quebec French (VFQ), France French (VFF) or original version, chosen once in the profile menu (Language and playback). Applied by the server, so every client follows it, TV apps included. A track picked by hand still wins, and a title already started keeps its track.
- Thumbs up / down on movies and shows (Jellyfin's own rating). New home row "Because You Liked"; a thumbs down takes a title out of the suggestions, genre rows and billboard.
- "Did you like it?" after a movie or the last episode of a show, once per title, when leaving the player.
- "What to watch?": one unwatched suggestion by available time, type and genre.
- Watch history by day in the profile menu, with a check to take a title out or put it back.
- Search page: recent searches (kept on the device) and genre shortcuts.
- Player: chapter list and chapter marks on the seek bar.
- "Are you still watching?" is on by default after 3 episodes and 1 h 30 without input; each user can change or refuse it.
- "/" opens the search from anywhere on desktop.
- Series page: watched counts (3/8) next to the Episodes title, on the season picker and for every season in its list, with a progress bar and a check on finished seasons. They follow every watched change at once.
- Movie and episode pages: "Watched" next to the year once watched.

### Changed
- TV layout: details page, episodes, library grids and player redrawn for a TV distance, with one white focus style everywhere.
- Samsung TV app (stylesheet only): larger posters, title art or poster and logo on the details page, a labelled Play button, larger episode stills, and library buttons at the top of home.
- Series page: the season button says what it does ("Mark season as watched"), watched episodes are dimmed and labelled, and the check on the still is larger.
- Details page on large desktop windows: logo, text and spacing grow with the window.
- Series page Episodes list: clicking the still plays the episode; clicking anywhere else on the row opens the episode page.

### Fixed
- Continue Watching, New Episodes and Because You Watched refresh after playback, and My List after a + click (they kept their old state until a page reload).
- Movies and episodes already started show "Resume" and their progress on the details page.
- The pause screen never appeared when the GetAvatar plugin was installed.
- 4K files without HDR no longer get an HDR badge; Dolby Vision, HDR10+ and HLG are named correctly.
- The TOP 10 badge on the details page uses the same list as the home row.
- Similar titles no longer carry a meaningless rank number.

## [1.3.2.2] - 2026-12-16

### Changed
- Recently Added / New Episodes ribbons sit at the bottom left of every poster, on every page (phone and desktop).
- Home rows: every series with unwatched episodes shows the episodes-left bubble (not only started ones), like the TV Shows library.
- Desktop Top 10: the "10" numeral has the same size as the others; the poster covers part of its 0, as on phones.
- Series hover preview: seasons, Next Up and the start season's episodes are fetched while the preview is open, so the series page shows its Episodes list sooner (kept 60 s, dropped when the watched state changes).
- Hover preview watched button on a series: the episodes-left bubble on its home cards goes away with the check.

### Fixed
- Hover preview: un-checking a series you just checked puts it back as it was (episodes watched before stay watched) and the episodes-left bubble comes back on home and library cards.
- Hover preview watched button: the check shows at once (optimistic, rolled back if the server fails). Marking a long series could take seconds, so the button and card looked unchanged until a refresh. Library cards (native) now get the check and lose the episodes-left bubble immediately too.
- Library cards with an episodes-left bubble: the bubble (3, 99+...) stays in its corner and the Recently Added ribbon moves to the bottom of the poster (the 99+ used to drop below the ribbon, and on phones the ribbon covered single-digit bubbles).

## [1.3.2.1] - 2026-12-16

### Changed
- Recommendations tab: instead of only warming the network cache, the whole tab is now built off screen by Jellyfin Enhanced once the home page is idle, then handed to the tab when it opens (first cards in about 0.1 s instead of 0.6 s; filters, rows and More info keep working).

## [1.3.2.0] - 2026-12-16

### Changed
- Hover preview: card badges (watched check, episodes left, Recently Added, New) stay visible while a preview is open, on the hovered card and its neighbours.

## [1.3.1.9] - 2026-12-16

### Added
- Recommendations tab (Jellyfin Enhanced Seerr, via Custom Tabs): warmed in the background a few seconds after the home page loads (script bundle, discover lists, first posters), so the tab opens with its posters already there. At most once every 10 minutes.

### Fixed
- Hover preview: every card's badges (watched check, episodes left, Recently Added) hide while a preview is open; the neighbours' badges peeked out beside it.

## [1.3.1.8] - 2026-12-16

### Changed
- TV apps (tv.css, Samsung Tizen / LG webOS): header with the logo and tabs on one line on the left (no back button, clock or sync icon), Netflix-size home rows without poster titles, white focus outline without zoom, title logo on details pages, no tag cloud, 9-poster library grids.

## [1.3.1.7] - 2026-12-16

### Changed
- Library grids (TV Shows): the native episodes-left bubble shows 99+ above 99, widens to fit, and drops below the Recently Added ribbon when it would overlap.

## [1.3.1.6] - 2026-12-16

### Changed
- Home rows: the episodes-left bubble shows 99+ above 99 and widens to fit.

## [1.3.1.5] - 2026-12-16

### Added
- Series page Episodes list: whole-season watched toggle next to the season picker.
- Home rows: started series show the number of episodes left (library-style bubble).

### Fixed
- Series page: toggling an episode's watched state updates the hero Play label (S1:E2) and the Next Up highlight without a reload; a fully watched series shows a plain Play label.

## [1.3.1.4] - 2026-12-16

### Added
- Series page Episodes list: watched episodes show a check badge, a full red bar and a dimmed still.
- Series page Episodes list: per-episode watched toggle on the still (top right, shown on hover for mouse users, always on once watched), no need to open the episode.

## [1.3.1.3] - 2026-12-16

### Fixed
- Edit images and image search dialogs: even grid of readable cards (no cut "2000 x 3000 • en"), images on a dark tile, rounded cards.

## [1.3.1.2] - 2026-12-16

### Changed
- README rewritten for the current features, screenshots retaken (hover preview and My List added).

### Fixed
- Seerr recommendation rows: one button per side. Jellyfin Enhanced's round buttons and the web client's scroll buttons are hidden, the Jellyflix arrows page the row and cards stay aligned (gutters measured from the cards).
- My List page: the "Recently added" ribbon no longer covers the episode count.

## [1.3.1.1] - 2026-12-15

### Fixed
- Seerr recommendation rows: Jellyflix arrows removed again, Jellyfin Enhanced's own round buttons are back (the two systems doubled the buttons and misaligned the cards after paging).

## [1.3.1.0] - 2026-12-15

### Changed
- Row arrows: the last card shown, even fully visible, becomes the first one after a click (and the first one becomes the last going back).
- Seerr recommendation rows: Jellyfin Enhanced's scroll buttons replaced by the Jellyflix row arrows (same Netflix paging and glide as the home rows).

## [1.3.0.9] - 2026-12-15

### Changed
- Row arrows (every page): Netflix paging, the last card shown (even cut) becomes the first one and back, with an eased glide instead of the browser's jump; arrows grow on hover.

### Fixed
- Seerr category pages (Pixar, networks, genres): Jellyfin Enhanced's own back arrow hidden (the top bar has one) and the header no longer follows the page under the top bar with a dark band.

## [1.3.0.8] - 2026-12-15

### Fixed
- Seerr Recommendations opened from a Custom Tabs tab: studio, network and genre tiles (Pixar...) open their page instead of seeming to jump to the top (Custom Tabs hid it).
- Seerr cards: no zoom on hover and the white ring drawn inside, so nothing is clipped.

## [1.3.0.7] - 2026-12-15

### Changed
- My List is now a real list page (favorite movies and series) like the Movies / TV Shows pages: big title with count, Play All, Shuffle, sort and filter, poster grid with titles and years, movies and TV shows under their own headings. Old links to the home My List tab redirect to it.
- Seerr recommendations tab (Jellyfin Enhanced): title, logo and the dark sticky band behind the filters removed; filter pills restyled (active white with dark text, others grey).

## [1.3.0.6] - 2026-12-15

### Fixed
- Hover preview: the badges of the card under it (watched check, counts, ribbons) are hidden while it is open, so they no longer peek out above it.
- Section title links (My List: Movies >, Shows >): chevron centred on the text.

### Added
- Style for the active filter button of the Jellyseerr recommendations (Jellyfin Enhanced).

## [1.3.0.5] - 2026-12-15

### Fixed
- Hover preview on Continue Watching: Play becomes a round button so the six buttons fit inside the card.

## [1.3.0.4] - 2026-12-15

### Fixed
- Hover preview sometimes did not open until the mouse left the card and came back (pointer already on the card after a scroll, a re-render or before the first mouse move): a light mousemove check now catches up.

### Changed
- Navigation: Movies before TV Shows, Collections no longer listed (every device); tabs added by the Custom Tabs plugin are listed too.
- Library title menu (Movies / Suggestions / Genres...): small round chevron next to the title, menu opens under it.
- Home (desktop): no big empty band after the last row.
- My List buttons (billboard, details page, hover preview): the + stays and the button fills white when the title is in the list, like the watched button. The watched check is as white as the + when not watched.
- Top 10: the 10th poster has the same size as the others on desktop; on phones it covers the right half of the 0.

## [1.3.0.3] - 2026-12-15

### Added
- `GET /Jellyflix/tv.css`: CSS-only build of the skin for TV apps that ship their own web client (Samsung Tizen, LG webOS), to import from Jellyfin's custom CSS. Scoped to the TV layout. The script-built parts (billboard, rows, Top 10, hover preview) need the browser version.
- "Ends at 22:45" next to the runtime on details pages, the billboard, the hover preview and the pause screen, as in stock Jellyfin.

### Changed
- README rewritten for the current features, all screenshots retaken in English.
- Watched titles no longer get a "Recently added" ribbon.

### Fixed
- Pause screen: no stray dot when the runtime is under a minute.
- Phones: Top 10 numerals redrawn (solid fill, outline, laid out next to the poster) so no number is cut, "10" included.
- Seasonal row: a title needs two of the season's tags or the holiday in its name, so films with a single Christmas scene (Harry Potter, Iron Man 3, Superman) stay out.

## [1.3.0.2] - 2026-12-15

### Changed
- Details page: the original title (shown when it differs from the localized name) is hidden too when the title logo is shown.
- Phones: Top 10 numerals fully visible next to the posters, "10" included.
- Player quality menu shows the resolution with the bitrate ("1080p · 8 Mbps"), capped at the source resolution.

## [1.3.0.1] - 2026-12-15

### Fixed
- My List: titles no longer sit right under the top bar, and posters line up with the row titles.

## [1.3.0.0] - 2026-12-15

### Added
- Settings page split into tabs (Brand, Home, Rows, Details, Player, Sign-in, Advanced).
- Home row order setting: tick the rows to show and order them with arrows (Rows tab).
- Top 10 source setting, "Trending" by default: this week's TMDb trends found in the library (most trending first, refreshed every 6 hours, using Jellyfin's built-in TMDb access), topped up with the most played titles. "Local" keeps the old ranking.
- Small watched badge on home row posters and the Top 10, on every device.
- Seasonal home row (setting, on by default): Halloween all October, Christmas in December, Valentine's Day, Easter and summer. Titles come from tags (TMDb keywords), with a genre fallback for Halloween and Valentine's Day.

### Fixed
- Hover preview options button now opens the item menu on home rows and the Top 10 too, next to the button.
- Phones: the 10th Top 10 title no longer sits away from its numeral.
- Header search: typing no longer stops when the search page opens after the first letters.
- Desktop profile menu: no more horizontal scrollbar.
- Library pages: refined watched badge (small dark glass disc, white check, thin ring).
- Library and search grids: no Play, watched, favorite or menu buttons over the posters for mouse users (the hover preview has them); the hover preview has an options button that opens the native item menu (its entries follow each user's rights).
- Top 10 row: paging arrows like the other rows (it could only be scrolled with a trackpad or Shift+wheel).

### Changed
- Desktop: smaller posters in the home rows (about 11 per row on a large screen); the whole Top 10 fits on one line, no scrolling.
- Desktop sign-in card: dark glass (translucent, blurred, thin border and shadow) instead of a flat black block.
- Phones: free momentum scrolling in rows and the Top 10 (no more stop on every card); the "10" of the Top 10 is readable.
- Hover preview opens faster on row cards (220 ms instead of 400 ms; the Top 10 keeps 400 ms).

## [1.2.0.0] - 2026-12-14

### Changed
- The project is renamed **Jellyflix** (formerly Amberfin): assembly, API route `/Jellyflix/...` and repository. Settings are migrated automatically on the first start.
- Phones: bigger row cards, billboard off by default, sign-in content placed lower.

### Added
- Back button in the top bar (phones and desktop) and edge swipe to go back on phones.
- Desktop rows: arrows for any mouse user, Shift+wheel and trackpad scrolling.
- Skeleton placeholders while My List and details pages load.
- Search: clear button, related-title pills on one swipeable line on phones.
- Phone profile pages: avatar header on the settings menu, centered profile page, profile sheet docked above the tab bar.
- Setting to stop non-administrators from changing their profile picture (button hidden, upload refused server-side).

### Fixed
- Sign-in page: Jellyfin's splash screen shows behind the form; smaller logo; password managers recognise the username and password fields.
- Phone: logo no longer overlaps the "Sign In" title; cast, crew and guest stars all use round avatars.
- My List no longer slides under the header on desktop, and no longer shows "empty" while it is still loading.
- Edge swipes no longer open the hidden stock navigation drawer.

## [1.1.1.0] - 2026-12-13

### Fixed
- TV layout: the focused Play button no longer grows over the next button.
- Films no longer show the "Play S2:E2" label of the series visited just before.

### Changed
- Billboard shows the real title art; type and rank labels are plain text, without invented "today" ranks.
- Navigation and profile button without framed pills; no carousel arrows on the billboard.
- Top 10 keeps only the outlined numeral; tech badges limited to 4K, HDR, Atmos, 5.1/7.1 and CC.

## [1.1.0.0] - 2026-12-12

### Added
- Boot curtain: the stock interface no longer flashes before the skin is applied.
- Collection pages: summary (film count, total runtime, watched progress) and a chronological timeline of the films.
- Audio and subtitle pickers on the details page now drive the real track selection used by Play.
- Details layout for episodes (badges, tech badges, track pickers).

### Fixed
- Scrolled header is fully opaque, row titles no longer show through it.
- Billboard: no duplicated genres or age rating, paging arrows clear of the first row, readable on phones and TV.
- Top 10 numerals are no longer clipped.
- Library and search grids: plain posters with captions below, aligned to the page gutter.
- Hover card: the Play button is a readable pill.
- Player: stronger bottom scrim, settings group aligned to the right.
- French strings: "Continuer à regarder", "Réalisation", season counts in lower case.
- Season cards hidden when the episode list with the season picker is shown.

## [1.0.0.0] - 2026-12-12

Netflix-style redesign of the whole web client, retuned to the StreamFlix visual language (badge row, text titles, inline progress, outlined Top 10 numerals) without its glass and motion effects.

### Added
- Top navigation bar replacing the side menu, bottom tab bar on phones.
- Billboard on the home page with title logo, Play and More info, optional muted trailer.
- Uniform 16:9 rows, hover mini card with quick actions, Top 10 row.
- Redesigned details page, episode list, sign-in page and player.
- `Brand name` and `Brand logo URL` settings for the top-left brand and the sign-in page.
- Unit tests for the settings defaults and the settings page.

### Changed
- Settings page regrouped into Branding, Home, Details, Player, Sign-in and Advanced, with a description for every setting.
- `NEW badge duration` now defaults to 7 days.
- The billboard is on by default on phones, as a poster-style card.
- Default accent color is Netflix red `#e50914`.

### Removed
- `Docked side menu` setting (the side menu layout is gone).
- `LoginBackdrops` setting (replaced by `Sign-in background` in 0.2).
- Ambient colors and instant search experiments from 0.2.

## [0.2.0.0] - 2026-12-12

### Added
- Module loader, sign-in options (background, forgot password link, account tiles).
- My List buttons, poster size, sectioned settings page.
- Player skin and pause screen, redesigned episode list with spoiler blur.
- Personalized home rows (Because you watched, New episodes, genres, My List, hand-picked tag) and NEW badge.
- Spotlight trailers (shown only once YouTube reports playback), Top 10 row, hover previews, cinematic details page, phone and TV layouts.

### Changed
- No spotlight on phones by default.

## [0.1.0.0] - 2026-12-12

- Initial release: Plex-inspired skin for the Jellyfin web client, docked sidebar, header search box, home spotlight carousel.
