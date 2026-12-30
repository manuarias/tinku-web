# tinku-web

Sitio personal y portfolio de **Emanuel Arias**, desarrollador de software. Sitio estático y bilingüe: español en `/` (idioma principal) e inglés en `/en/`, cada uno con su URL, `hreflang` y switch de idioma por link. Tema oscuro **Noche** por defecto y tema claro **Papel**.

## Stack

- [Astro](https://astro.build) (salida estática)
- [Tailwind CSS v4](https://tailwindcss.com) vía `@tailwindcss/vite` (CSS-first)
- Node.js 24
- Hosting: Cloudflare Workers Builds (`main` → `dist/` vía `wrangler.jsonc`), dominio `https://emanuel.tinku.ar`

## Comandos

```bash
npm install          # instalar dependencias
npm run dev          # servidor de desarrollo
npm run build        # build estático en dist/
npm run preview      # servir el build localmente
node scripts/release-tag.mjs --dry-run   # próximo tag semver sin crear nada
```

## Estructura

- `src/` — la web: `src/components/SitePage.astro` (página compartida por idioma), `src/pages/index.astro` (ES, `/`), `src/pages/en/index.astro` (EN, `/en/`), `src/pages/404.astro`, `src/data/translations.json` (textos es/en) y `src/styles/global.css` (Tailwind v4).
- `design/` — artboards y definición de diseño; el elegido es `design/portfolio-emanuel/04-noche-papel.html` (ahí vive el copy final).
- `docs/` — documentación: [flujo-de-trabajo.md](docs/flujo-de-trabajo.md) (ramas, releases, CI y deploy) y [pendientes.md](docs/pendientes.md) (ideas y pendientes del sitio).
- `scripts/release-tag.mjs` — calcula/crea el próximo tag semver desde los Conventional Commits.
- `.github/workflows/` — `ci.yml` (install + build en push/PR), `release.yml` (tag + GitHub Release en push a `main`), `back-merge.yml` (sincroniza `develop` desde `main`).
- `AGENTS.md` — guía corta para agentes que trabajen en el repo.

## Documentación

- [AGENTS.md](AGENTS.md) — estructura, comandos y reglas de edición.
- [docs/flujo-de-trabajo.md](docs/flujo-de-trabajo.md) — ramas, commits y versiones, flujo de release, back-merge, hotfix y deploy.
- [docs/pendientes.md](docs/pendientes.md) — ideas y pendientes del sitio (analytics sin decidir, CV PDF, videos, `_headers`, accesibilidad).
