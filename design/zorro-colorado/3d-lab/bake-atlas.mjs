// Hornea el atlas de 40 vistas (giro en yaw) de un zorro para el rig tipo collie.
// Sirve para las dos poses: sentado (fox-mesh.mjs) y parado (fox-mesh-stand.mjs),
// cada una con su propio qMapping/encuadre y su propio bloque `rig` (pivotes en
// espacio q que consume fox-engine.js).
//
// Matemática de cámara/lookup (la misma para las dos poses; ver
// .lab/collie/vendor/collie.js como referencia de la técnica):
//   t = -k * 2π/40
//   X = q.x*cos t + q.z*sin t      (horizontal en pantalla)
//   Z = -q.x*sin t + q.z*cos t     (profundidad, + hacia la cámara)
//   Y = q.y*cos 8° - Z*sin 8°      (vertical en pantalla, cámara elevada 8°)
//   u = (X + 420)/840 * frameW ;  v = (380 - Y)/712 * frameH
//   frame k vive en la grilla 8×5 en (mod(k,8), floor(k/8))
// La cámara es ortográfica. Cada frame se renderiza con la iluminación fija a
// la cámara (las luces de render.mjs expresadas en el espacio de la vista).
//
// qMapping por pose:  q = (world - offset) * qScale
//   sentado: scale 440, offset [0, 0.6045, 0]
//   parado:  scale 430, offset [0, 0.618558, -0.1495]  (centra el largo en z y
//            alinea las patas con las del sentado: world y=0 → q.y -265.98)
//
// Fondo transparente (RGBA recta: RGB = color, A = cobertura), sin sombra.
// Salidas sentado: renders/atlas/fox-atlas.png, renders/atlas/strip.png,
//   fox-atlas.json.  Salidas parado: renders/atlas/fox-atlas-stand.png,
//   renders/atlas/strip-stand.png, fox-atlas-stand.json.
//
// Uso: node design/zorro-colorado/3d-lab/bake-atlas.mjs [--stand | --all]

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FOX as FOX_SIT } from './fox-mesh.mjs';
import { FOX as FOX_STAND } from './fox-mesh-stand.mjs';
import {
  sub, dot, cross, norm, clamp01, srgbToLin, linToSrgb, encodePNG, faceJitter, prepMesh,
  KEY_DIR, FILL_DIR, BOUNCE_DIR, KEY_TINT, FILL_TINT, AMB_TINT, BOUNCE_TINT,
  AMB, KEY, FILL, BOUNCE,
} from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ATLAS_DIR = join(HERE, 'renders', 'atlas');

export const FRAME_W = 720;   // 2× (T8/S8): frames 720×610
export const FRAME_H = 610;
export const COLS = 8;
export const ROWS = 5;
export const YAW_COUNT = 40;
export const YAW_STEP_DEG = 360 / YAW_COUNT; // 9
export const ELEV_DEG = 8;
export const WINDOW = { xMin: -420, xMax: 420, yTop: 380, ySpan: 712 };
export const SS = 3;
export const CREASE_W = 1.5;     // px de supersampling: mismo ancho de pluma en mundo
export const CREASE_DARK = 0.82;
export const CREASE_Z_TOL = 6;   // tolerancia de profundidad (unidades q)

const ELEV_RAD = (ELEV_DEG * Math.PI) / 180;
const YAW_STEP_RAD = (2 * Math.PI) / YAW_COUNT;

