// Malla facetada (low-poly papercraft) de un zorro colorado sentado.
// Lab local de la compuerta T2 (ver docs/ODD/zorro-facetado-3d.md).
//
// Sistema de coordenadas: y arriba, suelo en y = 0, +z hacia el espectador,
// +x hacia la derecha del espectador cuando se mira de frente.
// Unidad: altura total ~1.30 (punta de las orejas).
//
// La malla es un volumen cerrado por piezas (cuerpo, peto, patas, patas
// traseras, cabeza, hocico, ojos, orejas y cola en bola). El orden de los
// vértices de cada cara se orienta hacia afuera respecto al centro de su
// pieza, así que el winding no se escribe a mano.

export const PALETTE_HEX = {
  coat: '#f08a2e',   // --fox-coat
  deep: '#c96a22',   // --fox-deep
  gold: '#ffb24d',   // --fox-gold
  cream: '#f7efe1',  // --fox-cream
  brown: '#824a28',  // --fox-brown
  dark: '#4a2c1b',   // --fox-dark
};

function hexToRgb01(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const V = [];   // vértices [x,y,z]
const T = [];   // triángulos { a, b, c, mat, part }

// ---------------------------------------------------------------- utilidades 3D
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function newellNormal(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [nx, ny, nz];
}

function centroid(pts) {
  const c = [0, 0, 0];
  for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  return scale(c, 1 / pts.length);
}

// Agrega una pieza: cada cara es un polígono (3+ puntos) con material. Se
// triangula en abanico y se orienta hacia afuera respecto a `center`.
const parts = {};
function addPart(name, center, faces) {
  const local = [];
  const index = new Map();
  const key = (p) => `${Math.round(p[0] * 1e5)},${Math.round(p[1] * 1e5)},${Math.round(p[2] * 1e5)}`;
  const vid = (p) => {
    const k = key(p);
    if (index.has(k)) return index.get(k);
    const id = V.length + local.length;
    index.set(k, id);
    local.push([p[0], p[1], p[2]]);
    return id;
  };
  let faceCount = 0;
  for (const f of faces) {
    let pts = f.pts.map((p) => [p[0], p[1], p[2]]);
    const n = newellNormal(pts);
    if (dot(n, sub(centroid(pts), center)) < 0) pts.reverse();
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[0], p1 = pts[i], p2 = pts[i + 1];
      const area = Math.hypot(...cross(sub(p1, p0), sub(p2, p0)));
      if (area < 1e-9) continue;
      T.push({ a: vid(p0), b: vid(p1), c: vid(p2), mat: f.mat, part: name });
      faceCount++;
    }
  }
  V.push(...local);
  parts[name] = { vertices: local.length, triangles: faceCount };
}

// ------------------------------------------------------------------- CUERPO
// Anillos octogonales apilados en y. El ancho máximo queda en la cadera.
const bodyRings = [
  { y: 0.000, w: 0.235, zf: 0.185, zb: -0.215 }, // base en el suelo
  { y: 0.130, w: 0.318, zf: 0.218, zb: -0.288 }, // cadera (máximo ancho)
  { y: 0.380, w: 0.305, zf: 0.228, zb: -0.280 },
  { y: 0.670, w: 0.190, zf: 0.155, zb: -0.160 }, // cuello
];
const ringMidZ = (r) => r.zf * 0.2 + r.zb * 0.8;

function ring8(r) {
  const { y, w, zf, zb } = r;
  const zm = ringMidZ(r);
  return [
    [0, y, zf],
    [0.60 * w, y, zf * 0.88],
    [w, y, zm],
    [0.62 * w, y, zb * 0.82],
    [0, y, zb],
    [-0.62 * w, y, zb * 0.82],
    [-w, y, zm],
    [-0.60 * w, y, zf * 0.88],
  ];
}

