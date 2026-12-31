// Motor WebGL del zorro colorado, lab tipo collie (T5 + T8 + T9b + T10 + T11). Sólo lab: no se publica.
// Técnica copiada del collie de ram4.dev (ver .lab/collie/vendor/collie.js como
// referencia): atlas de 40 vistas + malla proxy 3D + deformación por regiones en
// el vertex shader + lookup de frame en el fragment shader.
//
// Dos poses (sentado y parado en 4 patas): cada pose trae su atlas 2×, su malla
// proxy con pesos por vértice (v2), su qMapping/encuadre y su bloque `rig` con
// los pivotes en espacio q (todo leído de fox-atlas*.json; el shader se arma
// con esos números, sin constantes de pose hardcodeadas). La transición entre
// poses es una disolución tramada (hash por píxel) al mismo yaw.
//
// Espacio de trabajo: q = p * rig.qScale (el atributo `p` normalizado del proxy).
//
// Comportamiento (T10): cuando hay puntero rastreado, la pose y los gestos los
// manejan tres zonas por distancia al zorro (en lados del recuadro): cerca
// (<=0.40) → se para; medio (0.40..1.45) → sentado y sigue con la mirada;
// lejos (>=1.45, o el puntero se fue / blur / touch suelto) → sentado y bosteza
// cada ~7 s. Histéresis 0.10 en cerca y 0.20 en lejos, debounce 0.18 s;
// arrastrando se congela. Sin puntero rastreado corre la rotación genérica de
// gestos (T9b).

const STEP = (Math.PI * 2) / 40;              // 9° por vista
const C8 = Math.cos((8 * Math.PI) / 180);     // elevación horneada del atlas
const S8 = Math.sin((8 * Math.PI) / 180);

// T11: el motor carga los atlas WebP (los PNG de renders/atlas/ son maestros de
// build; ver encode-webp.mjs). La pose sentada se carga al inicio; la parada, a
// demanda, la primera vez que se pide una transición a parado.
const POSE_FILES = {
  sit: { json: './fox-atlas.json', img: './renders/atlas/fox-atlas.webp', bin: './fox-proxy-mesh.bin' },
  stand: { json: './fox-atlas-stand.json', img: './renders/atlas/fox-atlas-stand.webp', bin: './fox-proxy-mesh-stand.bin' },
};

const f = (v) => Number(v).toFixed(4);

// Vertex shader: la misma estructura que la pose sentada original, con todos
// los pivotes/umbrales tomados de rig (espacio q).
function vertSrc(rig) {
  const hp = rig.headPivotQ, pv = rig.pawRaise, tl = rig.tail, br = rig.breath;
  return `
attribute vec3 p;
attribute vec4 wA;     // pesos: head, jaw, earL, earR
attribute vec4 wB;     // pesos: legL, legR, torso, tail
uniform float giro, inclina, sacude, pata, oreja, respira, bosteza, anticipa;
uniform vec3 cabeza;   // x yaw (mirar), y pitch (cabecear), z roll (ladear)
uniform vec2 cola;     // x amplitud del vaiven, y fase
varying vec3 q;
varying float desvio, jawW;

vec2 rotar(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(v.x * c + v.y * s, v.y * c - v.x * s);
}

void main() {
  q = p * ${f(rig.qScale)};
  vec3 v = q;
  desvio = 0.0;
  jawW = wA.y;

  // 1) Mandíbula (bosteza): gira hacia abajo alrededor de la bisagra (eje x).
  float angJaw = bosteza * ${f(rig.jaw.maxAngleRad)} * wA.y;
  vec2 rj = rotar(vec2(v.z - ${f(rig.jaw.hingeQ[1])}, v.y - ${f(rig.jaw.hingeQ[0])}), angJaw);
  v.z = ${f(rig.jaw.hingeQ[1])} + rj.x;
  v.y = ${f(rig.jaw.hingeQ[0])} + rj.y;

  // 2) Orejas: parpadeo (flick) alrededor de la base, con peso por lado.
  vec2 pivO = vec2(sign(q.x) * ${f(rig.earPivotQ.x)}, ${f(rig.earPivotQ.y)});
  float pesoOreja = q.x < 0.0 ? wA.z : wA.w;
  v.xy = pivO + rotar(v.xy - pivO, oreja * pesoOreja * sign(q.x));

  // 3) Cabeza (peso head): ladea, cabecea y gira desde el cuello.
  v.xy = vec2(${f(hp.xy[0])}, ${f(hp.xy[1])}) + rotar(v.xy - vec2(${f(hp.xy[0])}, ${f(hp.xy[1])}), cabeza.z * wA.x);
  v.yz = vec2(${f(hp.yz[0])}, ${f(hp.yz[1])}) + rotar(v.yz - vec2(${f(hp.yz[0])}, ${f(hp.yz[1])}), cabeza.y * wA.x);
  v.xz = vec2(${f(hp.xz[0])}, ${f(hp.xz[1])}) + rotar(v.xz - vec2(${f(hp.xz[0])}, ${f(hp.xz[1])}), cabeza.x * wA.x);
  desvio += cabeza.x * wA.x;

  // 4) Respiración y anticipación (bob para pararse): el pecho sube y la cabeza acompaña.
  float torsoUp = smoothstep(${f(br.torsoUpQ[0])}, ${f(br.torsoUpQ[1])}, q.y);
  float empuje = smoothstep(${f(br.frontQ[0])}, ${f(br.frontQ[1])}, q.z);
  v.y += respira * ${f(br.liftTorso)} * wB.z * torsoUp + respira * ${f(br.liftHead)} * wA.x;
  v.z += respira * ${f(br.pushTorso)} * wB.z * torsoUp * empuje;
  v.y += anticipa * (${f(br.liftTorso * 2.4)} * wB.z * torsoUp + ${f(br.liftHead * 6.0)} * wA.x);

  // 5) Dar la pata: la delantera izquierda (lado sin cola) dobla la muñeca y
  // levanta la pata al pecho; peso legL, con la cadera fija.
  float pie = wB.x * (1.0 - smoothstep(${f(pv.falloffY[0])}, ${f(pv.falloffY[1])}, q.y));
  vec2 muneca = vec2(${f(pv.pivotYz[0])}, ${f(pv.pivotYz[1])});
  vec2 giroPata = muneca + rotar(v.yz - muneca, ${f(pv.rotRad)} * pata);
  giroPata.x += ${f(pv.dx)} * pata;
  giroPata.y += ${f(pv.dy)} * pata;
  v.yz = mix(v.yz, giroPata, pie);
  v.x += ${f(pv.sideDx)} * pata * pie;

  // 6) Cola: sólo vértices con peso tail (la cadera/cuerpo queda quieta).
  float faseCola = (q.x * ${f(tl.waveAxis[0])} + q.z * ${f(tl.waveAxis[1])}) * ${f(tl.waveK)};
  float vaiven = cola.x * sin(cola.y - faseCola) * wB.w;
  v.xz = vec2(${f(tl.pivotQ[0])}, ${f(tl.pivotQ[1])}) + rotar(v.xz - vec2(${f(tl.pivotQ[0])}, ${f(tl.pivotQ[1])}), vaiven);
  v.y += ${f(tl.bobY)} * sin(cola.y) * wB.w;

  // 7) Sacudida: el cuerpo va y viene con las patas plantadas.
  float patas = max(wB.x, wB.y);
  v.xy = vec2(0.0, ${f(rig.shakePivotQ[1])}) + rotar(v.xy - vec2(0.0, ${f(rig.shakePivotQ[1])}), sacude * (1.0 - patas));

  float ce = cos(inclina), se = sin(inclina);
  v.xz = rotar(v.xz, giro);
  gl_Position = vec4(v.x / 420.0, (v.y * ce - v.z * se - 24.0) / 420.0, -(v.y * se + v.z * ce) / 900.0, 1.0);
}`;
}

