#!/usr/bin/env node
// Verifica y reconcilia design/system.md con la fuente de verdad src/styles/global.css.
// Uso: node scripts/design-sync.mjs [--check | --write]
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TOKEN_SELECTORS = new Set([':root', 'html[data-theme="light"]']);
const HASH_COMMENT_RE = /<!--\s*design-sync sha256=([0-9a-fA-F]{64})\s*-->/;
const HASH_COMMENT_RE_ALL = /<!--\s*design-sync sha256=[0-9a-fA-F]{64}\s*-->/g;
const EXCLUDED_EXTENSIONS = /\.(?:md|astro|css|html|json|mjs|js|svg|png|yml)$/;
const LOOKS_LIKE_SELECTOR = /^(?:[A-Za-z][\w-]*|\.[A-Za-z_-][\w-]*|\*|[>+~]|\[[^\]]*\]|\s)+$/;

const normalizeValue = (value) => value.trim().replace(/\s+/g, ' ');
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function extractCssTokens(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const tokens = [];
  let i = 0;
  const len = clean.length;

  while (i < len) {
    while (i < len && /\s/.test(clean[i])) i += 1;
    if (i >= len) break;

    const selectorStart = i;
    while (i < len && clean[i] !== '{' && clean[i] !== ';') {
      if (clean[i] === '"' || clean[i] === "'") {
        const quote = clean[i];
        i += 1;
        while (i < len && clean[i] !== quote) {
          if (clean[i] === '\\') i += 1;
          i += 1;
        }
      }
      i += 1;
    }
    if (i >= len) break;
    if (clean[i] === ';') {
      i += 1;
      continue;
    }

    const selector = clean.slice(selectorStart, i).trim().replace(/\s+/g, ' ');
    i += 1; // salta '{'
    const bodyStart = i;
    let depth = 1;
    while (i < len && depth > 0) {
      if (clean[i] === '"' || clean[i] === "'") {
        const quote = clean[i];
        i += 1;
        while (i < len && clean[i] !== quote) {
          if (clean[i] === '\\') i += 1;
          i += 1;
        }
      } else if (clean[i] === '{') {
        depth += 1;
      } else if (clean[i] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
      i += 1;
    }
    const body = clean.slice(bodyStart, i);
    i += 1; // salta '}'

    if (!TOKEN_SELECTORS.has(selector)) continue;

    for (const declaration of body.split(';')) {
      const colon = declaration.indexOf(':');
      if (colon === -1) continue;
      const name = declaration.slice(0, colon).trim();
      if (!name.startsWith('--')) continue;
      tokens.push({ token: name, value: normalizeValue(declaration.slice(colon + 1)) });
    }
  }

  return tokens;
}

function parseDocTokenRows(docText) {
  const rows = [];
  docText.split('\n').forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return;
    const parts = trimmed.split('|');
    const cells = parts.slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 2) return;
    const tokenMatch = /^`(--[\w-]+)`$/.exec(cells[0]);
    const valueMatch = /^`([^`]+)`$/.exec(cells[1]);
    if (!tokenMatch || !valueMatch) return;
    rows.push({
      index,
      token: tokenMatch[1],
      rawValue: valueMatch[1],
      value: normalizeValue(valueMatch[1]),
    });
  });
  return rows;
}

function groupDocRows(rows) {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.token)) map.set(row.token, []);
    map.get(row.token).push(row);
  }
  return map;
}

function groupCssTokens(tokens) {
  const map = new Map();
  for (const { token, value } of tokens) {
    if (!map.has(token)) map.set(token, new Set());
    map.get(token).add(value);
  }
  return map;
}

function tokenProblems(cssTokens, docRows) {
  const problems = [];
  const cssByToken = groupCssTokens(cssTokens);
  const rowsByToken = groupDocRows(docRows);
  const allTokens = [...new Set([...cssByToken.keys(), ...rowsByToken.keys()])].sort();

  for (const token of allTokens) {
    const cssValues = [...(cssByToken.get(token) ?? [])].sort();
    const docValues = [...new Set((rowsByToken.get(token) ?? []).map((row) => row.value))].sort();

    if (cssValues.length === 0) {
      problems.push(
        `El token \`${token}\` (valor \`${docValues.join('`, `')}\`) está en design/system.md pero ya no existe en src/styles/global.css.`,
      );
      continue;
    }
    if (docValues.length === 0) {
      problems.push(
        `Falta el token \`${token}\` en design/system.md; en src/styles/global.css vale \`${cssValues.join('`, `')}\`.`,
      );
      continue;
    }
    if (cssValues.join('|') !== docValues.join('|')) {
      problems.push(
        `El token \`${token}\` no coincide: src/styles/global.css tiene \`${cssValues.join('`, `')}\` y design/system.md tiene \`${docValues.join('`, `')}\`.`,
      );
    }
  }

  return problems;
}

