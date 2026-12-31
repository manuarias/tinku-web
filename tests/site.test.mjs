import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const distUrl = (rel) => new URL(`../dist/${rel}`, import.meta.url);
const readDist = (rel) => readFileSync(distUrl(rel), 'utf8');
const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const html = readDist('index.html');
const htmlEn = readDist('en/index.html');
const translations = JSON.parse(
  readFileSync(new URL('../src/data/translations.json', import.meta.url), 'utf8'),
);

const es = translations.es;
const en = translations.en;

const sourceCss = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
const foxEngineSource = readFileSync(
  new URL('../src/scripts/fox-guardian.js', import.meta.url),
  'utf8',
);
const foxComponentSource = readFileSync(
  new URL('../src/components/FoxGuardian.astro', import.meta.url),
  'utf8',
);

const FOX_FILES = [
  'fox-atlas.webp',
  'fox-atlas-stand.webp',
  'fox-proxy-mesh.bin',
  'fox-proxy-mesh-stand.bin',
  'fox-atlas.json',
  'fox-atlas-stand.json',
  'fox-proxy-mesh.json',
  'fox-proxy-mesh-stand.json',
];

const PAGES = [
  ['index.html', html],
  ['en/index.html', htmlEn],
];

const decodeEntities = (value) =>
  value
    .replaceAll('&#39;', "'")
    .replaceAll('&#34;', '"')
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

const metaContent = (page, key) => {
  const tag =
    page.match(new RegExp(`<meta\\b[^>]*\\b(?:property|name)="${escapeRe(key)}"[^>]*>`))?.[0] ?? '';
  assert.ok(tag, `meta ${key} is missing`);
  return tag.match(/\bcontent="([^"]*)"/)?.[1] ?? '';
};

const graphOf = (page) => {
  const blocks = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1, 'expected exactly one JSON-LD block');
  const data = JSON.parse(blocks[0][1]);
  const graph = Array.isArray(data['@graph']) ? data['@graph'] : [];
  assert.ok(graph.length >= 2, 'JSON-LD @graph is missing nodes');
  return graph;
};

const EXPECTED_KEYS = [
  'meta.title',
  'meta.description',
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
  'theme.paper',
  'theme.night',
  'theme.toLight',
  'theme.toDark',
  'fox.aria',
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
  const meta = (key) => metaContent(html, key);

  assert.equal(meta('og:site_name'), 'Emanuel Arias');
  assert.equal(meta('og:image:width'), '1200');
  assert.equal(meta('og:image:height'), '630');
  assert.ok(meta('og:image:alt').trim().length > 0, 'og:image:alt is empty');
  assert.equal(meta('og:title'), 'Emanuel Arias — Desarrollador de software');
  assert.equal(meta('og:description'), meta('description'));
  assert.equal(meta('og:url'), 'https://emanuel.tinku.ar/');
  assert.equal(meta('og:locale:alternate'), 'en_US');
  assert.equal(meta('twitter:title'), 'Emanuel Arias — Desarrollador de software');
  assert.equal(meta('twitter:description'), meta('description'));
  assert.ok(meta('twitter:description').trim().length > 0, 'twitter:description is empty');
  assert.equal(meta('twitter:image'), 'https://emanuel.tinku.ar/og.png');
  assert.ok(meta('twitter:image:alt').trim().length > 0, 'twitter:image:alt is empty');
});

