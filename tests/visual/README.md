# Jellyflix visual tests

Offline, deterministic browser checks for the Jellyflix web skin: page
screenshots against committed baselines, explicit DOM assertions, a player
test, the CSS-only TV stylesheet, the settings page and load timings.

The suite has three parts:

| Part | File | Needs |
| --- | --- | --- |
| Throwaway Jellyfin + local fixture | `setup.sh`, `cleanup.sh` | Docker daemon, `curl`, `python3`, `ffmpeg` (host or Jellyfin image), optional `unzip` |
| Browser checks | `shoot.mjs`, `lib.mjs`, `readme-shots.mjs` | Node 24, `npm ci`, Playwright Chromium |
| Helper unit tests | `selftest.test.mjs` | Node 24 only (`npm run test:unit`) |

Everything runs against `http://localhost:8096` (override `JF_URL`), with a
managed `jf-vt` container and a private temporary work directory.

## Quick start

```bash
# from the repository root; build the plugin first
dotnet build src/Jellyfin.Plugin.Jellyflix -c Release -o out

# 1. start Jellyfin with the local fixture (keeps the container running)
bash tests/visual/setup.sh out/Jellyfin.Plugin.Jellyflix.dll

# 2. install browser dependencies and run the checks
cd tests/visual
npm ci
npm run test:unit
npx playwright install --with-deps chromium
npm test                     # node shoot.mjs

# 3. stop Jellyfin and remove the temporary work directory
bash cleanup.sh
```

`npm run update` runs `node shoot.mjs --update`: it stages the current
screenshots as pending baselines and copies them into `baseline/` only after
every step's DOM assertions and request/console tracker checks pass and the
whole run finishes without any failure. If the run fails, pending baseline
updates are discarded and existing baselines stay untouched, so `--update`
cannot hide a broken page. The staged/committed count is recorded in
`out/report.json` (`baselinesCommitted`).

`setup.sh` needs no network at browser time. It does need the pinned Docker
image once (pulled by digest) and, only when you opt in, optional plugin zips.
If the host has no `ffmpeg`, setup uses the ffmpeg bundled in the Jellyfin
image through `docker run`, so the workflow's `apt-get install ffmpeg` step is
optional but faster.

## Pinned environment

* **Jellyfin image:** `jellyfin/jellyfin:12.4.20261026-211555@sha256:fea863d0cd9ec445985d9c75fc6ed64e38a1d2766cf0c250a33d553f4fc1b771`
  (tag plus multi-arch manifest digest resolved from Docker Hub). Override
  with `JF_IMAGE` for a local experiment. When bumping `targetAbi` in
  `build.yaml`, update the image digest and the fixture in the same PR.
* **npm dependencies:** exact versions in `package.json`, locked in
  `package-lock.json` (`pixelmatch 8.0.0`, `playwright 1.66.1`, `pngjs 7.0.0`).
  Use `npm ci`, never a floating install. `npm run audit` runs
  `npm audit --audit-level=high`.
* **Browser:** Playwright's bundled Chromium. The fixture media is WebM
  (VP8 video, Opus audio, WebVTT subtitles, chapters) rather than MP4
  H.264/AAC because Playwright Chromium has no H.264/AAC decoders; WebM can
  be direct-played, so the player/OSD/chapter/sheet checks work headless.
