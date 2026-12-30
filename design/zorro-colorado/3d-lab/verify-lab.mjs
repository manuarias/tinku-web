// Verificación del lab del zorro (T5) en Chrome headless por CDP.
// Uso: node design/zorro-colorado/3d-lab/verify-lab.mjs s1|s2|s3|s4
// Guarda capturas en design/zorro-colorado/3d-lab/verify/.

import { servir, lanzarChrome } from './verify-lib.mjs';

const etapa = process.argv[2] || 's4';
const srv = await servir();
const ch = await lanzarChrome();
const url = srv.url + '/fox-lab.html';
const log = [];
const ok = (cond, txt) => { log.push((cond ? 'ok  ' : 'FALLA ') + txt); if (!cond) process.exitCode = 1; };

async function abrirLab() {
  await ch.abrir(url);
  await ch.esperar('window.zorro && window.zorro.listo');
  await ch.evalJs('document.fonts.ready.then(()=>true)');
}

const media = (rm) => ch.cmd('Emulation.setEmulatedMedia', {
  features: rm ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [],
});

// Compara el lienzo (puesto en el yaw del frame k) contra el frame k del atlas:
// el motor muestrea el atlas en el mismo espacio que proyecta la malla, así que
// en un yaw entero la silueta y el color deben coincidir texel a texel.
const compararFrame = (k) => ch.evalJs(`(async () => {
  const STEP = Math.PI * 2 / 40;
  window.zorro.fijar({ giro: -${k} * STEP });
  const c = document.getElementById('lienzo');
  const gl = c.getContext('webgl');
  const lado = c.width;
  const px = new Uint8Array(lado * lado * 4);
  gl.readPixels(0, 0, lado, lado, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const bmp = await createImageBitmap(await (await fetch('./renders/atlas/fox-atlas.png')).blob());
  const oc = new OffscreenCanvas(bmp.width, bmp.height);
  const octx = oc.getContext('2d');
  octx.drawImage(bmp, 0, 0);
  const ad = octx.getImageData(0, 0, bmp.width, bmp.height).data;
  const FW = 720, FH = 610;
  const cx = (${k} % 8) * FW, cy = Math.floor(${k} / 8) * FH;
  let opacos = 0, coincide = 0, colorDif = 0, soloCanvas = 0, soloAtlas = 0;
  for (let row = 0; row < lado; row++) {
    const j = lado - 1 - row;
    const Y = 24 + 420 * (2 * (j + 0.5) / lado - 1);
    const fr = Math.floor((380 - Y) * FH / 712);
    if (fr < 0 || fr > FH - 1) continue;
    for (let col = 0; col < lado; col++) {
      const fx = Math.floor((col + 0.5) * FW / lado);
      const si = (j * lado + col) * 4;
      const bi = ((cy + fr) * bmp.width + cx + fx) * 4;
      const oc_ = px[si + 3] > 127, ob = ad[bi + 3] > 127;
      if (oc_) opacos++;
      if (oc_ && ob) {
        const d = Math.abs(px[si] - ad[bi]) + Math.abs(px[si + 1] - ad[bi + 1]) + Math.abs(px[si + 2] - ad[bi + 2]);
        d <= 6 ? coincide++ : colorDif++;
      } else if (oc_) soloCanvas++; else if (ob) soloAtlas++;
    }
  }
  return { k: ${k}, opacos, coincide, colorDif, soloCanvas, soloAtlas };
})()`);