test('English page is built with its own lang, title, description and canonical', () => {
  assert.ok(existsSync(distUrl('en/index.html')), 'dist/en/index.html is missing');
  assert.match(htmlEn, /<html\b[^>]*\blang="en"/);
  assert.match(htmlEn, /<title>Emanuel Arias — Software developer<\/title>/);

  const canonicalTag = htmlEn.match(/<link\b[^>]*\brel="canonical"[^>]*>/)?.[0] ?? '';
  assert.ok(canonicalTag, 'EN canonical link tag is missing');
  assert.match(canonicalTag, /\bhref="https:\/\/emanuel\.tinku\.ar\/en\/"/);

  assert.equal(
    metaContent(htmlEn, 'description'),
    'Personal site of Emanuel Arias, software developer: over ten years of experience building websites, applications, automations and AI agents.',
  );
  assert.equal(metaContent(htmlEn, 'og:title'), 'Emanuel Arias — Software developer');
  assert.equal(metaContent(htmlEn, 'og:description'), metaContent(htmlEn, 'description'));
  assert.equal(metaContent(htmlEn, 'og:url'), 'https://emanuel.tinku.ar/en/');
  assert.equal(metaContent(htmlEn, 'og:image'), 'https://emanuel.tinku.ar/og.png');
  assert.equal(metaContent(htmlEn, 'og:locale'), 'en_US');
  assert.equal(metaContent(htmlEn, 'og:locale:alternate'), 'es_AR');
  assert.equal(metaContent(htmlEn, 'twitter:title'), 'Emanuel Arias — Software developer');
  assert.equal(metaContent(htmlEn, 'twitter:description'), metaContent(htmlEn, 'description'));
  assert.equal(metaContent(htmlEn, 'twitter:image'), 'https://emanuel.tinku.ar/og.png');
  assert.match(htmlEn, /<meta\b[^>]*\bname="theme-color"[^>]*\bcontent="#0d0e10"/);
  assert.match(htmlEn, /<link\b[^>]*\brel="icon"[^>]*\bhref="\/favicon\.svg"/);
});

