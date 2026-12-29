import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const translations = JSON.parse(
  readFileSync(new URL('../src/data/translations.json', import.meta.url), 'utf8'),
);

const es = translations.es;
const en = translations.en;

const EXPECTED_KEYS = [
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
