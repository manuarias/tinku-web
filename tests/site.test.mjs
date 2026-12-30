import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const distUrl = (rel) => new URL(`../dist/${rel}`, import.meta.url);
const readDist = (rel) => readFileSync(distUrl(rel), 'utf8');
const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const html = readDist('index.html');
const translations = JSON.parse(
  readFileSync(new URL('../src/data/translations.json', import.meta.url), 'utf8'),
);

const es = translations.es;
const en = translations.en;

const sourceCss = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

const EXPECTED_KEYS = [
  'skip',
  'nav.exp',
  'nav.proj',
  'nav.about',
  'nav.contact',
  'hero.role',
  'hero.lead',
  'hero.loc',
  'sec.exp',
  'exp.b1',
  'exp.b2',
  'exp.b3',
  'exp.b4',
  'exp.j1',
  'exp.j2',
  'exp.j3',
  'sec.proj',
  'p1',
  'p2',
  'p3',
  'p4tag',
  'p4',
  'sec.about',
  'about.p1',
  'about.p2',
  'sec.contact',
  'contact.lead',
];

test('document language, title, canonical and og:image use the expected absolute URLs', () => {
  assert.match(html, /<html\b[^>]*\blang="es"/);
  assert.match(html, /<title>Emanuel Arias — Desarrollador de software<\/title>/);

  const canonicalTag = html.match(/<link\b[^>]*\brel="canonical"[^>]*>/)?.[0] ?? '';
  assert.ok(canonicalTag, 'canonical link tag is missing');
  assert.match(canonicalTag, /\bhref="https:\/\/emanuel\.tinku\.ar\/"/);

  const ogImageTag = html.match(/<meta\b[^>]*\bproperty="og:image"[^>]*>/)?.[0] ?? '';
  assert.ok(ogImageTag, 'og:image meta tag is missing');
  assert.match(ogImageTag, /\bcontent="https:\/\/emanuel\.tinku\.ar\/og\.png"/);

  assert.match(html, /<link\b[^>]*\brel="icon"[^>]*\bhref="\/favicon\.svg"/);
  assert.match(html, /<meta\b[^>]*\bname="theme-color"[^>]*\bcontent="#0d0e10"/);
  assert.match(html, /<meta\b[^>]*\bproperty="og:locale"[^>]*\bcontent="es_AR"/);
  assert.match(html, /<meta\b[^>]*\bname="twitter:card"[^>]*\bcontent="summary_large_image"/);
});

test('social metas are complete (og:site_name, og:image size/alt, twitter card)', () => {
  const meta = (key) => {
    const tag = html.match(new RegExp(`<meta\\b[^>]*\\b(?:property|name)="${escapeRe(key)}"[^>]*>`))?.[0] ?? '';
    assert.ok(tag, `meta ${key} is missing`);
    return tag.match(/\bcontent="([^"]*)"/)?.[1] ?? '';
  };

  assert.equal(meta('og:site_name'), 'Emanuel Arias');
  assert.equal(meta('og:image:width'), '1200');
  assert.equal(meta('og:image:height'), '630');
  assert.ok(meta('og:image:alt').trim().length > 0, 'og:image:alt is empty');
  assert.equal(meta('twitter:title'), 'Emanuel Arias — Desarrollador de software');
  assert.ok(meta('twitter:description').trim().length > 0, 'twitter:description is empty');
  assert.equal(meta('twitter:image'), 'https://emanuel.tinku.ar/og.png');
  assert.ok(meta('twitter:image:alt').trim().length > 0, 'twitter:image:alt is empty');
});

