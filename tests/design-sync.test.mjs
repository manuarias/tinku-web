import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDesignSync } from '../scripts/design-sync.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('design/system.md está sincronizado con src/styles/global.css', () => {
  const { ok, problems } = checkDesignSync();
  assert.equal(ok, true, problems.join('\n'));
});

test('checkDesignSync detecta tokens y clases desincronizados en una copia temporal', (t) => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'design-sync-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));

  mkdirSync(path.join(tmp, 'src/styles'), { recursive: true });
  mkdirSync(path.join(tmp, 'design'), { recursive: true });
  copyFileSync(
    path.join(ROOT, 'src/styles/global.css'),
    path.join(tmp, 'src/styles/global.css'),
  );
  copyFileSync(path.join(ROOT, 'design/system.md'), path.join(tmp, 'design/system.md'));

  const synced = checkDesignSync({ root: tmp });
  assert.equal(synced.ok, true, `la copia inicial debe estar sincronizada:\n${synced.problems.join('\n')}`);

  const cssPath = path.join(tmp, 'src/styles/global.css');
  const css = readFileSync(cssPath, 'utf8');
  assert.match(css, /--bg:#0d0e10/, 'el CSS de prueba debe declarar --bg:#0d0e10');
  writeFileSync(cssPath, css.replace('--bg:#0d0e10', '--bg:#111111'));

  const changedToken = checkDesignSync({ root: tmp });
  assert.equal(changedToken.ok, false);
  assert.ok(
    changedToken.problems.some((problem) => problem.includes('--bg')),
    `se esperaba un problema que nombre --bg:\n${changedToken.problems.join('\n')}`,
  );

  const docPath = path.join(tmp, 'design/system.md');
  const doc = readFileSync(docPath, 'utf8');
  writeFileSync(docPath, `${doc}\n\nClase inventada: \`.clase-que-no-existe\`.\n`);

  const missingClass = checkDesignSync({ root: tmp });
  assert.equal(missingClass.ok, false);
  assert.ok(
    missingClass.problems.some((problem) => problem.includes('clase-que-no-existe')),
    `se esperaba un problema que nombre .clase-que-no-existe:\n${missingClass.problems.join('\n')}`,
  );
});
