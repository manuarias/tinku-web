// Motor WebGL del zorro colorado, lab tipo collie (T5 + T8). Sólo lab: no se publica.
// Técnica copiada del collie de ram4.dev (ver .lab/collie/vendor/collie.js como
// referencia): atlas de 40 vistas + malla proxy 3D + deformación por regiones en
// el vertex shader + lookup de frame en el fragment shader.
//
// T8: (a) las regiones salen de PESOS POR VÉRTICE calculados contra las piezas
// reales de la malla (fox-proxy-mesh.bin v2): la cola no comparte vértice con
// la cadera; (b) atlas 2× (720×610 por frame, 5760×3050) con muestreo LINEAR;
// (c) bostezo con mandíbula articulada (peso jaw) e interior de boca pintado en
// el fragment shader; reemplaza al salto.
//
// Espacio de trabajo: q = p * 440 (el atributo `p` normalizado de la malla proxy).

const STEP = (Math.PI * 2) / 40;              // 9° por vista
const C8 = Math.cos((8 * Math.PI) / 180);     // elevación horneada del atlas
const S8 = Math.sin((8 * Math.PI) / 180);
const FW = 720, FH = 610;                     // frame del atlas (2×)
const AW = 5760, AH = 3050;                   // atlas 8×5
const QS = 440;
const JAW_MAX = 0.56;                         // rad de apertura máxima de la mandíbula

