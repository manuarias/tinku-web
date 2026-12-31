// Verificación del zorro en el sitio construido (dist/): layout por breakpoint,
// sin overflow horizontal, zorro dibujado (WebGL no vacío) y consola limpia.
// Guarda capturas en design/zorro-colorado/3d-lab/verify/site-*.png.
//
// Uso: node design/zorro-colorado/3d-lab/verify/site-verify.mjs
// Sale con código 1 si alguna comprobación falla.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanzarChrome } from '../verify-lib.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(AQUI, '../../../../dist');
const RAIZ = AQUI; // verify-lib escribe las capturas acá

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.ico': 'image/x-icon',
};

function servirDist() {
  const srv = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let ruta = normalize(decodeURIComponent(url.pathname));
      let arch = join(DIST, ruta);
      if (!arch.startsWith(DIST)) throw new Error('fuera');
      if (ruta.endsWith('/')) arch = join(arch, 'index.html');
      const cuerpo = await readFile(arch);
      res.writeHead(200, {
        'content-type': TIPOS[extname(arch)] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(cuerpo);
    } catch {
      res.writeHead(404).end('no');
    }
  });
  return new Promise((ok) => {
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => srv.close() }));
  });
}

// ---------------------------------------------------------------- PNG
function decodificarPNG(buf) {
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('no es PNG');
  let off = 8, w = 0, h = 0, tipoColor = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const tipo = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (tipo === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error('PNG no soportado (bit depth/interlace)');
      tipoColor = data[9];
    } else if (tipo === 'IDAT') idat.push(data);
    else if (tipo === 'IEND') break;
    off += 12 + len;
  }
  const canales = tipoColor === 6 ? 4 : tipoColor === 2 ? 3 : tipoColor === 0 ? 1 : 0;
  if (!canales) throw new Error('PNG color type ' + tipoColor + ' no soportado');
  const crudo = inflateSync(Buffer.concat(idat));
  const stride = w * canales;
  const out = Buffer.alloc(h * stride);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const filtro = crudo[pos++];
    const linea = crudo.subarray(pos, pos + stride);
    pos += stride;
    const actual = out.subarray(y * stride, (y + 1) * stride);
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= canales ? actual[i - canales] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= canales ? prev[i - canales] : 0;
      let v = linea[i];
      if (filtro === 1) v += a;
      else if (filtro === 2) v += b;
      else if (filtro === 3) v += (a + b) >> 1;
      else if (filtro === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      actual[i] = v & 0xff;
    }
  }
  return { w, h, canales, data: out };
}

const hexARgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

// Cuenta píxeles distintos del fondo del tema dentro del rectángulo del zorro.
function pixelesZorro(png, rect, fondoHex) {
  // El fondo se muestrea de la propia captura (esquina superior izquierda):
  // así se detecta también una captura tomada a mitad de la transición de tema.
  const i0 = (4 * png.w + 4) * png.canales;
  const fondo = [png.data[i0], png.data[i0 + 1], png.data[i0 + 2]];
  const esperado = hexARgb(fondoHex);
  const desvioFondo =
    Math.abs(fondo[0] - esperado[0]) + Math.abs(fondo[1] - esperado[1]) + Math.abs(fondo[2] - esperado[2]);
  const [fr, fg, fb] = fondo;
  const x0 = Math.max(0, Math.floor(rect.left));
  const y0 = Math.max(0, Math.floor(rect.top));
  const x1 = Math.min(png.w, Math.ceil(rect.right));
  const y1 = Math.min(png.h, Math.ceil(rect.bottom));
  let distintos = 0, total = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * png.w + x) * png.canales;
      total++;
      const d =
        Math.abs(png.data[i] - fr) + Math.abs(png.data[i + 1] - fg) + Math.abs(png.data[i + 2] - fb);
      if (d > 40) distintos++;
    }
  }
  return { distintos, total, fraccion: distintos / Math.max(1, total), desvioFondo, fondo };
}

// ---------------------------------------------------------------- casos
const FONDO = { dark: '#0d0e10', light: '#f7f3ea' };

