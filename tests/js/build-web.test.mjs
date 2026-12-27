/* Web asset build invariants: manifest validation, ordered try/catch module
   wrapping, LF normalization and the CSS-only TV stylesheet curation. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  DEFAULT_WEB_DIR,
  composeCss,
  composeJs,
  composeTvCss,
  loadManifest,
  normalizeEol,
  validateManifest,
  wrapModules,
} from '../../scripts/build-web.mjs';
import { transformTvCss } from '../../scripts/lib/tv-css.mjs';

function tempWebDir(t, { js = { 'a.js': 'window.A = 1;' }, css = { 'a.css': '.a {}' }, coreJs = 'window.core = 1;', coreCss = 'html.jellyflix {}' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jellyflix-web-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'modules'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'jellyflix.js'), coreJs);
  fs.writeFileSync(path.join(dir, 'jellyflix.css'), coreCss);
  fs.writeFileSync(path.join(dir, 'tv-extra.css'), 'html.layout-tv .card {}');
  for (const [name, content] of Object.entries(js)) fs.writeFileSync(path.join(dir, 'modules', name), content);
  for (const [name, content] of Object.entries(css)) fs.writeFileSync(path.join(dir, 'modules', name), content);
  return dir;
}

test('repository manifest validates and matches Web/modules exactly once', () => {
  const manifest = validateManifest(loadManifest(), DEFAULT_WEB_DIR);
  assert.ok(manifest.js.includes('05-tracks.js'));
  assert.ok(manifest.js.indexOf('05-tracks.js') < manifest.js.indexOf('40-me.js'));
  assert.ok(manifest.js.indexOf('40-me.js') < manifest.js.indexOf('95-mobile.js'));
  assert.ok(manifest.css.includes('90-netflix.css'));
  assert.ok(manifest.tv.files.includes('tv-extra.css'));
  assert.ok(manifest.tv.modules.includes('96-tv.css'));
});

test('validateManifest rejects unlisted module files', (t) => {
  const dir = tempWebDir(t, { js: { 'a.js': '1;', 'b.js': '2;' }, css: { 'a.css': '' } });
  const manifest = { js: ['a.js'], css: ['a.css'], tv: { files: ['tv-extra.css'] } };
  assert.throws(() => validateManifest(manifest, dir), /missing from manifest "js": b\.js/);
});

test('validateManifest accepts tv.modules subset and rejects invalid entries', (t) => {
  const dir = tempWebDir(t, { css: { 'a.css': 'html.jellyflix .a {}', 'b.css': 'html.layout-tv .b {}' } });
  const base = { js: ['a.js'], css: ['a.css', 'b.css'], tv: { files: ['tv-extra.css'], modules: ['b.css'] } };
  assert.deepEqual(validateManifest(base, dir).tv.modules, ['b.css']);
  assert.throws(
    () => validateManifest({ ...base, tv: { files: ['tv-extra.css'], modules: ['missing.css'] } }, dir),
    /missing module/,
  );
  assert.throws(
    () => validateManifest({ ...base, tv: { files: ['tv-extra.css'], modules: ['b.css', 'b.css'] } }, dir),
    /more than once/,
  );
});

test('validateManifest rejects duplicate and missing manifest entries', (t) => {
  const dir = tempWebDir(t);
  assert.throws(
    () => validateManifest({ js: ['a.js', 'a.js'], css: ['a.css'], tv: { files: ['tv-extra.css'] } }, dir),
    /more than once/,
  );
  assert.throws(
    () => validateManifest({ js: ['missing.js'], css: ['a.css'], tv: { files: ['tv-extra.css'] } }, dir),
    /missing module/,
  );
  assert.throws(
    () => validateManifest({ js: ['a.js'], css: ['a.css'], tv: { files: ['tv-extra.css', 'tv-extra.css'] } }, dir),
    /more than once/,
  );
});

test('validateManifest rejects an empty/invalid manifest shape', (t) => {
  const dir = tempWebDir(t);
  assert.throws(() => validateManifest([], dir), /must be a JSON object/);
  assert.throws(() => validateManifest({ js: [], css: ['a.css'], tv: { files: ['tv-extra.css'] } }, dir), /non-empty array/);
  assert.throws(() => validateManifest({ js: ['a.js'], css: ['a.css'] }, dir), /"tv"/);
});

test('wrapModules keeps order and wraps every module in its own try/catch', () => {
  const core = 'window.core = true;\r\n';
  const modules = [
    { name: 'a.js', code: 'window.a = 1;\r\n' },
    { name: 'b.js', code: 'throw new Error("boom");' },
  ];
  const out = wrapModules(core, modules);
  assert.ok(!out.includes('\r'), 'output must be LF-normalized');
  assert.ok(out.startsWith('/* Jellyflix core: Web/jellyflix.js */\nwindow.core = true;\n'));
  const a = out.indexOf('console.warn(\'Jellyflix module a.js failed:\', err);');
  const b = out.indexOf('console.warn(\'Jellyflix module b.js failed:\', err);');
  assert.ok(a > 0 && b > a, 'modules stay in manifest order');
  assert.equal((out.match(/try \{/g) ?? []).length, 2);
  assert.equal((out.match(/\} catch \(err\) \{/g) ?? []).length, 2);
  // A module body stays inside its own try block.
  const firstTry = out.indexOf('try {');
  const firstCatch = out.indexOf('} catch (err) {');
  assert.ok(out.indexOf('window.a = 1;') > firstTry && out.indexOf('window.a = 1;') < firstCatch);
  assert.ok(out.indexOf('throw new Error("boom");') > firstCatch);
});

