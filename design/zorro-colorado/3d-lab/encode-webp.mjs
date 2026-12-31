// T11: codifica los atlases máster (PNG, 2×) a WebP para el runtime.
// Los PNG de renders/atlas/ quedan como maestros de build; el motor carga los .webp.
//
// Uso: node design/zorro-colorado/3d-lab/encode-webp.mjs [--sit | --stand | --all]
// Requiere `cwebp` (libwebp) en el PATH (herramienta de desarrollo; no es dependencia npm).
// Parámetros elegidos por medición (ver docs/ODD): q 82 + sharp_yuv + af + m 6
// conserva el alfa sin pérdida y deja los dos atlases en ~1.04 MB (antes 3.44 MB).

import { statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ATLAS = join(HERE, 'renders', 'atlas');

export const WEBP_CFG = ['-q', '82', '-m', '6', '-sharp_yuv', '-af', '-alpha_q', '100', '-metadata', 'none'];
export const WEBP_POSES = {
  sit: { png: 'fox-atlas.png', webp: 'fox-atlas.webp' },
  stand: { png: 'fox-atlas-stand.png', webp: 'fox-atlas-stand.webp' },
};
export const PRESUPUESTO_BYTES = 1.2 * 1000 * 1000; // presupuesto de los dos atlases juntos

export function codificar(pose) {
  const def = WEBP_POSES[pose];
  const src = join(ATLAS, def.png), dst = join(ATLAS, def.webp);
  execFileSync('cwebp', ['-quiet', ...WEBP_CFG, src, '-o', dst]);
  return { pose, src, dst, bytesPng: statSync(src).size, bytesWebp: statSync(dst).size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv.includes('--stand') ? 'stand' : process.argv.includes('--all') ? 'all' : 'sit';
  const poses = arg === 'all' ? Object.keys(WEBP_POSES) : [arg];
  for (const pose of poses) {
    const r = codificar(pose);
    console.log(`[${pose}] ${r.dst.replace(HERE + '/', '')}: ${r.bytesWebp} B (${(r.bytesWebp / 1024).toFixed(1)} KB) — PNG máster ${r.bytesPng} B → ${(100 - (100 * r.bytesWebp) / r.bytesPng).toFixed(1)}% menos`);
  }
  if (poses.length > 1) {
    const suma = Object.values(WEBP_POSES).reduce((s, d) => s + (existsSync(join(ATLAS, d.webp)) ? statSync(join(ATLAS, d.webp)).size : 0), 0);
    console.log(`total webp de los dos atlases: ${suma} B (${(suma / 1024).toFixed(1)} KB) · presupuesto ${PRESUPUESTO_BYTES} B → ${suma <= PRESUPUESTO_BYTES ? 'OK' : 'EXCEDIDO'}`);
    if (suma > PRESUPUESTO_BYTES) process.exitCode = 1;
  }
}
