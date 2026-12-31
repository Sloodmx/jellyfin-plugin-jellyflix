/* Summaries of Jellyfin Enhanced's Seerr cards (43-seerr-cards.js): reuse, one
   request per title, movie and series ids kept apart, then TMDb through the
   Jellyflix server, failures, hidden summaries and no summary. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { DEFAULT_WEB_DIR } from '../../scripts/build-web.mjs';

const SOURCE = fs.readFileSync(path.join(DEFAULT_WEB_DIR, 'modules', '43-seerr-cards.js'), 'utf8');
const NONE = 'Aucune information disponible.';

function setup({ details = async () => null, tmdb = async () => ({ Overview: '' }), enhanced = true } = {}) {
  const calls = [];
  const asked = []; // of the Jellyflix server
  const timers = [];
  const cards = [];
  const listeners = {};
  let now = 1000;
  let redrawn = null;
  const ask = (type) => async (id) => { calls.push(`${type}:${id}`); return details(type, id); };
  const window = {
    Jellyflix: {
      userKey: () => 'server:user',
      api: () => ({
        getUrl: (url, query) => `${url}?language=${query.language}`,
        getJSON: async (url) => { asked.push(url); return tmdb(url); },
      }),
    },
    setTimeout: (fn, ms, value) => { timers.push(() => fn(value)); },
  };
  if (enhanced) {
    window.JellyfinEnhanced = {
      t: (key) => (key === 'jellyseerr_card_no_info' ? NONE : key),
      jellyseerrAPI: { fetchTvShowDetails: ask('tv'), fetchMovieDetails: ask('movie') },
    };
  }
  // One frame per event: run it once the handler has returned.
  let frame = null;
  window.requestAnimationFrame = (fn) => { frame = fn; };
  const document = {
    documentElement: { lang: 'fr-CA' },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    querySelectorAll: () => cards.filter((c) => c.box).map((c) => c.box),
  };
  class MutationObserver {
    constructor(fn) { this.fn = fn; }
    observe() { redrawn = this.fn; }
  }
  vm.runInNewContext(SOURCE, { window, document, MutationObserver, Promise, Date: { now: () => now } });

  function card(type, id) {
    const link = { getAttribute: (n) => (n === 'data-media-type' ? type : String(id)) };
    const self = {
      box: null,
      draw(text) {
        const attrs = new Set();
        const content = {
          textContent: text,
          hasAttribute: (n) => attrs.has(n),
          setAttribute: (n) => attrs.add(n),
          removeAttribute: (n) => attrs.delete(n),
        };
        const classes = new Set();
        const classList = { toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); } };
        self.box = { content, classes, classList, closest: () => self, querySelector: () => content };
      },
      querySelector: (sel) => (sel === '.jellyseerr-overview' ? self.box : link),
      open(text) {
        self.draw(text);
        listeners.mouseover({ target: { closest: () => self } });
        if (frame) { frame(); frame = null; }
      },
      get text() { return self.box.content.textContent; },
      get empty() { return self.box.classes.has('nf-no-text'); },
    };
    cards.push(self);
    return self;
  }
  return { calls, asked, card, timeout: () => timers.splice(0).forEach((fn) => fn()), redraw: () => redrawn && redrawn(), later: (ms) => { now += ms; } };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('reuses the summary of another card of the same title without a request', () => {
  const page = setup();
  page.card('tv', 7).open('A group of friends.');
  const second = page.card('tv', 7);
  second.open(NONE);
  assert.equal(second.text, 'A group of friends.');
  assert.deepEqual(page.calls, []);
});

test('asks once per title, on opening only, and cuts at 500 characters', async () => {
  const page = setup({ details: async () => ({ overview: 'x'.repeat(600) }) });
  const card = page.card('tv', 7);
  card.draw(NONE);
  page.redraw();
  assert.deepEqual(page.calls, []);
  card.open(NONE);
  assert.equal(card.text, '…');
  card.open(NONE);
  await settle();
  assert.equal(card.text, 'x'.repeat(500));
  card.draw(NONE); // drawn again by Jellyfin Enhanced
  page.redraw();
  assert.equal(card.text, 'x'.repeat(500));
  assert.deepEqual(page.calls, ['tv:7']);
});

test('a movie and a series with the same id stay apart', async () => {
  const page = setup({ details: async (type) => ({ overview: `the ${type}` }) });
  const tv = page.card('tv', 7);
  const movie = page.card('movie', 7);
  tv.open(NONE);
  movie.open(NONE);
  await settle();
  assert.equal(tv.text, 'the tv');
  assert.equal(movie.text, 'the movie');
});

test('no summary anywhere leaves the poster alone and is not asked again', async () => {
  const page = setup({ details: async () => ({ overview: '' }) });
  const card = page.card('movie', 7);
  card.open(NONE);
  await settle();
  assert.equal(card.empty, true);
  page.later(3600 * 1000);
  card.open(NONE);
  assert.equal(card.empty, true);
  assert.equal(page.calls.length, 1);
  assert.deepEqual(page.asked, ['Jellyflix/Overview/movie/7?language=fr-CA']);
});

test('TMDb is asked when Seerr has no summary, and only then', async () => {
  const page = setup({
    details: async (type) => ({ overview: type === 'tv' ? '' : 'From Seerr.' }),
    tmdb: async () => ({ Overview: 'From TMDb.' }),
  });
  const tv = page.card('tv', 7);
  const movie = page.card('movie', 7);
  tv.open(NONE);
  movie.open(NONE);
  await settle();
  assert.equal(tv.text, 'From TMDb.');
  assert.equal(tv.empty, false);
  assert.equal(movie.text, 'From Seerr.');
  assert.deepEqual(page.asked, ['Jellyflix/Overview/tv/7?language=fr-CA']);
});

test('a failing or silent Seerr does not keep TMDb from being asked', async () => {
  const page = setup({
    details: (type) => (type === 'tv' ? Promise.reject(new Error('502')) : new Promise(() => {})),
    tmdb: async () => ({ Overview: 'From TMDb.' }),
  });
  const tv = page.card('tv', 7);
  const movie = page.card('movie', 7);
  tv.open(NONE);
  movie.open(NONE);
  await settle();
  assert.equal(tv.text, 'From TMDb.');
  assert.equal(movie.text, '…');
  page.timeout();
  await settle();
  assert.equal(movie.text, 'From TMDb.');
});

test('a summary hidden from this user is not looked for elsewhere', async () => {
  const page = setup({
    details: async (type) => {
      if (type === 'tv') { return { overview: '', jeSpoilerGuard: true }; }
      throw Object.assign(new Error('403'), { status: 403 });
    },
    tmdb: async () => ({ Overview: 'Spoiler.' }),
  });
  const cards = [page.card('tv', 7), page.card('movie', 7)];
  cards.forEach((card) => card.open(NONE));
  await settle();
  assert.deepEqual(cards.map((card) => card.empty), [true, true]);
  assert.deepEqual(page.asked, []);
});

test('after a failure the next opening a few seconds later asks again', async () => {
  let fail = true;
  const page = setup({ details: async () => { if (fail) throw new Error('502'); return { overview: 'Back.' }; } });
  const card = page.card('tv', 7);
  card.open(NONE);
  await settle();
  assert.equal(card.empty, true);
  card.open(NONE);
  assert.equal(page.calls.length, 1);
  fail = false;
  page.later(6 * 1000);
  card.open(NONE);
  await settle();
  assert.equal(card.text, 'Back.');
  assert.equal(card.empty, false);
  assert.equal(page.calls.length, 2);
});

test('does nothing without Jellyfin Enhanced', () => {
  const page = setup({ enhanced: false });
  const card = page.card('tv', 7);
  card.open(NONE);
  page.redraw();
  assert.equal(card.text, NONE);
});
