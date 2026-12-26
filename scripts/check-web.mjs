#!/usr/bin/env node
// Web checks: syntax-check every browser script, the built bundle and inline
// scripts from the configuration page; validate the explicit asset manifest.
// Uses esbuild for parsing inline HTML scripts and bundles when installed,
// and falls back to node --check / the unminified build otherwise.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  DEFAULT_WEB_DIR,
  REPO_ROOT,
  buildWebAssets,
  loadManifest,
  validateManifest,
} from './build-web.mjs';

const WEB_DIR = DEFAULT_WEB_DIR;
const CONFIG_HTML = path.join(REPO_ROOT, 'src', 'Jellyfin.Plugin.Jellyflix', 'Configuration', 'configPage.html');
const CHECK_OUT = path.join(REPO_ROOT, 'out', 'check-web');

function walk(dir, extension) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, extension));
    } else if (entry.isFile() && entry.name.endsWith(extension)) {
      out.push(full);
    }
  }
  return out;
}

function nodeCheck(file, source = undefined) {
  const args = ['--check'];
  let tmpFile = null;
  if (source !== undefined) {
    fs.mkdirSync(CHECK_OUT, { recursive: true });
    tmpFile = path.join(CHECK_OUT, `${path.basename(file).replace(/[^\w.-]/g, '_')}-${Date.now()}-${Math.random().toString(16).slice(2)}.js`);
    fs.writeFileSync(tmpFile, source, 'utf8');
    args.push(tmpFile);
  } else {
    args.push(file);
  }
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  if (tmpFile) {
    fs.rmSync(tmpFile, { force: true });
  }
  if (result.status !== 0) {
    return (result.stderr || result.stdout || `node --check exited ${result.status}`).trim();
  }
  return null;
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

function extractInlineScripts(html) {
  const scripts = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let match;
  let index = 0;
  while ((match = re.exec(html)) !== null) {
    index += 1;
    const attrs = match[1];
    const code = match[2];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    if (!code.trim()) continue;
    const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const type = (typeMatch ? (typeMatch[1] ?? typeMatch[2] ?? typeMatch[3]) : '').trim().toLowerCase();
    const jsTypes = new Set(['', 'module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript']);
    if (!jsTypes.has(type)) continue;
    scripts.push({ index, code, module: type === 'module' });
  }
  return scripts;
}

async function main() {
  const errors = [];
  let esbuild = null;
  try {
    esbuild = await loadEsbuild();
  } catch (err) {
    errors.push(`esbuild failed to load: ${err.message}`);
  }

  // 1. Explicit manifest validation (missing/duplicate/unlisted module files).
  try {
    const manifest = loadManifest();
    validateManifest(manifest, WEB_DIR);
    console.log(`manifest ok: ${manifest.js.length} js modules, ${manifest.css.length} css modules`);
  } catch (err) {
    errors.push(err.message);
  }

  // 2. node --check every Web/**/*.js source file.
  const sourceFiles = walk(WEB_DIR, '.js');
  for (const file of sourceFiles) {
    const problem = nodeCheck(file);
    if (problem) {
      errors.push(`${path.relative(REPO_ROOT, file)}: ${problem}`);
    }
  }
  console.log(`node --check: ${sourceFiles.length} Web source file(s)`);

  // 3. Build the bundles and syntax-check the generated script + CSS.
  let manifest = null;
  try {
    manifest = loadManifest();
    const result = await buildWebAssets({ outDir: CHECK_OUT });
    if (result.warnings.length > 0) {
      for (const warning of result.warnings) console.warn(`warning: ${warning}`);
    }
    const bundle = path.join(CHECK_OUT, 'jellyflix.js');
    const bundleProblem = nodeCheck(bundle);
    if (bundleProblem) {
      errors.push(`built jellyflix.js: ${bundleProblem}`);
    } else {
      // Every manifest module must be wrapped in its own try/catch, in order.
      const bundleText = fs.readFileSync(bundle, 'utf8');
      let previous = -1;
      for (const name of manifest.js) {
        const marker = `Jellyflix module ${name} failed:`;
        const pos = bundleText.indexOf(marker);
        if (pos === -1) {
          errors.push(`built jellyflix.js is missing wrapper marker for ${name}`);
        } else if (pos <= previous) {
          errors.push(`built jellyflix.js has ${name} out of manifest order`);
        } else {
          previous = pos;
        }
      }
    }
    // Parse the CSS outputs with esbuild when available (build already did if installed).
    if (esbuild) {
      for (const cssFile of ['jellyflix.css', 'tv.css']) {
        const text = fs.readFileSync(path.join(CHECK_OUT, cssFile), 'utf8');
        try {
          await esbuild.transform(text, { loader: 'css', target: 'esnext' });
        } catch (err) {
          errors.push(`${cssFile}: ${err.message}`);
        }
      }
    }
    console.log(`bundles built: jellyflix.js ${result.bytes['jellyflix.js']} B, jellyflix.css ${result.bytes['jellyflix.css']} B, tv.css ${result.bytes['tv.css']} B`);
  } catch (err) {
    errors.push(`bundle build failed: ${err.message}`);
  }

  // 4. Inline scripts from configPage.html.
  if (!fs.existsSync(CONFIG_HTML)) {
    errors.push(`missing ${path.relative(REPO_ROOT, CONFIG_HTML)}`);
  } else {
    const html = fs.readFileSync(CONFIG_HTML, 'utf8');
    const scripts = extractInlineScripts(html);
    for (const script of scripts) {
      const label = `configPage.html inline script #${script.index}`;
      if (esbuild) {
        try {
          await esbuild.transform(script.code, {
            loader: 'js',
            sourcefile: label,
            target: 'es2020',
            format: script.module ? 'esm' : undefined,
          });
        } catch (err) {
          errors.push(`${label}: ${err.message}`);
        }
      } else {
        const problem = nodeCheck(label, script.code);
        if (problem) errors.push(`${label}: ${problem}`);
      }
    }
    console.log(`inline scripts parsed: ${scripts.length} in configPage.html`);
  }

  if (errors.length > 0) {
    console.error(`\ncheck-web failed with ${errors.length} error(s):`);
    for (const error of errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }
  console.log('check-web passed');
}

await main();