* **Time:** `shoot.mjs` reads the server clock (`/GetUtcTime`, falling back
  to the `Date` header of `/System/Info/Public`) and starts the browser clock
  at that instant with `page.clock.install` + `resume()`. The browser clock
  stays aligned with the server **and keeps advancing**; a frozen clock
  breaks app click-debounce guards (`Date.now()` never passes) and makes the
  second click on a picker or arrow a no-op. Screenshots do not show a
  wall-clock time (stock `Ends at` text is hidden and 4 s clips are below the
  app's 1-minute duration threshold).

## What `setup.sh` does

1. Resolves paths from the script location (not the caller's cwd), checks
   the DLL, and reads version/GUID/targetAbi from `build.yaml`.
2. Creates a private work directory with `mktemp -d` (usually under
   `/tmp`), never `tests/visual/.vt` or any path inside the repository.
   `VT_ROOT=/abs/path` may reuse an existing directory only if it is empty or
   was created by setup (`.jellyflix-visual-work` marker); `/`, `$HOME`, the
   repository, its parents, its children and the current directory are
   refused. A failure trap removes the container and the work directory
   (`VT_KEEP=1` keeps it). `out/vt-root` and `out/vt-container` let
   `cleanup.sh` do the same after a successful run.
3. Generates a 4-second master clip and 20 movie folders + 3 series
   (2 seasons x 4 episodes): **20 movies, 3 series, 24 episodes** (44 video
   items). Every file has:
   * 3 audio tracks: `fre` titled `VFQ`, `fre` titled `VFF`, `eng` titled `VO`;
   * 3 subtitle tracks: `fre` `VFQ`, `fre` `VFF`, `eng` `SDH`;
   * 3 chapters: `Opening` (0 s), `Middle` (1.5 s), `Ending` (3 s).
   `Amber Road` has two versions (`- 1080p` and `- 720p`) that Jellyfin must
   group into one item with two `MediaSources` (checked in setup and in the
   browser). Each movie/series also has a plain colored `poster.jpg` and
   `fanart.jpg` (no `drawtext`, so images are identical across ffmpeg builds)
   and local NFO metadata. No internet metadata or image fetchers are used.
   Movies get unique ratings `8.0 … 9.9` (series `7.5`) so the local Top 10,
   which sorts by play count then community rating, has no ties and is
   deterministic (top 10 = the ten highest-rated movies in rating order).
4. Relative to setup time, `Blue Horizon` (6 h), `Alpha Station` (~1 d),
   `Crimson Tide Line` (~1 d 2 h), `Dark Meadow` (~2 d 4 h), `Echo Valley`
   (~3 d) are newer than `NewBadgeDays=7`, so NEW ribbons/badges appear.
   Everything else is 40+ days old. Both NFO `<dateadded>` and file mtimes
   carry the timestamp, so the fixture works whichever one Jellyfin uses for
   `DateCreated`. Nothing is dated in the future.
5. Pre-creates `plugins/Jellyflix_<version>/` with the DLL and `meta.json`,
   then starts the pinned image as container `jf-vt` bound to loopback
   `127.0.0.1:${VT_PORT:-8096}` (override `VT_BIND`, `VT_CONTAINER`, `VT_PORT`,
   `DOCKER`; the admin account never listens on `0.0.0.0`), completes the
   startup wizard with admin `vt` / `vt-password`, creates the Movies and TV
   Shows libraries and sets a deterministic plugin configuration:
   * `Top10Source=Local` (no TMDb requests), `HeroTrailers=false` (no YouTube
     iframes), `LoginBackground=Plain`, `HeroSource=Latest`,
     `HeroIntervalSeconds=3600`, `PauseScreenDelay=60`;
   * `RowSeasonal=false`, `RowBecauseYouWatched=false`,
     `RowBecauseYouLiked=false`, `RowNewEpisodes=false`, `FeaturedTag=""`,
     `RowGenres=true`, `GenreRowCount=1`, `RowMyList=true`;
   * `Enabled=true`, `PlayerSkin=true`, `StreamingHome=true`, `HoverPreview=true`,
     `ShowTop10=true`, `NewBadgeDays=7`, `BrandName=""`, `BrandLogoUrl=""`.
   `movies.txt` gives four Drama titles (Amber Road, Echo Valley, Hidden
   Shore, Quiet Storm) so the single genre row exists.
6. Refreshes the library and waits until the API reports **exactly** the
   expected counts, re-checks after a short settle, then validates the
   fixture: Amber Road has two media sources, three audio and three subtitle
   tracks with the expected titles. Failures exit non-zero with the server
   log copied to `out/setup-jellyfin.log`.
7. Verifies `/web/index.html` contains the Jellyflix tags and
   `/Jellyflix/tv.css` returns the CSS-only stylesheet. Writes
   `out/setup.env`, `out/jellyfin-setup.log`, `out/vt-root`,
   `out/vt-container`.

`setup.sh` fails clearly when Docker is missing or the daemon is not
reachable. It never touches anything outside its own work directory and
container.

### Optional plugins (Custom Tabs / Jellyfin Enhanced)

Off by default so the core suite stays hermetic and fast:

```bash
VT_EXTRA_PLUGINS=customtabs,enhanced bash tests/visual/setup.sh out/Jellyfin.Plugin.Jellyflix.dll
VT_REQUIRE_EXTRA_PLUGINS=1 npm test
```

* **Custom Tabs 0.3.3.0** for Jellyfin 12.4
  (`Release-12.4.0.zip`, sha256 `d3907d3a…1f3f`, GUID
  `fbacd0b6-fd46-4a05-b0a4-2045d6a135b0`). The plugin is loaded at startup;
  the browser check verifies any configured `#customTabButton_*` labels also
  appear in the Jellyflix header navigation. With no tabs configured the
  check records an explicit `SKIP` result (not a pass).
* **Jellyfin Enhanced 12.19.0.0** (GUID `f69e946a-…`, release asset
  `Jellyfin.Plugin.JellyfinEnhanced_12.0.0.zip`, sha256 `57fb5f9a…ef7c`).
  The published zip contains only the DLL; treat it as experimental. The
  visual check only asserts it loads without external requests.
* Both zips are downloaded from pinned GitHub release URLs with SHA-256
  verification, and setup writes `meta.json` from the published manifest
  because the release assets omit it. Without the env vars the browser
  records explicit `SKIP` results saying which env var installs them;
  `VT_REQUIRE_EXTRA_PLUGINS=1` turns missing plugins into failures.

## What `shoot.mjs` checks

Every step runs with:

* **No external network.** A context route answers every request that is not
  the Jellyfin origin (plus `data:`, `blob:`, `about:`). Any YouTube, TMDb or
  other third-party attempt is recorded and fails the step. Exception: stock
  Jellyfin Web asks for Google's Cast SDK
  (`https://www.gstatic.com/cv/js/sender/v1/cast_sender.js`) on every page;
  that single URL is fulfilled locally with an empty script (no network, no
  console error, not counted as a Jellyflix leak).
* **Clean console.** `pageerror`, `console.error`, same-origin HTTP >= 400
  (except `favicon.ico`) and blocked external requests fail the step that
  caused them; error screenshots and HTML are saved to `out/diff/ERROR-*`.
  Two known stock-Jellyfin/jellyfin-web messages are ignored:
  `HLS Error: Type: otherError Details: internalException Fatal: false`
  (non-fatal hls.js noise) and the `ActionSheet closed without resolving`
  page error raised by Jellyfin's dialog helper when any sheet is dismissed.
* **Checked API calls.** `api()` throws with method, path, status and body
  snippet on any non-2xx response. It authenticates with
  `Authorization: MediaBrowser Token="…"` (Jellyfin 12.4 rejects the old
  `X-Emby-Token` header).
* **Aligned clock.** Browser clock started at the server time fetched at
  startup with `clock.install` + `resume` (aligned and advancing);
  `LastPlayedDate` values for the fixture state are relative to that server
  time, and the clock stays within the 7-day NEW-badge window.
* **Strict waits.** Missing selectors, a preview that does not open, rows
  that stay loading or a timing timeout fail the step. Timing never reports
  `-1`; a timeout is a failed `*-timing` result and is omitted from timings.
* **Fail-closed baselines.** A missing baseline is a failure unless
  `--update` is given. `--update` still runs every DOM assertion before
  copying the image. Baseline copies are never silently counted as `ok`.
* **Tighter threshold.** Default allowed difference is `0.1 %` of pixels
  (`VT_MAX_DIFF`, previously 1 %), so a small badge or pill disappearing is
  caught. Full-page screenshots are used for pages (desktop, phone, TV)
  after scrolling through the page to trigger lazy rows and images.
* **Per-step target crops.** Locator screenshots in `baseline/targets/*.png`
  with the same threshold for small controls that a full-page percentage
  could miss.
* **Deterministic order for random server lists.** Home genre rows
  (`SortBy=Random`) and the "More Like This" grid on details pages are
  returned in random order by Jellyfin on this small fixture. Before a full
  page capture those DOM nodes are sorted by id/text (`normalizeRandomOrder`)
  so baselines depend on card content, not on the server's random seed. All
  cards and their assertions stay intact. By contrast Top 10 is made
  deterministic in the fixture (unique movie ratings, no ties) instead of
  sorting the row after the fact, so a real ranking regression still shows
  up. The player test restores the played movie's user data
  (`playbackManager.stop()` + mark unplayed) so it cannot reorder Top 10 or
  add played badges on the next run.

### Fixture state set before each viewport

* Favorites: `Amber Road` and `Bright Harbor` -> My List shows exactly 2.
  Both are old titles so the My List row never competes with the genre row
  for the "ribbon once per page" badge (which would race between async row
  loads).
* User data: the step first touches the user data of every movie and series
  (`Played=false`, position 0). Jellyfin's local Top 10 query sorts by
  PlayCount first and ranks items that have a user-data row ahead of items
  without one, so this keeps the Top 10 a pure community-rating order (unique
  `8.0..9.9` ratings) regardless of earlier interactions.
* Continue Watching: `Amber Road`, `Blue Horizon`, `Crimson Tide Line` with
  playback position 1.6 s (40 %) and LastPlayedDate 1 h / 2 h / 3 h ago, so
  the row order is deterministic and the watcher is in progress.
* Watch history: `Bright Harbor` S01E01 marked watched a day ago.
* Login: admin `vt` / `vt-password`; config page tests use the admin token.

### Per viewport (desktop, phone, TV)

| Step | Assertions (in addition to baseline comparison) |
| --- | --- |
| `login` / login action | sign-in page controls visible, login reaches `#/home`; baseline `*-login.png` |
| `fixture` | API counts exactly 20 movies / 3 series / 24 episodes; Amber Road has 2 versions; favorite and Resume order match; config sanity (`Top10Source=Local`, etc.) |
| `timing` | home first row + visible rows within 30 s and Movies page render within 30 s; values in `report.json`/`summary.md` |
| `home` (full page) | app booted; desktop nav has Movies / TV Shows / My List; hero has Play/Resume + More info and **no** trailer iframe/has-trailer; phone hides the hero and shows chips; TV has `.nf-tv-nav`, clock, links and hero action. Rows `continue`, `latest-<movies>`, `latest-<shows>`, `mylist`, `genre` exist and finish loading; no seasonal/featured row. Continue Watching has exactly 3 cards in API Resume order with 3 progress bars; My List row has the 2 favorites; New Movies has 20 cards, New TV Shows 3; Top 10 has 10 distinct cards with numerals 1..10 and posters; at least one NEW ribbon and at most 2 per row. Targets (desktop): `desktop-home-top10`, `desktop-home-continue-row`. |
| `movies` (full page) | exactly 20 movie cards, Amber Road appears once (versions grouped), every card without a progress bar gets the NEW-badge pass class `.amb-nb` (in-progress cards may stay unmarked on the TV grid), 1-2 ribbons, no card lacks poster artwork (background image or loaded img/canvas). |
| `shows` (full page) | exactly 3 series cards, unplayed-episode bubbles (`.countIndicator`) exist with numeric text and at least one nonzero. |
| `movie-details` (full page) | Amber Road details get the skin: type badge `Film`; meta tech badges include `VFQ`, `VFF`, `CC`; two track pickers resolve labels (Audio value shows VFQ, Subtitles shows VFQ or Off); audio menu lists 3 tracks (VFQ, VFF, English); subtitle menu lists >=3 tracks (VFQ, VFF, SDH); clicking each picker button again closes its menu; multi-version selector (`select.selectSource` in `.selectSourceContainer`) is visible with 2 options; primary action is `Resume`; 2 thumb buttons. Targets (desktop): `desktop-details-meta`, `desktop-details-tracks`, `desktop-details-badges`. |
| `series-details` (full page) | Alpha Station Episodes block has 4 rows, season picker with 2 options carrying watched counts, mark-season button, first row has `aria-label` starting `Episode 1`, index 1, title, thumb and watched toggle. Desktop also switches Season 1 -> 2 -> 1 (reopening the picker after the 300 ms click guard) and toggles episode 1 watched on then off. Target (desktop): `desktop-series-episodes`. |
| `season-page` (desktop) | Season 1 page has 4 redesigned `.listItem.amb-ep` rows with number, `Episode N` label, title, `.amb-ep-dur` element (empty for 4 s clips, which round to 0 min) and native media info. Target: `desktop-season-episode-row`. |
| `upcoming-episodes` (desktop) | with `/Jellyflix/Upcoming/{seriesId}` mocked to return 3 future episodes (+8, +15, +22 days): the series list shows 4 playable + 3 `.is-upcoming` rows, one air-date pill per row, `UPCOMING` badges, `in 8/15/22 days`, a title with `TBA` or the metadata name, no play/watch/focus controls, and watched totals ignore upcoming episodes. |
| `mylist` (full page) | exactly the two favorite cards (Amber Road + Bright Harbor). |
| `search` (full page) | search for `a` renders at least one result card. |
| `tv-remote` (TV) | focus starts on a billboard action; Down focuses the first Continue Watching card; two Rights land on the 3rd Continue Watching card's `data-id` (the row remembers its position); `html.nf-tv-rows`, the focused row and the stage are present; baseline `tv-rows.png` and target `tv-remote-continue-row`; Escape returns focus to the billboard and leaves rows mode. |
| `desktop-preview` | hover opens `.amb-nfp.is-open`, the preview name matches the hovered card, Play pill and quick actions exist, the preview box overlaps the hovered card and stays inside the viewport; baseline `desktop-preview.png` and target `desktop-preview-card`; moving away closes it. |
| `desktop-profile-panels` | profile menu opens on hover/click; Watch history opens a panel listing the watched episode and 3 filter chips; Language & playback lists Automatic/VFQ/VFF/VO; choosing Quebec French saves `Audio=VFQ` via `/Jellyflix/Me` and Automatic restores `""` (panel is closed and values restored even on failure). |
| `desktop-config-page` | plugin settings load; `Play trailers in the billboard` and `Streaming-style rows` checkboxes have accessible names and the expected state; row-order My List checkbox has an accessible name; toggling My List off saves (`RowMyList=false`), survives reload, toggling on saves again; `BrandLogoUrl=/logo.png` submits without native URL validation blocking it and persists; clearing persists; target `desktop-config-home`. All values restored in `finally`. |
| `desktop-config-error` | POST to the plugin configuration endpoint is aborted: an inline error inside `#JellyflixConfigPage` appears, no loading spinner stays visible, the change was not persisted, baseline `desktop-config-error.png` (viewport) is captured. Intentional network errors are excluded from the console tracker for this step only. |
| `desktop-enabled-toggle` | via API only: `Enabled=false` stops Jellyflix tags being injected into `/web/index.html`; `Enabled=true` restores injection (restored in `finally`). |
| `desktop-player` | opens Final Frontier's details page and presses **Play** (Jellyfin 12.4's router does not start playback from a bare `#/video` URL), waits until the `<video>` is actually playing (pausing while HLS is attaching aborts playback), pauses at ~1 s: `html.amb-player-skin`, OSD bottom visible, OSD title matches; target `desktop-player-osd`; no heart, chapter, audio or subtitle buttons in the bar; the settings sheet has Audio and Subtitles rows and no repeat mode; the option in use of the quality sheet shows the size of the picture; the Audio row opens a sheet with 3 tracks with `(VFQ)`, `(VFF)` and English and **no** resolution prefixes, target `desktop-player-audio-sheet`; the Subtitles row lists VFQ/VFF/SDH; each sheet closes with `.jf-sheet-close`. |
| `extra-plugins` | lists installed plugins; with Custom Tabs / Jellyfin Enhanced installed runs the checks above; otherwise records visible `SKIP` results (failures when `VT_REQUIRE_EXTRA_PLUGINS=1`). |

After the three viewports, `tv-css-only` (TV) verifies
`/Jellyflix/tv.css`: HTTP 200, `text/css`, `Access-Control-Allow-Origin: *`,
`Cache-Control: public, max-age=300` for the plain URL and
`public, max-age=3600` with `?v=<version>`, identical CSS bodies scoped to
`html.layout-tv` (no `html.jellyflix` selectors) with the
`CSS-only build ... TV apps` header. In a fresh TV context the Jellyflix
JS/CSS requests are fulfilled with empty bodies (simulating a CSS-only TV
app), the stock client logs in, `html.layout-tv` is set without
`html.jellyflix` or Jellyflix DOM; the stylesheet is then added as
`@import url(".../Jellyflix/tv.css?v=…")` (like Dashboard Custom CSS, so its
`fonts/InterVariable.woff2` resolves under `/Jellyflix/`). `.skinHeader`
becomes `position: absolute`, `5.6vw` tall (107.5 px at 1920) with a
gradient. Screenshot target `tv-css-only`. The `desktop-enabled-toggle` step
also checks that `Enabled=false` makes `tv.css` return an empty, `no-cache`
stylesheet.

### Baseline policy (important)

* Full-page baselines are the 27 images in `baseline/`; 13 targeted crops
  live in `baseline/targets/` (40 PNGs, ~4.4 MB).
* Those baselines were originally regenerated with historical Playwright
  1.57.0 Chromium against Jellyfin 12.4.0.0 from the pinned image, using the
  current fixture and the 0.1 % threshold (full-page captures, NEW badges,
  sorted genre/More-Like-This rows and the new targets included); the suite
  now pins Playwright 1.66.1 and pixelmatch 8.0.0. A second run without
  `--update` passed with 0 differing pixels. If a CI runner renders slightly
  differently (fonts or graphics stack, including after a Playwright bump),
  run the Visual workflow manually with **update baseline**: it opens a PR
  with the new images; review and merge it. Locally `npm run update` refreshes
  baselines against a working setup, committing them only when the full run
  passes; review and commit `baseline/`. Do not hand-edit baselines.
* Review PRs that change files under `baseline/` by opening the PNGs (full
  page images are tall) and checking `out/summary.md` and `out/report.json`
  from the same run.
* A missing baseline fails; deleting one does not make the suite green.
* `out/diff/<result>.png` is written whenever pixels differ (pass or fail).
  `out/diff/ERROR-*.png` + `.html` capture the page for step failures.

### Explicit skip results

The summary reports `SKIP` rows instead of hiding gaps:

* `desktop-player-quality-submenu`: the code that prefixes video quality
  options with resolutions and leaves audio quality options alone is not
  exercised through Jellyfin's nested quality submenu in the browser (the
  submenu markup varies between Jellyfin builds). The flat audio sheet is
  checked for readable labels without resolution prefixes; the video/audio
  quality-option classification is covered by the app's own unit tests.
  If you add a stable selector for the quality submenu, replace this skip
  with real assertions.