// Altura z de la superficie frontal del cuerpo en (x, y): se usa para pegar
// el peto blanco sobre el pecho sin que flote.
function bodyFrontZ(x, y) {
  let k = 0;
  for (let i = 0; i < bodyRings.length - 1; i++) {
    if (y >= bodyRings[i].y && y <= bodyRings[i + 1].y) k = i;
  }
  const r0 = bodyRings[k], r1 = bodyRings[k + 1];
  const t = (y - r0.y) / (r1.y - r0.y);
  const w = r0.w + (r1.w - r0.w) * t;
  const zf = r0.zf + (r1.zf - r0.zf) * t;
  const zb = r0.zb + (r1.zb - r0.zb) * t;
  const zm = zf * 0.2 + zb * 0.8;
  const ax = Math.abs(x);
  const x1 = 0.60 * w, z1 = zf * 0.88;
  const x2 = w, z2 = zm;
  if (ax <= x1) return zf + (ax / x1) * (z1 - zf);
  if (ax <= x2) return z1 + ((ax - x1) / (x2 - x1)) * (z2 - z1);
  return z2;
}

{
  const lv = bodyRings.map(ring8);
  const faces = [];
  for (let k = 0; k < lv.length - 1; k++) {
    const lo = lv[k], hi = lv[k + 1];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const mat = (i === 3 || i === 4) ? 'deep' : 'coat';
      faces.push({ mat, pts: [lo[i], lo[j], hi[j], hi[i]] });
    }
  }
  const top = bodyRings[bodyRings.length - 1];
  const cBot = [0, 0, ringMidZ(bodyRings[0])];
  const cTop = [0, top.y + 0.015, ringMidZ(top)];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: 'deep', pts: [cBot, lv[0][i], lv[0][j]] });
    faces.push({ mat: 'coat', pts: [cTop, lv[lv.length - 1][i], lv[lv.length - 1][j]] });
  }
  addPart('body', [0, 0.33, -0.02], faces);
}

// ---------------------------------------------------------- PATAS DELANTERAS
// Prismas de 5 caras. Cada anillo es una homotecia del mismo pentágono base
// (escala = semi-ancho), así que todas las caras laterales son planas y no
// aparecen facetas invertidas al rozar el ángulo rasante.
const LEG_SHAPE = [
  [0, 1.45],     // fc: arista frontal
  [1, 0.62],     // fr
  [1, -1.25],    // br
  [-1, -1.25],   // bl
  [-1, 0.62],    // fl
];
const legRings = [
  { y: 0.545, hw: 0.056, zc: 0.112 }, // dentro del pecho
  { y: 0.210, hw: 0.060, zc: 0.200 }, // borde de la media
  { y: 0.065, hw: 0.060, zc: 0.220 }, // tobillo
  { y: 0.000, hw: 0.076, zc: 0.235 }, // pata
];
function legRing(cx, r) {
  return LEG_SHAPE.map(([u, v]) => [cx + u * r.hw, r.y, r.zc + v * r.hw]);
}

// ----------------------------------------------------------------- PETO BLANCO
// Placa de papel larga en V: cubre el pecho y el frente interno de las patas,
// con cresta central y una punta que baja casi hasta las patas (y≈0.12).
// Cada vértice se apoya sobre la superficie del pecho o de las patas (lo que
// esté más adelante) así la placa no flota ni asoma de perfil.
function legFrontZ(x, y) {
  if (y > legRings[0].y) return -Infinity;
  let k = legRings.length - 2;
  for (let i = 0; i < legRings.length - 1; i++) {
    if (y <= legRings[i].y && y >= legRings[i + 1].y) k = i;
  }
  const a = legRings[k], b = legRings[k + 1];
  const t = a.y === b.y ? 0 : (a.y - y) / (a.y - b.y);
  const hw = a.hw + (b.hw - a.hw) * t;
  const zc = a.zc + (b.zc - a.zc) * t;
  const u = (Math.abs(x) - 0.133) / hw;
  if (Math.abs(u) > 1) return -Infinity;
  return zc + hw * (1.45 - 0.83 * Math.abs(u));
}
function chestZ(x, y) {
  return Math.max(bodyFrontZ(x, y), legFrontZ(x, y));
}

