// Visual regression, DOM, player and load-timing checks for Jellyflix.
//
// Usage:
//   node shoot.mjs [--update] [--only=desktop,phone,tv] [--help]
//
// Needs a Jellyfin started by tests/visual/setup.sh at JF_URL (default
// http://localhost:8096) and its pinned, offline fixture. Every page is
// captured at desktop, phone and TV sizes, compared with baseline/*.png and
// baseline/targets/*.png (pixelmatch), and checked with explicit DOM
// assertions. The report is written to out/report.json, out/summary.md and
// out/diff/*.png. Missing baselines fail unless --update is passed; the
// command exits non-zero on any failed check.
//
// The browser clock is frozen to the server's clock, third-party requests are
// aborted and counted as failures, and page errors / console errors / HTTP
// errors fail the step that caused them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  DEFAULT_MAX_DIFF, FIXTURE, buildSummary, classifyUrl, expectedCounts, parseArgs,
  parseMoviesTxt, parseServerNow, poll, resolveBaseline, sleep,
} from './lib.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(DIR, '..', '..');
const JF = (process.env.JF_URL || 'http://localhost:8096').replace(/\/+$/, '');
const OUT = path.join(DIR, 'out');
const BASE = path.join(DIR, 'baseline');
const ARGS = parseArgs(process.argv.slice(2));
const UPDATE = ARGS.update;
const MAX_DIFF = Number(process.env.VT_MAX_DIFF || DEFAULT_MAX_DIFF);
if (!Number.isFinite(MAX_DIFF) || MAX_DIFF < 0 || MAX_DIFF > 1) throw new Error(`invalid VT_MAX_DIFF: ${process.env.VT_MAX_DIFF}`);

if (ARGS.help) {
  console.log(`Usage: node shoot.mjs [--update] [--only=desktop,phone,tv]
  --update   accept current screenshots as baselines (after DOM assertions pass)
  --only=..  run only the listed viewport sizes
Environment: JF_URL (default http://localhost:8096), VT_MAX_DIFF (default ${DEFAULT_MAX_DIFF})`);
  process.exit(0);
}

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, screen: { width: 390, height: 844 } },
  tv: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
};
const selectedSizes = ARGS.only ? Object.keys(SIZES).filter((s) => ARGS.only.includes(s)) : Object.keys(SIZES);
if (!selectedSizes.length) throw new Error(`no valid size in --only=${ARGS.only.join(',')} (valid: ${Object.keys(SIZES).join(', ')})`);

const MOVIES = parseMoviesTxt(fs.readFileSync(path.join(DIR, 'movies.txt'), 'utf8'));
const EXPECTED = expectedCounts(MOVIES);

function readBuild() {
  const text = fs.readFileSync(path.join(REPO, 'build.yaml'), 'utf8');
  const pick = (key) => (new RegExp(`^${key}:\\s*"(.*)"`, 'm').exec(text) || [])[1];
  const out = { version: pick('version'), guid: pick('guid'), abi: pick('targetAbi') };
  if (!out.version || !out.guid) throw new Error('could not read version/guid from build.yaml');
  return out;
}
const BUILD = readBuild();

// Fresh artifacts each run; out/setup.env and logs written by setup.sh stay.
for (const sub of ['shots', 'diff', 'targets']) fs.rmSync(path.join(OUT, sub), { recursive: true, force: true });
for (const sub of ['shots', 'diff', 'targets']) fs.mkdirSync(path.join(OUT, sub), { recursive: true });
fs.mkdirSync(BASE, { recursive: true });

// ------------------------------------------------------------------ results
const results = [];
const timings = {};
let SERVER_NOW = 0;

function addResult(name, status, diff = 0, note = null) {
  results.push({ name, status, diff, note });
}
function addFailure(name, err) {
  let msg = String(err && err.message ? err.message : err).trim();
  if (!msg) msg = 'unknown error';
  if (msg.length > 1500) msg = msg.slice(0, 1500) + '…';
  addResult(name, 'fail', 1, msg);
  console.error(`FAIL ${name}: ${msg}`);
}
function addSkip(name, note) {
  addResult(name, 'skip', 0, note);
  console.log(`SKIP ${name}: ${note}`);
}
function check(cond, msg) {
  if (!cond) throw new Error(msg);
}
const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const shotPath = (file) => path.join(OUT, 'shots', file);
const safeName = (s) => s.replace(/[^a-zA-Z0-9_.-]+/g, '_');

async function saveErrorArtifacts(page, label) {
  try {
    await page.screenshot({ path: path.join(OUT, 'diff', `ERROR-${label}.png`), timeout: 5000 });
  } catch { /* page may be closed or gone */ }
  try {
    fs.writeFileSync(path.join(OUT, 'diff', `ERROR-${label}.html`), await page.content());
  } catch { /* ignore */ }
}

// Compare a current PNG with its baseline. A failed pixel comparison is
// recorded as a failed result (the step keeps running so all checks report).
// Diff images are written to out/diff; stale diffs of passing checks removed.
function compareImage(resultName, curFile, baseFile, maxDiff = MAX_DIFF) {
  const res = resolveBaseline({ curFile, baseFile, update: UPDATE, maxDiff });
  const diffFile = path.join(OUT, 'diff', `${safeName(resultName)}.png`);
  if (res.diffPng) fs.writeFileSync(diffFile, res.diffPng);
  else fs.rmSync(diffFile, { force: true });
  addResult(resultName, res.status, res.diff, res.note || null);
  if (res.status === 'fail') console.error(`FAIL ${resultName}: ${res.note}`);
  return res;
}

// Screenshot one locator into out/targets/<name>.png and compare it with
// baseline/targets/<name>.png with a tight threshold.
async function targetShot(page, locator, name, { maxDiff = MAX_DIFF, scroll = true } = {}) {
  const loc = locator.first();
  await loc.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {
    throw new Error(`target ${name}: element not visible`);
  });
  if (scroll) await loc.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(120);
  await installFreeze(page);
  const cur = path.join(OUT, 'targets', `${safeName(name)}.png`);
  await loc.screenshot({ path: cur, timeout: 15000 });
  await page.waitForTimeout(30);
  return compareImage(`target:${name}`, cur, path.join(BASE, 'targets', `${safeName(name)}.png`), maxDiff);
}

// ------------------------------------------------------------- browser utils
const FREEZE_CSS = `*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;
transition:none!important;animation-iteration-count:1!important;caret-color:transparent!important}
video{visibility:hidden!important}html{scroll-behavior:auto!important}`;

function initScript() {
  let s = 42;
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Stock Jellyfin Web loads the Google Cast SDK from gstatic on every page
// (Chromecast support). It is neither Jellyflix's request nor needed for the
// tests: answer it locally with an empty script so the browser stays offline
// and logs no error, and do not count it as an external leak.
const STOCK_STUB_URLS = [
  /^https:\/\/www\.gstatic\.com\/cv\/js\/sender\/v1\/cast_sender\.js(\?.*)?$/,
];
function isStockStub(url) {
  return STOCK_STUB_URLS.some((rx) => rx.test(url));
}
function stockStubResponse(route) {
  return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* blocked stock Jellyfin Cast SDK */' });
}

async function installFreeze(page) {
  await page.evaluate((css) => {
    let s = document.getElementById('vt-freeze');
    if (!s) {
      s = document.createElement('style');
      s.id = 'vt-freeze';
      s.textContent = css;
      (document.head || document.documentElement).appendChild(s);
    }
  }, FREEZE_CSS).catch(() => {});
}

async function waitImages(page, timeout = 8000) {
  await page.evaluate((timeout) => Promise.all([...document.images].filter((i) => !i.complete)
    .map((i) => new Promise((r) => {
      const done = () => r();
      i.addEventListener('load', done, { once: true });
      i.addEventListener('error', done, { once: true });
      setTimeout(done, timeout);
    }))), timeout).catch(() => {});
}

async function settle(page, ms = 1200) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await waitImages(page);
  await installFreeze(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(ms);
}

// Scroll the whole page so lazy rows / images load, then return to the top.
async function scrollThrough(page) {
  await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const step = Math.max(320, Math.floor(window.innerHeight * 0.7));
    let y = 0;
    for (let guard = 0; guard < 120; guard++) {
      window.scrollTo(0, y);
      await wait(70);
      const h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      if (y + window.innerHeight >= h - 2) break;
      y += step;
    }
    window.scrollTo(0, 0);
    await wait(120);
  });
}

// Jellyfin's server returns two lists in random order: home genre rows
// (SortBy=Random) and "More Like This" (getSimilarItems on a small fixture
// where titles tie). Sort those DOM nodes deterministically before the full
// page capture so baselines do not depend on the server's random seed. All
// cards stay in the DOM; assertions still check their count/content.
async function normalizeRandomOrder(page) {
  await page.evaluate(() => {
    const textOf = (el) => String(el.textContent || '').replace(/\s+/g, ' ').trim();
    const titleOf = (unit) => {
      const card = unit.classList.contains('nf-card') ? unit : unit.querySelector('.nf-card');
      if (!card) return '';
      const title = card.querySelector('.nf-card-title');
      return String((title && title.textContent) || card.getAttribute('aria-label') || textOf(card)).replace(/\s+/g, ' ').trim();
    };
    document.querySelectorAll('.nf-row[data-row="genre"] .nf-row-track').forEach((track) => {
      // Current home rows wrap each card in .nf-card-wrap; older markup put
      // .nf-card directly under the track. Support both.
      const units = [...track.children].filter((el) => el.classList.contains('nf-card-wrap')
        || (el.classList.contains('nf-card') && !el.classList.contains('nf-skel')));
      // Never sort by item GUID: Jellyfin generates a new random GUID at
      // every library scan, so it is not stable across fresh CI databases.
      units.sort((a, b) => {
        const ta = titleOf(a);
        const tb = titleOf(b);
        return ta < tb ? -1 : ta > tb ? 1 : textOf(a) < textOf(b) ? -1 : textOf(a) > textOf(b) ? 1 : 0;
      });
      units.forEach((u) => track.appendChild(u));
    });
    document.querySelectorAll('.amb-nf-more .amb-nf-grid').forEach((grid) => {
      const cards = [...grid.children];
      cards.sort((a, b) => textOf(a).localeCompare(textOf(b)));
      cards.forEach((c) => grid.appendChild(c));
    });
  });
  await page.waitForTimeout(80);
}

