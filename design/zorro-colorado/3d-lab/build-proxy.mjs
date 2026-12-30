// Malla proxy 3D del zorro para el rig WebGL tipo collie (T4).
//
// La malla es una cáscara cerrada (tapa frontal + tapa trasera + canto) sobre
// una grilla regular en (x, y) del espacio del mundo del zorro; la z de cada
// vértice sale de lanzar un rayo en z contra la malla real (fox-mesh.mjs):
// z_front = máximo z que toca la malla en ese (x, y); z_back = mínimo. Una
// celda entra si algún punto de su subgrilla 5×5 cae dentro de la silueta, así
// que la cáscara cubre el volumen y su proyección contiene la silueta real en
// cualquier yaw (el shader descarta con el alfa del atlas lo que sobra).
//
// Espacio de los vértices: `p` (el atributo `p` del shader tipo collie):
//   q = p * 440        (q = world * 440 + [0, -265.98, 0])
//   p = world - [0, 0.6045, 0]   → el zorro queda centrado en la ventana
//                                  vertical del lookup (y ∈ [-332, 380]).
//
// Formato de fox-proxy-mesh.bin (idéntico a collie.bin):
//   bytes 0..1: u16 vertexCount
//   bytes 2..3: u16 indexCount
//   luego vertexCount*3 int16 little-endian: p * 32768 (normalizados, es el
//     atributo p normalizado que usa `vertexAttribPointer(SHORT, true)`)
//   luego indexCount u16 little-endian: índices de triángulos (3 por triángulo)
//
// Uso: node design/zorro-colorado/3d-lab/build-proxy.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOX } from './fox-mesh.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

export const Q_SCALE = 440;
export const P0Y = 0.6045;                 // world -> p: p.y = world.y - P0Y
export const Q_Y_OFFSET = -P0Y * Q_SCALE;  // -265.98: q.y = world.y*440 - 265.98

export const PROXY_CFG = {
  cell: 0.024,      // tamaño de celda de la grilla en unidades del mundo
  subsample: 5,     // subgrilla por celda para decidir si la celda entra
  zPadFront: 0.006, // margen hacia adelante de la tapa frontal
  zPadBack: 0.006,  // margen hacia atrás de la tapa trasera
};

const worldToQ = (w) => [w[0] * Q_SCALE, w[1] * Q_SCALE + Q_Y_OFFSET, w[2] * Q_SCALE];
const worldToP = (w) => [w[0], w[1] - P0Y, w[2]];