test('theme-color meta follows the active theme', () => {
  const tag = html.match(/<meta\b[^>]*\bid="theme-color"[^>]*>/)?.[0] ?? '';
  assert.ok(tag, 'theme-color meta with id="theme-color" is missing');
  assert.match(tag, /\bname="theme-color"/);
  assert.match(tag, /\bcontent="#0d0e10"/);

  // The pre-paint script sets the meta color from the stored theme.
  const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .filter((m) => !/type="application\/ld\+json"/.test(m[0].slice(0, m[0].indexOf('>'))))
    .map((m) => m[1]);
  const hasThemeColorUpdate = inlineScripts.some(
    (src) => src.includes('theme-color') && src.includes('#f7f3ea'),
  );
  assert.ok(hasThemeColorUpdate, 'pre-paint theme script does not update theme-color');

  const bundles = readdirSync(distUrl('_astro'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => readDist(`_astro/${name}`));
  assert.ok(
    bundles.some(
      (src) => src.includes('theme-color') && src.includes('#f7f3ea') && src.includes('#0d0e10'),
    ),
    'client script does not update theme-color when toggling themes',
  );
});

test('robots.txt allows crawling and points to the sitemap', () => {
  assert.ok(existsSync(distUrl('robots.txt')), 'dist/robots.txt is missing');
  const robots = readDist('robots.txt');
  assert.match(robots, /User-agent:\s*\*/i);
  assert.match(robots, /Allow:\s*\//i);
  assert.match(robots, /Sitemap:\s*https:\/\/emanuel\.tinku\.ar\/sitemap\.xml/);
  assert.ok(robots.endsWith('\n'), 'robots.txt must end with a newline');
});

test('sitemap.xml lists the site URL', () => {
  assert.ok(existsSync(distUrl('sitemap.xml')), 'dist/sitemap.xml is missing');
  const sitemap = readDist('sitemap.xml');
  assert.match(
    sitemap,
    /<urlset\b[^>]*\bxmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/,
  );
  assert.match(sitemap, /<loc>https:\/\/emanuel\.tinku\.ar\/<\/loc>/);
  assert.match(sitemap, /<lastmod>2026-12-29<\/lastmod>/);
});

test('JSON-LD graph describes the Person and WebSite', () => {
  const blocks = [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ];
  assert.equal(blocks.length, 1, 'expected exactly one JSON-LD block');

  const data = JSON.parse(blocks[0][1]);
  const graph = Array.isArray(data['@graph']) ? data['@graph'] : [];
  assert.ok(graph.length >= 2, 'JSON-LD @graph is missing nodes');

  const person = graph.find((node) => node['@type'] === 'Person');
  assert.ok(person, 'JSON-LD is missing a Person node');
  assert.equal(person.name, 'Emanuel Arias');
  assert.equal(person.jobTitle, 'Desarrollador de software');
  assert.equal(person.url, 'https://emanuel.tinku.ar/');
  assert.equal(person.image, 'https://emanuel.tinku.ar/og.png');
  assert.equal(person.email, 'mailto:arias.emanuel@gmail.com');
  assert.equal(person.address?.addressLocality, 'Tandil');
  assert.equal(person.address?.addressRegion, 'Buenos Aires');
  assert.equal(person.address?.addressCountry, 'AR');
  assert.ok(
    Array.isArray(person.sameAs) &&
      person.sameAs.includes('https://github.com/manuarias') &&
      person.sameAs.includes('https://www.linkedin.com/in/ariasemanuel'),
    'Person.sameAs is missing profiles',
  );
  assert.ok(
    Array.isArray(person.knowsAbout) && person.knowsAbout.length > 0,
    'Person.knowsAbout is empty',
  );

  const site = graph.find((node) => node['@type'] === 'WebSite');
  assert.ok(site, 'JSON-LD is missing a WebSite node');
  assert.equal(site.name, 'Emanuel Arias');
  assert.equal(site.url, 'https://emanuel.tinku.ar/');
  assert.equal(site.inLanguage, 'es');
});

test('icons are generated and linked in the head', () => {
  assert.match(html, /<link\b[^>]*\brel="apple-touch-icon"[^>]*\bhref="\/apple-touch-icon\.png"/);
  assert.match(html, /<link\b[^>]*\brel="icon"[^>]*\bhref="\/favicon\.ico"[^>]*\bsizes="any"/);
  assert.match(html, /<link\b[^>]*\bhref="\/favicon\.svg"/);

  assert.ok(existsSync(distUrl('apple-touch-icon.png')), 'apple-touch-icon.png is missing');
  const png = readFileSync(distUrl('apple-touch-icon.png'));
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), 180, 'apple-touch-icon.png width');
  assert.equal(png.readUInt32BE(20), 180, 'apple-touch-icon.png height');

  assert.ok(existsSync(distUrl('favicon.ico')), 'favicon.ico is missing');
  const ico = readFileSync(distUrl('favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0, 'favicon.ico reserved field');
  assert.equal(ico.readUInt16LE(2), 1, 'favicon.ico type must be 1 (icon)');
  const count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i += 1) {
    const offset = 6 + i * 16;
    sizes.push(ico[offset] === 0 ? 256 : ico[offset]);
  }
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32, 48]);
});

