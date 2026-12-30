// Hornea el atlas de 40 vistas (giro en yaw) del zorro para el rig tipo collie (T4).
//
// Matemática de cámara/lookup: la MISMA que el shader del collie (ver
// .lab/collie/vendor/collie.js, sólo como referencia de la técnica):
//   t = -k * 2π/40
//   X = q.x*cos t + q.z*sin t      (horizontal en pantalla)
//   Z = -q.x*sin t + q.z*cos t     (profundidad, + hacia la cámara)
//   Y = q.y*cos 8° - Z*sin 8°      (vertical en pantalla, cámara elevada 8°)
//   u = (X + 420)/840 * frameW ;  v = (380 - Y)/712 * frameH
//   frame k vive en la grilla 8×5 en (mod(k,8), floor(k/8))
// La cámara es ortográfica. Cada frame se renderiza con la iluminación fija a
// la cámara (las luces de render.mjs expresadas en el espacio de la vista),
// así todos los yaw se leen como la foto de referencia.
//
// Fondo transparente (RGBA recta: RGB = color, A = cobertura), sin sombra.
// Salidas: renders/atlas/fox-atlas.png (8×5 RGBA, frames 720×610 → 5760×3050),
// renders/atlas/strip.png (8 yaws de verificación a 1× → 1440×610) y
// fox-atlas.json (metadatos + landmarks en q, incluida la mandíbula/boca).
//
// Uso: node design/zorro-colorado/3d-lab/bake-atlas.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOX } from './fox-mesh.mjs';
import { Q_SCALE, Q_Y_OFFSET } from './build-proxy.mjs';
import {
  sub, dot, cross, norm, clamp01, srgbToLin, linToSrgb, encodePNG, faceJitter,
  CREASES, KEY_DIR, FILL_DIR, BOUNCE_DIR, KEY_TINT, FILL_TINT, AMB_TINT, BOUNCE_TINT,
  AMB, KEY, FILL, BOUNCE,
} from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ATLAS_DIR = join(HERE, 'renders', 'atlas');

export const FRAME_W = 720;   // 2× (T8/S8): frames 720×610
// eslint-disable-next-line
export const FRAME_H = 610;
export const COLS = 8;
export const ROWS = 5;
export const YAW_COUNT = 40;
export const YAW_STEP_DEG = 360 / YAW_COUNT; // 9
export const ELEV_DEG = 8;
export const WINDOW = { xMin: -420, xMax: 420, yTop: 380, ySpan: 712 };
export const SS = 3;
export const CREASE_W = 1.5;     // px de supersampling: mismo ancho de pluma en mundo (2× respecto de 360×305)
export const CREASE_DARK = 0.82;
export const CREASE_Z_TOL = 6;   // tolerancia de profundidad (unidades q)

const ELEV_RAD = (ELEV_DEG * Math.PI) / 180;
const YAW_STEP_RAD = (2 * Math.PI) / YAW_COUNT;

export const qOfWorld = (w) => [w[0] * Q_SCALE, w[1] * Q_SCALE + Q_Y_OFFSET, w[2] * Q_SCALE];

// Transformación rígida q -> espacio de vista (idéntica al lookup del shader).
export function toView(k) {
  const t = -k * YAW_STEP_RAD;
  const ct = Math.cos(t), st = Math.sin(t);
  const ce = Math.cos(ELEV_RAD), se = Math.sin(ELEV_RAD);
  // filas: X=(ct,0,st)  Y=(st*se,ce,-ct*se)  Z=(-st,0,ct)
  return (q) => [
    q[0] * ct + q[2] * st,
    q[0] * st * se + q[1] * ce - q[2] * ct * se,
    -q[0] * st + q[2] * ct,
  ];
}

// Proyección vista -> píxeles del frame (u a la derecha, v hacia abajo).
export const screenU = (X) => ((X - WINDOW.xMin) / (WINDOW.xMax - WINDOW.xMin)) * FRAME_W;
export const screenV = (Y) => ((WINDOW.yTop - Y) / WINDOW.ySpan) * FRAME_H;

const QV = FOX.vertices.map((p) => qOfWorld(p));
const MATS_LIN = Object.fromEntries(
  Object.entries(FOX.materials).map(([k, v]) => [k, srgbToLin(v)]),
);