let navSeq = 0;
// Always force a real document reload, even when only the hash changes:
// Jellyfin 12.4 is a SPA, so changing only the hash would keep previous DOM,
// toast overlays ("Settings saved.") and inline styles from earlier steps.
// A changing ?vt= query gives each navigation a fresh document.
async function goto(page, hash) {
  const h = hash.startsWith('#') ? hash : `#${hash}`;
  try {
    await page.goto(`${JF}/web/?vt=${++navSeq}${h}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (e) {
    throw new Error(`navigation to ${h} failed: ${e.message.split('\n')[0]}`);
  }
}

async function api(page, method, p, body) {
  return page.evaluate(async ([method, p, body]) => {
    const c = window.ApiClient;
    if (!c) throw new Error('ApiClient is not available');
    const headers = { Authorization: `MediaBrowser Token="${c.accessToken()}"` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(c.getUrl(p), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`${method} ${p} failed: HTTP ${r.status} ${text.slice(0, 200)}`);
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
  }, [method, p, body]);
}

async function getConfig(page) {
  return page.evaluate(async (guid) => {
    const cfg = await window.ApiClient.getPluginConfiguration(guid);
    return JSON.parse(JSON.stringify(cfg));
  }, BUILD.guid);
}

async function saveConfigApi(page, patch) {
  return page.evaluate(async ([guid, patch]) => {
    const cfg = await window.ApiClient.getPluginConfiguration(guid);
    const plain = JSON.parse(JSON.stringify(cfg));
    Object.assign(plain, patch);
    await window.ApiClient.updatePluginConfiguration(guid, plain);
    return plain;
  }, [BUILD.guid, patch]);
}

async function setChecked(locator, want) {
  if ((await locator.isChecked()) === want) return;
  // Jellyfin's emby-checkbox wraps the native input; clicking the label is
  // the real user path and works when the native input is visually hidden.
  try {
    await locator.setChecked(want, { timeout: 3000 });
  } catch {
    const label = locator.locator('xpath=ancestor::label[1]');
    if (await label.count()) await label.first().click();
    else await locator.click({ force: true });
  }
  if ((await locator.isChecked()) !== want) await locator.click({ force: true });
  await locator.page().waitForTimeout(50);
  if ((await locator.isChecked()) !== want) throw new Error(`could not ${want ? 'check' : 'uncheck'} checkbox`);
}

// Errors logged by Jellyfin Web / hls.js that do not mean the page broke.
// Only non-fatal playback noise is listed here; real errors still fail.
const BENIGN_CONSOLE = [
  /^HLS Error: Type: otherError Details: internalException Fatal: false$/,
  // hls.js logs buffer stalls as console errors during a short local clip;
  // they are non-fatal playback noise, not a broken page.
  /^HLS Error: .*Fatal: false$/,
];
// Stock Jellyfin Web rejects the internal ActionSheet promise when a sheet
// is dismissed (its dialog helper logs this as an unhandled rejection, also
// with the native backdrop). It is not an error in the skin.
const BENIGN_PAGE_ERRORS = [
  /^ActionSheet closed without resolving$/,
];

function attachTracker(page) {
  const state = { suspended: 0, pageErrors: [], consoleErrors: [], blocked: new Set(), httpErrors: [] };
  page.on('pageerror', (e) => {
    if (state.suspended) return;
    const text = String((e && e.message) || e);
    if (BENIGN_PAGE_ERRORS.some((rx) => rx.test(text))) return;
    state.pageErrors.push(text);
  });
  page.on('console', (m) => {
    if (state.suspended || m.type() !== 'error') return;
    const text = m.text();
    if (BENIGN_CONSOLE.some((rx) => rx.test(text))) return;
    state.consoleErrors.push(text);
  });
  page.on('requestfailed', (req) => {
    if (state.suspended) return;
    const url = req.url();
    const kind = classifyUrl(url, JF);
    if (kind === 'external' || kind === 'other-scheme') state.blocked.add(url);
  });
  page.on('response', (res) => {
    if (state.suspended) return;
    const url = res.url();
    if (classifyUrl(url, JF) !== 'local' || res.status() < 400) return;
    const p = new URL(url).pathname;
    if (/favicon\.ico$/i.test(p)) return;
    state.httpErrors.push(`${res.status()} ${p}`);
  });
  return {
    state,
    suspend() { state.suspended++; },
    resume() { state.suspended = Math.max(0, state.suspended - 1); },
    reset() { state.pageErrors.length = 0; state.consoleErrors.length = 0; state.blocked.clear(); state.httpErrors.length = 0; },
    assertClean(label) {
      if (state.suspended) return;
      const problems = [];
      if (state.pageErrors.length) problems.push(`page errors: ${state.pageErrors.join(' | ')}`);
      if (state.consoleErrors.length) problems.push(`console errors: ${state.consoleErrors.join(' | ')}`);
      if (state.httpErrors.length) problems.push(`HTTP errors: ${state.httpErrors.join(', ')}`);
      if (state.blocked.size) problems.push(`external requests blocked: ${[...state.blocked].join(', ')}`);
      if (problems.length) throw new Error(problems.join('; '));
    },
  };
}

async function runStep(page, tracker, label, fn) {
  tracker.reset();
  try {
    await fn();
    tracker.assertClean(label);
    return true;
  } catch (e) {
    addFailure(label, e);
    await saveErrorArtifacts(page, label);
    return false;
  }
}

async function expectVisible(locator, desc, timeout = 15000) {
  try {
    await locator.first().waitFor({ state: 'visible', timeout });
  } catch {
    throw new Error(`expected visible: ${desc}`);
  }
}

async function waitApp(page, size) {
  await page.waitForFunction(() => document.documentElement.classList.contains('jellyflix'), null, { timeout: 20000 })
    .catch(() => { throw new Error('Jellyflix script did not boot (html.jellyflix missing)'); });
  if (size === 'tv') {
    await page.waitForFunction(() => document.documentElement.classList.contains('layout-tv') && !!document.querySelector('.nf-tv-nav'), null, { timeout: 20000 })
      .catch(() => { throw new Error('TV layout/navigation not ready (layout-tv / .nf-tv-nav missing)'); });
  } else {
    await page.waitForFunction(() => !!(document.querySelector('.nf-brand') || document.querySelector('.nf-chips')), null, { timeout: 20000 })
      .catch(() => { throw new Error('Jellyflix header not ready (.nf-brand/.nf-chips missing)'); });
  }
}

async function login(page) {
  await goto(page, '#/login');
  const entry = page.locator('#txtManualName:visible, .btnManual:visible');
  await entry.first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {
    throw new Error('login page did not render the manual sign-in controls');
  });
  // The login page can switch from the profile picker to the manual form on
  // its own; the Manual button may vanish between count() and click().
  const manual = page.locator('.btnManual:visible').first();
  if (await manual.isVisible().catch(() => false)) await manual.click({ timeout: 2000 }).catch(() => {});
  await page.locator('#txtManualName:visible').first().waitFor({ state: 'visible', timeout: 15000 });
  const user = page.locator('#txtManualName:visible').first();
  const pass = page.locator('#txtManualPassword:visible').first();
  await user.fill('vt');
  await pass.fill('vt-password');
  await pass.press('Enter');
  await page.waitForFunction(() => location.hash.startsWith('#/home'), null, { timeout: 30000 }).catch(() => {
    throw new Error('login did not reach #/home');
  });
}

// ------------------------------------------------------------------ fixture
async function getServerNow() {
  let json = null;
  let dateHeader = null;
  try {
    const r = await fetch(`${JF}/GetUtcTime`, { signal: AbortSignal.timeout(10000) });
    dateHeader = r.headers.get('date');
    if (r.ok) { try { json = await r.json(); } catch { /* not JSON */ } }
  } catch { /* 404/401 or unavailable: fall back to Date header */ }
  let ms = parseServerNow({ json, dateHeader });
  if (ms == null) {
    let r;
    try {
      r = await fetch(`${JF}/System/Info/Public`, { signal: AbortSignal.timeout(10000) });
    } catch (e) {
      throw new Error(`cannot reach Jellyfin at ${JF} (run tests/visual/setup.sh first): ${e.message}`);
    }
    if (!r.ok) throw new Error(`cannot read server time from ${JF}/System/Info/Public: HTTP ${r.status}`);
    ms = parseServerNow({ dateHeader: r.headers.get('date') });
  }
  if (ms == null) throw new Error('could not determine the Jellyfin server clock');
  return ms;
}

async function checkServerConfig() {
  let cfg;
  try {
    const r = await fetch(`${JF}/Jellyflix/Config`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${await r.text()}`);
    cfg = await r.json();
  } catch (e) {
    throw new Error(`cannot read ${JF}/Jellyflix/Config: ${e.message}`);
  }
  const problems = [];
  if (cfg.Enabled !== true) problems.push(`Enabled=${cfg.Enabled} (expected true)`);
  if (cfg.Top10Source !== 'Local') problems.push(`Top10Source=${cfg.Top10Source} (expected Local: no TMDb calls)`);
  if (cfg.HeroTrailers !== false) problems.push(`HeroTrailers=${cfg.HeroTrailers} (expected false: no YouTube iframes)`);
  if (cfg.RowSeasonal !== false) problems.push(`RowSeasonal=${cfg.RowSeasonal} (expected false: date-dependent row)`);
  if (cfg.RowBecauseYouWatched !== false || cfg.RowBecauseYouLiked !== false || cfg.RowNewEpisodes !== false || cfg.FeaturedTag) {
    problems.push('optional home rows are enabled (expected deterministic rows: continue, latest, top10, mylist, genre)');
  }
  if (problems.length) throw new Error(`unexpected Jellyflix configuration (rerun tests/visual/setup.sh): ${problems.join('; ')}`);
  return cfg;
}

async function collectState(page) {
  return page.evaluate(async () => {
    const c = window.ApiClient;
    const uid = c.getCurrentUserId();
    const q = (opts) => c.getItems(uid, Object.assign({ Recursive: true, Fields: 'MediaSources', EnableImageTypes: 'None', EnableTotalRecordCount: true, Limit: 500 }, opts));
    const [m, s, ep] = await Promise.all([
      q({ IncludeItemTypes: 'Movie', SortBy: 'SortName' }),
      q({ IncludeItemTypes: 'Series', SortBy: 'SortName' }),
      c.getItems(uid, { Recursive: true, IncludeItemTypes: 'Episode', Limit: 1, EnableImages: false, EnableTotalRecordCount: true }),
    ]);
    const views = await c.getUserViews({}, uid);
    const series = (s.Items || []).map((i) => ({ id: i.Id, name: i.Name }));
    const seasons = [];
    if (series[0]) {
      const r = await c.getItems(uid, { ParentId: series[0].id, IncludeItemTypes: 'Season', SortBy: 'SortName', EnableImages: false });
      for (const x of (r.Items || [])) seasons.push({ id: x.Id, name: x.Name });
    }
    let historyEpisodeId = null;
    if (series[1]) {
      const r = await c.getItems(uid, { ParentId: series[1].id, Recursive: true, IncludeItemTypes: 'Episode', SortBy: 'IndexNumber', Limit: 1, EnableImages: false });
      historyEpisodeId = (r.Items && r.Items[0] && r.Items[0].Id) || null;
    }
    const libOf = (t) => ((views.Items || []).find((v) => v.CollectionType === t) || {}).Id || null;
    return {
      movies: (m.Items || []).map((i) => ({ id: i.Id, name: i.Name, mediaSources: (i.MediaSources || []).length })),
      series,
      seasonIds: seasons.map((x) => x.id),
      historyEpisodeId,
      counts: { movies: m.TotalRecordCount, series: s.TotalRecordCount, episodes: ep.TotalRecordCount },
      movieLib: libOf('movies'),
      showLib: libOf('tvshows'),
      userId: uid,
      serverId: c.serverId(),
    };
  });
}

function validateState(ids) {
  check(ids.userId, 'no signed-in user id');
  check(ids.serverId, 'no server id');
  check(ids.movieLib, 'Movies library not found in user views');
  check(ids.showLib, 'TV Shows library not found in user views');
  check(ids.counts.movies === EXPECTED.movies, `fixture movie count is ${ids.counts.movies}, movies.txt/setup expects ${EXPECTED.movies} (multi-version movie should group into 1)`);
  check(ids.counts.series === EXPECTED.series, `fixture series count is ${ids.counts.series}, expected ${EXPECTED.series}`);
  check(ids.counts.episodes === EXPECTED.episodes, `fixture episode count is ${ids.counts.episodes}, expected ${EXPECTED.episodes}`);
  for (const name of FIXTURE.series) {
    check(ids.series.some((s) => s.name === name), `fixture series missing: ${name}`);
  }
  const byName = new Map(ids.movies.map((m) => [m.name, m]));
  for (const name of ['Amber Road', 'Blue Horizon', 'Crimson Tide Line', 'Final Frontier']) {
    check(byName.has(name), `fixture movie missing: ${name}`);
  }
  check(byName.get('Amber Road').mediaSources >= 2, `Amber Road should have 2 media versions, got ${byName.get('Amber Road').mediaSources}`);
  check(ids.seasonIds.length === FIXTURE.seasonsPerSeries, `Alpha Station should have ${FIXTURE.seasonsPerSeries} seasons, got ${ids.seasonIds.length}`);
  check(ids.historyEpisodeId, 'no episode found for the watch-history fixture');
}

async function setUserState(page, ids) {
  const now = SERVER_NOW;
  // Touch the user data of every movie and series first. Jellyfin's
  // PlayCount sort puts items with a user-data row ahead of those without
  // one, so without this the local Top 10 order would depend on which items
  // earlier steps happened to touch (favorites/progress/player test).
  for (const id of [...ids.movies.map((m) => m.id), ...ids.series.map((s) => s.id)]) {
    await api(page, 'POST', `UserItems/${id}/UserData`, { Played: false, PlaybackPositionTicks: 0, PlayedPercentage: 0 });
  }
  // Favorites: Amber Road (old movie) + Bright Harbor (old series) -> My List
  // count 2, and no favorite is a NEW title (so the My List row never races
  // the genre row for a "wears the ribbon once per page" badge).
  for (const id of [ids.movies[0].id, ids.series[1].id]) {
    await api(page, 'POST', `UserFavoriteItems/${id}`);
  }
  // Continue Watching: 3 movies, newest first deterministic via LastPlayedDate.
  for (let i = 0; i < 3; i++) {
    await api(page, 'POST', `UserItems/${ids.movies[i].id}/UserData`, {
      PlaybackPositionTicks: 16000000,
      Played: false,
      LastPlayedDate: new Date(now - (i + 1) * 3600 * 1000).toISOString(),
    });
  }
  // One watched episode for the history panel (Bright Harbor S1E1, a day ago).
  await api(page, 'POST', `UserItems/${ids.historyEpisodeId}/UserData`, {
    PlaybackPositionTicks: 0,
    Played: true,
    LastPlayedDate: new Date(now - 24 * 3600 * 1000).toISOString(),
  });
}

async function verifyUserState(page, ids) {
  const resume = await api(page, 'GET', `UserItems/Resume?userId=${ids.userId}&limit=16&mediaTypes=Video`);
  const cont = (resume.Items || []).map((i) => i.Id);
  const expected = [ids.movies[0].id, ids.movies[1].id, ids.movies[2].id];
  check(cont.length === 3 && expected.every((id, i) => cont[i] === id),
    `Continue Watching order ${cont.join(',')} != expected ${expected.join(',')} (setup state failed?)`);
  const fav = await api(page, 'GET', `Items?Recursive=true&IncludeItemTypes=Movie,Series&Filters=IsFavorite&userId=${ids.userId}&Limit=50&EnableImages=false`);
  const favIds = (fav.Items || []).map((i) => i.Id).sort();
  const want = [ids.movies[0].id, ids.series[1].id].sort();
  check(JSON.stringify(favIds) === JSON.stringify(want), `favorites ${favIds.join(',')} != expected ${want.join(',')}`);
  return cont;
}

// ------------------------------------------------------------------ timing
async function timeHome(page) {
  await page.goto('about:blank');
  const t0 = Date.now();
  await page.goto(`${JF}/web/#/home`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('.nf-row:not(.is-loading) .nf-card:not(.nf-skel)', { timeout: 30000 })
    .catch(() => { throw new Error('timing: first home row did not load within 30000 ms'); });
  const first = Date.now() - t0;
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll('.nf-row')].filter((r) => r.getBoundingClientRect().top < innerHeight);
    return rows.length > 0 && rows.every((r) => !r.classList.contains('is-loading'));
  }, null, { timeout: 30000 }).catch(() => { throw new Error('timing: home rows in view did not finish loading within 30000 ms'); });
  return { firstRowMs: first, allRowsMs: Date.now() - t0 };
}

