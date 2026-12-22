// Visual regression + load timing for Jellyflix.
// Usage: node shoot.mjs [--update]
// Captures every page at desktop, phone and TV size, compares with baseline/*.png
// (pixelmatch), writes out/report.json, out/summary.md and out/diff/*.png.
import { chromium } from 'playwright';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

const JF = process.env.JF_URL || 'http://localhost:8096';
const DIR = path.dirname(new URL(import.meta.url).pathname);
const BASE = path.join(DIR, 'baseline');
const OUT = path.join(DIR, 'out');
const UPDATE = process.argv.includes('--update');
const MAX_DIFF = Number(process.env.VT_MAX_DIFF || 0.01); // share of pixels
const FIXED_TIME = new Date('2026-03-03T12:00:00Z'); // no seasonal row that day

fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'diff'), { recursive: true });
fs.mkdirSync(BASE, { recursive: true });

const sizes = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tv: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
};

// Stable rendering: seeded random, no animations, no billboard rotation, no carets.
const FREEZE_CSS = `*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;
transition:none!important;caret-color:transparent!important}video{visibility:hidden!important}`;
function initScript() {
  let s = 42;
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

async function api(page, method, p, body) {
  return page.evaluate(async ([method, p, body]) => {
    const c = window.ApiClient;
    const r = await fetch(c.getUrl(p), {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: c.getAuthorizationHeader?.() || ('MediaBrowser Token="' + c.accessToken() + '"'), 'X-Emby-Token': c.accessToken() },
      body: body ? JSON.stringify(body) : undefined,
    });
    const t = await r.text();
    try { return JSON.parse(t); } catch { return t; }
  }, [method, p, body]);
}

async function settle(page, ms = 2500) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => Promise.all([...document.images].filter((i) => !i.complete)
    .map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 8000); }))));
  await page.addStyleTag({ content: FREEZE_CSS });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(ms);
}

async function login(page) {
  await page.goto(JF + '/web/#/login');
  const manual = page.locator('.btnManual:visible');
  await page.waitForSelector('#txtManualName:visible, .btnManual:visible', { timeout: 30000 });
  if (await manual.count()) await manual.first().click();
  await page.fill('#txtManualName', 'vt');
  await page.fill('#txtManualPassword', 'vt-password');
  await page.locator('#txtManualPassword').press('Enter');
  await page.waitForFunction(() => location.hash.startsWith('#/home'), null, { timeout: 30000 });
}

// Time until the first home row has a loaded poster, and until every row is filled.
async function timeHome(page) {
  await page.goto('about:blank');
  const t0 = Date.now();
  await page.goto(JF + '/web/#/home');
  await page.waitForSelector('.nf-row:not(.is-loading) .nf-card', { timeout: 30000 });
  const first = Date.now() - t0;
  // Rows below the fold load lazily: "screen full" = every row in view is filled.
  await page.waitForFunction(() => [...document.querySelectorAll('.nf-row')]
    .filter((r) => r.getBoundingClientRect().top < innerHeight)
    .every((r) => !r.classList.contains('is-loading')), null, { timeout: 30000 });
  return { firstRowMs: first, allRowsMs: Date.now() - t0 };
}

async function timeLibrary(page, href) {
  await page.goto('about:blank');
  const t0 = Date.now();
  await page.goto(JF + '/web/' + href);
  await page.waitForFunction(() => [...document.querySelectorAll('.page:not(.hide) .card img, .page:not(.hide) .card .cardImageContainer[style*="url"]')]
    .length > 0, null, { timeout: 30000 });
  return Date.now() - t0;
}

function compare(name) {
  const cur = path.join(OUT, 'shots', name + '.png');
  const base = path.join(BASE, name + '.png');
  if (UPDATE || !fs.existsSync(base)) {
    fs.copyFileSync(cur, base);
    return { name, status: UPDATE ? 'updated' : 'new', diff: 0 };
  }
  const a = PNG.sync.read(fs.readFileSync(base));
  const b = PNG.sync.read(fs.readFileSync(cur));
  if (a.width !== b.width || a.height !== b.height) {
    return { name, status: 'fail', diff: 1, note: `size ${a.width}x${a.height} -> ${b.width}x${b.height}` };
  }
  const d = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.15 });
  const ratio = n / (a.width * a.height);
  if (n) fs.writeFileSync(path.join(OUT, 'diff', name + '.png'), PNG.sync.write(d));
  return { name, status: ratio > MAX_DIFF ? 'fail' : 'ok', diff: Number(ratio.toFixed(5)) };
}

const browser = await chromium.launch();
const results = [];
const timings = {};

