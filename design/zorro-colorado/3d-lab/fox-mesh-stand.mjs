// Malla facetada (papercraft low-poly) del zorro colorado PARADO en 4 patas.
// Variante de fox-mesh.mjs para la compuerta T9 (S9): el mismo personaje (misma
// paleta, cabeza grande, orejas con panel marrón, ojos hexagonales, hocico y
// mejillas blancas en punta, nariz oscura, peto blanco, medias marrones) en
// postura cuadrúpeda: torso con cruz/cintura/cadera y peto en V, cuatro patas
// debajo, cuello con nuca en pendiente, y la cola continua tupida llevada
// atrás, levantada y con la punta blanca (sin arrastrar).
//
// Sistema: y arriba, suelo y=0, +z adelante (hacia el hocico), +x derecha del
// espectador en la vista de frente (izquierda del zorro). Altura total ~1.26
// (punta de las orejas), largo hocico→punta de cola ~1.88.
//
// La malla es un volumen cerrado por piezas; cada cara se orienta hacia afuera
// respecto al centro de su pieza (o con `dir` explícito en piezas cóncavas).

export const PALETTE_HEX = {
  coat: '#f08a2e',   // --fox-coat
  deep: '#c96a22',   // --fox-deep
  gold: '#ffb24d',   // --fox-gold
  cream: '#f7efe1',  // --fox-cream
  brown: '#824a28',  // --fox-brown
  dark: '#4a2c1b',   // --fox-dark
  mouth: '#3a1a12',  // interior de la boca (oculto con la boca cerrada)
  tongue: '#d9736e', // lengua (rosa)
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

// ================================================================ CABEZA
// La misma cabeza que la malla sentada (anillos t/m/b/w/j, mandíbula con boca,
// nariz, ojos hexagonales, orejas con panel marrón), trasladada a la altura del
// cuello: centro local (0, 0.86, 0.05) → mundo (0, 0.84, 0.41).
const HEAD_OFF = [0, -0.02, 0.36];
const HP = (p) => [p[0] + HEAD_OFF[0], p[1] + HEAD_OFF[1], p[2] + HEAD_OFF[2]];
function addPartHead(name, center, faces) {
  addPart(name, HP(center), faces.map((f) => ({ mat: f.mat, dir: f.dir, pts: f.pts.map(HP) })));
}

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

const LIP_Y = 0.750;
const enY = (a, b, y) => lerp3(a, b, (y - a[1]) / (b[1] - a[1]));
const Pc = enY(H.w[0], H.j[0], LIP_Y);
const Pd = enY(H.w[1], H.j[0], LIP_Y);
const Pe = enY(H.w[1], H.j[1], LIP_Y);
const Pd7 = enY(H.w[0], H.j[7], LIP_Y);
const Pe7 = enY(H.w[7], H.j[7], LIP_Y);

{
  const faces = [];
  const backMat = (i) => (i === 3 || i === 4 ? 'deep' : 'coat');
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: backMat(i), pts: [H.t[i], H.t[j], H.m[j]] });
    faces.push({ mat: backMat(i), pts: [H.t[i], H.m[j], H.m[i]] });
    faces.push({ mat: backMat(i), pts: [H.m[i], H.m[j], H.b[j]] });
    faces.push({ mat: backMat(i), pts: [H.m[i], H.b[j], H.b[i]] });
  }
  faces.push({ mat: 'coat', pts: [H.b[0], H.b[1], H.w[0]] });
  faces.push({ mat: 'coat', pts: [H.b[1], H.w[1], H.w[0]] });
  faces.push({ mat: 'coat', pts: [H.b[7], H.b[0], H.w[7]] });
  faces.push({ mat: 'coat', pts: [H.b[0], H.w[0], H.w[7]] });
  for (let i = 1; i <= 6; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: backMat(i), pts: [H.b[i], H.b[j], H.w[j]] });
    faces.push({ mat: backMat(i), pts: [H.b[i], H.w[j], H.w[i]] });
  }
  // mejillas en punta (crema)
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
  // frente del hocico partido en labio superior (cabeza) y mandíbula (jaw)
  faces.push({ mat: 'cream', pts: [H.w[0], H.w[1], Pd] });
  faces.push({ mat: 'cream', pts: [H.w[0], Pd, Pc] });
  faces.push({ mat: 'cream', pts: [H.w[1], Pd, Pe] });
  faces.push({ mat: 'cream', pts: [H.w[7], H.w[0], Pd7] });
  faces.push({ mat: 'cream', pts: [H.w[7], Pd7, Pe7] });
  faces.push({ mat: 'cream', pts: [H.w[0], Pc, Pd7] });
  const tc = [0, 1.100, -0.015], jc = [0, 0.686, -0.010];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    faces.push({ mat: 'coat', pts: [tc, H.t[i], H.t[j]] });
    faces.push({ mat: 'cream', pts: [jc, H.j[i], H.j[j]] });
  }
  addPartHead('head', [0, 0.86, 0.05], faces);
}