{
  const bibRows = [
    { y: 0.668, hw: 0.118 },
    { y: 0.530, hw: 0.158 },
    { y: 0.360, hw: 0.095 },
  ];
  const OFF = 0.014, RIDGE = 0.024;
  // Para las filas que cruzan las patas, la fila entera se apoya en el punto
  // más saliente del pecho/patas de esa altura: así la pata no atraviesa la
  // placa por el medio (el borde queda apenas 1-2 cm por delante).
  const rowMaxFront = (hw, y) => {
    let m = bodyFrontZ(0, y);
    if (y <= legRings[0].y) {
      for (let i = 0; i <= 48; i++) m = Math.max(m, legFrontZ((hw * i) / 48, y));
    }
    return m;
  };
  const rowPts = bibRows.map((r, idx) => {
    if (idx === 0) {
      const zc = bodyFrontZ(0, r.y);
      const ze = chestZ(r.hw, r.y);
      return {
        l: [-r.hw, r.y, ze + OFF],
        c: [0, r.y, zc + OFF + RIDGE],
        r: [r.hw, r.y, ze + OFF],
      };
    }
    const z = rowMaxFront(r.hw, r.y);
    return {
      l: [-r.hw, r.y, z + OFF],
      c: [0, r.y, z + OFF + RIDGE],
      r: [r.hw, r.y, z + OFF],
    };
  });
  const tip = [0, 0.120, chestZ(0, 0.120) + OFF + RIDGE * 0.7];
  const faces = [];
  for (let k = 0; k < rowPts.length - 1; k++) {
    const lo = rowPts[k], hi = rowPts[k + 1];
    faces.push({ mat: 'cream', pts: [lo.l, lo.c, hi.c, hi.l] });
    faces.push({ mat: 'cream', pts: [lo.c, lo.r, hi.r, hi.c] });
  }
  const last = rowPts[rowPts.length - 1];
  faces.push({ mat: 'cream', pts: [last.l, last.c, tip] });
  faces.push({ mat: 'cream', pts: [last.c, last.r, tip] });
  addPart('bib', [0, 0.40, 0.02], faces);
}

// Cuerpo de cada pata delantera: 3 bandas (pierna naranja + media marrón)
for (const s of [1, -1]) {
  const cx = 0.133 * s;
  const lv = legRings.map((r) => legRing(cx, r));
  const faces = [];
  for (let k = 0; k < lv.length - 1; k++) {
    const lo = lv[k], hi = lv[k + 1];
    const sock = k >= 1; // media marrón desde y=0.21 hacia abajo
    const mats = sock ? ['brown', 'brown', 'brown', 'brown', 'brown'] : ['coat', 'deep', 'deep', 'deep', 'coat'];
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5;
      faces.push({ mat: mats[i], pts: [lo[i], lo[j], hi[j], hi[i]] });
    }
  }
  const cTop = [cx, legRings[0].y, legRings[0].zc];
  const cBot = [cx, 0, legRings[legRings.length - 1].zc];
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5;
    faces.push({ mat: 'coat', pts: [cTop, lv[0][i], lv[0][j]] });
    faces.push({ mat: 'brown', pts: [cBot, lv[lv.length - 1][i], lv[lv.length - 1][j]] });
  }
  addPart(s > 0 ? 'leg-right' : 'leg-left', [cx, 0.26, 0.19], faces);
}

// ------------------------------------------------------------ PATAS TRASERAS
// Cuñas marrones que asoman a los costados de la cadera.
for (const s of [1, -1]) {
  const cx = 0.216 * s;
  const mk = (y, hw, zf, zb) => [
    [cx - hw, y, zf], [cx + hw, y, zf], [cx + hw, y, zb], [cx - hw, y, zb],
  ];
  const lo = mk(0.000, 0.055, 0.262, 0.090);
  const hi = mk(0.058, 0.050, 0.222, 0.100);
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    faces.push({ mat: 'brown', pts: [lo[i], lo[j], hi[j], hi[i]] });
  }
  faces.push({ mat: 'brown', pts: [hi[0], hi[1], hi[2], hi[3]] });
  faces.push({ mat: 'brown', pts: [lo[0], lo[1], lo[2], lo[3]] });
  addPart(s > 0 ? 'hind-right' : 'hind-left', [cx, 0.029, 0.17], faces);
}

