// Malla facetada (low-poly papercraft) de un zorro colorado sentado.
// Lab local de la compuerta T2 (ver docs/ODD/zorro-facetado-3d.md).
//
// Sistema de coordenadas: y arriba, suelo en y = 0, +z hacia el espectador,
// +x hacia la derecha del espectador cuando se mira de frente.
// Unidad: altura total ~1.31 (punta de las orejas).
//
// La malla es un volumen cerrado por piezas: cuerpo (anillos decagonales con
// cresta dorsal), peto, patas, patas traseras, cabeza (5 anillos con hocico
// saliente y mejillas en punta), bloque de nariz, ojos en gema, orejas con
// panel interior hundido y cola en bola (icosaedro). Cada cara se orienta hacia afuera respecto al
// centro de su pieza, así que el winding no se escribe a mano.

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
    // `f.dir` permite orientar a mano piezas cóncavas (p. ej. el hueco de la
    // oreja), donde el centro de la pieza no sirve como referencia.
    const dir = f.dir ?? sub(centroid(pts), center);
    if (dot(n, dir) < 0) pts.reverse();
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
// Anillos decagonales apilados en y: frente, cuartos, lados (con la cadera
// más ancha) y espalda con cresta dorsal. Siete anillos = seis bandas de
// facetas, para que el perfil no sea un blob sino un torso facetado.
const bodyRings = [
  { y: 0.000, w: 0.222, zf: 0.185, zb: -0.220 }, // base en el suelo
  { y: 0.080, w: 0.280, zf: 0.212, zb: -0.284 },
  { y: 0.170, w: 0.300, zf: 0.226, zb: -0.298 },
  { y: 0.270, w: 0.304, zf: 0.232, zb: -0.298 }, // cadera (máximo ancho)
  { y: 0.390, w: 0.274, zf: 0.228, zb: -0.268 },
  { y: 0.520, w: 0.232, zf: 0.200, zb: -0.206 },
  { y: 0.670, w: 0.185, zf: 0.155, zb: -0.160 }, // cuello
];

// Posición de los vértices del decágono: [x/w, z = lerp(zf, zb, t)]
const RING_STEPS = [
  [0.00, 0.00],
  [0.50, 0.10],
  [0.86, 0.42],
  [0.98, 0.72],
  [0.62, 0.93],
];
const spineBump = (y) => (y > 0.10 && y < 0.60 ? -0.020 : 0); // cresta dorsal

function ring10(r) {
  const { y, w, zf, zb } = r;
  const zl = (t) => zf + (zb - zf) * t;
  const spine = spineBump(y);
  const right = RING_STEPS.map(([xf, t]) => [xf * w, y, zl(t)]);
  const back = [0, y, zb + spine];
  const left = right.slice(1).reverse().map((p) => [-p[0], p[1], p[2]]);
  // 0 fc, 1 fqR, 2 sfR, 3 sbR, 4 brR, 5 bc, 6 brL, 7 sbL, 8 sfL, 9 fqL
  return [...right, back, ...left];
}

// Altura z de la superficie frontal del cuerpo en (x, y): se usa para pegar
// el peto blanco sobre el pecho sin que flote.
function bodyFrontZ(x, y) {
  let k = 0;
  for (let i = 0; i < bodyRings.length - 1; i++) {
    if (y >= bodyRings[i].y && y <= bodyRings[i + 1].y) k = i;
  }
  const r0 = bodyRings[k], r1 = bodyRings[k + 1];
  const t = Math.max(0, Math.min(1, (y - r0.y) / (r1.y - r0.y)));
  const w = r0.w + (r1.w - r0.w) * t;
  const zf = r0.zf + (r1.zf - r0.zf) * t;
  const zb = r0.zb + (r1.zb - r0.zb) * t;
  const zl = (s) => zf + (zb - zf) * s;
  const front = [[0, zf], [RING_STEPS[1][0] * w, zl(RING_STEPS[1][1])], [RING_STEPS[2][0] * w, zl(RING_STEPS[2][1])]];
  const ax = Math.abs(x);
  for (let i = 0; i < front.length - 1; i++) {
    const [x0, z0] = front[i], [x1, z1] = front[i + 1];
    if (ax <= x1) return z0 + ((ax - x0) / (x1 - x0)) * (z1 - z0);
  }
  return front[front.length - 1][1];
}