// Mandíbula y boca (misma construcción que la sentada).
const JAW = { hingeY: 0.7422, hingeZ: 0.185, lipY: 0.750 };
{
  const YT = JAW.hingeY;
  const Tc = [0.000, YT, 0.196];
  const Td = [0.095, YT, 0.180];
  const Td7 = [-0.095, YT, 0.180];
  const Te = [0.150, YT, 0.160];
  const Te7 = [-0.150, YT, 0.160];
  const dirAbajo = [0, -1, -0.15];
  const dirArriba = [0, 1, 0.15];
  const dirFrente = [0, -0.4, 0.92];
  const nud = (P, Tt) => lerp3(P, Tt, 0.07);
  const quads = [
    [nud(Pc, Tc), nud(Pd, Td), Td, Tc],
    [nud(Pd, Td), nud(Pe, Te), Te, Td],
    [nud(Pc, Tc), Tc, Td7, nud(Pd7, Td7)],
    [nud(Pd7, Td7), Td7, Te7, nud(Pe7, Te7)],
  ];
  addPartHead('mouth', [0, 0.72, 0.24], quads.map((q) => ({ mat: 'mouth', dir: dirAbajo, pts: q })));
  const jawFaces = [
    { mat: 'cream', dir: dirFrente, pts: [Pc, Pd, H.j[0]] },
    { mat: 'cream', dir: dirFrente, pts: [Pe, H.j[1], H.j[0]] },
    { mat: 'cream', dir: dirFrente, pts: [Pe, H.j[0], Pd] },
    { mat: 'cream', dir: dirFrente, pts: [Pe7, H.j[7], Pd7] },
    { mat: 'cream', dir: dirFrente, pts: [Pc, H.j[0], H.j[7]] },
    { mat: 'cream', dir: dirFrente, pts: [Pc, H.j[7], Pd7] },
  ];
  for (const q of quads) jawFaces.push({ mat: 'mouth', dir: dirArriba, pts: q });
  addPartHead('jaw', [0, 0.735, 0.22], jawFaces);
  addPartHead('tongue', [0, 0.73, 0.25], [
    { mat: 'tongue', dir: dirArriba, pts: [
      [-0.042, 0.7528, 0.290], [0.042, 0.7528, 0.290],
      [0.038, 0.7468, 0.228], [-0.038, 0.7468, 0.228],
    ] },
  ]);
}

// Nariz oscura pentagonal.
{
  const bTL = [-0.068, 0.816, 0.310], bTR = [0.068, 0.816, 0.310];
  const bMR = [0.064, 0.788, 0.335], bBC = [0.000, 0.758, 0.356], bML = [-0.064, 0.788, 0.335];
  const fTL = [-0.046, 0.812, 0.398], fTR = [0.046, 0.812, 0.398];
  const fMR = [0.040, 0.789, 0.402], fBC = [0.000, 0.771, 0.398], fML = [-0.040, 0.789, 0.402];
  addPartHead('nose', [0, 0.790, 0.360], [
    { mat: 'brown', pts: [bTL, bTR, fTR, fTL] },
    { mat: 'dark', pts: [bTR, bMR, fMR, fTR] },
    { mat: 'dark', pts: [bMR, bBC, fBC, fMR] },
    { mat: 'dark', pts: [bBC, bML, fML, fBC] },
    { mat: 'dark', pts: [bML, bTL, fTL, fML] },
    { mat: 'dark', pts: [fTL, fTR, fMR, fBC, fML] },
  ]);
}