// ------------------------------------------------------------------- CABEZA
// Cuatro anillos octogonales: corona (t), cejas (b), límite naranja/blanco (w)
// y mandíbula (j). La banda w->j es todo el blanco (mejillas en punta, hocico
// y mentón); la banda b->w es la cara naranja con una arista por ojo.
const H = {
  t: [
    [0.000, 1.090, 0.122],
    [0.150, 1.068, 0.062],
    [0.214, 1.052, -0.040],
    [0.150, 1.042, -0.114],
    [0.000, 1.034, -0.140],
    [-0.150, 1.042, -0.114],
    [-0.214, 1.052, -0.040],
    [-0.150, 1.068, 0.062],
  ],
  b: [
    [0.000, 0.910, 0.312],
    [0.176, 0.898, 0.190],
    [0.300, 0.882, 0.012],
    [0.214, 0.872, -0.136],
    [0.000, 0.868, -0.176],
    [-0.214, 0.872, -0.136],
    [-0.300, 0.882, 0.012],
    [-0.176, 0.898, 0.190],
  ],
  w: [
    [0.000, 0.802, 0.330],
    [0.212, 0.795, 0.205],
    [0.380, 0.760, 0.080],
    [0.238, 0.752, -0.062],
    [0.000, 0.742, -0.126],
    [-0.238, 0.752, -0.062],
    [-0.380, 0.760, 0.080],
    [-0.212, 0.795, 0.205],
  ],
  j: [
    [0.000, 0.684, 0.290],
    [0.122, 0.696, 0.258],
    [0.165, 0.710, 0.058],
    [0.150, 0.706, -0.072],
    [0.000, 0.700, -0.100],
    [-0.150, 0.706, -0.072],
    [-0.165, 0.710, 0.058],
    [-0.122, 0.696, 0.258],
  ],
};

{
  const faces = [];
  // corona -> cejas
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const mat = (i === 3 || i === 4) ? 'deep' : 'coat';
    faces.push({ mat, pts: [H.t[i], H.t[j], H.b[j]] });
    faces.push({ mat, pts: [H.t[i], H.b[j], H.b[i]] });
  }
  // cejas -> límite blanco: la frente se parte por la arista del puente
  faces.push({ mat: 'coat', pts: [H.b[0], H.b[1], H.w[0]] });
  faces.push({ mat: 'coat', pts: [H.b[1], H.w[1], H.w[0]] });
  faces.push({ mat: 'coat', pts: [H.b[0], H.b[7], H.w[0]] });
  faces.push({ mat: 'coat', pts: [H.b[7], H.w[7], H.w[0]] });
  for (let i = 1; i <= 6; i++) {
    const j = (i + 1) % 8;
    const mat = (i === 3 || i === 4) ? 'deep' : 'coat';
    faces.push({ mat, pts: [H.b[i], H.b[j], H.w[j]] });
    faces.push({ mat, pts: [H.b[i], H.w[j], H.w[i]] });
  }
  // límite blanco -> mandíbula (todo crema)
  faces.push({ mat: 'cream', pts: [H.w[0], H.w[1], H.j[0]] });
  faces.push({ mat: 'cream', pts: [H.w[1], H.j[1], H.j[0]] });
  faces.push({ mat: 'cream', pts: [H.w[1], H.w[2], H.j[1]] });
  faces.push({ mat: 'cream', pts: [H.w[2], H.j[2], H.j[1]] });
  faces.push({ mat: 'cream', pts: [H.w[2], H.w[3], H.j[2]] });
  faces.push({ mat: 'cream', pts: [H.w[3], H.j[3], H.j[2]] });
  faces.push({ mat: 'cream', pts: [H.w[3], H.w[4], H.j[3]] });
  faces.push({ mat: 'cream', pts: [H.w[4], H.j[4], H.j[3]] });
  faces.push({ mat: 'cream', pts: [H.w[4], H.w[5], H.j[4]] });
  faces.push({ mat: 'cream', pts: [H.w[5], H.j[5], H.j[4]] });
  faces.push({ mat: 'cream', pts: [H.w[5], H.w[6], H.j[5]] });
  faces.push({ mat: 'cream', pts: [H.w[6], H.j[6], H.j[5]] });
  faces.push({ mat: 'cream', pts: [H.w[6], H.w[7], H.j[6]] });
  faces.push({ mat: 'cream', pts: [H.w[7], H.j[7], H.j[6]] });
  faces.push({ mat: 'cream', pts: [H.w[7], H.w[0], H.j[7]] });
  faces.push({ mat: 'cream', pts: [H.w[0], H.j[0], H.j[7]] });
  // tapas superior e inferior
  const tc = [0, 1.100, -0.020], jc = [0, 0.686, -0.010];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: 'coat', pts: [tc, H.t[i], H.t[j]] });
    faces.push({ mat: 'cream', pts: [jc, H.j[i], H.j[j]] });
  }
  addPart('head', [0, 0.86, 0.05], faces);
}

