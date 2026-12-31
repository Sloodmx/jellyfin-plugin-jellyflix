// Regenerate the clean, representative README screenshots (not the pixel
// regression baselines). Needs the throwaway Jellyfin started with
// VT_README_DEMO=1 tests/visual/setup.sh so the library contains the real
// films/series from tests/visual/readme-demo/manifest.json.
//
// Usage: node readme-shots.mjs [--out=DIR] [--no-webp]
// Default output: <repo>/assets/screens (home, preview, top10, details, episodes,
// mylist, library, login, player, phone, tv, tv-samsung, settings as .png and
// .webp). Only those names are touched, and only the .webp files are linked
// from the READMEs.
// To keep the repository WebP-only, run with --out=/tmp/readme-shots and copy
// just the generated .webp files into assets/screens.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { classifyUrl, parseServerNow } from './lib.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(DIR, '..', '..');
const JF = (process.env.JF_URL || 'http://localhost:8096').replace(/\/+$/, '');
const DEMO = JSON.parse(fs.readFileSync(path.join(DIR, 'readme-demo', 'manifest.json'), 'utf8'));
const DEMO_MOVIES = DEMO.movies;
const DEMO_SERIES = DEMO.series;
const args = process.argv.slice(2);
const NO_WEBP = args.includes('--no-webp');
const outArg = args.find((a) => a.startsWith('--out='));
const OUT = outArg ? path.resolve(outArg.slice(6)) : path.join(REPO, 'assets', 'screens');
const unknown = args.filter((a) => a !== '--no-webp' && !a.startsWith('--out='));
if (unknown.length) {
  console.error(`unknown argument(s): ${unknown.join(' ')}\nUsage: node readme-shots.mjs [--out=DIR] [--no-webp]`);
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });

// Keep animations off for crisp captures, but unlike the regression suite do
// not hide the <video> element: the player shot should show the frame.
const FREEZE_README = `*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;
transition:none!important;caret-color:transparent!important}html{scroll-behavior:auto!important}`;

async function getServerNow() {
  let json = null; let dateHeader = null;
  try {
    const r = await fetch(`${JF}/GetUtcTime`, { signal: AbortSignal.timeout(10000) });
    dateHeader = r.headers.get('date');
    if (r.ok) { try { json = await r.json(); } catch { /* not JSON */ } }
  } catch { /* fall back to Date header */ }
  let ms = parseServerNow({ json, dateHeader });
  if (ms == null) {
    const r = await fetch(`${JF}/System/Info/Public`, { signal: AbortSignal.timeout(10000) }).catch((e) => {
      throw new Error(`cannot reach Jellyfin at ${JF} (run tests/visual/setup.sh first): ${e.message}`);
    });
    if (!r.ok) throw new Error(`/System/Info/Public returned HTTP ${r.status}`);
    ms = parseServerNow({ dateHeader: r.headers.get('date') });
  }
  if (ms == null) throw new Error('could not read the server clock');
  return ms;
}

async function freeze(page) {
  await page.evaluate((css) => {
    let s = document.getElementById('vt-readme-freeze');
    if (!s) { s = document.createElement('style'); s.id = 'vt-readme-freeze'; s.textContent = css; (document.head || document.documentElement).appendChild(s); }
  }, FREEZE_README).catch(() => {});
}