test('composeJs and composeCss use manifest order, not alphabetical order', (t) => {
  const dir = tempWebDir(t, { js: { '10-b.js': 'b();', '20-a.js': 'a();' }, css: { '10-b.css': '.b{}', '20-a.css': '.a{}' } });
  const manifest = { js: ['20-a.js', '10-b.js'], css: ['20-a.css', '10-b.css'], tv: { files: ['tv-extra.css'] } };
  const js = composeJs(dir, manifest);
  assert.ok(js.indexOf('a();') < js.indexOf('b();'));
  const css = composeCss(dir, manifest);
  assert.ok(css.indexOf('.a{}') < css.indexOf('.b{}'));
});

test('normalizeEol converts CRLF and lone CR to LF and strips BOM', () => {
  assert.equal(normalizeEol('\uFEFFa\r\nb\rc\n'), 'a\nb\nc\n');
});

test('composeTvCss emits tv modules before tv-extra.css so the curated layer stays last', (t) => {
  const dir = tempWebDir(t, { css: { 'a.css': 'html.jellyflix .a { color: red; }' } });
  fs.writeFileSync(path.join(dir, 'modules', 'm.css'), 'html.layout-tv .m { color: blue; }');
  const manifest = { tv: { files: ['jellyflix.css', 'tv-extra.css'], modules: ['m.css'] } };
  const out = composeTvCss(dir, manifest);
  assert.ok(out.indexOf('Web/modules/m.css') > out.indexOf('Web/jellyflix.css'));
  assert.ok(out.indexOf('Web/modules/m.css') < out.indexOf('Web/tv-extra.css'));
});

test('transformTvCss scopes to html.layout-tv, drops the boot curtain and script-only selectors', () => {
  assert.ok(transformTvCss('html.layout-tv .plain { a: b; }').includes('html.layout-tv:not(.jellyflix) .plain'));
  assert.ok(transformTvCss('html.layout-tv:not(.jellyflix) .kept { a: b; }').includes('html.layout-tv:not(.jellyflix) .kept'));
  const input = `
    @font-face { font-family: X; src: url(fonts/InterVariable.woff2); }
    html:not(.amb-ready) body { opacity: 0; }
    @keyframes amb-boot-reveal { to { opacity: 1; } }
    @keyframes spin { to { transform: rotate(1turn); } }
    html.jellyflix { --amb-brand: #e50914; }
    html.jellyflix .card,
    html.nf-panel-open body,
    .unscoped { color: white; }
    html.jellyflix.amb-player-skin .videoOsdBottom { color: red; }
    html.jellyflix .amb-nfp { display: none; }
    html.jellyflix .nf-card { display: flex; }
    html.layout-tv:not(.jellyflix) .skinHeader { height: 5.6vw; }
    @media (max-width: 799px) {
      html.jellyflix .native { a: b; }
      html.jellyflix .nf-only { display: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      html.jellyflix .nf-only { display: none; }
    }
    @media print {
      html.jellyflix .amb-nfp { display: none; }
    }
  `;
  const out = transformTvCss(input);
  assert.ok(out.includes('html.layout-tv:not(.jellyflix){--amb-brand: #e50914;}'));
  assert.ok(out.includes('html.layout-tv:not(.jellyflix) .card'));
  assert.ok(out.includes('html.layout-tv:not(.jellyflix) .skinHeader'));
  assert.ok(out.includes('@font-face {font-family: X; src: url(fonts/InterVariable.woff2);}'));
  assert.ok(out.includes('@keyframes spin'));
  assert.ok(!out.includes('amb-boot-reveal'));
  assert.ok(!out.includes(':not(.amb-ready)'));
  assert.ok(!out.includes('html.jellyflix'));
  assert.ok(!out.includes('.amb-player-skin'));
  assert.ok(!out.includes('.amb-nfp'));
  assert.ok(!out.includes('.nf-card'));
  assert.ok(!out.includes('.nf-only'));
  assert.ok(!out.includes('nf-panel-open'));
  assert.ok(!out.includes('.unscoped'));
  assert.ok(out.includes('@media (max-width: 799px)'));
  assert.ok(!out.includes('@media (prefers-reduced-motion: reduce)'), 'empty media block removed');
  assert.ok(!out.includes('@media print'), 'empty media block removed');
  assert.ok(out.includes('html.layout-tv:not(.jellyflix) .native'));
});

test('curated tv.css from the repository is small, scoped and free of script-only selectors', () => {
  const manifest = validateManifest(loadManifest(), DEFAULT_WEB_DIR);
  const tv = composeTvCss(DEFAULT_WEB_DIR, manifest);
  assert.ok(tv.length < 120_000, `tv.css source should be small, got ${tv.length}`);
  assert.ok(!/html\.jellyflix/.test(tv));
  assert.ok(!/html:not\(\.amb-ready\)/.test(tv));
  assert.ok(!/\.(?:amb|nf|jf)-[A-Za-z0-9_-]+/.test(tv), 'no script-only classes in tv.css');
  assert.ok(!/html\.nf-panel-open/.test(tv));
  assert.ok(tv.includes('html.layout-tv:not(.jellyflix)'));
  assert.ok(tv.includes('--amb-brand'));
  assert.ok(tv.includes('--amb-detail-h'), '96-tv.css caretaker rules should reach tv.css');
  assert.ok(tv.indexOf('Web/modules/96-tv.css') < tv.indexOf('Web/tv-extra.css'), 'tv-extra.css must stay last');
});