// Renderiza un frame (k) y devuelve { rgba: Uint8Array(FRAME_W*FRAME_H*4), alpha: Uint8Array, coverage }.
export function renderFrame(k) {
  const sw = FRAME_W * SS, sh = FRAME_H * SS;
  const color = new Float32Array(sw * sh * 3);
  const covered = new Uint8Array(sw * sh);
  const depth = new Float32Array(sw * sh).fill(-Infinity);
  const view = toView(k);
  const qv = QV.map(view);
  const toS = (p) => [screenU(p[0]) * SS, screenV(p[1]) * SS, p[2]];

  const front = new Uint8Array(FOX.triangles.length);
  FOX.triangles.forEach((tri, fi) => {
    const p0 = qv[tri.a], p1 = qv[tri.b], p2 = qv[tri.c];
    const n = norm(cross(sub(p1, p0), sub(p2, p0)));
    if (n[2] <= 0) return; // backface (cámara ortográfica en +Z)
    front[fi] = 1;
    const s0 = toS(p0), s1 = toS(p1), s2 = toS(p2);
    const area = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
    if (Math.abs(area) < 1e-7) return;
    const minx = Math.max(0, Math.floor(Math.min(s0[0], s1[0], s2[0])));
    const maxx = Math.min(sw - 1, Math.ceil(Math.max(s0[0], s1[0], s2[0])));
    const miny = Math.max(0, Math.floor(Math.min(s0[1], s1[1], s2[1])));
    const maxy = Math.min(sh - 1, Math.ceil(Math.max(s0[1], s1[1], s2[1])));

    const base = MATS_LIN[tri.mat];
    const d1 = Math.max(0, dot(n, KEY_DIR));
    const d2 = Math.max(0, dot(n, FILL_DIR));
    const db = Math.max(0, dot(n, BOUNCE_DIR));
    const jit = faceJitter(fi);
    const srgb = linToSrgb([0, 1, 2].map((ch) => clamp01(
      base[ch] * (AMB * AMB_TINT[ch] + KEY * d1 * KEY_TINT[ch] + FILL * d2 * FILL_TINT[ch] + BOUNCE * db * BOUNCE_TINT[ch]) * jit,
    )));

    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const b0 = ((s1[0] - px) * (s2[1] - py) - (s2[0] - px) * (s1[1] - py)) / area;
        const b1 = ((s2[0] - px) * (s0[1] - py) - (s0[0] - px) * (s2[1] - py)) / area;
        const b2 = 1 - b0 - b1;
        if (b0 < 0 || b1 < 0 || b2 < 0) continue;
        const z = b0 * s0[2] + b1 * s1[2] + b2 * s2[2];
        const idx = y * sw + x;
        if (z <= depth[idx]) continue;
        depth[idx] = z;
        covered[idx] = 1;
        const o = idx * 3;
        color[o] = srgb[0]; color[o + 1] = srgb[1]; color[o + 2] = srgb[2];
      }
    }
  });

  // pliegues de papel (misma pasada que render.mjs, en profundidad Z de la vista)
  for (const e of CREASES) {
    if (!front[e.t0] && !front[e.t1]) continue;
    const A = qv[e.a], B = qv[e.b];
    const x0 = screenU(A[0]) * SS, y0 = screenV(A[1]) * SS;
    const x1 = screenU(B[0]) * SS, y1 = screenV(B[1]) * SS;
    const dx = x1 - x0, dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-9) continue;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1) - CREASE_W));
    const maxx = Math.min(sw - 1, Math.ceil(Math.max(x0, x1) + CREASE_W));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1) - CREASE_W));
    const maxy = Math.min(sh - 1, Math.ceil(Math.max(y0, y1) + CREASE_W));
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = ((px - x0) * dx + (py - y0) * dy) / len2;
        if (t < 0 || t > 1) continue;
        const cx = x0 + t * dx, cy = y0 + t * dy;
        if (Math.hypot(px - cx, py - cy) > CREASE_W) continue;
        const idx = y * sw + x;
        if (depth[idx] === -Infinity) continue;
        const zl = (1 - t) * A[2] + t * B[2];
        if (Math.abs(depth[idx] - zl) > CREASE_Z_TOL) continue;
        const o = idx * 3;
        color[o] *= CREASE_DARK; color[o + 1] *= CREASE_DARK; color[o + 2] *= CREASE_DARK;
      }
    }
  }

  // downsample box SS×SS -> frame RGBA recta
  const rgba = new Uint8Array(FRAME_W * FRAME_H * 4);
  const alpha = new Uint8Array(FRAME_W * FRAME_H);
  const inv = 1 / (SS * SS);
  let coverage = 0;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      let r = 0, g = 0, b = 0, cnt = 0;
      for (let dy = 0; dy < SS; dy++) {
        const row = ((y * SS + dy) * sw + x * SS) * 3;
        for (let dx = 0; dx < SS; dx++) {
          const o = row + dx * 3;
          r += color[o]; g += color[o + 1]; b += color[o + 2];
          if (covered[o / 3]) cnt++;
        }
      }
      const o = (y * FRAME_W + x) * 4;
      if (cnt > 0) {
        rgba[o] = Math.round(clamp01(r / cnt) * 255);
        rgba[o + 1] = Math.round(clamp01(g / cnt) * 255);
        rgba[o + 2] = Math.round(clamp01(b / cnt) * 255);
      }
      rgba[o + 3] = Math.round(cnt * inv * 255);
      alpha[y * FRAME_W + x] = cnt * inv >= 0.5 ? 1 : 0;
      if (alpha[y * FRAME_W + x]) coverage++;
    }
  }
  return { rgba, alpha, coverage };
}

