// Utilidades de verificación del lab del zorro (T5): servidor estático propio,
// Chrome headless por CDP y capturas PNG. Sólo para verificar el lab.
//
// Uso: importado por verify-lab.mjs. No forma parte del sitio publicado.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer as createNet } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bin': 'application/octet-stream',
};

export function servir(raiz = HERE) {
  const srv = createServer(async (req, res) => {
    try {
      const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
      const arch = join(raiz, ruta === '/' ? '/fox-lab.html' : ruta);
      if (!arch.startsWith(raiz)) throw new Error('fuera');
      const cuerpo = await readFile(arch);
      res.writeHead(200, { 'content-type': TIPOS[extname(arch)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(cuerpo);
    } catch {
      res.writeHead(404).end('no');
    }
  });
  return new Promise((ok) => {
    srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}`, cerrar: () => srv.close() }));
  });
}

function puertoLibre() {
  return new Promise((ok) => {
    const s = createNet();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => ok(p));
    });
  });
}

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function lanzarChrome() {
  const perfil = await mkdtemp(join(tmpdir(), 'zorro-lab-'));
  const puerto = await puertoLibre();
  const proc = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${puerto}`,
    `--user-data-dir=${perfil}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=820,940',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    'about:blank',
  ], { stdio: 'ignore' });

  let objetivo = null;
  for (let i = 0; i < 100 && !objetivo; i++) {
    await dormir(150);
    try {
      const lista = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
      objetivo = lista.find((t) => t.type === 'page');
    } catch { /* todavía no levantó */ }
  }
  if (!objetivo) throw new Error('Chrome no abrió el puerto de CDP');

  const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
  await new Promise((ok, mal) => {
    ws.addEventListener('open', ok);
    ws.addEventListener('error', () => mal(new Error('ws CDP')));
  });
  let n = 0;
  const pendientes = new Map();
  const consola = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pendientes.has(m.id)) {
      const { ok, mal } = pendientes.get(m.id);
      pendientes.delete(m.id);
      m.error ? mal(new Error(m.error.message)) : ok(m.result);
    } else if (m.method === 'Runtime.consoleAPICalled') {
      consola.push(`[${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    } else if (m.method === 'Runtime.exceptionThrown') {
      consola.push('[exception] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    } else if (m.method === 'Log.entryAdded') {
      consola.push(`[log:${m.params.entry.level}] ${m.params.entry.text}`);
    }
  });
  const cmd = (method, params = {}) =>
    new Promise((ok, mal) => {
      const id = ++n;
      pendientes.set(id, { ok, mal });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await cmd('Page.enable');
  await cmd('Runtime.enable');
  await cmd('Log.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: 820, height: 940, deviceScaleFactor: 1, mobile: false });

  const evalJs = async (expr) => {
    const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const abrir = async (url) => {
    await cmd('Page.navigate', { url });
    await dormir(400);
  };
  const esperar = async (expr, ms = 8000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      try { if (await evalJs(expr)) return true; } catch { /* recargando */ }
      await dormir(120);
    }
    throw new Error('timeout esperando: ' + expr);
  };
  const captura = async (nombre) => {
    const { data } = await cmd('Page.captureScreenshot', { format: 'png' });
    await mkdir(join(HERE, 'verify'), { recursive: true });
    await writeFile(join(HERE, 'verify', nombre + '.png'), Buffer.from(data, 'base64'));
    return `verify/${nombre}.png`;
  };
  const cerrar = async () => {
    try { await cmd('Browser.close'); } catch { /* ya cerró */ }
    proc.kill();
    await dormir(200);
    await rm(perfil, { recursive: true, force: true });
  };
  return { cmd, evalJs, abrir, esperar, captura, cerrar, consola };
}
