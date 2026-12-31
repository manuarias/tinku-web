import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const distUrl = (rel) => new URL(`../dist/${rel}`, import.meta.url);
const readDist = (rel) => readFileSync(distUrl(rel), 'utf8');
const sha256 = (content) =>
  `sha256-${createHash('sha256').update(content, 'utf8').digest('base64')}`;

// Cloudflare `_headers`: path blocks with indented `Name: value` lines; `#` comments.
function parseHeaders(text) {
  const blocks = [];
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!line.startsWith(' ')) {
      current = { path: line.trim(), headers: new Map() };
      blocks.push(current);
      continue;
    }
    assert.ok(current, `header line outside a path block: ${line}`);
    const colon = line.indexOf(':');
    assert.notEqual(colon, -1, `invalid header line in _headers: ${line}`);
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    const values = current.headers.get(name) ?? [];
    values.push(value);
    current.headers.set(name, values);
  }
  return blocks;
}

const headersFile = distUrl('_headers');
const headersText = existsSync(headersFile) ? readDist('_headers') : '';
const headerBlocks = parseHeaders(headersText);

const headerValue = (path, name) => {
  const block = headerBlocks.find((b) => b.path === path);
  assert.ok(block, `dist/_headers is missing a rule for ${path}`);
  const values = block.headers.get(name.toLowerCase());
  assert.ok(values && values.length > 0, `dist/_headers is missing ${name} for ${path}`);
  return values.join(', ');
};

const cspDirectives = () => {
  const csp = headerValue('/*', 'Content-Security-Policy');
  const directives = new Map();
  for (const part of csp.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [name, ...rest] = trimmed.split(/\s+/);
    directives.set(name.toLowerCase(), rest);
  }
  return { csp, directives };
};

// Escanea todas las páginas construidas (incluidas las de subdirectorios, como en/index.html).
const pages = readdirSync(distUrl('.'), { recursive: true })
  .filter((entry) => entry.endsWith('.html'))
  .map((name) => name.split('\\').join('/'))
  .sort()
  .map((name) => ({ name, html: readDist(name) }));

const inlineBlocks = (html, tag) => {
  const re = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  const blocks = [];
  for (const match of html.matchAll(re)) {
    const attrs = match[1] ?? '';
    if (tag === 'script' && /\bsrc\s*=/.test(attrs)) continue;
    blocks.push(match[2]);
  }
  return blocks;
};

