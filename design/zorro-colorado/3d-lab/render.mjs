// Rasterizador software en Node puro (sin dependencias) para la malla del zorro.
// Lab local de la compuerta T2 (ver docs/ODD/zorro-facetado-3d.md).
//
// - z-buffer + backface culling por normal
// - flat shading por triángulo (normal × luces), ambiente cálido + relleno
// - supersampling 3x + downsample box
// - pliegues de papel: líneas finas y sutiles en las aristas con ángulo > 16°
// - fondo papel cálido + sombra de contacto proyectada y difuminada
// - PNG con node:zlib (IHDR/IDAT/IEND + CRC32)
//
// Uso: node design/zorro-colorado/3d-lab/render.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { FOX } from './fox-mesh.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, 'renders');

// ------------------------------------------------------------------ imagen
export const W = 700;
export const H = 800;
export const SS = 3;

// --------------------------------------------------------------- vectorcitos
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const srgbToLin = (c) => [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)];
export const linToSrgb = (c) => [
  Math.pow(clamp01(c[0]), 1 / 2.2),
  Math.pow(clamp01(c[1]), 1 / 2.2),
  Math.pow(clamp01(c[2]), 1 / 2.2),
];

// ----------------------------------------------------- pliegues de papel
// Aristas compartidas por dos triángulos cuya normal cambia > ~16°: son los
// pliegues reales del papercraft (los quads planos no generan línea).
// Prepara una malla cualquiera (mismo formato que fox-mesh.mjs) para el
// rasterizador: normales por triángulo y lista de pliegues (aristas entre dos
// triángulos con cambio de normal > 16°).
export function prepMesh(mesh) {
  const normals = mesh.triangles.map((t) => {
    const p0 = mesh.vertices[t.a], p1 = mesh.vertices[t.b], p2 = mesh.vertices[t.c];
    return norm(cross(sub(p1, p0), sub(p2, p0)));
  });
  const map = new Map();
  mesh.triangles.forEach((t, i) => {
    for (const [a, b] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    }
  });
  const creases = [];
  const COS_T = Math.cos((16 * Math.PI) / 180);
  for (const [k, list] of map) {
    if (list.length !== 2) continue;
    if (Math.abs(dot(normals[list[0]], normals[list[1]])) >= COS_T) continue;
    const [a, b] = k.split('|').map(Number);
    creases.push({ a, b, t0: list[0], t1: list[1] });
  }
  return { triCount: mesh.triangles.length, normals, creases };
}

export const CAM_SIT = { pitch: 9, dist: 4.35, target: [0, 0.645, 0.02], fov: 21 };
export const SIT_PREP = prepMesh(FOX);
export const TRI_COUNT = SIT_PREP.triCount;
export const TRI_NORMALS = SIT_PREP.normals;
export const CREASES = SIT_PREP.creases;
export const CREASE_W = 1.05;    // ancho en píxeles de supersampling (~0.35 px finales)
export const CREASE_DARK = 0.80; // cuánto oscurece el pliegue

// ------------------------------------------------------------------ cámara

export function makeCamera(yawDeg, pitchDeg, dist, target, vfovDeg) {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const pos = [
    target[0] + dist * Math.sin(yaw) * Math.cos(pitch),
    target[1] + dist * Math.sin(pitch),
    target[2] + dist * Math.cos(yaw) * Math.cos(pitch),
  ];
  const fwd = norm(sub(target, pos));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const f = 1 / Math.tan((vfovDeg * Math.PI) / 360);
  return { pos, fwd, right, up, f };
}

// Proyecta un punto del mundo a píxeles (escala 1x) + profundidad de vista.
export function project(cam, p) {
  const d = sub(p, cam.pos);
  const x = dot(d, cam.right);
  const y = dot(d, cam.up);
  const z = dot(d, cam.fwd);
  const zn = z < 1e-4 ? 1e-4 : z;
  return {
    sx: (cam.f * x / zn / (W / H) * 0.5 + 0.5) * W,
    sy: (1 - (cam.f * y / zn * 0.5 + 0.5)) * H,
    z: zn,
  };
}