* `extra-custom-tabs` / `extra-jellyfin-enhanced`: optional plugins not
  installed, or Custom Tabs loaded without any configured tab.

## README screenshots (`readme-shots.mjs`)

The tracked README screenshots show real films and series (real titles, plots,
posters and backdrops) rather than the synthetic colored test fixture. That
library lives in `tests/visual/readme-demo/` and is opt-in through
`VT_README_DEMO=1`, so the default visual regression fixture and its baselines
do not change. The demo artwork is only for README captures — it is not
bundled in the plugin; source/attribution details are in
`tests/visual/readme-demo/README.md`.

```bash
# from the repository root, with the freshly built plugin DLL
# (the pinned Jellyfin image or your local stand-in via PATH/DOCKER)
VT_README_DEMO=1 bash tests/visual/setup.sh \
  /path/to/Jellyfin.Plugin.Jellyflix.dll

# from tests/visual, same JF_URL as the tests
cd tests/visual
npm run readme -- --out=/tmp/readme-shots   # writes PNG + WebP there
# the repository tracks only the ten .webp files in assets/screens
cp /tmp/readme-shots/{home,preview,top10,details,mylist,library,login,player,phone,settings}.webp \
  ../../assets/screens/
# (plain `npm run readme` writes PNG + WebP into assets/screens; delete the
#  intermediate .png files before committing so only .webp stays tracked.)

# stop and remove the throwaway server/work directory
bash cleanup.sh
```