async function timeLibrary(page, href) {
  await page.goto('about:blank');
  const t0 = Date.now();
  await page.goto(`${JF}/web/${href}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.page:not(.hide) .card img, .page:not(.hide) .card .cardImageContainer[style*="url"]')].length > 0, null, { timeout: 30000 })
    .catch(() => { throw new Error(`timing: ${href} cards did not render within 30000 ms`); });
  return Date.now() - t0;
}

// ------------------------------------------------------------------ home
async function loadHome(page, size) {
  await goto(page, '#/home');
  await waitApp(page, size);
  await page.waitForSelector('.nf-row:not(.is-loading) .nf-card:not(.nf-skel), .amb-top10-item', { timeout: 30000 })
    .catch(() => { throw new Error('home: no loaded row cards'); });
}

async function assertHome(page, size, ids, continueIds) {
  await waitApp(page, size);
  if (size === 'tv') {
    await expectVisible(page.locator('.nf-tv-nav'), 'TV top navigation');
    const clock = norm(await page.locator('.nf-tv-clock').innerText());
    check(/\d/.test(clock), `TV navigation clock is empty: "${clock}"`);
    const labels = norm(await page.locator('.nf-tv-nav').innerText());
    check(/Movies/i.test(labels) && /TV Shows/i.test(labels) && /My List/i.test(labels),
      `TV nav missing Movies / TV Shows / My List: "${labels}"`);
    await expectVisible(page.locator('.amb-hero-slide.is-active .amb-hero-actions .amb-btn-primary'), 'TV hero primary button');
  } else if (size === 'desktop') {
    await expectVisible(page.locator('.nf-brand'), 'brand in header');
    await expectVisible(page.locator('.nf-nav'), 'desktop navigation');
    const navText = norm(await page.locator('.nf-nav').innerText());
    check(/Movies/i.test(navText) && /TV Shows/i.test(navText) && /My List/i.test(navText),
      `header nav missing Movies / TV Shows / My List: "${navText}"`);
    await expectVisible(page.locator('.amb-hero-slide.is-active .amb-hero-actions .amb-btn-primary'), 'hero Play/Resume button');
    await expectVisible(page.locator('.amb-hero-slide.is-active .amb-hero-actions .amb-btn-ghost'), 'hero More info button');
    check(await page.locator('.amb-hero iframe, .amb-hero .amb-hero-video').count() === 0, 'hero trailer iframe present although HeroTrailers=false');
    const hasTrailer = await page.locator('.amb-hero').first().evaluate((el) => el.classList.contains('has-trailer')).catch(() => false);
    check(!hasTrailer, 'hero has .has-trailer although HeroTrailers=false');
  } else {
    await expectVisible(page.locator('.nf-brand'), 'brand in phone header');
    await expectVisible(page.locator('.nf-chips'), 'phone chips navigation');
    const chips = norm(await page.locator('.nf-chips').innerText());
    check(/Movies/i.test(chips) && /My List/i.test(chips), `phone chips missing Movies / My List: "${chips}"`);
    const heroVisible = await page.locator('.amb-hero').first().isVisible().catch(() => false);
    check(!heroVisible, 'hero is visible on phone although HeroOnPhone=false');
  }

  const expectedRows = ['continue', `latest-${ids.movieLib}`, `latest-${ids.showLib}`, 'mylist', 'genre'];
  if (size === 'tv') {
    // The TV layout moves rows with transforms and keeps the page fixed to
    // the viewport, so scrolling does not trigger the lazy loader. Warm the
    // remaining rows the same way the TV remote does when navigating.
    await page.evaluate(() => {
      document.querySelectorAll('.nf-row.is-loading, .amb-top10').forEach((r) => { if (r._ambLoad) r._ambLoad(); });
    });
  }
  await scrollThrough(page);
  await page.waitForFunction((want) => {
    const has = (k) => {
      const rows = [...document.querySelectorAll('.nf-row')].filter((r) => r.getAttribute('data-row') === k);
      return rows.length > 0 && rows.every((r) => !r.classList.contains('is-loading'));
    };
    return want.every(has) && !document.querySelector('.nf-row.is-loading');
  }, expectedRows, { timeout: 30000 }).catch(async () => {
    const keys = await page.evaluate(() => [...document.querySelectorAll('.nf-row')].map((r) => `${r.getAttribute('data-row')}${r.classList.contains('is-loading') ? '(loading)' : ''}`));
    throw new Error(`home rows not ready: expected ${expectedRows.join(', ')}, have ${keys.join(', ')}`);
  });
  await page.locator('.amb-top10-item').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {
    throw new Error('Top 10 row did not render any card');
  });
  await page.waitForFunction(() => document.querySelectorAll('.amb-top10-item').length === 10, null, { timeout: 15000 })
    .catch(() => { throw new Error('Top 10 row does not contain 10 cards'); });

  const rowKeys = await page.evaluate(() => [...document.querySelectorAll('.amb-rows > .nf-row')].map((r) => r.getAttribute('data-row')));
  for (const k of expectedRows) check(rowKeys.includes(k), `home row missing: ${k} (rows: ${rowKeys.join(', ')})`);
  check(!rowKeys.some((k) => k && k.startsWith('season-')), `seasonal row present although RowSeasonal=false: ${rowKeys.filter((k) => k && k.startsWith('season-')).join(', ')}`);
  check(!rowKeys.includes('featured'), 'hand-picked row present although FeaturedTag is empty');

  const contIds = await page.evaluate(() => [...document.querySelectorAll('.nf-row[data-row="continue"] .nf-card:not(.nf-skel)')].map((c) => c.getAttribute('data-id')));
  check(JSON.stringify(contIds) === JSON.stringify(continueIds),
    `Continue Watching cards [${contIds.join(',')}] != API resume order [${continueIds.join(',')}]`);
  check(await page.locator('.nf-row[data-row="continue"] .nf-progress-fill').count() === 3, 'Continue Watching: expected 3 progress bars');

  const mylistIds = await page.evaluate(() => [...document.querySelectorAll('.nf-row[data-row="mylist"] .nf-card:not(.nf-skel)')].map((c) => c.getAttribute('data-id')).sort());
  const favWant = [ids.movies[0].id, ids.series[1].id].sort();
  check(JSON.stringify(mylistIds) === JSON.stringify(favWant), `My List row cards [${mylistIds.join(',')}] != favorites [${favWant.join(',')}]`);

  const top10 = await page.evaluate(() => [...document.querySelectorAll('.amb-top10-item')].map((a) => ({
    id: a.getAttribute('data-id'),
    num: ((a.querySelector('.amb-top10-num') || {}).textContent || '').trim(),
    poster: !!(a.querySelector('.amb-top10-poster') || {}).style && ((a.querySelector('.amb-top10-poster') || {}).style || {}).backgroundImage !== '',
  })));
  check(top10.length === 10, `Top 10 row has ${top10.length} cards, expected 10`);
  check(top10.every((it, i) => it.id && it.num === String(i + 1)), 'Top 10 cards missing data-id or 1..10 numerals');
  check(top10.every((it) => it.poster), 'Top 10 cards missing poster artwork');
  check(new Set(top10.map((it) => it.id)).size === 10, 'Top 10 contains duplicate ids');
  const top10Title = norm(await page.locator('.amb-top10-title').innerText());
  check(/Top 10/i.test(top10Title), `Top 10 title missing: "${top10Title}"`);

  const latestMovies = await page.locator(`.nf-row[data-row="latest-${ids.movieLib}"] .nf-card:not(.nf-skel)`).count();
  check(latestMovies === EXPECTED.movies, `New Movies row has ${latestMovies} cards, expected ${EXPECTED.movies}`);
  const latestShows = await page.locator(`.nf-row[data-row="latest-${ids.showLib}"] .nf-card:not(.nf-skel)`).count();
  check(latestShows === EXPECTED.series, `New TV Shows row has ${latestShows} cards, expected ${EXPECTED.series}`);

  // New badges: fixture dates are relative to the server clock and the
  // browser clock is frozen to that same time; at least one home card and at
  // most two ribbons per row must be visible.
  const ribbons = await page.locator('.amb-rows .nf-ribbon, .amb-top10 .nf-ribbon').count();
  check(ribbons >= 1, 'no NEW ribbons on home cards (fixture dates or clock alignment broken)');
  const perRow = await page.evaluate(() => [...document.querySelectorAll('.nf-row')].map((r) => r.querySelectorAll('.nf-ribbon').length));
  check(perRow.every((n) => n <= 2), `more than 2 ribbons in a row: ${perRow.join(', ')}`);

  return { rowKeys, ribbons, top10Count: top10.length };
}

async function captureHome(page, tracker, size, ids, continueIds) {
  return runStep(page, tracker, `${size}-home`, async () => {
    await loadHome(page, size);
    await settle(page, 1500);
    await assertHome(page, size, ids, continueIds);
    await normalizeRandomOrder(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitImages(page);
    await installFreeze(page);
    await page.waitForTimeout(200);
    await page.screenshot({ path: shotPath(`${size}-home.png`), fullPage: true, timeout: 30000 });
    compareImage(`${size}-home`, shotPath(`${size}-home.png`), path.join(BASE, `${size}-home.png`));
    if (size === 'desktop') {
      await targetShot(page, page.locator('.amb-top10'), 'desktop-home-top10');
      await targetShot(page, page.locator('.amb-rows > .nf-row[data-row="continue"]'), 'desktop-home-continue-row');
    }
  });
}

// ------------------------------------------------------------------ libraries
async function assertMoviesGrid(page, size, ids) {
  await waitApp(page, size);
  await page.waitForFunction((want) => document.querySelectorAll('.page:not(.hide) .card[data-id][data-type="Movie"]').length === want, EXPECTED.movies, { timeout: 30000 })
    .catch(async () => {
      const n = await page.locator('.page:not(.hide) .card[data-id][data-type="Movie"]').count();
      throw new Error(`Movies page shows ${n} movie cards, expected ${EXPECTED.movies}`);
    });
  await scrollThrough(page);
  await page.waitForFunction((want) => document.querySelectorAll('.page:not(.hide) .card[data-id][data-type="Movie"]').length === want, EXPECTED.movies, { timeout: 10000 })
    .catch(() => { throw new Error('Movies page card count changed after scrolling'); });
  const amberCards = await page.locator(`.page:not(.hide) .card[data-id="${ids.movies.find((m) => m.name === 'Amber Road').id}"]`).count();
  check(amberCards === 1, `Movies page should show Amber Road once, got ${amberCards} cards`);
  // Every card without a progress bar must get the "new" pass class .amb-nb.
  // In-progress cards are intentionally skipped on some layouts (the TV grid
  // marks them data-amb-card="progress"), so allow those to stay unmarked.
  await page.waitForFunction(() => {
    const cards = [...document.querySelectorAll('.page:not(.hide) .card[data-id][data-type="Movie"]')];
    return cards.length > 0 && cards.every((c) => c.classList.contains('amb-nb')
      || c.querySelector('[role="progressbar"], .itemProgressBar, .cardProgressBar, .itemLinearProgress'));
  }, null, { timeout: 20000 }).catch(() => {
    throw new Error('library NEW-badge pass did not mark every movie card without a progress bar (.card.amb-nb)');
  });
  const badges = await page.evaluate(() => ({
    total: document.querySelectorAll('.page:not(.hide) .card[data-id][data-type="Movie"]').length,
    marked: document.querySelectorAll('.page:not(.hide) .card.amb-nb').length,
  }));
  check(badges.marked >= badges.total - 3 && badges.marked >= 1, `expected at least ${badges.total - 3} NEW-badge cards, got ${badges.marked} of ${badges.total}`);
  const ribbons = await page.locator('.page:not(.hide) .card .nf-ribbon').count();
  check(ribbons >= 1 && ribbons <= 2, `Movies page should show 1-2 NEW ribbons, got ${ribbons}`);
  const noArt = await page.evaluate(() => [...document.querySelectorAll('.page:not(.hide) .card[data-type="Movie"]')].filter((card) => {
    const scal = card.querySelector('.cardScalable');
    const bg = scal ? getComputedStyle(scal).backgroundImage : '';
    if (bg && bg !== 'none') return false;
    // Jellyfin 12.4 draws library posters as <img>/<canvas> inside the card.
    const img = card.querySelector('.cardImageContainer img, img');
    if (img && img.naturalWidth > 0) return false;
    const ic = card.querySelector('.cardImageContainer');
    const icBg = ic ? getComputedStyle(ic).backgroundImage : '';
    return !(icBg && icBg !== 'none');
  }).length);
  check(noArt === 0, `${noArt} movie cards have no poster artwork (background image or loaded img)`);
}

async function assertShowsGrid(page, size) {
  await waitApp(page, size);
  await page.waitForFunction((want) => document.querySelectorAll('.page:not(.hide) .card[data-id][data-type="Series"]').length === want, EXPECTED.series, { timeout: 30000 })
    .catch(async () => {
      const n = await page.locator('.page:not(.hide) .card[data-id][data-type="Series"]').count();
      throw new Error(`TV Shows page shows ${n} series cards, expected ${EXPECTED.series}`);
    });
  await scrollThrough(page);
  // Native library cards show the unplayed-episode bubble; home-row cards
  // use .nf-count (checked on the home step).
  await page.waitForFunction(() => document.querySelectorAll('.page:not(.hide) .card[data-type="Series"] .countIndicator').length >= 1, null, { timeout: 15000 })
    .catch(() => { throw new Error('TV Shows page: episodes-left bubble (.countIndicator) missing'); });
  const counts = await page.evaluate(() => [...document.querySelectorAll('.page:not(.hide) .card[data-type="Series"] .countIndicator')].map((n) => (n.textContent || '').trim()));
  check(counts.length >= 1 && counts.every((t) => /^\d+\+?$/.test(t)), `invalid episodes-left bubbles: ${counts.join(',')}`);
  check(counts.some((t) => Number(t) > 0), `episodes-left bubbles should show unplayed episodes, got ${counts.join(',')}`);
}

async function captureLibrary(page, tracker, size, kind, ids) {
  const label = `${size}-${kind}`;
  await runStep(page, tracker, label, async () => {
    const libId = kind === 'movies' ? ids.movieLib : ids.showLib;
    const hash = kind === 'movies' ? `#/movies?topParentId=${libId}` : `#/tv?topParentId=${libId}`;
    await goto(page, hash);
    await waitApp(page, size);
    await page.waitForSelector('.page:not(.hide) .card[data-id]', { timeout: 30000 });
    if (kind === 'movies') await assertMoviesGrid(page, size, ids);
    else await assertShowsGrid(page, size);
    await settle(page, 800);
    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitImages(page);
    await installFreeze(page);
    await page.waitForTimeout(150);
    await page.screenshot({ path: shotPath(`${size}-${kind}.png`), fullPage: true, timeout: 30000 });
    compareImage(`${size}-${kind}`, shotPath(`${size}-${kind}.png`), path.join(BASE, `${size}-${kind}.png`));
  });
}

