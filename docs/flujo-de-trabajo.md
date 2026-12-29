# Flujo de trabajo

Cómo se trabaja, se prueba y se publica en este repositorio. Los comandos locales están en la [guía para agentes](../AGENTS.md) y en el [README](../README.md).

## Ramas (gitflow simplificado)

- `main` — producción. Es la única rama que deploya. Solo recibe releases desde `develop` o `hotfix/*`; cada release se etiqueta (`vX.Y.Z`).
- `develop` — integración. Rama por defecto del repo; recibe features y hotfixes.
- `feature/<nombre>`, `chore/<nombre>`, `docs/<nombre>`, `fix/<nombre>` — una tarea o feature: sale de `develop` y vuelve por PR con merge commit.
- `hotfix/<nombre>` — urgencia en producción: sale de `main`, se mergea a `main` y el back-merge lo devuelve a `develop`.

**Todo cambio entra por PR**: `main` y `develop` exigen PR (también para administradores), no aceptan push directo, no permiten force-push ni borrado. Solo se mergea con **merge commit**: squash y rebase están deshabilitados, así `main` y `develop` conservan los commits convencionales que alimentan el cálculo de versión.

## Commits y versiones

Los mensajes siguen Conventional Commits, en inglés e imperativo (`feat: add ...`, `fix: ...`, `docs: ...`). Los tags siguen SemVer con prefijo `v`: `vMAJOR.MINOR.PATCH`. El número se calcula desde el último tag según los commits:

| Commit (header o footer) | Bump | Ejemplo desde `v0.2.1` |
| --- | --- | --- |
| `feat:`, `feat(scope):` | minor | `v0.3.0` |
| `fix:`, `perf:`, `hotfix:` | patch | `v0.2.2` |
| `tipo!:`, o footer `BREAKING CHANGE:` | major | `v1.0.0` |
| `docs:`, `chore:`, `style:`, `test:`, `ci:`, `refactor:`, `build:` | sin release | — |

Si hay varios commits, gana el bump más alto (major > minor > patch). En el primer release se parte de `0.0.0` (`feat` → `v0.1.0`).

Para ver el próximo tag sin crear nada:

```bash
node scripts/release-tag.mjs --dry-run
```

### Generar un major (`vX+1.0.0`)

1. **Automático**: marcá el cambio incompatible con `!` en el header (`feat!: cambiar la estructura de rutas`) o con un footer `BREAKING CHANGE: ...` en el cuerpo.
2. **Manual**: Actions → Release → *Run workflow* desde `main` con `version` = `1.0.0` (o `gh workflow run release.yml --ref main -f version=1.0.0`).

## Flujo de un release

Ejemplo con `v0.3.0`:

1. Integrar features en `develop` por PR (el CI corre en cada PR).
2. Abrir el PR de release `develop` → `main` (obligatorio; el título es libre, p. ej. `release: v0.3.0`).
3. Mergearlo con merge commit.
4. El merge actualiza `main` → corre el workflow `Release`: `node scripts/release-tag.mjs` lee los commits desde el último tag, calcula la versión, crea y pushea el tag y publica el GitHub Release con notas generadas.
5. Verificar: `gh run list --workflow Release --limit 1`, `gh release view vX.Y.Z`, `git fetch --tags`.
6. El workflow `Back-merge main into develop` solo abre un PR si `main` tiene cambios de contenido que `develop` no tiene; un merge de release puro no necesita sincronización.

## Sincronización automática `main` → `develop`

Cada push a `main` dispara `Back-merge main into develop`:

- Si `develop` ya contiene `main`: no hace nada.
- Si `main` y `develop` tienen el mismo contenido (merge de release normal): no hace nada.
- Si `main` tiene cambios de contenido que `develop` no tiene (típico de un hotfix): abre o reutiliza un PR `main` → `develop` titulado `chore: back-merge main into develop` para mergear con merge commit. No pushea directo porque `develop` exige PR. El PR creado por el bot no relanza CI por sí mismo (los eventos con `GITHUB_TOKEN` no disparan workflows); su contenido ya pasó por CI en el PR a `main`.

## Hotfix

Un hotfix siempre genera un patch (`vX.Y.Z` → `vX.Y.(Z+1)`):

1. `git checkout main && git pull && git checkout -b hotfix/<nombre>`.
2. Arreglar y commitear con `fix: ...` o `hotfix: ...`.
3. PR `hotfix/<nombre>` → `main` con merge commit. El workflow `Release` crea el patch.
4. Devolver el arreglo a `develop`: lo hace el back-merge; o a mano, `git checkout -b backport/<nombre> develop && git merge main` y PR a `develop`.

## CI

`.github/workflows/ci.yml` corre en cada push y PR:

```bash
npm ci           # instala desde package-lock.json
npm run build    # astro build → dist/
```

Si el build falla, el PR queda en rojo. El lockfile (`package-lock.json`) se commitea: el CI usa `npm ci`.

## Deploy (Cloudflare Workers Builds)

- **Cloudflare Workers Builds** conectado por Git al repo: build command `npm run build`, deploy command `npx wrangler deploy`.
- `wrangler.jsonc` define el Worker estático `tinku-web` con assets en `./dist`; viaja en el repo y es la fuente de verdad del deploy.
- Cada push a `main` (release) publica en producción en `https://emanuel.tinku.ar`.
- Las demás ramas pueden generar previews si el proyecto lo permite; `develop` es la cabeza del PR `develop → main`.
- No hay secretos en el repo: la configuración de cuenta y del proyecto vive en el dashboard.
- Chequeo local del deploy sin publicar: `npx wrangler deploy --dry-run`.

## Features y documentación (ODD)

- Cuando aplica, cada feature deja su documento en `docs/ODD/` con **Specs** (pedido textual y criterios), **Tasks** y **Log** (decisiones y evidencia: commits, verificaciones).
- Las decisiones de producto pendientes y la deuda técnica se anotan junto al documento de la feature o en el backlog que se defina.
- Al agregar una opción, comando o mensaje, se actualiza la documentación que lo describe ([README](../README.md), esta guía, [AGENTS.md](../AGENTS.md)).