{
  const lv = bodyRings.map(ring10);
  const faces = [];
  for (let k = 0; k < lv.length - 1; k++) {
    const lo = lv[k], hi = lv[k + 1];
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10;
      // espalda (brR-bc y bc-brL) en tono profundo; el resto naranja
      const mat = (i === 4 || i === 5) ? 'deep' : 'coat';
      faces.push({ mat, pts: [lo[i], lo[j], hi[j], hi[i]] });
    }
  }
  const top = bodyRings[bodyRings.length - 1];
  const cBot = [0, 0, (bodyRings[0].zf + bodyRings[0].zb) / 2];
  const cTop = [0, top.y + 0.015, (top.zf + top.zb) / 2];
  const lastRing = lv[lv.length - 1];
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    faces.push({ mat: 'deep', pts: [cBot, lv[0][i], lv[0][j]] });
    faces.push({ mat: 'coat', pts: [cTop, lastRing[i], lastRing[j]] });
  }
  addPart('body', [0, 0.33, -0.03], faces);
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
const LEG_CX = 0.133;
const legRings = [
  { y: 0.545, hw: 0.056, zc: 0.112 }, // dentro del pecho
  { y: 0.360, hw: 0.060, zc: 0.180 }, // rodilla
  { y: 0.210, hw: 0.060, zc: 0.202 }, // borde de la media
  { y: 0.065, hw: 0.062, zc: 0.220 }, // tobillo
  { y: 0.000, hw: 0.076, zc: 0.236 }, // pata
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
  const u = (Math.abs(x) - LEG_CX) / hw;
  if (Math.abs(u) > 1) return -Infinity;
  return zc + hw * (1.45 - 0.83 * Math.abs(u));
}
function chestZ(x, y) {
  return Math.max(bodyFrontZ(x, y), legFrontZ(x, y));
}