// Anclas en mundo de los pivotes del rig (se convierten a q con el qMapping de
// cada pose). Los valores sentado reproducen las constantes que ya usaba el
// shader; los parado salen de la geometría de la malla parada.
const RIG_WORLD = {
  sit: {
    headPivot: [0, 0.6727, 0.0227],
    earPivot: [0.1364, 0.9954],
    paw: { pivot: [0.184, 0.170], falloffY: [0.139, 0.263], rotRad: 0.5, dx: 85, dy: 35, sideDx: -6 },
    shakePivotY: 0.2864,
    tailWave: { axis: [1, 1], k: 0.016 },
    breath: { torsoUp: [0.0364, 0.4682], front: [-0.0909, 0.1364], liftTorso: 3.0, liftHead: 1.2, pushTorso: 2.5 },
  },
  stand: {
    headPivot: [0, 0.58, 0.20],
    earPivot: [0.155, 1.048],
    paw: { pivot: [0.09, 0.21], falloffY: [0.17, 0.28], rotRad: 0.55, dx: 55, dy: 26, sideDx: -4 },
    shakePivotY: 0.50,
    tailWave: { axis: [0, -1], k: 0.016 },
    breath: { torsoUp: [0.30, 0.62], front: [0.20, 0.40], liftTorso: 3.0, liftHead: 1.2, pushTorso: 2.5 },
  },
};

// Definición de cada pose (malla, qMapping, encuadre y archivos de salida).
export const POSES = {
  sit: {
    name: 'sit',
    mesh: FOX_SIT,
    meshFile: 'fox-mesh.mjs',
    qScale: 440,
    offset: [0, 0.6045, 0],
    frameW: FRAME_W,
    frameH: FRAME_H,
    atlasFile: 'renders/atlas/fox-atlas.png',
    stripFile: 'renders/atlas/strip.png',
    jsonFile: 'fox-atlas.json',
    proxyBin: 'fox-proxy-mesh.bin',
    proxyMeta: 'fox-proxy-mesh.json',
    reason: 'el zorro mide 1.318 de alto (580 en q): el corrimiento vertical lo centra en la ventana de 712 (y ∈ [-332, 380]) del lookup',
  },
  stand: {
    name: 'stand',
    mesh: FOX_STAND,
    meshFile: 'fox-mesh-stand.mjs',
    qScale: 430,
    offset: [0, 0.618558, -0.1495],
    frameW: FRAME_W,
    frameH: FRAME_H,
    atlasFile: 'renders/atlas/fox-atlas-stand.png',
    stripFile: 'renders/atlas/strip-stand.png',
    jsonFile: 'fox-atlas-stand.json',
    proxyBin: 'fox-proxy-mesh-stand.bin',
    proxyMeta: 'fox-proxy-mesh-stand.json',
    reason: 'zorro parado 0.77×1.30×1.82: escala 430 y corrimiento z +0.1495 centran el largo (radio máx. 392 q < 420, margen 28 q en yaw 90/270) y el corrimiento y alinea las patas con el sentado (world y=0 → q.y -265.98)',
  },
};

function round3(v) { return Math.round(v * 1000) / 1000; }

