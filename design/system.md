# Sistema de diseño — tinku-web

Sitio personal estático de Emanuel Arias (Astro + Tailwind v4, salida `static`). Tema oscuro **Noche** por defecto y tema claro **Papel** alternativo.
Fuente única de tokens y reglas: `src/styles/global.css`. Marcado de referencia: `src/components/SitePage.astro` y `src/components/FoxGuardian.astro`. Artboard de origen: `design/portfolio-emanuel/04-noche-papel.html`.

## Colores

### Noche (tema por defecto, `:root`)

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--bg` | `#0d0e10` | Fondo de página y de la cabecera sticky translúcida | `src/styles/global.css` |
| `--surface` | `#131519` | Fondo de hover de las filas de proyecto | `src/styles/global.css` |
| `--ink` | `#e9e7e2` | Texto principal, hover de nav y de repos | `src/styles/global.css` |
| `--soft` | `#d6d4ce` | Texto de las listas con guión | `src/styles/global.css` |
| `--muted` | `#9a978f` | Metadatos, fechas, labels de sección, nav en reposo, párrafos de proyecto | `src/styles/global.css` |
| `--rule` | `#26282d` | Bordes y separadores de 1px | `src/styles/global.css` |
| `--accent` | `#c8f560` | Rol del hero, tags, links de proyectos, foco, hover de enlaces, `.skip`, icono de ubicación | `src/styles/global.css` |

### Papel (`html[data-theme="light"]`)

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--bg` | `#f7f3ea` | Fondo de página y de la cabecera sticky translúcida | `src/styles/global.css` |
| `--surface` | `#efe9dc` | Fondo de hover de las filas de proyecto | `src/styles/global.css` |
| `--ink` | `#1e1b16` | Texto principal, hover de nav y de repos | `src/styles/global.css` |
| `--soft` | `#2c2822` | Texto de las listas con guión | `src/styles/global.css` |
| `--muted` | `#6b6257` | Metadatos, fechas, labels de sección, nav en reposo, párrafos de proyecto | `src/styles/global.css` |
| `--rule` | `#ddd5c6` | Bordes y separadores de 1px | `src/styles/global.css` |
| `--accent` | `#8a3418` | Rol del hero, tags, links de proyectos, foco, hover de enlaces, `.skip`, icono de ubicación | `src/styles/global.css` |

`color-scheme` acompaña a cada tema (`dark` / `light`) y el cambio de tema transiciona `background` y `color` en `0.2s`.

## Tipografía

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--serif` | `'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif` | Cuerpo, `h1`, `h3`, párrafos y nombres de proyectos | `src/styles/global.css` |
| `--sans` | `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif` | Navegación, labels, fechas, botones, metadatos | `src/styles/global.css` |

Escala observada en las reglas de `src/styles/global.css`:

- `body`: `18px` / `1.6`, serif, `-webkit-font-smoothing: antialiased`.
- `h1`: `clamp(50px,8.6vw,104px)`, `line-height: .94`, `letter-spacing: -.03em`, peso `400`; en mobile `clamp(40px,13vw,70px)`.
- `.lead`: `clamp(21px,2.4vw,27px)`, `line-height: 1.42`, `max-width: 640px`.
- `h3`: `26px`, `letter-spacing: -.01em`, peso `400`.
- `.about p`: `18px` / `1.64`, `max-width: 620px`.
- `ul.dash li`: `17px` / `1.58`, color `var(--soft)`.
- `.proj p`: `16px`, color `var(--muted)`, `max-width: 620px`.
- `.contact .big`: `clamp(28px,4vw,42px)`, `line-height: 1.15`, `letter-spacing: -.02em`, peso `400`.
- `.contact a.mail`: sans `15px`, color `var(--accent)`.
- `header.top`: sans `13px`; `nav.links a` sin subrayado, color `var(--muted)`; en mobile `nav.links` baja a `12px`.
- `.brand`: sans heredada `13px`, mayúsculas, peso `600`, `letter-spacing: .08em`.
- `.here`: sans `13px`, color `var(--muted)`.
- `.dates`: sans `12px`, color `var(--muted)`, `white-space: nowrap`.
- `.roles`: sans `13px`, color `var(--muted)`.
- `.proj .out`: sans `13px`, color `var(--accent)`.
- `.proj .repo`: sans `13px`, color `var(--muted)`; hover `--ink` + subrayado.
- `footer`: sans `12px`, color `var(--muted)`.
- `.role`: sans `12px`, mayúsculas, `letter-spacing: .16em`, color `var(--accent)`.
- `.sec-head`: sans `11px`, mayúsculas, `letter-spacing: .16em`, color `var(--muted)`.
- `.pill`: sans `11px`, mayúsculas, `letter-spacing: .09em`.
- `.proj .tag`: sans `10px`, mayúsculas, `letter-spacing: .09em`, color `var(--accent)`.
- `.skip`: sans `13px`, `line-height: 1.2`.

## Espaciado

