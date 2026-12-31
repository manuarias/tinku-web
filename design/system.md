# Sistema de diseño — tinku-web

Sitio personal estático de Emanuel Arias (Astro + Tailwind v4, salida `static`). Tema oscuro **Noche** por defecto y tema claro **Papel** alternativo.
Fuente única de tokens y reglas: `src/styles/global.css`. Estructura de referencia: `design/portfolio-emanuel/04-noche-papel.html` (artboard elegido).

## Colores

### Noche (tema por defecto, `:root`)

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--bg` | `#0d0e10` | Fondo de página y de la cabecera sticky | `src/styles/global.css` |
| `--surface` | `#131519` | Fondo de hover en filas de proyecto | `src/styles/global.css` |
| `--ink` | `#e9e7e2` | Texto principal | `src/styles/global.css` |
| `--soft` | `#d6d4ce` | Texto de listas y párrafos secundarios | `src/styles/global.css` |
| `--muted` | `#9a978f` | Metadatos, fechas, labels de sección, nav en reposo | `src/styles/global.css` |
| `--rule` | `#26282d` | Bordes y separadores de 1px | `src/styles/global.css` |
| `--accent` | `#c8f560` | Rol del hero, tags, links de proyectos, foco, hover de enlaces | `src/styles/global.css` |

### Papel (`html[data-theme="light"]`)

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--bg` | `#f7f3ea` | Fondo de página y de la cabecera sticky | `src/styles/global.css` |
| `--surface` | `#efe9dc` | Fondo de hover en filas de proyecto | `src/styles/global.css` |
| `--ink` | `#1e1b16` | Texto principal | `src/styles/global.css` |
| `--soft` | `#2c2822` | Texto de listas y párrafos secundarios | `src/styles/global.css` |
| `--muted` | `#6b6257` | Metadatos, fechas, labels de sección, nav en reposo | `src/styles/global.css` |
| `--rule` | `#ddd5c6` | Bordes y separadores de 1px | `src/styles/global.css` |
| `--accent` | `#8a3418` | Rol del hero, tags, links de proyectos, foco, hover de enlaces | `src/styles/global.css` |

`color-scheme` acompaña a cada tema (`dark` / `light`) y el cambio de tema transiciona `background` y `color` en `0.2s`.

## Tipografía

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--serif` | `'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif` | Cuerpo, `h1`, `h3`, párrafos y nombres de proyectos | `src/styles/global.css` |
| `--sans` | `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif` | Navegación, labels, fechas, botones, metadatos | `src/styles/global.css` |

Escala observada en las reglas de `src/styles/global.css`:

- `body`: `18px` / `1.6`, serif, `-webkit-font-smoothing: antialiased`.
- `h1`: `clamp(50px,8.6vw,104px)`, `line-height: .94`, `letter-spacing: -.03em`; en mobile `clamp(40px,13vw,70px)`.
- `.lead`: `clamp(21px,2.4vw,27px)`, `line-height: 1.42`.
- `h3`: `26px`, `letter-spacing: -.01em`.
- `.contact .big`: `clamp(28px,4vw,42px)`, `line-height: 1.15`, `letter-spacing: -.02em`.
- `.role`: sans `12px`, mayúsculas, `letter-spacing: .16em`, color `var(--accent)`.
- `.sec-head`: sans `11px`, mayúsculas, `letter-spacing: .16em`, color `var(--muted)`.
- `header.top`, `nav.links`: sans `13px`; `nav.links a` sin subrayado, color `var(--muted)`.
- `.pill`: sans `11px`, mayúsculas, `letter-spacing: .09em`.
- `ul.dash li`: `17px` / `1.58`; `.proj p`: `16px`; `.row`: `14px`; `.dates`: `12px` (sans); `.proj .tag`: `10px`; `footer`: `12px` sans.

## Espaciado

