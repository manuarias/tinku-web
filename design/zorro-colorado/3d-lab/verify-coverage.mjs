// Verificación objetiva de T4: lee los artefactos escritos (fox-atlas.png,
// fox-proxy-mesh.bin, fox-atlas.json) y comprueba:
//   1. que la malla proxy cubra la silueta real (alfa del atlas) en los 40 yaw
//      (recall >= 0.99 por frame), reportando recall / precisión / IoU;
//   2. que los frames cambien con el yaw (no haya frames repetidos);
//   3. que el índice de yaw k corresponda a la vista esperada (0 = frente,
//      10 = perfil 90°, 20 = espalda; el hocico oscuro se proyecta donde dice
//      la fórmula del lookup).
//
// Uso: node design/zorro-colorado/3d-lab/verify-coverage.mjs
// Sale con código 1 si alguna comprobación falla.

import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { POSES, makePose, FRAME_W, FRAME_H, COLS, ROWS, YAW_COUNT, YAW_STEP_DEG } from './bake-atlas.mjs';
import { WEBP_POSES, PRESUPUESTO_BYTES } from './encode-webp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
// Pose: sentado (por defecto) o parado (--stand).
const POSE_NAME = process.argv.includes('--stand') ? 'stand' : 'sit';
const POSE_DEF = POSES[POSE_NAME];
const POSE = makePose(POSE_DEF);
const { toView, screenU, screenV, qOfWorld } = POSE;

// ------------------------------------------------------------ PNG (RGBA/RGB)
function decodePNG(file) {
  const buf = readFileSync(file);
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('no es PNG: ' + file);
  let off = 8, w = 0, h = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error('bitDepth no soportado: ' + bitDepth);
  const ch = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!ch) throw new Error('colorType no soportado: ' + colorType);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = new Uint8Array(w * h * ch);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    if (f !== 0) throw new Error('filtro PNG no soportado: ' + f + ' (el lab escribe filtro 0)');
    out.set(raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride), y * stride);
  }
  return { w, h, ch, data: out };
}

// ------------------------------------- proxy .bin v2 (posiciones + pesos + índices)
function decodeProxyBin(file, qScale) {
  const buf = readFileSync(file);
  const nv = buf.readUInt16LE(0);
  const nidx = buf.readUInt16LE(2);
  const nch = buf.readUInt16LE(4);
  const expected = 8 + nv * 6 + nv * nch + nidx * 2;
  if (buf.length !== expected) throw new Error(`tamaño .bin inesperado: ${buf.length} != ${expected}`);
  const q = new Float64Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) q[i] = (buf.readInt16LE(8 + i * 2) / 32767) * qScale; // p*qScale = q
  const wOff = 8 + nv * 6;
  const weights = new Uint8Array(nv * nch);
  for (let i = 0; i < nv * nch; i++) weights[i] = buf.readUInt8(wOff + i);
  const idx = new Uint16Array(nidx);
  for (let i = 0; i < nidx; i++) idx[i] = buf.readUInt16LE(wOff + nv * nch + i * 2);
  return { nv, nidx, nch, q, weights, idx };
}

// ---------------------------------------------------- rasterizado de cobertura
// Máscara de cobertura de la malla proxy a 1 muestra por píxel del frame (lado
// de la cámara, sin culling: como el rig, que dibuja con depth test y sin cull).
function proxyMask(proxy, k) {
  const view = toView(k);
  const n = proxy.nv;
  const px = new Float32Array(n), py = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = view([proxy.q[i * 3], proxy.q[i * 3 + 1], proxy.q[i * 3 + 2]]);
    px[i] = screenU(v[0]);
    py[i] = screenV(v[1]);
  }
  const mask = new Uint8Array(FRAME_W * FRAME_H);
  for (let t = 0; t < proxy.nidx; t += 3) {
    const a = proxy.idx[t], b = proxy.idx[t + 1], c = proxy.idx[t + 2];
    const x0 = px[a], y0 = py[a], x1 = px[b], y1 = py[b], x2 = px[c], y2 = py[c];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-9) continue;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxx = Math.min(FRAME_W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxy = Math.min(FRAME_H - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const cx = x + 0.5, cy = y + 0.5;
        const b0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
        const b1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
        const b2 = 1 - b0 - b1;
        if (b0 >= -1e-6 && b1 >= -1e-6 && b2 >= -1e-6) mask[y * FRAME_W + x] = 1;
      }
    }
  }
  return mask;
}

