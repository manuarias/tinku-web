# AGENTS.md — tinku-web

Guía corta para agentes que trabajen en este repo. Es el sitio personal y portfolio de **Emanuel Arias**: una web estática en Astro (salida `static`) con Tailwind CSS v4. Nada de analytics, CDN ni recursos de terceros.

## Estructura

- `src/components/SitePage.astro` — la página compartida: recibe `lang` (`es`/`en`) y arma el documento completo (head, JSON-LD, `hreflang`, cuerpo) con los textos de `src/data/translations.json`.
- `src/pages/index.astro` — la página en español (`/`, `lang="es"`). `src/pages/en/index.astro` — la página en inglés (`/en/`, `lang="en"`). `src/pages/404.astro` — la 404 propia.
- `src/data/translations.json` — todos los textos visibles y las metas (`meta.title`, `meta.description`) en `es` y `en`; los dos diccionarios se mantienen en paridad.
- `src/styles/global.css` — Tailwind v4 CSS-first (`@import "tailwindcss";`) y los tokens de la paleta (Noche/Papel).
- `src/` — todo lo que se publica; el build sale a `dist/` (`/`, `/en/` y `404.html`).
- Rutas bilingües: `/` (ES) y `/en/` (EN) son páginas estáticas separadas, con `canonical` y `hreflang` (`es`/`en`/`x-default`) propios; el switch de idioma es un link real, no un toggle por JS.
- `design/` — artboards y definición de diseño (no se publica). El artboard elegido es `design/portfolio-emanuel/04-noche-papel.html`: ahí vive el **copy final**.
- `scripts/release-tag.mjs` — calcula/crea el próximo tag semver desde los Conventional Commits.
- `docs/flujo-de-trabajo.md` — ramas, commits y versiones, flujo de release, back-merge, hotfix, CI y deploy.
- `docs/pendientes.md` — ideas y pendientes del sitio (analytics sin decidir, CV PDF, videos, `_headers`, accesibilidad).
- `docs/ODD` — documentos de tarea (Specs/Tasks/Log) cuando aplique.
- `.github/workflows/` — `ci.yml` (install + build en push/PR), `release.yml` (tag + GitHub Release en push a `main`), `back-merge.yml` (sincroniza `develop` desde `main`).
- `astro.config.mjs` — `site: 'https://emanuel.tinku.ar'` y el plugin `tailwindcss()` de `@tailwindcss/vite`. `tsconfig.json` extiende `astro/tsconfigs/strict`.

## Comandos

```bash
npm install                              # dependencias (Node 24)
npm run dev                              # servidor de desarrollo
npm run build                            # build estático en dist/ (lo que corre el CI)
npm run preview                          # servir el build localmente
npm run design:sync                      # resincroniza design/system.md con src/styles/global.css
node scripts/release-tag.mjs --dry-run   # próximo tag sin crear nada
```

## Reglas de edición

- **Web estática, sin terceros.** Salida estática de Astro (`dist/`), sin backend, sin analytics, sin CDNs ni fuentes/scripts de terceros. Todo recurso es propio y del mismo origen.
- **Tailwind v4 CSS-first.** Los estilos se escriben en `src/styles/global.css` (`@import "tailwindcss";` y `@theme` para tokens); no agregar `tailwind.config.js` ni PostCSS salvo necesidad real.
- **Idioma.** Español primero (`/` con `<html lang="es">`) e inglés en `/en/` (`<html lang="en">`); cada texto visible sale de `src/data/translations.json` (claves en paridad `es`/`en`), sin literales duplicados que se desincronicen.
- **Temas.** Oscuro **Noche** por defecto, claro **Papel** como alternativa; los tokens de ambos temas viven en `src/styles/global.css`.
- **Design system sincronizado.** Si se toca `src/styles/global.css`, hay que resincronizar `design/system.md` (la prosa de componentes/espaciado/tipografía a mano) y correr `npm run design:sync`, que actualiza valores de tokens y la huella; `npm test` falla si `design/system.md` no coincide con `global.css`.
- **Copy real.** El texto visible sale del artboard elegido (`design/portfolio-emanuel/04-noche-papel.html`). No inventar datos, cifras, fechas, clientes ni enlaces: si falta contenido, se pregunta.
- **Accesibilidad y SEO básicos.** `lang`, `title`, `meta description`, `canonical`, `hreflang` y JSON-LD por idioma; contraste y foco visibles en ambos temas; HTML semántico.
- **Dependencias mínimas.** Astro, `tailwindcss` y `@tailwindcss/vite`; cualquier dependencia nueva se justifica.
- **Idioma de los artefactos.** Docs, notas ODD y comentarios en español; commits con Conventional Commits en inglés, imperativo (`feat:`, `fix:`, `docs:`…).

## Ramas, releases y merges

- `develop` es la rama por defecto e integración; `main` es producción (**única rama que deploya**: Cloudflare Workers Builds, Worker estático `tinku-web` con `wrangler.jsonc` → assets `./dist`, dominio `emanuel.tinku.ar`).
- **Todo cambio va por PR**: features, docs, CI, hotfixes, releases y back-merges entran por PR con merge commit. No se pushea directo a `main` ni a `develop` (ambas protegidas: PR obligatorio, incluido administradores; sin force-push ni borrado).
- Features y tareas: rama corta (`feature/<nombre>`, `chore/<nombre>`, `docs/<nombre>`, `fix/<nombre>`) desde `develop` → PR a `develop` → merge commit. **Solo merge commit**: squash y rebase están deshabilitados en el repo.
- Release: PR `develop` → `main` con merge commit (obligatorio PR en `main`; 0 aprobaciones). El push a `main` dispara `Release`: `scripts/release-tag.mjs` calcula `vX.Y.Z` desde los commits convencionales desde el último tag y publica el GitHub Release con notas generadas.
  - Bumps: `feat` → minor; `fix`/`perf`/`hotfix` → patch; `!` o footer `BREAKING CHANGE:` → major; `docs`/`chore`/`style`/`test`/`ci`/`refactor`/`build` → sin release. Gana el mayor. Primer release: desde `0.0.0` (`feat` → `v0.1.0`).
  - Versión manual: Actions → Release → Run workflow desde `main` con input `version` (`gh workflow run release.yml --ref main -f version=1.0.0`).
- Hotfix: rama `hotfix/<nombre>` desde `main`, commits `fix:`/`hotfix:` → PR a `main` (patch automático) → el workflow `Back-merge` abre un PR `main → develop` si hay diferencia de contenido (un release normal no requiere sincronización).
- No pushear directo a `main` ni a `develop`, y nunca force-push: ambas ramas exigen PR (también para administradores).
- Docs ODD en español. Cada feature puede dejar su documento en `docs/ODD/` con Specs/Tasks/Log y evidencia de verificación.

## Publicación

Cloudflare Workers Builds (Git-connected) con `wrangler.jsonc` en el repo: Worker estático `tinku-web`, assets `./dist`, build `npm run build`, deploy `npx wrangler deploy`, producción desde `main`, dominio `https://emanuel.tinku.ar`. Chequeo local del deploy sin publicar: `npx wrangler deploy --dry-run`. Cada push a `main` (release) deploya; las demás ramas pueden generar previews si el proyecto lo permite. No hay secretos en el repo.
