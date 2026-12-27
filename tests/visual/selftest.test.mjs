// Unit tests for the pure visual-test helpers: `npm run test:unit`.
// These need no Jellyfin server, ffmpeg or browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import {
  DEFAULT_MAX_DIFF, FIXTURE, buildSummary, classifyUrl, comparePngBuffers, createPendingBaselines,
  expectedCounts, isLocalRequest, isPassingStatus, parseArgs, parseMoviesTxt, parseServerNow, poll,
  resolveBaseline, sleep,
} from './lib.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));

function png(width, height, fn = () => [0, 0, 0, 255]) {
  const p = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = fn(x, y);
      const i = (y * width + x) * 4;
      p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = a;
    }
  }
  return PNG.sync.write(p);
}

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'jellyflix-vt-unit-'));
}

test('parseArgs understands --update, --only and --help; rejects unknown flags', () => {
  assert.deepEqual(parseArgs([]), { update: false, help: false, only: null });
  assert.deepEqual(parseArgs(['--update', '--only=desktop,tv']), { update: true, help: false, only: ['desktop', 'tv'] });
  assert.equal(parseArgs(['--help']).help, true);
  assert.throws(() => parseArgs(['--bogus']), /unknown argument/);
  assert.throws(() => parseArgs(['--only']), /--only=/);
});

test('parseMoviesTxt reads the checked-in fixture and ignores blanks/comments', () => {
  const text = fs.readFileSync(path.join(DIR, 'movies.txt'), 'utf8');
  const rows = parseMoviesTxt(text);
  assert.equal(rows.length, 20);
  assert.deepEqual(rows[0], { title: 'Amber Road', year: '2019', genre: 'Drama' });
  assert.equal(parseMoviesTxt('\n# comment\nA|2020|Drama\n').length, 1);
  assert.throws(() => parseMoviesTxt('A|2020'), /expected "Title\|Year\|Genre"/);
  assert.throws(() => parseMoviesTxt('\n# only comments\n'), /no entries/);
});

test('expectedCounts matches the setup.sh fixture (3 series x 2 seasons x 4 episodes)', () => {
  const rows = parseMoviesTxt(fs.readFileSync(path.join(DIR, 'movies.txt'), 'utf8'));
  const c = expectedCounts(rows);
  assert.equal(FIXTURE.series.length, 3);
  assert.deepEqual(c, { movies: 20, series: 3, episodes: 24, totalVideoItems: 44 });
});

test('classifyUrl allows only the Jellyfin origin plus data/blob/about', () => {
  const base = 'http://localhost:8096';
  assert.equal(classifyUrl('http://localhost:8096/web/index.html', base), 'local');
  assert.equal(classifyUrl('http://localhost:8096/Jellyflix/tv.css', base), 'local');
  assert.equal(classifyUrl('data:image/png;base64,AAAA', base), 'internal');
  assert.equal(classifyUrl('blob:http://localhost:8096/abc', base), 'internal');
  assert.equal(classifyUrl('about:blank', base), 'internal');
  assert.equal(classifyUrl('https://www.youtube.com/embed/x', base), 'external');
  assert.equal(classifyUrl('https://api.themoviedb.org/3/trending', base), 'external');
  assert.equal(classifyUrl('http://localhost:8097/', base), 'external');
  assert.equal(classifyUrl('http://127.0.0.1:8096/', base), 'external');
  assert.equal(classifyUrl('ws://localhost:8096/socket', base), 'other-scheme');
  assert.equal(classifyUrl('not a url', base), 'invalid');
  assert.equal(isLocalRequest('https://fonts.googleapis.com/css', base), false);
  assert.equal(isLocalRequest('http://localhost:8096/Users', base), true);
  assert.throws(() => classifyUrl('http://x/', 'not a url'), /invalid base URL/);
});