const CASOS = [
  { nombre: 'site-desktop-dark', ancho: 1280, alto: 800, tema: 'dark', capturar: true },
  { nombre: 'site-desktop-light', ancho: 1280, alto: 800, tema: 'light', capturar: true },
  { nombre: 'site-1024', ancho: 1024, alto: 800, tema: 'dark', capturar: false },
  { nombre: 'site-900', ancho: 900, alto: 800, tema: 'dark', capturar: false },
  { nombre: 'site-820', ancho: 820, alto: 900, tema: 'dark', capturar: true },
  { nombre: 'site-640', ancho: 640, alto: 800, tema: 'dark', capturar: false },
  { nombre: 'site-mobile-dark', ancho: 390, alto: 844, tema: 'dark', capturar: true },
  { nombre: 'site-mobile-light', ancho: 390, alto: 844, tema: 'light', capturar: true },
  { nombre: 'site-320', ancho: 320, alto: 700, tema: 'dark', capturar: true },
];

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Bajo SwiftShader una captura por CDP puede colgarse; se corta y se reintenta.
const conTimeout = (promesa, ms) =>
  Promise.race([promesa, new Promise((_, mal) => setTimeout(() => mal(new Error('timeout ' + ms + 'ms')), ms))]);
const fallos = [];
const exigir = (cond, msg) => {
  if (!cond) fallos.push(msg);
};

const srv = await servirDist();
const chrome = await lanzarChrome();
const { cmd, evalJs, abrir, esperar, cerrar, consola } = chrome;