| Token / regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `.wrap` | `max-width: 1080px; padding: 0 40px` | Contenedor central | `src/styles/global.css` |
| `.wrap` mobile (`≤820px`) | `padding: 0 22px` | Contenedor en pantallas chicas | `src/styles/global.css` |
| `header.top` | `padding: 28px 0; gap: 24px` | Cabecera | `src/styles/global.css` |
| `.hero` | `padding: 112px 0 96px` (`44px 0 56px` en mobile) | Bloque de presentación | `src/styles/global.css` |
| `.sec` | `grid: 190px 1fr; gap: 36px; padding: 52px 0 60px` (mobile: una columna, `gap: 18px`, `padding: 36px 0 44px`) | Secciones con label lateral | `src/styles/global.css` |
| `.row` | `padding: 13px 0; gap: 8px 24px` | Filas de experiencia previa | `src/styles/global.css` |
| `.proj` | `padding: 22px 16px; margin: 0 -16px; gap: 6px 24px` | Filas de proyecto | `src/styles/global.css` |
| `ul.dash li` | `padding-left: 24px; margin-bottom: 12px` | Lista con guión | `src/styles/global.css` |
| `footer` | `padding: 26px 0 48px` | Pie | `src/styles/global.css` |
| `section[id]` | `scroll-margin-top: 24px` (`96px` con header sticky ≥821px) | Navegación por anclas | `src/styles/global.css` |

## Radio

| Token / regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `.skip` | `6px` | Link de salto | `src/styles/global.css` |
| `.proj` | `8px` | Hover de fila de proyecto | `src/styles/global.css` |
| `.pill`, `.proj .tag` | `999px` | Botones píldora y tags | `src/styles/global.css` |

## Sombras

Sin `box-shadow` en el sistema: la elevación se resuelve con `--surface`, bordes de 1px con `--rule` y la cabecera sticky con fondo translúcido + blur.

| Regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `header.top` (≥821px) | `background: color-mix(in srgb, var(--bg) 92%, transparent); backdrop-filter: blur(12px)` | Cabecera sticky translúcida | `src/styles/global.css` |

## Movimiento

No hay tokens de duración/easing en el código: estos son los valores literales de `src/styles/global.css`.

| Regla | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `body` | `transition: background .2s, color .2s` | Cambio de tema Noche ↔ Papel | `src/styles/global.css` |
| `.skip` | `transition: transform .15s` | Entrada del skip link al enfocar | `src/styles/global.css` |
| `.proj` | `transition: background .15s` | Hover de proyecto | `src/styles/global.css` |
| `html` | `scroll-behavior: smooth` | Scroll a anclas | `src/styles/global.css` |
| `prefers-reduced-motion: reduce` | `html { scroll-behavior: auto }` y `* { transition: none !important }` | Motion reducido: sin transiciones ni scroll suave | `src/styles/global.css` |

## Componentes

Reglas de `src/styles/global.css`; el marcado de referencia es `design/portfolio-emanuel/04-noche-papel.html`.

- **Header** (`header.top`): sticky solo ≥821px, `z-index: 20`, borde inferior. `.brand` en mayúsculas `600`, `letter-spacing: .08em`. `nav.links` con enlaces `--muted` que pasan a `--ink` + subrayado en hover. `.toggles` agrupa tema e idioma con `flex-wrap: nowrap`.
- **Botones píldora** (`.pill`): `all: unset` + borde `--rule`, texto `--muted` versalitas; hover `--ink`/`--muted`; foco con outline `--accent`. Targets de 44px en `≤820px` o `pointer: coarse`.
- **Hero**: `.role` en `--accent`, `h1` serif, `.lead` en `--ink`, `.here` con enlaces sin subrayado y borde inferior `--rule` que pasa a `--accent` en hover.
- **Secciones** (`.sec`): label lateral `.sec-head` (sans `11px` versalitas `--muted`) + contenido; separador inferior `--rule`.
- **Experiencia**: título + `.dates`; `.roles` en sans `--muted`; `ul.dash` con guión `—`; `.rows` con `.org` (serif `17px`), `.what` (sans `--muted`) y `.dates`.
- **Proyectos** (`.proj`): grid `1fr auto`, hover `--surface`, `.tag` con borde `currentColor` en `--accent`, `.out` en `--accent` con `→`, `.repo` en `--muted`.
- **Sobre mí**: párrafos de hasta `620px`.
- **Contacto**: `.big` serif + `.mail` sans en `--accent`.
- **Footer**: sans `12px` `--muted`, `space-between`, envuelve en mobile.
- **Accesibilidad**: `:focus-visible` con `outline: 2px solid var(--accent); outline-offset: 3px` (2px en `.pill`); `.skip` visible al enfocar; targets táctiles de `44px` en mobile/pointer coarse; breakpoint único `820px`; sin recursos de terceros.