With `VT_README_DEMO=1`, `setup.sh` still creates **20 movies / 3 series / 24
episodes** with the same 4-second VP8/Opus master clip (3 audio tracks, 3
subtitles, 3 chapters) and multi-version first movie, but:
* NFOs carry the manifest's real titles, years, genres, plots and unique
  ratings; `poster.jpg`/`fanart.jpg` are the optimized demo artwork (searched
  at `/media/movies/<Title> (<year>)/` and `/media/shows/...`);
* the master clip is encoded from the *Interstellar* backdrop with a subtle
  zoom/pan instead of `testsrc2` color bars;
* the plugin config uses `LoginBackground=PosterWall` (local posters only) so
  the login capture also shows real artwork;
* setup validation checks the demo multi-version title from the manifest.

`readme-shots.mjs` reads `tests/visual/readme-demo/manifest.json`, locates the
mapped movie/series items by real title (falling back to the fixture names
when run against the default fixture), and produces clean deterministic
capture images: `home`, `preview`, `top10`, `details`, `mylist`, `library`,
`login`, `player`, `phone` (780x1688) and `settings` (1440x900 otherwise), as
PNG plus WebP (converted in Chromium canvas at quality 82). It only writes
those ten names and leaves `icon.*` and `tmdb-logo.*` untouched. It uses a
server-aligned advancing clock (same `clock.install` + `resume` approach),
logs in as `vt`, resets watched/progress state, marks favorites/progress
(Shawshank Redemption + Stranger Things), sorts the random
genre/More-Like-This rows and the local `/Jellyflix/LoginBackdrops` response
for a repeatable picture (and waits for the poster-wall images to decode), and
blocks external requests (stock Cast SDK stubbed locally; server-side artwork
is local); it does **not** compare against baselines or require `--update`.

