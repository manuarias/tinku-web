// Vistas estáticas de la malla PARADA en 4 patas (compuerta T9 / S9), con el
// mismo rasterizador de render.mjs (misma luz, pliegues, fondo y sombra).
// No toca la tubería sentada: `node render.mjs` sigue regenerando las 4 vistas
// sentadas + hoja.
//
// Uso: node design/zorro-colorado/3d-lab/render-stand.mjs
// Salidas: renders/stand/{front,three-quarter,side,back,sheet}.png

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOX } from './fox-mesh-stand.mjs';
import {
  prepMesh, renderView, makeBackground, makeShadowMask, applyShadow,
  encodePNG, contactSheet, W, H,
} from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, 'renders', 'stand');

// Cámara: el zorro parado es largo (hocico→cola ~1.88) y más bajo que el
// sentado; cada vista elige su distancia para encuadrarlo bien.
const CAM = { pitch: 10, target: [0, 0.56, -0.08], fov: 21 };
const VIEWS = [
  { name: 'front', yaw: 0, dist: 5.0 },
  { name: 'three-quarter', yaw: 35, dist: 5.4 },
  { name: 'side', yaw: 90, dist: 6.6 },
  { name: 'back', yaw: 180, dist: 5.4 },
];

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();
  const prep = prepMesh(FOX);
  const bg = makeBackground();
  applyShadow(bg, makeShadowMask(FOX, { ...CAM, dist: VIEWS[0].dist }));

  const rendered = [];
  for (const v of VIEWS) {
    const t = Date.now();
    const cam = { ...CAM, dist: v.dist };
    const { rgb, drawn } = renderView(FOX, prep, v.yaw, bg, cam);
    const png = encodePNG(W, H, rgb);
    writeFileSync(join(OUT_DIR, `${v.name}.png`), png);
    rendered.push({ name: v.name, rgb });
    console.log(`${v.name.padEnd(14)} yaw=${String(v.yaw).padStart(4)} dist=${v.dist}  ${drawn}/${FOX.triangles.length} tris  ${(png.length / 1024).toFixed(1)} KB  ${Date.now() - t} ms`);
  }
  const sheet = contactSheet(rendered);
  const sheetPng = encodePNG(sheet.w, sheet.h, sheet.rgb);
  writeFileSync(join(OUT_DIR, 'sheet.png'), sheetPng);
  console.log(`sheet          ${sheet.w}x${sheet.h}  ${(sheetPng.length / 1024).toFixed(1)} KB`);
  console.log(`\nmalla parada: ${FOX.stats.vertices} vértices, ${FOX.stats.triangles} triángulos, ${FOX.stats.parts} piezas`);
  console.log(`salida: ${OUT_DIR}`);
  console.log(`total: ${Date.now() - t0} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