test('custom 404 page is built', () => {
  assert.ok(existsSync(distUrl('404.html')), 'dist/404.html is missing');
  const page = readDist('404.html');
  assert.match(page, /<html\b[^>]*\blang="es"/);
  assert.match(page, /<html\b[^>]*\bdata-theme="dark"/);
  assert.match(page, /<title>404 — Emanuel Arias<\/title>/);
  assert.ok(page.includes('404'));
  assert.ok(page.includes('Esta página no existe.'), 'Spanish 404 line is missing');
  assert.ok(page.includes("This page doesn't exist."), 'English 404 line is missing');
  assert.match(page, /<a\b[^>]*\bhref="\/"[^>]*>/);
  assert.ok(page.includes('Volver al inicio'), 'back home link is missing');
  assert.match(page, /rel="stylesheet"|<style/);
});

test('all main section ids exist', () => {
  for (const id of ['experiencia', 'proyectos', 'sobre-mi', 'contacto']) {
    assert.match(html, new RegExp(`\\bid="${id}"`), `missing section #${id}`);
  }
});

test('projects, external links and mailto are rendered', () => {
  for (const name of ['Ayni', 'Taller de Libros', 'Correla Voz', 'Uber Helper Agent']) {
    assert.ok(html.includes(name), `missing project name ${name}`);
  }

  for (const url of [
    'https://ayni.tinku.ar',
    'https://taller-de-libros.tinku.ar',
    'https://www.murgacorrelavoz.com.ar/',
  ]) {
    const href = html.match(new RegExp(`<a\\b[^>]*\\bhref="${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`))?.[0];
    assert.ok(href, `missing external link ${url}`);
    assert.match(href, /\brel="noopener"/);
  }

  assert.match(html, /<a\b[^>]*\bhref="mailto:arias\.emanuel@gmail\.com"[^>]*>/);
  assert.match(html, /<a\b[^>]*\bhref="https:\/\/github\.com\/manuarias"[^>]*\brel="noopener"/);
  assert.match(
    html,
    /<a\b[^>]*\bhref="https:\/\/www\.linkedin\.com\/in\/ariasemanuel"[^>]*\brel="noopener"/,
  );
});