## Troubleshooting

* **`Docker not found` / cannot talk to daemon** — install/start Docker, or
  set `DOCKER=/path/to/docker`; rootless Docker works when reachable.
* **Port already in use** — rerun with `VT_PORT=8097`, then pass
  `JF_URL=http://localhost:8097` to `shoot.mjs`/`readme-shots.mjs`. Run
  `bash tests/visual/cleanup.sh` to stop an old `jf-vt` container.
* **Scan count mismatch** — read the error: usually the multi-version files
  (`Title (Year) - 1080p.webm` / `- 720p.webm`) did not group, or metadata
  refresh added something. Logs: `out/setup-jellyfin.log`.
* **Setup failed halfway** — the exit trap removes `jf-vt` and the temporary
  work directory. Set `VT_KEEP=1` to inspect it; its path is printed.
* **New badge / ribbon missing** — server clock and browser clock must be
  close; `shoot.mjs` aligns them, and the fixture dates are relative to setup
  time. Re-run `setup.sh` if the fixture is older than 7 days.
* **Hover preview / player test failing** — check `out/diff/ERROR-*.png`;
  ensure Playwright Chromium was installed with its dependencies
  (`npx playwright install --with-deps chromium`).
* **Player OSD never appears** — verify `Final Frontier` scans as playable
  WebM (VP8/Opus) and the browser console has no codec error; the fixture
  intentionally avoids H.264/AAC for this reason.
* **Config error test fails** — the settings page must show a visible inline
  error (for example `[role="alert"]` or `.amb-cfg-error` with text inside
  `#JellyflixConfigPage`) and hide its loading spinner when saving the plugin
  configuration fails.

## Known limitations / next steps

* The visual baselines were originally generated on Debian 12 with historical
  Playwright 1.57.0; the current suite pins Playwright 1.66.1 and pixelmatch
  8.0.0. Bump them through the Visual workflow's update-baseline PR if the CI
  runner's rendering differs.
* Jellyfin Enhanced's published 12.19.0.0 asset for 12.0 is a single DLL
  without web assets; the Enhanced check is experimental and opt-in.
* The player test uses a 4 s fixture paused near the start; pause-screen
  overlay, HLS transcoding and long-playback behaviour are not exercised.
  On TV layout, pressing Back/Escape while a details track picker is open
  triggers the TV Back navigation instead of only closing the picker; the
  test closes pickers by clicking their button again so it does not depend
  on that navigation behavior.
* Tests run only in Chromium (desktop/phone viewports and the TV layout);
  Safari, Firefox and real TV hardware are out of scope.