function selectorProblems(cssText, docText) {
  const problems = [];
  const classes = new Set();

  for (const match of docText.matchAll(/`([^`\n]+)`/g)) {
    const span = match[1].trim();
    if (!span) continue;
    if (
      span.includes('/') ||
      EXCLUDED_EXTENSIONS.test(span) ||
      /[:;()"'=,]/.test(span) ||
      /^#[0-9a-fA-F]{3,8}$/.test(span)
    ) {
      continue;
    }
    if (!LOOKS_LIKE_SELECTOR.test(span)) continue;
    for (const classMatch of span.matchAll(/\.([A-Za-z_-][\w-]*)/g)) {
      classes.add(classMatch[1]);
    }
  }

  for (const name of [...classes].sort()) {
    const pattern = new RegExp(`\\.${escapeRegExp(name)}(?![\\w-])`);
    if (!pattern.test(cssText)) {
      problems.push(
        `La clase \`.${name}\` mencionada en design/system.md no existe en src/styles/global.css.`,
      );
    }
  }

  return problems;
}

function analyze(cssText, docText) {
  return [
    ...tokenProblems(extractCssTokens(cssText), parseDocTokenRows(docText)),
    ...selectorProblems(cssText, docText),
  ];
}

function reconcileTokens(cssText, docText) {
  const cssByToken = groupCssTokens(extractCssTokens(cssText));
  const rowsByToken = groupDocRows(parseDocTokenRows(docText));
  const lines = docText.split('\n');
  let changed = false;

  for (const [token, rows] of rowsByToken) {
    const cssValues = [...(cssByToken.get(token) ?? [])];
    if (cssValues.length === 0) continue;
    const cssSet = new Set(cssValues);
    const docValues = new Set(rows.map((row) => row.value));
    const staleRows = rows.filter((row) => !cssSet.has(row.value));
    if (staleRows.length === 0) continue;
    const missingCssValues = cssValues.filter((value) => !docValues.has(value));
    if (missingCssValues.length !== 1) continue;

    const newValue = missingCssValues[0];
    for (const row of staleRows) {
      const parts = lines[row.index].split('|');
      const cell = parts[2];
      if (cell === undefined) continue;
      const oldToken = `\`${row.rawValue}\``;
      const newToken = `\`${newValue}\``;
      if (!cell.includes(oldToken)) continue;
      parts[2] = cell.replace(oldToken, newToken);
      lines[row.index] = parts.join('|');
      changed = true;
    }
  }

  return changed ? lines.join('\n') : docText;
}

export function checkDesignSync({ root = process.cwd() } = {}) {
  const cssPath = path.join(root, 'src', 'styles', 'global.css');
  const docPath = path.join(root, 'design', 'system.md');
  const cssBytes = readFileSync(cssPath);
  const cssText = cssBytes.toString('utf8');
  const docText = readFileSync(docPath, 'utf8');
  const problems = analyze(cssText, docText);
  const hash = createHash('sha256').update(cssBytes).digest('hex');
  const hint =
    'Revisá la prosa de design/system.md (componentes, espaciado, tipografía) y corré `npm run design:sync`.';
  const hashMatch = docText.match(HASH_COMMENT_RE);

  if (!hashMatch) {
    problems.push(
      `Falta el comentario \`<!-- design-sync sha256=${hash} -->\` en design/system.md: src/styles/global.css cambió desde la última sincronización. ${hint}`,
    );
  } else if (hashMatch[1].toLowerCase() !== hash) {
    problems.push(
      `La huella de design/system.md (\`${hashMatch[1]}\`) no coincide con src/styles/global.css (\`${hash}\`): global.css cambió desde la última sincronización. ${hint}`,
    );
  }

  return { ok: problems.length === 0, problems };
}

function runWrite(root) {
  const cssPath = path.join(root, 'src', 'styles', 'global.css');
  const docPath = path.join(root, 'design', 'system.md');
  const cssBytes = readFileSync(cssPath);
  const cssText = cssBytes.toString('utf8');
  const originalDoc = readFileSync(docPath, 'utf8');
  const docText = reconcileTokens(cssText, originalDoc);

  if (docText !== originalDoc) writeFileSync(docPath, docText, 'utf8');

  const problems = analyze(cssText, docText);
  if (problems.length > 0) {
    console.error(problems.map((problem) => `- ${problem}`).join('\n'));
    process.exitCode = 1;
    return;
  }

  const hash = createHash('sha256').update(cssBytes).digest('hex');
  const body = docText.replace(HASH_COMMENT_RE_ALL, '').replace(/\s+$/, '');
  writeFileSync(docPath, `${body}\n\n<!-- design-sync sha256=${hash} -->\n`, 'utf8');
  console.log('OK: design/system.md sincronizado con src/styles/global.css.');
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--write')) {
    runWrite(process.cwd());
    return;
  }

  const { ok, problems } = checkDesignSync();
  if (ok) {
    console.log('OK: design/system.md sincronizado con src/styles/global.css.');
    return;
  }
  console.error(problems.map((problem) => `- ${problem}`).join('\n'));
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
