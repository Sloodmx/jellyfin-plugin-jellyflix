// Pure helpers shared by shoot.mjs, readme-shots.mjs and selftest.test.mjs.
// Nothing here touches a browser or the Jellyfin server, so it can be unit
// tested with `npm run test:unit`.
import fs from 'node:fs';
import path from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

// Default allowed share of differing pixels. 0.1 % of a 1920x1080 viewport
// is ~2000 px: a missing 30x30 badge (900 px) or a 100x20 pill (2000 px) is
// caught, unlike the old 1 % (20736 px). Per-step thresholds can be tighter.
export const DEFAULT_MAX_DIFF = 0.001;

export function parseArgs(argv) {
  const opts = { update: false, help: false, only: null };
  for (const arg of argv) {
    if (arg === '--update') opts.update = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--only=')) {
      opts.only = arg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--only') {
      throw new Error('use --only=desktop,tv');
    } else {
      throw new Error(`unknown argument: ${arg} (supported: --update, --only=desktop,phone,tv, --help)`);
    }
  }
  return opts;
}

// movies.txt: one "Title|Year|Genre" per line; blank and # lines ignored.
export function parseMoviesTxt(text) {
  const out = [];
  for (const [idx, raw] of String(text).split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split('|').map((s) => s.trim());
    if (parts.length !== 3 || parts.some((p) => !p)) {
      throw new Error(`movies.txt line ${idx + 1}: expected "Title|Year|Genre", got ${JSON.stringify(raw)}`);
    }
    out.push({ title: parts[0], year: parts[1], genre: parts[2] });
  }
  if (!out.length) throw new Error('movies.txt has no entries');
  return out;
}

// Must stay in sync with setup.sh (3 shows x 2 seasons x 4 episodes).
export const FIXTURE = Object.freeze({
  series: ['Alpha Station', 'Bright Harbor', 'Cold Signal'],
  seasonsPerSeries: 2,
  episodesPerSeason: 4,
});

export function expectedCounts(movieRows) {
  const series = FIXTURE.series.length;
  const episodes = series * FIXTURE.seasonsPerSeries * FIXTURE.episodesPerSeason;
  const movies = movieRows.length;
  return { movies, series, episodes, totalVideoItems: movies + episodes };
}

// ------------------------------------------------------------------ requests
// Only the Jellyfin server itself may be contacted. data:/blob:/about: are
// browser-internal. Everything else (YouTube, TMDb, fonts, trackers...) is
// external and must never be requested by the visual suite.
export function classifyUrl(rawUrl, baseUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return 'invalid';
  }
  if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return 'internal';
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'other-scheme';
  let base;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new Error(`invalid base URL: ${baseUrl}`);
  }
  return u.origin === base.origin ? 'local' : 'external';
}

export function isLocalRequest(rawUrl, baseUrl) {
  const kind = classifyUrl(rawUrl, baseUrl);
  return kind === 'local' || kind === 'internal';
}

// ------------------------------------------------------------------ server clock
// /GetUtcTime returns RequestReceptionTime / ResponseTransmissionTime. Some
// servers/builds do not expose it, so fall back to the HTTP Date header (or
// ServerTimeUtc if a response body happens to contain it).
export function parseServerNow({ json = null, dateHeader = null } = {}) {
  const fromJson = (value) => {
    if (value == null) return null;
    if (typeof value === 'number' && Number.isFinite(value)) return value > 1e12 ? value : value * 1000;
    if (typeof value === 'string') {
      const t = Date.parse(value);
      return Number.isFinite(t) ? t : null;
    }
    if (typeof value === 'object') {
      return fromJson(value.ResponseTransmissionTime ?? value.responseTransmissionTime ?? value.ServerTimeUtc ?? value.serverTimeUtc ?? value.RequestReceptionTime ?? value.requestReceptionTime ?? value.data ?? value.Data);
    }
    return null;
  };
  const a = fromJson(json);
  if (a != null) return a;
  if (typeof dateHeader === 'string') {
    const t = Date.parse(dateHeader);
    if (Number.isFinite(t)) return t;
  }
  return null;
}

// ------------------------------------------------------------------ pixel compare
export function comparePngBuffers(baseBuf, curBuf, maxDiff = DEFAULT_MAX_DIFF) {
  const a = PNG.sync.read(baseBuf);
  const b = PNG.sync.read(curBuf);
  if (a.width !== b.width || a.height !== b.height) {
    return {
      status: 'fail',
      diff: 1,
      note: `size ${a.width}x${a.height} -> ${b.width}x${b.height}`,
      diffPng: null,
      pixels: null,
    };
  }
  const d = new PNG({ width: a.width, height: a.height });
  const pixels = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.15 });
  const ratio = pixels / (a.width * a.height);
  const failed = ratio > maxDiff;
  return {
    status: failed ? 'fail' : 'ok',
    diff: Number(ratio.toFixed(6)),
    note: failed ? `${pixels} of ${a.width * a.height} px differ (max ${(maxDiff * 100).toFixed(3)}%)` : null,
    diffPng: pixels ? PNG.sync.write(d) : null,
    pixels,
  };
}