// Ojos hexagonales en gema sobre la faceta inclinada del ojo.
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
  addPartHead(side > 0 ? 'eye-right' : 'eye-left', sub(c, scale(n, 0.05)), faces);
}
makeEye([H.b[1], H.w[1], H.w[0]], 0.140, 0.848, 1);
makeEye([H.b[7], H.w[7], H.w[0]], -0.140, 0.848, -1);

// Orejas grandes: tetraedro con marco naranja y panel interior marrón hundido.
for (const s of [1, -1]) {
  const B1 = [0.050 * s, 1.068, 0.100];
  const B2 = [0.258 * s, 0.930, 0.010];
  const B3 = [0.050 * s, 1.060, -0.050];
  const TIP = [0.246 * s, 1.318, 0.000];
  let nF = norm(cross(sub(B2, B1), sub(TIP, B1)));
  if (nF[2] < 0) nF = scale(nF, -1);
  const G = scale(add(add(B1, B2), TIP), 1 / 3);
  const k = 0.64, d = 0.026;
  const inset = (P) => sub(add(G, scale(sub(P, G), k)), scale(nF, d));
  const PA = inset(B1), PB = inset(B2), PT = inset(TIP);
  const dirFront = nF;
  const dirBack = [0.15 * s, -0.1, -1];
  const dirInner = [-s, 0, 0];
  const dirBase = [0, -1, 0];
  addPartHead(s > 0 ? 'ear-right' : 'ear-left', [0.147 * s, 1.095, 0.016], [
    { mat: 'coat', dir: dirFront, pts: [B1, B2, PB, PA] },
    { mat: 'coat', dir: dirFront, pts: [B2, TIP, PT, PB] },
    { mat: 'coat', dir: dirFront, pts: [TIP, B1, PA, PT] },
    { mat: 'brown', dir: dirFront, pts: [PA, PB, PT] },
    { mat: 'coat', dir: dirBack, pts: [B2, B3, TIP] },
    { mat: 'coat', dir: dirInner, pts: [B1, B3, TIP] },
    { mat: 'deep', dir: dirBase, pts: [B1, B2, B3] },
  ]);
}

// ================================================================== CUELLO
// Tres anillos hexagonales (hombros → medio → base de la cabeza): el primero
// queda dentro del cuerpo, el último dentro de la cabeza. La nuca sube en
// pendiente desde la cruz hasta el cráneo y las dos caras de la garganta son
// crema (siguen el peto blanco bajo el mentón).
{
  const U = [1, 0, 0];
  const st = [
    { c: [0, 0.470, 0.170], rx: 0.175, ry: 0.185 }, // dentro de los hombros
    { c: [0, 0.600, 0.260], rx: 0.152, ry: 0.165 }, // medio
    { c: [0, 0.720, 0.340], rx: 0.138, ry: 0.150 }, // dentro de la cabeza
  ];
  const rings = st.map((q, i) => {
    const prev = st[Math.max(0, i - 1)].c, next = st[Math.min(st.length - 1, i + 1)].c;
    const axis = norm(sub(next, prev));
    const W = norm(cross(axis, U)); // "arriba-atrás" del cuello
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 2 - (k * Math.PI) / 3;
      pts.push(add(q.c, add(scale(U, Math.cos(a) * q.rx), scale(W, Math.sin(a) * q.ry))));
    }
    return { c: q.c, pts };
  });
  const faces = [];
  for (let b = 0; b < rings.length - 1; b++) {
    const A = rings[b], B = rings[b + 1];
    for (let k = 0; k < 6; k++) {
      const j = (k + 1) % 6;
      const dir = add(sub(scale(add(A.pts[k], A.pts[j]), 0.5), A.c), sub(scale(add(B.pts[k], B.pts[j]), 0.5), B.c));
      const mat = (k === 2 || k === 3) ? 'cream' : 'coat';
      faces.push({ mat, dir, pts: [A.pts[k], A.pts[j], B.pts[j], B.pts[k]] });
    }
  }
  faces.push({ mat: 'cream', dir: sub(rings[0].c, rings[1].c), pts: rings[0].pts });
  faces.push({ mat: 'coat', dir: sub(rings[2].c, rings[1].c), pts: rings[2].pts });
  addPart('neck', [0, 0.60, 0.26], faces);
}