{
  const bibRows = [
    { y: 0.658, hw: 0.108 },
    { y: 0.530, hw: 0.158 },
    { y: 0.400, hw: 0.115 },
    { y: 0.265, hw: 0.062 },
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

// Cuerpo de cada pata delantera: 4 bandas (pierna naranja + media marrón)
for (const s of [1, -1]) {
  const cx = LEG_CX * s;
  const lv = legRings.map((r) => legRing(cx, r));
  const faces = [];
  for (let k = 0; k < lv.length - 1; k++) {
    const lo = lv[k], hi = lv[k + 1];
    const sock = k >= 2; // media marrón desde y=0.21 hacia abajo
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
  const cx = 0.222 * s;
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
// Cinco anillos octogonales: corona (t), cejas (b), línea de ojos (e), límite
// naranja/blanco con las puntas de las mejillas (w) y mandíbula (j).
// La banda b->e tiene la frente partida por el puente y dos facetas de ojo
// inclinadas; la banda e->w es el cachete naranja; w->j es todo el blanco.
const H = {
  t: [
    [0.000, 1.088, 0.130],
    [0.150, 1.062, 0.070],
    [0.218, 1.048, -0.040],
    [0.152, 1.038, -0.112],
    [0.000, 1.030, -0.140],
    [-0.152, 1.038, -0.112],
    [-0.218, 1.048, -0.040],
    [-0.150, 1.062, 0.070],
  ],
  m: [
    [0.000, 0.995, 0.250],
    [0.175, 0.985, 0.168],
    [0.272, 0.965, 0.015],
    [0.205, 0.955, -0.125],
    [0.000, 0.948, -0.165],
    [-0.205, 0.955, -0.125],
    [-0.272, 0.965, 0.015],
    [-0.175, 0.985, 0.168],
  ],
  b: [
    [0.000, 0.905, 0.300],
    [0.172, 0.905, 0.196],
    [0.300, 0.882, 0.012],
    [0.214, 0.872, -0.136],
    [0.000, 0.868, -0.176],
    [-0.214, 0.872, -0.136],
    [-0.300, 0.882, 0.012],
    [-0.172, 0.905, 0.196],
  ],
  w: [
    [0.000, 0.790, 0.372],
    [0.216, 0.786, 0.212],
    [0.385, 0.760, 0.085],
    [0.238, 0.752, -0.062],
    [0.000, 0.742, -0.126],
    [-0.238, 0.752, -0.062],
    [-0.385, 0.760, 0.085],
    [-0.216, 0.786, 0.212],
  ],
  j: [
    [0.000, 0.688, 0.310],
    [0.122, 0.696, 0.262],
    [0.165, 0.710, 0.058],
    [0.150, 0.706, -0.072],
    [0.000, 0.700, -0.100],
    [-0.150, 0.706, -0.072],
    [-0.165, 0.710, 0.058],
    [-0.122, 0.696, 0.262],
  ],
};

{
  const faces = [];
  const backMat = (i) => (i === 3 || i === 4 ? 'deep' : 'coat');

  // corona -> frente medio -> cejas: la frente queda partida por una arista
  // horizontal y dos verticales (cresta del puente)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: backMat(i), pts: [H.t[i], H.t[j], H.m[j]] });
    faces.push({ mat: backMat(i), pts: [H.t[i], H.m[j], H.m[i]] });
    faces.push({ mat: backMat(i), pts: [H.m[i], H.m[j], H.b[j]] });
    faces.push({ mat: backMat(i), pts: [H.m[i], H.b[j], H.b[i]] });
  }

  // cejas -> límite blanco: la cara se parte con la arista del puente
  // (b1-w0 / b0-w7) y cada ojo queda sobre su faceta inclinada
  faces.push({ mat: 'coat', pts: [H.b[0], H.b[1], H.w[0]] });   // frente / puente derecho
  faces.push({ mat: 'coat', pts: [H.b[1], H.w[1], H.w[0]] });   // faceta del ojo derecho
  faces.push({ mat: 'coat', pts: [H.b[7], H.b[0], H.w[7]] });   // frente / puente izquierdo
  faces.push({ mat: 'coat', pts: [H.b[0], H.w[0], H.w[7]] });   // faceta del ojo izquierdo
  for (let i = 1; i <= 6; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: backMat(i), pts: [H.b[i], H.b[j], H.w[j]] });
    faces.push({ mat: backMat(i), pts: [H.b[i], H.w[j], H.w[i]] });
  }

  // límite blanco -> mandíbula: mejillas en punta, hocico y mentón (crema)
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
  const tc = [0, 1.100, -0.015], jc = [0, 0.686, -0.010];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: 'coat', pts: [tc, H.t[i], H.t[j]] });
    faces.push({ mat: 'cream', pts: [jc, H.j[i], H.j[j]] });
  }
  addPart('head', [0, 0.86, 0.05], faces);
}

// ---------------------------------------------------- BLOQUE DE NARIZ
// Bloque oscuro pentagonal sobre la punta del hocico (la cara blanca de la
// cabeza ya forma el hocico saliente): ancho arriba, punta abajo; la base se
// apoya sobre la cara y el lomo marrón agarra la luz.
{
  const bTL = [-0.068, 0.816, 0.310], bTR = [0.068, 0.816, 0.310];
  const bMR = [0.064, 0.788, 0.335], bBC = [0.000, 0.758, 0.356], bML = [-0.064, 0.788, 0.335];
  const fTL = [-0.046, 0.812, 0.398], fTR = [0.046, 0.812, 0.398];
  const fMR = [0.040, 0.789, 0.402], fBC = [0.000, 0.771, 0.398], fML = [-0.040, 0.789, 0.402];
  const cNose = [0, 0.790, 0.360];
  addPart('nose', cNose, [
    { mat: 'brown', pts: [bTL, bTR, fTR, fTL] },          // lomo
    { mat: 'dark', pts: [bTR, bMR, fMR, fTR] },
    { mat: 'dark', pts: [bMR, bBC, fBC, fMR] },
    { mat: 'dark', pts: [bBC, bML, fML, fBC] },
    { mat: 'dark', pts: [bML, bTL, fTL, fML] },
    { mat: 'dark', pts: [fTL, fTR, fMR, fBC, fML] },      // frente
  ]);
}

