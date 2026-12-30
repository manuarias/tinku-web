// Motor WebGL del zorro colorado, lab tipo collie (T5). Sólo lab: no se publica.
// Técnica copiada del collie de ram4.dev (ver .lab/collie/vendor/collie.js como
// referencia): atlas de 40 vistas + malla proxy 3D + deformación por regiones en
// el vertex shader + lookup de frame en el fragment shader.
//
// Espacio de trabajo: q = p * 440 (el atributo `p` normalizado de la malla proxy).

const STEP = (Math.PI * 2) / 40;              // 9° por vista
const C8 = Math.cos((8 * Math.PI) / 180);     // elevación horneada del atlas
const S8 = Math.sin((8 * Math.PI) / 180);
const FW = 360, FH = 305;                     // frame del atlas
const AW = 2880, AH = 1525;                   // atlas 8×5
const QS = 440;

const VERT = `
attribute vec3 p;
uniform float giro, inclina, salto, sacude, pata, respira, oreja;
uniform vec3 cabeza;   // x yaw (mirar), y pitch (cabecear), z roll (ladear)
uniform vec2 cola;     // x amplitud del vaiven, y fase
varying vec3 q;
varying float desvio;

vec2 rotar(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(v.x * c + v.y * s, v.y * c - v.x * s);
}

float distSeg2(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  q = p * ${QS.toFixed(1)};
  vec3 v = q;
  desvio = 0.0;
  float ax = abs(q.x);

  // Regiones en q (ver fox-atlas.json .regions).
  float testa = smoothstep(20.0, 58.0, q.y);            // cabeza + orejas sobre el cuello (y~28.8)
  float orejas = smoothstep(168.0, 200.0, q.y) * smoothstep(18.0, 32.0, ax);
  float pierna = smoothstep(10.0, 34.0, q.z) * smoothstep(16.0, 34.0, ax)
               * (1.0 - smoothstep(88.0, 104.0, ax)) * (1.0 - smoothstep(-62.0, -20.0, q.y));
  // Cola (q): una sola pieza continua (ver fox-atlas.json .regions.tail).
  // Peso = cercania a la polilinea de la cola en planta (x,z), con rampa de
  // avance desde la base (lomo bajo) hacia la punta bushy, y recorte para que
  // solo entren las zonas de cola (detras del lomo o fuera de la cadera).
  vec2 qz = vec2(q.x, q.z);
  float dCola = distSeg2(qz, vec2(13.2, -93.3), vec2(49.3, -119.7));
  dCola = min(dCola, distSeg2(qz, vec2(49.3, -119.7), vec2(88.9, -130.2)));
  dCola = min(dCola, distSeg2(qz, vec2(88.9, -130.2), vec2(127.6, -114.4)));
  dCola = min(dCola, distSeg2(qz, vec2(127.6, -114.4), vec2(156.2, -80.1)));
  dCola = min(dCola, distSeg2(qz, vec2(156.2, -80.1), vec2(174.2, -37.8)));
  dCola = min(dCola, distSeg2(qz, vec2(174.2, -37.8), vec2(185.7, 6.2)));
  dCola = min(dCola, distSeg2(qz, vec2(185.7, 6.2), vec2(189.2, 44.9)));
  dCola = min(dCola, distSeg2(qz, vec2(189.2, 44.9), vec2(183.0, 77.4)));
  dCola = min(dCola, distSeg2(qz, vec2(183.0, 77.4), vec2(169.4, 104.3)));
  dCola = min(dCola, distSeg2(qz, vec2(169.4, 104.3), vec2(150.5, 141.7)));
  float sCola = q.x + q.z;   // avance a lo largo de la cola (base -> punta)
  float zonaCola = max(smoothstep(118.0, 138.0, q.x), 1.0 - smoothstep(-118.0, -92.0, q.z));
  float colaM = (1.0 - smoothstep(46.0, 86.0, dCola)) * smoothstep(-30.0, 70.0, sCola) * zonaCola
              * (1.0 - pierna) * (1.0 - testa);
  float torso = smoothstep(-250.0, -170.0, q.y) * (1.0 - testa) * (1.0 - pierna) * (1.0 - colaM);

  // Cola: vaiven en ola que crece hacia la punta (pivote en la base).
  float vaiven = cola.x * sin(cola.y - sCola * 0.016) * colaM;
  v.xz = vec2(13.2, -93.3) + rotar(v.xz - vec2(13.2, -93.3), vaiven);
  v.y += 4.0 * sin(cola.y) * colaM;

  // Respiracion: el pecho sube y la cabeza acompana.
  v.y += respira * 3.0 * torso + respira * 1.2 * testa;
  v.z += respira * 2.5 * torso * smoothstep(-40.0, 60.0, q.z);

  // Orejas: parpadeo (flick) alrededor de la base (y~143).
  vec2 pivO = vec2(sign(q.x) * 60.0, 172.0);
  v.xy = pivO + rotar(v.xy - pivO, oreja * orejas * sign(q.x));

  // Cabeza: ladea, cabecea y gira desde el cuello.
  v.xy = vec2(0.0, 30.0) + rotar(v.xy - vec2(0.0, 30.0), cabeza.z * testa);
  v.yz = vec2(30.0, 10.0) + rotar(v.yz - vec2(30.0, 10.0), cabeza.y * testa);
  v.xz = vec2(0.0, 10.0) + rotar(v.xz - vec2(0.0, 10.0), cabeza.x * testa);
  desvio += cabeza.x * testa;

  // Dar la pata: la delantera izquierda (q.x < 0, el lado sin cola) dobla la
  // muneca y levanta la pata al pecho.
  float pataLado = pierna * (1.0 - smoothstep(-16.0, 0.0, q.x));
  float pie = pataLado * (1.0 - smoothstep(-205.0, -150.0, q.y));
  vec2 muneca = vec2(-185.0, 75.0);
  vec2 giroPata = muneca + rotar(v.yz - muneca, 0.5 * pata);
  giroPata.x += 85.0 * pata;
  giroPata.y += 35.0 * pata;
  v.yz = mix(v.yz, giroPata, pie);
  v.x -= 6.0 * pata * pie;

  // Sacudida: el cuerpo va y viene con las patas plantadas.
  v.xy = vec2(0.0, -140.0) + rotar(v.xy - vec2(0.0, -140.0), sacude * (1.0 - pierna));

  v.y += salto;
  float ce = cos(inclina), se = sin(inclina);
  v.xz = rotar(v.xz, giro);
  gl_Position = vec4(v.x / 420.0, (v.y * ce - v.z * se - 24.0) / 420.0, -(v.y * se + v.z * ce) / 900.0, 1.0);
}`;