// ------------------------------------------------------------------ details
async function assertMovieDetails(page, ids) {
  const amber = ids.movies.find((m) => m.name === 'Amber Road');
  await page.waitForSelector('.itemDetailPage.amb-nf:not(.hide)', { timeout: 30000 })
    .catch(() => { throw new Error('movie details page did not get the amb-nf skin'); });
  const pageLoc = page.locator('.itemDetailPage:not(.hide)').first();
  await expectVisible(pageLoc.locator('.amb-nf-badge-row .amb-nf-type-badge'), 'type badge');
  const typeBadge = norm(await pageLoc.locator('.amb-nf-badge-row .amb-nf-type-badge').innerText());
  check(/Film/i.test(typeBadge), `movie type badge should say Film, got "${typeBadge}"`);

  await page.waitForFunction(() => {
    const badges = [...document.querySelectorAll('.itemDetailPage:not(.hide) .amb-nf-meta .amb-nf-tech-badge')].map((b) => (b.textContent || '').trim().toUpperCase());
    return badges.includes('VFQ') && badges.includes('VFF') && badges.includes('CC');
  }, null, { timeout: 20000 }).catch(async () => {
    const got = await page.locator('.itemDetailPage:not(.hide) .amb-nf-meta .amb-nf-tech-badge').allInnerTexts();
    throw new Error(`movie tech badges should include VFQ, VFF and CC; got: ${got.join(', ')}`);
  });

  // Track pickers: audio (3) and subtitles (>=3) with readable French dub labels.
  await page.waitForFunction(() => document.querySelectorAll('.itemDetailPage:not(.hide) .amb-nf-tracks .amb-nf-track-btn').length === 2, null, { timeout: 20000 })
    .catch(() => { throw new Error('expected 2 track pickers (Audio, Subtitles) on movie details'); });
  await page.waitForFunction(() => {
    const btns = [...document.querySelectorAll('.itemDetailPage:not(.hide) .amb-nf-tracks .amb-nf-track-btn')];
    const audio = btns.find((b) => /Audio/i.test(b.textContent || ''));
    const subs = btns.find((b) => /Subtitles/i.test(b.textContent || ''));
    return btns.length === 2 && audio && subs && /VFQ/.test(audio.textContent || '') && /VFQ|Off|None/i.test(subs.textContent || '');
  }, null, { timeout: 20000 }).catch(async () => {
    const got = await page.locator('.itemDetailPage:not(.hide) .amb-nf-tracks .amb-nf-track-btn').allInnerTexts();
    throw new Error(`track pickers did not resolve labels (audio VFQ value, subtitles VFQ/Off): ${got.map(norm).join(' | ')}`);
  });
  const trackBtns = pageLoc.locator('.amb-nf-tracks .amb-nf-track-btn');
  const audioBtn = trackBtns.filter({ hasText: /Audio/i }).first();
  const subBtn = trackBtns.filter({ hasText: /Subtitles/i }).first();
  await audioBtn.click();
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('.itemDetailPage:not(.hide) .amb-nf-track-btn')].find((x) => /Audio/i.test(x.textContent || ''));
    return b && b.getAttribute('aria-expanded') === 'true';
  }, null, { timeout: 5000 }).catch(() => { throw new Error('audio track picker did not open'); });
  const audioMenu = pageLoc.locator('.amb-nf-track-menu:not([hidden])');
  await expectVisible(audioMenu, 'audio track menu options', 5000);
  const audioTexts = (await audioMenu.locator('.amb-nf-track-opt').allInnerTexts()).map(norm);
  check(audioTexts.length === 3, `audio track picker should list 3 tracks, got ${audioTexts.length}: ${audioTexts.join(' | ')}`);
  const audioJoined = audioTexts.join(' | ');
  check(/VFQ/.test(audioJoined) && /VFF/.test(audioJoined) && /English/i.test(audioJoined), `audio track labels missing VFQ/VFF/English: ${audioJoined}`);
  await pageLoc.locator('.amb-nf-tracks').screenshot({ path: path.join(OUT, 'targets', 'desktop-details-tracks-open.png') }).catch(() => {});
  // Close by clicking the picker button again. Escape would trigger the TV
  // layout's Back handler (on TV, Back should close the picker instead of
  // leaving the page, but that is a separate navigation concern).
  const closePicker = async (btn, what) => {
    await page.waitForTimeout(350);
    await btn.click();
    await page.waitForFunction(() => !document.querySelector('.itemDetailPage:not(.hide) .amb-nf-track-menu:not([hidden])'), null, { timeout: 5000 })
      .catch(() => { throw new Error(`clicking the ${what} picker again did not close its menu`); });
  };
  await closePicker(audioBtn, 'audio');

  await subBtn.click();
  await expectVisible(pageLoc.locator('.amb-nf-track-menu:not([hidden])'), 'subtitle track menu options', 5000);
  const subTexts = (await pageLoc.locator('.amb-nf-track-menu:not([hidden]) .amb-nf-track-opt').allInnerTexts()).map(norm);
  check(subTexts.length >= 3, `subtitle track picker should list at least 3 tracks, got ${subTexts.length}: ${subTexts.join(' | ')}`);
  const subJoined = subTexts.join(' | ');
  check(/VFQ/.test(subJoined) && /VFF/.test(subJoined) && /SDH/.test(subJoined), `subtitle track labels missing VFQ/VFF/SDH: ${subJoined}`);
  await closePicker(subBtn, 'subtitle');

  // Multi-version selector: Amber Road has 1080p and 720p versions.
  const srcSel = pageLoc.locator('select.selectSource, #selectSource').first();
  await expectVisible(srcSel, 'version selector for the multi-version movie');
  const versionOptions = await srcSel.locator('option').count();
  check(versionOptions >= 2, `version selector lists ${versionOptions} option(s), expected 2 versions`);
  const srcBox = await srcSel.boundingBox();
  check(srcBox && srcBox.width > 20 && srcBox.height > 10, 'version selector is not laid out visibly');

  // Primary action (Resume because the fixture is in progress) and thumbs.
  const primary = pageLoc.locator('.mainDetailButtons .btnResume, .mainDetailButtons .btnPlay').first();
  await expectVisible(primary, 'details Play/Resume button');
  const primaryText = norm(await primary.innerText());
  check(/Resume/i.test(primaryText), `expected Resume for a partially watched movie, got "${primaryText}"`);
  await page.waitForFunction(() => document.querySelectorAll('.itemDetailPage:not(.hide) .mainDetailButtons .nf-thumb').length === 2, null, { timeout: 15000 })
    .catch(() => { throw new Error('details page should show 2 thumb buttons (like / dislike)'); });
  check(amber && amber.mediaSources >= 2, 'fixture precondition: Amber Road must have 2 versions');
  return { versionOptions, audioTexts, subTexts };
}

async function captureMovieDetails(page, tracker, size, ids) {
  const amber = ids.movies.find((m) => m.name === 'Amber Road');
  await runStep(page, tracker, `${size}-movie-details`, async () => {
    await goto(page, `#/details?id=${amber.id}&serverId=${ids.serverId}`);
    await waitApp(page, size);
    const details = await assertMovieDetails(page, ids);
    await settle(page, 800);
    await normalizeRandomOrder(page);
    if (size === 'desktop') {
      await targetShot(page, page.locator('.itemDetailPage:not(.hide) .amb-nf-meta'), 'desktop-details-meta');
      await targetShot(page, page.locator('.itemDetailPage:not(.hide) .amb-nf-tracks'), 'desktop-details-tracks');
      await targetShot(page, page.locator('.itemDetailPage:not(.hide) .amb-nf-badge-row'), 'desktop-details-badges');
    }
    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitImages(page);
    await installFreeze(page);
    await page.waitForTimeout(150);
    await page.screenshot({ path: shotPath(`${size}-movie-details.png`), fullPage: true, timeout: 30000 });
    compareImage(`${size}-movie-details`, shotPath(`${size}-movie-details.png`), path.join(BASE, `${size}-movie-details.png`));
    if (size === 'desktop') {
      fs.writeFileSync(path.join(OUT, 'shots', 'desktop-details-audio-options.txt'), details.audioTexts.concat(details.subTexts).join('\n'));
    }
  });
}

async function assertSeriesDetails(page, ids, interactive) {
  await page.waitForSelector('.itemDetailPage.amb-nf:not(.hide) .amb-eps .amb-eps-row', { timeout: 30000 })
    .catch(() => { throw new Error('series details page did not render the Episodes block (.amb-eps-row)'); });
  await page.waitForFunction(() => document.querySelectorAll('.itemDetailPage:not(.hide) .amb-eps-row').length === 4, null, { timeout: 20000 })
    .catch(async () => {
      const n = await page.locator('.itemDetailPage:not(.hide) .amb-eps-row').count();
      throw new Error(`series Episodes block shows ${n} rows, expected 4`);
    });
  const box = page.locator('.itemDetailPage:not(.hide) .amb-eps').first();
  await expectVisible(box.locator('.amb-eps-select'), 'season selector');
  const opts = await box.locator('.amb-eps-opt').allInnerTexts();
  check(opts.length === 2, `season selector should list 2 seasons, got ${opts.length}`);
  check(opts.every((t) => /Season/i.test(t) && /\d\/4/.test(t)), `season options missing watched counts: ${opts.map(norm).join(' | ')}`);
  await expectVisible(box.locator('.amb-eps-season-seen'), 'mark-season-watched button');
  const first = box.locator('.amb-eps-row').first();
  const firstLabel = norm(await first.getAttribute('aria-label'));
  check(/^Episode 1\b/i.test(firstLabel), `first episode row aria-label should start with "Episode 1", got "${firstLabel}"`);
  check(norm(await first.locator('.amb-eps-idx').innerText()) === '1', 'first episode row index is not 1');
  check(norm(await first.locator('.amb-eps-title').innerText()).length > 0, 'first episode row has no title');
  check(await first.locator('.amb-eps-seen').count() === 1, 'first episode row has no watched toggle');
  check(await first.locator('.amb-eps-thumb').count() === 1, 'first episode row has no thumbnail');
  if (!interactive) return {};

  // Switch to Season 2 and back using the picker.
  const select = box.locator('.amb-eps-select');
  const menu = box.locator('.amb-eps-menu');
  const beforeSeason = norm(await select.innerText());
  // The picker ignores a click within 300 ms of the previous one (TV remote
  // Enter echo guard), so wait before reopening it after choosing an option.
  const openSeasonMenu = async () => {
    await page.waitForTimeout(380);
    await select.click();
    await expectVisible(menu, 'season menu');
  };
  const pickSeason = async (n) => {
    await openSeasonMenu();
    const opts = menu.locator('.amb-eps-opt');
    const idx = await opts.evaluateAll((els, name) => els.findIndex((el) => ((el.querySelector('.amb-eps-opt-name') || {}).textContent || '').trim() === name), `Season ${n}`);
    check(idx >= 0, `season menu does not contain "Season ${n}"`);
    await opts.nth(idx).click();
    await page.waitForFunction((name) => {
      const txt = ((document.querySelector('.itemDetailPage:not(.hide) .amb-eps-select .amb-eps-select-txt') || {}).textContent || '').trim();
      return txt === name;
    }, `Season ${n}`, { timeout: 10000 }).catch(() => { throw new Error(`season picker did not switch to Season ${n}`); });
    await page.waitForFunction(() => document.querySelectorAll('.itemDetailPage:not(.hide) .amb-eps-row').length === 4, null, { timeout: 15000 });
  };
  if (beforeSeason.includes('Season 2')) await pickSeason(1);
  await pickSeason(2);
  await pickSeason(1);

  // Watched toggle on the first episode: on, then back off.
  const seenBtn = box.locator('.amb-eps-row').first().locator('.amb-eps-seen');
  await seenBtn.click();
  await page.waitForFunction(() => {
    const row = document.querySelector('.itemDetailPage:not(.hide) .amb-eps-row');
    const b = row && row.querySelector('.amb-eps-seen');
    return row && row.classList.contains('is-played') && b && b.getAttribute('aria-pressed') === 'true' && !b.disabled;
  }, null, { timeout: 15000 }).catch(() => { throw new Error('watched toggle did not mark the first episode watched'); });
  await box.locator('.amb-eps-row').first().locator('.amb-eps-seen').click();
  await page.waitForFunction(() => {
    const row = document.querySelector('.itemDetailPage:not(.hide) .amb-eps-row');
    const b = row && row.querySelector('.amb-eps-seen');
    return row && !row.classList.contains('is-played') && b && b.getAttribute('aria-pressed') === 'false' && !b.disabled;
  }, null, { timeout: 15000 }).catch(() => { throw new Error('watched toggle did not restore the first episode to unwatched'); });
  return { season: beforeSeason };
}