// Compare outFile with baseFile. A missing baseline without --update is a
// failure: silently copying the current image as baseline (the old
// behaviour) made deleting a baseline look green.
//
// With --update the capture is NOT copied yet: callers stage it in a
// PendingBaselines collector and only commit at the end of a fully passing run.
export function resolveBaseline({ curFile, baseFile, update = false, maxDiff = DEFAULT_MAX_DIFF }) {
  const existed = fs.existsSync(baseFile);
  if (update) {
    if (!fs.existsSync(curFile)) {
      throw new Error(`cannot stage baseline: capture missing: ${curFile}`);
    }
    return {
      status: existed ? 'updated' : 'new',
      diff: 0,
      note: null,
      diffPng: null,
      pixels: 0,
      pending: true,
      curFile,
      baseFile,
    };
  }
  if (!existed) {
    return {
      status: 'fail',
      diff: 1,
      note: `baseline missing: ${path.basename(baseFile)} (run "npm run update" and review the new image)`,
      diffPng: null,
      pixels: null,
    };
  }
  const res = comparePngBuffers(fs.readFileSync(baseFile), fs.readFileSync(curFile), maxDiff);
  return res;
}

export function isPassingStatus(status) {
  return status === 'ok' || status === 'updated' || status === 'new';
}

// Collect baseline captures staged during --update and copy them only once the
// whole run has passed. Steps use their own collector and merge into the run
// collector only after their assertions and tracker checks succeed.
export function createPendingBaselines() {
  const entries = new Map();
  return {
    stage(curFile, baseFile) {
      const baseResolver = path.resolve(baseFile);
      entries.set(baseResolver, {
        curFile: path.resolve(curFile),
        baseFile: baseResolver,
      });
    },
    merge(other) {
      if (!other) return;
      for (const entry of other.entries()) {
        entries.set(entry.baseFile, entry);
      }
    },
    entries() {
      return [...entries.values()];
    },
    size() {
      return entries.size;
    },
    commit() {
      let count = 0;
      for (const { curFile, baseFile } of entries.values()) {
        fs.mkdirSync(path.dirname(baseFile), { recursive: true });
        fs.copyFileSync(curFile, baseFile);
        count += 1;
      }
      entries.clear();
      return count;
    },
    discard() {
      entries.clear();
    },
  };
}

// ------------------------------------------------------------------ polling
export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function poll(fn, { timeout = 10000, interval = 100, message = 'condition not met', onError = 'last' } = {}) {
  const started = Date.now();
  let lastError = null;
  for (;;) {
    try {
      const value = await fn();
      if (value) return value;
      lastError = null;
    } catch (e) {
      lastError = e;
      if (onError === 'throw') throw e;
    }
    if (Date.now() - started >= timeout) {
      throw new Error(`${message} (timed out after ${timeout} ms${lastError ? `: ${lastError.message}` : ''})`);
    }
    await sleep(interval);
  }
}

// ------------------------------------------------------------------ report
export function buildSummary({ results, timings, environment = {} }) {
  const failed = results.filter((r) => r.status === 'fail');
  const skipped = results.filter((r) => r.status === 'skip');
  const lines = ['## Jellyflix visual check', ''];
  if (environment.url) {
    lines.push(`Server: ${environment.url}${environment.version ? ` · Jellyflix ${environment.version}` : ''}${environment.serverNow ? ` · clock ${environment.serverNow}` : ''}`, '');
  }
  lines.push('| status | check | diff | notes |', '| --- | --- | --- | --- |');
  for (const r of results) {
    const diff = r.status === 'skip' ? '—' : `${(Number(r.diff || 0) * 100).toFixed(3)}%`;
    const note = String(r.note || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    lines.push(`| ${r.status === 'fail' ? 'FAIL' : r.status.toUpperCase()} | ${r.name} | ${diff} | ${note} |`);
  }
  lines.push('', `Totals: ${results.length} checks, ${failed.length} failed, ${skipped.length} skipped.`);
  if (failed.length) {
    lines.push('', '### Failures', '', ...failed.map((r) => `- **${r.name}**: ${r.note || 'failed'}`));
  }
  lines.push('', '## Load timing (CI runner, small local library)', '');
  for (const [size, t] of Object.entries(timings || {})) {
    lines.push(`- ${size}: first row ${t.firstRowMs} ms, screen full ${t.allRowsMs} ms, Movies page ${t.moviesLibraryMs} ms`);
  }
  return lines.join('\n') + '\n';
}