// ================================================================== CUERPO
// Torso horizontal con perfil de decágono en el plano xy, siete estaciones del
// pecho a la grupa: cruz alta en los hombros, cintura recogida, cadera con
// volumen (bulge de la pierna) y grupa redondeada. El frente del pecho es la
// tapa del cuerpo; encima va la placa del peto en V (`bib`).
{
  // perfil unidad (x, y) en sentido horario desde arriba
  const PROF = [
    [0.00, 1.00], [0.62, 0.86], [0.98, 0.35], [0.92, -0.42], [0.48, -0.92],
    [0.00, -1.00], [-0.48, -0.92], [-0.92, -0.42], [-0.98, 0.35], [-0.62, 0.86],
  ];
  const rings = [
    { z: 0.285, yc: 0.500, w: 0.142, hh: 0.142 }, // pecho (frente)
    { z: 0.200, yc: 0.500, w: 0.205, hh: 0.185 }, // hombros / cruz (arriba 0.685)
    { z: 0.070, yc: 0.495, w: 0.215, hh: 0.166 }, // costillas (arriba 0.661)
    { z: -0.060, yc: 0.490, w: 0.198, hh: 0.150 }, // cintura recogida (arriba 0.640)
    { z: -0.170, yc: 0.492, w: 0.207, hh: 0.158 }, // cadera delantera
    { z: -0.265, yc: 0.500, w: 0.226, hh: 0.170 }, // cadera / muslo (arriba 0.670)
    { z: -0.345, yc: 0.505, w: 0.152, hh: 0.130 }, // grupa (arriba 0.635)
  ];
  const lv = rings.map((r) => PROF.map(([ux, uy]) => [r.w * ux, r.yc + r.hh * uy, r.z]));
  const faces = [];
  for (let b = 0; b < lv.length - 1; b++) {
    const f = lv[b], bk = lv[b + 1];
    for (let k = 0; k < PROF.length; k++) {
      const j = (k + 1) % PROF.length;
      const mat = (k >= 3 && k <= 6) ? 'deep' : 'coat'; // panza en tono profundo
      faces.push({ mat, pts: [f[k], f[j], bk[j], bk[k]] });
    }
  }
  // tapa del pecho (el peto en V va encima) y tapa de la grupa
  const chestC = [0, 0.500, 0.300];
  const rumpC = [0, 0.505, -0.360];
  for (let k = 0; k < PROF.length; k++) {
    const j = (k + 1) % PROF.length;
    faces.push({ mat: 'coat', pts: [chestC, lv[0][k], lv[0][j]] });
    faces.push({ mat: 'coat', pts: [rumpC, lv[lv.length - 1][k], lv[lv.length - 1][j]] });
  }
  addPart('body', [0, 0.46, -0.02], faces);
}

// ============================================================== PETO EN V
// Placa blanca en V sobre el frente del pecho: arranca ancha bajo la garganta
// crema, se abre en los hombros y baja en punta entre las patas delanteras.
{
  const RIDGE = 0.020;
  const rows = [
    { y: 0.585, hw: 0.088, z: 0.287 },
    { y: 0.480, hw: 0.140, z: 0.289 },
    { y: 0.395, hw: 0.088, z: 0.289 },
  ];
  const rowPts = rows.map((r) => ({
    l: [-r.hw, r.y, r.z],
    c: [0, r.y, r.z + RIDGE],
    r: [r.hw, r.y, r.z],
  }));
  const tip = [0, 0.342, 0.276 + RIDGE * 0.6];
  const faces = [];
  for (let k = 0; k < rowPts.length - 1; k++) {
    const lo = rowPts[k], hi = rowPts[k + 1];
    faces.push({ mat: 'cream', pts: [lo.l, lo.c, hi.c, hi.l] });
    faces.push({ mat: 'cream', pts: [lo.c, lo.r, hi.r, hi.c] });
  }
  const last = rowPts[rowPts.length - 1];
  faces.push({ mat: 'cream', pts: [last.l, last.c, tip] });
  faces.push({ mat: 'cream', pts: [last.c, last.r, tip] });
  addPart('bib', [0, 0.44, 0.20], faces);
}