async function captureSeriesDetails(page, tracker, size, ids) {
  await runStep(page, tracker, `${size}-series-details`, async () => {
    await goto(page, `#/details?id=${ids.series[0].id}&serverId=${ids.serverId}`);
    await waitApp(page, size);
    await assertSeriesDetails(page, ids, size === 'desktop');
    await settle(page, 800);
    await normalizeRandomOrder(page);
    if (size === 'desktop') {
      await targetShot(page, page.locator('.itemDetailPage:not(.hide) .amb-eps'), 'desktop-series-episodes');
    }
    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitImages(page);
    await installFreeze(page);
    await page.waitForTimeout(150);
    await page.screenshot({ path: shotPath(`${size}-series-details.png`), fullPage: true, timeout: 30000 });
    compareImage(`${size}-series-details`, shotPath(`${size}-series-details.png`), path.join(BASE, `${size}-series-details.png`));
  });

  if (size === 'desktop') {
    await runStep(page, tracker, 'desktop-season-page', async () => {
      await goto(page, `#/details?id=${ids.seasonIds[0]}&serverId=${ids.serverId}`);
      await waitApp(page, size);
      await page.waitForFunction(() => document.querySelectorAll('.itemDetailPage:not(.hide) .listItem[data-type="Episode"].amb-ep').length === 4, null, { timeout: 30000 })
        .catch(async () => {
          const n = await page.locator('.itemDetailPage:not(.hide) .listItem[data-type="Episode"].amb-ep').count();
          throw new Error(`season page shows ${n} redesigned episode rows, expected 4`);
        });
      await settle(page, 900);
      await page.waitForFunction(() => {
        const rows = [...document.querySelectorAll('.itemDetailPage:not(.hide) .listItem.amb-ep')];
        return rows.length === 4 && rows.every((r) => r.querySelector('.amb-ep-label') && r.querySelector('.amb-ep-num') && r.querySelector('.amb-ep-title') && r.querySelector('.amb-ep-dur'));
      }, null, { timeout: 15000 }).catch(() => { throw new Error('season episode rows missing label/number/title/duration'); });
      const labels = await page.locator('.itemDetailPage:not(.hide) .listItem.amb-ep .amb-ep-label').allInnerTexts();
      check(labels.every((t, i) => norm(t) === `Episode ${i + 1}`), `season episode labels wrong: ${labels.map(norm).join(', ')}`);
      // 4 s clips round to 0 min, so .amb-ep-dur is intentionally empty here;
      // require the runtime element on every row and the native media info.
      const durs = await page.locator('.itemDetailPage:not(.hide) .listItem.amb-ep .amb-ep-dur').count();
      check(durs === 4, `season episode rows should each have an .amb-ep-dur element, got ${durs}`);
      const mediaInfo = await page.locator('.itemDetailPage:not(.hide) .listItem.amb-ep .listItemMediaInfo').count();
      check(mediaInfo === 4, `season episode rows should each have native media info, got ${mediaInfo}`);
      await targetShot(page, page.locator('.itemDetailPage:not(.hide) .listItem.amb-ep').first(), 'desktop-season-episode-row');
    });

    await runStep(page, tracker, 'desktop-upcoming-episodes', async () => {
      const season = await page.evaluate(async (id) => {
        const c = window.ApiClient;
        const uid = c.getCurrentUserId();
        const seasons = (await c.getSeasons(id, { userId: uid })).Items || [];
        const s = seasons.filter((x) => x.IndexNumber !== 0)[0] || seasons[0];
        const eps = (await c.getEpisodes(id, { seasonId: s.Id, userId: uid, fields: 'IndexNumber' })).Items || [];
        return {
          id: s.Id,
          number: s.IndexNumber || 1,
          name: s.Name,
          max: eps.reduce((m, e) => Math.max(m, e.IndexNumber || 0), 0)
        };
      }, ids.series[0].id);
      const day = 86400000;
      const now = await page.evaluate(() => Date.now());
      const mock = [8, 15, 22].map((days, i) => {
        const d = new Date(now + days * day);
        const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        return {
          Id: (i + 1).toString(16).padStart(32, 'a'),
          Name: i === 1 ? 'The Next Chapter' : '',
          IndexNumber: season.max + 1 + i,
          ParentIndexNumber: season.number,
          SeasonId: null,
          SeasonName: season.name,
          PremiereDate: d.toISOString(),
          AirDate: ymd,
          Overview: '',
          IsUpcoming: true
        };
      });
      const matcher = '**/Jellyflix/Upcoming/**';
      const handler = (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mock)
      });
      await page.route(matcher, handler);
      try {
        await goto(page, `#/details?id=${ids.series[0].id}&serverId=${ids.serverId}`);
        await waitApp(page, size);
        await page.waitForFunction(() => document.querySelectorAll('.amb-eps-row.is-upcoming').length === 3, null, { timeout: 20000 })
          .catch(async () => {
            const n = await page.locator('.amb-eps-row.is-upcoming').count();
            throw new Error(`expected 3 upcoming episode rows, got ${n}`);
          });
        const info = await page.evaluate(() => ({
          rows: document.querySelectorAll('.amb-eps-row').length,
          playable: document.querySelectorAll('.amb-eps-row:not(.is-upcoming)').length,
          pills: document.querySelectorAll('.amb-eps-row.is-upcoming .amb-eps-air-pill').length,
          badges: [...document.querySelectorAll('.amb-eps-row.is-upcoming .amb-eps-up-badge')].map((n) => n.textContent.trim()),
          relative: [...document.querySelectorAll('.amb-eps-row.is-upcoming .amb-eps-up-in')].map((n) => n.textContent.trim()),
          texts: [...document.querySelectorAll('.amb-eps-row.is-upcoming')].map((n) => n.innerText.replace(/\s+/g, ' ').trim()),
          interactive: document.querySelectorAll('.amb-eps-row.is-upcoming[role="button"], .amb-eps-row.is-upcoming[tabindex], .amb-eps-row.is-upcoming .amb-eps-play, .amb-eps-row.is-upcoming .amb-eps-seen').length,
          total: (document.querySelector('.amb-eps-total') || {}).textContent || ''
        }));
        check(info.rows === info.playable + 3, `upcoming rows should be added to the 4 physical rows, got ${info.playable} + 3 != ${info.rows}`);
        check(info.playable === 4, `expected 4 playable rows, got ${info.playable}`);
        check(info.pills === 3, `expected 3 air-date pills, got ${info.pills}`);
        check(info.badges.every((b) => /UPCOMING/i.test(b)), `upcoming badges wrong: ${info.badges.join(', ')}`);
        check(info.relative[0] === 'in 8 days' && info.relative[1] === 'in 15 days' && info.relative[2] === 'in 22 days',
          `relative air dates wrong: ${info.relative.join(', ')}`);
        check(/TBA/.test(info.texts[0]) && /The Next Chapter/.test(info.texts[1]), 'upcoming titles missing TBA / metadata name');
        check(/Airs - /.test(info.texts[0]), 'upcoming row has no air date');
        check(info.interactive === 0, 'upcoming rows must not be playable, focusable or have watched controls');
        check(!/\b11\b/.test(info.total), `upcoming episodes must not be counted in watched totals: ${info.total}`);
      } finally {
        await page.unroute(matcher, handler);
      }
    });
  }
}

// ------------------------------------------------------------------ lists
async function captureMyList(page, tracker, size, ids) {
  await runStep(page, tracker, `${size}-mylist`, async () => {
    await goto(page, `#/list?type=Movie,Series&IsFavorite=true&serverId=${ids.serverId}`);
    await waitApp(page, size);
    const want = [ids.movies[0].id, ids.series[1].id].sort();
    await page.waitForFunction((want) => {
      const ids = [...document.querySelectorAll('.page:not(.hide) .card[data-id]')].map((c) => c.getAttribute('data-id')).sort();
      return ids.length === want.length && want.every((id, i) => ids[i] === id);
    }, want, { timeout: 30000 }).catch(async () => {
      const got = await page.evaluate(() => [...document.querySelectorAll('.page:not(.hide) .card[data-id]')].map((c) => c.getAttribute('data-id')));
      throw new Error(`My List page cards [${got.join(',')}] != favorites [${want.join(',')}]`);
    });
    await settle(page, 800);
    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitImages(page);
    await installFreeze(page);
    await page.waitForTimeout(150);
    await page.screenshot({ path: shotPath(`${size}-mylist.png`), fullPage: true, timeout: 30000 });
    compareImage(`${size}-mylist`, shotPath(`${size}-mylist.png`), path.join(BASE, `${size}-mylist.png`));
  });
}