test('parseServerNow reads /GetUtcTime JSON, nested fields, Date header and rejects garbage', () => {
  const iso = '2026-12-26T10:00:00.000Z';
  const ms = Date.parse(iso);
  assert.equal(parseServerNow({ json: { ResponseTransmissionTime: iso } }), ms);
  assert.equal(parseServerNow({ json: { responseTransmissionTime: iso } }), ms);
  assert.equal(parseServerNow({ json: { ServerTimeUtc: iso } }), ms);
  assert.equal(parseServerNow({ json: { data: { serverTimeUtc: iso } } }), ms);
  assert.equal(parseServerNow({ json: ms }), ms);
  assert.equal(parseServerNow({ json: { ResponseTransmissionTime: 'garbage' }, dateHeader: 'Sat, 26 Dec 2026 10:00:00 GMT' }), ms);
  assert.equal(parseServerNow({ dateHeader: 'Sat, 26 Dec 2026 10:00:00 GMT' }), ms);
  assert.equal(parseServerNow({}), null);
  assert.equal(parseServerNow({ json: { nope: 1 }, dateHeader: 'nope' }), null);
});

test('comparePngBuffers: identical passes, size mismatch fails, threshold is enforced', () => {
  const black = png(100, 100);
  const same = comparePngBuffers(black, black);
  assert.equal(same.status, 'ok');
  assert.equal(same.diff, 0);
  assert.equal(same.diffPng, null);

  // 50 differing pixels out of 10000 = 0.5 %: over the 0.1 % default.
  const speck = png(100, 100, (x, y) => (x < 5 && y < 10 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
  const over = comparePngBuffers(black, png(100, 100), 0.001);
  assert.equal(over.status, 'ok');
  const fail = comparePngBuffers(black, speck, DEFAULT_MAX_DIFF);
  assert.equal(fail.status, 'fail');
  assert.equal(fail.pixels, 50);
  assert.equal(fail.diff, 0.005);
  assert.ok(fail.diffPng && fail.diffPng.length > 0);
  assert.match(fail.note, /50 of 10000 px differ/);
  // The same change passes with an explicit looser per-step threshold.
  assert.equal(comparePngBuffers(black, speck, 0.01).status, 'ok');

  const bigger = comparePngBuffers(black, png(100, 101));
  assert.equal(bigger.status, 'fail');
  assert.match(bigger.note, /size 100x100 -> 100x101/);
});

test('resolveBaseline: missing baseline fails unless --update, which only stages pending updates', () => {
  const dir = tmp();
  const cur = path.join(dir, 'cur.png');
  const base = path.join(dir, 'baseline', 'x.png');
  fs.writeFileSync(cur, png(20, 20, () => [10, 20, 30, 255]));
  const pending = createPendingBaselines();
  try {
    const missing = resolveBaseline({ curFile: cur, baseFile: base, update: false });
    assert.equal(missing.status, 'fail');
    assert.equal(isPassingStatus(missing.status), false);
    assert.match(missing.note, /baseline missing: x\.png/);
    assert.equal(fs.existsSync(base), false, 'must not silently create a baseline');

    const added = resolveBaseline({ curFile: cur, baseFile: base, update: true });
    assert.equal(added.status, 'new');
    assert.equal(isPassingStatus(added.status), true);
    assert.equal(added.pending, true);
    assert.equal(fs.existsSync(base), false, '--update must not write baseline before commit');
    pending.stage(added.curFile, added.baseFile);
    assert.equal(pending.size(), 1);
    assert.equal(fs.existsSync(base), false);
    assert.equal(pending.commit(), 1);
    assert.equal(fs.existsSync(base), true);
    assert.equal(pending.size(), 0);

    const again = resolveBaseline({ curFile: cur, baseFile: base, update: true });
    assert.equal(again.status, 'updated');
    assert.equal(again.pending, true);
    assert.equal(again.baseFile, base);
    // Discarding pending updates must leave the existing baseline untouched.
    const before = fs.readFileSync(base);
    fs.writeFileSync(cur, png(20, 20, () => [255, 0, 0, 255]));
    const updated = resolveBaseline({ curFile: cur, baseFile: base, update: true });
    const discarded = createPendingBaselines();
    discarded.stage(updated.curFile, updated.baseFile);
    discarded.discard();
    assert.deepEqual(fs.readFileSync(base), before);

    // Staging the same base twice keeps the latest capture and counts once.
    const cur2 = path.join(dir, 'cur2.png');
    fs.writeFileSync(cur2, png(20, 20, () => [0, 255, 0, 255]));
    const merged = createPendingBaselines();
    merged.stage(updated.curFile, updated.baseFile);
    merged.stage(cur2, base);
    assert.equal(merged.size(), 1);
    assert.equal(merged.commit(), 1);
    assert.deepEqual(fs.readFileSync(base), fs.readFileSync(cur2));

    const changed = resolveBaseline({ curFile: cur, baseFile: base, update: false });
    assert.equal(changed.status, 'fail');

    fs.copyFileSync(base, cur);
    const pass = resolveBaseline({ curFile: cur, baseFile: base, update: false });
    assert.equal(pass.status, 'ok');
    assert.equal(pass.diff, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveBaseline reports a changed image and applies the per-step threshold', () => {
  const dir = tmp();
  const cur = path.join(dir, 'cur.png');
  const base = path.join(dir, 'base.png');
  fs.writeFileSync(base, png(50, 50));
  fs.writeFileSync(cur, png(50, 50, (x, y) => (x < 3 && y < 5 ? [255, 255, 255, 255] : [0, 0, 0, 255])));
  try {
    // 15 / 2500 = 0.6 %
    assert.equal(resolveBaseline({ curFile: cur, baseFile: base, maxDiff: 0.01 }).status, 'ok');
    const strict = resolveBaseline({ curFile: cur, baseFile: base, maxDiff: 0.001 });
    assert.equal(strict.status, 'fail');
    assert.equal(strict.pixels, 15);
    assert.equal(fs.readFileSync(base).equals(png(50, 50)), true, 'baseline must not be overwritten without --update');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('poll retries until the condition holds and throws a clear error on timeout', async () => {
  let n = 0;
  const value = await poll(() => (++n >= 3 ? 'ready' : false), { timeout: 1000, interval: 5, message: 'never ready' });
  assert.equal(value, 'ready');
  await assert.rejects(() => poll(() => false, { timeout: 30, interval: 10, message: 'still not ready' }), /still not ready \(timed out after 30 ms\)/);
  await assert.rejects(() => poll(() => { throw new Error('boom'); }, { timeout: 30, interval: 10, message: 'failed' }), /failed \(timed out after 30 ms: boom\)/);
  await assert.rejects(() => poll(() => { throw new Error('boom'); }, { timeout: 100, interval: 5, onError: 'throw' }), /boom/);
  await sleep(1);
});

test('buildSummary lists every check, failures and timings', () => {
  const md = buildSummary({
    environment: { url: 'http://localhost:8096', version: '1.3.2.4', serverNow: '2026-12-26T10:00:00Z' },
    results: [
      { name: 'desktop-home', status: 'ok', diff: 0 },
      { name: 'desktop-login', status: 'fail', diff: 0.02, note: 'baseline missing: desktop-login.png' },
      { name: 'extra-plugins', status: 'skip', note: 'Custom Tabs not installed' },
    ],
    timings: { desktop: { firstRowMs: 100, allRowsMs: 250, moviesLibraryMs: 90 } },
  });
  assert.match(md, /Jellyflix visual check/);
  assert.match(md, /Server: http:\/\/localhost:8096 · Jellyflix 1\.3\.2\.4/);
  assert.match(md, /\| FAIL \| desktop-login \| 2\.000% \| baseline missing/);
  assert.match(md, /\| SKIP \| extra-plugins \| — \| Custom Tabs not installed/);
  assert.match(md, /Totals: 3 checks, 1 failed, 1 skipped/);
  assert.match(md, /desktop: first row 100 ms, screen full 250 ms, Movies page 90 ms/);
});