// ------------------------------------------------------------------ pose
export function makePose(def) {
  const { mesh, qScale, offset, frameW, frameH } = def;
  const qOfWorld = (w) => [
    (w[0] - offset[0]) * qScale,
    (w[1] - offset[1]) * qScale,
    (w[2] - offset[2]) * qScale,
  ];
  const prep = prepMesh(mesh);

  const toView = (k) => {
    const t = -k * YAW_STEP_RAD;
    const ct = Math.cos(t), st = Math.sin(t);
    const ce = Math.cos(ELEV_RAD), se = Math.sin(ELEV_RAD);
    return (q) => [
      q[0] * ct + q[2] * st,
      q[0] * st * se + q[1] * ce - q[2] * ct * se,
      -q[0] * st + q[2] * ct,
    ];
  };
  const screenU = (X) => ((X - WINDOW.xMin) / (WINDOW.xMax - WINDOW.xMin)) * frameW;
  const screenV = (Y) => ((Y - WINDOW.yTop) / -WINDOW.ySpan) * frameH;

  const QV = mesh.vertices.map((p) => qOfWorld(p));
  const MATS_LIN = Object.fromEntries(
    Object.entries(mesh.materials).map(([k, v]) => [k, srgbToLin(v)]),
  );

  // Renderiza un frame (k) → { rgba, alpha, coverage }.
  function renderFrame(k) {
    const sw = frameW * SS, sh = frameH * SS;
    const color = new Float32Array(sw * sh * 3);
    const covered = new Uint8Array(sw * sh);
    const depth = new Float32Array(sw * sh).fill(-Infinity);
    const view = toView(k);
    const qv = QV.map(view);
    const toS = (p) => [screenU(p[0]) * SS, screenV(p[1]) * SS, p[2]];

    const front = new Uint8Array(mesh.triangles.length);
    mesh.triangles.forEach((tri, fi) => {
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
    for (const e of prep.creases) {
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
    const rgba = new Uint8Array(frameW * frameH * 4);
    const alpha = new Uint8Array(frameW * frameH);
    const inv = 1 / (SS * SS);
    let coverage = 0;
    for (let y = 0; y < frameH; y++) {
      for (let x = 0; x < frameW; x++) {
        let r = 0, g = 0, b = 0, cnt = 0;
        for (let dy = 0; dy < SS; dy++) {
          const row = ((y * SS + dy) * sw + x * SS) * 3;
          for (let dx = 0; dx < SS; dx++) {
            const o = row + dx * 3;
            r += color[o]; g += color[o + 1]; b += color[o + 2];
            if (covered[o / 3]) cnt++;
          }
        }
        const o = (y * frameW + x) * 4;
        if (cnt > 0) {
          rgba[o] = Math.round(clamp01(r / cnt) * 255);
          rgba[o + 1] = Math.round(clamp01(g / cnt) * 255);
          rgba[o + 2] = Math.round(clamp01(b / cnt) * 255);
        }
        rgba[o + 3] = Math.round(cnt * inv * 255);
        alpha[y * frameW + x] = cnt * inv >= 0.5 ? 1 : 0;
        if (alpha[y * frameW + x]) coverage++;
      }
    }
    return { rgba, alpha, coverage };
  }

  // ---------------------------------------------------------------- atlas
  function packAtlas(frames) {
    const aw = COLS * frameW, ah = ROWS * frameH;
    const out = new Uint8Array(aw * ah * 4);
    for (let k = 0; k < frames.length; k++) {
      const cx = (k % COLS) * frameW;
      const cy = Math.floor(k / COLS) * frameH;
      const src = frames[k].rgba;
      for (let y = 0; y < frameH; y++) {
        const s = y * frameW * 4;
        const d = ((cy + y) * aw + cx) * 4;
        out.set(src.subarray(s, s + frameW * 4), d);
      }
    }
    return { rgba: out, w: aw, h: ah };
  }

  function halfFrame(rgba) {
    const w = frameW >> 1, h = frameH >> 1;
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const o = ((y * 2 + dy) * frameW + x * 2 + dx) * 4;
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
  // Hoja de verificación: 8 yaws (0,45,...,315) en 4×2 sobre fondo papel a 1×.
  function makeStrip(frames) {
    const ks = [0, 5, 10, 15, 20, 25, 30, 35];
    const cols = 4, rows = 2;
    const fw = frameW >> 1, fh = frameH >> 1;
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
    const v = mesh.vertices;
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    let n = 0;
    for (const t of mesh.triangles) {
      if (!partNames.includes(t.part)) continue;
      n++;
      for (const vi of [t.a, t.b, t.c]) {
        const p = v[vi];
        for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
      }
    }
    if (!n) return null;
    return { worldMin: mn.map(round3), worldMax: mx.map(round3), qMin: qOfWorld(mn).map(round3), qMax: qOfWorld(mx).map(round3) };
  }
  function partCentroid(partNames) {
    const v = mesh.vertices;
    const s = [0, 0, 0];
    let n = 0;
    for (const t of mesh.triangles) {
      if (!partNames.includes(t.part)) continue;
      for (const vi of [t.a, t.b, t.c]) { s[0] += v[vi][0]; s[1] += v[vi][1]; s[2] += v[vi][2]; n++; }
    }
    if (!n) return null;
    const w = [s[0] / n, s[1] / n, s[2] / n];
    return { world: w.map(round3), q: qOfWorld(w).map(round3) };
  }

  // Constantes del rig en q (pivotes del shader), derivadas de la malla + qMapping.
  function buildRig() {
    const A = RIG_WORLD[def.name];
    const kS = qScale / 440;
    const hp = qOfWorld(A.headPivot);
    const ep = qOfWorld([A.earPivot[0], A.earPivot[1], 0]);
    const pv = qOfWorld([0, A.paw.pivot[0], A.paw.pivot[1]]);
    const f0 = qOfWorld([0, A.paw.falloffY[0], 0])[1];
    const f1 = qOfWorld([0, A.paw.falloffY[1], 0])[1];
    const hinge = qOfWorld(mesh.jaw.hingeWorld);
    const lipY = mesh.jaw.lipY;
    const eyesR = partCentroid(['eye-right']).q;
    const eyesL = partCentroid(['eye-left']).q;
    const tailBase = qOfWorld(mesh.tail.pathWorld[0]);
    const shakeY = qOfWorld([0, A.shakePivotY, 0])[1];
    const tUp0 = qOfWorld([0, A.breath.torsoUp[0], 0])[1];
    const tUp1 = qOfWorld([0, A.breath.torsoUp[1], 0])[1];
    const fr0 = qOfWorld([0, 0, A.breath.front[0]])[2];
    const fr1 = qOfWorld([0, 0, A.breath.front[1]])[2];
    // franja de la boca: mismos offsets en mundo alrededor de labio y bisagra
    const mY = (dy) => round3((lipY + dy - offset[1]) * qScale);
    const mZ = (dz) => round3((mesh.jaw.hingeWorld[2] + dz - offset[2]) * qScale);
    const mX = (x) => round3((x - offset[0]) * qScale);
    return {
      qScale,
      frame: { w: frameW, h: frameH },
      jaw: { hingeQ: [round3(hinge[1]), round3(hinge[2])], maxAngleRad: mesh.jaw.maxAngleRad },
      earPivotQ: { x: round3(ep[0]), y: round3(ep[1]) },
      headPivotQ: { xy: [0, round3(hp[1])], yz: [round3(hp[1]), round3(hp[2])], xz: [0, round3(hp[2])] },
      pawRaise: {
        pivotYz: [round3(pv[1]), round3(pv[2])],
        falloffY: [round3(f0), round3(f1)],
        rotRad: A.paw.rotRad, dx: A.paw.dx, dy: A.paw.dy, sideDx: A.paw.sideDx,
      },
      tail: {
        pivotQ: [round3(tailBase[0]), round3(tailBase[2])],
        waveAxis: A.tailWave.axis, waveK: A.tailWave.k, bobY: 4.0,
      },
      shakePivotQ: [0, round3(shakeY)],
      breath: {
        torsoUpQ: [round3(tUp0), round3(tUp1)], frontQ: [round3(fr0), round3(fr1)],
        liftTorso: A.breath.liftTorso, liftHead: A.breath.liftHead, pushTorso: A.breath.pushTorso,
      },
      mouth: {
        bandQ: {
          xAbs: [mX(0.168), mX(0.191)],
          yMin: [mY(-0.018), mY(-0.010)],
          yMax: [mY(0.012), mY(0.022)],
          zMin: [mZ(-0.026), mZ(0.015)],
        },
        // lengua: debajo de la línea de labios (misma proporción en q que la pose sentada)
        tongueQ: [mY(0.0), mY(0.009)],
      },
      blink: {
        eyesQ: [eyesR.map(round3), eyesL.map(round3)],
        furShift: 0.62, furLiftQ: round3(13.0 * kS),
        rx2: round3(17 * 17 * kS * kS), ry2: round3(18 * 18 * kS * kS),
        lidHalf: round3(15 * kS), lidCurve: round3(0.008 / kS), lidOff: round3(-2.0 * kS), lidThick: round3(2.1 * kS),
      },
    };
  }

  function buildMeta(frames, atlas) {
    const partNames = Object.keys(mesh.parts);
    const partsQ = {};
    for (const name of partNames) partsQ[name] = partBounds([name]);
    const regions = {
      note: `Coordenadas en espacio q (q = (world - [${offset.join(', ')}]) * ${qScale}). Para el shader de gestos: usar q y el bloque rig.`,
      groundY: round3(qOfWorld([0, 0, 0])[1]),
      topEarTipY: round3(partBounds(['ear-left', 'ear-right']).qMax[1]),
      neckY: partBounds(['neck']) ? round3(qOfWorld([0, 0.58, 0])[1]) : null,
      head: partBounds(['head', 'nose', 'eye-left', 'eye-right', 'ear-left', 'ear-right', 'mouth', 'jaw', 'tongue']),
      jaw: {
        hingeWorld: mesh.jaw.hingeWorld,
        hingeQ: qOfWorld(mesh.jaw.hingeWorld).map(round3),
        lipYWorld: mesh.jaw.lipY,
        lipYQ: round3((mesh.jaw.lipY - offset[1]) * qScale),
        maxAngleRad: mesh.jaw.maxAngleRad,
        parts: mesh.jaw.parts,
        bounds: partBounds(['jaw']),
        mouthBounds: partBounds(['mouth', 'tongue']),
      },
      headCenter: partCentroid(['head']),
      earLineY: {
        baseY: round3(partBounds(['ear-left']).worldMin[1] > 0 ? qOfWorld([0, partBounds(['ear-left']).worldMin[1], 0])[1] : 0),
        tipY: round3(partBounds(['ear-left']).qMax[1]),
      },
      ears: { left: partBounds(['ear-left']), right: partBounds(['ear-right']) },
      eyes: { left: partCentroid(['eye-left']), right: partCentroid(['eye-right']) },
      nose: { center: partCentroid(['nose']), bounds: partBounds(['nose']) },
      frontLegs: { left: partBounds(['leg-left']), right: partBounds(['leg-right']) },
      hindLegs: { left: partBounds(['hind-left']), right: partBounds(['hind-right']) },
      neck: partBounds(['neck']),
      tail: {
        note: 'cola continua (tubo hexagonal): raíz fina que engrosa hasta la punta bushy blanca',
        pathWorld: mesh.tail.pathWorld,
        pathQ: mesh.tail.pathWorld.map((w) => qOfWorld(w).map(round3)),
        radiiWorld: mesh.tail.radiiWorld,
        radiiQ: mesh.tail.radiiWorld.map((r) => round3(r * qScale)),
        tipWorld: mesh.tail.tipWorld,
        tipQ: qOfWorld(mesh.tail.tipWorld).map(round3),
        bushyCenterWorld: mesh.tail.bushyCenterWorld,
        bushyCenterQ: qOfWorld(mesh.tail.bushyCenterWorld).map(round3),
        bushyRadiusQ: round3(mesh.tail.bushyRadiusWorld * qScale),
        bounds: partBounds(['tail']),
      },
      body: partBounds(['body']),
      bib: partBounds(['bib']),
      partsQ,
    };
    return {
      format: 'fox-atlas v2',
      pose: def.name,
      atlas: def.atlasFile,
      strip: def.stripFile,
      frame: { w: frameW, h: frameH },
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
        atlasUv: 'atlasUV = (cx + u) / atlasW ; (cy + v) / atlasH  (LINEAR)',
        note: 'el mismo signo de giro que el shader del collie: con giro=0 el fragment shader muestrea k=0 (frente)',
      },
      window: WINDOW,
      qMapping: {
        scale: qScale,
        offset: offset.slice(),
        formula: `q = (world - [${offset.join(', ')}]) * ${qScale}`,
        pToWorld: `world = p + [${offset.join(', ')}]   (p es el atributo \`p\` de la malla proxy)`,
        worldToP: `p = world - [${offset.join(', ')}]`,
        worldToQ: `q = (world - [${offset.join(', ')}]) * ${qScale}`,
        reason: def.reason,
      },
      proxy: { bin: def.proxyBin, meta: def.proxyMeta, note: `misma convención: q = p * ${qScale}` },
      source: {
        mesh: def.meshFile,
        vertices: mesh.stats.vertices,
        triangles: mesh.stats.triangles,
        supersampling: SS,
        crease: { widthSsPx: CREASE_W, darken: CREASE_DARK, thresholdDeg: 16 },
        lighting: 'cámara-relativa: luces de render.mjs (KEY/FILL/BOUNCE) rotadas con la vista en cada frame',
      },
      rig: buildRig(),
      frames: frames.map((f, k) => ({ k, yawDeg: k * YAW_STEP_DEG, coveragePx: f.coverage })),
      regions,
    };
  }

  function bake({ write = true } = {}) {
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
      mkdirSync(join(HERE, 'renders', 'atlas'), { recursive: true });
      writeFileSync(join(HERE, def.atlasFile), png);
      writeFileSync(join(HERE, def.stripFile), stripPng);
      writeFileSync(join(HERE, def.jsonFile), JSON.stringify(meta, null, 2) + '\n');
    }
    return { frames, atlas, png, strip, stripPng, meta, timings: { framesMs: tFrames, totalMs: Date.now() - t0 } };
  }

  // Comprueba que ningún vértice de ningún yaw se salga de la ventana del
  // lookup: devuelve los márgenes (en unidades q) en x e y.
  function windowMargins() {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < YAW_COUNT; k++) {
      const view = toView(k);
      for (const q of QV) {
        const v = view(q);
        minX = Math.min(minX, v[0]); maxX = Math.max(maxX, v[0]);
        minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]);
      }
    }
    return {
      xMinMargin: round3(minX - WINDOW.xMin), xMaxMargin: round3(WINDOW.xMax - maxX),
      yTopMargin: round3(WINDOW.yTop - maxY), yBottomMargin: round3(maxY === -Infinity ? 0 : (minY - (WINDOW.yTop - WINDOW.ySpan))),
      boundsX: [round3(minX), round3(maxX)], boundsY: [round3(minY), round3(maxY)],
    };
  }

  return { def, mesh, prep, qScale, offset, frameW, frameH, qOfWorld, toView, screenU, screenV, renderFrame, bake, windowMargins, buildRig, buildMeta };
}

