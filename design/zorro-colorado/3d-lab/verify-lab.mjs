// Verificación del lab del zorro (T5) en Chrome headless por CDP.
// Uso: node design/zorro-colorado/3d-lab/verify-lab.mjs s1|s2|s3|s4|s5|s6
// Guarda capturas en design/zorro-colorado/3d-lab/verify/.

import { servir, lanzarChrome } from './verify-lib.mjs';

const etapa = process.argv[2] || 's4';
const srv = await servir();
const ch = await lanzarChrome();
const url = srv.url + '/fox-lab.html';
const log = [];
const ok = (cond, txt) => { log.push((cond ? 'ok  ' : 'FALLA ') + txt); if (!cond) process.exitCode = 1; };

async function abrirLab(qs = '') {
  await ch.abrir(url + qs);
  await ch.esperar('window.zorro && window.zorro.listo');
  await ch.evalJs('document.fonts.ready.then(()=>true)');
}

const media = (rm) => ch.cmd('Emulation.setEmulatedMedia', {
  features: rm ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [],
});

// Compara el lienzo (puesto en el yaw del frame k) contra el frame k del atlas:
// el motor muestrea el atlas en el mismo espacio que proyecta la malla, así que
// en un yaw entero la silueta y el color deben coincidir texel a texel.
const compararFrame = (k, pose = 'sit') => ch.evalJs(`(async () => {
  const STEP = Math.PI * 2 / 40;
  await window.zorro.cargarPose('${pose}');
  window.zorro.setPose('${pose}');
  window.zorro.fijar({ giro: -${k} * STEP });
  const c = document.getElementById('lienzo');
  const gl = c.getContext('webgl');
  const lado = c.width;
  const px = new Uint8Array(lado * lado * 4);
  gl.readPixels(0, 0, lado, lado, gl.RGBA, gl.UNSIGNED_BYTE, px);
  // T11: el runtime usa el atlas WebP; se compara contra el mismo WebP decodificado
  // por el navegador (misma decodificación que muestrea el motor).
  const bmp = await createImageBitmap(await (await fetch('./renders/atlas/${pose === 'stand' ? 'fox-atlas-stand' : 'fox-atlas'}.webp')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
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
    // En headless el bucle rAF puede ir lento: se espera a que el giro avance
    // (antes 250 ms fijos) con un plazo amplio, sin cambiar el umbral.
    for (let i = 0; i < 40; i++) {
      await new Promise((ok) => setTimeout(ok, 50));
      if (await ch.evalJs(`window.zorro.estado.giro > ${gSuelto} + 0.3`)) break;
    }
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
          // lengua del bostezo = vec3(0.84,0.44,0.42) ≈ (214,112,107); predicado
          // ajustado a ese rosa para no confundir bordes naranja/crema (WebP con pérdida).
          if (a[i + 3] > 127 && r > 180 && g >= 80 && g <= 140 && b >= 80 && b <= 140 && r - g > 70 && Math.abs(g - b) < 20) rosa++;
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
    // El bucle rAF de headless varía con la carga: se sondea con plazo en vez
    // de esperar tiempos fijos (mismos umbrales).
    const sondear = async (expr, ms) => {
      const fin = Date.now() + ms;
      while (Date.now() < fin) { if (await ch.evalJs(expr)) return true; await new Promise((ok) => setTimeout(ok, 40)); }
      return false;
    };
    await sondear('window.zorro.pose.bosteza > 0.35', 4000);
    const bost1 = await ch.evalJs('({ bosteza: window.zorro.pose.bosteza, parpado: window.zorro.pose.parpado })');
    ok(bost1.bosteza > 0.35, `clic: bosteza (apertura ${bost1.bosteza.toFixed(2)} tras el clic)`);
    await sondear('window.zorro.pose.bosteza > 0.85', 4000);
    const bost2 = await ch.evalJs('({ bosteza: window.zorro.pose.bosteza, parpado: window.zorro.pose.parpado })');
    ok(bost2.bosteza > 0.85, `bostezo: sostiene la boca abierta (${bost2.bosteza.toFixed(2)})`);
    ok(bost2.parpado > 0.5, `bostezo: entrecierra los ojos (parpado ${bost2.parpado.toFixed(2)})`);
    await ch.captura('s3-bosteza');
    ok(await sondear('window.zorro.pose.bosteza === 0', 8000), 'bostezo: cierra la boca (bosteza = 0)');
    await ch.evalJs(`document.getElementById('escena').focus(), 1`);
    await ch.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await ch.cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    ok(await sondear('window.zorro.pose.bosteza > 0.35', 4000), 'Enter: bosteza');
    ok(await sondear('window.zorro.pose.bosteza === 0', 8000), 'Enter: el bostezo se cierra solo');

    // Mirada al puntero: a la derecha el yaw de cabeza va a positivo.
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x + 260, y: rect.y - 200 });
    await sondear('window.zorro.pose.cabeza[0] > 0.3 && window.zorro.pose.cabeza[1] > 0.1', 4000);
    const der = await ch.evalJs('window.zorro.pose.cabeza.slice()');
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x - 260, y: rect.y + 120 });
    await sondear('window.zorro.pose.cabeza[0] < -0.3 && window.zorro.pose.cabeza[1] < -0.1', 4000);
    const izq = await ch.evalJs('window.zorro.pose.cabeza.slice()');
    ok(der[0] > 0.3, `mira al puntero a la derecha (yaw ${der[0].toFixed(2)}, pitch ${der[1].toFixed(2)})`);
    ok(izq[0] < -0.3, `mira al puntero a la izquierda (yaw ${izq[0].toFixed(2)}, pitch ${izq[1].toFixed(2)})`);
    ok(der[1] > 0.1 && izq[1] < -0.1, 'pitch sigue arriba/abajo del puntero (arriba ' + der[1].toFixed(2) + ', abajo ' + izq[1].toFixed(2) + ')');
    log.push('captura ' + (await ch.captura('s3-mira')));

    // Parpadeo automático: en algunos segundos el párpado llega a cerrarse.
    let visto = false;
    for (let i = 0; i < 600 && !visto; i++) {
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
    let f2 = f1;
    for (let i = 0; i < 40 && f2 === f1; i++) {
      await new Promise((ok) => setTimeout(ok, 100));
      f2 = await ch.evalJs('window.zorro.resumen().firma');
    }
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
      pararse: (p) => p.trans !== null || p.pose === 'stand',
    };
    const vistos = {};
    // El ciclo de gestos creció con 'pararse' (~9.6 s) y en headless el bucle
    // rAF puede ir a la mitad: se amplía el plazo de 36 s a 75 s.
    const fin = Date.now() + 75000;
    while (Date.now() < fin && !Object.keys(metas).every((k) => vistos[k])) {
      const p = await ch.evalJs(`(() => { const z = window.zorro; return {
        pata: z.pose.pata, parpado: z.pose.parpado, sacude: z.pose.sacude, yaw: z.pose.cabeza[0],
        roll: z.pose.cabeza[2], bosteza: z.pose.bosteza, cola: z.pose.cola[0], oreja: z.pose.oreja,
        pose: z.estado.pose, trans: z.estado.transicion }; })()`);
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

  async s5() {
    // Pose parada (T9b): atlas y proxy propios, encuadre alineado con el
    // sentado, gestos en la pose parada y transición disuelta con 'pararse'.
    await media(true);
    await abrirLab();
    await ch.evalJs("window.zorro.cargarPose('stand').then(() => true)");

    // 1) Yaws enteros contra el atlas parado.
    for (const [deg, k] of [[0, 0], [90, 30], [180, 20], [250, 12]]) {
      const cmp = await compararFrame(k, 'stand');
      const pct = ((cmp.coincide / cmp.opacos) * 100).toFixed(2);
      ok(cmp.coincide / cmp.opacos > 0.985, `parado yaw ${deg}° (frame k=${k}) coincide con su atlas: ${pct}% (${cmp.coincide}/${cmp.opacos}, difColor=${cmp.colorDif}, soloCanvas=${cmp.soloCanvas}, soloAtlas=${cmp.soloAtlas})`);
      const r = await ch.evalJs('window.zorro.resumen()');
      ok(r.borde === 0, `parado yaw ${deg}° sin recorte del proxy (borde=${r.borde})`);
      log.push('captura ' + (await ch.captura(`s5-stand-yaw-${String(deg).padStart(3, '0')}`)));
    }

    // 2) Encuadre: pies a la misma altura, silueta centrada y tamaño comparable.
    const enc = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl'); const k = c.width / 360;
      const caja = (pose) => {
        window.zorro.setPose(pose); window.zorro.fijar({ giro: 0 });
        window.zorro.fijarPose({ bosteza: 0, parpado: 0, pata: 0, cola: [0, 0], oreja: 0, sacude: 0, respira: 0, cabeza: [0, 0, 0], anticipa: 0 });
        const a = new Uint8Array(c.width * c.height * 4);
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a);
        let mnx = 999, mxx = -1, mny = 999, mxy = -1, n = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (a[i + 3] < 128) continue;
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          n++; mnx = Math.min(mnx, col); mxx = Math.max(mxx, col); mny = Math.min(mny, row); mxy = Math.max(mxy, row);
        }
        return { n, x: [mnx, mxx], y: [mny, mxy] };
      };
      return { sit: caja('sit'), stand: caja('stand') };
    })()`);
    const cxSit = (enc.sit.x[0] + enc.sit.x[1]) / 2, cxStand = (enc.stand.x[0] + enc.stand.x[1]) / 2;
    ok(Math.abs(enc.stand.y[1] - enc.sit.y[1]) <= 6, `pies al mismo nivel (sentado ${enc.sit.y[1].toFixed(0)} vs parado ${enc.stand.y[1].toFixed(0)} en 360)`);
    ok(Math.abs(cxStand - 180) <= 12, `silueta parada centrada (centro x ${cxStand.toFixed(1)} vs 180)`);
    ok(Math.abs(cxSit - cxStand) <= 20, `centros horizontales alineados (sentado ${cxSit.toFixed(1)}, parado ${cxStand.toFixed(1)})`);
    ok(enc.stand.n / enc.sit.n > 0.55 && enc.stand.n / enc.sit.n < 1.15, `tamaño en pantalla comparable (área parado/sentado ${(enc.stand.n / enc.sit.n).toFixed(2)})`);

    // 3) Disolución sentado ↔ parado: tramada por píxel, sin huecos ni recorte.
    const dis = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl');
      const leer = () => { const a = new Uint8Array(c.width * c.height * 4); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const quieta = (pose) => {
        window.zorro.setPose(pose); window.zorro.fijar({ giro: 0 });
        window.zorro.fijarPose({ bosteza: 0, parpado: 0, pata: 0, cola: [0, 0], oreja: 0, sacude: 0, respira: 0, cabeza: [0, 0, 0], anticipa: 0 });
        return leer();
      };
      const a = quieta('sit'), b = quieta('stand');
      let opA = 0, opB = 0, union = 0;
      for (let i = 3; i < a.length; i += 4) {
        const ao = a[i] > 127, bo = b[i] > 127;
        if (ao) opA++; if (bo) opB++; if (ao || bo) union++;
      }
      const analizar = (t) => {
        window.zorro.setPose('sit'); window.zorro.setTrans('sit', 'stand', t);
        const m = leer();
        let difA = 0, difUnion = 0, opacos = 0, ajenos = 0, bOp = 0, bIgual = 0, aSolo = 0, aSoloIgual = 0, borde = 0;
        for (let i = 0; i < m.length; i += 4) {
          const p = i / 4, col = p % c.width, row = Math.floor(p / c.width);
          const mo = m[i + 3] > 127, ao = a[i + 3] > 127, bo = b[i + 3] > 127;
          const ec = (x) => m[i] === x[i] && m[i + 1] === x[i + 1] && m[i + 2] === x[i + 2] && m[i + 3] === x[i + 3];
          if (mo) { opacos++; if (col === 0 || row === 0 || col === c.width - 1 || row === c.height - 1) borde++; }
          if (!ec(a)) difA++;
          if (bo) { bOp++; if (ec(b)) bIgual++; if (!mo || !ec(b)) difUnion++; }
          else if (ao) { aSolo++; if (ec(a)) aSoloIgual++; if (!mo || !ec(a)) difUnion++; }
          else if (mo) ajenos++;
        }
        return { difA, difUnion, opacos, ajenos, bOp, bIgual, aSolo, aSoloIgual, borde };
      };
      return { t0: analizar(0), tm: analizar(0.5), t1: analizar(1), opA, opB, union };
    })()`);
    ok(dis.t0.difA === 0, `disolución t=0 es exactamente la pose sentada (${dis.t0.difA} px distintos, ${dis.opA} opacos)`);
    ok(dis.t1.difUnion === 0 && dis.t1.ajenos === 0, `disolución t=1 es exactamente la pose parada donde tapa y la sentada donde no (${dis.t1.difUnion} px distintos)`);
    const mix = dis.tm.bIgual / Math.max(1, dis.tm.bOp);
    ok(mix > 0.42 && mix < 0.58, `disolución t=0.5 mezcla tramada (~mitad de la parada: ${(mix * 100).toFixed(1)}%, ${dis.tm.bIgual}/${dis.tm.bOp} px)`);
    ok(dis.tm.ajenos === 0, `disolución t=0.5 sin píxeles ajenos a las dos poses (${dis.tm.ajenos})`);
    // La pose de origen se dibuja entera: su silueta nunca se abre; la de destino
    // asoma de a poco (los píxeles que sólo tapa la parada aparecen con el dither).
    ok(dis.tm.opacos >= dis.opA && dis.tm.opacos < dis.union, `disolución sin huecos en la pose de origen (${dis.tm.opacos} px opacos ≥ ${dis.opA}; unión ${dis.union})`);
    ok(dis.tm.aSoloIgual === dis.tm.aSolo && dis.tm.aSolo > 1000, `disolución: donde sólo llega la sentada se ve la sentada (${dis.tm.aSoloIgual}/${dis.tm.aSolo})`);
    ok(dis.tm.borde === 0 && dis.t0.borde === 0 && dis.t1.borde === 0, 'disolución sin recorte en el borde del lienzo');
    await ch.evalJs(`window.zorro.setPose('sit'), window.zorro.setTrans('sit', 'stand', 0.5), 1`);
    log.push('captura ' + (await ch.captura('s5-stand-disolucion')));

    // 4) Gestos en la pose parada (pose fija, movimiento reducido).
    const gestos = await ch.evalJs(`(() => {
      const c = document.getElementById('lienzo'); const gl = c.getContext('webgl'); const k = c.width / 360;
      window.zorro.setPose('stand'); window.zorro.fijar({ giro: 0 });
      const reset = () => window.zorro.fijarPose({ bosteza: 0, parpado: 0, pata: 0, cola: [0, 0], oreja: 0, sacude: 0, respira: 0, cabeza: [0, 0, 0], anticipa: 0 });
      const leer = () => { window.zorro.fijar({}); const a = new Uint8Array(c.width * c.height * 4); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const bboxDif = (a, b, cond = () => true) => {
        let n = 0, mnx = 999, mxx = -1, mny = 999, mxy = -1;
        for (let i = 0; i < a.length; i += 4) {
          if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3]) continue;
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          if (!cond(col, row)) continue;
          n++; mnx = Math.min(mnx, col); mxx = Math.max(mxx, col); mny = Math.min(mny, row); mxy = Math.max(mxy, row);
        }
        return { n, x: [mnx, mxx], y: [mny, mxy] };
      };
      const enOjo = (col, row) => col >= 140 && col <= 220 && row >= 155 && row <= 190;
      const enBoca = (col, row) => col >= 140 && col <= 220 && row >= 155 && row <= 215;
      const contar = (a) => {
        let rosa = 0, vino = 0, oscuros = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (a[i + 3] < 128) continue;
          const p = i / 4, col = (p % c.width) / k, row = (c.height - 1 - Math.floor(p / c.width)) / k;
          if (!enBoca(col, row)) continue;
          const r = a[i], g = a[i + 1], b = a[i + 2];
          if (r > 180 && g >= 80 && g <= 140 && b >= 80 && b <= 140 && r - g > 70 && Math.abs(g - b) < 20) rosa++;
          if (r >= 30 && r <= 58 && g < 34 && b < 30) vino++;
          if (r < 110 && g < 90) oscuros++;
        }
        return { rosa, vino, oscuros };
      };
      const out = {};
      reset(); const base = leer();
      // bostezo
      out.bocaCerrada = contar(base);
      window.zorro.fijarPose({ bosteza: 1 });
      const abierta = leer();
      out.bocaAbierta = contar(abierta);
      out.bocaDif = bboxDif(base, abierta, enBoca).n;
      reset();
      // parpadeo
      window.zorro.fijarPose({ parpado: 1 });
      const cerrado = leer();
      out.parpadeo = bboxDif(base, cerrado);
      out.parpadeoFuera = bboxDif(base, cerrado, (col, row) => !enOjo(col, row)).n;
      out.oscurosAntes = contar(base).oscuros; out.oscurosDespues = contar(cerrado).oscuros;
      reset();
      // orejas
      window.zorro.fijarPose({ oreja: 0.2 });
      out.oreja = bboxDif(base, leer());
      reset();
      // pata delantera izquierda
      window.zorro.fijarPose({ pata: 1 });
      out.pata = bboxDif(base, leer());
      reset();
      // cola: sólo la cola (a la derecha en yaw 0), 0 px en el cuerpo/grupa
      window.zorro.fijarPose({ cola: [0.26, 1] });
      const wag = leer();
      out.cola = bboxDif(base, wag);
      out.colaCuerpo = bboxDif(base, wag, (col, row) => col >= 120 && col <= 200).n;
      reset();
      // anticipación (bob para pararse): sube el cuerpo/cabeza
      window.zorro.fijarPose({ anticipa: 1 });
      const ant = leer();
      out.anticipa = bboxDif(base, ant).n;
      const alto = (a) => { let mn = 999; for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 128) continue; const p = i / 4, row = (c.height - 1 - Math.floor(p / c.width)) / k; mn = Math.min(mn, row); } return mn; };
      out.altoBase = alto(base); out.altoAnticipa = alto(ant);
      reset();
      return out;
    })()`);
    ok(gestos.bocaCerrada.rosa === 0, `parado boca cerrada: sin lengua (${gestos.bocaCerrada.rosa} px rosa, ${gestos.bocaCerrada.vino} vino)`);
    ok(gestos.bocaAbierta.rosa > 60, `parado bostezo: aparece la lengua rosa (${gestos.bocaAbierta.rosa} px)`);
    ok(gestos.bocaAbierta.vino - gestos.bocaCerrada.vino > 400, `parado bostezo: aparece el interior de la boca (vino ${gestos.bocaCerrada.vino} → ${gestos.bocaAbierta.vino} px)`);
    ok(gestos.bocaDif > 400, `parado bostezo: la mandíbula baja y cambia la boca (${gestos.bocaDif} px)`);
    ok(gestos.parpadeo.n > 400 && gestos.parpadeoFuera === 0, `parado parpadeo: sólo cambia la zona de los ojos (${gestos.parpadeo.n} px, ${gestos.parpadeoFuera} fuera)`);
    ok(gestos.oscurosDespues < gestos.oscurosAntes, `parado parpadeo: el parche tapa los ojos (oscuros ${gestos.oscurosAntes} → ${gestos.oscurosDespues})`);
    ok(gestos.oreja.n > 1000 && gestos.oreja.y[1] <= 150, `parado orejas: cambia sólo la zona de las orejas (${gestos.oreja.n} px, filas ${gestos.oreja.y[0].toFixed(0)}..${gestos.oreja.y[1].toFixed(0)})`);
    ok(gestos.pata.n > 1000 && gestos.pata.y[0] >= 240, `parado pata: levanta la pata delantera (${gestos.pata.n} px, filas ${gestos.pata.y[0].toFixed(0)}..${gestos.pata.y[1].toFixed(0)})`);
    ok(gestos.cola.n > 400 && gestos.colaCuerpo === 0, `parado cola: mueve sólo la cola, no la grupa (${gestos.cola.n} px, ${gestos.colaCuerpo} en el cuerpo)`);
    ok(gestos.anticipa > 5000 && gestos.altoAnticipa < gestos.altoBase - 2, `parado anticipación: sube el cuerpo (${gestos.anticipa} px, alto ${gestos.altoBase.toFixed(0)} → ${gestos.altoAnticipa.toFixed(0)})`);
    await ch.evalJs(`window.zorro.setPose('stand'), window.zorro.fijarPose({ bosteza: 1 }), 1`);
    log.push('captura ' + (await ch.captura('s5-stand-bosteza')));
    await ch.evalJs(`window.zorro.fijarPose({ bosteza: 0, parpado: 1 }), 1`);
    log.push('captura ' + (await ch.captura('s5-stand-parpadeo')));
    await ch.evalJs(`window.zorro.fijarPose({ parpado: 0, pata: 1 }), 1`);
    log.push('captura ' + (await ch.captura('s5-stand-pata')));
    await ch.evalJs(`window.zorro.fijarPose({ pata: 0 }), window.zorro.setPose('sit'), 1`);
    ok(await ch.evalJs('window.zorro.estado.t === 0'), 'movimiento reducido: pose parada sin bucle de animación');

    // 5) Gesto 'pararse' con animación: sentado → disolución → parado (sub-gestos,
    //    incluido el bostezo) → disolución → sentado.
    await media(false);
    await abrirLab();
    const esperarHasta = async (expr, ms) => {
      const fin = Date.now() + ms;
      while (Date.now() < fin) {
        if (await ch.evalJs(expr)) return true;
        await new Promise((ok) => setTimeout(ok, 60));
      }
      return false;
    };
    const enDisolucion = await esperarHasta('window.zorro.estado.transicion !== null && window.zorro.estado.transicion > 0.25 && window.zorro.estado.transicion < 0.85', 90000);
    const rDis = await ch.evalJs('window.zorro.resumen()');
    ok(enDisolucion && rDis.cobertura > 20000 && rDis.borde === 0, `pararse: disolución sentado→parado en curso (trans ${await ch.evalJs('window.zorro.estado.transicion')}, ${rDis.cobertura} px, borde=${rDis.borde})`);
    if (enDisolucion) log.push('captura ' + (await ch.captura('s5-stand-pararse-disolucion')));
    const parado = await esperarHasta("window.zorro.estado.pose === 'stand' && window.zorro.estado.transicion === null", 60000);
    const rPar = await ch.evalJs('window.zorro.resumen()');
    ok(parado && rPar.cobertura > 20000 && rPar.borde === 0, `pararse: queda parado sin recorte (${rPar.cobertura} px, borde=${rPar.borde})`);
    if (parado) log.push('captura ' + (await ch.captura('s5-stand-parado')));
    const bostezaParado = await esperarHasta("window.zorro.estado.pose === 'stand' && window.zorro.pose.bosteza > 0.5", 60000);
    ok(bostezaParado, 'pararse: mientras está parado hace sub-gestos (bosteza)');
    if (bostezaParado) log.push('captura ' + (await ch.captura('s5-stand-bosteza-gesto')));
    const vuelveDisol = await esperarHasta("window.zorro.estado.transicion !== null && window.zorro.estado.transicion > 0.25 && window.zorro.estado.transicion < 0.85 && window.zorro.estado.pose === 'stand'", 60000);
    const rVuelta = await ch.evalJs('window.zorro.resumen()');
    ok(vuelveDisol && rVuelta.cobertura > 20000 && rVuelta.borde === 0, `pararse: disolución parado→sentado (${rVuelta.cobertura} px, borde=${rVuelta.borde})`);
    const sentado = await esperarHasta("window.zorro.estado.pose === 'sit' && window.zorro.estado.transicion === null", 60000);
    ok(sentado, 'pararse: vuelve a sentarse solo');
  },

  async s6() {
    // T10 + T11: comportamiento por proximidad del puntero (zonas lejos /
    // medio / cerca con histéresis y debounce) y carga diferida de la pose
    // parada (atlas WebP).
    // 1) Movimiento reducido: el puntero cerca no para ni bosteza.
    await media(true);
    await abrirLab();
    const c0 = await ch.evalJs(`(() => { const b = document.getElementById('escena').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height * 0.51, w: b.width }; })()`);
    await ch.evalJs(`window.dispatchEvent(new PointerEvent('pointermove', { clientX: ${c0.x}, clientY: ${c0.y}, pointerType: 'mouse', bubbles: true })), 1`);
    await new Promise((ok) => setTimeout(ok, 700));
    const rm = await ch.evalJs('({ t: window.zorro.estado.t, pose: window.zorro.estado.pose, bosteza: window.zorro.pose.bosteza })');
    ok(rm.t === 0 && rm.pose === 'sit' && rm.bosteza === 0, `movimiento reducido: puntero cerca no para ni bosteza (t=${rm.t}, pose=${rm.pose}, bosteza=${rm.bosteza})`);

    // 2) Puntero real (CDP) en las tres zonas, con carga diferida.
    await media(false);
    await abrirLab();
    const carga0 = await ch.evalJs('({ poses: window.zorro.poses, bytes: window.zorro.bytes })');
    ok(carga0.poses.length === 1 && carga0.poses[0] === 'sit' && carga0.bytes.sit > 0 && carga0.bytes.stand === undefined,
      `carga inicial sólo la pose sentada (${carga0.poses.join(',')}, ${carga0.bytes.sit} B)`);
    const medirEscena = () => ch.evalJs(`(() => { const b = document.getElementById('escena').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height * 0.51, w: b.width }; })()`);
    let geo = await medirEscena();
    const pt = (dx, dy) => ({ x: Math.round(geo.x + dx * geo.w), y: Math.round(geo.y + dy * geo.w) });
    const moverA = async (dx, dy) => {
      const p = pt(dx, dy);
      await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
      return p;
    };
    const sondear = async (expr, ms) => {
      const fin = Date.now() + ms;
      while (Date.now() < fin) { if (await ch.evalJs(expr)) return true; await new Promise((ok) => setTimeout(ok, 50)); }
      return false;
    };

    // 2a) LEJOS: sentado y bosteza al rato; repite. La zona lejos empieza a
    //     1.45 lados del recuadro; con la escena de 86vw en una ventana
    //     820x940 ningún punto de la ventana llega tan lejos, así que esta
    //     sonda usa una ventana más alta (misma escena, mismo motor).
    await ch.cmd('Emulation.setDeviceMetricsOverride', { width: 820, height: 1600, deviceScaleFactor: 1, mobile: false });
    geo = await medirEscena();
    await moverA(0, 1.6);
    ok(await sondear("window.zorro.estado.seguimiento === true && window.zorro.estado.zona === 'lejos'", 4000), 'lejos: el puntero lejano deja la zona lejos');
    ok(await sondear("window.zorro.estado.pose === 'sit'", 4000), 'lejos: se queda sentado');
    await ch.cmd('Emulation.setDeviceMetricsOverride', { width: 820, height: 940, deviceScaleFactor: 1, mobile: false });
    geo = await medirEscena();
    const yawn1 = await sondear('window.zorro.pose.bosteza > 0.5', 12000);
    const p1 = await ch.evalJs('({ pose: window.zorro.estado.pose, zona: window.zorro.estado.zona })');
    ok(yawn1 && p1.pose === 'sit', `lejos: bosteza al rato de alejarse (${yawn1 ? 'observado' : 'no observado'}, pose ${p1.pose})`);
    if (yawn1) log.push('captura ' + (await ch.captura('s6-lejos-bosteza')));
    await sondear('window.zorro.pose.bosteza === 0', 8000);
    const yawn2 = await sondear('window.zorro.pose.bosteza > 0.5', 40000);
    ok(yawn2, 'lejos: vuelve a bostezar (periódico)');

    // 2b) MEDIO: sentado, sigue con la mirada, sin bostezo forzado.
    await moverA(0.6, 0);
    ok(await sondear("window.zorro.estado.zona === 'medio'", 4000), 'medio: el puntero a media distancia entra en medio');
    ok(await ch.evalJs("window.zorro.estado.pose === 'sit'"), 'medio: sentado');
    await sondear('window.zorro.pose.bosteza === 0', 8000);
    const miraDer = await sondear('window.zorro.pose.cabeza[0] > 0.3', 6000);
    const cDer = await ch.evalJs('window.zorro.pose.cabeza.slice()');
    ok(miraDer, `medio: mira al puntero a la derecha (yaw ${cDer[0].toFixed(2)}, pitch ${cDer[1].toFixed(2)})`);
    log.push('captura ' + (await ch.captura('s6-medio-mira')));
    await moverA(-0.5, -0.3);
    const miraIzq = await sondear('window.zorro.pose.cabeza[0] < -0.3 && window.zorro.pose.cabeza[1] > 0.1', 6000);
    const cIzq = await ch.evalJs('window.zorro.pose.cabeza.slice()');
    ok(miraIzq, `medio: sigue al puntero a la izquierda/arriba (yaw ${cIzq[0].toFixed(2)}, pitch ${cIzq[1].toFixed(2)})`);
    let bostezoEnMedio = false;
    const finMedio = Date.now() + 3000;
    while (Date.now() < finMedio && !bostezoEnMedio) {
      bostezoEnMedio = await ch.evalJs('window.zorro.pose.bosteza > 0.05');
      await new Promise((ok) => setTimeout(ok, 60));
    }
    ok(!bostezoEnMedio, 'medio: no fuerza bostezo');

    // 2c) CERCA: se para solo (anticipación + disolución), sostiene, y carga
    //     la pose parada a demanda.
    await moverA(0.15, 0);
    ok(await sondear("window.zorro.estado.zona === 'cerca'", 4000), 'cerca: el puntero sobre el zorro entra en cerca');
    const enDisol = await sondear('window.zorro.estado.transicion !== null', 8000);
    ok(enDisol, 'cerca: arranca la transición a parado (disolución)');
    const parado = await sondear("window.zorro.estado.pose === 'stand' && window.zorro.estado.transicion === null", 20000);
    ok(parado, 'cerca: queda parado en cuatro patas');
    const carga1 = await ch.evalJs('({ poses: window.zorro.poses, bytes: window.zorro.bytes })');
    ok(carga1.poses.includes('stand') && carga1.bytes.stand > 0 && carga1.bytes.stand < carga1.bytes.sit * 1.6,
      `pose parada cargada a demanda (${carga1.bytes.stand} B; total ${carga1.bytes.sit + carga1.bytes.stand} B)`);
    const miraCerca = await sondear('window.zorro.pose.cabeza[0] > 0.15', 6000);
    ok(miraCerca, 'cerca: parado también mira al puntero');
    log.push('captura ' + (await ch.captura('s6-cerca-parado')));
    const rCerca = await ch.evalJs('window.zorro.resumen()');
    ok(rCerca.cobertura > 20000 && rCerca.borde === 0, `cerca: parado entero y sin recorte (${rCerca.cobertura} px, borde=${rCerca.borde})`);
    await new Promise((ok) => setTimeout(ok, 1800));
    ok(await ch.evalJs("window.zorro.estado.pose === 'stand' && window.zorro.estado.zona === 'cerca'"), 'cerca: sostiene la pose parada mientras el puntero sigue cerca');

    // 2d) Al alejarse se sienta; histéresis sin parpadeo de zona.
    await moverA(0.6, 0);
    ok(await sondear("window.zorro.estado.zona === 'medio'", 4000), 'se aleja a medio: vuelve a medio');
    ok(await sondear("window.zorro.estado.pose === 'sit' && window.zorro.estado.transicion === null", 20000), 'se aleja a medio: se sienta');
    await moverA(0.45, 0);
    await new Promise((ok) => setTimeout(ok, 1400));
    const h1 = await ch.evalJs('({ zona: window.zorro.estado.zona, pose: window.zorro.estado.pose })');
    ok(h1.zona === 'medio' && h1.pose === 'sit', `histéresis: a 0.45 no entra en cerca (zona ${h1.zona}, pose ${h1.pose})`);
    await moverA(0.35, 0);
    ok(await sondear("window.zorro.estado.zona === 'cerca'", 4000), 'histéresis: a 0.35 sí entra en cerca');
    await moverA(0.46, 0);
    await new Promise((ok) => setTimeout(ok, 1400));
    ok(await ch.evalJs("window.zorro.estado.zona === 'cerca'"), 'histéresis: desde cerca se queda en cerca a 0.46 (no parpadea)');

    // 3) Máquina de zonas determinista (bucle rAF pausado + paso manual):
    //    debounce, tiempos del bostezo, histéresis, arrastre, pointerleave,
    //    blur y touch.
    await abrirLab();
    const det = await ch.evalJs(`(async () => {
      const z = window.zorro;
      // la pose parada se carga a demanda (T11): se precarga para poder avanzar
      // el paso a paso sin ceder el hilo al fetch
      await z.cargarPose('stand');
      z.pausar(true);
      const b = document.getElementById('escena').getBoundingClientRect();
      const w = b.width, cx = b.left + w / 2, cy = b.top + w * 0.51;
      const mover = (dx, dy) => window.dispatchEvent(new PointerEvent('pointermove', { clientX: cx + dx * w, clientY: cy + dy * w, pointerType: 'mouse', bubbles: true }));
      const pasoN = (seg, dt = 0.05) => { const n = Math.round(seg / dt); for (let i = 0; i < n; i++) z.paso(dt); };
      const est = () => ({ zona: z.estado.zona, pose: z.estado.pose, trans: z.estado.transicion, bosteza: +z.pose.bosteza.toFixed(2), t: +z.estado.t.toFixed(2), anticipa: +z.pose.anticipa.toFixed(2) });
      const out = {};

      // lejos: sin bostezo antes de ~1.2 s, bostezo a los ~1.2 s, período ~7 s
      mover(1, 1.25); // d = 1.60, lejos
      pasoN(0.9);
      out.lejosAntes = est();
      let tYawn = null, tYawn2 = null;
      for (let i = 0; i < 400 && tYawn === null; i++) { z.paso(0.05); if (z.pose.bosteza > 0.5) tYawn = z.estado.t; }
      for (let i = 0; i < 400 && tYawn2 === null; i++) { z.paso(0.05); if (z.estado.t > tYawn + 1.5 && z.pose.bosteza > 0.5) tYawn2 = z.estado.t; }
      out.tYawn = tYawn; out.tYawn2 = tYawn2;
      out.lejosTarde = est();

      // debounce: 0.10 s en medio no cambia la zona; 0.20 s sí
      mover(0.6, 0);
      pasoN(0.10);
      out.debounceCorto = est();
      pasoN(0.15);
      out.debounceLargo = est();
      // medio: sin bostezo forzado en 3 s
      pasoN(1.5);
      let bostezoMedio = false;
      for (let i = 0; i < 60; i++) { z.paso(0.05); if (z.pose.bosteza > 0.05) bostezoMedio = true; }
      out.bostezoMedio = bostezoMedio;
      // cerca: debounce → anticipación (bob) → disolución → parado
      mover(0, 0);
      pasoN(0.10);
      out.cercaDebounce = est();
      pasoN(0.15);
      out.cercaZona = est();
      pasoN(0.20);
      out.cercaAnticipa = est();
      let maxTrans = 0;
      for (let i = 0; i < 30; i++) { z.paso(0.05); if (z.estado.transicion > maxTrans) maxTrans = z.estado.transicion; }
      out.cercaMaxTrans = +maxTrans.toFixed(2);
      out.cercaFinal = est();
      // histéresis cerca (entra 0.40, sale 0.50): 0.45 y 0.49 siguen en cerca;
      // 0.54 sale a medio
      mover(0.45, 0); pasoN(1.0); out.hCerca45 = est();
      mover(0.49, 0); pasoN(1.0); out.hCerca49 = est();
      mover(0.54, 0); pasoN(0.3); out.hSale54 = est();
      pasoN(0.6); out.hSentado = est();
      // histéresis lejos desde medio (entra 1.45, sale 1.25): 1.38 sigue en
      // medio; 1.55 pasa a lejos; 1.29 sigue lejos; 1.21 vuelve a medio
      mover(0.6, 1.24); pasoN(1.0); out.hMedio138 = est();
      mover(0.6, 1.43); pasoN(0.3); out.hLejos155 = est();
      mover(0.6, 1.14); pasoN(1.0); out.hLejos129 = est();
      mover(0.5, 1.1); pasoN(0.3); out.hMedio121 = est();
      // cruce breve por cerca (< debounce) no cambia la zona
      mover(0, 0); pasoN(0.10); mover(0.6, 0); pasoN(0.6); out.cruceBreve = est();
      // pointerleave → lejos y se sienta
      mover(0, 0); pasoN(0.5);
      document.dispatchEvent(new PointerEvent('pointerleave'));
      pasoN(0.3); out.trasLeave = est();
      pasoN(0.8); out.trasLeaveSentado = est();
      // blur → lejos
      mover(0, 0); pasoN(0.6);
      window.dispatchEvent(new Event('blur'));
      pasoN(0.3); out.trasBlur = est();
      // touch: tocando cerca se para; al soltar (sin hover) → lejos y se sienta
      const esc = document.getElementById('escena');
      esc.dispatchEvent(new PointerEvent('pointerdown', { clientX: cx, clientY: cy, pointerType: 'touch', pointerId: 7, bubbles: true }));
      pasoN(0.5); out.touchCerca = est();
      pasoN(0.8); out.touchParado = est();
      esc.dispatchEvent(new PointerEvent('pointercancel', { clientX: cx, clientY: cy, pointerType: 'touch', pointerId: 7, bubbles: true }));
      pasoN(0.3); out.touchSuelta = est();
      pasoN(0.8); out.touchSentado = est();
      // arrastre: congela las zonas; al soltar se resuelve
      out.zonaAntesDrag = z.estado.zona;
      z.pausar(false);
      return out;
    })()`);
    ok(det.lejosAntes.zona === 'lejos' && det.lejosAntes.pose === 'sit' && det.lejosAntes.bosteza === 0,
      `lejos: sigue sentado y sin bostezo a los 0.9 s (${JSON.stringify(det.lejosAntes)})`);
    ok(det.tYawn !== null && det.tYawn > 1.2 && det.tYawn < 1.6, `lejos: primer bostezo ~1.2 s tras alejarse (a los ${det.tYawn === null ? '—' : det.tYawn.toFixed(2)} s de animación)`);
    ok(det.tYawn2 !== null && det.tYawn2 - det.tYawn > 6 && det.tYawn2 - det.tYawn < 8, `lejos: bosteza cada ~7 s (período ${det.tYawn2 === null ? '—' : (det.tYawn2 - det.tYawn).toFixed(2)} s)`);
    ok(det.debounceCorto.zona === 'lejos' && det.debounceLargo.zona === 'medio', `debounce 0.18 s: 0.10 s no cambia, 0.25 s sí (${det.debounceCorto.zona} → ${det.debounceLargo.zona})`);
    ok(det.bostezoMedio === false, 'medio: sin bostezo forzado en 3 s de animación');
    ok(det.cercaDebounce.zona === 'medio' && det.cercaZona.zona === 'cerca', 'cerca: entra tras el debounce');
    ok(det.cercaAnticipa.anticipa > 0.4 && det.cercaAnticipa.pose === 'sit', `cerca: anticipación (bob ${det.cercaAnticipa.anticipa}) antes de la disolución`);
    ok(det.cercaMaxTrans > 0.3 && det.cercaFinal.pose === 'stand' && det.cercaFinal.trans === null, `cerca: disolución (máx ${det.cercaMaxTrans}) y queda parado`);
    ok(det.hCerca45.zona === 'cerca' && det.hCerca49.zona === 'cerca' && det.hCerca45.pose === 'stand', `histéresis cerca: 0.45 y 0.49 siguen en cerca (${det.hCerca45.zona}, ${det.hCerca49.zona})`);
    ok(det.hSale54.zona === 'medio' && det.hSentado.pose === 'sit', 'histéresis cerca: a 0.54 sale a medio y se sienta');
    ok(det.hMedio138.zona === 'medio' && det.hLejos155.zona === 'lejos', `histéresis lejos: 1.38 sigue en medio, 1.55 pasa a lejos (${det.hMedio138.zona} → ${det.hLejos155.zona})`);
    ok(det.hLejos129.zona === 'lejos' && det.hMedio121.zona === 'medio', `histéresis lejos: desde lejos 1.29 sigue lejos, 1.21 vuelve a medio (${det.hLejos129.zona} → ${det.hMedio121.zona})`);
    ok(det.cruceBreve.zona === 'medio' && det.cruceBreve.pose === 'sit', `debounce: un cruce breve por cerca no cambia la zona (${det.cruceBreve.zona})`);
    ok(det.trasLeave.zona === 'lejos' && det.trasLeaveSentado.pose === 'sit', `pointerleave → lejos y se sienta (${det.trasLeave.zona} → ${det.trasLeaveSentado.pose})`);
    ok(det.trasBlur.zona === 'lejos', `blur de la ventana → lejos (${det.trasBlur.zona})`);
    ok(det.touchCerca.zona === 'cerca' && det.touchParado.pose === 'stand', `touch: tocando cerca se para (${det.touchCerca.zona}, ${det.touchParado.pose})`);
    ok(det.touchSuelta.zona === 'lejos' && det.touchSentado.pose === 'sit', `touch: al soltar (sin hover) → lejos y se sienta (${det.touchSuelta.zona}, ${det.touchSentado.pose})`);

    // 4) Arrastre: congela las zonas y se resuelve al soltar.
    await ch.evalJs('window.zorro.pausar(true), 1');
    await moverA(0.6, 0);
    // pasos de 0.05 s: el primero anota la candidata y el resto supera el debounce
    await ch.evalJs('for (let i = 0; i < 12; i++) window.zorro.paso(0.05); 1');
    const zPre = await ch.evalJs('window.zorro.estado.zona');
    const pDrag = pt(0, 0);
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: pDrag.x, y: pDrag.y, button: 'left', buttons: 1, clickCount: 1 });
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pDrag.x + 24, y: pDrag.y, buttons: 1 });
    await ch.evalJs('for (let i = 0; i < 20; i++) window.zorro.paso(0.05); 1');
    const durante = await ch.evalJs('({ zona: window.zorro.estado.zona, pose: window.zorro.estado.pose, arr: window.zorro.estado.arrastrando })');
    ok(durante.arr === true && durante.zona === zPre && durante.pose === 'sit', `arrastrando: las zonas quedan congeladas (${zPre} → ${durante.zona}, pose ${durante.pose})`);
    await ch.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pDrag.x + 24, y: pDrag.y, button: 'left', buttons: 0, clickCount: 1 });
    await ch.evalJs('for (let i = 0; i < 24; i++) window.zorro.paso(0.05); 1');
    const trasSoltar = await ch.evalJs('({ zona: window.zorro.estado.zona, pose: window.zorro.estado.pose })');
    ok(trasSoltar.zona === 'cerca', `al soltar el arrastre se resuelve la zona (${trasSoltar.zona})`);
    await ch.evalJs('for (let i = 0; i < 30; i++) window.zorro.paso(0.05); 1');
    ok(await ch.evalJs("window.zorro.estado.pose === 'stand'"), 'al soltar el arrastre con el puntero cerca, se para');

    // 5) Carga fallida de la pose parada: queda sentado, sin errores.
    await abrirLab('?fallaParado=1');
    const fallo = await ch.evalJs(`(() => {
      const z = window.zorro;
      z.pausar(true);
      const b = document.getElementById('escena').getBoundingClientRect();
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: b.left + b.width / 2, clientY: b.top + b.height * 0.51, pointerType: 'mouse', bubbles: true }));
      for (let i = 0; i < 40; i++) z.paso(0.05);
      return { zona: z.estado.zona, pose: z.estado.pose, error: z.estado.errorPose, poses: z.poses, trans: z.estado.transicion };
    })()`);
    ok(fallo.zona === 'cerca' && fallo.pose === 'sit' && fallo.error === 'stand' && !fallo.poses.includes('stand'),
      `si falla la carga de la pose parada, queda sentado (pose ${fallo.pose}, error ${fallo.error})`);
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