// Fragment shader: lookup del atlas (misma fórmula que el collie con el frame
// y el atlas de la pose), disolución tramada, interior de boca del bostezo y
// parpadeo en espacio de textura.
function fragSrc(rig, frame, atlasSize) {
  const B = rig.mouth.bandQ, TQ = rig.mouth.tongueQ, K = rig.blink;
  const [e0, e1] = K.eyesQ;
  return `
precision highp float;
uniform sampler2D atlas;
uniform float giro, parpado, bosteza, disolver;
varying vec3 q;
varying float desvio, jawW;

const float STEP = 0.15707963267948966; // 2π/40

vec4 mirarEn(float k, vec3 qq) {
  float t = -k * STEP;
  float c = cos(t), s = sin(t);
  float x = qq.x * c + qq.z * s;
  float z = -qq.x * s + qq.z * c;
  float y = qq.y * ${C8.toFixed(8)} - z * ${S8.toFixed(8)};
  vec2 uv = vec2((x + 420.0) / 840.0 * ${f(frame.w)}, (380.0 - y) / 712.0 * ${f(frame.h)});
  if (uv.x < 0.5 || uv.y < 0.5 || uv.x > ${f(frame.w - 0.5)} || uv.y > ${f(frame.h - 0.5)}) return vec4(0.0);
  vec2 casilla = vec2(mod(k, 8.0), floor(k / 8.0)) * vec2(${f(frame.w)}, ${f(frame.h)});
  return texture2D(atlas, (casilla + uv) / vec2(${f(atlasSize[0])}, ${f(atlasSize[1])}));
}
vec4 mirar(float k) { return mirarEn(k, q); }

float azar(vec2 px) {
  return fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453123);
}

void main() {
  vec2 px = floor(gl_FragCoord.xy);
  // Disolución entre poses: cada píxel cambia cuando azar(px) < disolver.
  if (disolver < 0.9999 && azar(px) >= disolver) discard;
  // Frame fraccionario por yaw; se elige un frame puro o una mezcla tramada
  // (dither) entre los dos vecinos, como el collie.
  float fr = mod(-(giro + desvio) / STEP, 40.0);
  float ka = floor(fr), kb = mod(ka + 1.0, 40.0);
  float frac = fr - ka;
  float mezcla = smoothstep(0.2, 0.8, frac);
  float k = mezcla <= azar(px + 17.0) ? ka : kb;
  vec4 m = mirar(k);
  // Fuera de la transición (frame puro) no se rellena con el vecino: así el
  // reposo coincide con la vista horneada.
  if (m.a < 0.5 && frac > 0.02 && frac < 0.98) {
    k = k == ka ? kb : ka;
    m = mirar(k);
  }
  if (m.a < 0.5) discard;
  vec3 col = m.rgb;

  // Bostezo: interior de la boca sobre las caras del proxy con peso jaw mixto
  // (la costura que se estira entre la cabeza y la mandíbula) dentro de la
  // franja de la boca en q: fondo marrón vino y lengua rosa abajo/al medio.
  if (bosteza > 0.01) {
    float franja = smoothstep(0.02, 0.2, jawW) * (1.0 - smoothstep(0.8, 0.98, jawW));
    franja *= (1.0 - smoothstep(${f(B.xAbs[0])}, ${f(B.xAbs[1])}, abs(q.x)))
            * smoothstep(${f(B.yMin[0])}, ${f(B.yMin[1])}, q.y)
            * (1.0 - smoothstep(${f(B.yMax[0])}, ${f(B.yMax[1])}, q.y))
            * smoothstep(${f(B.zMin[0])}, ${f(B.zMin[1])}, q.z);
    if (franja > 0.01) {
      vec3 fondo = vec3(0.20, 0.085, 0.065);
      vec3 lengua = vec3(0.84, 0.44, 0.42);
      float baja = 1.0 - smoothstep(${f(TQ[0])}, ${f(TQ[1])}, q.y);
      float medio = 1.0 - smoothstep(30.0, 44.0, abs(q.x) * ${f(440 / rig.qScale)});
      vec3 boca = mix(fondo, lengua, baja * medio);
      boca *= 0.82 + 0.18 * smoothstep(${f(B.yMin[0])}, ${f(B.yMin[1])}, q.y);
      col = mix(col, boca, clamp(bosteza * franja, 0.0, 1.0));
    }
  }

  // Parpadeo: se cierra el ojo en espacio de textura (sin textura de párpado).
  if (parpado > 0.5) {
    float t = -k * STEP;
    float c = cos(t), s = sin(t);
    float vz = -q.x * s + q.z * c;
    float vx = q.x * c + q.z * s;
    float vy = q.y * ${C8.toFixed(8)} - vz * ${S8.toFixed(8)};
    for (int e = 0; e < 2; e++) {
      vec3 eye = e == 0 ? vec3(${f(e0[0])}, ${f(e0[1])}, ${f(e0[2])}) : vec3(${f(e1[0])}, ${f(e1[1])}, ${f(e1[2])});
      float ex = eye.x * c + eye.z * s;
      float ez = -eye.x * s + eye.z * c;
      float ey = eye.y * ${C8.toFixed(8)} - ez * ${S8.toFixed(8)};
      if (ez > 30.0) {
        vec2 d = vec2(vx - ex, vy - ey);
        if (d.x * d.x / ${f(K.rx2)} + d.y * d.y / ${f(K.ry2)} < 1.0) {
          vec3 qFur = q + vec3(-ex * ${f(K.furShift)} * c, ${f(K.furLiftQ)} / ${C8.toFixed(8)}, -ex * ${f(K.furShift)} * s);
          vec4 mf = mirarEn(k, qFur);
          col = mf.a > 0.5 ? mf.rgb : vec3(0.965, 0.545, 0.176);
          if (abs(d.x) < ${f(K.lidHalf)} && abs(d.y - (${f(K.lidCurve)} * d.x * d.x + ${f(K.lidOff)})) < ${f(K.lidThick)})
            col = vec3(0.259, 0.149, 0.086);
        }
      }
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;
}


const BASE = (8 * Math.PI) / 180;
const estado = {
  giro: 0,          // yaw: 0 = de frente (frame k=0)
  inclina: BASE,    // elevación de la vista (el atlas está horneado a 8°)
  vel: 0,           // inercia del giro
  arrastrando: false,
  movido: 0,
  t: 0,             // tiempo de animación (s)
  pose: 'sit',      // pose activa: 'sit' | 'stand'
  transicion: null, // 0..1 durante la disolución entre poses (null si no hay)
  seguimiento: false, // ¿hay puntero rastreado? (si no, rotación genérica de gestos)
  zona: null,       // 'cerca' | 'medio' | 'lejos' (null sin seguimiento)
  zonaCand: null,   // zona candidata del debounce
  errorPose: null,  // pose que no se pudo cargar (queda sentado)
  bytes: {},        // bytes descargados por pose
};

// Pose de marioneta: la escriben los gestos y se pasa como uniforms.
const pose = {
  bosteza: 0, sacude: 0, pata: 0, oreja: 0, respira: 0, parpado: 0, anticipa: 0,
  cabeza: [0, 0, 0],   // yaw, pitch, roll
  cola: [0, 0],        // amplitud, fase
};
let puntero = null;   // { x, y, dentro } en CSS px de cliente
let parpadeoEn = 1.6 + Math.random() * 3;   // cuenta atrás del parpadeo

// Bostezo: abre ~0.3 s, sostiene, cierra.
const BOSTEZO = { abre: 0.30, sostiene: 0.62, cierra: 1.30 };
let bostezoT = -1;

// Transición de pose en curso: { desde, hacia, t (0..1) }.
let trans = null;

// Zonas de proximidad (T10). Distancias en lados del recuadro de la escena,
// medidas del puntero al centro del zorro (el encuadre lo centra en x≈0.5 y
// la silueta centra en y≈0.51).
const ZONA = {
  cercaEntra: 0.40,   // d <= 0.40 → cerca
  cercaSale: 0.50,    // desde cerca, d > 0.50 → sale (histéresis 0.10)
  lejosEntra: 1.45,   // d >= 1.45 → lejos
  lejosSale: 1.25,    // desde lejos, d < 1.25 → sale (histéresis 0.20)
  debounce: 0.18,     // s de animación que la candidata debe sostenerse
  yawnPrimero: 1.2,   // s desde entrar en lejos hasta el primer bostezo
  yawnCada: 7.0,      // s entre bostezos mientras está lejos
  ant: 0.35,          // anticipación al pararse (bob sentado)
  dis: 0.32,          // disolución sentado ↔ parado
};
const FOX_CENTRO = [0.5, 0.51];
let zonaT = 0;          // tiempo acumulado de la zona candidata
let yawnEn = -1;        // cuenta atrás del próximo bostezo en lejos (-1 = apagado)
let auto = null;        // transición automática por zona: { hacia, fase, t }

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const sinHover = matchMedia('(hover: none)');
const FALLA_PARADO = new URLSearchParams(location.search).has('fallaParado'); // hook de verificación
let gl, canvas, escena;
let recursos = null;   // por pose cargada: { prog, u, buffers, nidx, tex, meta }
const cargando = {};   // promesas de carga en curso por pose
let listo = false;
let pausado = false;   // hook de verificación: congela el bucle rAF
let raf = 0, tPrev = 0;

// ------------------------------------------------------------------- carga
async function bajar(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
  const buf = await r.arrayBuffer();
  return { buf, bytes: buf.byteLength };
}

// Carga una pose (json + proxy + atlas). La sentada se pide al inicio; la
// parada, a demanda. Si falla, se registra estado.errorPose y el zorro queda
// sentado (sin romper el lab).
function cargarPose(nombre) {
  if (recursos && recursos[nombre]) return Promise.resolve(recursos[nombre]);
  if (cargando[nombre]) return cargando[nombre];
  if (nombre === 'stand' && FALLA_PARADO) {
    estado.errorPose = 'stand';
    return Promise.reject(new Error('parado no disponible'));
  }
  const def = POSE_FILES[nombre];
  cargando[nombre] = (async () => {
    try {
      const [jr, br, ir] = await Promise.all([bajar(def.json), bajar(def.bin), bajar(def.img)]);
      const meta = JSON.parse(new TextDecoder().decode(jr.buf));
      const img = await createImageBitmap(new Blob([ir.buf], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const bytes = jr.bytes + br.bytes + ir.bytes;
      if (gl) recursos[nombre] = crearPose(nombre, meta, br.buf, img);
      estado.bytes[nombre] = bytes;
      delete cargando[nombre];
      return recursos[nombre];
    } catch (e) {
      estado.errorPose = nombre;
      delete cargando[nombre];
      throw e;
    }
  })();
  return cargando[nombre];
}

// Pide la pose parada en segundo plano (sin await): si falla queda sentado.
function pedirPose(nombre) {
  if (recursos[nombre] || cargando[nombre] || estado.errorPose === nombre) return;
  cargarPose(nombre).then(() => { if (listo) dibujar(); }).catch(() => {});
}

function shader(tipo, fuente) {
  const s = gl.createShader(tipo);
  gl.shaderSource(s, fuente);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}

function crearPose(nombre, meta, bin, img) {
  const rig = meta.rig;
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, vertSrc(rig)));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fragSrc(rig, meta.frame, meta.atlasSize)));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link ' + nombre);
  const u = Object.fromEntries(['giro', 'inclina', 'atlas', 'bosteza', 'sacude', 'pata', 'oreja', 'respira', 'parpado', 'cabeza', 'cola', 'anticipa', 'disolver']
    .map((n) => [n, gl.getUniformLocation(prog, n)]));

  // Malla proxy v2: u16 nv, u16 nidx, u16 nch(8), u16 res; int16 nv*3 (p*32767);
  // uint8 nv*8 (pesos); u16 nidx (índices).
  const dv = new DataView(bin);
  const nv = dv.getUint16(0, true), ni = dv.getUint16(2, true), nch = dv.getUint16(4, true);
  if (nch !== 8) throw new Error('proxy sin pesos v2 (nch=' + nch + ')');
  const bufP = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bufP);
  gl.bufferData(gl.ARRAY_BUFFER, new Int16Array(bin, 8, nv * 3), gl.STATIC_DRAW);
  const wOff = 8 + nv * 6;
  const bufW = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bufW);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bin, wOff, nv * 8), gl.STATIC_DRAW);
  const bufI = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufI);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bin, wOff + nv * 8, ni), gl.STATIC_DRAW);

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  if (img.close) img.close();

  return {
    prog, u, tex, bufP, bufW, bufI, nidx: ni, meta,
    ap: gl.getAttribLocation(prog, 'p'),
    aA: gl.getAttribLocation(prog, 'wA'),
    aB: gl.getAttribLocation(prog, 'wB'),
  };
}

async function iniciar() {
  canvas = document.getElementById('lienzo');
  escena = document.getElementById('escena');
  gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) throw new Error('sin webgl');
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, 0);
  recursos = {};
  await cargarPose('sit');
  listo = true;
  entrada();
  medir();
  new ResizeObserver(medir).observe(escena);
  // Dispositivos sin hover (táctiles): sin puntero → lejos por defecto.
  if (sinHover.matches) iniciarSeguimiento();
  pedir();
}

// Lienzo cuadrado: múltiplo entero del ancho de frame (720 px, atlas 2×).
function medir() {
  if (!listo) return;
  const r = escena.getBoundingClientRect();
  if (!r.width) return;
  const dpr = window.devicePixelRatio || 1;
  const FW = recursos.sit.meta.frame.w;
  const lado = FW * Math.max(1, Math.round((r.width * dpr) / FW));
  if (canvas.width !== lado) {
    canvas.width = canvas.height = lado;
    gl.viewport(0, 0, lado, lado);
  }
  dibujar();
}

function drawPose(nombre, disolver) {
  const P = recursos[nombre];
  if (!P) return;
  gl.useProgram(P.prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, P.bufP);
  gl.enableVertexAttribArray(P.ap);
  gl.vertexAttribPointer(P.ap, 3, gl.SHORT, true, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, P.bufW);
  gl.enableVertexAttribArray(P.aA);
  gl.vertexAttribPointer(P.aA, 4, gl.UNSIGNED_BYTE, true, 8, 0);
  gl.enableVertexAttribArray(P.aB);
  gl.vertexAttribPointer(P.aB, 4, gl.UNSIGNED_BYTE, true, 8, 4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, P.bufI);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, P.tex);
  gl.uniform1i(P.u.atlas, 0);
  gl.uniform1f(P.u.giro, estado.giro);
  gl.uniform1f(P.u.inclina, estado.inclina);
  gl.uniform1f(P.u.bosteza, pose.bosteza);
  gl.uniform1f(P.u.sacude, pose.sacude);
  gl.uniform1f(P.u.pata, pose.pata);
  gl.uniform1f(P.u.oreja, pose.oreja);
  gl.uniform1f(P.u.respira, pose.respira);
  gl.uniform1f(P.u.parpado, pose.parpado);
  gl.uniform1f(P.u.anticipa, pose.anticipa);
  gl.uniform3fv(P.u.cabeza, pose.cabeza);
  gl.uniform2fv(P.u.cola, pose.cola);
  gl.uniform1f(P.u.disolver, disolver);
  gl.drawElements(gl.TRIANGLES, P.nidx, gl.UNSIGNED_SHORT, 0);
}

function dibujar() {
  if (!listo) return;
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (trans) {
    // disolución: pose de origen completa + pose destino tramada encima
    drawPose(trans.desde, 1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    drawPose(trans.hacia, trans.t);
  } else {
    drawPose(estado.pose, 1.0);
  }
}

// ------------------------------------------------------------------ animación
const K = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

const acerca = (v, meta, dt, vel) => v + (meta - v) * (1 - Math.exp(-dt * vel));
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

function paso(dt) {
  estado.t += dt;
  animar(dt);
  if (estado.arrastrando) return;
  estado.vel *= Math.exp(-dt * 1.9);
  estado.giro += estado.vel * dt;
  if (Math.abs(estado.vel) < 1.2) {
    estado.giro += K(-estado.giro) * (1 - Math.exp(-dt * 2.4));
    estado.inclina += (BASE - estado.inclina) * (1 - Math.exp(-dt * 3));
  }
}

// Rotación genérica de gestos (máquina de estados como la del collie), sólo
// mientras no hay puntero rastreado. 'pararse' hace sentado → parado → sentado
// con sub-gestos mientras está parado.
const GESTOS = [
  ['menea', 2.2], ['mira', 2.2], ['pararse', 9.6], ['ladea', 1.6], ['menea', 1.8],
  ['sacude', 0.9], ['parpadeo', 1.2], ['menea', 1.8], ['mira', 2.0], ['ladea', 1.5],
  ['nada', 1.0], ['mira', 2.0], ['pata', 2.0], ['menea', 1.8], ['bosteza', 2.6], ['nada', 1.2],
];
const PARARSE = { ant: 0.35, dis: 0.32, hold: 8.2, total: 9.6 };
const SUB_GESTOS = [['mira', 1.4], ['ladea', 1.2], ['bosteza', 2.2], ['menea', 1.3], ['sacude', 0.8], ['pata', 1.3]];
let gIdx = 0, gT = 0;
let subIdx = -1;

// Avance del ciclo genérico: devuelve { nombre, d, env } para los drivers.
function animarCiclo(dt) {
  gT += dt;
  if (gT > GESTOS[gIdx][1]) {
    const prev = GESTOS[gIdx][0];
    if (prev === 'pararse') { estado.pose = 'sit'; trans = null; estado.transicion = null; }
    gIdx = (gIdx + 1) % GESTOS.length;
    gT = 0;
    subIdx = -1;
    if (GESTOS[gIdx][0] === 'parpadeo') parpadeoEn = 0.08;
    if (GESTOS[gIdx][0] === 'bosteza') bostezar();
  }
  let nombre = GESTOS[gIdx][0];
  let d = gT / GESTOS[gIdx][1];
  let env = Math.min(1, Math.max(0, Math.min(d / 0.3, (1 - d) / 0.25)));

  if (GESTOS[gIdx][0] === 'pararse') {
    // La pose parada se carga a demanda: hasta que esté, se queda sentado.
    if (!recursos.stand) {
      if (estado.errorPose === 'stand') { gT = GESTOS[gIdx][1] + 0.01; }
      else { pedirPose('stand'); gT = 0; }
      return { nombre: 'nada', d: 0, env: 0 };
    }
    const t = gT;
    const a1 = PARARSE.ant, d1 = PARARSE.ant + PARARSE.dis;
    const h1 = d1 + PARARSE.hold, d2 = h1 + PARARSE.dis;
    if (t < a1) {
      // anticipación: pequeño bob del cuerpo/cabeza sentado
      pose.anticipa = Math.sin(Math.PI * (t / a1));
      return { nombre: 'nada', d: 0, env: 0 };
    } else if (t < d1) {
      estado.pose = 'sit';
      trans = { desde: 'sit', hacia: 'stand', t: (t - a1) / PARARSE.dis };
      estado.transicion = trans.t;
      return { nombre: 'nada', d: 0, env: 0 };
    } else if (t < h1) {
      if (trans) { estado.pose = trans.hacia; trans = null; }
      estado.pose = 'stand'; estado.transicion = null;
      // sub-gestos mientras está parado
      const ts = t - d1;
      let acc = 0, si = 0, sd = 0;
      for (let i = 0; i < SUB_GESTOS.length; i++) {
        if (ts < acc + SUB_GESTOS[i][1]) { si = i; sd = (ts - acc) / SUB_GESTOS[i][1]; break; }
        acc += SUB_GESTOS[i][1];
        si = i;
      }
      if (si !== subIdx) {
        subIdx = si;
        if (SUB_GESTOS[si][0] === 'bosteza') bostezar();
      }
      nombre = SUB_GESTOS[si][0];
      d = sd;
      env = Math.min(1, Math.max(0, Math.min(d / 0.3, (1 - d) / 0.25)));
      return { nombre, d, env };
    } else if (t < d2) {
      estado.pose = 'stand';
      trans = { desde: 'stand', hacia: 'sit', t: (t - h1) / PARARSE.dis };
      estado.transicion = trans.t;
      return { nombre: 'nada', d: 0, env: 0 };
    } else {
      if (trans) { estado.pose = trans.hacia; trans = null; }
      estado.pose = 'sit'; estado.transicion = null;
      return { nombre: 'nada', d: 0, env: 0 };
    }
  }
  if (trans) { estado.pose = trans.hacia; trans = null; estado.transicion = null; }
  return { nombre, d, env };
}

// Distancia del puntero al centro del zorro en lados del recuadro (Infinity si
// el puntero no está dentro de la ventana).
function distanciaPuntero() {
  if (!puntero || !puntero.dentro) return Infinity;
  const r = escena.getBoundingClientRect();
  if (!r.width) return Infinity;
  const cx = r.left + r.width * FOX_CENTRO[0], cy = r.top + r.height * FOX_CENTRO[1];
  return Math.hypot(puntero.x - cx, puntero.y - cy) / r.width;
}

// Zona candidata con histéresis (margen 0.10 en cerca y 0.20 en lejos entre
// entrar y salir).
function candidatoZona(z, d) {
  if (d === Infinity) return 'lejos';
  if (z === 'cerca') {
    if (d <= ZONA.cercaSale) return 'cerca';
    return d >= ZONA.lejosEntra ? 'lejos' : 'medio';
  }
  if (z === 'lejos') {
    if (d >= ZONA.lejosSale) return 'lejos';
    return d <= ZONA.cercaEntra ? 'cerca' : 'medio';
  }
  if (d <= ZONA.cercaEntra) return 'cerca';
  if (d >= ZONA.lejosEntra) return 'lejos';
  return 'medio';
}

// Comportamiento por proximidad (T10): zona con debounce + pose objetivo +
// bostezo periódico en lejos. Arrastrando se congela todo (se resuelve al soltar).
function animarZonas(dt) {
  const d = distanciaPuntero();
  const cand = candidatoZona(estado.zona, d);
  if (cand === estado.zona) { estado.zonaCand = cand; zonaT = 0; }
  else if (cand !== estado.zonaCand) { estado.zonaCand = cand; zonaT = 0; }
  else if (!estado.arrastrando) zonaT += dt;
  if (estado.zonaCand !== estado.zona && zonaT >= ZONA.debounce && !estado.arrastrando) {
    const prev = estado.zona;
    estado.zona = estado.zonaCand;
    zonaT = 0;
    if (estado.zona === 'lejos' && prev !== 'lejos') yawnEn = ZONA.yawnPrimero;
    else if (estado.zona !== 'lejos') yawnEn = -1;
  }

  // Lejos: bosteza al rato de llegar y cada ~7 s mientras sigue lejos.
  if (estado.zona === 'lejos' && !estado.arrastrando) {
    if (yawnEn < 0) yawnEn = ZONA.yawnPrimero;
    yawnEn -= dt;
    if (yawnEn <= 0) { bostezar(); yawnEn = ZONA.yawnCada; }
  }

  // Pose objetivo: cerca → parado; medio/lejos → sentado.
  const objetivo = estado.zona === 'cerca' ? 'stand' : 'sit';
  if (!auto && estado.pose !== objetivo && !estado.arrastrando) {
    if (objetivo === 'stand') {
      if (recursos.stand) auto = { hacia: 'stand', fase: 'ant', t: 0 };
      else pedirPose('stand'); // si falla, estado.errorPose y queda sentado
    } else {
      auto = { hacia: 'sit', fase: 'dis', t: 0 };
    }
  }
  // Anticipación cancelable antes de tocar la disolución.
  if (auto && auto.fase === 'ant' && objetivo !== 'stand') auto = null;

  if (auto && !estado.arrastrando) {
    auto.t += dt;
    if (auto.hacia === 'stand') {
      if (auto.fase === 'ant') {
        pose.anticipa = Math.sin(Math.PI * Math.min(1, auto.t / ZONA.ant));
        if (auto.t >= ZONA.ant) { auto.fase = 'dis'; auto.t = 0; }
      } else {
        const p = Math.min(1, auto.t / ZONA.dis);
        trans = { desde: 'sit', hacia: 'stand', t: p };
        estado.transicion = p;
        if (p >= 1) { estado.pose = 'stand'; trans = null; estado.transicion = null; auto = null; }
      }
    } else {
      const p = Math.min(1, auto.t / ZONA.dis);
      trans = { desde: 'stand', hacia: 'sit', t: p };
      estado.transicion = p;
      if (p >= 1) { estado.pose = 'sit'; trans = null; estado.transicion = null; auto = null; }
    }
  }
}

// Pasa a modo proximidad (primer puntero visto, o dispositivo sin hover).
function iniciarSeguimiento() {
  if (estado.seguimiento) return;
  estado.seguimiento = true;
  estado.zona = 'lejos';
  estado.zonaCand = 'lejos';
  zonaT = 0;
  yawnEn = ZONA.yawnPrimero;
  // resuelve lo que haya dejado el ciclo genérico
  gIdx = 0; gT = 0; subIdx = -1;
  if (trans) { estado.pose = trans.hacia; trans = null; estado.transicion = null; }
  auto = null;
}

let orejaEn = 2.5 + Math.random() * 2.5;   // flick de oreja en modo proximidad
let orejaFlick = -1;

function animar(dt) {
  pose.respira = Math.sin(estado.t * 1.7);
  pose.anticipa = 0;

  // Bostezo: abre ~0.3 s, sostiene, cierra.
  if (bostezoT >= 0) {
    bostezoT += dt;
    const t = bostezoT;
    const env = t < BOSTEZO.abre ? t / BOSTEZO.abre
      : t < BOSTEZO.sostiene ? 1
      : Math.max(0, 1 - (t - BOSTEZO.sostiene) / (BOSTEZO.cierra - BOSTEZO.sostiene));
    pose.bosteza = env * env * (3 - 2 * env);
    if (t >= BOSTEZO.cierra) { bostezoT = -1; pose.bosteza = 0; }
  } else {
    pose.bosteza = 0;
  }

  let nombre, d, env, mirar = false;
  if (estado.seguimiento) {
    animarZonas(dt);
    nombre = 'nada'; d = 0; env = 0;
    mirar = estado.zona === 'cerca' || estado.zona === 'medio';
  } else {
    ({ nombre, d, env } = animarCiclo(dt));
  }

  // Parpadeo automático (y entrecerrado durante el bostezo).
  parpadeoEn -= dt;
  if (parpadeoEn < -0.13) parpadeoEn = 1.6 + Math.random() * 3.2;
  const parpadea = parpadeoEn < 0 || pose.bosteza > 0.45;
  pose.parpado = acerca(pose.parpado, parpadea ? 1 : 0, dt, 34);

  // Cabeza: reposo, gesto (mirar / ladear) y seguimiento del puntero.
  let yaw = Math.sin(estado.t * 0.9) * 0.06;
  let pitch = Math.sin(estado.t * 1.7) * 0.025;
  let roll = 0;
  if (nombre === 'mira') yaw = Math.sin(d * Math.PI * 2) * 0.62;
  if (nombre === 'ladea') roll = (gIdx % 2 ? 0.3 : -0.3) * env;
  if (mirar && puntero && puntero.dentro) {
    const g = escena.getBoundingClientRect();
    const dx = puntero.x - (g.left + g.width / 2);
    const dy = puntero.y - (g.top + g.height * 0.36);
    const ang = K(Math.atan2(dx, 260) - estado.giro);
    if (Math.abs(ang) < 1.9) {
      yaw = limitar(ang, -0.72, 0.72);
      pitch = limitar(-Math.atan2(dy, 420), -0.3, 0.26);
    }
  }
  pose.cabeza[0] = acerca(pose.cabeza[0], yaw, dt, 6);
  pose.cabeza[1] = acerca(pose.cabeza[1], pitch, dt, 6);
  pose.cabeza[2] = acerca(pose.cabeza[2], roll, dt, 8);

  // Pata, sacudida y orejas.
  pose.pata = acerca(pose.pata, nombre === 'pata' ? env * (0.86 + 0.14 * Math.sin(estado.t * 9)) : 0, dt, 10);
  pose.sacude = nombre === 'sacude' ? Math.sin(gT * 34) * 0.17 * env : acerca(pose.sacude, 0, dt, 14);
  let oreja = nombre === 'mira' ? 0.12 * Math.sin(gT * 18) * env
    : nombre === 'sacude' ? 0.22 * Math.sin(gT * 34) * env : 0;
  if (estado.seguimiento) {
    // flick de oreja ocasional como reposo liviano
    if (orejaFlick >= 0) {
      orejaFlick += dt;
      oreja = 0.14 * Math.sin(Math.PI * Math.min(1, orejaFlick / 0.22));
      if (orejaFlick >= 0.22) { orejaFlick = -1; orejaEn = 3 + Math.random() * 2.5; }
    } else {
      orejaEn -= dt;
      if (orejaEn <= 0) orejaFlick = 0;
    }
  }
  pose.oreja = acerca(pose.oreja, oreja, dt, 14);

  // Cola: más vaivén cuanto más activo el gesto o más cerca el puntero.
  const p = estado.seguimiento
    ? (estado.zona === 'cerca' ? 0.7 : estado.zona === 'medio' ? 0.5 : 0.28)
    : nombre === 'menea' ? 0.75 : (nombre === 'nada' || nombre === 'mira') ? 0.3 : 0.12;
  pose.cola[0] = acerca(pose.cola[0], 0.26 * p, dt, 5);
  pose.cola[1] += dt * (6 + 13 * p);
}

// Bostezo: clic o Enter (en la pose activa). En movimiento reducido no corre.
function bostezar() {
  if (quieto.matches) return;
  if (bostezoT >= 0 && bostezoT < BOSTEZO.cierra * 0.55) return;
  bostezoT = 0;
  pedir();
}

function cuadro(t) {
  raf = 0;
  if (!tPrev) tPrev = t;
  const dt = Math.min(0.05, (t - tPrev) / 1000);
  tPrev = t;
  paso(dt);
  dibujar();
  if (!quieto.matches) pedir();
}

function pedir() {
  if (!raf && listo && !quieto.matches && !pausado) raf = requestAnimationFrame(cuadro);
}

// ------------------------------------------------------------------- entrada
function entrada() {
  let y0 = 0, tA = 0, xA = 0, yA = 0, iA = BASE;
  // Presión en curso: con mouse el arrastre arranca al presionar; con touch/pen
  // recién al moverse >= 6 px (un toque quieto no gira y deja actuar a la zona).
  let presion = null;
  escena.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const tactil = !!e.pointerType && e.pointerType !== 'mouse';
    presion = { id: e.pointerId, x: e.clientX, y: e.clientY };
    estado.arrastrando = !tactil;
    estado.vel = 0;
    estado.movido = 0;
    xA = e.clientX; yA = e.clientY; y0 = e.clientY; tA = e.timeStamp; iA = estado.inclina;
    try { escena.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ }
    if (estado.arrastrando) escena.classList.add('agarrado');
    quieto.matches ? dibujar() : pedir();
  });
  escena.addEventListener('pointermove', (e) => {
    if (!presion) return;
    if (!estado.arrastrando) {
      if (Math.hypot(e.clientX - presion.x, e.clientY - presion.y) < 6) return;
      estado.arrastrando = true;
      estado.movido = 6;
      xA = e.clientX; yA = e.clientY; y0 = e.clientY; tA = e.timeStamp; iA = estado.inclina;
      escena.classList.add('agarrado');
      return;
    }
    const r = escena.getBoundingClientRect();
    const dx = e.clientX - xA, dy = e.clientY - yA;
    const dt = Math.max(1, e.timeStamp - tA) / 1000;
    xA = e.clientX; yA = e.clientY; tA = e.timeStamp;
    estado.movido += Math.abs(dx) + Math.abs(dy);
    const dgiro = (dx / r.width) * 3.4;
    estado.giro += dgiro;
    estado.vel = Math.max(-14, Math.min(14, estado.vel * 0.6 + (dgiro / dt) * 0.4));
    estado.inclina = Math.max(BASE - 0.18, Math.min(BASE + 0.18, iA + ((e.clientY - y0) / r.height) * 1.1));
    if (quieto.matches) dibujar();
  });
  const soltar = (e, cancelado) => {
    if (!presion) return;
    presion = null;
    const fueArrastre = estado.arrastrando;
    estado.arrastrando = false;
    if (fueArrastre && e.timeStamp - tA > 90) estado.vel = 0;
    escena.classList.remove('agarrado');
    if (estado.movido < 6 && !cancelado) gestoDeClick();
    quieto.matches ? dibujar() : pedir();
  };
  escena.addEventListener('pointerup', (e) => soltar(e, false));
  escena.addEventListener('pointercancel', (e) => soltar(e, true));
  escena.addEventListener('keydown', (e) => {
    const k = e.key;
    const d = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
    if (d) {
      e.preventDefault();
      if (quieto.matches) { estado.giro += d * 0.35; dibujar(); }
      else { estado.vel = d * 7; pedir(); }
      return;
    }
    if (k === 'Enter' || k === ' ') {
      e.preventDefault();
      gestoDeClick();
    }
  });
  quieto.addEventListener('change', () => (quieto.matches ? dibujar() : pedir()));

  // Seguimiento del puntero para las zonas de proximidad (T10). Mouse/pen
  // siguen con hover; touch sólo mientras toca (al soltar → lejos).
  const seguir = (e) => {
    puntero = { x: e.clientX, y: e.clientY, dentro: true };
    iniciarSeguimiento();
  };
  const salir = () => {
    if (puntero) puntero.dentro = false;
    else iniciarSeguimiento(); // sin posición previa: lejos igual
  };
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && !estado.arrastrando) return;
    seguir(e);
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => seguir(e), { passive: true });
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') salir();
  }, { passive: true });
  window.addEventListener('pointercancel', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') salir();
  }, { passive: true });
  document.addEventListener('pointerleave', salir);
  document.addEventListener('mouseleave', salir);
  window.addEventListener('blur', salir);

  // Fondo claro (Papel) / oscuro (Noche).
  const boton = document.getElementById('tema');
  boton.addEventListener('click', () => {
    const aClaro = document.documentElement.dataset.tema !== 'claro';
    document.documentElement.dataset.tema = aClaro ? 'claro' : 'oscuro';
    boton.textContent = 'Fondo: ' + (aClaro ? 'claro' : 'oscuro');
  });
}

let gestoDeClick = () => bostezar();

// API de verificación del lab: fija estado y lee píxeles del lienzo.
function leer() {
  dibujar();
  const n = canvas.width * canvas.height;
  const px = new Uint8Array(n * 4);
  gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return px;
}
function resumen(px = leer()) {
  let cobertura = 0, r = 0, g = 0, b = 0, firma = 2166136261, borde = 0;
  const lado = canvas.width;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] > 127) {
      cobertura++; r += px[i]; g += px[i + 1]; b += px[i + 2];
      const p = i / 4, cx = p % lado, cy = (p / lado) | 0;
      if (cx === 0 || cy === 0 || cx === lado - 1 || cy === lado - 1) borde++;
    }
    firma = ((firma ^ px[i] ^ (px[i + 1] << 8) ^ (px[i + 2] << 16) ^ (px[i + 3] << 24)) * 16777619) >>> 0;
  }
  const n = Math.max(1, cobertura);
  return { lado, cobertura, borde, firma, promedio: [r / n, g / n, b / n].map((v) => Math.round(v)) };
}
window.zorro = {
  estado,
  pose,
  get listo() { return listo; },
  get poses() { return recursos ? Object.keys(recursos) : []; },
  get bytes() { return { ...estado.bytes }; },
  cargarPose(nombre) { return cargarPose(nombre); },
  // Congela/reanuda el bucle rAF (verificación determinista de zonas).
  pausar(flag) {
    pausado = !!flag;
    if (pausado) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else { tPrev = 0; pedir(); }
  },
  fijar(patch) { Object.assign(estado, patch); dibujar(); },
  fijarPose(patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (Array.isArray(v)) pose[k] = [...v]; else pose[k] = v;
    }
    dibujar();
  },
  // Cambia la pose activa al instante (sin animación). Requiere la pose cargada.
  setPose(nombre) {
    if (!recursos[nombre]) throw new Error('pose no cargada: ' + nombre + ' (await window.zorro.cargarPose)');
    estado.pose = nombre; trans = null; estado.transicion = null; auto = null;
    dibujar();
  },
  // Fuerza una disolución entre dos poses en el progreso t (0..1).
  setTrans(desde, hacia, t) {
    if (!recursos[desde] || !recursos[hacia]) throw new Error('pose no cargada para la disolución');
    trans = { desde, hacia, t };
    estado.transicion = t;
    auto = null;
    dibujar();
  },
  resumen() { return resumen(); },
  bostezar,
  paso(dt) { paso(dt); dibujar(); },
};

iniciar().catch((e) => {
  console.error('zorro-lab:', e);
  document.getElementById('ayuda').textContent = 'No se pudo iniciar el lab: ' + e.message;
});