// ------------------------------------------------------------ OJOS EN GEMA
// Hexágono oscuro en gema baja sobre la faceta inclinada del ojo; la faceta
// superior usa marrón para el brillo de papel.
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
  const hu = 0.042, hv = 0.034, lift = 0.010;
  const ring = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k + Math.PI / 6;
    ring.push(add(c, add(scale(u, hu * Math.cos(a)), scale(v, hv * Math.sin(a)))));
  }
  const apex = add(c, scale(n, lift));
  const faces = [];
  for (let k = 0; k < 6; k++) {
    const p0 = ring[k], p1 = ring[(k + 1) % 6];
    let fn = norm(cross(sub(p1, p0), sub(apex, p0)));
    if (dot(fn, n) < 0) fn = scale(fn, -1);
    faces.push({ mat: fn[1] > 0.55 ? 'brown' : 'dark', pts: [p0, p1, apex] });
  }
  addPart(side > 0 ? 'eye-right' : 'eye-left', sub(c, scale(n, 0.05)), faces);
}
{
  const eyeR = [H.b[1], H.w[1], H.w[0]];
  const eyeL = [H.b[7], H.w[7], H.w[0]];
  makeEye(eyeR, 0.140, 0.848, 1);
  makeEye(eyeL, -0.140, 0.848, -1);
}

// ------------------------------------------------------------- OREJAS GRANDES
// Tetraedro de base triangular apoyada en la cabeza (adentro), con una cara
// frontal grande, el dorso y el canto interno. La cara frontal tiene un marco
// naranja y un panel interior marrón hundido (como el hueco de la oreja).
for (const s of [1, -1]) {
  const B1 = [0.050 * s, 1.068, 0.100];   // base interior-delantera (frente)
  const B2 = [0.258 * s, 0.930, 0.010];   // base exterior (arista del canto)
  const B3 = [0.050 * s, 1.060, -0.050];  // base interior-trasera (dorso)
  const TIP = [0.246 * s, 1.318, 0.000];
  let nF = norm(cross(sub(B2, B1), sub(TIP, B1)));
  if (nF[2] < 0) nF = scale(nF, -1);
  const G = scale(add(add(B1, B2), TIP), 1 / 3);
  const k = 0.64, d = 0.026;
  // inset(P) = G + k(P-G) - nF*d: homotecia + hundido; da marcos trapezoidales
  // planos (lados paralelos) alrededor del panel interior.
  const inset = (P) => sub(add(G, scale(sub(P, G), k)), scale(nF, d));
  const PA = inset(B1), PB = inset(B2), PT = inset(TIP);
  const dirFront = nF;
  const dirBack = [0.15 * s, -0.1, -1];
  const dirInner = [-s, 0, 0];
  const dirBase = [0, -1, 0];
  const faces = [
    // marco naranja de la cara frontal (3 trapecios planos)
    { mat: 'coat', dir: dirFront, pts: [B1, B2, PB, PA] },
    { mat: 'coat', dir: dirFront, pts: [B2, TIP, PT, PB] },
    { mat: 'coat', dir: dirFront, pts: [TIP, B1, PA, PT] },
    // panel interior marrón, hundido
    { mat: 'brown', dir: dirFront, pts: [PA, PB, PT] },
    // dorso, canto interno y base (las dos últimas quedan dentro de la cabeza)
    { mat: 'coat', dir: dirBack, pts: [B2, B3, TIP] },
    { mat: 'coat', dir: dirInner, pts: [B1, B3, TIP] },
    { mat: 'deep', dir: dirBase, pts: [B1, B2, B3] },
  ];
  addPart(s > 0 ? 'ear-right' : 'ear-left', [0.147 * s, 1.095, 0.016], faces);
}