const FRAG = `
precision highp float;
uniform sampler2D atlas;
uniform float giro, parpado;
varying vec3 q;
varying float desvio;

const float STEP = 0.15707963267948966; // 2π/40

vec4 mirar(float k) {
  float t = -k * STEP;
  float c = cos(t), s = sin(t);
  float x = q.x * c + q.z * s;
  float z = -q.x * s + q.z * c;
  float y = q.y * ${C8.toFixed(8)} - z * ${S8.toFixed(8)};
  vec2 uv = vec2((x + 420.0) / 840.0 * ${FW}.0, (380.0 - y) / 712.0 * ${FH}.0);
  if (uv.x < 0.5 || uv.y < 0.5 || uv.x > ${FW - 0.5} || uv.y > ${FH - 0.5}) return vec4(0.0);
  vec2 casilla = vec2(mod(k, 8.0), floor(k / 8.0)) * vec2(${FW}.0, ${FH}.0);
  return texture2D(atlas, (casilla + uv) / vec2(${AW}.0, ${AH}.0));
}

float azar(vec2 px) {
  return fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453123);
}

void main() {
  vec2 px = floor(gl_FragCoord.xy);
  // Frame fraccionario por yaw; se elige un frame puro o una mezcla tramada
  // (dither) entre los dos vecinos, como el collie.
  float f = mod(-(giro + desvio) / STEP, 40.0);
  float ka = floor(f), kb = mod(ka + 1.0, 40.0);
  float frac = f - ka;
  float mezcla = smoothstep(0.2, 0.8, frac);
  float k = mezcla <= azar(px) ? ka : kb;
  vec4 m = mirar(k);
  // Fuera de la transición (frame puro) no se rellena con el vecino: así el
  // reposo coincide texel a texel con la vista horneada.
  if (m.a < 0.5 && frac > 0.02 && frac < 0.98) {
    k = k == ka ? kb : ka;
    m = mirar(k);
  }
  if (m.a < 0.5) discard;
  vec3 col = m.rgb;

  // Parpadeo: se cierra el ojo en espacio de textura (sin textura de parpado).
  // El parche tapa el hexagono oscuro con el color de su faceta y deja una
  // linea oscura; sigue al ojo en cualquier yaw (centro de ojo rotado por t).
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
          col = vec3(0.965, 0.545, 0.176);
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
  saltoVel: 0,
};

// Pose de marioneta: la escriben los gestos y se pasa como uniforms.
const pose = {
  salto: 0, sacude: 0, pata: 0, oreja: 0, respira: 0, parpado: 0,
  cabeza: [0, 0, 0],   // yaw, pitch, roll
  cola: [0, 0],        // amplitud, fase
};
let puntero = null;   // { x, y, hasta }
let parpadeoEn = 1.6 + Math.random() * 3;   // cuenta atrás del parpadeo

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
  u = Object.fromEntries(['giro', 'inclina', 'atlas', 'salto', 'sacude', 'pata', 'oreja', 'respira', 'parpado', 'cabeza', 'cola'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  // Malla proxy: u16 nv, u16 nidx; int16 nv*3 normalizado; u16 índices.
  const dv = new DataView(bin);
  const nv = dv.getUint16(0, true), ni = dv.getUint16(2, true);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Int16Array(bin, 4, nv * 3), gl.STATIC_DRAW);
  const ap = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(ap);
  gl.vertexAttribPointer(ap, 3, gl.SHORT, true, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bin, 4 + nv * 6, ni), gl.STATIC_DRAW);
  prog.nidx = ni;

  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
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

// Lienzo cuadrado de 360*q píxeles (múltiplo entero del frame para NEAREST nítido).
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
  gl.uniform1f(u.salto, pose.salto);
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
// suyo y se encadena en ciclo. Con el puntero, el arrastre o un salto activos
// el gesto baja a 'menea' (sólo cola) y la cabeza sigue al puntero.
const GESTOS = [
  ['menea', 2.6], ['mira', 2.4], ['nada', 1.3], ['ladea', 1.9], ['menea', 2.2],
  ['sacude', 0.9], ['parpadeo', 1.2], ['menea', 2.4], ['mira', 2.2], ['ladea', 1.7],
  ['nada', 1.2], ['mira', 2.4], ['pata', 2.2], ['menea', 2.0], ['salto', 1.8], ['nada', 1.4],
];
let gIdx = 0, gT = 0;

// Marioneta: salto, respiración, parpadeo, mirada y gestos de reposo.
function animar(dt) {
  if (estado.saltoVel || pose.salto > 0) {
    pose.salto += estado.saltoVel * dt;
    estado.saltoVel -= 1500 * dt;
    if (pose.salto <= 0) { pose.salto = 0; estado.saltoVel = 0; }
  }
  pose.respira = Math.sin(estado.t * 1.7);

  // Avance del ciclo de gestos.
  gT += dt;
  if (gT > GESTOS[gIdx][1]) {
    gIdx = (gIdx + 1) % GESTOS.length;
    gT = 0;
    if (GESTOS[gIdx][0] === 'parpadeo') parpadeoEn = 0.08;
    if (GESTOS[gIdx][0] === 'salto') saltar();
  }
  const punteroActivo = !!(puntero && performance.now() < puntero.hasta);
  const ocupado = punteroActivo || estado.arrastrando || pose.salto > 0;
  const nombre = ocupado ? 'menea' : GESTOS[gIdx][0];
  const d = gT / (ocupado ? 1 : GESTOS[gIdx][1]);
  const env = ocupado ? 1 : Math.min(1, Math.max(0, Math.min(d / 0.3, (1 - d) / 0.25)));

  // Parpadeo automático.
  parpadeoEn -= dt;
  if (parpadeoEn < -0.13) parpadeoEn = 1.6 + Math.random() * 3.2;
  pose.parpado = acerca(pose.parpado, parpadeoEn < 0 ? 1 : 0, dt, 34);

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

function saltar() {
  // En el aire no se reinicia el salto (20 q = bien despegado del piso).
  if (quieto.matches || pose.salto > 20) return;
  estado.saltoVel = 430;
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

// Salto y gestos llegan en S3/S4; por ahora el clic sólo despierta el bucle.
let gestoDeClick = () => saltar();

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
  saltar,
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