// ------------------------------------------------------------------ luces
export const KEY_DIR = norm([-0.42, 0.70, 0.58]);   // luz principal: arriba-izquierda-frente
export const FILL_DIR = norm([0.68, 0.16, 0.72]);   // relleno: derecha-frente
export const BOUNCE_DIR = [0, -1, 0];               // rebote cálido del piso
export const KEY_TINT = [1.0, 0.965, 0.90];
export const FILL_TINT = [1.0, 0.93, 0.86];
export const AMB_TINT = [1.0, 0.925, 0.835];
export const BOUNCE_TINT = [1.0, 0.72, 0.45];
export const AMB = 0.46, KEY = 0.58, FILL = 0.18, BOUNCE = 0.08;

export const faceJitter = (i) => {
  const h = Math.sin((i + 1) * 12.9898) * 43758.5453;
  return 1 + ((h - Math.floor(h)) - 0.5) * 0.05;
};

// ------------------------------------------------------------ fondo y sombra
export function makeBackground() {
  const bg = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    const ty = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const dx = (x / W - 0.5) * 1.15;
      const dy = (y / H - 0.46);
      const d = Math.sqrt(dx * dx + dy * dy * 1.1);
      const glow = Math.exp(-(d / 0.62) * (d / 0.62));
      // papel cálido: arriba más claro, abajo más tostado
      const top = [0.895, 0.765, 0.605];
      const bot = [0.815, 0.665, 0.495];
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        const base = top[c] + (bot[c] - top[c]) * ty;
        bg[i + c] = base + glow * 0.075 * (1 - base);
      }
    }
  }
  return bg;
}

// Sombra de contacto: se proyectan los triángulos al piso a lo largo de una
// luz cenital (independiente de la luz de sombreado) y se difumina.
export function makeShadowMask(mesh = FOX, camOpts = CAM_SIT) {
  const mask = new Float32Array(W * H);
  const shadowLight = norm([-0.30, 0.92, 0.26]); // dirección hacia la luz
  const cam = makeCamera(0, camOpts.pitch, camOpts.dist, camOpts.target, camOpts.fov);
  for (const t of mesh.triangles) {
    const pts = [t.a, t.b, t.c].map((vi) => {
      const p = mesh.vertices[vi];
      const k = p[1] / shadowLight[1];
      const g = [p[0] - shadowLight[0] * k, 0, p[2] - shadowLight[2] * k];
      return project(cam, g);
    });
    const [p0, p1, p2] = pts;
    const area = (p1.sx - p0.sx) * (p2.sy - p0.sy) - (p2.sx - p0.sx) * (p1.sy - p0.sy);
    if (Math.abs(area) < 1e-6) continue;
    const minx = Math.max(0, Math.floor(Math.min(p0.sx, p1.sx, p2.sx)));
    const maxx = Math.min(W - 1, Math.ceil(Math.max(p0.sx, p1.sx, p2.sx)));
    const miny = Math.max(0, Math.floor(Math.min(p0.sy, p1.sy, p2.sy)));
    const maxy = Math.min(H - 1, Math.ceil(Math.max(p0.sy, p1.sy, p2.sy)));
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const b0 = ((p1.sx - px) * (p2.sy - py) - (p2.sx - px) * (p1.sy - py)) / area;
        const b1 = ((p2.sx - px) * (p0.sy - py) - (p0.sx - px) * (p2.sy - py)) / area;
        const b2 = 1 - b0 - b1;
        if (b0 >= 0 && b1 >= 0 && b2 >= 0) mask[y * W + x] = 1;
      }
    }
  }
  // blur separable (3 pasadas de box blur)
  let src = mask;
  for (let pass = 0; pass < 3; pass++) {
    const tmp = new Float32Array(W * H);
    const dst = new Float32Array(W * H);
    const r = 8;
    for (let y = 0; y < H; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[y * W + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        tmp[y * W + x] = acc / (2 * r + 1);
        acc += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) {
        dst[y * W + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
      }
    }
    src = dst;
  }
  return src;
}

export function applyShadow(bg, mask) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const m = mask[y * W + x];
      if (m <= 0.002) continue;
      const i = (y * W + x) * 3;
      // sombra cálida, no negra
      bg[i] *= 1 - 0.22 * m;
      bg[i + 1] *= 1 - 0.30 * m;
      bg[i + 2] *= 1 - 0.38 * m;
    }
  }
}