// ============================================================ PATAS DELANTERAS
// Prismas de 5 caras (arista frontal), homotéticos (caras laterales planas).
// Rectas bajo el hombro; media marrón desde y=0.185 y pata marrón.
const LEG_SHAPE = [
  [0, 1.45], [1, 0.62], [1, -1.25], [-1, -1.25], [-1, 0.62],
];
const PAW_SHAPE = [
  [0, 1.15], [1, 0.80], [1, -1.15], [-1, -1.15], [-1, 0.80],
];
function legRing(cx, r) {
  return (r.shape ?? LEG_SHAPE).map(([u, v]) => [cx + u * r.hw, r.y, r.zc + v * r.hw]);
}
function buildLeg(name, cx, rings, matsByBand, center) {
  const lv = rings.map((r) => legRing(cx, r));
  const faces = [];
  for (let b = 0; b < lv.length - 1; b++) {
    const lo = lv[b], hi = lv[b + 1];
    const mats = matsByBand[b];
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5;
      faces.push({ mat: mats[i], pts: [lo[i], lo[j], hi[j], hi[i]] });
    }
  }
  const cTop = [cx, rings[0].y, rings[0].zc];
  const cBot = [cx, rings[rings.length - 1].y, rings[rings.length - 1].zc];
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5;
    faces.push({ mat: matsByBand[0][0], pts: [cTop, lv[0][i], lv[0][j]] });
    faces.push({ mat: 'brown', pts: [cBot, lv[lv.length - 1][i], lv[lv.length - 1][j]] });
  }
  addPart(name, center, faces);
}
const COAT_LEG = ['coat', 'deep', 'deep', 'deep', 'coat'];
const BROWN_LEG = ['brown', 'brown', 'brown', 'brown', 'brown'];
for (const s of [1, -1]) {
  const cx = 0.125 * s;
  buildLeg(s > 0 ? 'leg-right' : 'leg-left', cx, [
    { y: 0.450, hw: 0.058, zc: 0.175 }, // dentro del pecho
    { y: 0.200, hw: 0.055, zc: 0.185 }, // borde de la media
    { y: 0.060, hw: 0.057, zc: 0.190 }, // tobillo
    { y: 0.000, hw: 0.072, zc: 0.200, shape: PAW_SHAPE }, // pata
  ], [COAT_LEG, BROWN_LEG, BROWN_LEG], [cx, 0.22, 0.19]);
}

// ============================================================= PATAS TRASERAS
// Pierna en Z: muslo adelante-abajo hasta la rodilla, corvejón atrás y abajo,
// y caña al frente hasta la pata. Media marrón desde el corvejón.
for (const s of [1, -1]) {
  const cx = 0.145 * s;
  buildLeg(s > 0 ? 'hind-right' : 'hind-left', cx, [
    { y: 0.440, hw: 0.060, zc: -0.200 }, // dentro de la cadera
    { y: 0.305, hw: 0.056, zc: -0.135 }, // rodilla (adelante)
    { y: 0.165, hw: 0.050, zc: -0.225 }, // corvejón (atrás)
    { y: 0.055, hw: 0.052, zc: -0.205 }, // tobillo
    { y: 0.000, hw: 0.066, zc: -0.195, shape: PAW_SHAPE }, // pata
  ], [COAT_LEG, COAT_LEG, BROWN_LEG, BROWN_LEG], [cx, 0.22, -0.20]);
}