// --------------------------------------------------------------- NARIZ NEGRA
{
  const nt = [0, 0.824, 0.325];
  const nr = [0.070, 0.790, 0.336];
  const nb = [0, 0.744, 0.312];
  const nl = [-0.070, 0.790, 0.336];
  const ftop = [0, 0.812, 0.370];
  const fbot = [0, 0.762, 0.374];
  addPart('nose', [0, 0.79, 0.30], [
    { mat: 'dark', pts: [nt, nr, ftop] },
    { mat: 'dark', pts: [nr, nb, fbot, ftop] },
    { mat: 'dark', pts: [nb, nl, fbot] },
    { mat: 'dark', pts: [nl, nt, ftop, fbot] },
    { mat: 'dark', pts: [nt, nr, nb, nl] },
  ]);
}

// ------------------------------------------------------------ OJOS FACETADOS
// Diamante oscuro en pirámide baja apoyado sobre la faceta del ojo.
function facePointAtXY(tri, x, y) {
  const [p0, p1, p2] = tri;
  const d = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1]);
  const a = ((p1[1] - p2[1]) * (x - p2[0]) + (p2[0] - p1[0]) * (y - p2[1])) / d;
  const b = ((p2[1] - p0[1]) * (x - p2[0]) + (p0[0] - p2[0]) * (y - p2[1])) / d;
  const c = 1 - a - b;
  return [x, y, a * p0[2] + b * p1[2] + c * p2[2]];
}
function faceNormal(tri) {
  return norm(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])));
}
function makeEye(facet, cx, cy, side) {
  const n = faceNormal(facet);
  if (n[0] * side < 0) { n[0] *= -1; n[1] *= -1; n[2] *= -1; }
  const c = facePointAtXY(facet, cx, cy);
  const wx = [1, 0, 0];
  const u = norm(sub(wx, scale(n, dot(wx, n))));
  const v = norm(cross(n, u));
  const hu = 0.031, hv = 0.024, lift = 0.021;
  const pu = add(c, scale(u, hu)), mu = sub(c, scale(u, hu));
  const pv = add(c, scale(v, hv)), mv = sub(c, scale(v, hv));
  const apex = add(c, scale(n, lift));
  addPart(side > 0 ? 'eye-right' : 'eye-left', sub(c, scale(n, 0.02)), [
    { mat: 'dark', pts: [pu, pv, apex] },
    { mat: 'dark', pts: [pv, mu, apex] },
    { mat: 'dark', pts: [mu, mv, apex] },
    { mat: 'dark', pts: [mv, pu, apex] },
  ]);
}
{
  const eyeR = [H.b[1], H.w[1], H.w[0]];
  const eyeL = [H.b[7], H.w[7], H.w[0]];
  makeEye(eyeR, 0.150, 0.848, 1);
  makeEye(eyeL, -0.150, 0.848, -1);
}