| Token / regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--header-offset` | `96px` | Alto del header sticky que descuentan las anclas; en el media query ≤820px pasa a `116px` | `src/styles/global.css` |
| `.wrap` | `max-width: 1080px; margin: 0 auto; padding: 0 40px` | Contenedor central | `src/styles/global.css` |
| `.wrap` mobile (`≤820px`) | `padding: 0 22px` | Contenedor en pantallas chicas | `src/styles/global.css` |
| `header.top` | `padding: 28px 0; gap: 22px` | Cabecera sticky en todos los anchos (mobile: `padding: 8px 0; gap: 2px 12px`) | `src/styles/global.css` |
| `.toggles` | `gap: 22px; flex-wrap: nowrap` | Tema e idioma juntos (mobile: `gap: 10px`) | `src/styles/global.css` |
| `.hero` | `padding: 112px 0 96px; border-bottom: 1px solid var(--rule)` | Bloque de presentación (mobile: `padding: 44px 0 56px`) | `src/styles/global.css` |
| `.hero-grid` | `grid-template-columns: minmax(0,1fr) auto; gap: 16px 24px; align-items: end` | Copy + zorro guardián (mobile: una columna) | `src/styles/global.css` |
| `.fox-wrap` | `width: clamp(230px,25vw,310px)` | Zorro guardián (mobile: `clamp(180px,52vw,220px); margin-top: 20px`, centrado) | `src/styles/global.css` |
| `.sec` | `grid: 190px 1fr; gap: 36px; padding: 52px 0 60px` (mobile: una columna, `gap: 18px`, `padding: 36px 0 44px`) | Secciones con label lateral | `src/styles/global.css` |
| `.entry` | `padding-bottom: 26px` (`:last-child`: `0`) | Entradas de experiencia | `src/styles/global.css` |
| `.entry + .entry` | `border-top: 1px solid var(--rule); padding-top: 26px` | Separador entre entradas de experiencia | `src/styles/global.css` |
| `.proj` | `padding: 22px 16px; margin: 0 -16px; gap: 6px 24px` | Filas de proyecto | `src/styles/global.css` |
| `.proj-links` | `gap: 6px` | Links de proyecto en columna (mobile: fila con `gap: 6px 16px`; con puntero grueso `gap: 2px 16px`) | `src/styles/global.css` |
| `ul.dash li` | `padding-left: 24px; margin: 0 0 12px` (`:last-child`: `0`) | Lista con guión | `src/styles/global.css` |
| `footer` | `padding: 26px 0 48px; gap: 16px` | Pie | `src/styles/global.css` |
| `section[id]` | `scroll-margin-top: var(--header-offset)` | Navegación por anclas | `src/styles/global.css` |

## Radio

| Token / regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `.skip` | `6px` | Link de salto | `src/styles/global.css` |
| `.proj` | `8px` | Hover de fila de proyecto | `src/styles/global.css` |
| `.fox-guardian` | `22px` | Zorro guardián | `src/styles/global.css` |
| `.pill`, `.proj .tag` | `999px` | Botones píldora y tags | `src/styles/global.css` |

## Sombras

Sin `box-shadow` en el sistema: la elevación se resuelve con `--surface`, bordes de 1px con `--rule` y la cabecera sticky con fondo translúcido + blur en todos los anchos.

| Regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `header.top` | `background: color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter: blur(12px)` (con prefijo `-webkit-`) | Cabecera sticky translúcida | `src/styles/global.css` |

## Movimiento

No hay tokens de duración/easing en el código: estos son los valores literales de `src/styles/global.css`.

| Regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `body` | `transition: background .2s, color .2s` | Cambio de tema Noche ↔ Papel | `src/styles/global.css` |
| `.skip` | `transition: transform .15s` | Entrada del skip link al enfocar | `src/styles/global.css` |
| `.proj` | `transition: background .15s` | Hover de proyecto | `src/styles/global.css` |
| `header.top` | `-webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px)` | Blur de la cabecera sticky | `src/styles/global.css` |
| `html` | `scroll-behavior: smooth` | Scroll a anclas | `src/styles/global.css` |
| `prefers-reduced-motion: reduce` | `html { scroll-behavior: auto }` y `* { transition: none !important }` | Motion reducido: sin transiciones ni scroll suave | `src/styles/global.css` |

## Componentes

Reglas de `src/styles/global.css`; el marcado de referencia es `src/components/SitePage.astro` (y `src/components/FoxGuardian.astro` para el zorro).

- **Skip link** (`.skip`): `position: fixed` arriba a la izquierda (`8px`), `z-index: 100`, sans `13px`, fondo `--bg`, texto `--ink`, borde `1px solid var(--accent)`, radio `6px`, padding `10px 14px`; oculto con `translateY(-200%)` hasta `:focus`/`:focus-visible`, que lo lleva a `translateY(0)`.
- **Header** (`header.top`): sticky en todos los anchos (`top: 0`, `z-index: 20`), padding `28px 0`, gap `22px`, fondo `color-mix(in srgb, var(--bg) 92%, transparent)` + `backdrop-filter: blur(12px)`, borde inferior `1px solid color-mix(in srgb, var(--rule) 70%, transparent)`. `.brand` en mayúsculas `600`, `letter-spacing: .08em`. `nav.links` con enlaces `--muted` que pasan a `--ink` + subrayado en hover. `.toggles` agrupa tema e idioma con `flex-wrap: nowrap` y `gap: 22px`. En ≤820px se reordena en dos filas: `.brand` + `.toggles` arriba (`order` 1 y 2, gap `10px`) y `nav.links` abajo a todo el ancho (`flex: 1 0 100%`, `justify-content: space-between`, `font-size: 12px`).
- **Botones píldora** (`.pill`): `all: unset` + `box-sizing: border-box`, borde `--rule`, texto `--muted` versalitas; hover `--ink`/`--muted`; foco con `outline: 2px solid var(--accent); outline-offset: 2px`. Targets de 44px (`min-height`/`min-width`, padding `0 14px`) en `≤820px` o `pointer: coarse`.
- **Hero** (`.hero`): borde inferior `--rule`, padding `112px 0 96px` (`44px 0 56px` en mobile). `.hero-grid` es grid de 2 columnas `minmax(0,1fr) auto` con `gap: 16px 24px` y `align-items: end` (1 columna en mobile); `.hero-copy` con `min-width: 0`. `.role` en `--accent`, `h1` serif, `.lead` en `--ink`. `.here` es flex con `gap: 8px 22px` en sans `13px` `--muted`; `.here .loc` y `.here a` son `inline-flex` con `gap: 6px`; `.here a` sin subrayado y con borde inferior `--rule` que pasa a `--accent` en hover. `.ico` mide `14px` (SVG decorativos, `flex: none`) y `.here .loc .ico` toma `--accent`.
- **Zorro guardián** (`.fox-wrap` + `.fox-guardian` + `.fox-canvas`, `src/components/FoxGuardian.astro`): canvas WebGL transparente sobre el fondo del tema. `.fox-wrap` está oculto por defecto (`display: none`) y `.fox-wrap.is-ready` lo muestra (`display: block`); ancho `clamp(230px,25vw,310px)`, `justify-self: end` (mobile: `clamp(180px,52vw,220px)`, centrado, `margin-top: 20px`). `.fox-guardian` con `aspect-ratio: 1`, radio `22px`, `cursor: grab` y `grabbing` en `.fox-guardian.agarrado`/`:active`, `touch-action: pan-y`, sin selección de texto; foco con `outline: 2px solid var(--accent); outline-offset: 6px`. `.fox-canvas` con `pointer-events: none`.
- **Secciones** (`.sec`): label lateral `.sec-head` (sans `11px` versalitas `--muted`, `padding-top: 8px`) + contenido; separador inferior `--rule`. `.sec-head h2` hereda la tipografía del label (`margin: 0; font: inherit`).
- **Experiencia**: cuatro entradas `.entry` apiladas; `.entry` con `padding-bottom: 26px` (`0` en la última) y `.entry + .entry` con borde superior `--rule` + `padding-top: 26px`. `.entry-head` es flex baseline `space-between` con `gap: 16px` (título `h3` + `.dates` en sans `12px` `--muted`). `.roles` es la línea de puesto en sans `13px` `--muted` (`margin: 6px 0 20px`; `0` si es el último hijo de la entrada). Los bullets son `ul.dash li` con guión `—` (`::before` en `--muted`); solo Mercado Libre tiene bullets.
- **Proyectos** (`.proj`): grid `minmax(0,1fr) auto`, gap `6px 24px`, padding `22px 16px`, `margin: 0 -16px`, borde superior `--rule` (`:last-of-type` además borde inferior), radio `8px`, hover `--surface`. `.proj .tag` con borde `currentColor` en `--accent`. `.proj p` en `--muted` (`grid-column: 1`, `max-width: 620px`). `.proj-links` ocupa la columna 2 (`grid-row: 1 / span 2`), `align-self: center`, flex column alineado al final con `gap: 6px`; en mobile pasa a fila con `flex-wrap` y `gap: 6px 16px`. `.proj .out` en sans `13px` `--accent` con flecha `↗` (`::after { content: " ↗" }`) y subrayado en hover; `.proj .repo` en sans `13px` `--muted` con `gap: 6px`, hover `--ink` + subrayado. Targets táctiles de `44px` en `.proj .out`, `.proj .repo`, `.pill` y `nav.links a` (≤820px o puntero grueso).
- **Sobre mí**: `.about p` en `18px` / `1.64` con `max-width: 620px`.
- **Contacto**: `.contact .big` en `clamp(28px,4vw,42px)` / `1.15`; `.contact a.mail` en sans `15px` `--accent`.
- **Footer**: sans `12px` `--muted`, `space-between`, `gap: 16px`, envuelve en mobile.
- **Accesibilidad**: `:focus-visible` global con `outline: 2px solid var(--accent); outline-offset: 3px` (`2px` en `.pill`, `6px` en `.fox-guardian`); `.skip` visible al enfocar; targets táctiles de `44px` en `≤820px` o `pointer: coarse`; breakpoint único `820px`; sin recursos de terceros.

<!-- design-sync sha256=7c28fbff39a4205fc7a03d442492f362d3000f58504a15b86f616bb42e1edcb9 -->