// ------------------------------------------------------------------ atlas
function packAtlas(frames) {
  const aw = COLS * FRAME_W, ah = ROWS * FRAME_H;
  const out = new Uint8Array(aw * ah * 4);
  for (let k = 0; k < frames.length; k++) {
    const cx = (k % COLS) * FRAME_W;
    const cy = Math.floor(k / COLS) * FRAME_H;
    const src = frames[k].rgba;
    for (let y = 0; y < FRAME_H; y++) {
      const s = y * FRAME_W * 4;
      const d = ((cy + y) * aw + cx) * 4;
      out.set(src.subarray(s, s + FRAME_W * 4), d);
    }
  }
  return { rgba: out, w: aw, h: ah };
}

// Hoja de verificación: 8 yaws (0,45,...,315) en 4×2 sobre fondo papel,
// con cada frame reducido 2× (de 720×610 a 360×305) para que la hoja mida
// 1440×610 como antes.
function halfFrame(rgba) {
  const w = FRAME_W >> 1, h = FRAME_H >> 1;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const o = ((y * 2 + dy) * FRAME_W + x * 2 + dx) * 4;
          const al = rgba[o + 3];
          r += rgba[o] * al; g += rgba[o + 1] * al; b += rgba[o + 2] * al; a += al;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) {
        out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round(a / 4);
    }
  }
  return { w, h, rgba: out };
}
function makeStrip(frames) {
  const ks = [0, 5, 10, 15, 20, 25, 30, 35];
  const cols = 4, rows = 2;
  const fw = FRAME_W >> 1, fh = FRAME_H >> 1;
  const w = cols * fw, h = rows * fh;
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const ty = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      rgb[i] = Math.round((0.895 + (0.815 - 0.895) * ty) * 255);
      rgb[i + 1] = Math.round((0.765 + (0.665 - 0.765) * ty) * 255);
      rgb[i + 2] = Math.round((0.605 + (0.495 - 0.605) * ty) * 255);
    }
  }
  ks.forEach((k, n) => {
    const small = halfFrame(frames[k].rgba);
    const ox = (n % cols) * fw;
    const oy = Math.floor(n / cols) * fh;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const s = (y * fw + x) * 4;
        const a = small.rgba[s + 3] / 255;
        const d = ((oy + y) * w + ox + x) * 3;
        for (let c = 0; c < 3; c++) rgb[d + c] = Math.round(small.rgba[s + c] * a + rgb[d + c] * (1 - a));
      }
    }
  });
  return { rgb, w, h };
}

// --------------------------------------------------- metadatos y landmarks
function partBounds(partNames) {
  const v = FOX.vertices;
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const t of FOX.triangles) {
    if (!partNames.includes(t.part)) continue;
    for (const vi of [t.a, t.b, t.c]) {
      const p = v[vi];
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
    }
  }
  return { worldMin: mn.map(round3), worldMax: mx.map(round3), qMin: qOfWorld(mn).map(round3), qMax: qOfWorld(mx).map(round3) };
}
function partCentroid(partNames) {
  const v = FOX.vertices;
  const s = [0, 0, 0];
  let n = 0;
  for (const t of FOX.triangles) {
    if (!partNames.includes(t.part)) continue;
    for (const vi of [t.a, t.b, t.c]) { s[0] += v[vi][0]; s[1] += v[vi][1]; s[2] += v[vi][2]; n++; }
  }
  const w = [s[0] / n, s[1] / n, s[2] / n];
  return { world: w.map(round3), q: qOfWorld(w).map(round3) };
}
function round3(v) { return Math.round(v * 1000) / 1000; }