test('both pages link the language alternates with hreflang', () => {
  const expected = [
    ['es', 'https://emanuel.tinku.ar/'],
    ['en', 'https://emanuel.tinku.ar/en/'],
    ['x-default', 'https://emanuel.tinku.ar/'],
  ];

  for (const [name, page] of PAGES) {
    const alternates = [...page.matchAll(/<link\b[^>]*\brel="alternate"[^>]*>/g)].map((m) => m[0]);
    assert.equal(alternates.length, 3, `${name}: expected 3 hreflang alternates`);
    for (const [hreflang, href] of expected) {
      assert.ok(
        alternates.some((tag) => tag.includes(`hreflang="${hreflang}"`) && tag.includes(`href="${href}"`)),
        `${name}: missing alternate hreflang="${hreflang}" href="${href}"`,
      );
    }
  }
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

test('sitemap.xml lists both language URLs with hreflang alternates', () => {
  assert.ok(existsSync(distUrl('sitemap.xml')), 'dist/sitemap.xml is missing');
  const sitemap = readDist('sitemap.xml');
  assert.match(
    sitemap,
    /<urlset\b[^>]*\bxmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/,
  );
  assert.match(sitemap, /<urlset\b[^>]*\bxmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);

  const urls = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  assert.equal(urls.length, 2, 'sitemap must list exactly the ES and EN pages');

  for (const loc of ['https://emanuel.tinku.ar/', 'https://emanuel.tinku.ar/en/']) {
    const entry = urls.find((block) => block.includes(`<loc>${loc}</loc>`));
    assert.ok(entry, `sitemap is missing <loc>${loc}</loc>`);
    assert.match(entry, /<lastmod>2026-12-30<\/lastmod>/);
    for (const [hreflang, href] of [
      ['es', 'https://emanuel.tinku.ar/'],
      ['en', 'https://emanuel.tinku.ar/en/'],
      ['x-default', 'https://emanuel.tinku.ar/'],
    ]) {
      assert.ok(
        entry.includes(
          `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`,
        ),
        `${loc}: missing xhtml:link alternate hreflang="${hreflang}"`,
      );
    }
  }
});

test('JSON-LD graph describes the Person and WebSite', () => {
  const graph = graphOf(html);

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

test('English JSON-LD localizes jobTitle and inLanguage while keeping the same identity', () => {
  const graph = graphOf(htmlEn);

  const person = graph.find((node) => node['@type'] === 'Person');
  assert.ok(person, 'EN JSON-LD is missing a Person node');
  assert.equal(person.name, 'Emanuel Arias');
  assert.equal(person.jobTitle, 'Software developer');
  assert.equal(person.url, 'https://emanuel.tinku.ar/');
  assert.equal(person.image, 'https://emanuel.tinku.ar/og.png');
  assert.equal(person.email, 'mailto:arias.emanuel@gmail.com');
  assert.deepEqual(person.sameAs, [
    'https://github.com/manuarias',
    'https://www.linkedin.com/in/ariasemanuel',
  ]);

  const site = graph.find((node) => node['@type'] === 'WebSite');
  assert.ok(site, 'EN JSON-LD is missing a WebSite node');
  assert.equal(site.url, 'https://emanuel.tinku.ar/en/');
  assert.equal(site.inLanguage, 'en');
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

test('all main section ids exist in both languages', () => {
  for (const [name, page] of PAGES) {
    for (const id of ['experiencia', 'proyectos', 'sobre-mi', 'contacto']) {
      assert.match(page, new RegExp(`\\bid="${id}"`), `${name}: missing section #${id}`);
    }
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

test('all inline icons are decorative <svg> marks with the shared .ico class', () => {
  for (const [name, page] of PAGES) {
    const svgs = [...page.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)].map((m) => m[0]);
    assert.equal(svgs.length, 7, `${name}: expected 7 inline SVG icons (4 hero items + 3 repo links)`);

    for (const svg of svgs) {
      const tag = svg.slice(0, svg.indexOf('>') + 1);
      assert.match(tag, /\baria-hidden="true"/, `${name}: icon must be aria-hidden: ${tag}`);
      assert.match(tag, /\bfocusable="false"/, `${name}: icon must have focusable="false": ${tag}`);
      assert.match(tag, /\bclass="ico"/, `${name}: icon must use the .ico class: ${tag}`);
      assert.doesNotMatch(tag, /\bsrc=/, `${name}: icons must be inline, not embedded: ${tag}`);
    }
    assert.doesNotMatch(page, /<use\b/i, `${name}: icons must be inline, not <use> sprite references`);
  }
});

test('every hero item renders its own icon before the text', () => {
  const icon = String.raw`<svg\b[^>]*\bclass="ico"[^>]*>[\s\S]*?<\/svg>`;

  for (const [name, page] of PAGES) {
    const here = page.match(/<div class="here">([\s\S]*?)<\/div>/)?.[1] ?? '';
    assert.ok(here, `${name}: .here block is missing`);

    assert.match(
      here,
      new RegExp(String.raw`<span class="loc">\s*${icon}\s*Tandil, Argentina\s*<\/span>`),
      `${name}: the hero location must render its wave icon inside span.loc before the text`,
    );

    for (const [href, text] of [
      ['mailto:arias\\.emanuel@gmail\\.com', 'arias\\.emanuel@gmail\\.com'],
      ['https://github\\.com/manuarias', 'GitHub'],
      ['https://www\\.linkedin\\.com/in/ariasemanuel', 'LinkedIn'],
    ]) {
      assert.match(
        here,
        new RegExp(String.raw`<a\b[^>]*\bhref="${href}"[^>]*>\s*${icon}\s*${text}\s*<\/a>`),
        `${name}: hero link ${href} must render its icon before the text`,
      );
    }

    const anchors = [...here.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
    assert.equal(anchors.length, 3, `${name}: expected 3 hero links`);
    const bodies = anchors.map((a) => a.match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/)?.[1] ?? '');
    assert.equal(new Set(bodies).size, 3, `${name}: each hero link must render a distinct icon`);
    assert.match(bodies[0], /<rect\b/, `${name}: the email icon must draw the envelope body`);

    // El link de GitHub del hero comparte exactamente el mark que usan los links de repos.
    const repoBodies = [
      ...page.matchAll(/<a\b[^>]*\bclass="repo"[^>]*>\s*<svg\b[^>]*>([\s\S]*?)<\/svg>/g),
    ].map((m) => m[1]);
    assert.equal(repoBodies.length, 3, `${name}: expected 3 repo links with an inline GitHub mark`);
    for (const body of repoBodies) {
      assert.equal(body, bodies[1], `${name}: repo links must reuse the GitHub mark icon`);
    }
  }
});

test('the Tandil wave icon is a stroked accent-colored inline SVG', () => {
  assert.match(
    sourceCss,
    /\.here\s+\.loc\s+\.ico\{[^}]*color:\s*var\(--accent\)/,
    'the wave icon must use the accent token',
  );
  assert.match(sourceCss, /\.here\s+\.loc\{[^}]*display:\s*inline-flex[^}]*align-items:\s*center/, 'span.loc must be a flex row');
  assert.match(sourceCss, /\.here\s+a\{[^}]*display:\s*inline-flex[^}]*align-items:\s*center/, '.here links must be flex rows');
  assert.match(
    sourceCss,
    /\.ico\{[^}]*width:\s*14px[^}]*height:\s*14px/,
    '.ico must be a 14px square',
  );

  for (const [name, page] of PAGES) {
    const here = page.match(/<div class="here">([\s\S]*?)<\/div>/)?.[1] ?? '';
    const waveTag = here.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/)?.[0] ?? '';
    assert.match(waveTag, /stroke="currentColor"/, `${name}: the wave must be stroked in currentColor`);
    assert.match(waveTag, /stroke-linecap="round"/, `${name}: the wave needs rounded caps`);
  }
});

test('project repo links render the GitHub mark before "GitHub ↗"', () => {
  for (const [name, page] of PAGES) {
    const repoBlocks = [
      ...page.matchAll(/<a\b[^>]*\bclass="repo"[^>]*>([\s\S]*?)<\/a>/g),
    ].map((m) => m[1]);
    assert.equal(repoBlocks.length, 3, `${name}: expected 3 repo links`);
    for (const inner of repoBlocks) {
      assert.match(
        inner,
        /^\s*<svg\b[^>]*\bclass="ico"[^>]*>[\s\S]*?<\/svg>\s*GitHub ↗\s*$/,
        `${name}: repo link must render the GitHub icon before "GitHub ↗"`,
      );
    }
  }
});

test('production project links use the diagonal ↗ arrow', () => {
  assert.match(sourceCss, /\.proj\s+\.out::after\{content:" ↗"\}/, 'the .out arrow must be " ↗"');
  assert.doesNotMatch(sourceCss, /content:\s*"\s*→"/, 'the old → arrow must be gone');

  const cssFiles = readdirSync(distUrl('_astro')).filter((entry) => entry.endsWith('.css'));
  assert.ok(cssFiles.length > 0, 'no built CSS files found');
  const builtCss = cssFiles.map((entry) => readDist(`_astro/${entry}`)).join('\n');
  assert.doesNotMatch(builtCss, /→/, 'built CSS must not ship the old → arrow');
});

test('theme toggle button exists on both pages, localized', () => {
  const esBtn = html.match(/<button\b[^>]*\bid="theme"[^>]*>[^<]*<\/button>/)?.[0] ?? '';
  assert.ok(esBtn, 'ES #theme button is missing');
  assert.match(esBtn, /\btype="button"/);
  assert.match(esBtn, /\baria-label="Cambiar al tema claro"/);
  assert.match(esBtn, />Papel<\/button>/);

  const enBtn = htmlEn.match(/<button\b[^>]*\bid="theme"[^>]*>[^<]*<\/button>/)?.[0] ?? '';
  assert.ok(enBtn, 'EN #theme button is missing');
  assert.match(enBtn, /\btype="button"/);
  assert.match(enBtn, /\baria-label="Switch to light theme"/);
  assert.match(enBtn, />Paper<\/button>/);
});

test('language switch is a real link to the other language page', () => {
  const pillLink = (page, text) =>
    page.match(new RegExp(`<a\\b[^>]*\\bclass="pill"[^>]*>${text}<\\/a>`))?.[0] ?? '';

  const esSwitch = pillLink(html, 'EN');
  assert.ok(esSwitch, 'ES page is missing the pill link to English');
  assert.match(esSwitch, /\bhref="\/en\/"/);
  assert.match(esSwitch, /\bhreflang="en"/);
  assert.match(esSwitch, /\blang="en"/);
  assert.match(esSwitch, /\baria-label="Switch to English"/);

  const enSwitch = pillLink(htmlEn, 'ES');
  assert.ok(enSwitch, 'EN page is missing the pill link to Spanish');
  assert.match(enSwitch, /\bhref="\/"/);
  assert.match(enSwitch, /\bhreflang="es"/);
  assert.match(enSwitch, /\blang="es"/);
  assert.match(enSwitch, /\baria-label="Cambiar a español"/);

  for (const [name, page] of PAGES) {
    assert.doesNotMatch(page, /<button\b[^>]*\bid="lang"[^>]*>/, `${name}: language toggle button must be gone`);
  }
});

test('page script no longer swaps the dictionary client-side', () => {
  const scripts = [
    ...PAGES.flatMap(([name, page]) =>
      [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
        .filter((m) => !/type="application\/ld\+json"/.test(m[0]))
        .map((m) => ({ name, src: m[1] })),
    ),
    ...readdirSync(distUrl('_astro'))
      .filter((file) => file.endsWith('.js'))
      .map((file) => ({ name: `_astro/${file}`, src: readDist(`_astro/${file}`) })),
  ];

  for (const { name, src } of scripts) {
    assert.doesNotMatch(src, /\bdocumentElement\.lang\b/, `${name}: script still switches document language`);
    assert.ok(!src.includes('[data-t]'), `${name}: script still swaps data-t text client-side`);
  }

  for (const [name, page] of PAGES) {
    assert.ok(!page.includes('data-t='), `${name}: data-t attributes are no longer needed`);
  }
});

test('both dictionaries stay in parity and every translation is rendered', () => {
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort(), 'es and en keys differ');
  assert.deepEqual(Object.keys(es).sort(), [...EXPECTED_KEYS].sort(), 'unexpected dictionary keys');

  for (const key of EXPECTED_KEYS) {
    assert.equal(typeof es[key], 'string', `es value for ${key} is not a string`);
    assert.equal(typeof en[key], 'string', `en value for ${key} is not a string`);
    assert.ok(es[key].trim().length > 0, `empty es value for ${key}`);
    assert.ok(en[key].trim().length > 0, `empty en value for ${key}`);
  }

  // Las etiquetas del botón de tema viven en el script del cliente; el resto, en el HTML.
  const bundles = decodeEntities(
    readdirSync(distUrl('_astro'))
      .filter((file) => file.endsWith('.js'))
      .map((file) => readDist(`_astro/${file}`))
      .join('\n'),
  );
  const esPage = `${decodeEntities(html)}\n${bundles}`;
  const enPage = `${decodeEntities(htmlEn)}\n${bundles}`;
  for (const key of EXPECTED_KEYS) {
    assert.ok(esPage.includes(es[key]), `es value for ${key} is not shipped to dist/index.html`);
    assert.ok(enPage.includes(en[key]), `en value for ${key} is not shipped to dist/en/index.html`);
  }
});

test('header keeps toggles outside nav as a sibling of brand and links', () => {
  for (const [name, page] of PAGES) {
    const header = page.match(/<header class="top">([\s\S]*?)<\/header>/)?.[1] ?? '';
    assert.ok(header, `${name}: header.top is missing`);

    const brandIdx = header.indexOf('<a class="brand"');
    const navIdx = header.indexOf('<nav class="links"');
    const togglesIdx = header.indexOf('<div class="toggles">');
    assert.ok(brandIdx >= 0, `${name}: a.brand is missing from header`);
    assert.ok(navIdx > brandIdx, `${name}: nav.links must come after a.brand`);
    assert.ok(togglesIdx > navIdx, `${name}: div.toggles must come after nav.links`);

    const navClose = header.indexOf('</nav>');
    assert.ok(navClose > navIdx, `${name}: nav.links is not closed`);
    assert.ok(togglesIdx > navClose, `${name}: div.toggles must be a sibling of nav, not inside it`);

    const navBlock = header.slice(navIdx, navClose);
    assert.match(navBlock, /\baria-label="Secciones"/, `${name}: nav.links keeps its aria-label`);
    assert.equal(
      [...navBlock.matchAll(/<a\b/g)].length,
      4,
      `${name}: nav.links must contain only the 4 section anchors`,
    );
    assert.doesNotMatch(navBlock, /class="pill"/, `${name}: pills must not live inside nav.links`);
    assert.doesNotMatch(navBlock, /class="toggles"/, `${name}: toggles must not live inside nav.links`);

    const togglesBlock = header.match(/<div class="toggles">[\s\S]*?<\/div>/)?.[0] ?? '';
    assert.ok(togglesBlock, `${name}: div.toggles is missing`);
    assert.match(togglesBlock, /<button\b[^>]*\bid="theme"/, `${name}: #theme button must live in .toggles`);
    assert.equal(
      [...togglesBlock.matchAll(/class="pill"/g)].length,
      2,
      `${name}: .toggles must hold the theme button and the language pill`,
    );
  }
});

test('sticky header rules live at base, not only in the desktop media query', () => {
  const baseHeader = sourceCss.match(/(?:^|\n)header\.top\{([^}]*)\}/)?.[1] ?? '';
  assert.ok(baseHeader, 'base header.top rule is missing');
  assert.match(baseHeader, /position:\s*sticky/, 'header.top must be sticky at every width');
  assert.match(baseHeader, /top:\s*0/);
  assert.match(baseHeader, /z-index:\s*20/);
  assert.match(baseHeader, /background:\s*color-mix\(in srgb,var\(--bg\) 92%,transparent\)/);
  assert.match(baseHeader, /backdrop-filter:\s*blur\(12px\)/);
  assert.match(
    baseHeader,
    /border-bottom:\s*1px solid color-mix\(in srgb,var\(--rule\) 70%,transparent\)/,
  );

  const desktopMedia = sourceCss.match(/@media \(min-width:821px\)\{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.doesNotMatch(
    desktopMedia,
    /header\.top\{[^}]*position:\s*sticky/,
    'sticky must not be declared only for desktop',
  );
  assert.match(sourceCss, /:root\{[^}]*--header-offset:\s*\d+px/, 'header offset variable is missing');
  assert.match(sourceCss, /section\[id\]\{scroll-margin-top:var\(--header-offset\)\}/);
});

test('skip link is the first focusable element and targets main', () => {
  const bodyStart = html.match(/<body\b[^>]*>\s*([\s\S]*)/)?.[1] ?? '';
  assert.match(bodyStart, /^<a\b[^>]*\bclass="skip"[^>]*>/, 'skip link must be the first element in body');

  const skipTag = html.match(/<a\b[^>]*\bclass="skip"[^>]*>/)?.[0] ?? '';
  assert.ok(skipTag, 'skip link is missing');
  assert.match(skipTag, /\bhref="#contenido"/);
  assert.match(html, /<a\b[^>]*\bclass="skip"[^>]*>Saltar al contenido<\/a>/);
  assert.match(htmlEn, /<a\b[^>]*\bclass="skip"[^>]*\bhref="#contenido"[^>]*>Skip to content<\/a>/);
  assert.match(htmlEn, /<main\b[^>]*\bid="contenido"[^>]*\btabindex="-1"/);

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
  for (const [name, page] of PAGES) {
    const linkTags = page.match(/<link\b[^>]*>/gi) ?? [];
    for (const tag of linkTags) {
      const href = tag.match(/\bhref="([^"]*)"/i)?.[1] ?? '';
      if (/^https?:\/\//i.test(href)) {
        const rel = tag.match(/\brel="([^"]*)"/i)?.[1] ?? '';
        assert.match(
          rel,
          /\b(?:canonical|alternate)\b/,
          `${name}: external resource link is not allowed: ${tag}`,
        );
      }
    }

    assert.doesNotMatch(page, /<script\b[^>]*\bsrc="https?:\/\//i, `${name}: external script`);
    assert.doesNotMatch(page, /<img\b[^>]*\bsrc="https?:\/\//i, `${name}: external image`);
    assert.doesNotMatch(
      page,
      /<link\b[^>]*\brel="(?:stylesheet|preload|modulepreload|manifest|icon)"[^>]*\bhref="https?:\/\//i,
      `${name}: external link resource`,
    );
    assert.doesNotMatch(page, /url\(\s*["']?https?:\/\//i, `${name}: external css url()`);
    assert.doesNotMatch(
      page,
      /@import\s+(?:url\()?\s*["']?https?:\/\//i,
      `${name}: external @import`,
    );
  }
});

test('English page renders the English copy and the same structure', () => {
  const decoded = decodeEntities(htmlEn);

  assert.ok(decoded.includes('Software developer'), 'English role copy is missing');
  assert.ok(
    decoded.includes('I\'ve been working in IT for over ten years'),
    'English hero lead is missing from dist/en/index.html',
  );
  assert.ok(decoded.includes('Got a problem to solve?'), 'English contact lead is missing');
  assert.ok(decoded.includes('in progress'), 'English project tag is missing');
  for (const spanish of ['Experiencia', 'Proyectos', 'Sobre mí', 'Contacto', 'en construcción']) {
    assert.ok(!decoded.includes(spanish), `Spanish copy leaked into the English page: ${spanish}`);
  }

  for (const name of ['Ayni', 'Taller de Libros', 'Correla Voz', 'Uber Helper Agent']) {
    assert.ok(decoded.includes(name), `missing project name ${name} in dist/en/index.html`);
  }
  assert.match(htmlEn, /<a\b[^>]*\bhref="mailto:arias\.emanuel@gmail\.com"[^>]*>/);
  assert.match(htmlEn, /<a\b[^>]*\bhref="#experiencia"[^>]*>Experience<\/a>/);
  assert.match(htmlEn, /<a\b[^>]*\bhref="#proyectos"[^>]*>Projects<\/a>/);
  assert.match(htmlEn, /<a\b[^>]*\bhref="#sobre-mi"[^>]*>About<\/a>/);
  assert.match(htmlEn, /<a\b[^>]*\bhref="#contacto"[^>]*>Contact<\/a>/);
});

test('fox guardian container and canvas are rendered in both languages', () => {
  for (const [name, page, lang] of [
    ['index.html', html, 'es'],
    ['en/index.html', htmlEn, 'en'],
  ]) {
    const fox = page.match(
      /<div\b[^>]*\bclass="fox-guardian"[^>]*>[\s\S]*?<\/div>/,
    )?.[0];
    assert.ok(fox, `${name}: fox guardian container is missing`);
    assert.match(fox, /\brole="img"/, `${name}: fox must have role=img`);
    assert.match(fox, /\btabindex="0"/, `${name}: fox must be focusable`);
    assert.match(fox, /\bdata-fox-guardian\b/, `${name}: fox init hook is missing`);
    assert.match(fox, /\bdata-fox-base="\/zorro\/"/, `${name}: fox asset base is missing`);
    assert.ok(
      fox.includes(`aria-label="${translations[lang]['fox.aria']}"`),
      `${name}: fox aria-label must match translations.json`,
    );
    assert.doesNotMatch(
      fox,
      /\baria-describedby\b/,
      `${name}: fox must not point at a removed help text`,
    );
    assert.ok(
      fox.match(/\baria-label="([^"]*)"/)?.[1]?.trim().length > 0,
      `${name}: fox aria-label must be present and non-empty`,
    );
    assert.match(
      fox,
      /<canvas\b[^>]*\bclass="fox-canvas"[^>]*\baria-hidden="true"[^>]*><\/canvas>/,
      `${name}: fox canvas is missing`,
    );
    assert.ok(!/fox-help/.test(page), `${name}: fox must not render the help paragraph`);
    assert.ok(
      !decodeEntities(page).includes('Arrastrá para girar') &&
        !decodeEntities(page).includes('Drag to turn ·'),
      `${name}: visible fox instructions text is still shipped`,
    );
  }
});

test('fox layout keeps it bottom-right in the hero and centered on mobile', () => {
  assert.doesNotMatch(sourceCss, /\.fox-help\b/, 'the unused help text rule must be gone');
  assert.match(
    sourceCss,
    /\.fox-wrap\{[^}]*justify-self:end[^}]*width:clamp\(230px,25vw,310px\)/,
    'desktop fox stays right-aligned with its clamp width',
  );
  const mobileBlock = sourceCss.split('@media (max-width:820px)')[1] ?? '';
  assert.match(mobileBlock, /\.fox-wrap\{[^}]*justify-self:center/, 'mobile fox must be centered');
  assert.match(
    mobileBlock,
    /\.fox-wrap\{[^}]*width:clamp\(180px,52vw,220px\)/,
    'mobile fox must use a sensible clamped width',
  );
  assert.match(mobileBlock, /\.fox-wrap\{[^}]*margin-top:/, 'mobile fox needs a small top margin');
});

test('fox runtime assets live under public/zorro and fit the byte budget', () => {
  const pubDir = new URL('../public/zorro/', import.meta.url);
  const distDir = distUrl('zorro/');
  let total = 0;
  for (const file of FOX_FILES) {
    const pubFile = new URL(file, pubDir);
    const distFile = new URL(file, distDir);
    assert.ok(existsSync(pubFile), `public/zorro/${file} is missing`);
    assert.ok(existsSync(distFile), `dist/zorro/${file} is missing`);
    const bytes = readFileSync(pubFile);
    assert.ok(bytes.length > 0, `public/zorro/${file} is empty`);
    total += bytes.length;
    if (file.endsWith('.webp')) {
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', `${file}: WebP RIFF header`);
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', `${file}: WebP signature`);
    }
    if (file.endsWith('.json')) {
      assert.doesNotThrow(() => JSON.parse(bytes.toString('utf8')), `${file}: invalid JSON`);
    }
  }
  assert.ok(total <= 1_300_000, `fox runtime assets weigh ${total} B, over the 1.3 MB budget`);
});

test('fox engine is same-origin, lazy-loads the standing pose and drops lab hooks', () => {
  for (const [name, source] of [
    ['src/scripts/fox-guardian.js', foxEngineSource],
    ['src/components/FoxGuardian.astro', foxComponentSource],
  ]) {
    assert.doesNotMatch(source, /https?:\/\//i, `${name}: third-party URL is not allowed`);
    assert.doesNotMatch(source, /(?:src|href)="\/\//i, `${name}: protocol-relative URL is not allowed`);
  }
  assert.doesNotMatch(foxEngineSource, /fallaParado/, 'lab debug query hook must be gone');
  assert.doesNotMatch(foxEngineSource, /window\.zorro/, 'lab window.zorro hook must be gone');
  assert.doesNotMatch(foxEngineSource, /\bpausar\s*\(/, 'lab pause hook must be gone');
  assert.match(foxEngineSource, /data-fox-guardian|data-fox-base/, 'engine reads the component data attributes');
  assert.match(foxEngineSource, /pedirPose\('stand'\)/, 'standing pose must be requested on demand');
  assert.match(foxEngineSource, /prefers-reduced-motion:\s*reduce/, 'engine must handle reduced motion');
  assert.match(foxEngineSource, /quieto\.matches/, 'reduced-motion branch is missing');
  assert.match(foxEngineSource, /IntersectionObserver/, 'engine must pause offscreen with IntersectionObserver');
  assert.match(foxEngineSource, /visibilitychange/, 'engine must pause when the tab is hidden');
  assert.match(foxEngineSource, /devicePixelRatio/, 'engine must cap the canvas pixel ratio');
  assert.match(foxEngineSource, /Math\.min\(window\.devicePixelRatio \|\| 1, 2\)/, 'canvas pixel ratio cap must be 2');
  assert.match(foxComponentSource, /import '..\/scripts\/fox-guardian\.js'/, 'component must bundle the engine module');
});

test('fox translations stay in parity with the localized aria string', () => {
  for (const key of ['fox.aria']) {
    assert.equal(typeof es[key], 'string');
    assert.equal(typeof en[key], 'string');
    assert.ok(es[key].trim().length > 0, `empty es ${key}`);
    assert.ok(en[key].trim().length > 0, `empty en ${key}`);
    assert.notEqual(es[key], en[key], `${key} must be localized`);
  }
  assert.match(es['fox.aria'], /arrastralo/i);
  assert.match(en['fox.aria'], /drag/i);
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