const VERT = `
attribute vec3 p;
attribute vec4 wA;     // pesos: head, jaw, earL, earR
attribute vec4 wB;     // pesos: legL, legR, torso, tail
uniform float giro, inclina, sacude, pata, oreja, respira, bosteza;
uniform vec3 cabeza;   // x yaw (mirar), y pitch (cabecear), z roll (ladear)
uniform vec2 cola;     // x amplitud del vaiven, y fase
varying vec3 q;
varying float desvio, jawW;

vec2 rotar(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(v.x * c + v.y * s, v.y * c - v.x * s);
}

// Bisagra de la mandíbula en q (mundo y 0.7422, z 0.185) — ver fox-atlas.json.
const float HINGE_Y = 60.59;
const float HINGE_Z = 81.40;

void main() {
  q = p * ${QS.toFixed(1)};
  vec3 v = q;
  desvio = 0.0;
  jawW = wA.y;

  // 1) Mandíbula (bosteza): gira hacia abajo alrededor de la bisagra (eje x).
  float angJaw = bosteza * ${JAW_MAX.toFixed(2)} * wA.y;
  vec2 rj = rotar(vec2(v.z - HINGE_Z, v.y - HINGE_Y), angJaw);
  v.z = HINGE_Z + rj.x;
  v.y = HINGE_Y + rj.y;

  // 2) Orejas: parpadeo (flick) alrededor de la base, con peso por lado.
  vec2 pivO = vec2(sign(q.x) * 60.0, 172.0);
  float pesoOreja = q.x < 0.0 ? wA.z : wA.w;
  v.xy = pivO + rotar(v.xy - pivO, oreja * pesoOreja * sign(q.x));

  // 3) Cabeza (peso head): ladea, cabecea y gira desde el cuello.
  v.xy = vec2(0.0, 30.0) + rotar(v.xy - vec2(0.0, 30.0), cabeza.z * wA.x);
  v.yz = vec2(30.0, 10.0) + rotar(v.yz - vec2(30.0, 10.0), cabeza.y * wA.x);
  v.xz = vec2(0.0, 10.0) + rotar(v.xz - vec2(0.0, 10.0), cabeza.x * wA.x);
  desvio += cabeza.x * wA.x;

  // 4) Respiración: el pecho sube (peso torso) y la cabeza acompaña.
  float torsoUp = smoothstep(-250.0, -60.0, q.y);
  v.y += respira * 3.0 * wB.z * torsoUp + respira * 1.2 * wA.x;
  v.z += respira * 2.5 * wB.z * torsoUp * smoothstep(-40.0, 60.0, q.z);

  // 5) Dar la pata: la delantera izquierda (lado sin cola) dobla la muñeca y
  // levanta la pata al pecho; peso legL, con la cadera fija.
  float pie = wB.x * (1.0 - smoothstep(-205.0, -150.0, q.y));
  vec2 muneca = vec2(-185.0, 75.0);
  vec2 giroPata = muneca + rotar(v.yz - muneca, 0.5 * pata);
  giroPata.x += 85.0 * pata;
  giroPata.y += 35.0 * pata;
  v.yz = mix(v.yz, giroPata, pie);
  v.x -= 6.0 * pata * pie;

  // 6) Cola: sólo vértices con peso tail (la cadera/cuerpo queda quieta).
  float vaiven = cola.x * sin(cola.y - (q.x + q.z) * 0.016) * wB.w;
  v.xz = vec2(13.2, -93.3) + rotar(v.xz - vec2(13.2, -93.3), vaiven);
  v.y += 4.0 * sin(cola.y) * wB.w;

  // 7) Sacudida: el cuerpo va y viene con las patas plantadas.
  float patas = max(wB.x, wB.y);
  v.xy = vec2(0.0, -140.0) + rotar(v.xy - vec2(0.0, -140.0), sacude * (1.0 - patas));

  float ce = cos(inclina), se = sin(inclina);
  v.xz = rotar(v.xz, giro);
  gl_Position = vec4(v.x / 420.0, (v.y * ce - v.z * se - 24.0) / 420.0, -(v.y * se + v.z * ce) / 900.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D atlas;
uniform float giro, parpado, bosteza;
varying vec3 q;
varying float desvio, jawW;

const float STEP = 0.15707963267948966; // 2π/40

vec4 mirarEn(float k, vec3 qq) {
  float t = -k * STEP;
  float c = cos(t), s = sin(t);
  float x = qq.x * c + qq.z * s;
  float z = -qq.x * s + qq.z * c;
  float y = qq.y * ${C8.toFixed(8)} - z * ${S8.toFixed(8)};
  vec2 uv = vec2((x + 420.0) / 840.0 * ${FW}.0, (380.0 - y) / 712.0 * ${FH}.0);
  if (uv.x < 0.5 || uv.y < 0.5 || uv.x > ${FW - 0.5} || uv.y > ${FH - 0.5}) return vec4(0.0);
  vec2 casilla = vec2(mod(k, 8.0), floor(k / 8.0)) * vec2(${FW}.0, ${FH}.0);
  return texture2D(atlas, (casilla + uv) / vec2(${AW}.0, ${AH}.0));
}
vec4 mirar(float k) { return mirarEn(k, q); }

float azar(vec2 px) {
  return fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453123);
}

void main() {
  vec2 px = floor(gl_FragCoord.xy);
  // Frame fraccionario por yaw; se elige un frame puro o una mezcla tramada
  // (dither) entre los dos vecinos, como el collie. A 2× con LINEAR los
  // granos de la disolución son de 1 px de lienzo: se lee suave.
  float f = mod(-(giro + desvio) / STEP, 40.0);
  float ka = floor(f), kb = mod(ka + 1.0, 40.0);
  float frac = f - ka;
  float mezcla = smoothstep(0.2, 0.8, frac);
  float k = mezcla <= azar(px) ? ka : kb;
  vec4 m = mirar(k);
  // Fuera de la transición (frame puro) no se rellena con el vecino: así el
  // reposo coincide con la vista horneada.
  if (m.a < 0.5 && frac > 0.02 && frac < 0.98) {
    k = k == ka ? kb : ka;
    m = mirar(k);
  }
  if (m.a < 0.5) discard;
  vec3 col = m.rgb;

  // Bostezo: interior de la boca. Se pinta sobre las caras del proxy con peso
  // jaw mixto (la costura que se estira entre la cabeza y la mandíbula) dentro
  // de la franja de la boca en q: fondo marrón vino y lengua rosa abajo/al medio.
  if (bosteza > 0.01) {
    float franja = smoothstep(0.02, 0.2, jawW) * (1.0 - smoothstep(0.8, 0.98, jawW));
    franja *= (1.0 - smoothstep(74.0, 84.0, abs(q.x))) * smoothstep(56.0, 59.5, q.y)
            * (1.0 - smoothstep(69.5, 73.5, q.y)) * smoothstep(70.0, 88.0, q.z);
    if (franja > 0.01) {
      vec3 fondo = vec3(0.20, 0.085, 0.065);
      vec3 lengua = vec3(0.84, 0.44, 0.42);
      float baja = 1.0 - smoothstep(64.0, 68.0, q.y);
      float medio = 1.0 - smoothstep(30.0, 44.0, abs(q.x));
      vec3 boca = mix(fondo, lengua, baja * medio);
      boca *= 0.82 + 0.18 * smoothstep(58.0, 63.0, q.y);
      col = mix(col, boca, clamp(bosteza * franja, 0.0, 1.0));
    }
  }

  // Parpadeo: se cierra el ojo en espacio de textura (sin textura de párpado).
  // El parche tapa el hexágono oscuro con el color de su faceta y deja una
  // línea oscura; sigue al ojo en cualquier yaw (centro de ojo rotado por t).
  if (parpado > 0.5) {
    float t = -k * STEP;
    float c = cos(t), s = sin(t);
    float vz = -q.x * s + q.z * c;
    float vx = q.x * c + q.z * s;
    float vy = q.y * ${C8.toFixed(8)} - vz * ${S8.toFixed(8)};
    for (int e = 0; e < 2; e++) {
      float sx = e == 0 ? 62.435 : -62.435;
      float ex = sx * c + 108.204 * s;
      float ez = -sx * s + 108.204 * c;
      float ey = 107.599 * ${C8.toFixed(8)} - ez * ${S8.toFixed(8)};
      if (ez > 30.0) {
        vec2 d = vec2(vx - ex, vy - ey);
        if (d.x * d.x / 289.0 + d.y * d.y / 324.0 < 1.0) {
          // color del pelaje al lado del ojo (muestreado en el mismo frame, corrido
          // hacia el centro de la cara y un poco hacia arriba), así el parche no
          // se nota como un disco plano sobre la faceta sombreada
          vec3 qFur = q + vec3(-ex * 0.62 * c, 13.0 / ${C8.toFixed(8)}, -ex * 0.62 * s);
          vec4 mf = mirarEn(k, qFur);
          col = mf.a > 0.5 ? mf.rgb : vec3(0.965, 0.545, 0.176);
          if (abs(d.x) < 15.0 && abs(d.y - (0.008 * d.x * d.x - 2.0)) < 2.1)
            col = vec3(0.259, 0.149, 0.086);
        }
      }
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const BASE = (8 * Math.PI) / 180;
const estado = {
  giro: 0,          // yaw: 0 = de frente (frame k=0)
  inclina: BASE,    // elevación de la vista (el atlas está horneado a 8°)
  vel: 0,           // inercia del giro
  arrastrando: false,
  movido: 0,
  t: 0,             // tiempo de animación (s)
};

// Pose de marioneta: la escriben los gestos y se pasa como uniforms.
const pose = {
  bosteza: 0, sacude: 0, pata: 0, oreja: 0, respira: 0, parpado: 0,
  cabeza: [0, 0, 0],   // yaw, pitch, roll
  cola: [0, 0],        // amplitud, fase
};
let puntero = null;   // { x, y, hasta }
let parpadeoEn = 1.6 + Math.random() * 3;   // cuenta atrás del parpadeo

// Bostezo: abre ~0.3 s, sostiene, cierra (reemplaza al salto).
const BOSTEZO = { abre: 0.30, sostiene: 0.62, cierra: 1.30 };
let bostezoT = -1;    // tiempo desde el inicio (-1 = inactivo)

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let gl, prog, canvas, escena, u;
let listo = false;
let raf = 0, tPrev = 0;

async function cargar() {
  const [img, bin] = await Promise.all([
    new Promise((ok, mal) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => mal(new Error('no carga el atlas'));
      im.src = './renders/atlas/fox-atlas.png';
    }),
    fetch('./fox-proxy-mesh.bin').then((r) => r.arrayBuffer()),
  ]);
  return { img, bin };
}

function shader(tipo, fuente) {
  const s = gl.createShader(tipo);
  gl.shaderSource(s, fuente);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}

function iniciarGL({ img, bin }) {
  canvas = document.getElementById('lienzo');
  escena = document.getElementById('escena');
  gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) throw new Error('sin webgl');
  prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
  gl.useProgram(prog);
  u = Object.fromEntries(['giro', 'inclina', 'atlas', 'bosteza', 'sacude', 'pata', 'oreja', 'respira', 'parpado', 'cabeza', 'cola'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  // Malla proxy v2: u16 nv, u16 nidx, u16 nch(8), u16 res; int16 nv*3 (p*32767);
  // uint8 nv*8 (pesos); u16 nidx (índices).
  const dv = new DataView(bin);
  const nv = dv.getUint16(0, true), ni = dv.getUint16(2, true), nch = dv.getUint16(4, true);
  if (nch !== 8) throw new Error('proxy sin pesos v2 (nch=' + nch + ')');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Int16Array(bin, 8, nv * 3), gl.STATIC_DRAW);
  const ap = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(ap);
  gl.vertexAttribPointer(ap, 3, gl.SHORT, true, 0, 0);
  const wOff = 8 + nv * 6;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bin, wOff, nv * 8), gl.STATIC_DRAW);
  const aA = gl.getAttribLocation(prog, 'wA');
  gl.enableVertexAttribArray(aA);
  gl.vertexAttribPointer(aA, 4, gl.UNSIGNED_BYTE, true, 8, 0);
  const aB = gl.getAttribLocation(prog, 'wB');
  gl.enableVertexAttribArray(aB);
  gl.vertexAttribPointer(aB, 4, gl.UNSIGNED_BYTE, true, 8, 4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bin, wOff + nv * 8, ni), gl.STATIC_DRAW);
  prog.nidx = ni;

  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  // Muestreo suave (T8/S8): atlas 2× con LINEAR; la máscara sigue siendo alfa.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.uniform1i(u.atlas, 0);

  gl.disable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, 0);
  listo = true;
  medir();
}

// Lienzo cuadrado: múltiplo entero de 720 px (frame del atlas 2×).
function medir() {
  if (!listo) return;
  const r = escena.getBoundingClientRect();
  if (!r.width) return;
  const dpr = window.devicePixelRatio || 1;
  const lado = FW * Math.max(1, Math.round((r.width * dpr) / FW));
  if (canvas.width !== lado) {
    canvas.width = canvas.height = lado;
    gl.viewport(0, 0, lado, lado);
  }
  dibujar();
}

function dibujar() {
  if (!listo) return;
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform1f(u.giro, estado.giro);
  gl.uniform1f(u.inclina, estado.inclina);
  gl.uniform1f(u.bosteza, pose.bosteza);
  gl.uniform1f(u.sacude, pose.sacude);
  gl.uniform1f(u.pata, pose.pata);
  gl.uniform1f(u.oreja, pose.oreja);
  gl.uniform1f(u.respira, pose.respira);
  gl.uniform1f(u.parpado, pose.parpado);
  gl.uniform3fv(u.cabeza, pose.cabeza);
  gl.uniform2fv(u.cola, pose.cola);
  gl.drawElements(gl.TRIANGLES, prog.nidx, gl.UNSIGNED_SHORT, 0);
}

// ------------------------------------------------------------------ animación
// Yaw normalizado a (-π, π] para volver a la vista de frente.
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

// Gestos de reposo (máquina de estados como la del collie): cada uno dura lo
// suyo y se encadena en ciclo. Con el puntero o el arrastre activos el gesto
// baja a 'menea' (sólo cola) y la cabeza sigue al puntero.
const GESTOS = [
  ['menea', 2.6], ['mira', 2.4], ['nada', 1.3], ['ladea', 1.9], ['menea', 2.2],
  ['sacude', 0.9], ['parpadeo', 1.2], ['menea', 2.4], ['mira', 2.2], ['ladea', 1.7],
  ['nada', 1.2], ['mira', 2.4], ['pata', 2.2], ['menea', 2.0], ['bosteza', 2.6], ['nada', 1.4],
];
let gIdx = 0, gT = 0;

// Marioneta: bostezo, respiración, parpadeo, mirada y gestos de reposo.
function animar(dt) {
  pose.respira = Math.sin(estado.t * 1.7);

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

  // Avance del ciclo de gestos.
  gT += dt;
  if (gT > GESTOS[gIdx][1]) {
    gIdx = (gIdx + 1) % GESTOS.length;
    gT = 0;
    if (GESTOS[gIdx][0] === 'parpadeo') parpadeoEn = 0.08;
    if (GESTOS[gIdx][0] === 'bosteza') bostezar();
  }
  const punteroActivo = !!(puntero && performance.now() < puntero.hasta);
  const ocupado = punteroActivo || estado.arrastrando;
  const nombre = ocupado ? 'menea' : GESTOS[gIdx][0];
  const d = gT / (ocupado ? 1 : GESTOS[gIdx][1]);
  const env = ocupado ? 1 : Math.min(1, Math.max(0, Math.min(d / 0.3, (1 - d) / 0.25)));

  // Parpadeo automático (y entrecerrado durante el bostezo).
  parpadeoEn -= dt;
  if (parpadeoEn < -0.13) parpadeoEn = 1.6 + Math.random() * 3.2;
  const parpadea = parpadeoEn < 0 || pose.bosteza > 0.45;
  pose.parpado = acerca(pose.parpado, parpadea ? 1 : 0, dt, 34);

  // Cabeza: reposo, gesto (mirar / ladear) y seguimiento del puntero.
  let yaw = Math.sin(estado.t * 0.9) * 0.06;
  let pitch = Math.sin(estado.t * 1.7) * 0.025;
  let roll = 0;
  if (!ocupado) {
    if (nombre === 'mira') yaw = Math.sin(d * Math.PI * 2) * 0.62;
    if (nombre === 'ladea') roll = (gIdx % 2 ? 0.3 : -0.3) * env;
  }
  if (punteroActivo) {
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
  const oreja = nombre === 'mira' ? 0.12 * Math.sin(gT * 18) * env
    : nombre === 'sacude' ? 0.22 * Math.sin(gT * 34) * env : 0;
  pose.oreja = acerca(pose.oreja, oreja, dt, 14);

  // Cola: más vaivén cuanto más activo el gesto.
  const p = ocupado ? 1 : nombre === 'menea' ? 0.75 : (nombre === 'nada' || nombre === 'mira') ? 0.3 : 0.12;
  pose.cola[0] = acerca(pose.cola[0], 0.26 * p, dt, 5);
  pose.cola[1] += dt * (6 + 13 * p);
}

// Bostezo (reemplaza al salto): clic o Enter. En movimiento reducido no corre.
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
  // Con movimiento reducido no corre bucle: sólo se redibuja al interactuar.
  if (!quieto.matches) pedir();
}

function pedir() {
  if (!raf && listo && !quieto.matches) raf = requestAnimationFrame(cuadro);
}

// ------------------------------------------------------------------- entrada
function entrada() {
  let y0 = 0, tA = 0, xA = 0, yA = 0, iA = BASE;
  escena.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    estado.arrastrando = true;
    estado.vel = 0;
    estado.movido = 0;
    xA = e.clientX; yA = e.clientY; y0 = e.clientY; tA = e.timeStamp; iA = estado.inclina;
    escena.setPointerCapture(e.pointerId);
    escena.classList.add('agarrado');
    quieto.matches ? dibujar() : pedir();
  });
  escena.addEventListener('pointermove', (e) => {
    if (!estado.arrastrando) return;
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
    if (!estado.arrastrando) return;
    estado.arrastrando = false;
    if (e.timeStamp - tA > 90) estado.vel = 0;
    escena.classList.remove('agarrado');
    if (estado.movido < 6 && !cancelado) gestoDeClick();
    quieto.matches ? dibujar() : pedir();
  };
  escena.addEventListener('pointerup', (e) => soltar(e, false));
  escena.addEventListener('pointercancel', (e) => soltar(e, true));
  escena.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) {
      e.preventDefault();
      if (quieto.matches) { estado.giro += d * 0.35; dibujar(); }
      else { estado.vel = d * 7; pedir(); }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      gestoDeClick();
    }
  });
  quieto.addEventListener('change', () => (quieto.matches ? dibujar() : pedir()));
  window.addEventListener('pointermove', (e) => {
    puntero = { x: e.clientX, y: e.clientY, hasta: performance.now() + 4000 };
  }, { passive: true });

  // Fondo claro (Papel) / oscuro (Noche).
  const boton = document.getElementById('tema');
  boton.addEventListener('click', () => {
    const aClaro = document.documentElement.dataset.tema !== 'claro';
    document.documentElement.dataset.tema = aClaro ? 'claro' : 'oscuro';
    boton.textContent = 'Fondo: ' + (aClaro ? 'claro' : 'oscuro');
  });
}

// El clic / Enter dispara el bostezo.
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
  fijar(patch) { Object.assign(estado, patch); dibujar(); },
  fijarPose(patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (Array.isArray(v)) pose[k] = [...v]; else pose[k] = v;
    }
    dibujar();
  },
  resumen() { return resumen(); },
  bostezar,
  // Avanza la simulación a mano (sin rAF) para pruebas deterministas.
  paso(dt) { paso(dt); dibujar(); },
};

cargar()
  .then((assets) => {
    iniciarGL(assets);
    entrada();
    new ResizeObserver(medir).observe(escena);
    pedir();
  })
  .catch((e) => {
    console.error('zorro-lab:', e);
    document.getElementById('ayuda').textContent = 'No se pudo iniciar el lab: ' + e.message;
  });