// Captura propia: optimizeForSpeed evita la compresión PNG lenta (la máquina
// puede estar cargada) y sólo se escribe el archivo si la captura llegó bien.
const capturar = async (nombre) => {
  const { data } = await conTimeout(
    cmd('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true }),
    180000,
  );
  await mkdir(RAIZ, { recursive: true });
  await writeFile(join(RAIZ, nombre + '.png'), Buffer.from(data, 'base64'));
  return `verify/${nombre}.png`;
};

const medir = `(() => {
  const wrap = document.querySelector('[data-fox-wrap]');
  const fox = document.querySelector('[data-fox-guardian]');
  const copy = document.querySelector('.hero-copy');
  const hero = document.querySelector('.hero');
  const r = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
  const cs = getComputedStyle(wrap);
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    fox: r(fox),
    copy: r(copy),
    hero: r(hero),
    justifySelf: cs.justifySelf,
    tema: document.documentElement.dataset.theme || 'dark',
    ready: wrap.classList.contains('is-ready'),
    ariaLabel: fox.getAttribute('aria-label') || '',
    ariaDescribedBy: fox.getAttribute('aria-describedby'),
    foxHelp: !!document.querySelector('.fox-help'),
  };
})()`;

const fijarTema = async (tema) => {
  const actual = await evalJs("document.documentElement.dataset.theme || 'dark'");
  if (actual !== tema) {
    await evalJs("document.getElementById('theme').click(); true");
    await esperar(`(document.documentElement.dataset.theme || 'dark') === '${tema}'`, 4000);
  }
};

// Una sola carga: el motor del zorro tarda en compilar sus shaders bajo
// SwiftShader, así que se reusa la página y se cambia el viewport por CDP.
await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await abrir(`${srv.url}/index.html`);
await esperar("!!document.querySelector('[data-fox-wrap].is-ready')", 120000);

for (const caso of CASOS) {
  const etiqueta = `${caso.nombre} (${caso.ancho}x${caso.alto}, ${caso.tema})`;
  await cmd('Emulation.setDeviceMetricsOverride', {
    width: caso.ancho,
    height: caso.alto,
    deviceScaleFactor: 1,
    mobile: caso.ancho <= 640,
  });
  await fijarTema(caso.tema);
  await evalJs('window.scrollTo(0, 0); true');
  await dormir(900); // reflow + ResizeObserver + redibujado del canvas
  const m = await evalJs(medir);

  exigir(m.scrollWidth <= m.vw, `${etiqueta}: overflow horizontal (scrollWidth ${m.scrollWidth} > ${m.vw})`);
  exigir(m.ready, `${etiqueta}: el zorro no quedó listo`);
  exigir(m.ariaLabel.trim().length > 0, `${etiqueta}: falta aria-label`);
  exigir(m.ariaDescribedBy === null, `${etiqueta}: aria-describedby no debería estar`);
  exigir(!m.foxHelp, `${etiqueta}: sigue existiendo .fox-help`);
  exigir(m.tema === caso.tema, `${etiqueta}: tema activo ${m.tema}`);

  // Dentro del viewport y del hero, sin recortes ni solapamiento con el copy.
  exigir(m.fox.width > 0 && m.fox.height > 0, `${etiqueta}: zorro sin tamaño`);
  exigir(Math.abs(m.fox.width - m.fox.height) <= 1, `${etiqueta}: zorro no cuadrado (${m.fox.width}x${m.fox.height})`);
  exigir(
    m.fox.left >= -0.5 && m.fox.right <= m.vw + 0.5,
    `${etiqueta}: zorro fuera del viewport en X (${m.fox.left}..${m.fox.right} / ${m.vw})`,
  );
  // En pantallas muy bajas (320x700) el copy solo llena el viewport: el zorro
  // puede quedar justo debajo del pliegue, pero dentro del hero y sin recorte.
  exigir(m.fox.top >= -0.5, `${etiqueta}: zorro con top negativo (top ${m.fox.top})`);
  exigir(m.fox.bottom <= m.hero.bottom + 0.5, `${etiqueta}: el zorro se sale del hero (${m.fox.bottom} > ${m.hero.bottom})`);
  const solapaX = Math.min(m.fox.right, m.copy.right) - Math.max(m.fox.left, m.copy.left);
  const solapaY = Math.min(m.fox.bottom, m.copy.bottom) - Math.max(m.fox.top, m.copy.top);
  exigir(
    !(solapaX > 1 && solapaY > 1),
    `${etiqueta}: el zorro solapa el copy (${solapaX.toFixed(1)}x${solapaY.toFixed(1)})`,
  );

  const movil = caso.ancho <= 820;
  if (movil) {
    const centroFox = (m.fox.left + m.fox.right) / 2;
    const centroHero = (m.hero.left + m.hero.right) / 2;
    exigir(
      Math.abs(centroFox - centroHero) <= 2,
      `${etiqueta}: zorro no centrado (${centroFox.toFixed(1)} vs ${centroHero.toFixed(1)})`,
    );
    exigir(m.justifySelf === 'center', `${etiqueta}: justify-self=${m.justifySelf}`);
    exigir(m.fox.top >= m.copy.bottom - 1, `${etiqueta}: el zorro móvil debe ir debajo del copy`);
    exigir(m.fox.width >= 179 && m.fox.width <= 221, `${etiqueta}: ancho móvil fuera de rango (${m.fox.width})`);
  } else {
    exigir(m.justifySelf === 'end', `${etiqueta}: justify-self=${m.justifySelf}`);
    exigir(
      Math.abs(m.fox.right - m.hero.right) <= 2,
      `${etiqueta}: zorro no alineado a la derecha del hero (${m.fox.right} vs ${m.hero.right})`,
    );
    exigir(m.fox.width >= 229 && m.fox.width <= 311, `${etiqueta}: ancho escritorio fuera de rango (${m.fox.width})`);
    exigir(
      Math.abs(m.fox.bottom - m.copy.bottom) <= 2,
      `${etiqueta}: zorro no alineado al pie del hero (${m.fox.bottom} vs ${m.copy.bottom})`,
    );
  }

  const debajoDelPliegue = m.fox.bottom > m.vh;
  const resumen =
    `${etiqueta}: fox ${m.fox.width.toFixed(0)}px @ x=${m.fox.left.toFixed(0)} y=${m.fox.top.toFixed(0)}` +
    (debajoDelPliegue ? ` (bajo el pliegue, copia llena el viewport)` : '');
  if (caso.capturar) {
    let rect = m.fox;
    if (debajoDelPliegue) {
      // La captura es del viewport: se scrollea hasta el zorro para verlo entero.
      await evalJs(
        `window.scrollTo({ top: Math.max(0, document.querySelector('[data-fox-guardian]').getBoundingClientRect().bottom + window.scrollY - window.innerHeight + 24), behavior: 'instant' }); true`,
      );
      await dormir(500);
      rect = (await evalJs(medir)).fox;
      exigir(
        rect.top >= 0 && rect.bottom <= m.vh + 0.5,
        `${etiqueta}: el zorro no entra en el viewport ni scrolleado (${rect.top}..${rect.bottom} / ${m.vh})`,
      );
      exigir(
        Math.abs(rect.width - m.fox.width) <= 1 && Math.abs(rect.left - m.fox.left) <= 1,
        `${etiqueta}: el zorro cambió de tamaño/posición al scrollear`,
      );
    }
    let archivo = '', png = null, stats = null;
    for (let intento = 1; intento <= 3; intento++) {
      try {
        archivo = await capturar(caso.nombre);
      } catch (e) {
        console.log(`${etiqueta}: captura falló (intento ${intento}): ${e.message}`);
        continue;
      }
      png = decodificarPNG(await readFile(join(RAIZ, caso.nombre + '.png')));
      stats = pixelesZorro(png, rect, FONDO[caso.tema]);
      if (stats.desvioFondo <= 12) break; // fondo del tema correcto (no a mitad de transición)
      archivo = '';
      await dormir(2500);
    }
    if (!archivo) {
      exigir(false, `${etiqueta}: no se pudo capturar la pantalla con el fondo del tema`);
      continue;
    }
    exigir(png.w === caso.ancho && png.h === caso.alto, `${etiqueta}: captura de ${png.w}x${png.h}`);
    exigir(
      stats.desvioFondo <= 12,
      `${etiqueta}: fondo de la captura no coincide con el tema (desvío ${stats.desvioFondo})`,
    );
    exigir(
      stats.fraccion > 0.06,
      `${etiqueta}: el canvas del zorro parece vacío (${(stats.fraccion * 100).toFixed(1)}% píxeles distintos)`,
    );
    console.log(`${resumen} · zorro pintado ${(stats.fraccion * 100).toFixed(1)}% · captura verify/${archivo.split('/').pop()}`);
  } else {
    console.log(`${resumen} · ok`);
  }
}

// Página en inglés: mismo contenedor accesible, sin texto de ayuda visible.
await fijarTema('dark');
await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await abrir(`${srv.url}/en/index.html`);
await esperar("!!document.querySelector('[data-fox-wrap].is-ready')", 120000);
await dormir(500);
const en = await evalJs(medir);
exigir(en.ariaLabel.trim().length > 0, 'en: falta aria-label');
exigir(en.ariaDescribedBy === null, 'en: aria-describedby no debería estar');
exigir(!en.foxHelp, 'en: sigue existiendo .fox-help');
exigir(en.scrollWidth <= en.vw, 'en: overflow horizontal');

// Consola: los mensajes del driver GL bajo SwiftShader (headless sin GPU) son
// ruido del entorno, no de la página; el resto debe estar limpio.
const ruidoEntorno = (linea) => /\[log:warning\].*GL Driver Message/.test(linea);
const ruido = consola.filter((linea) => !ruidoEntorno(linea));
exigir(ruido.length === 0, 'consola con errores/advertencias: ' + ruido.join(' | '));

const entorno = consola.filter(ruidoEntorno);
console.log('consola:', ruido.length === 0 ? '(sin errores ni advertencias de la página)' : ruido.join(' | '));
if (entorno.length) console.log(`consola (entorno SwiftShader, ${entorno.length} mensaje/s del driver GL): ${entorno[0]}`);

await cerrar();
srv.cerrar();

if (fallos.length) {
  console.error('\nFALLAS:');
  for (const f of fallos) console.error(' - ' + f);
  process.exit(1);
}
console.log('\nOK: layout, accesibilidad, WebGL y consola limpios en todos los casos.');