function buildMeta(frames, atlas) {
  const partNames = Object.keys(FOX.parts);
  const partsQ = {};
  for (const name of partNames) partsQ[name] = partBounds([name]);
  const regions = {
    note: 'Coordenadas en espacio q (= world*440 + [0,-265.98,0]). Para el shader de gestos tipo collie: usar q para las regiones (cabeza, orejas, patas, cola) tal cual.',
    groundY: qOfWorld([0, 0, 0])[1],
    topEarTipY: round3(qOfWorld([0, 1.318, 0])[1]),
    neckY: round3(qOfWorld([0, 0.67, 0])[1]),
    head: { ...partBounds(['head', 'nose', 'eye-left', 'eye-right', 'ear-left', 'ear-right', 'mouth', 'jaw', 'tongue']) },
    jaw: {
      hingeWorld: FOX.jaw.hingeWorld,
      hingeQ: [0, round3((FOX.jaw.hingeWorld[1] - 0.6045) * Q_SCALE), round3(FOX.jaw.hingeWorld[2] * Q_SCALE)],
      lipYWorld: FOX.jaw.lipY,
      lipYQ: round3((FOX.jaw.lipY - 0.6045) * Q_SCALE),
      maxAngleRad: FOX.jaw.maxAngleRad,
      parts: FOX.jaw.parts,
      bounds: partBounds(['jaw']),
      mouthBounds: partBounds(['mouth', 'tongue']),
      mouthBandQ: { xAbs: 80, yMin: 58, yMax: 74, zMin: 80, note: 'franja en q (sobre la costura de caras con peso jaw mixto) que pinta el interior de la boca cuando bosteza > 0' },
    },
    headCenter: partCentroid(['head']),
    earLineY: { baseY: round3(qOfWorld([0, 0.93, 0])[1]), topY: round3(qOfWorld([0, 1.07, 0])[1]), tipY: round3(qOfWorld([0, 1.318, 0])[1]) },
    ears: { left: partBounds(['ear-left']), right: partBounds(['ear-right']) },
    eyes: { left: partCentroid(['eye-left']), right: partCentroid(['eye-right']) },
    nose: { center: partCentroid(['nose']), bounds: partBounds(['nose']) },
    frontLegs: { left: partBounds(['leg-left']), right: partBounds(['leg-right']) },
    tail: {
      note: 'cola continua (tubo hexagonal): raíz fina en el lomo bajo que crece rodeando la cadera hasta la punta bushy blanca al lado de la pata delantera',
      pathWorld: FOX.tail.pathWorld,
      pathQ: FOX.tail.pathWorld.map((w) => qOfWorld(w).map(round3)),
      radiiWorld: FOX.tail.radiiWorld,
      radiiQ: FOX.tail.radiiWorld.map((r) => round3(r * Q_SCALE)),
      tipWorld: FOX.tail.tipWorld,
      tipQ: qOfWorld(FOX.tail.tipWorld).map(round3),
      bushyCenterWorld: FOX.tail.bushyCenterWorld,
      bushyCenterQ: qOfWorld(FOX.tail.bushyCenterWorld).map(round3),
      bushyRadiusQ: round3(FOX.tail.bushyRadiusWorld * Q_SCALE),
      bounds: partBounds(['tail']),
    },
    body: partBounds(['body']),
    bib: partBounds(['bib']),
    partsQ,
  };
  return {
    format: 'fox-atlas v1',
    atlas: 'renders/atlas/fox-atlas.png',
    strip: 'renders/atlas/strip.png',
    frame: { w: FRAME_W, h: FRAME_H },
    grid: { cols: COLS, rows: ROWS },
    yawCount: YAW_COUNT,
    yawStepDeg: YAW_STEP_DEG,
    yawIndex: 'frame k = cámara a azimut +9k° (0 = frente, 5 = 45°, 10 = 90° perfil, 20 = 180° espalda, 30 = 270°); coincide con el signo de giro del collie (t = -k*2π/40)',
    atlasSize: [atlas.w, atlas.h],
    rgba: 'PNG RGBA recta (no premultiplicada): RGB = color papercraft, A = cobertura. Usar A >= 0.5 como máscara de silueta (no hay canal de índice como en el collie)',
    elevationDeg: ELEV_DEG,
    camera: {
      kind: 'orthographic',
      formula: 't = -k*2π/40; X = q.x*cos t + q.z*sin t; Z = -q.x*sin t + q.z*cos t; Y = q.y*cos(8°) - Z*sin(8°)',
      uvPx: 'u = (X + 420)/840 * frameW ; v = (380 - Y)/712 * frameH  (v hacia abajo, origen del frame arriba-izquierda)',
      frameCell: 'cx = mod(k, 8) * frameW ; cy = floor(k / 8) * frameH',
      atlasUv: 'atlasUV = (cx + u) / atlasW ; (cy + v) / atlasH  (con NEAREST, como el collie)',
      note: 'el mismo signo de giro que el shader del collie: con giro=0 el fragment shader muestrea k=0 (frente)',
    },
    window: WINDOW,
    qMapping: {
      scale: Q_SCALE,
      yOffsetQ: Q_Y_OFFSET,
      formula: 'q = p * 440',
      pToWorld: 'world = p + [0, 0.6045, 0]   (p es el atributo `p` de la malla proxy)',
      worldToQ: 'q = world * 440 + [0, -265.98, 0]',
      worldToP: 'p = world - [0, 0.6045, 0]',
      reason: 'el zorro mide 1.318 de alto (580 en q): el corrimiento vertical lo centra en la ventana de 712 (y ∈ [-332, 380]) del lookup',
    },
    proxy: { bin: 'fox-proxy-mesh.bin', meta: 'fox-proxy-mesh.json', note: 'misma convención: q = p * 440' },
    source: {
      mesh: 'fox-mesh.mjs',
      vertices: FOX.stats.vertices,
      triangles: FOX.stats.triangles,
      supersampling: SS,
      crease: { widthSsPx: CREASE_W, darken: CREASE_DARK, thresholdDeg: 16 },
      lighting: 'cámara-relativa: luces de render.mjs (KEY/FILL/BOUNCE) rotadas con la vista en cada frame',
    },
    frames: frames.map((f, k) => ({ k, yawDeg: k * YAW_STEP_DEG, coveragePx: f.coverage })),
    regions,
  };
}