const etapas = {
  async s1() {
    await media(true); // pose estática: el frente debe coincidir con el atlas
    await abrirLab();
    const r = await ch.evalJs('window.zorro.resumen()');
    ok(r.lado === 720, `lienzo ${r.lado}px (múltiplo entero de 360)`);
    const frac = r.cobertura / (r.lado * r.lado);
    ok(frac > 0.12 && frac < 0.3, `cobertura del zorro ${(frac * 100).toFixed(1)}% (${r.cobertura} px)`);
    ok(r.promedio[0] > 100, `promedio rgb ${r.promedio.join(',')} (naranja/crema)`);
    log.push('captura ' + (await ch.captura('s1-frente')));
    // Sondas de color en el lienzo (x, y desde arriba, escala 360).
    const sonda = await ch.evalJs(`(() => {
      window.zorro.fijar({});
      const c = document.getElementById('lienzo');
      const gl = c.getContext('webgl');
      const k = c.width / 360;
      const leer = (x, y) => { const p = new Uint8Array(4); gl.readPixels(x * k, c.height - 1 - y * k, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return [...p]; };
      return { pecho: leer(180, 230), ojoIzq: leer(150, 155), frente: leer(180, 105), fondo: leer(10, 10) };
    })()`);
    ok(sonda.fondo[3] === 0, 'esquina transparente');
    ok(sonda.pecho[3] === 255 && sonda.pecho[0] > 200 && sonda.pecho[1] > 190, 'pecho crema ' + sonda.pecho.join(','));
    ok(sonda.ojoIzq[3] === 255 && sonda.ojoIzq[0] < 110, 'ojo oscuro ' + sonda.ojoIzq.join(','));
    ok(sonda.frente[3] === 255 && sonda.frente[0] > 170 && sonda.frente[2] < 110, 'frente naranja ' + sonda.frente.join(','));
  },

  async s2() {
    // Pose estática y determinista: movimiento reducido (sin bucle de animación).
    await media(true);
    await abrirLab();
    for (const [deg, k] of [[0, 0], [90, 30], [180, 20], [250, 12]]) {
      const cmp = await compararFrame(k);
      const pct = ((cmp.coincide / cmp.opacos) * 100).toFixed(2);
      ok(cmp.coincide / cmp.opacos > 0.985, `yaw ${deg}° (frame k=${k}) coincide con el atlas: ${pct}% (${cmp.coincide}/${cmp.opacos}, difColor=${cmp.colorDif}, soloCanvas=${cmp.soloCanvas}, soloAtlas=${cmp.soloAtlas})`);
      const r = await ch.evalJs('window.zorro.resumen()');
      ok(r.borde === 0, `yaw ${deg}° sin recorte del proxy (borde=${r.borde})`);
      log.push('captura ' + (await ch.captura(`s2-yaw-${String(deg).padStart(3, '0')}`)));
    }
    // Transición de yaw a medio paso (frame 2.5): disolución tramada entre
    // frames vecinos a 2× (sin pixelado); se captura para revisarla a ojo.
    await ch.evalJs(`window.zorro.fijar({ giro: -(2.5) * Math.PI * 2 / 40 }), 1`);
    const mitad = await ch.evalJs('window.zorro.resumen()');
    log.push('captura ' + (await ch.captura('s2-transicion')));
    ok(mitad.cobertura > 0 && mitad.borde === 0, `transición de medio paso coherente (${mitad.cobertura} px, borde=${mitad.borde})`);
    await ch.evalJs('window.zorro.fijar({ giro: 0 }), 1');

    // Flechas: con movimiento reducido giran de a un paso.
    await ch.evalJs(`document.getElementById('escena').focus(), window.zorro.fijar({ giro: 0 }), 1`);
    await ch.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await ch.cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    const g1 = await ch.evalJs('window.zorro.estado.giro');
    ok(Math.abs(g1 - 0.35) < 1e-6, `ArrowRight suma un paso de giro (${g1.toFixed(3)} rad)`);

    // Arrastre con inercia y recentrado (sin movimiento reducido).
    await media(false);
    await abrirLab();
    const r = await ch.evalJs(`(() => { const b = document.getElementById('escena').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; })()`);
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', buttons: 1, clickCount: 1 });
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x + 120, y: r.y + 40, buttons: 1 });
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x + 240, y: r.y + 80, buttons: 1 });
    const arr = await ch.evalJs('({ giro: window.zorro.estado.giro, inclina: window.zorro.estado.inclina, arrastrando: window.zorro.estado.arrastrando, base: 8 * Math.PI / 180 })');
    const esperado = (120 / r.w) * 3.4 + (120 / r.w) * 3.4;
    ok(arr.arrastrando === true, 'arrastre activo');
    ok(Math.abs(arr.giro - esperado) < 0.02, `arrastre horizontal gira ${arr.giro.toFixed(3)} rad (esperado ${esperado.toFixed(3)})`);
    ok(arr.inclina > arr.base + 0.05 && arr.inclina < arr.base + 0.19, `arrastre vertical inclina la vista ${(arr.inclina - arr.base).toFixed(3)} rad (clampeado)`);
    const velArrastre = await ch.evalJs('window.zorro.estado.vel');
    ok(velArrastre > 0.5, `el arrastre acumula velocidad (${velArrastre.toFixed(2)} rad/s)`);
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x + 240, y: r.y + 80, button: 'left', buttons: 0, clickCount: 1 });
    const gSuelto = await ch.evalJs('window.zorro.estado.giro');
    // La inercia no depende de que el soltar caiga antes de 90 ms del último
    // movimiento (si cae después, el rig la anula a propósito): se inyecta
    // velocidad y se comprueba que el giro sigue y decae.
    await ch.evalJs('window.zorro.estado.vel = 6, 1');
    await new Promise((ok) => setTimeout(ok, 250));
    const gDespues = await ch.evalJs('({ giro: window.zorro.estado.giro, vel: window.zorro.estado.vel, inclina: window.zorro.estado.inclina, base: 8 * Math.PI / 180 })');
    ok(gDespues.giro > gSuelto + 0.3 && gDespues.vel < 6, `inercia: el giro sigue y decae (${gSuelto.toFixed(3)} → ${gDespues.giro.toFixed(3)} rad, vel ${velArrastre.toFixed(2)} → ${gDespues.vel.toFixed(2)})`);
    const K = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
    let fin = null;
    for (let i = 0; i < 24; i++) {
      await new Promise((ok) => setTimeout(ok, 150));
      fin = await ch.evalJs('({ giro: window.zorro.estado.giro, inclina: window.zorro.estado.inclina, base: 8 * Math.PI / 180 })');
      if (Math.abs(K(fin.giro)) < 0.05) break;
    }
    ok(Math.abs(K(fin.giro)) < 0.05, `vuelve a la vista de frente (giro residual ${K(fin.giro).toFixed(3)} rad)`);
    ok(Math.abs(fin.inclina - fin.base) < 0.02, `inclinación vuelve a 8° (${(fin.inclina * 180 / Math.PI).toFixed(1)}°)`);
  },

  async s3() {
    await media(true);
    await abrirLab();
    // Pose base (reposo) y sondas de dos píxeles del lienzo en escala 360.
    // La sonda redibuja en la misma tarea: el buffer se limpia al componer.
    const sonda = (row, col) => `(() => {
      window.zorro.fijar({});
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl'); const k = c.width / 360;
      const p = new Uint8Array(4); gl.readPixels(Math.round(${col} * k), c.height - 1 - Math.round(${row} * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return [...p];
    })()`;
    const base = await ch.evalJs('window.zorro.resumen()');
    log.push(`base: cobertura ${base.cobertura}, firma ${base.firma}`);
    await ch.captura('s3-reposo');

    // Cada deformación debe mover píxeles y no recortar el proxy.
    const poses = {
      pata: { pata: 1 },
      parpadeo: { parpado: 1 },
      cabeza: { cabeza: [0.5, 0.24, 0.16] },
      cola: { cola: [0.22, 2.0] },
      oreja: { oreja: 0.2 },
      sacude: { sacude: 0.15 },
      bosteza: { bosteza: 1 },
      respira: { respira: 1 },
    };
    for (const [nombre, patch] of Object.entries(poses)) {
      await ch.evalJs(`(window.zorro.fijarPose(${JSON.stringify({ pata: 0, parpado: 0, cabeza: [0, 0, 0], cola: [0, 0], oreja: 0, sacude: 0, bosteza: 0, respira: 0 })}), window.zorro.fijarPose(${JSON.stringify(patch)}), 1)`);
      const r = await ch.evalJs('window.zorro.resumen()');
      const frac = r.cobertura / (r.lado * r.lado);
      ok(r.firma !== base.firma, `${nombre}: cambia píxeles (firma ${r.firma})`);
      ok(frac > 0.12 && frac < 0.3 && r.borde === 0, `${nombre}: silueta entera (${(frac * 100).toFixed(1)}%, borde=${r.borde})`);
      await ch.captura(`s3-${nombre}`);
    }

    // T8a (S7): el vaivén fuerte de la cola NO debe mover la cadera/cuerpo.
    // Caja de cadera pegada a la cola (escala 360: cols 200..222, rows 236..274;
    // la costura de 1-2 celdas del nacimiento de la cola cae en cols ~225..240
    // y es la rampa suave permitida) vs caja de la cola (cols 240..300).
    // Se sondea con el MISMO ángulo de cámara que la escena.
    const isoCola = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl'); const k = c.width / 360;
      const leer = () => {
        window.zorro.fijar({});
        const a = new Uint8Array(c.width * c.height * 4);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a);
        return a;
      };
      const enCaja = (a, x0, x1, y0, y1) => {
        let n = 0, suma = 0;
        for (let i = 0; i < a.length; i += 4) {
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          if (col < x0 || col > x1 || row < y0 || row > y1) continue;
          n++; suma += a[i] + a[i + 1] + a[i + 2] + a[i + 3];
        }
        return { n, suma };
      };
      window.zorro.fijarPose({ cola: [0, 0] });
      const a0 = leer();
      window.zorro.fijarPose({ cola: [0.26, 1.0] });
      const a1 = leer();
      let difCadera = 0, difCola = 0;
      for (let i = 0; i < a0.length; i += 4) {
        const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
        const d = Math.abs(a0[i] - a1[i]) + Math.abs(a0[i + 1] - a1[i + 1]) + Math.abs(a0[i + 2] - a1[i + 2]) + Math.abs(a0[i + 3] - a1[i + 3]);
        if (d === 0) continue;
        if (col >= 200 && col <= 222 && row >= 236 && row <= 274) difCadera++;
        if (col >= 240 && col <= 300 && row >= 236 && row <= 288) difCola++;
      }
      window.zorro.fijarPose({ cola: [0, 0] });
      return { difCadera, difCola };
    })()`);
    ok(isoCola.difCadera === 0, `cola aislada: la cadera no cambia con el vaivén fuerte (${isoCola.difCadera} px en la caja de cadera)`);
    ok(isoCola.difCola > 200, `cola aislada: la cola sí se mueve (${isoCola.difCola} px en la caja de la cola)`);

    // Cola: la punta bushy blanca (zona de la cola en el frame 0: cols 238..278,
    // rows 232..274) tiene que estar y moverse con el vaivén (T7).
    await ch.evalJs('window.zorro.fijarPose({ pata: 0, parpado: 0, cabeza: [0, 0, 0], cola: [0, 0], oreja: 0, sacude: 0, bosteza: 0, respira: 0 }), 1');
    const colaInfo = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl'); const k = c.width / 360;
      const leer = () => {
        window.zorro.fijar({});
        const a = new Uint8Array(c.width * c.height * 4);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a);
        return a;
      };
      const punta = (a) => {
        let n = 0, sx = 0, sy = 0;
        for (let i = 0; i < a.length; i += 4) {
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          if (col < 238 || col > 278 || row < 232 || row > 274) continue;
          if (a[i + 3] > 127 && a[i] > 195 && a[i + 1] > 180 && a[i + 2] > 155) { n++; sx += col; sy += row; }
        }
        return { n, x: n ? sx / n : 0, y: n ? sy / n : 0 };
      };
      window.zorro.fijarPose({ cola: [0, 0] });
      const antes = punta(leer());
      window.zorro.fijarPose({ cola: [0.26, 1.0] });
      const despues = punta(leer());
      window.zorro.fijarPose({ cola: [0, 0] });
      return { antes, despues };
    })()`);
    const dCola = Math.hypot(colaInfo.despues.x - colaInfo.antes.x, colaInfo.despues.y - colaInfo.antes.y);
    ok(colaInfo.antes.n > 150, `cola: punta blanca presente en la zona de la cola (${colaInfo.antes.n} px crema)`);
    ok(dCola > 2 || Math.abs(colaInfo.despues.n - colaInfo.antes.n) > 40,
      `cola: el vaivén mueve la punta (centroide ${colaInfo.antes.x.toFixed(1)},${colaInfo.antes.y.toFixed(1)} → ${colaInfo.despues.x.toFixed(1)},${colaInfo.despues.y.toFixed(1)}; ${colaInfo.antes.n} → ${colaInfo.despues.n} px en la ventana)`);

    // Pata: la media marrón sube por delante del peto (fila 265, col 155 pasa de
    // crema a marrón). El hueco que deja abajo lo tapa el cuerpo con el color
    // proyectado del atlas: limitación del rig 2D, no un fallo del gesto.
    await ch.evalJs('window.zorro.fijarPose({ sacude: 0, bosteza: 0, respira: 0, oreja: 0, parpado: 0, cabeza: [0, 0, 0], cola: [0, 0], pata: 0 }), 1');
    const pataAntes = await ch.evalJs(sonda(265, 155));
    await ch.evalJs('window.zorro.fijarPose({ pata: 1 }), 1');
    const pataDespues = await ch.evalJs(sonda(265, 155));
    const pataAbajo = await ch.evalJs(sonda(297, 155));
    ok(pataAntes[0] > 180 && pataAntes[1] > 95 && pataAntes[1] < 160 && pataAntes[2] < 70, 'pata: la pata naranja está en su sitio ' + pataAntes.join(','));
    ok(pataDespues[0] < 170 && pataDespues[1] < 95 && pataDespues[3] === 255, 'pata: la media marrón sube al pecho ' + pataDespues.join(','));
    log.push('sonda pata abajo ' + pataAbajo.join(','));

    // Parpadeo: tapa el hexágono oscuro del ojo y deja la línea; sólo cambian
    // píxeles de la zona de los ojos.
    await ch.evalJs(`(() => {
      window.zorro.fijarPose({ pata: 0 }); window.zorro.fijar({});
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl');
      window.__px = new Uint8Array(c.width * c.height * 4);
      gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, window.__px);
      return 1;
    })()`);
    // Ojo abierto vs cerrado: cuántos píxeles oscuros hay en cada recuadro de ojo.
    const dif = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl');
      const k = c.width / 360, n = c.width * c.height * 4;
      const leer = () => {
        window.zorro.fijar({});
        const a = new Uint8Array(n);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a);
        return a;
      };
      const enOjo = (col, row) => row > 140 && row < 163 && ((col > 143 && col < 174) || (col > 186 && col < 217));
      const oscuro = (a, i) => a[i + 3] > 127 && a[i] < 120 && a[i + 1] < 90;
      const contar = (a) => {
        let osc = 0;
        for (let i = 0; i < n; i += 4) {
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          if (enOjo(col, row) && oscuro(a, i)) osc++;
        }
        return osc;
      };
      window.zorro.fijarPose({ parpado: 0 });
      const a = leer();
      window.zorro.fijarPose({ parpado: 1 });
      const b = leer();
      let cuenta = 0, fuera = 0, tapa = 0;
      for (let i = 0; i < n; i += 4) {
        const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
        const cambio = a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3];
        if (!cambio) continue;
        cuenta++;
        if (!enOjo(col, row)) fuera++;
        else if (oscuro(a, i) && b[i + 3] > 127 && b[i] > 200) tapa++;
      }
      return { cuenta, fuera, tapa, oscurosAntes: contar(a), oscurosDespues: contar(b) };
    })()`);
    ok(dif.cuenta > 400 && dif.fuera === 0, `parpadeo: sólo cambia la zona de los ojos (${dif.cuenta} px, ${dif.fuera} fuera)`);
    ok(dif.oscurosAntes > 200 && dif.oscurosDespues < dif.oscurosAntes * 0.6, `parpadeo: el parche tapa el ojo (oscuros ${dif.oscurosAntes} → ${dif.oscurosDespues})`);
    ok(dif.tapa > 200 && dif.tapa < dif.oscurosAntes, `parpadeo: queda una línea fina (${dif.tapa} px tapados por el parche, ${dif.oscurosDespues} oscuros = línea)`);
    log.push('captura ' + (await ch.captura('s3-parpadeo-cerrado')));

    // Bostezo (T8c): la mandíbula baja y aparece el interior de la boca (fondo
    // marrón vino + lengua rosa); con la boca cerrada no hay píxeles de boca.
    const boca = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl'); const k = c.width / 360;
      const leer = () => {
        window.zorro.fijar({});
        const a = new Uint8Array(c.width * c.height * 4);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a);
        return a;
      };
      const enBoca = (col, row) => col >= 146 && col <= 214 && row >= 150 && row <= 215;
      const contar = (a) => {
        let rosa = 0, vino = 0, opacos = 0;
        for (let i = 0; i < a.length; i += 4) {
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          if (!enBoca(col, row)) continue;
          if (a[i + 3] > 127) opacos++;
          const r = a[i], g = a[i + 1], b = a[i + 2];
          if (a[i + 3] > 127 && r > 165 && g > 70 && g < 150 && b > 70 && b < 150 && r - g > 50 && Math.abs(g - b) < 35) rosa++;
          if (a[i + 3] > 127 && r >= 30 && r <= 58 && g < 34 && b < 30) vino++;
        }
        return { rosa, vino, opacos };
      };
      window.zorro.fijarPose({ parpado: 0, bosteza: 0 });
      const cerrada = leer();
      const c0 = contar(cerrada);
      window.zorro.fijarPose({ bosteza: 1 });
      const abierta = leer();
      const c1 = contar(abierta);
      // la mandíbula baja: cambian píxeles en la zona del mentón/boca
      let dif = 0;
      for (let i = 0; i < cerrada.length; i += 4) {
        const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
        if (col < 146 || col > 214 || row < 150 || row > 225) continue;
        if (cerrada[i] !== abierta[i] || cerrada[i + 1] !== abierta[i + 1] || cerrada[i + 2] !== abierta[i + 2] || cerrada[i + 3] !== abierta[i + 3]) dif++;
      }
      window.zorro.fijarPose({ bosteza: 0 });
      return { c0, c1, dif };
    })()`);
    ok(boca.c0.rosa === 0, `boca cerrada: sin lengua visible (${boca.c0.rosa} px rosa, ${boca.c0.vino} vino)`);
    ok(boca.c1.rosa > 60, `bostezo: aparece la lengua rosa (${boca.c1.rosa} px)`);
    ok(boca.c1.vino - boca.c0.vino > 800, `bostezo: aparece el interior de la boca (vino ${boca.c0.vino} → ${boca.c1.vino} px)`);
    ok(boca.dif > 400, `bostezo: la mandíbula baja y cambia el mentón/boca (${boca.dif} px)`);
    log.push('captura ' + (await ch.captura('s3-bosteza-cerrada')));

    // Movimiento reducido: pose estática, sin bucle (dos capturas iguales).
    await ch.evalJs('window.zorro.fijarPose({ parpado: 0 }), 1');
    const f1 = await ch.evalJs('window.zorro.resumen().firma');
    await new Promise((ok) => setTimeout(ok, 600));
    const f2 = await ch.evalJs('window.zorro.resumen().firma');
    ok(f1 === f2, 'movimiento reducido: pose estática (misma firma tras 600 ms)');
    ok(await ch.evalJs('window.zorro.estado.t === 0'), 'movimiento reducido: sin acumular tiempo de animación');

    // Sin movimiento reducido: bostezo con clic y con Enter, mirada al puntero, parpadeo.
    await media(false);
    await abrirLab();
    const rect = await ch.evalJs(`(() => { const b = document.getElementById('escena').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1 });
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', buttons: 0, clickCount: 1 });
    await new Promise((ok) => setTimeout(ok, 260));
    const bost1 = await ch.evalJs('({ bosteza: window.zorro.pose.bosteza, parpado: window.zorro.pose.parpado })');
    ok(bost1.bosteza > 0.35, `clic: bosteza (apertura ${bost1.bosteza.toFixed(2)} a los 260 ms)`);
    await new Promise((ok) => setTimeout(ok, 420));
    const bost2 = await ch.evalJs('({ bosteza: window.zorro.pose.bosteza, parpado: window.zorro.pose.parpado })');
    ok(bost2.bosteza > 0.85, `bostezo: sostiene la boca abierta (${bost2.bosteza.toFixed(2)})`);
    ok(bost2.parpado > 0.5, `bostezo: entrecierra los ojos (parpado ${bost2.parpado.toFixed(2)})`);
    await ch.captura('s3-bosteza');
    await new Promise((ok) => setTimeout(ok, 800));
    ok(await ch.evalJs('window.zorro.pose.bosteza === 0'), 'bostezo: cierra la boca (bosteza = 0)');
    await ch.evalJs(`document.getElementById('escena').focus(), 1`);
    await ch.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await ch.cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await new Promise((ok) => setTimeout(ok, 260));
    ok(await ch.evalJs('window.zorro.pose.bosteza > 0.35'), 'Enter: bosteza');
    await new Promise((ok) => setTimeout(ok, 1400));
    ok(await ch.evalJs('window.zorro.pose.bosteza === 0'), 'Enter: el bostezo se cierra solo');

    // Mirada al puntero: a la derecha el yaw de cabeza va a positivo.
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x + 260, y: rect.y - 200 });
    await new Promise((ok) => setTimeout(ok, 500));
    const der = await ch.evalJs('window.zorro.pose.cabeza.slice()');
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x - 260, y: rect.y + 120 });
    await new Promise((ok) => setTimeout(ok, 500));
    const izq = await ch.evalJs('window.zorro.pose.cabeza.slice()');
    ok(der[0] > 0.3, `mira al puntero a la derecha (yaw ${der[0].toFixed(2)}, pitch ${der[1].toFixed(2)})`);
    ok(izq[0] < -0.3, `mira al puntero a la izquierda (yaw ${izq[0].toFixed(2)}, pitch ${izq[1].toFixed(2)})`);
    ok(der[1] > 0.1 && izq[1] < -0.1, 'pitch sigue arriba/abajo del puntero (arriba ' + der[1].toFixed(2) + ', abajo ' + izq[1].toFixed(2) + ')');
    log.push('captura ' + (await ch.captura('s3-mira')));

    // Parpadeo automático: en algunos segundos el párpado llega a cerrarse.
    let visto = false;
    for (let i = 0; i < 240 && !visto; i++) {
      await new Promise((ok) => setTimeout(ok, 25));
      visto = await ch.evalJs('window.zorro.pose.parpado > 0.5');
    }
    ok(visto, 'parpadeo automático observado');
  },

  async s4() {
    await media(false);
    await abrirLab();
    // 1) La animación corre en reposo: dos lecturas separadas difieren.
    const f1 = await ch.evalJs('window.zorro.resumen().firma');
    await new Promise((ok) => setTimeout(ok, 450));
    const f2 = await ch.evalJs('window.zorro.resumen().firma');
    ok(f1 !== f2, `en reposo la animación corre (firma ${f1} → ${f2})`);

    // 2) Recorrido del ciclo de gestos: cada gesto se observa y se captura.
    const metas = {
      pata: (p) => p.pata > 0.65,
      parpadeo: (p) => p.parpado > 0.5,
      sacude: (p) => Math.abs(p.sacude) > 0.1,
      mira: (p) => Math.abs(p.yaw) > 0.5,
      ladea: (p) => Math.abs(p.roll) > 0.22,
      bosteza: (p) => p.bosteza > 0.5,
      menea: (p) => p.cola > 0.17,
      nada: (p) => p.cola < 0.11 && Math.abs(p.yaw) < 0.18 && p.pata < 0.05,
      oreja: (p) => Math.abs(p.oreja) > 0.08,
    };
    const vistos = {};
    const fin = Date.now() + 36000;
    while (Date.now() < fin && !Object.keys(metas).every((k) => vistos[k])) {
      const p = await ch.evalJs(`(() => { const z = window.zorro; return {
        pata: z.pose.pata, parpado: z.pose.parpado, sacude: z.pose.sacude, yaw: z.pose.cabeza[0],
        roll: z.pose.cabeza[2], bosteza: z.pose.bosteza, cola: z.pose.cola[0], oreja: z.pose.oreja }; })()`);
      for (const [k, cond] of Object.entries(metas)) {
        if (vistos[k] === undefined && cond(p)) {
          vistos[k] = k === 'parpadeo' ? 'ver s3-parpadeo-cerrado' : await ch.captura('s4-' + k);
          log.push(`gesto ${k}: ${JSON.stringify(p)} → ${vistos[k]}`);
        }
      }
      await new Promise((ok) => setTimeout(ok, 40));
    }
    for (const k of Object.keys(metas)) ok(vistos[k] !== undefined, `gesto observado: ${k}`);

    // 3) Etiqueta accesible e instrucciones visibles.
    const a11y = await ch.evalJs(`(() => { const e = document.getElementById('escena'); const b = document.getElementById('tema');
      return { rol: e.getAttribute('role'), etiqueta: e.getAttribute('aria-label'), tabindex: e.getAttribute('tabindex'),
        ayuda: document.getElementById('ayuda').textContent, boton: b.textContent }; })()`);
    ok(a11y.rol === 'img' && a11y.etiqueta.length > 30, `etiqueta accesible (${a11y.rol}): "${a11y.etiqueta}"`);
    ok(a11y.tabindex === '0', 'la escena es enfocable por teclado');
    ok(a11y.ayuda.includes('Arrastrá') && a11y.ayuda.includes('bostece'), `instrucciones visibles: "${a11y.ayuda}"`);

    // 4) Fondo claro / oscuro.
    const b = await ch.evalJs(`(() => { const r = document.getElementById('tema').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, fondo: getComputedStyle(document.body).backgroundColor }; })()`);
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', buttons: 1, clickCount: 1 });
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
    await new Promise((ok) => setTimeout(ok, 500));
    const claro = await ch.evalJs(`({ tema: document.documentElement.dataset.tema, boton: document.getElementById('tema').textContent, fondo: getComputedStyle(document.body).backgroundColor })`);
    ok(claro.tema === 'claro', `toggle de fondo: data-tema=${claro.tema}, botón "${claro.boton}"`);
    ok(claro.fondo !== b.fondo, `el fondo cambia de color (${b.fondo} → ${claro.fondo})`);
    log.push('captura ' + (await ch.captura('s4-fondo-claro')));
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', buttons: 1, clickCount: 1 });
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
    await new Promise((ok) => setTimeout(ok, 400));
    ok(await ch.evalJs(`document.documentElement.dataset.tema === 'oscuro'`), 'vuelve al fondo oscuro');

    // 5) Panel corto (~780x333 CSS): escena + ayuda + botón entran sin scroll.
    await ch.cmd('Emulation.setDeviceMetricsOverride', { width: 780, height: 333, deviceScaleFactor: 1, mobile: false });
    await abrirLab();
    const corto = await ch.evalJs(`(() => {
      const b = document.getElementById('tema').getBoundingClientRect();
      const a = document.getElementById('ayuda').getBoundingClientRect();
      const e = document.getElementById('escena').getBoundingClientRect();
      const c = document.getElementById('lienzo');
      return { alto: innerHeight, ancho: innerWidth, scroll: document.documentElement.scrollHeight,
        botonFondo: b.bottom, ayudaFondo: a.bottom, escenaAncho: e.width, escenaAlto: e.height,
        lienzo: c.width, lienzoAlto: c.height };
    })()`);
    ok(corto.scroll <= corto.alto + 1, `panel corto 780x333 sin scroll vertical (scrollHeight ${corto.scroll} <= ${corto.alto})`);
    ok(corto.botonFondo <= corto.alto && corto.ayudaFondo <= corto.alto,
      `ayuda y botón dentro del panel (ayuda ${corto.ayudaFondo.toFixed(0)}px, botón ${corto.botonFondo.toFixed(0)}px de ${corto.alto})`);
    ok(corto.escenaAncho >= 140 && Math.abs(corto.escenaAncho - corto.escenaAlto) < 1,
      `escena cuadrada y usable (${corto.escenaAncho.toFixed(0)}x${corto.escenaAlto.toFixed(0)} CSS px, lienzo ${corto.lienzo}x${corto.lienzoAlto})`);
    const rc = await ch.evalJs('window.zorro.resumen()');
    ok(rc.cobertura > 3000 && rc.borde === 0, `el zorro se dibuja entero en el panel corto (${rc.cobertura} px, borde=${rc.borde})`);
    log.push('captura ' + (await ch.captura('s4-panel-corto')));
    await ch.cmd('Emulation.setDeviceMetricsOverride', { width: 820, height: 940, deviceScaleFactor: 1, mobile: false });
  },
};

await etapas[etapa]();
// Los avisos de rendimiento del driver (SwiftShader) los provoca el propio
// readPixels de esta verificación, no la página.
const consola = ch.consola.filter((l) => !l.includes('favicon') && !l.includes('GL Driver Message'));
ok(consola.length === 0, 'consola limpia' + (consola.length ? ': ' + consola.join(' | ') : ''));
console.log(log.join('\n'));
console.log(`\netapa ${etapa}: ${process.exitCode ? 'CON FALLAS' : 'ok'}`);
await ch.cerrar();
srv.cerrar();
process.exit(process.exitCode || 0);