export function buildProxy(cfg = PROXY_CFG) {
  const V = FOX.vertices;
  const T = FOX.triangles;
  const h = cfg.cell;

  // --- bounding box del zorro en el mundo, con un margen de una celda
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const v of V) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); }
  const x0 = mn[0] - h, y0 = mn[1] - h;
  const nx = Math.ceil((mx[0] + h - x0) / h) + 1;
  const ny = Math.ceil((mx[1] + h - y0) / h) + 1;
  const cw = nx - 1, ch = ny - 1;
  const gx = (i) => x0 + i * h;
  const gy = (j) => y0 + j * h;

  // --- triángulos con bbox 2D para los tests de proyección / rayos en z
  const tri2 = T.map((t) => {
    const a = V[t.a], b = V[t.b], c = V[t.c];
    return {
      a, b, c,
      minx: Math.min(a[0], b[0], c[0]), maxx: Math.max(a[0], b[0], c[0]),
      miny: Math.min(a[1], b[1], c[1]), maxy: Math.max(a[1], b[1], c[1]),
    };
  });
  const bary2 = (t, x, y) => {
    const { a, b, c } = t;
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-12) return null;
    const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
    const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
    const w = 1 - u - v;
    if (u < -1e-9 || v < -1e-9 || w < -1e-9) return null;
    return [u, v, w];
  };
  const hit2D = (x, y) => {
    for (const t of tri2) {
      if (x < t.minx - 1e-9 || x > t.maxx + 1e-9 || y < t.miny - 1e-9 || y > t.maxy + 1e-9) continue;
      if (bary2(t, x, y)) return true;
    }
    return false;
  };
  const zRangeAt = (x, y) => {
    let zMax = -Infinity, zMin = Infinity;
    for (const t of tri2) {
      if (x < t.minx - 1e-9 || x > t.maxx + 1e-9 || y < t.miny - 1e-9 || y > t.maxy + 1e-9) continue;
      const bc = bary2(t, x, y);
      if (!bc) continue;
      const z = bc[0] * t.a[2] + bc[1] * t.b[2] + bc[2] * t.c[2];
      if (z > zMax) zMax = z;
      if (z < zMin) zMin = z;
    }
    return zMax === -Infinity ? null : [zMax, zMin];
  };

  // --- celdas incluidas (subgrilla 5×5) y rango z de respaldo por celda
  const cellIn = new Uint8Array(cw * ch);
  const cellZ = new Float64Array(cw * ch * 2).fill(0);
  const cellZn = new Uint8Array(cw * ch);
  const S = cfg.subsample;
  let included = 0;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      let hit = false;
      let zfSum = 0, zbSum = 0, zN = 0;
      for (let sj = 0; sj < S && !hit; sj++) {
        for (let si = 0; si < S && !hit; si++) {
          const x = gx(i) + ((si + 0.5) / S) * h;
          const y = gy(j) + ((sj + 0.5) / S) * h;
          for (const t of tri2) {
            if (x < t.minx - 1e-9 || x > t.maxx + 1e-9 || y < t.miny - 1e-9 || y > t.maxy + 1e-9) continue;
            const bc = bary2(t, x, y);
            if (!bc) continue;
            hit = true;
            const z = bc[0] * t.a[2] + bc[1] * t.b[2] + bc[2] * t.c[2];
            zfSum += z; zbSum += z; zN++;
            break; // alcanza con el primer triángulo que tapa el punto
          }
        }
      }
      if (hit) {
        const idx = j * cw + i;
        cellIn[idx] = 1;
        cellZ[idx * 2] = zfSum / zN;
        cellZ[idx * 2 + 1] = zbSum / zN;
        cellZn[idx] = 1;
        included++;
      }
    }
  }

  // --- nodos activos (esquinas de celdas incluidas) y su z (rayo en z)
  const nodeAct = new Uint8Array(nx * ny);
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      if (!cellIn[j * cw + i]) continue;
      nodeAct[j * nx + i] = 1;
      nodeAct[j * nx + i + 1] = 1;
      nodeAct[(j + 1) * nx + i] = 1;
      nodeAct[(j + 1) * nx + i + 1] = 1;
    }
  }
  const nf = new Float64Array(nx * ny).fill(NaN);
  const nb = new Float64Array(nx * ny).fill(NaN);
  let activeNodes = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i;
      if (!nodeAct[n]) continue;
      activeNodes++;
      const zr = zRangeAt(gx(i), gy(j));
      if (zr) { nf[n] = zr[0]; nb[n] = zr[1]; }
    }
  }
  // nodos activos sin impacto directo: promedio de vecinos con impacto (anillos 1..3)
  // y, si no hay, z de la celda incluida adyacente.
  for (let pass = 0; pass < 3; pass++) {
    const src = { f: Float64Array.from(nf), b: Float64Array.from(nb) };
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const n = j * nx + i;
        if (!nodeAct[n] || !Number.isNaN(nf[n])) continue;
        let fs = 0, bs = 0, cnt = 0;
        for (let r = 1; r <= 2; r++) {
          for (let dj = -r; dj <= r; dj++) {
            for (let di = -r; di <= r; di++) {
              if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
              const ii = i + di, jj = j + dj;
              if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
              const m = jj * nx + ii;
              if (!Number.isNaN(src.f[m])) { fs += src.f[m]; bs += src.b[m]; cnt++; }
            }
          }
          if (cnt) break;
        }
        if (cnt) { nf[n] = fs / cnt; nb[n] = bs / cnt; }
      }
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i;
      if (!nodeAct[n] || !Number.isNaN(nf[n])) continue;
      // último recurso: z de las celdas incluidas que tocan el nodo
      let fs = 0, bs = 0, cnt = 0;
      for (let dj = -1; dj <= 0; dj++) {
        for (let di = -1; di <= 0; di++) {
          const ci = i + di, cj = j + dj;
          if (ci < 0 || cj < 0 || ci >= cw || cj >= ch) continue;
          const k = cj * cw + ci;
          if (cellZn[k]) { fs += cellZ[k * 2]; bs += cellZ[k * 2 + 1]; cnt++; }
        }
      }
      if (cnt) { nf[n] = fs / cnt; nb[n] = bs / cnt; } else { nf[n] = 0; nb[n] = 0; }
    }
  }

  // --- vértices: por nodo activo, uno frontal y uno trasero (p space)
  const nodeVid = new Int32Array(nx * ny).fill(-1);
  const pVerts = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i;
      if (!nodeAct[n]) continue;
      const x = gx(i), y = gy(j);
      const zf = nf[n] + cfg.zPadFront;
      const zb = Math.min(nf[n], nb[n]) - cfg.zPadBack;
      nodeVid[n] = pVerts.length;
      pVerts.push(worldToP([x, y, zf]));
      pVerts.push(worldToP([x, y, zb]));
    }
  }

  // --- triángulos: tapa frontal (+z), tapa trasera (-z) y canto
  const tris = [];
  const F = (n) => nodeVid[n];
  const B = (n) => nodeVid[n] + 1;
  const cellAt = (i, j) => (i < 0 || j < 0 || i >= cw || j >= ch ? 0 : cellIn[j * cw + i]);
  let rimEdges = 0;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      if (!cellIn[j * cw + i]) continue;
      const a = j * nx + i;            // (i, j)
      const b = j * nx + (i + 1);      // (i+1, j)
      const c = (j + 1) * nx + (i + 1);// (i+1, j+1)
      const d = (j + 1) * nx + i;      // (i, j+1)
      // tapa frontal (normal +z)
      tris.push(F(a), F(b), F(c), F(a), F(c), F(d));
      // tapa trasera (normal -z)
      tris.push(B(a), B(d), B(c), B(a), B(c), B(b));
      // canto: aristas CCW (a→b, b→c, c→d, d→a) que dan a una celda vacía
      const edges = [
        [a, b, cellAt(i, j - 1)],
        [b, c, cellAt(i + 1, j)],
        [c, d, cellAt(i, j + 1)],
        [d, a, cellAt(i - 1, j)],
      ];
      for (const [n0, n1, neigh] of edges) {
        if (neigh) continue;
        rimEdges++;
        tris.push(F(n0), B(n0), B(n1), F(n0), B(n1), F(n1));
      }
    }
  }

  // --- bounds
  const bP = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const p of pVerts) for (let k = 0; k < 3; k++) { bP.min[k] = Math.min(bP.min[k], p[k]); bP.max[k] = Math.max(bP.max[k], p[k]); }
  const bQ = {
    min: bP.min.map((v, k) => round3(v * Q_SCALE)),
    max: bP.max.map((v, k) => round3(v * Q_SCALE)),
  };
  return {
    vertices: pVerts,
    triangles: tris,
    stats: {
      vertices: pVerts.length,
      triangles: tris.length / 3,
      indexCount: tris.length,
      gridCols: nx,
      gridRows: ny,
      cells: cw * ch,
      includedCells: included,
      activeNodes,
      rimEdges,
      cell: h,
      zPadFront: cfg.zPadFront,
      zPadBack: cfg.zPadBack,
    },
    boundsP: { min: bP.min.map(round3), max: bP.max.map(round3) },
    boundsQ: bQ,
    includedCellSet: { cellIn, cw, ch, nx, ny, x0, y0, h },
  };
}