// -------------------------------------------------------- COLA: RAÍZ + BOLA
// Raíz de la cola: segmento facetado que nace en el lomo bajo (detrás, no en
// el costado de la cadera), rodea la cadera a ras del suelo y entra en la
// bola. Anillos en rombo (arriba / afuera / abajo / adentro) barridos a lo
// largo de una polilínea; cada cara se orienta con la dirección radial de su
// anillo.
const TAIL_BALL_CENTER = [0.385, 0.160, 0.095]; // el zorro mira a +z; la bola
                                               // queda al lado de la pata delantera
{
  const path = [
    [0.055, 0.130, -0.235], // dentro del cuerpo (lomo bajo)
    [0.150, 0.108, -0.298], // asoma por atrás
    [0.285, 0.084, -0.286], // rodea el rincón trasero de la cadera
    [0.375, 0.072, -0.200], // costado de la cadera, a ras del suelo
    [0.412, 0.075, -0.085], // delante de la cadera
    [0.400, 0.112, 0.034],  // entra en la bola (anillo dentro de la esfera inscrita)
  ];
  const radii = [0.044, 0.056, 0.070, 0.080, 0.086, 0.064];
  const rings = path.map((C, i) => {
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(path.length - 1, i + 1)];
    let tx = next[0] - prev[0], tz = next[2] - prev[2];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    // normal horizontal que apunta lejos del eje del cuerpo (x=0, z=-0.05)
    let nx = tz, nz = -tx;
    if (nx * C[0] + nz * (C[2] + 0.05) < 0) { nx = -nx; nz = -nz; }
    const r = radii[i];
    return {
      C,
      pts: [
        [C[0], C[1] + r * 0.85, C[2]],                          // arriba
        [C[0] + nx * r, C[1], C[2] + nz * r],                   // afuera
        [C[0], Math.max(0.008, C[1] - r * 0.95), C[2]],         // abajo (piso)
        [C[0] - nx * r, C[1], C[2] - nz * r],                   // adentro
      ],
    };
  });
  const faces = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      const dir = add(
        add(sub(A.pts[k], A.C), sub(A.pts[j], A.C)),
        add(sub(B.pts[k], B.C), sub(B.pts[j], B.C)),
      );
      const mat = k === 2 ? 'deep' : 'coat'; // panza interna en tono profundo
      faces.push({ mat, dir, pts: [A.pts[k], A.pts[j], B.pts[j], B.pts[k]] });
    }
  }
  // tapas: la primera queda dentro del cuerpo y la última dentro de la bola
  faces.push({ mat: 'deep', dir: sub(rings[0].C, rings[1].C), pts: rings[0].pts });
  faces.push({ mat: 'coat', dir: sub(rings[rings.length - 1].C, rings[rings.length - 2].C), pts: rings[rings.length - 1].pts });
  addPart('tail-root', [0.25, 0.09, -0.15], faces);
}

// Icosaedro regular apoyado en el suelo, al lado de la pata delantera derecha
// (del espectador) y algo adelantado; base naranja y punta blanca mirando al
// frente/adentro.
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
  const R = 0.160;
  const center = TAIL_BALL_CENTER;
  const rx = 0.28, ry = 0.35;
  const rot = (p) => {
    const [x, y, z] = p;
    const y1 = y * Math.cos(rx) - z * Math.sin(rx);
    const z1 = y * Math.sin(rx) + z * Math.cos(rx);
    const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
    const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
    const sc = R / Math.hypot(x, y, z);
    return [center[0] + x2 * sc, center[1] + y1 * sc, center[2] + z2 * sc];
  };
  const iv = raw.map(rot);
  const tipDir = norm([-0.22, 0.36, 0.91]);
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
