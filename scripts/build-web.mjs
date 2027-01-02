#!/usr/bin/env node
// Builds the embedded web bundles for Jellyflix:
//   jellyflix.js  - core Web/jellyflix.js + ordered Web/modules/*.js, each
//                   module wrapped in its own try/catch so one module throw
//                   cannot stop the modules after it.
//   jellyflix.css - core Web/jellyflix.css + ordered Web/modules/*.css.
//   tv.css        - curated CSS-only stylesheet for stock TV apps.
// The order comes from scripts/web-assets.json, never from file names.
// When esbuild is unavailable the script still builds: plain concatenation
// without minification, so a source checkout without node_modules works.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeEol, transformTvCss } from './lib/tv-css.mjs';

export { normalizeEol, transformTvCss };

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
export const DEFAULT_WEB_DIR = path.join(REPO_ROOT, 'src', 'Jellyfin.Plugin.Jellyflix', 'Web');
export const DEFAULT_MANIFEST = path.join(SCRIPT_DIR, 'web-assets.json');
export const DEFAULT_OUT_DIR = path.join(REPO_ROOT, 'out', 'web');

export function loadManifest(manifestPath = DEFAULT_MANIFEST) {
  let text;
  try {
    text = fs.readFileSync(manifestPath, 'utf8');
  } catch (err) {
    throw new Error(`Cannot read asset manifest ${manifestPath}: ${err.message}`);
  }
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid JSON in asset manifest ${manifestPath}: ${err.message}`);
  }
  return manifest;
}

function validateModuleList(webDir, list, ext, label, { requireComplete = true } = {}) {
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(`Manifest "${label}" must be a non-empty array of module file names`);
  }
  const seen = new Set();
  const modulesDir = path.join(webDir, 'modules');
  for (const name of list) {
    if (typeof name !== 'string' || name.length === 0) {
      throw new Error(`Manifest "${label}" contains an empty or non-string entry`);
    }
    if (name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
      throw new Error(`Manifest "${label}" entry must be a module file name: ${name}`);
    }
    if (!name.endsWith(ext)) {
      throw new Error(`Manifest "${label}" entry does not end in ${ext}: ${name}`);
    }
    if (seen.has(name)) {
      throw new Error(`Manifest "${label}" lists ${name} more than once`);
    }
    seen.add(name);
    if (!fs.existsSync(path.join(modulesDir, name))) {
      throw new Error(`Manifest "${label}" lists a missing module: Web/modules/${name}`);
    }
  }
  if (requireComplete) {
    const onDisk = fs.readdirSync(modulesDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(ext) && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    const missing = onDisk.filter((name) => !seen.has(name));
    if (missing.length > 0) {
      throw new Error(
        `Web/modules file(s) missing from manifest "${label}": ${missing.join(', ')}. ` +
        'Add them to scripts/web-assets.json in load order.',
      );
    }
  }
  return [...list];
}

function validateRelativeFiles(webDir, files, label) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error(`Manifest "${label}" must be a non-empty array of files`);
  }
  const seen = new Set();
  for (const rel of files) {
    if (typeof rel !== 'string' || rel.length === 0) {
      throw new Error(`Manifest "${label}" contains an empty or non-string entry`);
    }
    if (path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) {
      throw new Error(`Manifest "${label}" path must stay inside Web/: ${rel}`);
    }
    const normalized = rel.split('\\').join('/');
    if (seen.has(normalized)) {
      throw new Error(`Manifest "${label}" lists ${normalized} more than once`);
    }
    seen.add(normalized);
    if (!fs.existsSync(path.join(webDir, normalized))) {
      throw new Error(`Manifest "${label}" lists a missing file: Web/${normalized}`);
    }
  }
  return [...seen];
}

export function validateManifest(manifest, webDir = DEFAULT_WEB_DIR) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Asset manifest must be a JSON object');
  }
  for (const core of ['jellyflix.js', 'jellyflix.css']) {
    if (!fs.existsSync(path.join(webDir, core))) {
      throw new Error(`Missing core web file: Web/${core}`);
    }
  }
  const js = validateModuleList(webDir, manifest.js, '.js', 'js');
  const css = validateModuleList(webDir, manifest.css, '.css', 'css');

  if (!manifest.tv || typeof manifest.tv !== 'object' || Array.isArray(manifest.tv)) {
    throw new Error('Manifest "tv" must be an object with "files"');
  }
  const tvFiles = validateRelativeFiles(webDir, manifest.tv.files, 'tv.files');
  for (const rel of tvFiles) {
    if (!rel.endsWith('.css')) {
      throw new Error(`Manifest "tv.files" entry must be a .css file: ${rel}`);
    }
  }
  const tvModules = manifest.tv.modules === undefined || (Array.isArray(manifest.tv.modules) && manifest.tv.modules.length === 0)
    ? []
    : validateModuleList(webDir, manifest.tv.modules, '.css', 'tv.modules', { requireComplete: false });
  for (const mod of tvModules) {
    if (!css.includes(mod)) {
      throw new Error(`Manifest "tv.modules" entry is not in the css manifest: ${mod}`);
    }
  }
  return { js, css, tv: { files: tvFiles, modules: tvModules } };
}

// Wraps each module in its own try/catch. `modules` is an ordered array of
// { name, code }; the core is emitted first and is not wrapped.
export function wrapModules(core, modules) {
  const parts = [];
  parts.push('/* Jellyflix core: Web/jellyflix.js */');
  parts.push(normalizeEol(core).trimEnd());
  for (const mod of modules) {
    const name = mod.name;
    const code = normalizeEol(mod.code).trimEnd();
    parts.push(`/* Jellyflix module: ${name} */`);
    parts.push('try {');
    parts.push(code);
    parts.push(`} catch (err) {\n  console.warn('Jellyflix module ${name} failed:', err);\n}`);
  }
  return `${parts.join('\n')}\n`;
}

export function composeJs(webDir, manifest) {
  const core = fs.readFileSync(path.join(webDir, 'jellyflix.js'), 'utf8');
  const modules = manifest.js.map((name) => ({
    name,
    code: fs.readFileSync(path.join(webDir, 'modules', name), 'utf8'),
  }));
  return wrapModules(core, modules);
}

export function composeCss(webDir, manifest) {
  const core = fs.readFileSync(path.join(webDir, 'jellyflix.css'), 'utf8');
  const parts = [normalizeEol(core).trim()];
  for (const name of manifest.css) {
    const code = normalizeEol(fs.readFileSync(path.join(webDir, 'modules', name), 'utf8')).trim();
    parts.push(`/* Web/modules/${name} */\n${code}`);
  }
  return `${parts.join('\n')}\n`;
}

export function composeTvCss(webDir, manifest) {
  const sections = [];
  const files = [...manifest.tv.files];
  // tv-extra.css is the hand-curated native-client layer and must stay last so
  // it wins over filtered module rules such as 96-tv.css.
  const extraIndex = files.indexOf('tv-extra.css');
  const before = extraIndex === -1 ? files : files.slice(0, extraIndex);
  const after = extraIndex === -1 ? [] : files.slice(extraIndex);
  for (const rel of before) {
    const raw = fs.readFileSync(path.join(webDir, rel), 'utf8');
    sections.push(`/* source: Web/${rel} */\n${transformTvCss(raw)}`);
  }
  for (const name of manifest.tv.modules ?? []) {
    const raw = fs.readFileSync(path.join(webDir, 'modules', name), 'utf8');
    sections.push(`/* source: Web/modules/${name} */\n${transformTvCss(raw)}`);
  }
  for (const rel of after) {
    const raw = fs.readFileSync(path.join(webDir, rel), 'utf8');
    sections.push(`/* source: Web/${rel} */\n${transformTvCss(raw)}`);
  }
  return `${sections.join('\n')}\n`;
}

async function loadEsbuild() {
  try {
    const mod = await import('esbuild');
    return mod.transform ? mod : mod.default;
  } catch (err) {
    if (err && (err.code === 'ERR_MODULE_NOT_FOUND' || err.code === 'MODULE_NOT_FOUND')) {
      return null;
    }
    throw err;
  }
}

async function minifyWith(esbuild, loader, text, target) {
  if (!esbuild) return normalizeEol(text).trim() + '\n';
  const result = await esbuild.transform(text, {
    loader,
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    target,
  });
  if (result.warnings && result.warnings.length > 0) {
    for (const warning of result.warnings) {
      console.warn(`warning: ${warning.text}`);
    }
  }
  return normalizeEol(result.code).trim() + '\n';
}

export async function buildWebAssets(options = {}) {
  const webDir = options.webDir ?? DEFAULT_WEB_DIR;
  const manifestPath = options.manifestPath ?? DEFAULT_MANIFEST;
  const outDir = options.outDir ?? DEFAULT_OUT_DIR;
  const minify = options.minify ?? true;
  const manifest = validateManifest(loadManifest(manifestPath), webDir);

  const esbuild = minify ? await loadEsbuild() : null;
  const warnings = [];
  if (minify && !esbuild) {
    warnings.push('esbuild not installed; built unminified bundles with the plain concatenation fallback');
  }

  const jsRaw = composeJs(webDir, manifest);
  const cssRaw = composeCss(webDir, manifest);
  const tvRaw = composeTvCss(webDir, manifest);

  // LG TVs of 2021 (Chromium 79) cannot read ?? and ?.
  const js = await minifyWith(esbuild, 'js', jsRaw, 'es2019');
  // webOS 22 is Chromium 87: no inset there.
  const css = await minifyWith(esbuild, 'css', cssRaw, 'chrome85');
  // Samsung TVs from 2021 run Chromium 76.
  const tv = `${'/* Jellyflix TV stylesheet: CSS-only build for stock TV apps (no script). */\n'}${(await minifyWith(esbuild, 'css', tvRaw, 'chrome76')).trim()}\n`;

  // Invariants for the CSS-only build: no script-only state classes, no boot
  // curtain and no selectors that escaped the layout-tv scope.
  const tvChecks = [
    [/html:not\(\.amb-ready\)/, 'boot curtain selector'],
    [/\.amb-player-skin\b/, '.amb-player-skin'],
    [/\.amb-episodes\b/, '.amb-episodes'],
    [/\.amb-newbadges\b/, '.amb-newbadges'],
    [/\.amb-pause-screen\b/, '.amb-pause-screen'],
    [/\.(?:amb|nf)-[a-z0-9_-]+/i, 'script-only class'],
    [/html\.nf-panel-open\b/, 'unscoped selector'],
  ];
  for (const [pattern, label] of tvChecks) {
    if (pattern.test(tv)) {
      throw new Error(`tv.css contains forbidden ${label}`);
    }
  }

  fs.mkdirSync(outDir, { recursive: true });
  const files = {
    'jellyflix.js': js,
    'jellyflix.css': css,
    'tv.css': tv,
  };
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(outDir, name), content, 'utf8');
  }
  return {
    outDir,
    minified: Boolean(esbuild),
    warnings,
    bytes: {
      'jellyflix.js': Buffer.byteLength(js),
      'jellyflix.css': Buffer.byteLength(css),
      'tv.css': Buffer.byteLength(tv),
    },
  };
}

function parseCliArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      if (i + 1 >= argv.length) throw new Error('--out requires a directory');
      options.outDir = path.resolve(argv[++i]);
    } else if (arg === '--manifest') {
      if (i + 1 >= argv.length) throw new Error('--manifest requires a path');
      options.manifestPath = path.resolve(argv[++i]);
    } else if (arg === '--web-dir') {
      if (i + 1 >= argv.length) throw new Error('--web-dir requires a directory');
      options.webDir = path.resolve(argv[++i]);
    } else if (arg === '--no-minify') {
      options.minify = false;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/build-web.mjs [--out DIR] [--manifest FILE] [--web-dir DIR] [--no-minify]');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  try {
    const result = await buildWebAssets(parseCliArgs(process.argv.slice(2)));
    for (const warning of result.warnings) {
      console.warn(`warning: ${warning}`);
    }
    console.log(
      `web assets -> ${result.outDir} ` +
      `(jellyflix.js ${result.bytes['jellyflix.js']} B, ` +
      `jellyflix.css ${result.bytes['jellyflix.css']} B, ` +
      `tv.css ${result.bytes['tv.css']} B, ` +
      `${result.minified ? 'esbuild' : 'fallback'})`,
    );
  } catch (err) {
    console.error(`build-web: ${err.message}`);
    process.exit(1);
  }
}