async function captureSearch(page, tracker, size) {
  await runStep(page, tracker, `${size}-search`, async () => {
    await goto(page, '#/search?query=a');
    await waitApp(page, size);
    await page.waitForSelector('.page:not(.hide) .card[data-id]', { timeout: 30000 })
      .catch(() => { throw new Error('search page rendered no result cards for "a"'); });
    await settle(page, 800);
    const n = await page.locator('.page:not(.hide) .card[data-id]').count();
    check(n >= 1, 'search page has no result cards');
    await scrollThrough(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitImages(page);
    await installFreeze(page);
    await page.waitForTimeout(150);
    await page.screenshot({ path: shotPath(`${size}-search.png`), fullPage: true, timeout: 30000 });
    compareImage(`${size}-search`, shotPath(`${size}-search.png`), path.join(BASE, `${size}-search.png`));
  });
}

// ------------------------------------------------------------------ preview
async function previewTest(page, tracker) {
  await runStep(page, tracker, 'desktop-preview', async () => {
    await loadHome(page, 'desktop');
    await settle(page, 500);
    const card = page.locator('.nf-row:not(.is-loading) .nf-card:not(.nf-skel)').first();
    await expectVisible(card, 'first home card for hover preview');
    const cardId = await card.getAttribute('data-id');
    const cardLabel = norm(await card.getAttribute('aria-label'));
    const box = await card.boundingBox();
    check(box && box.width > 40 && box.height > 40, 'hover target has no layout box');
    await page.mouse.move(box.x + box.width / 2 - 5, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('.amb-nfp.is-open', { timeout: 10000 }).catch(() => {
      throw new Error('hover preview (.amb-nfp.is-open) did not open on the first home card');
    });
    await page.waitForFunction(() => {
      const n = document.querySelector('.amb-nfp.is-open');
      return !!(n && n.querySelector('.amb-nfp-play') && n.querySelector('.amb-nfp-name'));
    }, null, { timeout: 10000 }).catch(() => { throw new Error('hover preview opened without name/Play pill'); });
    const preview = page.locator('.amb-nfp.is-open');
    const name = norm(await preview.locator('.amb-nfp-name').innerText());
    check(cardLabel && name && cardLabel.includes(name), `preview name "${name}" does not match hovered card "${cardLabel}"`);
    await expectVisible(preview.locator('.amb-nfp-play'), 'preview Play pill');
    const quick = await preview.locator('.amb-nfp-list, .amb-nfp-watched, .amb-nfp-remove').count();
    check(quick >= 1, 'preview is missing its quick action buttons');
    // The overlay must be positioned over the hovered card and inside the viewport.
    const pbox = await preview.boundingBox();
    const vp = page.viewportSize();
    check(pbox && pbox.width >= 250 && pbox.height >= 120, 'preview box has an unexpected size');
    check(pbox.x >= -1 && pbox.y >= -1 && pbox.x + pbox.width <= vp.width + 1 && pbox.y + pbox.height <= vp.height + 1,
      `preview box (${Math.round(pbox.x)},${Math.round(pbox.y)} ${Math.round(pbox.width)}x${Math.round(pbox.height)}) is outside the viewport`);
    check(pbox.x < box.x + box.width && pbox.x + pbox.width > box.x && pbox.y < box.y + box.height && pbox.y + pbox.height > box.y,
      `preview box does not overlap the hovered card ${cardId}`);
    await installFreeze(page);
    await page.waitForTimeout(350);
    await page.screenshot({ path: shotPath('desktop-preview.png'), fullPage: false, timeout: 30000 });
    compareImage('desktop-preview', shotPath('desktop-preview.png'), path.join(BASE, 'desktop-preview.png'));
    await targetShot(page, preview, 'desktop-preview-card', { scroll: false });
    await page.mouse.move(5, 5);
    await page.waitForTimeout(350);
    check(await page.locator('.amb-nfp.is-open').count() === 0, 'hover preview did not close after moving the mouse away');
  });
}

// ------------------------------------------------------------------ header panels
async function openProfileMenu(page) {
  const btn = page.locator('.nf-profile-btn').first();
  await expectVisible(btn, 'profile button in header');
  const isOpen = () => page.evaluate(() => !!document.querySelector('.nf-profile-menu:not([hidden])'));
  if (await isOpen()) return;
  await btn.hover();
  try {
    await poll(isOpen, { timeout: 1500, interval: 100, message: 'profile menu did not open' });
  } catch {
    await btn.click();
    await page.waitForFunction(() => !!document.querySelector('.nf-profile-menu:not([hidden])'), null, { timeout: 3000 })
      .catch(() => { throw new Error('profile menu did not open on hover or click'); });
  }
}

async function panelsTest(page, tracker) {
  await runStep(page, tracker, 'desktop-profile-panels', async () => {
    await loadHome(page, 'desktop');
    await settle(page, 500);
    await installFreeze(page);
    await openProfileMenu(page);
    const historyItem = page.getByRole('menuitem', { name: /Watch history/i }).first();
    await expectVisible(historyItem, 'Watch history item in the profile menu', 5000);
    await historyItem.click();
    const hist = page.locator('.nf-panel.nf-panel-history');
    await expectVisible(hist, 'watch history panel');
    await page.waitForFunction(() => {
      const p = document.querySelector('.nf-panel.nf-panel-history');
      return !!(p && p.querySelectorAll('.nf-hi-item').length >= 1 && !p.querySelector('.nf-hi-empty'));
    }, null, { timeout: 15000 }).catch(() => { throw new Error('watch history panel did not list the watched episode'); });
    const chips = await hist.locator('.nf-choice').count();
    check(chips === 3, `watch history filter chips: expected 3, got ${chips}`);
    await hist.locator('.nf-panel-close').click();
    await page.waitForFunction(() => !document.querySelector('.nf-panel-history'), null, { timeout: 5000 })
      .catch(() => { throw new Error('watch history panel did not close'); });

    await openProfileMenu(page);
    const meItem = page.getByRole('menuitem', { name: /Language and playback/i }).first();
    await expectVisible(meItem, 'Language and playback item in the profile menu', 5000);
    await meItem.click();
    const me = page.locator('.nf-panel.nf-panel-me');
    await expectVisible(me, 'language & playback panel');
    await page.waitForFunction(() => {
      const p = document.querySelector('.nf-panel.nf-panel-me');
      const labels = p ? [...p.querySelectorAll('.nf-choice-label')].map((n) => (n.textContent || '').trim()) : [];
      return labels.includes('Quebec French') && labels.includes('France French') && labels.includes('Original version') && labels.includes('Automatic');
    }, null, { timeout: 15000 }).catch(() => { throw new Error('language & playback panel did not list the audio version choices'); });

    // Save VFQ through the panel and verify through the API, then restore Auto.
    try {
      await me.locator('.nf-choice').filter({ hasText: 'Quebec French' }).first().click();
      await poll(async () => (await api(page, 'GET', 'Jellyflix/Me')).Audio === 'VFQ', { timeout: 10000, interval: 200, message: 'choosing Quebec French did not save Audio=VFQ' });
      await me.locator('.nf-choice').filter({ hasText: 'Automatic' }).first().click();
      await poll(async () => (await api(page, 'GET', 'Jellyflix/Me')).Audio === '', { timeout: 10000, interval: 200, message: 'choosing Automatic did not restore Audio=""' });
    } finally {
      await api(page, 'POST', 'Jellyflix/Me', { Audio: '' }).catch(() => {});
    }
    await me.locator('.nf-panel-close').click();
    await page.waitForFunction(() => !document.querySelector('.nf-panel-me'), null, { timeout: 5000 })
      .catch(() => { throw new Error('language & playback panel did not close'); });
  });
}

// ------------------------------------------------------------------ config page
async function openConfigPage(page) {
  await goto(page, '#/configurationpage?name=Jellyflix');
  await page.waitForSelector('#JellyflixConfigPage .amb-cfg-tab', { timeout: 30000 })
    .catch(() => { throw new Error('plugin configuration page did not render'); });
  await page.waitForFunction(() => {
    const el = document.querySelector('#Top10Source');
    return !!el && el.value === 'Local';
  }, null, { timeout: 20000 }).catch(() => { throw new Error('plugin configuration did not finish loading (Top10Source != Local)'); });
}

async function configTab(page, tab) {
  await page.locator(`#JellyflixConfigPage .amb-cfg-tab[data-tab="${tab}"]`).click();
  await expectVisible(page.locator(`#JellyflixConfigPage .amb-cfg-section[data-tab="${tab}"].is-active`), `config tab ${tab}`);
}

async function spinnerVisible(page) {
  return page.evaluate(() => {
    const sels = ['.spinner', '.mdl-spinner', '.loading-spinner', '[role="progressbar"]', '#divLoading', '.docspinner'];
    return sels.some((sel) => [...document.querySelectorAll(sel)].some((el) => {
      const st = getComputedStyle(el);
      return el.getClientRects().length > 0 && st.display !== 'none' && st.visibility !== 'hidden' && parseFloat(st.opacity || '1') > 0;
    }));
  });
}

async function waitNoSpinner(page, timeout = 8000, where = '') {
  try {
    await poll(async () => !(await spinnerVisible(page)), { timeout, interval: 100, message: 'loading spinner' });
  } catch {
    throw new Error(`loading spinner still visible ${where || 'after saving configuration'}`);
  }
}

async function submitConfig(page, { expectOk = true, timeout = 15000 } = {}) {
  const submit = page.locator('#JellyflixConfigForm button[type="submit"], #JellyflixConfigForm .amb-cfg-save button').first();
  await expectVisible(submit, 'configuration Save button');
  if (!expectOk) {
    await submit.click();
    return null;
  }
  const pattern = `**/Plugins/${BUILD.guid}/Configuration`;
  let response;
  try {
    [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes(`/Plugins/${BUILD.guid}/Configuration`), { timeout }),
      submit.click(),
    ]);
  } catch (e) {
    throw new Error(`Save did not send POST /Plugins/${BUILD.guid}/Configuration within ${timeout} ms (native validation blocked the form, or the submit handler failed)`);
  }
  check(response.ok(), `saving configuration returned HTTP ${response.status()}`);
  await waitNoSpinner(page, 8000, 'after saving configuration');
  return response;
}