// --------------------------------------------------- exports pose sentado (compat)
const SIT = makePose(POSES.sit);
export const qOfWorld = SIT.qOfWorld;
export const toView = SIT.toView;
export const screenU = SIT.screenU;
export const screenV = SIT.screenV;
export const renderFrame = SIT.renderFrame;
export const bake = SIT.bake;
export const CREASE_Z = CREASE_Z_TOL;

function main() {
  const args = process.argv.slice(2);
  const which = args.includes('--all') ? ['sit', 'stand'] : args.includes('--stand') ? ['stand'] : ['sit'];
  for (const name of which) {
    const pose = name === 'sit' ? SIT : makePose(POSES[name]);
    const r = pose.bake();
    const sizes = r.frames.map((f) => f.coverage);
    const m = pose.windowMargins();
    console.log(`\n[${name}] frames: ${r.frames.length} de ${pose.frameW}x${pose.frameH} en ${r.timings.framesMs} ms (${(r.timings.framesMs / r.frames.length).toFixed(1)} ms/frame)`);
    console.log(`[${name}] atlas: ${r.atlas.w}x${r.atlas.h} RGBA, ${(r.png.length / 1024).toFixed(1)} KB -> ${pose.def.atlasFile}`);
    console.log(`[${name}] strip: ${r.strip.w}x${r.strip.h} RGB, ${(r.stripPng.length / 1024).toFixed(1)} KB -> ${pose.def.stripFile}`);
    console.log(`[${name}] cobertura de silueta por frame (px): min ${Math.min(...sizes)} max ${Math.max(...sizes)}`);
    console.log(`[${name}] márgenes de ventana (q): x ${m.xMinMargin}/${m.xMaxMargin}  y ${m.yBottomMargin}/${m.yTopMargin}  (bounds x ${m.boundsX.join('..')} y ${m.boundsY.join('..')})`);
    console.log(`[${name}] json: ${pose.def.jsonFile}`);
    console.log(`[${name}] total ${r.timings.totalMs} ms`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