function round3(v) { return Math.round(v * 1000) / 1000; }

// ------------------------------------------------------------------ .bin
export function encodeProxyBin(proxy) {
  const nv = proxy.stats.vertices;
  const nidx = proxy.stats.indexCount;
  if (nv > 65535 || nidx > 65535) throw new Error('la malla proxy no entra en índices u16');
  const buf = Buffer.alloc(4 + nv * 6 + nidx * 2);
  buf.writeUInt16LE(nv, 0);
  buf.writeUInt16LE(nidx, 2);
  for (let i = 0; i < nv; i++) {
    const p = proxy.vertices[i];
    for (let k = 0; k < 3; k++) {
      const q = Math.max(-1, Math.min(1, p[k]));
      buf.writeInt16LE(Math.round(q * 32767), 4 + i * 6 + k * 2);
    }
  }
  const off = 4 + nv * 6;
  for (let i = 0; i < nidx; i++) buf.writeUInt16LE(proxy.triangles[i], off + i * 2);
  return buf;
}

export function proxyMeta(proxy) {
  return {
    format: 'fox-proxy-mesh v1',
    bin: 'fox-proxy-mesh.bin',
    layout: {
      header: 'u16 vertexCount, u16 indexCount (little-endian)',
      vertices: 'int16[vertexCount*3] = p * 32767 (atributo p normalizado, como collie.bin)',
      indices: 'u16[indexCount], 3 por triángulo',
      bytes: 4 + proxy.stats.vertices * 6 + proxy.stats.indexCount * 2,
    },
    vertexCount: proxy.stats.vertices,
    indexCount: proxy.stats.indexCount,
    triangleCount: proxy.stats.triangles,
    space: 'model-p: es el atributo `p` del shader; q = p * 440',
    qScale: Q_SCALE,
    worldToP: 'p = world - [0, 0.6045, 0]',
    pToWorld: 'world = p + [0, 0.6045, 0]',
    worldToQ: 'q = world * 440 + [0, -265.98, 0] = p * 440',
    boundsP: proxy.boundsP,
    boundsQ: proxy.boundsQ,
    grid: {
      cell: proxy.stats.cell,
      cols: proxy.stats.gridCols,
      rows: proxy.stats.gridRows,
      includedCells: proxy.stats.includedCells,
      activeNodes: proxy.stats.activeNodes,
      rimEdges: proxy.stats.rimEdges,
      zPadFront: proxy.stats.zPadFront,
      zPadBack: proxy.stats.zPadBack,
      note: 'cáscara cerrada: tapa frontal (z máximo) + tapa trasera (z mínimo) + canto; una celda entra si su subgrilla 5×5 toca la silueta',
    },
    atlas: 'ver fox-atlas.json (mismo directorio)',
  };
}