async function configPageTest(page, tracker, ids) {
  await runStep(page, tracker, 'desktop-config-page', async () => {
    const original = await getConfig(page);
    check(original.RowMyList === true, 'fixture precondition: RowMyList should be true in setup config');
    try {
      await openConfigPage(page);
      // Accessible names on ordinary checkboxes.
      await configTab(page, 'home');
      const trailers = page.getByRole('checkbox', { name: /Play trailers in the billboard/i });
      await expectVisible(trailers, 'HeroTrailers checkbox with accessible name "Play trailers in the billboard"', 8000);
      check(!(await trailers.first().isChecked()), 'HeroTrailers should be off in the fixture config');
      const streaming = page.getByRole('checkbox', { name: /Streaming-style rows/i });
      await expectVisible(streaming, 'StreamingHome checkbox with accessible name', 8000);
      check(await streaming.first().isChecked(), 'StreamingHome should be on');
      await page.waitForTimeout(300);
      await targetShot(page, page.locator('#JellyflixConfigPage .amb-cfg-section[data-tab="home"]'), 'desktop-config-home');

      // Row-order checkbox: accessible name and toggle off/save/reload/on.
      await configTab(page, 'rows');
      const rowList = page.locator('#JellyflixConfigPage #RowOrder');
      const rowToggle = page.getByRole('checkbox', { name: /My List/i }).first();
      await expectVisible(rowToggle, 'RowMyList checkbox with an accessible name containing "My List"', 8000);
      check(await rowToggle.isChecked(), 'RowMyList should start checked');
      await setChecked(rowToggle, false);
      await submitConfig(page);
      await poll(async () => (await getConfig(page)).RowMyList === false, { timeout: 10000, interval: 250, message: 'RowMyList=false was not persisted' });

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#JellyflixConfigPage .amb-cfg-tab', { timeout: 30000 });
      await page.waitForFunction(() => document.querySelector('#Top10Source')?.value === 'Local', null, { timeout: 20000 });
      await configTab(page, 'rows');
      const rowToggle2 = page.getByRole('checkbox', { name: /My List/i }).first();
      await expectVisible(rowToggle2, 'RowMyList checkbox after reload');
      check(!(await rowToggle2.isChecked()), 'RowMyList should still be unchecked after reload');
      await setChecked(rowToggle2, true);
      await submitConfig(page);
      await poll(async () => (await getConfig(page)).RowMyList === true, { timeout: 10000, interval: 250, message: 'RowMyList=true was not persisted' });

      // BrandLogoUrl accepts the server-relative /logo.png without native URL validation blocking submit.
      await configTab(page, 'brand');
      const logoInput = page.locator('#JellyflixConfigPage #BrandLogoUrl');
      await expectVisible(logoInput, 'BrandLogoUrl input');
      await logoInput.fill('/logo.png');
      await submitConfig(page);
      await poll(async () => (await getConfig(page)).BrandLogoUrl === '/logo.png', { timeout: 10000, interval: 250, message: '/logo.png was not saved (native URL validation?)' });
      await logoInput.fill('');
      await submitConfig(page);
      await poll(async () => (await getConfig(page)).BrandLogoUrl === '', { timeout: 10000, interval: 250, message: 'clearing BrandLogoUrl did not persist' });
      check(rowList && await page.locator('#RowOrder > [data-key]').count() >= 8, 'row order list is empty after config interactions');
    } finally {
      // Never leave the fixture configuration modified after a failure.
      await saveConfigApi(page, { RowMyList: true, BrandLogoUrl: '' }).catch(() => {});
      await waitNoSpinner(page, 2000).catch(() => {});
    }
  });

  await runStep(page, tracker, 'desktop-config-error', async () => {
    let failSave = true;
    const pattern = `**/Plugins/${BUILD.guid}/Configuration`;
    const handler = async (route) => {
      if (route.request().method() === 'POST' && failSave) await route.abort('failed');
      else await route.continue();
    };
    try {
      await openConfigPage(page);
      await configTab(page, 'rows');
      const rowToggle = page.getByRole('checkbox', { name: /My List/i }).first();
      await expectVisible(rowToggle, 'RowMyList checkbox');
      check(await rowToggle.isChecked(), 'RowMyList should be true before the failure test');
      await setChecked(rowToggle, false);
      tracker.suspend();
      tracker.reset();
      await page.route(pattern, handler);
      try {
        await submitConfig(page, { expectOk: false });
        await page.waitForFunction(() => {
          const p = document.querySelector('#JellyflixConfigPage');
          if (!p) return false;
          const sels = ['[role="alert"]', '.amb-cfg-error', '.config-error', '.emby-input-error', '.fieldDescription.error', '.alert', '.error'];
          return sels.some((sel) => [...p.querySelectorAll(sel)].some((el) => el.getClientRects().length > 0 && (el.textContent || '').trim().length > 0));
        }, null, { timeout: 8000 }).catch(() => {
          throw new Error('failed save showed no inline error in #JellyflixConfigPage (expected role="alert" / .amb-cfg-error with text)');
        });
        await waitNoSpinner(page, 5000, 'after failed save (error spinner not cleared)');
        check((await getConfig(page)).RowMyList === true, 'failed save unexpectedly persisted RowMyList=false');
        await installFreeze(page);
        await page.waitForTimeout(200);
        await page.screenshot({ path: shotPath('desktop-config-error.png'), fullPage: false, timeout: 15000 });
        compareImage('desktop-config-error', shotPath('desktop-config-error.png'), path.join(BASE, 'desktop-config-error.png'));
      } finally {
        failSave = false;
        await page.unroute(pattern, handler).catch(() => {});
        tracker.reset();
        tracker.resume();
      }
    } finally {
      await page.unroute(pattern, handler).catch(() => {});
      await saveConfigApi(page, { RowMyList: true }).catch(() => {});
    }
  });

  await runStep(page, tracker, 'desktop-enabled-toggle', async () => {
    const indexHasPlugin = async () => {
      const r = await fetch(`${JF}/web/index.html?vt=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
      check(r.ok, `GET /web/index.html returned HTTP ${r.status}`);
      const html = await r.text();
      return html.includes('data-jellyflix') && html.includes('Jellyflix/jellyflix.js');
    };
    check(await indexHasPlugin(), 'fixture precondition: index.html should inject Jellyflix while Enabled=true');
    try {
      await saveConfigApi(page, { Enabled: false });
      await poll(async () => !(await indexHasPlugin()), { timeout: 8000, interval: 250, message: 'Enabled=false did not stop index.html injection' });
      const offCss = await fetch(`${JF}/Jellyflix/tv.css`, { signal: AbortSignal.timeout(10000) });
      check(offCss.ok, `tv.css while disabled returned HTTP ${offCss.status}`);
      check((await offCss.text()).trim() === '', 'tv.css should return an empty stylesheet while Enabled=false');
      check(/no-cache/.test(offCss.headers.get('cache-control') || ''), 'tv.css while disabled should not be cached (Cache-Control: no-cache)');
    } finally {
      await saveConfigApi(page, { Enabled: true }).catch(() => {});
    }
    await poll(indexHasPlugin, { timeout: 8000, interval: 250, message: 'Enabled=true did not restore index.html injection' });
    const onCss = await fetch(`${JF}/Jellyflix/tv.css`, { signal: AbortSignal.timeout(10000) });
    check(onCss.ok && /html\.layout-tv/.test(await onCss.text()), 'tv.css should serve styles again after Enabled=true');
  });
}

// ------------------------------------------------------------------ player
async function playerTest(page, tracker, ids) {
  const movie = ids.movies.find((m) => m.name === 'Final Frontier') || ids.movies[5];
  await runStep(page, tracker, 'desktop-player', async () => {
    try {
    // Jellyfin 12.4's React router does not start playback from a bare
    // #/video URL; use the real user path: open the details page and press
    // Play. The fixture is a 4 s WebM (VP8 + Opus + WebVTT + chapters) that
    // Chromium can play, pause immediately so it does not end mid-test.
    await goto(page, `#/details?id=${movie.id}&serverId=${ids.serverId}`);
    await waitApp(page, 'desktop');
    // Wait until the details page has loaded the item (tech badges appear
    // only after metadata is in); clicking Play on the loading skeleton is
    // ignored by the web client.
    await page.waitForSelector('.itemDetailPage:not(.hide) .amb-nf-meta .amb-nf-tech-badge', { timeout: 20000 })
      .catch(() => { throw new Error('player: movie details did not finish loading'); });
    const playBtn = page.locator('.itemDetailPage:not(.hide) .mainDetailButtons .btnPlay, .itemDetailPage:not(.hide) .mainDetailButtons .btnResume').first();
    await expectVisible(playBtn, 'Play button on the movie details page', 20000);
    await page.waitForFunction(() => {
      const b = document.querySelector('.itemDetailPage:not(.hide) .mainDetailButtons .btnPlay, .itemDetailPage:not(.hide) .mainDetailButtons .btnResume');
      return !!(b && !b.disabled && b.getClientRects().length > 0);
    }, null, { timeout: 10000 }).catch(() => { throw new Error('player: Play button stayed disabled'); });
    let hasVideo = true;
    await playBtn.click();
    await page.waitForSelector('video', { state: 'attached', timeout: 6000 }).catch(() => { hasVideo = false; });
    if (!hasVideo) {
      // The first click can land while the details page is still settling;
      // press Play again like a user would before giving up.
      await page.waitForTimeout(400);
      await playBtn.click();
      await page.waitForSelector('video', { state: 'attached', timeout: 15000 })
        .catch(async () => {
          const hash = await page.evaluate(() => location.hash).catch(() => '?');
          throw new Error(`player: video element did not appear after pressing Play (hash ${hash})`);
        });
    }
    // Let playback actually start before pausing (pausing the bare <video>
    // while HLS is still attaching makes Jellyfin abort and go back), then
    // pause at 1 s so the 4 s fixture does not end during the OSD checks.
    await page.waitForFunction(() => {
      const v = document.querySelector('video');
      return !!(v && v.readyState >= 2 && isFinite(v.duration) && v.duration > 0 && !v.paused && v.currentTime > 0.05);
    }, null, { timeout: 12000 }).catch(() => { throw new Error('player: video did not start playing within 12 s'); });
    await page.evaluate(() => {
      const v = document.querySelector('video');
      if (v) { try { v.pause(); v.currentTime = 1; } catch { /* ignore */ } }
    });
    // Wake the OSD and wait for the skin to decorate it.
    await page.mouse.move(300, 300);
    await page.mouse.move(340, 320);
    await page.waitForFunction(() => document.documentElement.classList.contains('amb-player-skin'), null, { timeout: 20000 })
      .catch(() => { throw new Error('player: html.amb-player-skin was not set'); });
    await page.waitForSelector('#videoOsdPage .btnVideoOsdSettings, #videoOsdPage .videoOsdBottom', { timeout: 20000 })
      .catch(() => { throw new Error('player: OSD page did not render'); });
    await page.mouse.move(360, 330);
    await page.mouse.move(380, 350);
    await page.waitForFunction(() => {
      const b = document.querySelector('#videoOsdPage .videoOsdBottom');
      return !!(b && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden');
    }, null, { timeout: 10000 }).catch(() => { throw new Error('player: bottom OSD stayed hidden after mouse movement'); });

    await page.waitForFunction((name) => {
      const t = document.querySelector('#videoOsdPage .amb-osd-info .amb-osd-title');
      return !!(t && (t.textContent || '').trim() === name);
    }, movie.name, { timeout: 20000 }).catch(async () => {
      const t = await page.locator('#videoOsdPage .amb-osd-info .amb-osd-title').allInnerTexts().catch(() => []);
      throw new Error(`player: OSD title did not become "${movie.name}" (got "${t.join('')}")`);
    });
    const osd = page.locator('#videoOsdPage .videoOsdBottom');
    await installFreeze(page);
    await page.waitForTimeout(300);
    await targetShot(page, osd, 'desktop-player-osd', { scroll: false });

    // Chapters panel (chapters come from the embedded WebM chapters).
    await page.mouse.move(420, 360);
    const chapterBtn = page.locator('#videoOsdPage .nf-btn-chapters').first();
    await expectVisible(chapterBtn, 'chapters button in the player OSD', 20000);
    await chapterBtn.click();
    const panel = page.locator('.nf-panel.nf-panel-chapters');
    await expectVisible(panel, 'chapters panel');
    const chNames = (await panel.locator('.nf-ch .nf-ch-name').allInnerTexts()).map(norm);
    check(chNames.length === 3 && ['Opening', 'Middle', 'Ending'].every((n, i) => chNames[i] === n),
      `chapters panel lists [${chNames.join(', ')}], expected Opening, Middle, Ending`);
    check(await panel.locator('.nf-ch.is-on').count() === 1, 'chapters panel should highlight the current chapter');
    const chTimes = (await panel.locator('.nf-ch .nf-ch-time').allInnerTexts()).map(norm);
    check(JSON.stringify(chTimes) === JSON.stringify(['0:00', '0:01', '0:03']),
      `unexpected chapter start times: ${chTimes.join(', ')} (expected 0:00, 0:01, 0:03)`);
    await panel.screenshot({ path: path.join(OUT, 'targets', 'desktop-player-chapters.png') }).catch(() => {});
    await panel.locator('.nf-ch').nth(1).click();
    await page.waitForFunction(() => !document.querySelector('.nf-panel-chapters'), null, { timeout: 5000 })
      .catch(() => { throw new Error('chapters panel did not close after choosing a chapter'); });

    const closeSheet = async (kind) => {
      const sheet = page.locator(`.actionSheet.opened[data-amb-sheet="${kind}"]`);
      const x = sheet.locator('.jf-sheet-close');
      await expectVisible(x, `close button on the ${kind} sheet`, 5000);
      await x.click();
      await page.waitForFunction(() => !document.querySelector('.actionSheet.opened'), null, { timeout: 5000 })
        .catch(() => { throw new Error(`${kind} sheet did not close`); });
    };
    const openSheet = async (buttonSel, kind, label) => {
      await page.mouse.move(430, 370);
      await page.mouse.move(450, 390);
      const btn = page.locator(`#videoOsdPage ${buttonSel}`).first();
      await expectVisible(btn, label, 15000);
      await btn.click();
      await page.waitForFunction((kind) => !!document.querySelector(`.actionSheet.opened[data-amb-sheet="${kind}"]`), kind, { timeout: 10000 })
        .catch(() => { throw new Error(`${label}: action sheet was not decorated as ${kind}`); });
      return page.locator(`.actionSheet.opened[data-amb-sheet="${kind}"]`);
    };

    // Audio sheet: readable labels (VFQ/VFF/English), no resolution prefix.
    const audioSheet = await openSheet('.btnAudio', 'audio', 'audio button in the player OSD');
    const audioTexts = (await audioSheet.locator('.actionSheetItemText').allInnerTexts()).map(norm);
    check(audioTexts.length === 3, `audio sheet lists ${audioTexts.length} tracks, expected 3: ${audioTexts.join(' | ')}`);
    const audioJoined = audioTexts.join(' | ');
    check(/\(VFQ\)/.test(audioJoined) && /\(VFF\)/.test(audioJoined) && /English/i.test(audioJoined),
      `audio sheet labels missing VFQ/VFF/English: ${audioJoined}`);
    check(!audioTexts.some((t) => /\b(720p|1080p|480p|4K)\b/.test(t)), `audio sheet labels contain resolution prefixes: ${audioJoined}`);
    await installFreeze(page);
    await page.waitForTimeout(150);
    await targetShot(page, audioSheet, 'desktop-player-audio-sheet', { scroll: false });
    await closeSheet('audio');

    // Subtitle sheet.
    const subSheet = await openSheet('.btnSubtitles', 'subs', 'subtitles button in the player OSD');
    const subJoined = (await subSheet.locator('.actionSheetItemText').allInnerTexts()).map(norm).join(' | ');
    check(/\(VFQ\)/.test(subJoined) && /\(VFF\)/.test(subJoined) && /SDH/.test(subJoined),
      `subtitle sheet labels missing VFQ/VFF/SDH: ${subJoined}`);
    await closeSheet('subs');

    // Settings sheet opens and closes cleanly.
    await openSheet('.btnVideoOsdSettings', 'settings', 'settings button in the player OSD');
    await closeSheet('settings');

    // Video vs audio quality prefixes are computed in app code; the quality
    // submenu markup is not stable enough across Jellyfin builds to click
    // blindly here, so record an explicit skip instead of a silent pass.
    addSkip('desktop-player-quality-submenu', 'not asserted in the browser: the audio sheet was checked for readable labels without resolution prefixes; the video-quality submenu is covered by app unit tests');
    } finally {
      // Playing even a few seconds leaves the test movie Played/PlayCount=1
      // and a resume position, which would reorder the local Top 10 and add
      // played badges to the next run. Stop playback, then mark it unplayed
      // (which resets position and PlayCount) so the server state is pristine.
      await page.evaluate(() => {
        try { if (window.playbackManager && typeof window.playbackManager.stop === 'function') window.playbackManager.stop(); } catch { /* ignore */ }
        const v = document.querySelector('video');
        if (v) { try { v.pause(); v.currentTime = 0; } catch { /* ignore */ } }
      }).catch(() => {});
      await page.waitForTimeout(700);
      const uid = await page.evaluate(() => {
        try { return window.ApiClient && window.ApiClient.getCurrentUserId ? window.ApiClient.getCurrentUserId() : null; } catch { return null; }
      }).catch(() => null);
      if (uid) await api(page, 'DELETE', `Users/${uid}/PlayedItems/${movie.id}`).catch(() => {});
    }
  });
}

// ------------------------------------------------------------------ extra plugins
async function extraPluginsTest(page, tracker) {
  const requireExtra = process.env.VT_REQUIRE_EXTRA_PLUGINS === '1';
  await runStep(page, tracker, 'extra-plugins', async () => {
    let plugins = [];
    try {
      const res = await api(page, 'GET', 'Plugins');
      plugins = Array.isArray(res) ? res : ((res && res.Items) || []);
    } catch (e) {
      throw new Error(`could not list installed plugins: ${e.message}`);
    }
    const loaded = plugins.filter((p) => p && p.Status !== 'Disabled');
    const custom = loaded.find((p) => /custom ?tabs/i.test(p.Name || '') || p.Id === 'fbacd0b6-fd46-4a05-b0a4-2045d6a135b0');
    const enhanced = loaded.find((p) => /jellyfin enhanced/i.test(p.Name || '') || p.Id === 'f69e946a-4b3c-4e9a-8f0a-8d7c1b2c4d9b');
    const skipOrFail = (name, note) => {
      if (requireExtra) throw new Error(note);
      addSkip(name, note);
    };
    if (!custom) {
      skipOrFail('extra-custom-tabs', 'Custom Tabs not installed (start setup.sh with VT_EXTRA_PLUGINS=customtabs,enhanced and VT_REQUIRE_EXTRA_PLUGINS=1 to enforce)');
    } else {
      await loadHome(page, 'desktop');
      await settle(page, 500);
      const nativeLabels = await page.evaluate(() => [...document.querySelectorAll('[id^="customTabButton_"]')].map((a) => (a.textContent || '').trim()).filter(Boolean));
      if (!nativeLabels.length) {
        skipOrFail('extra-custom-tabs', 'Custom Tabs plugin is loaded, but no custom tabs are configured in the fixture');
      } else {
        const nav = norm(await page.locator('.nf-nav').innerText());
        for (const label of nativeLabels) check(nav.includes(label), `Custom Tabs tab "${label}" is missing from the Jellyflix header navigation`);
        addResult('extra-custom-tabs', 'ok', 0, `listed in nav: ${nativeLabels.join(', ')}`);
      }
    }
    if (!enhanced) {
      skipOrFail('extra-jellyfin-enhanced', 'Jellyfin Enhanced not installed (optional, see tests/visual/README.md)');
    } else {
      addResult('extra-jellyfin-enhanced', 'ok', 0, 'plugin loaded; page loaded with no errors or external requests');
    }
  });
}

// ------------------------------------------------------------------ TV remote
async function tvRemoteTest(page, tracker, continueIds) {
  await runStep(page, tracker, 'tv-remote', async () => {
    await loadHome(page, 'tv');
    await settle(page, 600);
    // The TV layout puts focus on the first billboard action.
    await page.waitForFunction(() => !!document.activeElement && !!document.activeElement.closest('.amb-hero-actions'), null, { timeout: 15000 })
      .catch(() => { throw new Error('TV remote: initial focus is not on a billboard action'); });
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction((want) => {
      const a = document.activeElement;
      return !!(a && a.classList.contains('nf-card') && a.getAttribute('data-id') === want && a.closest('.nf-row[data-row="continue"]'));
    }, continueIds[0], { timeout: 10000 }).catch(() => { throw new Error(`TV remote: ArrowDown did not focus the first Continue Watching card (${continueIds[0]})`); });
    await page.waitForTimeout(250);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((want) => {
      const a = document.activeElement;
      return !!(a && a.classList.contains('nf-card') && a.getAttribute('data-id') === want);
    }, continueIds[1], { timeout: 10000 }).catch(() => { throw new Error(`TV remote: first ArrowRight did not focus Continue Watching card 2 (${continueIds[1]})`); });
    await page.waitForTimeout(250);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((want) => {
      const a = document.activeElement;
      return !!(a && a.classList.contains('nf-card') && a.getAttribute('data-id') === want);
    }, continueIds[2], { timeout: 10000 }).catch(async () => {
      const got = await page.evaluate(() => ({ id: document.activeElement?.getAttribute('data-id'), cls: document.activeElement?.className }));
      throw new Error(`TV remote: second ArrowRight did not focus Continue Watching card 3 (${continueIds[2]}); active=${JSON.stringify(got)}`);
    });
    const state = await page.evaluate(() => ({
      rowFocused: !!document.querySelector('.nf-row[data-row="continue"].is-tv-focus, .nf-row[data-row="continue"].is-tv-past'),
      tvRows: document.documentElement.classList.contains('nf-tv-rows'),
      stageVisible: !!document.querySelector('.nf-tv-stage'),
    }));
    check(state.tvRows, 'TV remote: html.nf-tv-rows is not set after moving into a row');
    check(state.rowFocused, 'TV remote: Continue Watching row is not marked as the focused row');
    check(state.stageVisible, 'TV remote: stage (.nf-tv-stage) is missing in row mode');
    await page.waitForTimeout(500);
    await installFreeze(page);
    await page.screenshot({ path: shotPath('tv-rows.png'), fullPage: false, timeout: 30000 });
    compareImage('tv-rows', shotPath('tv-rows.png'), path.join(BASE, 'tv-rows.png'));
    await targetShot(page, page.locator('.nf-row[data-row="continue"]'), 'tv-remote-continue-row', { scroll: false });

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !!document.activeElement && !!document.activeElement.closest('.amb-hero-actions'), null, { timeout: 10000 })
      .catch(() => { throw new Error('TV remote: Back/Escape did not return focus to the billboard'); });
    const rowsMode = await page.evaluate(() => document.documentElement.classList.contains('nf-tv-rows'));
    check(!rowsMode, 'TV remote: nf-tv-rows still set after Back');
  });
}

// ------------------------------------------------------------------ TV css only
async function runTvCssOnly(browser) {
  // Endpoint headers and content: no ?v= is the short-lived default (5 min),
  // ?v=<version> opts into the 1-hour cache used by @import; both must be
  // CORS-readable by TV app custom CSS.
  let css = '';
  {
    const fetchCss = async (query) => {
      const r = await fetch(`${JF}/Jellyflix/tv.css${query}`, { signal: AbortSignal.timeout(10000) });
      check(r.ok, `/Jellyflix/tv.css${query} returned HTTP ${r.status}`);
      const type = r.headers.get('content-type') || '';
      check(/^text\/css\b/i.test(type), `/Jellyflix/tv.css${query} content-type is "${type}"`);
      const acao = r.headers.get('access-control-allow-origin');
      check(acao === '*', `/Jellyflix/tv.css${query} missing Access-Control-Allow-Origin: * (got "${acao}")`);
      return { r, text: await r.text() };
    };
    const short = await fetchCss('');
    const shortCc = short.r.headers.get('cache-control') || '';
    check(/max-age=300\b/.test(shortCc) && /\bpublic\b/.test(shortCc), `/Jellyflix/tv.css Cache-Control should be public, max-age=300 without ?v= (got "${shortCc}")`);
    const versioned = await fetchCss(`?v=${encodeURIComponent(BUILD.version)}`);
    const longCc = versioned.r.headers.get('cache-control') || '';
    check(/max-age=3600\b/.test(longCc) && /\bpublic\b/.test(longCc), `/Jellyflix/tv.css?v=… Cache-Control should be public, max-age=3600 (got "${longCc}")`);
    css = short.text;
    check(css === versioned.text, 'tv.css body differs between plain and ?v= requests');
    check(/html\.layout-tv/.test(css), 'tv.css does not contain html.layout-tv rules');
    check(!/html\.jellyflix\b/.test(css), 'tv.css still contains html.jellyflix selectors (should be scoped to html.layout-tv)');
    check(/CSS-only build for .*TV apps/.test(css), 'tv.css header missing "CSS-only build ... TV apps"');
  }

  const ctx = await browser.newContext({ ...SIZES.tv, locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(SERVER_NOW) });
  await page.clock.resume();
  const tracker = attachTracker(page);
  try {
    await ctx.route('**/*', async (route) => {
      const url = route.request().url();
      if (isStockStub(url)) return stockStubResponse(route);
      const kind = classifyUrl(url, JF);
      if (kind === 'local' || kind === 'internal') return route.continue();
      if (kind === 'external' || kind === 'other-scheme') tracker.state.blocked.add(url);
      return route.abort('blockedbyclient');
    });
    // Simulate a CSS-only TV app: the Jellyflix script and stylesheet never
    // run/apply, only tv.css added through the TV app's custom CSS slot.
    await page.route('**/Jellyflix/jellyflix.js*', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* blocked for the TV CSS-only test */' }));
    await page.route('**/Jellyflix/jellyflix.css*', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '/* blocked for the TV CSS-only test */' }));
    await page.addInitScript(() => { try { localStorage.setItem('layout', 'tv'); } catch { /* about:blank */ } });

    await runStep(page, tracker, 'tv-css-only', async () => {
      // Log in with the stock web client (the Jellyflix script is not loaded).
      await goto(page, '#/login');
      await page.locator('#txtManualName:visible, .btnManual:visible').first().waitFor({ state: 'visible', timeout: 30000 });
      const manual = page.locator('.btnManual:visible').first();
      if (await manual.isVisible().catch(() => false)) await manual.click({ timeout: 2000 }).catch(() => {});
      await page.locator('#txtManualName:visible').first().waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('#txtManualName:visible').first().fill('vt');
      await page.locator('#txtManualPassword:visible').first().fill('vt-password');
      await page.locator('#txtManualPassword:visible').first().press('Enter');
      await page.waitForFunction(() => location.hash.startsWith('#/home'), null, { timeout: 30000 }).catch(() => { throw new Error('TV CSS-only: stock login did not reach #/home'); });
      await page.waitForFunction(() => document.documentElement.classList.contains('layout-tv'), null, { timeout: 20000 })
        .catch(() => { throw new Error('TV CSS-only: stock web client did not set html.layout-tv'); });
      check(await page.locator('.skinHeader').count() >= 1, 'TV CSS-only: stock .skinHeader is missing');
      check(await page.evaluate(() => !document.documentElement.classList.contains('jellyflix')), 'TV CSS-only: html.jellyflix should not be set (script must be blocked)');
      check(await page.locator('.nf-brand, .nf-tv-nav').count() === 0, 'TV CSS-only: Jellyflix script DOM (.nf-brand/.nf-tv-nav) present although script was blocked');
      const before = await page.locator('.skinHeader').first().evaluate((el) => {
        const s = getComputedStyle(el);
        return { position: s.position, height: parseFloat(s.height), bg: s.backgroundImage };
      });
      // Inject tv.css the way a TV app uses it (Dashboard > Custom CSS with
      // @import url(".../Jellyflix/tv.css")). The @import keeps the stylesheet
      // base URL at /Jellyflix/, so its fonts/InterVariable.woff2 resolves to
      // the plugin endpoint; addStyleTag({content: rawCss}) would resolve it
      // against /web/ and request a nonexistent stock path.
      await page.addStyleTag({ content: `@import url("${JF}/Jellyflix/tv.css?v=${encodeURIComponent(BUILD.version)}");` });
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.skinHeader')).position === 'absolute', null, { timeout: 10000 })
        .catch(() => { throw new Error('tv.css @import did not apply: .skinHeader is not absolute'); });
      const after = await page.locator('.skinHeader').first().evaluate((el) => {
        const s = getComputedStyle(el);
        return { position: s.position, height: parseFloat(s.height), bg: s.backgroundImage };
      });
      const wantHeight = 1920 * 0.056; // 5.6vw from tv-extra.css
      check(after.position === 'absolute', `tv.css did not make .skinHeader absolute (position=${after.position}, before=${before.position})`);
      check(Math.abs(after.height - wantHeight) < 2, `tv.css .skinHeader height is ${after.height}px, expected ${wantHeight.toFixed(2)}px (5.6vw)`);
      check(/gradient/.test(after.bg), `tv.css .skinHeader background gradient missing (${after.bg})`);
      await installFreeze(page);
      await waitImages(page);
      await page.waitForTimeout(300);
      const cur = path.join(OUT, 'targets', 'tv-css-only.png');
      await page.screenshot({ path: cur, fullPage: false, timeout: 30000 });
      compareImage('target:tv-css-only', cur, path.join(BASE, 'targets', 'tv-css-only.png'));
    });
  } finally {
    await ctx.close().catch(() => {});
  }
}