// --------------------------------------------------------------- rasterizado
export function renderView(mesh, prep, yawDeg, bg1x, camOpts = CAM_SIT) {
  const cam = makeCamera(yawDeg, camOpts.pitch, camOpts.dist, camOpts.target, camOpts.fov);
  const sw = W * SS, sh = H * SS;
  const color = new Float32Array(sw * sh * 3);
  const depth = new Float32Array(sw * sh).fill(Infinity);

  // fondo (upsample nearest desde 1x)
  for (let y = 0; y < sh; y++) {
    const sy1 = (y / SS) | 0;
    for (let x = 0; x < sw; x++) {
      const sx1 = (x / SS) | 0;
      const i = (y * sw + x) * 3;
      const j = (sy1 * W + sx1) * 3;
      color[i] = bg1x[j];
      color[i + 1] = bg1x[j + 1];
      color[i + 2] = bg1x[j + 2];
    }
  }

  const matsLin = Object.fromEntries(
    Object.entries(mesh.materials).map(([k, v]) => [k, srgbToLin(v)]),
  );

  let drawn = 0;
  const front = new Uint8Array(prep.triCount);
  mesh.triangles.forEach((tri, fi) => {
    const p0 = mesh.vertices[tri.a];
    const p1 = mesh.vertices[tri.b];
    const p2 = mesh.vertices[tri.c];
    // normal y culling por normal (exacto en perspectiva)
    const n = norm(cross(sub(p1, p0), sub(p2, p0)));
    const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
    if (dot(n, sub(cam.pos, c)) <= 0) return;
    front[fi] = 1;

    const q0 = project(cam, p0), q1 = project(cam, p1), q2 = project(cam, p2);
    if (q0.z <= 0.05 || q1.z <= 0.05 || q2.z <= 0.05) return;
    const x0 = q0.sx * SS, y0 = q0.sy * SS;
    const x1 = q1.sx * SS, y1 = q1.sy * SS;
    const x2 = q2.sx * SS, y2 = q2.sy * SS;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-7) return;

    const iz0 = 1 / q0.z, iz1 = 1 / q1.z, iz2 = 1 / q2.z;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxx = Math.min(sw - 1, Math.ceil(Math.max(x0, x1, x2)));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxy = Math.min(sh - 1, Math.ceil(Math.max(y0, y1, y2)));

    // color plano: material × luces
    const base = matsLin[tri.mat];
    const d1 = Math.max(0, dot(n, KEY_DIR));
    const d2 = Math.max(0, dot(n, FILL_DIR));
    const db = Math.max(0, dot(n, BOUNCE_DIR));
    const jit = faceJitter(fi);
    const lin = [0, 1, 2].map((ch) => {
      const shade =
        AMB * AMB_TINT[ch] +
        KEY * d1 * KEY_TINT[ch] +
        FILL * d2 * FILL_TINT[ch] +
        BOUNCE * db * BOUNCE_TINT[ch];
      return clamp01(base[ch] * shade * jit);
    });
    const srgb = linToSrgb(lin);

    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const b0 = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
        const b1 = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
        const b2 = 1 - b0 - b1;
        if (b0 < 0 || b1 < 0 || b2 < 0) continue;
        const z = 1 / (b0 * iz0 + b1 * iz1 + b2 * iz2);
        const idx = y * sw + x;
        if (z >= depth[idx]) continue;
        depth[idx] = z;
        const o = idx * 3;
        color[o] = srgb[0];
        color[o + 1] = srgb[1];
        color[o + 2] = srgb[2];
      }
    }
    drawn++;
  });

  // pasada de pliegues: líneas finas donde el papel dobla
  const creaseCol = (idx, k) => {
    const o = idx * 3;
    color[o] *= k;
    color[o + 1] *= k;
    color[o + 2] *= k;
  };
  for (const e of prep.creases) {
    if (!front[e.t0] && !front[e.t1]) continue;
    const qa = project(cam, mesh.vertices[e.a]);
    const qb = project(cam, mesh.vertices[e.b]);
    if (qa.z <= 0.05 || qb.z <= 0.05) continue;
    const x0 = qa.sx * SS, y0 = qa.sy * SS;
    const x1 = qb.sx * SS, y1 = qb.sy * SS;
    const dx = x1 - x0, dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) continue;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1) - CREASE_W));
    const maxx = Math.min(sw - 1, Math.ceil(Math.max(x0, x1) + CREASE_W));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1) - CREASE_W));
    const maxy = Math.min(sh - 1, Math.ceil(Math.max(y0, y1) + CREASE_W));
    const iz0 = 1 / qa.z, iz1 = 1 / qb.z;
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        const t = ((px - x0) * dx + (py - y0) * dy) / len2;
        if (t < 0 || t > 1) continue;
        const cx = x0 + t * dx, cy = y0 + t * dy;
        if (Math.hypot(px - cx, py - cy) > CREASE_W) continue;
        const idx = y * sw + x;
        if (!(depth[idx] < Infinity)) continue;
        const zl = 1 / ((1 - t) * iz0 + t * iz1);
        if (Math.abs(depth[idx] - zl) > 0.003 + 0.0018 * zl) continue;
        creaseCol(idx, CREASE_DARK);
      }
    }
  }

  // downsample box SS×SS → W×H (RGB 8 bits)
  const out = new Uint8Array(W * H * 3);
  const inv = 1 / (SS * SS);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++) {
        const row = (y * SS + dy) * sw;
        for (let dx = 0; dx < SS; dx++) {
          const o = (row + x * SS + dx) * 3;
          r += color[o]; g += color[o + 1]; b += color[o + 2];
        }
      }
      const o = (y * W + x) * 3;
      out[o] = Math.round(clamp01(r * inv) * 255);
      out[o + 1] = Math.round(clamp01(g * inv) * 255);
      out[o + 2] = Math.round(clamp01(b * inv) * 255);
    }
  }
  return { rgb: out, drawn };
}

