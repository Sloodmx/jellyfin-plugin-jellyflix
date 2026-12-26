// Pure helpers for building the CSS-only TV stylesheet (tv.css).
// No third-party dependencies: the parser handles comments, strings, balanced
// blocks and nested conditional at-rules well enough for the hand-written CSS
// in Web/. It is used both by scripts/build-web.mjs and the unit tests.

export function normalizeEol(text) {
  return String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function skipWhitespace(css, i) {
  while (i < css.length && /\s/.test(css[i])) {
    i += 1;
  }
  return i;
}

function skipComment(css, i) {
  // css[i] === '/' && css[i + 1] === '*'
  const end = css.indexOf('*/', i + 2);
  if (end === -1) {
    throw new Error('Unterminated CSS comment');
  }
  return end + 2;
}

// Reads from i until a top-level character in stops is found, ignoring
// strings, comments and bracketed sections. Returns the stop index.
function scanUntil(css, i, stops) {
  let paren = 0;
  let bracket = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      i = skipComment(css, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < css.length) {
        if (css[i] === '\\') {
          i += 2;
          continue;
        }
        if (css[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '(') paren += 1;
    else if (ch === ')') paren = Math.max(0, paren - 1);
    else if (ch === '[') bracket += 1;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    if (paren === 0 && bracket === 0 && stops.includes(ch)) {
      return i;
    }
    i += 1;
  }
  return i;
}

function findBlockEnd(css, openIndex) {
  // openIndex points at '{'. Returns the index of the matching '}'.
  let depth = 0;
  let i = openIndex;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      i = skipComment(css, i);
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < css.length) {
        if (css[i] === '\\') {
          i += 2;
          continue;
        }
        if (css[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
    i += 1;
  }
  throw new Error('Unbalanced CSS braces');
}

export function parseCss(css) {
  css = normalizeEol(css);
  const nodes = [];
  let i = 0;
  while (i < css.length) {
    i = skipWhitespace(css, i);
    if (i >= css.length) break;
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = skipComment(css, i);
      nodes.push({ type: 'comment', text: css.slice(i, end) });
      i = end;
      continue;
    }
    if (css[i] === '@') {
      const nameMatch = /^@([A-Za-z-]+)/.exec(css.slice(i));
      if (!nameMatch) {
        throw new Error(`Invalid CSS at-rule at offset ${i}`);
      }
      const name = nameMatch[1].toLowerCase();
      i += nameMatch[0].length;
      const stop = scanUntil(css, i, ['{', ';']);
      const prelude = css.slice(i, stop).trim();
      if (stop >= css.length) {
        throw new Error(`Unterminated CSS at-rule @${name}`);
      }
      if (css[stop] === ';') {
        nodes.push({ type: 'atrule', name, prelude, hasBlock: false, body: null });
        i = stop + 1;
      } else {
        const end = findBlockEnd(css, stop);
        const body = css.slice(stop + 1, end);
        nodes.push({ type: 'atrule', name, prelude, hasBlock: true, body });
        i = end + 1;
      }
      continue;
    }
    const start = i;
    const stop = scanUntil(css, i, ['{', '}']);
    if (stop >= css.length || css[stop] === '}') {
      const rest = css.slice(start).trim();
      if (rest) {
        throw new Error(`Unterminated CSS rule near: ${rest.slice(0, 60)}`);
      }
      break;
    }
    const selector = css.slice(start, stop).trim();
    const end = findBlockEnd(css, stop);
    const body = css.slice(stop + 1, end);
    nodes.push({ type: 'rule', selector, body });
    i = end + 1;
  }
  return nodes;
}

export function splitSelectorList(selector) {
  const out = [];
  let start = 0;
  let paren = 0;
  let bracket = 0;
  let quote = null;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && selector[i + 1] === '*') {
      const end = selector.indexOf('*/', i + 2);
      i = end === -1 ? selector.length : end + 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      paren += 1;
    } else if (ch === ')') {
      paren = Math.max(0, paren - 1);
    } else if (ch === '[') {
      bracket += 1;
    } else if (ch === ']') {
      bracket = Math.max(0, bracket - 1);
    } else if (ch === ',' && paren === 0 && bracket === 0) {
      out.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = selector.slice(start).trim();
  if (tail) out.push(tail);
  return out.filter(Boolean);
}

const SCRIPT_ONLY_CLASS = /\.(?:amb|nf|jf)-[A-Za-z0-9_-]+/;
// Script state classes that are not hyphen-prefixed as amb-/nf- tokens.
const SCRIPT_ONLY_EXACT = [
  '.amb-ready',
  '.amb-mouse',
  '.amb-player-skin',
  '.amb-episodes',
  '.amb-newbadges',
  '.amb-pause-screen',
  '.nf-panel-open',
  '.nf-chrome',
  '.nf-scrolled',
];

function selectorHasScriptOnlyClass(selector) {
  if (SCRIPT_ONLY_CLASS.test(selector)) return true;
  return SCRIPT_ONLY_EXACT.some((cls) => selector.includes(cls));
}

// Keep only rules that can style the stock web client in TV layout:
//  - anchored on html.jellyflix (scoped to html.layout-tv) or already html.layout-tv
//  - no boot-curtain (:not(.amb-ready)) selectors
//  - no script-only state classes or script-created nodes (.amb-*, .nf-*, .jf-*)
export function scopeTvSelector(selector) {
  const trimmed = selector.trim();
  if (!/^html\.(?:jellyflix|layout-tv)(?=$|[.:#\[ >+~])/.test(trimmed)) {
    return null;
  }
  if (/:not\(\.amb-ready\)/.test(trimmed) || selectorHasScriptOnlyClass(trimmed)) {
    return null;
  }
  if (/^html\.jellyflix(?:\.layout-tv)?(?=$|[.:#\[ >+~])/.test(trimmed)) {
    return trimmed.replace(/^html\.jellyflix(?:\.layout-tv)?/, 'html.layout-tv:not(.jellyflix)');
  }
  if (/^html\.layout-tv(?=$|[.:#\[ >+~])/.test(trimmed) && !trimmed.startsWith('html.layout-tv:not(.jellyflix)')) {
    return trimmed.replace(/^html\.layout-tv/, 'html.layout-tv:not(.jellyflix)');
  }
  return trimmed;
}

const CONDITIONAL_AT_RULES = new Set([
  'media',
  'supports',
  'layer',
  'container',
  'document',
  '-moz-document',
  'scope',
]);

function transformNodes(nodes) {
  const out = [];
  for (const node of nodes) {
    if (node.type === 'comment') continue;
    if (node.type === 'rule') {
      const kept = splitSelectorList(node.selector)
        .map(scopeTvSelector)
        .filter(Boolean);
      if (kept.length > 0) {
        out.push({ type: 'rule', selector: kept.join(',\n'), body: node.body });
      }
      continue;
    }
    if (node.type === 'atrule') {
      const name = node.name;
      if (name === 'charset') continue;
      if (!node.hasBlock) continue;
      if (name === 'keyframes' || name === '-webkit-keyframes' || name === '-moz-keyframes') {
        if (node.prelude.includes('amb-boot-reveal')) continue;
        out.push(node);
        continue;
      }
      if (CONDITIONAL_AT_RULES.has(name)) {
        const children = transformNodes(parseCss(node.body));
        if (children.length > 0) {
          out.push({ type: 'atrule', name, prelude: node.prelude, hasBlock: true, body: children });
        }
        continue;
      }
      if (name === 'font-face' || name === 'property' || name === 'page') {
        out.push(node);
      }
    }
  }
  return out;
}

function serializeNodes(nodes, indent = '') {
  const chunks = [];
  for (const node of nodes) {
    if (node.type === 'rule') {
      chunks.push(`${indent}${node.selector}{${node.body.trim()}}`);
    } else if (node.type === 'atrule') {
      if (!node.hasBlock) {
        chunks.push(`${indent}@${node.name} ${node.prelude};`);
      } else if (Array.isArray(node.body)) {
        chunks.push(`${indent}@${node.name} ${node.prelude}{\n${serializeNodes(node.body, indent + '  ')}\n${indent}}`);
      } else {
        chunks.push(`${indent}@${node.name} ${node.prelude}{${node.body.trim()}}`);
      }
    }
  }
  return chunks.join('\n');
}

export function transformTvCss(css) {
  const nodes = parseCss(css);
  const filtered = transformNodes(nodes);
  return serializeNodes(filtered);
}