// ------------------------------------------------------------- OREJAS GRANDES
// Cuña triangular de base apoyada en el rincón superior de la cabeza. El frente
// es naranja con el interior/punta marrón oscuro; el canto externo también es
// marrón (como el borde marrón de la foto de referencia).
for (const s of [1, -1]) {
  const ibm = [0.055 * s, 1.076, 0.042];
  const obm = [0.250 * s, 0.946, 0.012];
  const tipm = [0.256 * s, 1.300, -0.022];
  const F = (m, d) => [m[0], m[1], m[2] + d];
  const B = (m, d) => [m[0], m[1], m[2] - d];
  const ib_f = F(ibm, 0.042), ob_f = F(obm, 0.038), tip_f = F(tipm, 0.020);
  const ib_b = B(ibm, 0.028), ob_b = B(obm, 0.028), tip_b = B(tipm, 0.018);
  // reparto del frente: mitad superior marrón, triángulo inferior naranja.
  // Los puntos de corte se comparten con los cantos para no dejar T-junctions.
  const pin = lerp3(ib_f, tip_f, 0.44);
  const pout = lerp3(ob_f, tip_f, 0.42);
  const m_b = lerp3(ob_b, tip_b, 0.42);
  const faces = [
    // interior marrón (mitad superior)
    { mat: 'brown', pts: [pin, pout, tip_f] },
    // frente naranja (mitad inferior)
    { mat: 'coat', pts: [ib_f, ob_f, pout, pin] },
    // dorso
    { mat: 'deep', pts: [ib_b, ob_b, tip_b] },
    // canto externo: tramo superior marrón, base naranja
    { mat: 'brown', pts: [pout, tip_f, tip_b, m_b] },
    { mat: 'coat', pts: [ob_f, pout, m_b, ob_b] },
    // canto interno naranja (comparte pin con el frente y la base del dorso)
    { mat: 'coat', pts: [ib_f, pin, tip_f, tip_b, ib_b] },
  ];
  addPart(s > 0 ? 'ear-right' : 'ear-left', [0.155 * s, 1.13, 0.02], faces);
}

// -------------------------------------------------------- COLA EN BOLA (d20)
// Icosaedro regular apoyado en el suelo contra la cadera derecha; la punta
// blanca mira al frente/arriba (como en la foto de referencia).
{
  const PHI = (1 + Math.sqrt(5)) / 2;
  const raw = [
    [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
    [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
    [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
  ];
  const icoFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const R = 0.162;
  const center = [0.378, R, 0.045];
  const rx = 0.28, ry = 0.35;
  const rot = (p) => {
    const [x, y, z] = p;
    const y1 = y * Math.cos(rx) - z * Math.sin(rx);
    const z1 = y * Math.sin(rx) + z * Math.cos(rx);
    const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
    const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
    const s = R / Math.hypot(x, y, z);
    return [center[0] + x2 * s, center[1] + y1 * s, center[2] + z2 * s];
  };
  const iv = raw.map(rot);
  const tipDir = norm([-0.18, 0.34, 0.92]);
  const faces = icoFaces.map(([a, b, c]) => {
    const pts = [iv[a], iv[b], iv[c]];
    const n = norm(newellNormal(pts));
    const mat = dot(n, tipDir) > 0.30 ? 'cream' : (n[1] < -0.55 ? 'deep' : 'coat');
    return { mat, pts };
  });
  addPart('tail-ball', center, faces);
}

// ------------------------------------------------------------------ EXPORT
export const FOX = {
  vertices: V,
  triangles: T,
  paletteHex: PALETTE_HEX,
  materials: Object.fromEntries(Object.entries(PALETTE_HEX).map(([k, v]) => [k, hexToRgb01(v)])),
  parts,
  stats: {
    vertices: V.length,
    triangles: T.length,
    parts: Object.keys(parts).length,
  },
};

// Chequeos baratos de integridad (corren al importar)
for (const t of T) {
  if (t.a < 0 || t.b < 0 || t.c < 0 || t.a >= V.length || t.b >= V.length || t.c >= V.length) {
    throw new Error(`Índice de vértice inválido en ${t.part}`);
  }
  if (!FOX.materials[t.mat]) throw new Error(`Material desconocido: ${t.mat}`);
}