function frameAlpha(atlas, k) {
  const mask = new Uint8Array(FRAME_W * FRAME_H);
  const cx = (k % COLS) * FRAME_W;
  const cy = Math.floor(k / COLS) * FRAME_H;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const o = ((cy + y) * atlas.w + cx + x) * 4;
      if (atlas.data[o + 3] >= 128) mask[y * FRAME_W + x] = 1;
    }
  }
  return mask;
}

function compareMasks(trueM, proxyM) {
  let t = 0, p = 0, inter = 0;
  for (let i = 0; i < trueM.length; i++) {
    if (trueM[i]) t++;
    if (proxyM[i]) p++;
    if (trueM[i] && proxyM[i]) inter++;
  }
  return {
    truePx: t, proxyPx: p, interPx: inter,
    recall: t ? inter / t : 0,
    precision: p ? inter / p : 0,
    iou: t + p - inter ? inter / (t + p - inter) : 0,
  };
}

// -------------------------------------------------------------- chequeos yaw
function darkCentroid(atlas, k, bandRows) {
  const cx = (k % COLS) * FRAME_W;
  const cy = Math.floor(k / COLS) * FRAME_H;
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const o = ((cy + y) * atlas.w + cx + x) * 4;
      if (atlas.data[o + 3] < 128) continue;
      const r = atlas.data[o] / 255, g = atlas.data[o + 1] / 255, b = atlas.data[o + 2] / 255;
      // materiales oscuros de la cara (nariz/ojos #4a2c1b): máx < 0.42, sólo en
      // la franja de la cabeza; la cola tiene facetas propias en sombra que no
      // son la nariz. La franja se deriva del q de la cabeza (regions.head) y
      // del alto del frame: Y de la cabeza → fila del frame.
      if (y < bandRows[0] || y > bandRows[1]) continue;
      if (Math.max(r, g, b) < 0.42 && r < 0.5) { sx += x + 0.5; sy += y + 0.5; n++; }
    }
  }
  return n ? { x: sx / n, y: sy / n, n } : null;
}
function silhouetteCentroid(mask) {
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) if (mask[y * FRAME_W + x]) { sx += x + 0.5; sy += y + 0.5; n++; }
  return { x: sx / n, y: sy / n, n };
}
function maskDiff(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}
// fracción de píxeles con cobertura cuyo color cambia fuerte entre dos frames
function colorChangeFrac(atlas, k1, k2, thresh = 70) {
  const c1 = (k1 % COLS) * FRAME_W, r1 = Math.floor(k1 / COLS) * FRAME_H;
  const c2 = (k2 % COLS) * FRAME_W, r2 = Math.floor(k2 / COLS) * FRAME_H;
  let changed = 0, total = 0;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const o1 = ((r1 + y) * atlas.w + c1 + x) * 4;
      const o2 = ((r2 + y) * atlas.w + c2 + x) * 4;
      const a1 = atlas.data[o1 + 3] >= 128, a2 = atlas.data[o2 + 3] >= 128;
      if (!a1 && !a2) continue;
      total++;
      if (a1 !== a2) { changed++; continue; }
      let d = 0;
      for (let c = 0; c < 3; c++) d += Math.abs(atlas.data[o1 + c] - atlas.data[o2 + c]);
      if (d > thresh) changed++;
    }
  }
  return total ? changed / total : 0;
}
function colorDiff(atlas, k1, k2) {
  const c1 = (k1 % COLS) * FRAME_W, r1 = Math.floor(k1 / COLS) * FRAME_H;
  const c2 = (k2 % COLS) * FRAME_W, r2 = Math.floor(k2 / COLS) * FRAME_H;
  let s = 0, n = 0;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const o1 = ((r1 + y) * atlas.w + c1 + x) * 4;
      const o2 = ((r2 + y) * atlas.w + c2 + x) * 4;
      if (atlas.data[o1 + 3] < 128 && atlas.data[o2 + 3] < 128) continue;
      for (let c = 0; c < 3; c++) s += Math.abs(atlas.data[o1 + c] - atlas.data[o2 + c]);
      n += 3;
    }
  }
  return n ? s / n : 0;
}