// -------------------------------------------------------------------- PNG
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
export function encodePNG(w, h, rgb, channels = 3) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = channels === 4 ? 6 : 2;  // color type: 2 = RGB, 6 = RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = w * channels;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filtro none
    Buffer.from(rgb.buffer, rgb.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- hoja de contactos
export function halfScale(rgb) {
  const w = W >> 1, h = H >> 1;
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        const a = rgb[((y * 2) * W + x * 2) * 3 + c];
        const b = rgb[((y * 2) * W + x * 2 + 1) * 3 + c];
        const d = rgb[((y * 2 + 1) * W + x * 2) * 3 + c];
        const e = rgb[((y * 2 + 1) * W + x * 2 + 1) * 3 + c];
        out[(y * w + x) * 3 + c] = Math.round((a + b + d + e) / 4);
      }
    }
  }
  return { w, h, rgb: out };
}
export function contactSheet(views) {
  const tileW = W >> 1, tileH = H >> 1;
  const cols = views.length;
  const w = tileW * cols, h = tileH;
  const out = new Uint8Array(w * h * 3);
  views.forEach((v, vi) => {
    const s = halfScale(v.rgb);
    for (let y = 0; y < tileH; y++) {
      const src = y * tileW * 3;
      const dst = (y * w + vi * tileW) * 3;
      out.set(s.rgb.subarray(src, src + tileW * 3), dst);
    }
  });
  return { w, h, rgb: out };
}

// ------------------------------------------------------------------- main
function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();
  const bg1x = makeBackground();
  applyShadow(bg1x, makeShadowMask(FOX, CAM_SIT));

  const views = [
    { name: 'front', yaw: 0 },
    { name: 'three-quarter', yaw: 35 },
    { name: 'side', yaw: 90 },
    { name: 'back', yaw: 180 },
  ];

  const rendered = [];
  for (const v of views) {
    const t = Date.now();
    const { rgb, drawn } = renderView(FOX, SIT_PREP, v.yaw, bg1x, CAM_SIT);
    const png = encodePNG(W, H, rgb);
    const file = join(OUT_DIR, `${v.name}.png`);
    writeFileSync(file, png);
    rendered.push({ name: v.name, rgb });
    console.log(`${v.name.padEnd(14)} yaw=${String(v.yaw).padStart(4)}  ${drawn}/${FOX.triangles.length} tris  ${(png.length / 1024).toFixed(1)} KB  ${Date.now() - t} ms`);
  }

  const sheet = contactSheet(rendered);
  const sheetPng = encodePNG(sheet.w, sheet.h, sheet.rgb);
  writeFileSync(join(OUT_DIR, 'sheet.png'), sheetPng);
  console.log(`sheet          ${sheet.w}x${sheet.h}  ${(sheetPng.length / 1024).toFixed(1)} KB`);

  console.log(`\nmalla: ${FOX.stats.vertices} vértices, ${FOX.stats.triangles} triángulos, ${FOX.stats.parts} piezas`);
  console.log(`salida: ${OUT_DIR}`);
  console.log(`total: ${Date.now() - t0} ms`);
}

// Solo corre el render de vistas cuando se ejecuta este archivo directamente.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