// =========================================================================
// main
// =========================================================================
let exitCode = 0;
let browser = null;
try {
  SERVER_NOW = await getServerNow();
  const serverNowIso = new Date(SERVER_NOW).toISOString();
  console.log(`Jellyfin at ${JF} · server clock ${serverNowIso} · Jellyflix ${BUILD.version} · update=${UPDATE} · maxDiff=${(MAX_DIFF * 100).toFixed(3)}%`);
  await checkServerConfig();

  try {
    browser = await chromium.launch();
  } catch (e) {
    throw new Error(`could not launch Chromium (run "npx playwright install --with-deps chromium" in tests/visual first): ${e.message.split('\n')[0]}`);
  }

  for (const size of selectedSizes) {
    console.log(`\n=== ${size} ===`);
    const ctx = await browser.newContext({ ...SIZES[size], locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block' });
    let tracker;
    const page = await ctx.newPage();
    // Align the browser clock with the server clock, but keep it advancing:
    // several UI guards compare Date.now() with previous clicks, and a frozen
    // clock would ignore every second click.
    await page.clock.install({ time: new Date(SERVER_NOW) });
    await page.clock.resume();
    tracker = attachTracker(page);
    await ctx.route('**/*', async (route) => {
      const url = route.request().url();
      if (isStockStub(url)) return stockStubResponse(route);
      const kind = classifyUrl(url, JF);
      if (kind === 'local' || kind === 'internal') return route.continue();
      if (kind === 'external' || kind === 'other-scheme') tracker.state.blocked.add(url);
      return route.abort('blockedbyclient');
    });
    await page.addInitScript(initScript);
    if (size === 'tv') await page.addInitScript(() => { try { localStorage.setItem('layout', 'tv'); } catch { /* about:blank */ } });

    // 1. Sign-in page capture, then log in.
    const loginShotOk = await runStep(page, tracker, `${size}-login`, async () => {
      await goto(page, '#/login');
      await page.locator('#txtManualName:visible, .btnManual:visible').first().waitFor({ state: 'visible', timeout: 30000 })
        .catch(() => { throw new Error('login page did not render'); });
      await settle(page, 1000);
      await installFreeze(page);
      await page.screenshot({ path: shotPath(`${size}-login.png`), fullPage: false, timeout: 30000 });
      compareImage(`${size}-login`, shotPath(`${size}-login.png`), path.join(BASE, `${size}-login.png`));
    });
    const loginOk = await runStep(page, tracker, `${size}-login-action`, async () => {
      await login(page);
      await waitApp(page, size);
    });
    if (!loginShotOk || !loginOk) {
      await ctx.close();
      continue;
    }

    // 2. Fixture preconditions and deterministic user state.
    let ids = null;
    let continueIds = null;
    const stateOk = await runStep(page, tracker, `${size}-fixture`, async () => {
      ids = await collectState(page);
      validateState(ids);
      await setUserState(page, ids);
      continueIds = await verifyUserState(page, ids);
    });
    if (!stateOk) {
      await ctx.close();
      continue;
    }

    // 3. Load timings (fail the timing check on timeout; never report -1).
    await runStep(page, tracker, `${size}-timing`, async () => {
      const t = await timeHome(page);
      t.moviesLibraryMs = await timeLibrary(page, `#/movies?topParentId=${ids.movieLib}`);
      timings[size] = t;
    });

    // 4. Pages and DOM assertions.
    await captureHome(page, tracker, size, ids, continueIds);
    await captureLibrary(page, tracker, size, 'movies', ids);
    await captureLibrary(page, tracker, size, 'shows', ids);
    await captureMovieDetails(page, tracker, size, ids);
    await captureSeriesDetails(page, tracker, size, ids);
    await captureMyList(page, tracker, size, ids);
    await captureSearch(page, tracker, size);
    if (size === 'tv') await tvRemoteTest(page, tracker, continueIds);

    if (size === 'desktop') {
      await previewTest(page, tracker);
      await panelsTest(page, tracker);
      await configPageTest(page, tracker, ids);
      await playerTest(page, tracker, ids);
      await extraPluginsTest(page, tracker);
    }
    await ctx.close();
  }

  if (selectedSizes.includes('tv')) await runTvCssOnly(browser);
} catch (e) {
  addFailure('fatal', e);
  if (browser) await browser.close().catch(() => {});
  browser = null;
} finally {
  if (browser) await browser.close().catch(() => {});
}

const failed = results.filter((r) => r.status === 'fail');
try {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({
    generatedAt: new Date().toISOString(),
    serverNow: SERVER_NOW ? new Date(SERVER_NOW).toISOString() : null,
    url: JF,
    version: BUILD.version,
    update: UPDATE,
    maxDiff: MAX_DIFF,
    results,
    timings,
    failed: failed.length,
  }, null, 2));
  const summary = buildSummary({
    results,
    timings,
    environment: { url: JF, version: BUILD.version, serverNow: SERVER_NOW ? new Date(SERVER_NOW).toISOString() : null },
  });
  fs.writeFileSync(path.join(OUT, 'summary.md'), summary);
  console.log('');
  console.log(summary);
} catch (e) {
  console.error('could not write report:', e);
  exitCode = 1;
}
exitCode = failed.length ? 1 : exitCode;
process.exit(exitCode);