for (const [size, opts] of Object.entries(sizes)) {
  const ctx = await browser.newContext({ ...opts, locale: 'en-US', timezoneId: 'UTC' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED_TIME);
  await page.addInitScript(initScript);
  if (size === 'tv') await page.addInitScript(() => { try { localStorage.setItem('layout', 'tv'); } catch { /* about:blank */ } });

  const shot = async (name, href, wait) => { try { await shotInner(name, href, wait); } catch (e) {
    console.warn('shot failed', size, name, e.message);
    await page.screenshot({ path: path.join(OUT, 'diff', `ERROR-${size}-${name}.png`) }).catch(() => {});
    results.push({ name: `${size}-${name}`, status: 'fail', diff: 1, note: e.message.split('\n')[0] }); } };
  const shotInner = async (name, href, wait) => {
    if (href) await page.goto(JF + '/web/' + href);
    if (wait) await page.waitForSelector(wait, { timeout: 30000 }).catch(() => console.warn('wait timeout', name, wait));
    await settle(page);
    const file = `${size}-${name}`;
    await page.screenshot({ path: path.join(OUT, 'shots', file + '.png') });
    results.push(compare(file));
  };

  await page.goto(JF + '/web/#/login');
  await shot('login', null, '#txtManualName:visible, .btnManual:visible');
  await login(page);

  const ids = await page.evaluate(async () => {
    const c = window.ApiClient, u = c.getCurrentUserId();
    const q = (t) => c.getItems(u, { IncludeItemTypes: t, Recursive: true, SortBy: 'SortName', Limit: 3 });
    const [m, s] = await Promise.all([q('Movie'), q('Series')]);
    const views = await c.getUserViews({}, u);
    return {
      movies: m.Items.map((i) => i.Id), series: s.Items.map((i) => i.Id),
      movieLib: views.Items.find((v) => v.CollectionType === 'movies')?.Id,
      showLib: views.Items.find((v) => v.CollectionType === 'tvshows')?.Id,
      serverId: c.serverId(), user: u,
    };
  });
  // Deterministic user state: 2 favorites (My List), 1 movie in progress.
  for (const id of [ids.movies[0], ids.series[0]]) await api(page, 'POST', `UserFavoriteItems/${id}`);
  await api(page, 'POST', `UserItems/${ids.movies[1]}/UserData`, { PlaybackPositionTicks: 15000000, LastPlayedDate: FIXED_TIME.toISOString() });

  try {
    timings[size] = await timeHome(page);
    timings[size].moviesLibraryMs = await timeLibrary(page, `#/movies?topParentId=${ids.movieLib}`);
  } catch (e) {
    console.warn('timing failed', size, e.message);
    await page.screenshot({ path: path.join(OUT, 'diff', `ERROR-${size}-timing.png`) }).catch(() => {});
    fs.writeFileSync(path.join(OUT, 'diff', `ERROR-${size}-timing.html`), await page.content());
    timings[size] = { firstRowMs: -1, allRowsMs: -1, moviesLibraryMs: -1 };
  }

  await shot('home', '#/home', '.nf-row:not(.is-loading)');
  await shot('movies', `#/movies?topParentId=${ids.movieLib}`, '.page:not(.hide) .card');
  await shot('shows', `#/tv?topParentId=${ids.showLib}`, '.page:not(.hide) .card');
  await shot('movie-details', `#/details?id=${ids.movies[2]}`, '.itemDetailPage:not(.hide)');
  await shot('series-details', `#/details?id=${ids.series[0]}`, '.itemDetailPage:not(.hide) .amb-eps-row');
  await shot('mylist', `#/list?type=Movie,Series&IsFavorite=true&serverId=${ids.serverId}`, '.page:not(.hide) .card');
  await shot('search', '#/search?query=a', '.page:not(.hide) .card');
  if (size === 'tv') {
    // Remote control: down from the billboard, then two titles to the right.
    try {
      await page.goto(JF + '/web/#/home');
      await page.waitForSelector('.nf-row:not(.is-loading) .nf-card', { timeout: 30000 });
      await settle(page, 1500);
      for (const k of ['ArrowDown', 'ArrowRight', 'ArrowRight']) { await page.keyboard.press(k); await page.waitForTimeout(300); }
      if (!await page.evaluate(() => document.activeElement.classList.contains('nf-card'))) throw new Error('remote: no card has the focus');
      await shot('rows', null);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      if (!await page.evaluate(() => !!document.activeElement.closest('.amb-hero'))) throw new Error('remote: Back did not return to the billboard');
    } catch (e) { results.push({ name: 'tv-remote', status: 'fail', diff: 1, note: e.message.split('\n')[0] }); }
  }
  if (size === 'desktop') try {
    // Hover preview on the first home card.
    await page.goto(JF + '/web/#/home');
    await page.waitForSelector('.nf-row:not(.is-loading) .nf-card', { timeout: 30000 });
    await settle(page, 500);
    const card = page.locator('.nf-row:not(.is-loading) .nf-card').first();
    const box = await card.boundingBox();
    await page.mouse.move(box.x + box.width / 2 - 3, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForSelector('.amb-nfp.is-open', { timeout: 10000 }).catch(() => console.warn('preview did not open'));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, 'shots', 'desktop-preview.png') });
    results.push(compare('desktop-preview'));
  } catch (e) { results.push({ name: 'desktop-preview', status: 'fail', diff: 1, note: e.message.split('\n')[0] }); }
  await ctx.close();
}
await browser.close();

const failed = results.filter((r) => r.status === 'fail');
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ results, timings }, null, 2));
const md = ['## Jellyflix visual check', '',
  ...results.map((r) => `- ${r.status === 'fail' ? 'FAIL' : r.status} ${r.name}: ${(r.diff * 100).toFixed(2)}%${r.note ? ' (' + r.note + ')' : ''}`),
  '', '## Load timing (CI runner, small library)', '',
  ...Object.entries(timings).map(([s, t]) => `- ${s}: first row ${t.firstRowMs} ms, screen full ${t.allRowsMs} ms, Movies page ${t.moviesLibraryMs} ms`)];
fs.writeFileSync(path.join(OUT, 'summary.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
process.exit(failed.length ? 1 : 0);