// Franja de filas (frame) donde buscar los píxeles oscuros de la cara: se
// proyecta el rango q.y de la cabeza (regions.head) con la inclinación de 8° y
// se acota para excluir la cola (más abajo que el mentón).
function headBandRows(meta) {
  const hy = meta.regions.head.qMax[1]; // arriba de la cabeza (q)
  const yl = meta.regions.head.qMin[1]; // abajo (q)
  const ce = Math.cos((8 * Math.PI) / 180);
  const row = (Y) => ((380 - Y) / 712) * FRAME_H;
  // la cabeza ocupa q.y ∈ [yl, hy]; se suma el ancho del hocico en Z (til 8°)
  const r0 = Math.max(0, Math.floor(row(hy * ce + 20)));
  const r1 = Math.min(FRAME_H - 1, Math.ceil(row(yl * ce - 40)));
  return [r0, r1];
}

// ------------------------------------------- WebP de runtime (T11) vs máster PNG
// Decodifica el .webp con dwebp (libwebp, herramienta de desarrollo) a PAM RGBA
// crudo y lo compara contra el máster PNG: el alfa debe ser idéntico (la
// silueta no cambia) y la pérdida de color quedar acotada.
function decodeWebpPAM(file) {
  const dir = mkdtempSync(join(tmpdir(), 'zorro-webp-'));
  try {
    const out = join(dir, 'a.pam');
    execFileSync('dwebp', ['-quiet', file, '-pam', '-o', out]);
    const pam = readFileSync(out);
    let i = 0, w = 0, h = 0, depth = 0;
    for (;;) {
      const nl = pam.indexOf(0x0a, i);
      const line = pam.toString('ascii', i, nl);
      if (line.startsWith('WIDTH')) w = +line.split(' ')[1];
      else if (line.startsWith('HEIGHT')) h = +line.split(' ')[1];
      else if (line.startsWith('DEPTH')) depth = +line.split(' ')[1];
      i = nl + 1;
      if (line === 'ENDHDR') break;
    }
    return { w, h, ch: depth, data: pam.subarray(i, i + w * h * depth) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function compararWebp(png, webpFile) {
  const webp = decodeWebpPAM(webpFile);
  if (webp.w !== png.w || webp.h !== png.h) throw new Error('webp con otras dimensiones');
  let opacos = 0, alfaMal = 0, suma = 0, maxd = 0, dentro6 = 0, se = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const aa = png.data[i + 3], ba = webp.data[i + 3];
    if ((aa > 127) !== (ba > 127)) alfaMal++;
    if (aa < 128) continue;
    opacos++;
    const d = Math.abs(png.data[i] - webp.data[i]) + Math.abs(png.data[i + 1] - webp.data[i + 1]) + Math.abs(png.data[i + 2] - webp.data[i + 2]);
    suma += d;
    if (d > maxd) maxd = d;
    if (d <= 6) dentro6++;
    se += (png.data[i] - webp.data[i]) ** 2 + (png.data[i + 1] - webp.data[i + 1]) ** 2 + (png.data[i + 2] - webp.data[i + 2]) ** 2;
  }
  const mse = se / Math.max(1, opacos * 3);
  return {
    bytes: statSync(webpFile).size, opacos, alfaMal, maxd,
    difMedia: suma / Math.max(1, opacos),
    psnr: 10 * Math.log10((255 * 255) / Math.max(1e-9, mse)),
    pctDentro6: (100 * dentro6) / Math.max(1, opacos),
  };
}

function main() {
  const t0 = Date.now();
  const atlasPath = join(HERE, POSE_DEF.atlasFile);
  const atlas = decodePNG(atlasPath);
  const meta = JSON.parse(readFileSync(join(HERE, POSE_DEF.jsonFile), 'utf8'));
  const pmeta = JSON.parse(readFileSync(join(HERE, POSE_DEF.proxyMeta), 'utf8'));
  const qScale = meta.qMapping.scale;
  const bandRows = headBandRows(meta);
  const proxy = decodeProxyBin(join(HERE, POSE_DEF.proxyBin), qScale);

  // --- consistencia de metadatos contra los archivos
  const checks = [];
  const assert = (name, ok, detail) => { checks.push({ name, ok, detail }); };
  assert('atlas dims = cols*frameW × rows*frameH', atlas.w === COLS * FRAME_W && atlas.h === ROWS * FRAME_H && atlas.ch === 4,
    `${atlas.w}x${atlas.h} canales=${atlas.ch}`);
  assert('fox-atlas json coincide con el PNG', meta.atlasSize[0] === atlas.w && meta.atlasSize[1] === atlas.h && meta.frame.w === FRAME_W && meta.frame.h === FRAME_H && meta.yawCount === YAW_COUNT && meta.pose === POSE_NAME,
    `pose=${meta.pose} atlasSize=${meta.atlasSize.join('x')} frame=${meta.frame.w}x${meta.frame.h} yawCount=${meta.yawCount} step=${YAW_STEP_DEG}° qScale=${qScale}`);
  assert('proxy .bin coincide con su metadata', proxy.nv === pmeta.vertexCount && proxy.nidx === pmeta.indexCount && pmeta.triangleCount === proxy.nidx / 3 && proxy.nch === 8 && pmeta.weightChannels.length === 8 && pmeta.pose === POSE_NAME && pmeta.qScale === qScale,
    `pose=${pmeta.pose} ${proxy.nv} vértices, ${proxy.nidx} índices (${proxy.nidx / 3} triángulos), ${proxy.nch} canales de peso, qScale=${pmeta.qScale}`);
  assert('proxy dentro del rango p normalizado', pmeta.boundsP.min.every((v) => v >= -1) && pmeta.boundsP.max.every((v) => v <= 1),
    `p x ${pmeta.boundsP.min[0]}..${pmeta.boundsP.max[0]} y ${pmeta.boundsP.min[1]}..${pmeta.boundsP.max[1]} z ${pmeta.boundsP.min[2]}..${pmeta.boundsP.max[2]}`);

  // --- T11: el atlas WebP de runtime coincide con el máster PNG y entra en presupuesto
  const webpName = WEBP_POSES[POSE_NAME].webp;
  const webpPath = join(HERE, 'renders', 'atlas', webpName);
  if (!existsSync(webpPath)) {
    assert('atlas WebP de runtime presente', false, `falta renders/atlas/${webpName} (correr encode-webp.mjs)`);
  } else {
    const wq = compararWebp(atlas, webpPath);
    const bytesPng = statSync(atlasPath).size;
    assert('atlas WebP más liviano que el máster PNG', wq.bytes < bytesPng,
      `${webpName}: ${wq.bytes} B vs PNG ${bytesPng} B (−${(100 - (100 * wq.bytes) / bytesPng).toFixed(1)}%)`);
    assert('WebP: alfa (silueta) idéntico al máster', wq.alfaMal === 0, `${wq.alfaMal} píxeles con silueta distinta sobre ${wq.opacos} opacos`);
    assert('WebP: calidad de color acotada', wq.psnr >= 35 && wq.pctDentro6 >= 70 && wq.maxd <= 200,
      `PSNR ${wq.psnr.toFixed(2)} dB · dif media ${wq.difMedia.toFixed(2)}/765 · ${wq.pctDentro6.toFixed(1)}% de píxeles dentro de 6 · máx ${wq.maxd}`);
    const sumaWebp = Object.values(WEBP_POSES).reduce((acc, d) => acc + (existsSync(join(HERE, 'renders', 'atlas', d.webp)) ? statSync(join(HERE, 'renders', 'atlas', d.webp)).size : 0), 0);
    assert('atlases WebP de las dos poses dentro del presupuesto', sumaWebp <= PRESUPUESTO_BYTES,
      `${sumaWebp} B (${(sumaWebp / 1024).toFixed(1)} KB) ≤ ${PRESUPUESTO_BYTES} B`);
  }

  // --- cobertura proxy vs silueta real en los 40 yaw
  const masks = [], covers = [];
  const rows = [];
  for (let k = 0; k < YAW_COUNT; k++) {
    const trueM = frameAlpha(atlas, k);
    const proxyM = proxyMask(proxy, k);
    masks.push(trueM);
    const c = compareMasks(trueM, proxyM);
    covers.push(c);
    if (k % 5 === 0) rows.push({ k, yaw: k * YAW_STEP_DEG, ...c });
  }
  const recallMin = Math.min(...covers.map((c) => c.recall));
  const recallMean = covers.reduce((s, c) => s + c.recall, 0) / covers.length;
  const iouMean = covers.reduce((s, c) => s + c.iou, 0) / covers.length;
  const iouMin = Math.min(...covers.map((c) => c.iou));
  const worst = covers.reduce((w, c, k) => (c.recall < covers[w].recall ? k : w), 0);
  assert('cobertura (recall) >= 0.99 en los 40 yaw', recallMin >= 0.99,
    `min ${(recallMin * 100).toFixed(2)}% (k=${worst}, yaw ${worst * YAW_STEP_DEG}°) · media ${(recallMean * 100).toFixed(2)}%`);
  // IoU: umbral por pose. La silueta sentada es compacta (cáscara de grilla
  // ajustada, ≥0.90). La parada tiene 4 patas y cola separadas en z: la cáscara
  // conservadora (x,y) cubre de más los bordes y los huecos entre patas (el
  // fragment shader descarta ese sobrante con el alfa del atlas); se exige
  // recall ≥0.99 (arriba) e IoU medio ≥0.82 como cota estructural.
  const IOU_MIN = POSE_NAME === 'stand' ? 0.82 : 0.90;
  assert(`IoU medio >= ${IOU_MIN.toFixed(2)} (${POSE_NAME})`, iouMean >= IOU_MIN, `media ${(iouMean * 100).toFixed(1)}% · min ${(iouMin * 100).toFixed(1)}%`);

  // --- los frames cambian con el yaw
  let diffMin = Infinity, colorMin = Infinity;
  for (let k = 0; k < YAW_COUNT; k++) {
    const d = maskDiff(masks[k], masks[(k + 1) % YAW_COUNT]);
    const cd = colorDiff(atlas, k, (k + 1) % YAW_COUNT);
    diffMin = Math.min(diffMin, d);
    colorMin = Math.min(colorMin, cd);
  }
  const frontBack = maskDiff(masks[0], masks[20]);
  assert('ningún par de frames consecutivos es igual', diffMin > 0 && colorMin > 0,
    `diff de silueta mínima entre k y k+1: ${diffMin} px · diff de color media mínima: ${colorMin.toFixed(2)}/255`);
  // la silueta de frente y de espalda se parecen (es el mismo zorro sentado):
  // lo que las distingue es el color (peto/nariz/ojos vs espalda naranja) y la cola.
  const frontBackColor = colorChangeFrac(atlas, 0, 20);
  assert('frente (k=0) y espalda (k=20) se distinguen (color y cola)',
    frontBackColor > 0.25 && frontBack > 0.1 * masks[0].reduce((s, v) => s + v, 0),
    `color cambia fuerte en ${(frontBackColor * 100).toFixed(1)}% de los píxeles · silueta difiere en ${frontBack} px de ${masks[0].reduce((s, v) => s + v, 0)}`);

  // --- mapeo de yaw: el hocico oscuro cae donde predice el lookup (k=0,5,10)
  const noseW = meta.regions.nose.center.world; // centro de la nariz en el mundo (de la malla)
  const yawRows = [];
  let yawOk = true;
  for (const k of [0, 4, 5, 10, 15, 20, 25, 30, 35]) {
    const dc = darkCentroid(atlas, k, bandRows);
    const sc = silhouetteCentroid(masks[k]);
    const v = toView(k)(qOfWorld(noseW));
    const predU = screenU(v[0]), predV = screenV(v[1]);
    const row = { k, yaw: k * YAW_STEP_DEG, dark: dc, predNose: { u: predU, v: predV }, sil: sc };
    yawRows.push(row);
    if ([0, 4, 5, 10].includes(k)) {
      if (!dc) { yawOk = false; row.note = 'sin píxeles oscuros'; }
      else if (Math.abs(dc.x - predU) > 45) { yawOk = false; row.note = `centroide oscuro u=${dc.x.toFixed(1)} vs nariz predicha u=${predU.toFixed(1)}`; }
    }
  }
  assert('yaw k mapea a la vista esperada (nariz oscura en k=0,4,5,10)', yawOk,
    'ver tabla de yaw');
  // simetría aproximada de perfiles: k y 40-k (10 y 30) deben espejarse en u
  const s10 = silhouetteCentroid(masks[10]), s30 = silhouetteCentroid(masks[30]);
  const mirrorErr = Math.abs((s10.x - FRAME_W / 2) + (s30.x - FRAME_W / 2));
  assert('perfiles 90° y 270° espejados (u centroides)', mirrorErr < 14,
    `u(k=10)=${s10.x.toFixed(1)} u(k=30)=${s30.x.toFixed(1)} (centro ${FRAME_W / 2}) error ${mirrorErr.toFixed(1)} px`);

  // ------------------------------------------------------------- salida
  console.log(`== Cobertura proxy vs silueta del atlas (pose ${POSE_NAME}, 8 yaws de la hoja) ==`);
  console.log('  k  yaw   truePx  proxyPx   inter   recall  precision    IoU');
  for (const r of rows) {
    console.log(`  ${String(r.k).padStart(2)} ${String(r.yaw).padStart(3)}°  ${String(r.truePx).padStart(6)}  ${String(r.proxyPx).padStart(7)}  ${String(r.interPx).padStart(6)}   ${(r.recall * 100).toFixed(2).padStart(6)}%   ${(r.precision * 100).toFixed(2).padStart(6)}%  ${(r.iou * 100).toFixed(1).padStart(5)}%`);
  }
  console.log(`\n== Resumen 40 yaw ==`);
  console.log(`  recall  min ${(recallMin * 100).toFixed(2)}%  media ${(recallMean * 100).toFixed(2)}%  (peor k=${worst})`);
  console.log(`  IoU     min ${(iouMin * 100).toFixed(1)}%  media ${(iouMean * 100).toFixed(1)}%`);
  console.log(`\n== Variación entre yaws ==`);
  console.log(`  silueta: diff mínima entre k y k+1 = ${diffMin} px ; color: diff media mínima = ${colorMin.toFixed(2)}/255`);
  console.log(`  frente vs espalda (k=0 vs k=20): ${frontBack} px distintos`);
  console.log(`\n== Mapeo de yaw (centroide oscuro observado vs nariz predicha) ==`);
  for (const r of yawRows) {
    const d = r.dark ? `u=${r.dark.x.toFixed(1)} v=${r.dark.y.toFixed(1)} n=${r.dark.n}` : 'sin píxeles oscuros';
    console.log(`  k=${String(r.k).padStart(2)} yaw ${String(r.yaw).padStart(3)}°  oscuro: ${d.padEnd(38)} nariz pred: u=${r.predNose.u.toFixed(1)} v=${r.predNose.v.toFixed(1)}  silueta u=${r.sil.x.toFixed(1)}${r.note ? '  [' + r.note + ']' : ''}`);
  }
  console.log(`\n== Comprobaciones ==`);
  let failed = 0;
  for (const c of checks) {
    if (!c.ok) failed++;
    console.log(`  ${c.ok ? 'OK  ' : 'FAIL'}  ${c.name}: ${c.detail}`);
  }
  console.log(`\n${failed === 0 ? 'TODO OK' : failed + ' COMPROBACIONES FALLARON'} (${Date.now() - t0} ms)`);
  if (failed) process.exit(1);
}

main();