// ------------------------------------------------------------------- main
export function bake({ write = true } = {}) {
  const t0 = Date.now();
  const frames = [];
  for (let k = 0; k < YAW_COUNT; k++) frames.push(renderFrame(k));
  const tFrames = Date.now() - t0;
  const atlas = packAtlas(frames);
  const png = encodePNG(atlas.w, atlas.h, atlas.rgba, 4);
  const strip = makeStrip(frames);
  const stripPng = encodePNG(strip.w, strip.h, strip.rgb, 3);
  const meta = buildMeta(frames, atlas);
  if (write) {
    mkdirSync(ATLAS_DIR, { recursive: true });
    writeFileSync(join(ATLAS_DIR, 'fox-atlas.png'), png);
    writeFileSync(join(ATLAS_DIR, 'strip.png'), stripPng);
    writeFileSync(join(HERE, 'fox-atlas.json'), JSON.stringify(meta, null, 2) + '\n');
  }
  return { frames, atlas, png, strip, stripPng, meta, timings: { framesMs: tFrames, totalMs: Date.now() - t0 } };
}

export const CREASE_Z = CREASE_Z_TOL;

function main() {
  const r = bake();
  const sizes = r.frames.map((f) => f.coverage);
  console.log(`frames: ${r.frames.length} de ${FRAME_W}x${FRAME_H} en ${r.timings.framesMs} ms (${(r.timings.framesMs / r.frames.length).toFixed(1)} ms/frame)`);
  console.log(`atlas: ${r.atlas.w}x${r.atlas.h} RGBA, ${(r.png.length / 1024).toFixed(1)} KB -> renders/atlas/fox-atlas.png`);
  console.log(`strip: ${r.strip.w}x${r.strip.h} RGB, ${(r.stripPng.length / 1024).toFixed(1)} KB -> renders/atlas/strip.png`);
  console.log(`cobertura de silueta por frame (px): min ${Math.min(...sizes)} max ${Math.max(...sizes)}`);
  console.log(`json: fox-atlas.json`);
  console.log(`total ${r.timings.totalMs} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