async function settle(page, ms = 1000) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => {
    i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); setTimeout(r, 6000);
  })))).catch(() => {});
  await freeze(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(ms);
}

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const step = Math.max(320, Math.floor(window.innerHeight * 0.7));
    let y = 0;
    for (let guard = 0; guard < 100; guard++) {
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

// The demo clip lasts 4 seconds: show film-length runtimes instead, except in
// the player.
let filmRuntimes = true;
const RUNTIME_SCALE = 1750;

let navSeq = 0;
// Changing only the hash would be a same-document SPA navigation in
// Jellyfin 12.4 and keep old DOM/toasts; the query makes every step load a
// fresh document.
async function goto(page, hash) {
  const h = hash.startsWith('#') ? hash : `#${hash}`;
  await page.goto(`${JF}/web/?vt=${++navSeq}${h}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
}

async function login(page) {
  await goto(page, '#/login');
  await page.locator('#txtManualName:visible, .btnManual:visible').first().waitFor({ state: 'visible', timeout: 30000 });
  // The login page can switch from the profile picker to the manual form on
  // its own; the Manual button may vanish between isVisible() and click().
  const manual = page.locator('.btnManual:visible').first();
  if (await manual.isVisible().catch(() => false)) await manual.click({ timeout: 2000 }).catch(() => {});
  await page.locator('#txtManualName:visible').first().waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('#txtManualName:visible').first().fill('vt');
  await page.locator('#txtManualPassword:visible').first().fill('vt-password');
  await page.locator('#txtManualPassword:visible').first().press('Enter');
  await page.waitForFunction(() => location.hash.startsWith('#/home'), null, { timeout: 30000 });
}

async function api(page, method, p, body) {
  return page.evaluate(async ([method, p, body]) => {
    const c = window.ApiClient;
    const headers = { Authorization: `MediaBrowser Token="${c.accessToken()}"` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(c.getUrl(p), { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(`${method} ${p} -> HTTP ${r.status} ${t.slice(0, 150)}`);
    try { return t ? JSON.parse(t) : null; } catch { return t; }
  }, [method, p, body]);
}

async function state(page, now) {
  const s = await page.evaluate(async () => {
    const c = window.ApiClient; const uid = c.getCurrentUserId();
    const m = await c.getItems(uid, { Recursive: true, IncludeItemTypes: 'Movie', SortBy: 'SortName', Limit: 100, Fields: 'MediaSources' });
    const sr = await c.getItems(uid, { Recursive: true, IncludeItemTypes: 'Series', SortBy: 'SortName', Limit: 100 });
    const views = await c.getUserViews({}, uid);
    const lib = (t) => (views.Items.find((v) => v.CollectionType === t) || {}).Id;
    return {
      movies: m.Items.map((i) => ({ id: i.Id, name: i.Name })),
      series: sr.Items.map((i) => ({ id: i.Id, name: i.Name })),
      movieLib: lib('movies'), showLib: lib('tvshows'), serverId: c.serverId(), userId: uid,
    };
  });
  const by = new Map(s.movies.map((m) => [m.name, m]));
  const shows = new Map(s.series.map((m) => [m.name, m]));
  // Demo server: items carry the real titles from readme-demo/manifest.json
  // (mapped to the same fixture slots, e.g. Amber Road -> The Shawshank
  // Redemption). Default synthetic fixture: fall back to the fixture names.
  const pickMovie = (index) => {
    const entry = DEMO_MOVIES[index] || {};
    return by.get(entry.title) || by.get(entry.fixture) || s.movies[index];
  };
  const pickSeries = (index) => {
    const entry = DEMO_SERIES[index] || {};
    return shows.get(entry.title) || shows.get(entry.fixture) || s.series[index];
  };
  const amber = pickMovie(0);
  const blue = pickMovie(1);
  const crimson = pickMovie(2);
  const final = pickMovie(5);
  const favSeries = pickSeries(1);
  // Reset watched/progress state so repeated runs (or a previous player
  // capture) cannot reorder Top 10 or add watched badges to the captures.
  for (const item of [...s.movies, ...s.series]) {
    await api(page, 'POST', `UserItems/${item.id}/UserData`, { Played: false, PlaybackPositionTicks: 0, PlayedPercentage: 0 });
  }
  const favorites = [amber, ...[3, 6, 8, 10, 12, 14].map((i) => pickMovie(i)), favSeries, pickSeries(0), pickSeries(2)];
  for (const id of new Set(favorites.filter(Boolean).map((i) => i.id))) await api(page, 'POST', `UserFavoriteItems/${id}`);
  const cont = [blue, amber, crimson, ...[4, 7, 9, 11, 13].map((i) => pickMovie(i))]
    .filter((item, i, all) => item && all.findIndex((other) => other && other.id === item.id) === i);
  for (let i = 0; i < cont.length; i++) {
    await api(page, 'POST', `UserItems/${cont[i].id}/UserData`, {
      PlaybackPositionTicks: [16, 9, 25, 12, 30, 7, 20, 14][i % 8] * 1000000, Played: false, LastPlayedDate: new Date(now - (i + 1) * 3600 * 1000).toISOString(),
    });
  }
  return { ...s, amber, blue, crimson, final, favSeries };
}

function attachGuards(page, blocked) {
  page.on('pageerror', (e) => console.warn('pageerror:', e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && classifyUrl(r.url(), JF) === 'local' && !/favicon\.ico$/.test(new URL(r.url()).pathname)) {
      console.warn(`HTTP ${r.status()} ${new URL(r.url()).pathname}`);
    }
  });
}

async function blockExternal(ctx, page, blocked) {
  const stockStub = /^https:\/\/www\.gstatic\.com\/cv\/js\/sender\/v1\/cast_sender\.js(\?.*)?$/;
  await ctx.route('**/*', async (route) => {
    const url = route.request().url();
    if (stockStub.test(url)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* blocked stock Jellyfin Cast SDK */' });
    const kind = classifyUrl(url, JF);
    if (kind === 'local' || kind === 'internal') {
      // The poster-wall endpoint shuffles ids on every request; sort the local
      // response so the README login capture is repeatable across runs.
      try {
        if (new URL(url).pathname === '/Jellyflix/LoginBackdrops' && route.request().method() === 'GET') {
          const resp = await route.fetch();
          const ids = await resp.json();
          if (Array.isArray(ids)) {
            return route.fulfill({ status: resp.status(), headers: resp.headers(), body: JSON.stringify([...ids].sort()) });
          }
          return route.fulfill({ response: resp });
        }
        if (filmRuntimes && route.request().method() === 'GET' && /\/(Items|Shows|UserItems)\b/.test(new URL(url).pathname) && !/\/Images\//.test(url)) {
          const resp = await route.fetch();
          if (!/json/.test(resp.headers()['content-type'] || '')) return route.fulfill({ response: resp });
          const scale = /\/Episodes$/.test(new URL(url).pathname) ? RUNTIME_SCALE * 0.43 : RUNTIME_SCALE;
          const body = (await resp.text()).replace(/"(RunTimeTicks|PlaybackPositionTicks)":(\d+)/g, (_, key, ticks) => `"${key}":${Math.round(ticks * scale)}`);
          return route.fulfill({ response: resp, body });
        }
      } catch { /* fall through to the normal local request */ }
      return route.continue();
    }
    blocked.push(url);
    return route.abort('blockedbyclient');
  });
  attachGuards(page, blocked);
}

async function toWebp(page, pngBuffer) {
  const b64 = pngBuffer.toString('base64');
  const out = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
    if (!blob) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, b64);
  if (!out) return null;
  const buf = Buffer.from(out, 'base64');
  return buf.slice(0, 4).toString('ascii') === 'RIFF' ? buf : null;
}

const shots = new Map();
function remember(name, file) { shots.set(name, file); }

async function shot(page, name, { fullPage = false, locator = null } = {}) {
  await freeze(page);
  const file = path.join(OUT, `${name}.png`);
  if (locator) {
    const loc = locator.first();
    await loc.waitFor({ state: 'visible', timeout: 15000 });
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(150);
    await loc.screenshot({ path: file, timeout: 15000 });
  } else {
    await page.waitForTimeout(150);
    await page.screenshot({ path: file, fullPage, timeout: 30000 });
  }
  remember(name, file);
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}

async function waitApp(page, size = 'desktop') {
  await page.waitForFunction(() => document.documentElement.classList.contains('jellyflix'), null, { timeout: 20000 });
  if (size === 'phone') {
    await page.waitForFunction(() => !!(document.querySelector('.nf-brand') || document.querySelector('.nf-chips')), null, { timeout: 20000 });
  } else {
    await page.waitForFunction(() => !!document.querySelector('.nf-brand'), null, { timeout: 20000 });
  }
}

const serverNow = await getServerNow();
console.log(`Jellyfin ${JF} · server clock ${new Date(serverNow).toISOString()} · output ${OUT}`);
const browser = await chromium.launch();
try {
  // ------------------------------------------------------------ desktop
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(serverNow) });
  await page.clock.resume();
  const blocked = [];
  await blockExternal(ctx, page, blocked);
  await page.addInitScript(() => {
    let s = 42;
    Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  });

  await goto(page, '#/login');
  await page.locator('#txtManualName:visible, .btnManual:visible').first().waitFor({ state: 'visible', timeout: 30000 });
  await settle(page, 1200);
  if (await page.evaluate(() => window.Jellyflix && window.Jellyflix.cfg && window.Jellyflix.cfg.LoginBackground === 'PosterWall').catch(() => false)) {
    const wall = await page.waitForSelector('.amb-login-wall', { timeout: 8000 }).catch(() => null);
    if (wall) {
      // The wall cells are inserted before the plugin's readiness probe runs;
      // mark the wall ready only after its local poster backgrounds decoded.
      await page.evaluate(async () => {
        const w = document.querySelector('.amb-login-wall');
        if (!w) return;
        const cells = [...w.querySelectorAll('span')].slice(0, 24);
        await Promise.all(cells.map((cell) => {
          const m = /url\(["']?(.*?)["']?\)/.exec(getComputedStyle(cell).backgroundImage || '');
          if (!m) return Promise.resolve();
          const img = new Image();
          img.src = m[1];
          return (img.decode ? img.decode() : new Promise((res) => { img.onload = res; img.onerror = res; })).catch(() => {});
        }));
        w.classList.add('is-ready');
      }).catch(() => {});
      await page.waitForTimeout(500);
    }
  }
  await shot(page, 'login');
  await login(page);
  await waitApp(page);
  const s = await state(page, serverNow);

  // Home: hero + first rows at 1440x900.
  await goto(page, '#/home');
  await waitApp(page);
  await page.waitForSelector('.nf-row:not(.is-loading) .nf-card:not(.nf-skel)', { timeout: 30000 });
  await settle(page, 1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'home');

  // Top 10 row (scroll to it, capture the row section).
  await scrollThrough(page);
  await page.waitForFunction(() => document.querySelectorAll('.amb-top10-item').length === 10, null, { timeout: 20000 });
  await page.evaluate(() => document.querySelector('.amb-top10')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await shot(page, 'top10', { locator: page.locator('.amb-top10') });

  // Hover preview on the first home card.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  const card = page.locator('.nf-row:not(.is-loading) .nf-card:not(.nf-skel)').first();
  await card.waitFor({ state: 'visible' });
  const box = await card.boundingBox();
  await page.mouse.move(box.x + box.width / 2 - 5, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForSelector('.amb-nfp.is-open', { timeout: 10000 });
  await page.waitForTimeout(700);
  await shot(page, 'preview');
  await page.mouse.move(5, 5);

  // Details (multi-version film with tracks and badges).
  await goto(page, `#/details?id=${s.amber.id}&serverId=${s.serverId}`);
  await waitApp(page);
  await page.waitForSelector('.itemDetailPage.amb-nf:not(.hide)', { timeout: 30000 });
  await page.waitForSelector('.itemDetailPage:not(.hide) .amb-nf-tracks .amb-nf-track-btn', { timeout: 20000 });
  await settle(page, 1200);
  await shot(page, 'details');

  // Series page with its episode list.
  await goto(page, `#/details?id=${s.favSeries.id}&serverId=${s.serverId}`);
  await waitApp(page);
  await page.waitForSelector('.itemDetailPage.amb-nf:not(.hide) .amb-eps', { timeout: 30000 });
  await settle(page, 1200);
  await page.evaluate(() => {
    const list = document.querySelector('.itemDetailPage:not(.hide) .amb-eps');
    window.scrollTo(0, Math.max(0, list.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.55));
  });
  await page.waitForTimeout(500);
  await shot(page, 'episodes');

  // Library grid.
  await goto(page, `#/movies?topParentId=${s.movieLib}`);
  await waitApp(page);
  await page.waitForSelector('.page:not(.hide) .card[data-id]', { timeout: 30000 });
  await settle(page, 1200);
  await scrollThrough(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'library');

  // My List.
  await goto(page, `#/list?type=Movie,Series&IsFavorite=true&serverId=${s.serverId}`);
  await waitApp(page);
  await page.waitForSelector('.page:not(.hide) .card[data-id]', { timeout: 30000 });
  await settle(page, 1000);
  await shot(page, 'mylist');

  // Settings (plugin configuration page).
  await goto(page, '#/configurationpage?name=Jellyflix');
  await page.waitForSelector('#JellyflixConfigPage .amb-cfg-tab', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('#Top10Source')?.value === 'Local', null, { timeout: 20000 });
  await page.locator('#JellyflixConfigPage .amb-cfg-tab[data-tab="home"]').click();
  await settle(page, 700);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'settings');

  filmRuntimes = false;
  // Player with the OSD awake, paused near the start. Jellyfin 12.4 starts
  // playback from the details page Play button (not from a bare #/video URL).
  await goto(page, `#/details?id=${s.final.id}&serverId=${s.serverId}`);
  await waitApp(page);
  await page.waitForSelector('.itemDetailPage:not(.hide) .amb-nf-meta .amb-nf-tech-badge', { timeout: 30000 });
  const playBtn = page.locator('.itemDetailPage:not(.hide) .mainDetailButtons .btnPlay, .itemDetailPage:not(.hide) .mainDetailButtons .btnResume').first();
  await page.waitForFunction(() => {
    const b = document.querySelector('.itemDetailPage:not(.hide) .mainDetailButtons .btnPlay, .itemDetailPage:not(.hide) .mainDetailButtons .btnResume');
    return !!(b && !b.disabled && b.getClientRects().length > 0);
  }, null, { timeout: 15000 });
  await playBtn.click();
  await page.waitForSelector('video', { state: 'attached', timeout: 20000 }).catch(async () => {
    await page.waitForTimeout(400);
    await playBtn.click();
    await page.waitForSelector('video', { state: 'attached', timeout: 15000 });
  });
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return !!(v && v.readyState >= 2 && isFinite(v.duration) && v.duration > 0 && !v.paused && v.currentTime > 0.05);
  }, null, { timeout: 12000 });
  await page.evaluate(() => { const v = document.querySelector('video'); if (v) { try { v.pause(); v.currentTime = 1; } catch { /* ignore */ } } });
  await page.mouse.move(300, 300);
  await page.mouse.move(340, 320);
  await page.waitForSelector('#videoOsdPage .amb-osd-info .amb-osd-title', { timeout: 20000 });
  await page.mouse.move(360, 330);
  await page.mouse.move(380, 350);
  await page.waitForTimeout(800);
  await shot(page, 'player');
  await ctx.close();
  filmRuntimes = true;

  // -------------------------------------------------------------- phone
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, screen: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block' });
  const ppage = await pctx.newPage();
  await ppage.clock.install({ time: new Date(serverNow) });
  await ppage.clock.resume();
  const pblocked = [];
  await blockExternal(pctx, ppage, pblocked);
  await ppage.addInitScript(() => {
    let s = 42;
    Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  });
  await login(ppage);
  await waitApp(ppage, 'phone');
  await goto(ppage, '#/home');
  await waitApp(ppage, 'phone');
  await ppage.waitForSelector('.nf-row:not(.is-loading) .nf-card:not(.nf-skel)', { timeout: 30000 });
  await settle(ppage, 1200);
  const phones = [await ppage.screenshot()];
  await goto(ppage, `#/details?id=${s.amber.id}&serverId=${s.serverId}`);
  await waitApp(ppage, 'phone');
  await ppage.waitForSelector('.itemDetailPage.amb-nf:not(.hide)', { timeout: 30000 });
  await settle(ppage, 1200);
  phones.push(await ppage.screenshot());
  await goto(ppage, `#/movies?topParentId=${s.movieLib}`);
  await waitApp(ppage, 'phone');
  await ppage.waitForSelector('.page:not(.hide) .card[data-id]', { timeout: 30000 });
  await settle(ppage, 1200);
  phones.push(await ppage.screenshot());
  await pctx.close();

  // Three phone screens side by side, on a transparent background so the
  // picture fits GitHub's light and dark themes.
  const mctx = await browser.newContext({ viewport: { width: 1290, height: 844 }, deviceScaleFactor: 1 });
  const mpage = await mctx.newPage();
  await mpage.setContent(`<body style="margin:0;display:flex;justify-content:space-between;background:transparent">${phones
    .map((png) => `<img style="width:390px;height:844px;border-radius:24px" src="data:image/png;base64,${png.toString('base64')}">`).join('')}</body>`);
  await mpage.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await mpage.screenshot({ path: path.join(OUT, 'phone.png'), omitBackground: true });
  remember('phone', path.join(OUT, 'phone.png'));
  await mctx.close();

  // ----------------------------------------------------------------- TVs
  // "tv": the full skin (LG, TV browsers). "tv-samsung": the stock client
  // with nothing but tv.css, as in the Samsung app.
  for (const name of ['tv', 'tv-samsung']) {
    const tctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block' });
    const tpage = await tctx.newPage();
    await tpage.clock.install({ time: new Date(serverNow) });
    await tpage.clock.resume();
    await blockExternal(tctx, tpage, blocked);
    await tpage.addInitScript(() => {
      localStorage.setItem('layout', 'tv');
      let s = 42;
      Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    });
    if (name === 'tv-samsung') {
      await tpage.route('**/Jellyflix/jellyflix.js*', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
      await tpage.route('**/Jellyflix/jellyflix.css*', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    }
    await login(tpage);
    if (name === 'tv') {
      await tpage.waitForFunction(() => document.documentElement.classList.contains('jellyflix'), null, { timeout: 20000 });
      await tpage.waitForSelector('.nf-row:not(.is-loading) .nf-card:not(.nf-skel)', { timeout: 30000 });
    } else {
      await goto(tpage, `#/details?id=${s.blue.id}&serverId=${s.serverId}`);
      await tpage.waitForSelector('.itemDetailPage:not(.hide) .btnPlaystate[data-id]', { timeout: 30000 });
      await tpage.addStyleTag({ content: `@import url("${JF}/Jellyflix/tv.css");` });
      await tpage.waitForFunction(() => getComputedStyle(document.querySelector('.skinHeader')).position === 'absolute', null, { timeout: 15000 });
    }
    await settle(tpage, 2500);
    await shot(tpage, name);
    await tctx.close();
  }

  // ------------------------------------------------------------ WebP copies
  if (!NO_WEBP) {
    const wctx = await browser.newContext();
    const wpage = await wctx.newPage();
    for (const [name, file] of shots) {
      const webp = await toWebp(wpage, fs.readFileSync(file));
      if (!webp) { console.warn(`webp conversion unavailable for ${name}; keeping PNG only`); continue; }
      const target = path.join(OUT, `${name}.webp`);
      fs.writeFileSync(target, webp);
      console.log(`wrote ${path.relative(process.cwd(), target)}`);
    }
    await wctx.close();
  }
  if ([...blocked, ...pblocked].length) {
    console.warn(`note: blocked ${new Set([...blocked, ...pblocked]).size} external request(s)`);
  }
  console.log(`done: ${shots.size} screenshots in ${OUT}`);
} finally {
  await browser.close().catch(() => {});
}
