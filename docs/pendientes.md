# Pendientes

Ideas y pendientes del sitio; se actualiza cuando algo se decide o se descarta.

## Hecho / en curso — mobile + SEO básico (este PR)

- [x] Mobile: objetivos táctiles de ~44px en navegación y pills, Papel/EN agrupados sin partirse, hero más compacto, `scroll-margin-top` en secciones, `h1` que entra a 320px sin desbordar (verificado a 320px y 390px sin scroll horizontal).
- [x] Links de producción y repos públicos de proyectos (Ayni solo producción; Taller de Libros, Correla Voz y Uber Helper Agent con link a GitHub).
- [x] 404 propia (`src/pages/404.astro` + `not_found_handling: "404-page"` en `wrangler.jsonc`).
- [x] `robots.txt`, `sitemap.xml`, JSON-LD (`Person` + `WebSite`), `favicon.ico`, `apple-touch-icon.png` y metas sociales completas (`og:site_name`, `og:image:width/height/alt`, `twitter:*`).
- [x] `theme-color` dinámico: sigue al tema activo (Noche `#0d0e10` / Papel `#f7f3ea`), actualizado en el script previo a pintar y en `applyTheme()`.

## Analytics — decisión pendiente

Emanuel quiere revisar opciones antes de decidir. Hoy el sitio no carga analytics y `AGENTS.md` dice "sin analytics ni terceros": **al decidir, actualizar esa regla**.

Lo conversado hasta ahora:

- Idea original de Emanuel: **Google Analytics**.
- Le interesa la opción de tenerlo **en su VM (self-hosted)** para después sumar otras apps y webs bajo un mismo panel.
- **Preferencias confirmadas:** sin cookies ni banner de consentimiento; quiere **dashboards separados por sitio y una vista unificada**; candidato favorito **Umami** (va a investigar antes de decidir).

Opciones a comparar:

| Opción | A favor | En contra |
| --- | --- | --- |
| **Google Analytics 4** | Conocido, mucha gente lo entiende | Script de terceros, cookies, banner de consentimiento, peso en la página |
| **Cloudflare Web Analytics** | Gratis, sin cookies, cero infraestructura, se activa por sitio en Cloudflare | Panel por sitio, sin vista combinada de todas las webs |
| **Self-hosted en la VM (Umami o Plausible CE)** | Un panel para todas las webs, subdominio propio (p. ej. `analytics.tinku.ar`), Postgres ya disponible en la VM, sin cookies | Requiere mantenimiento (deploy, backups, updates) |
| **SaaS pago (Plausible Cloud, Fathom)** | Sin mantenimiento y sin cookies | Costo mensual; los datos quedan en un tercero |

Preguntas abiertas:

- ~~¿Panel único cross-site o por sitio?~~ → quiere los dos: dashboard por sitio y vista unificada (descarta Cloudflare Web Analytics).
- ~~¿Cookies y consentimiento?~~ → sin cookies, sin banner (descarta Google Analytics 4).
- ¿Retención y dueño de los datos?
- ¿Cuánto cuesta y cuánto mantenimiento implica? (Umami vs Plausible CE en la VM)

Estado: **pendiente, en investigación por Emanuel**; no se implementa hasta que decida. Próximo paso: cuando confirme la herramienta, armar el plan de instalación en la VM (`analytics.tinku.ar`) e implementarlo en todas las webs, actualizando `AGENTS.md` (regla "sin analytics ni terceros") y la CSP.

## CV PDF

- [ ] Primero actualizar el PDF (el material actual es viejo, en `~/Documents/job_search_data`).
- [ ] Recién después linkearlo desde Hero y Contacto, en ES y EN.

## Inglés con URL propia

- [x] `/en/` indexable con `hreflang`: página estática propia (`src/pages/en/index.astro` sobre `src/components/SitePage.astro`), alternates `es`/`en`/`x-default` en el `<head>` de ambas páginas y en `sitemap.xml`, `og:locale` por idioma y switch de idioma como link real (`href="/en/"` / `href="/"`) en lugar del toggle por JS. El script de la página ya no cambia textos ni guarda `localStorage('lang')`.

## Videos explicativos de apps

Idea abierta, sin definir: videos cortos (screencast) de Taller de Libros, Ayni, Uber Helper Agent…

- [ ] Definir formato (screencast corto).
- [ ] Definir dónde se alojan.
- [ ] Definir si se linkean o se embeben desde Proyectos.

## Diseño y marca

- [x] **Navbar sticky**: header sticky con backdrop y hairline en ≥821px (sticky en ≥821px; en mobile queda estático para no comer viewport con la nav de dos filas), con `scroll-margin-top` ajustado a 96px en desktop para que las anclas no queden tapadas.
- [ ] **Favicon más copado**: hoy es un cuadrado oscuro con "EA" en serif (con `favicon.ico` y `apple-touch-icon.png` derivados); diseñar un mark más propio y regenerar los tres.
- [ ] **OG image y metas sociales**: ya existe `public/og.png` (1200×630) y las metas sociales completas (v0.2.0); revisar/mejorar el diseño de la OG y validar el preview en WhatsApp, LinkedIn y X.

## Cabeceras y cache (`_headers`)

- [x] Cabeceras de seguridad con `_headers` (`public/_headers`): CSP estricta con hashes de scripts inline (JSON-LD y tema) y del `<style>` inline del 404, más `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` y `Strict-Transport-Security`.
- [x] Cache inmutable para `/_astro/*` (`public, max-age=31536000, immutable`) y cache de una semana para `/og.png`, `/favicon.ico`, `/favicon.svg` y `/apple-touch-icon.png`.

## Accesibilidad

- [x] Skip link ("Saltar al contenido" / "Skip to content"): primer elemento enfocable, oculto fuera de pantalla hasta recibir foco, apunta a `#contenido`.
- [ ] Pasada de accesibilidad: navegación por teclado.

## SEO / descubrimiento

- [ ] Verificación en Google Search Console (por DNS) cuando se quiera rankear.

## Otras ideas

- [x] `color-scheme` en `:root` (`dark`) y en `html[data-theme="light"]` (`light`) para que los controles nativos acompañen el tema activo.
- [ ] Revisar si suman foto o screenshots de proyectos (hoy el sitio es todo texto).
- [ ] Revisar WhatsApp como canal de contacto (hoy solo email, GitHub y LinkedIn).
- [ ] Analytics sigue sin decidir (ver sección más arriba); hasta entonces no se cargan scripts de terceros.