test('dist/_headers is emitted for the / wildcard with security headers', () => {
  assert.ok(existsSync(headersFile), 'dist/_headers is missing');

  assert.equal(headerValue('/*', 'X-Content-Type-Options'), 'nosniff');
  assert.equal(headerValue('/*', 'Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.equal(headerValue('/*', 'X-Frame-Options'), 'DENY');
  assert.equal(headerValue('/*', 'Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');

  const permissions = headerValue('/*', 'Permissions-Policy');
  for (const directive of ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()']) {
    assert.ok(permissions.includes(directive), `Permissions-Policy is missing ${directive}`);
  }
});

test('CSP base directives are strict', () => {
  const { directives } = cspDirectives();

  assert.deepEqual(directives.get('default-src'), ["'self'"]);
  assert.deepEqual(directives.get('object-src'), ["'none'"]);
  assert.deepEqual(directives.get('base-uri'), ["'none'"]);
  assert.deepEqual(directives.get('frame-ancestors'), ["'none'"]);
});

test('every built page is scanned and includes the English page', () => {
  const names = pages.map((page) => page.name);
  for (const expected of ['index.html', 'en/index.html', '404.html']) {
    assert.ok(names.includes(expected), `built page ${expected} was not found in dist/`);
  }
});

test('CSP script-src hashes every inline script and forbids unsafe-inline', () => {
  const { directives } = cspDirectives();
  const scriptSrc = directives.get('script-src');
  assert.ok(scriptSrc, 'CSP is missing script-src');
  assert.ok(scriptSrc.includes("'self'"), "script-src must include 'self'");
  assert.ok(!scriptSrc.includes("'unsafe-inline'"), "script-src must not allow 'unsafe-inline'");

  const inlineScripts = pages.flatMap((page) =>
    inlineBlocks(page.html, 'script').map((content) => ({ page: page.name, content })),
  );
  assert.ok(inlineScripts.length > 0, 'no inline scripts found in built HTML');

  for (const { page, content } of inlineScripts) {
    const hash = sha256(content);
    assert.ok(
      scriptSrc.includes(`'${hash}'`),
      `CSP script-src is missing '${hash}' from ${page}`,
    );
  }
});

test('CSP style-src hashes every inline style and forbids unsafe-inline', () => {
  const { directives } = cspDirectives();
  const styleSrc = directives.get('style-src');
  assert.ok(styleSrc, 'CSP is missing style-src');
  assert.ok(styleSrc.includes("'self'"), "style-src must include 'self'");
  assert.ok(!styleSrc.includes("'unsafe-inline'"), "style-src must not allow 'unsafe-inline'");

  const inlineStyles = pages.flatMap((page) =>
    inlineBlocks(page.html, 'style').map((content) => ({ page: page.name, content })),
  );

  if (inlineStyles.length === 0) {
    assert.equal(styleSrc.length, 1, 'style-src should only contain \'self\' when there are no inline styles');
    return;
  }

  for (const { page, content } of inlineStyles) {
    const hash = sha256(content);
    assert.ok(
      styleSrc.includes(`'${hash}'`),
      `CSP style-src is missing '${hash}' from ${page}`,
    );
  }
});

test('cache rules: immutable for /_astro/* and one week for icons/og image', () => {
  const assetsCache = headerValue('/_astro/*', 'Cache-Control');
  assert.match(assetsCache, /\bpublic\b/);
  assert.match(assetsCache, /\bmax-age=31536000\b/);
  assert.match(assetsCache, /\bimmutable\b/);

  for (const path of ['/og.png', '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png']) {
    const cache = headerValue(path, 'Cache-Control');
    assert.match(cache, /\bpublic\b/, `${path} must be public`);
    assert.match(cache, /\bmax-age=604800\b/, `${path} must cache for 604800s`);
  }

  const foxCache = headerValue('/zorro/*', 'Cache-Control');
  assert.match(foxCache, /\bpublic\b/, '/zorro/* must be public');
  assert.match(foxCache, /\bmax-age=604800\b/, '/zorro/* must cache for 604800s');
});

test('built pages load no external resources', () => {
  for (const page of pages) {
    const linkTags = page.html.match(/<link\b[^>]*>/gi) ?? [];
    for (const tag of linkTags) {
      const href = tag.match(/\bhref="([^"]*)"/i)?.[1] ?? '';
      if (!/^https?:\/\//i.test(href)) continue;
      const rel = tag.match(/\brel="([^"]*)"/i)?.[1] ?? '';
      assert.match(
        rel,
        /\b(?:canonical|alternate)\b/,
        `${page.name}: external link resource is not allowed: ${tag}`,
      );
      assert.doesNotMatch(
        tag,
        /\brel="(?:stylesheet|preload|modulepreload|manifest|icon|apple-touch-icon)"/i,
        `${page.name}: external asset is not allowed: ${tag}`,
      );
    }

    assert.doesNotMatch(page.html, /<script\b[^>]*\bsrc="https?:\/\//i, `${page.name}: external script`);
    assert.doesNotMatch(page.html, /<img\b[^>]*\bsrc="https?:\/\//i, `${page.name}: external image`);
    assert.doesNotMatch(page.html, /url\(\s*["']?https?:\/\//i, `${page.name}: external css url()`);
    assert.doesNotMatch(page.html, /@import\s+(?:url\()?\s*["']?https?:\/\//i, `${page.name}: external @import`);
  }
});