// =========================================================== COLA (continua)
// La misma cola de tubo hexagonal que crece de la base fina (0.026) a la punta
// bushy blanca (0.118), llevada atrás y levantada en curva (no arrastra): sale
// de la grupa, baja un poco y sube con la punta blanca mirando arriba/atrás.
const TAIL_PATH = [
  [0.020, 0.535, -0.270], // dentro de la grupa
  [0.048, 0.528, -0.360],
  [0.085, 0.505, -0.465],
  [0.120, 0.478, -0.580],
  [0.150, 0.465, -0.700],
  [0.170, 0.482, -0.820],
  [0.178, 0.530, -0.925], // bushy máximo
  [0.170, 0.600, -0.990],
];
const TAIL_RADII = [0.046, 0.070, 0.094, 0.110, 0.122, 0.128, 0.126, 0.098];
const TAIL_TIP = [0.158, 0.676, -1.032];
const TAIL_TIPDIR = [0.10, 0.58, -0.80];
{
  const n = TAIL_PATH.length;
  const rings = TAIL_PATH.map((C, i) => {
    const prev = TAIL_PATH[Math.max(0, i - 1)];
    const next = TAIL_PATH[Math.min(n - 1, i + 1)];
    const Tt = norm(sub(next, prev));
    let S = cross([0, 1, 0], Tt);
    if (Math.hypot(S[0], S[1], S[2]) < 1e-4) S = cross([1, 0, 0], Tt);
    S = norm(S);
    const U = norm(cross(Tt, S));
    const r = TAIL_RADII[i];
    const pts = [];
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 2 - (k * Math.PI) / 3;
      pts.push(add(C, add(scale(S, Math.cos(a) * r), scale(U, Math.sin(a) * r))));
    }
    return { C, pts };
  });
  const tip = TAIL_TIP;
  const tipDir = norm(TAIL_TIPDIR);
  const faces = [];
  const matFor = (dir, segIdx) => {
    const nr = norm(dir);
    if (segIdx >= 3 && dot(nr, tipDir) > 0.02) return 'cream';
    if (nr[1] < -0.55) return 'deep';
    return 'coat';
  };
  for (let i = 0; i < n - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let k = 0; k < 6; k++) {
      const j = (k + 1) % 6;
      const midA = scale(add(A.pts[k], A.pts[j]), 0.5);
      const midB = scale(add(B.pts[k], B.pts[j]), 0.5);
      const dir = sub(add(scale(midA, 0.5), scale(midB, 0.5)), scale(add(A.C, B.C), 0.5));
      faces.push({ mat: matFor(dir, i), dir, pts: [A.pts[k], A.pts[j], B.pts[j], B.pts[k]] });
    }
  }
  const last = rings[n - 1];
  const fwd = norm(sub(tip, last.C));
  for (let k = 0; k < 6; k++) {
    const j = (k + 1) % 6;
    const mid = scale(add(last.pts[k], last.pts[j]), 0.5);
    const dir = add(sub(mid, last.C), scale(fwd, 0.06));
    faces.push({ mat: matFor(dir, 99), dir, pts: [last.pts[k], last.pts[j], tip] });
  }
  faces.push({ mat: 'deep', dir: sub(rings[0].C, rings[1].C), pts: rings[0].pts });
  addPart('tail', [0.10, 0.52, -0.62], faces);
}

// ------------------------------------------------------------------ EXPORT
export const FOX = {
  vertices: V,
  triangles: T,
  paletteHex: PALETTE_HEX,
  materials: Object.fromEntries(Object.entries(PALETTE_HEX).map(([k, v]) => [k, hexToRgb01(v)])),
  parts,
  // Datos de la cola y la mandíbula (mundo) para regiones del rig/atlas.
  jaw: {
    hingeWorld: [0, JAW.hingeY + HEAD_OFF[1], JAW.hingeZ + HEAD_OFF[2]],
    lipY: JAW.lipY + HEAD_OFF[1],
    parts: ['jaw', 'tongue'],
    maxAngleRad: 0.56,
  },
  tail: {
    pathWorld: TAIL_PATH,
    radiiWorld: TAIL_RADII,
    tipWorld: TAIL_TIP,
    bushyCenterWorld: TAIL_PATH[TAIL_PATH.length - 2],
    bushyRadiusWorld: TAIL_RADII[TAIL_RADII.length - 2],
  },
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