test('public GitHub repos are linked from the projects section', () => {
  const repos = [
    ['https://github.com/manuarias/taller-de-libros', 'Código de Taller de Libros en GitHub'],
    ['https://github.com/manuarias/Correla-Voz---web', 'Código de Correla Voz en GitHub'],
    ['https://github.com/manuarias/uber_helper_agent', 'Código de Uber Helper Agent en GitHub'],
  ];
  for (const [url, label] of repos) {
    const href = html.match(new RegExp(`<a\\b[^>]*\\bhref="${escapeRe(url)}"[^>]*>`))?.[0];
    assert.ok(href, `missing repo link ${url}`);
    assert.match(href, /\brel="noopener"/, `repo link ${url} must use rel="noopener"`);
    assert.match(href, /\bclass="repo"/, `repo link ${url} must use the secondary .repo style`);
    assert.ok(href.includes(`aria-label="${label}"`), `repo link ${url} aria-label mismatch`);
  }

  assert.ok(!html.includes('github.com/manuarias/ayni'), 'Ayni repo is private and must not be linked');
  assert.equal([...html.matchAll(/href="https:\/\/github\.com\/manuarias\//g)].length, 3);
});

test('theme and language toggle buttons exist', () => {
  const themeBtn = html.match(/<button\b[^>]*\bid="theme"[^>]*>/)?.[0] ?? '';
  assert.ok(themeBtn, '#theme button is missing');
  assert.match(themeBtn, /\btype="button"/);
  assert.match(themeBtn, /\baria-label="Cambiar al tema claro"/);
  assert.match(html, /<button\b[^>]*\bid="theme"[^>]*>Papel<\/button>/);

  const langBtn = html.match(/<button\b[^>]*\bid="lang"[^>]*>/)?.[0] ?? '';
  assert.ok(langBtn, '#lang button is missing');
  assert.match(langBtn, /\btype="button"/);
  assert.match(langBtn, /\baria-label="Switch to English"/);
  assert.match(html, /<button\b[^>]*\bid="lang"[^>]*>EN<\/button>/);
});

test('every data-t key in rendered HTML exists in both dictionaries and the maps match', () => {
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort(), 'es and en keys differ');
  assert.deepEqual(Object.keys(es).sort(), [...EXPECTED_KEYS].sort(), 'unexpected dictionary keys');

  const renderedKeys = [...html.matchAll(/\bdata-t="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(renderedKeys.length > 0, 'no data-t keys rendered');
  assert.deepEqual([...new Set(renderedKeys)].sort(), [...EXPECTED_KEYS].sort());

  for (const key of renderedKeys) {
    assert.ok(Object.hasOwn(es, key), `missing es key ${key}`);
    assert.ok(Object.hasOwn(en, key), `missing en key ${key}`);
    assert.equal(typeof es[key], 'string');
    assert.equal(typeof en[key], 'string');
    assert.ok(es[key].trim().length > 0, `empty es value for ${key}`);
    assert.ok(en[key].trim().length > 0, `empty en value for ${key}`);
  }
});

test('skip link is the first focusable element and targets main', () => {
  const bodyStart = html.match(/<body\b[^>]*>\s*([\s\S]*)/)?.[1] ?? '';
  assert.match(bodyStart, /^<a\b[^>]*\bclass="skip"[^>]*>/, 'skip link must be the first element in body');

  const skipTag = html.match(/<a\b[^>]*\bclass="skip"[^>]*>/)?.[0] ?? '';
  assert.ok(skipTag, 'skip link is missing');
  assert.match(skipTag, /\bhref="#contenido"/);
  assert.match(skipTag, /\bdata-t="skip"/);
  assert.match(html, /<a\b[^>]*\bclass="skip"[^>]*>Saltar al contenido<\/a>/);

  const mainTag = html.match(/<main\b[^>]*>/)?.[0] ?? '';
  assert.ok(mainTag, 'main element is missing');
  assert.match(mainTag, /\bid="contenido"/);
  assert.match(mainTag, /\btabindex="-1"/);

  assert.equal(es['skip'], 'Saltar al contenido');
  assert.equal(en['skip'], 'Skip to content');
});

test('color-scheme follows the active theme in CSS', () => {
  assert.match(sourceCss, /:root\{[^}]*color-scheme:\s*dark/, ':root must declare color-scheme: dark');
  assert.match(
    sourceCss,
    /html\[data-theme="light"\]\{[^}]*color-scheme:\s*light/,
    'light theme must declare color-scheme: light',
  );

  const cssFiles = readdirSync(distUrl('_astro')).filter((name) => name.endsWith('.css'));
  assert.ok(cssFiles.length > 0, 'no built CSS files found');
  const builtCss = cssFiles.map((name) => readDist(`_astro/${name}`)).join('\n');
  assert.match(builtCss, /color-scheme:\s*dark/);
  assert.match(builtCss, /color-scheme:\s*light/);
});

test('no external resources are loaded', () => {
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const href = tag.match(/\bhref="([^"]*)"/i)?.[1] ?? '';
    if (/^https?:\/\//i.test(href)) {
      const rel = tag.match(/\brel="([^"]*)"/i)?.[1] ?? '';
      assert.match(
        rel,
        /\bcanonical\b/,
        `external resource link is not allowed: ${tag}`,
      );
    }
  }

  assert.doesNotMatch(html, /<script\b[^>]*\bsrc="https?:\/\//i);
  assert.doesNotMatch(html, /<img\b[^>]*\bsrc="https?:\/\//i);
  assert.doesNotMatch(html, /<link\b[^>]*\brel="(?:stylesheet|preload|modulepreload|manifest|icon)"[^>]*\bhref="https?:\/\//i);
  assert.doesNotMatch(html, /url\(\s*["']?https?:\/\//i);
  assert.doesNotMatch(html, /@import\s+(?:url\()?\s*["']?https?:\/\//i);
});

test('default Spanish copy and English translation strings are present', () => {
  assert.equal(
    es['hero.lead'],
    'Hace más de diez años que trabajo en la industria IT. Pasé siete en Mercado Libre y hoy trabajo por mi cuenta: hago sitios, aplicaciones, automatizaciones y agentes de IA.',
  );
  assert.ok(
    html.includes('Hace más de diez años que trabajo en la industria IT'),
    'Spanish default lead copy missing from built HTML',
  );
  assert.ok(html.includes('¿Tenés un problema que resolver?'));
  assert.equal(
    en['hero.lead'],
    "I've been working in IT for over ten years. Seven of those were at Mercado Libre; today I work for myself, building websites, applications, automations and AI agents.",
  );
  assert.ok(en['hero.lead'].includes("I've been working in IT for over ten years"));
  assert.equal(en['p4tag'], 'in progress');
  assert.equal(es['p4tag'], 'en construcción');
});