function main() {
  const t0 = Date.now();
  const proxy = buildProxy();
  const bin = encodeProxyBin(proxy);
  const meta = proxyMeta(proxy);
  const binPath = join(HERE, 'fox-proxy-mesh.bin');
  const jsonPath = join(HERE, 'fox-proxy-mesh.json');
  writeFileSync(binPath, bin);
  writeFileSync(jsonPath, JSON.stringify(meta, null, 2) + '\n');
  const s = proxy.stats;
  console.log(`proxy: ${s.vertices} vértices, ${s.triangles} triángulos (${s.indexCount} índices), grilla ${s.gridCols}x${s.gridRows} celda=${s.cell}, celdas=${s.includedCells}/${s.cells}, canto=${s.rimEdges} aristas`);
  console.log(`bounds p: x ${proxy.boundsP.min[0]}..${proxy.boundsP.max[0]}, y ${proxy.boundsP.min[1]}..${proxy.boundsP.max[1]}, z ${proxy.boundsP.min[2]}..${proxy.boundsP.max[2]}`);
  console.log(`bounds q: x ${proxy.boundsQ.min[0]}..${proxy.boundsQ.max[0]}, y ${proxy.boundsQ.min[1]}..${proxy.boundsQ.max[1]}, z ${proxy.boundsQ.min[2]}..${proxy.boundsQ.max[2]}`);
  console.log(`escrito: ${binPath} (${(bin.length / 1024).toFixed(1)} KB), ${jsonPath}`);
  console.log(`total ${Date.now() - t0} ms`);
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) main();
