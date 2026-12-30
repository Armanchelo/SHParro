// Figuras de puntos y curvas de nivel de la portada. Adaptado de JARVIS/public/home/cloud.js: SHParro también funciona sin JARVIS.

const { PI, sin, cos, sqrt, abs, exp, floor, random } = Math, T = 2 * PI;

// ---------------------------------------------------------------- Piezas: [peso, () => [x, y, z], ámbar, grupo]
const li = (a, b, amb = 0, peso = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) => [peso, () => { const t = random(); return a.map((v, i) => v + (b[i] - v) * t); }, amb];
const poli = (ps, amb, cierra = true) => ps.slice(cierra ? 0 : 1).map((p, i) => li(ps[cierra ? (i + ps.length - 1) % ps.length : i], p, amb));
const arco = (c, r, u, v, a0 = 0, a1 = T, amb = 0) => [r * (a1 - a0), () => { const a = a0 + (a1 - a0) * random(); return c.map((k, i) => k + r * (u[i] * cos(a) + v[i] * sin(a))); }, amb];
const sup = (peso, f, amb = 0) => [peso, () => f(random(), random()), amb];
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const bola = (c, r, peso, amb = 0) => sup(peso, (a, b) => { const y = 2 * a - 1, k = sqrt(1 - y * y); return [c[0] + r * k * cos(T * b), c[1] + r * y, c[2] + r * k * sin(T * b)]; }, amb);
const caja = (x0, x1, y0, y1, z0, z1, amb = 0) => [[y0, z0], [y0, z1], [y1, z0], [y1, z1]].map(([y, z]) => li([x0, y, z], [x1, y, z], amb))
  .concat([[x0, z0], [x0, z1], [x1, z0], [x1, z1]].map(([x, z]) => li([x, y0, z], [x, y1, z], amb)), [[x0, y0], [x0, y1], [x1, y0], [x1, y1]].map(([x, y]) => li([x, y, z0], [x, y, z1], amb)));
const globo = (r, c = [0, 0, 0]) => [...[-60, -30, 0, 30, 60].map(l => arco([c[0], c[1] + r * sin(l * PI / 180), c[2]], r * cos(l * PI / 180), X, Z)),
  ...Array.from({ length: 9 }, (_, i) => arco(c, r, [cos(i * PI / 9), 0, sin(i * PI / 9)], Y)), bola(c, r, r * 7)];
const hoja = (z, dx = 0, dy = 0, renglones = 7) => [...poli([[-.55 + dx, -.75 + dy, z], [.55 + dx, -.75 + dy, z], [.55 + dx, .75 + dy, z], [-.55 + dx, .75 + dy, z]]),
  ...Array.from({ length: renglones }, (_, i) => li([-.4 + dx, .5 - i * .16 + dy, z], [(i % 3 === 2 ? 0 : .4) + dx, .5 - i * .16 + dy, z]))];
const cerro = (x, z) => .75 * exp(-5 * ((x - .15) ** 2 + (z + .1) ** 2)) + .4 * exp(-9 * ((x + .5) ** 2 + (z - .35) ** 2)) + .06 * sin(7 * x) * cos(6 * z) - .35;
const tierra = (n = 22, k = 1.05, y = 0) => Array.from({ length: n }, (_, i) => 2 * i / (n - 1) - 1).flatMap(u => [sup(2, t => [k * (2 * t - 1), y + cerro(2 * t - 1, u), k * u]), sup(2, t => [k * u, y + cerro(u, 2 * t - 1), k * (2 * t - 1)])]);

const FORMAS = {
  'tran-all': () => [...globo(.62, [-.2, 0, 0]), arco([.22, .08, 0], .68, X, Y, 0, T, 1), arco([.22, .08, 0], .68, X, Z, 0, T, 1), arco([.22, .08, 0], .68, Y, Z, 0, T, 1), li([-.2, 0, 0], [.22, .08, 0], 1, .6)],
  'utm-converter': () => [...globo(.92), ...[-.16, .16].map(a => arco([0, 0, 0], .94, [sin(a), 0, cos(a)], Y, -PI / 2, PI / 2, 1)), sup(5, (a, b) => { const l = (b - .5) * PI, k = (a - .5) * .32; return [.94 * cos(l) * sin(k), .94 * sin(l), .94 * cos(l) * cos(k)]; }, 1)],
  'gnss-sky': () => [...globo(.42), ...[0, 1, 2].flatMap(i => { const g = i * PI / 3 + .3, v = [sin(g) * .75, .66, cos(g) * .75], u = [cos(g), 0, -sin(g)]; return [arco([0, 0, 0], 1, u, v), ...[0, 1, 2, 3].map(k => { const a = k * T / 4 + i * .5; return bola(u.map((m, j) => m * cos(a) + v[j] * sin(a)), .045, .5, 1); })]; })],
  armaps: () => [...[-.55, 0, .55].flatMap((y, i) => [...poli([[-.9, y, -.65], [.9, y, -.65], [.9, y, .65], [-.9, y, .65]]), ...(i === 0 ? Array.from({ length: 7 }, (_, k) => li([-.9 + k * .3, y, -.65], [-.9 + k * .3, y, .65])) : i === 1 ? [.12, .24, .38, .52].map(r => arco([.1, y, 0], r, X, [0, 0, .8])) : [sup(2, t => [1.8 * t - .9, y, .3 * sin(5 * t)]), sup(1.5, t => [.4 * t - .2, y, 1.3 * t - .65])])]), li([.1, .55, 0], [.1, .85, 0], 1, .7), arco([.1, .95, 0], .1, X, Y, 0, T, 1)],
  'cem-elevation': () => [...tierra(), ...[.05, .2, .32].map((h, i) => arco([.15, h, -.1], [.36, .26, .16][i], X, Z, 0, T, 1))],
  stakeout: () => { const c = [-.55, .35, 0], v = [[.9, -.8, -.5], [.75, -.8, .55], [.1, -.8, .8], [.35, -.8, -.75]]; return [...[0, 1, 2].map(i => li([-.55, .15, 0], [-.55 + .4 * cos(i * T / 3 + .5), -.8, .4 * sin(i * T / 3 + .5)], 0, 1.6)), ...caja(-.67, -.43, .15, .55, -.1, .1), arco([-.43, .36, 0], .07, Y, Z), arco([-.55, .15, 0], .3, X, Z), ...v.flatMap(p => [li(c, [p[0], -.45, p[2]], 1, .7), li(p, [p[0], -.4, p[2]], 1, .6)]), sup(6, (a, b) => [2.2 * a - 1.1, -.8, 2 * b - 1])]; },
  'table-extract': () => [...Array.from({ length: 6 }, (_, i) => li([-.95, .65 - i * .26, 0], [.95, .65 - i * .26, 0])), ...Array.from({ length: 5 }, (_, i) => li([-.95 + i * .475, .65, 0], [-.95 + i * .475, -.65, 0])), sup(2.5, (a, b) => [-.475 + .475 * a, .39 - .26 * b, .3], 1), ...poli([[-.475, .39, .3], [0, .39, .3], [0, .13, .3], [-.475, .13, .3]], 1), sup(2, (a, b) => [1.9 * a - .95, .65 - .26 * b, 0])],
  rpp: () => [...hoja(-.1, 0, 0, 0), ...Array.from({ length: 3 }, (_, i) => li([-.4, .58 - i * .13, -.1], [.4 - i * .15, .58 - i * .13, -.1])), ...poli([[-.38, -.05, .15], [.1, .12, .15], [.42, -.15, .15], [.2, -.55, .15], [-.3, -.45, .15]], 1), ...[[-.38, -.05], [.1, .12], [.42, -.15], [.2, -.55], [-.3, -.45]].map(([x, y]) => bola([x, y, .15], .035, .35, 1))],
  'field-notes': () => [...caja(-.65, .5, -.85, .85, -.08, .08), ...Array.from({ length: 9 }, (_, i) => arco([-.65, .7 - i * .17, 0], .09, X, Z)), ...Array.from({ length: 7 }, (_, i) => li([-.42, .55 - i * .18, .09], [i % 3 === 2 ? 0 : .35, .55 - i * .18, .09])), li([.3, -.5, .15], [.95, .55, .4], 1, 2), li([.35, -.53, .15], [1, .52, .4], 1, 2)],
  altimetry: () => { const q = (i, j) => { const x = i / 3 - 1, z = j / 3 - 1; return [x, cerro(x, z) * 1.2 - (j > 3 ? .16 : 0), z]; }, n = [0, 1, 2, 3, 4, 5, 6];
    return [...n.flatMap(i => n.flatMap(j => [...(i < 6 ? [li(q(i, j), q(i + 1, j))] : []), ...(j < 6 ? [li(q(i, j), q(i, j + 1))] : []), ...(i < 6 && j < 6 ? [li(q(i, j), q(i + 1, j + 1))] : [])])), ...poli(n.map(i => q(i, 3)), 1, false).map(([w, ...o]) => [w * 3, ...o])]; },
};

function nube(piezas, n) {
  const total = piezas.reduce((s, p) => s + p[0], 0), v = new Float32Array(n * 4), de = new Uint16Array(n);
  let k = 0, suma = piezas[0][0];
  for (let i = 0; i < n; i++) {
    while (k < piezas.length - 1 && (i + .5) / n * total > suma) suma += piezas[++k][0];
    const p = piezas[k][1]();
    for (let j = 0; j < 3; j++) v[4 * i + j] = p[j] + (random() - .5) * .012;
    v[4 * i + 3] = piezas[k][2] ? 1 : 0; de[i] = k;
  }
  for (let i = n - 1; i > 0; i--) { const j = floor(random() * (i + 1)); for (let q = 0; q < 4; q++) { const t = v[4 * i + q]; v[4 * i + q] = v[4 * j + q]; v[4 * j + q] = t; } const t = de[i]; de[i] = de[j]; de[j] = t; }  // revueltos: al cambiar, los puntos se cruzan
  return { v, de, piezas };
}

const VERTICE = `attribute vec4 a, b; attribute vec3 s; uniform float m, t, dpr, escala, giro, inclina, salto; uniform vec2 centro, pantalla; varying float ambar, luz;
void main() {
  float k = clamp(m * 1.7 - s.x * .7, 0., 1.); k = k * k * (3. - 2. * k);
  vec3 p = mix(a.xyz, b.xyz, k); ambar = mix(a.w, b.w, k);
  float viaje = sin(k * 3.14159) * salto;
  p += (s - .5) * viaje * 1.1 + .006 * sin(t * 1.7 + s * 40.);
  float cg = cos(giro + viaje * .8), sg = sin(giro + viaje * .8), ci = cos(inclina), si = sin(inclina);
  float barrido = abs(p.y - (1.3 - mod(t * .42, 3.4)));
  p = vec3(p.x * cg + p.z * sg, p.y, p.z * cg - p.x * sg); p = vec3(p.x, p.y * ci - p.z * si, p.z * ci + p.y * si);
  float w = 3.4 / (3.4 - p.z); vec2 q = centro + vec2(p.x, -p.y) * escala * w;
  gl_Position = vec4(q.x / pantalla.x * 2. - 1., 1. - q.y / pantalla.y * 2., 0., 1.);
  luz = (.34 + .4 * smoothstep(-1., 1., p.z) + 1.1 * smoothstep(.07, 0., barrido) + viaje * .3) * (.55 + .45 * s.y) * exp(1.5 * min(ambar, 0.));
  gl_PointSize = dpr * w * clamp(sqrt(escala / dpr / 190.), .8, 1.6) * (1.15 + s.z * 1.1 + max(ambar, 0.) * .5 + 1.2 * smoothstep(.07, 0., barrido));
}`, FRAGMENTO = `precision mediump float; uniform float alfa; varying float ambar, luz;
void main() { float d = length(gl_PointCoord - .5); if (d > .5) discard;
  vec3 c = mix(mix(vec3(.16, .56, .92), vec3(.8, .95, 1.), luz * .55), vec3(1., .74, .33), clamp(ambar, 0., 1.)); float f = luz * alfa * smoothstep(.5, .2, d); gl_FragColor = vec4(c * f, f); }`;

/** Prepara la nube en un <canvas>. Devuelve { forma(id), pinta(t, vista) } o null si no hay WebGL. */
export function crearNube(lienzo, n) {
  const gl = lienzo.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [tipo, codigo] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, FRAGMENTO]]) { const s = gl.createShader(tipo); gl.shaderSource(s, codigo); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
  gl.linkProgram(prog); gl.useProgram(prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  const suerte = Float32Array.from({ length: n * 3 }, random), listas = new Map, u = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(prog, k) });
  const atributo = (nombre, tam, datos) => { const b = gl.createBuffer(), l = gl.getAttribLocation(prog, nombre); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, tam, gl.FLOAT, false, 0, 0); const pon = v => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); }; pon(datos); return pon; };
  let de = Float32Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? 0 : (random() - .5) * 5), a = de, id = null, base = null, salto = 1, inicio = 0, avance = 1;
  const ponDe = atributo('a', 4, de), ponA = atributo('b', 4, a); atributo('s', 3, suerte);
  return {
    /** `cual`: el id de la herramienta. */
    forma(cual, quieta) {
      const f = { id: cual, piezas: FORMAS[cual] };
      if (f.id === id || !f.piezas) return;
      if (avance > 0) { const v = new Float32Array(n * 4); for (let i = 0; i < n; i++) { let k = Math.min(1, Math.max(0, avance * 1.7 - suerte[3 * i] * .7)); k = k * k * (3 - 2 * k); for (let j = 0; j < 4; j++) v[4 * i + j] = de[4 * i + j] + (a[4 * i + j] - de[4 * i + j]) * k; } de = v; }
      const raiz = f.id;
      if (!listas.has(raiz)) listas.set(raiz, nube(f.piezas(), n));
      salto = base === raiz ? 0 : 1; base = raiz; id = f.id;
      a = listas.get(raiz).v; ponDe(de); ponA(a); inicio = quieta ? -1e9 : performance.now(); avance = 0;
    },
    pinta(ahora, { x, y, escala, alfa, giro, inclina, dpr }) {
      avance = Math.min(1, (ahora - inicio) / 1150);
      gl.viewport(0, 0, lienzo.width, lienzo.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [k, v] of Object.entries({ m: avance, salto, t: ahora / 1000 % 3400, dpr, escala: escala * dpr, giro, inclina, alfa })) gl.uniform1f(u[k], v);
      gl.uniform2f(u.centro, x * dpr, y * dpr); gl.uniform2f(u.pantalla, lienzo.width, lienzo.height);
      gl.drawArrays(gl.POINTS, 0, n);
    },
  };
}

const RELIEVE = `#extension GL_OES_standard_derivatives : enable
precision highp float; uniform vec2 pantalla, corre; uniform float t, unidad;
float az(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(az(i), az(i + vec2(1, 0)), f.x), mix(az(i + vec2(0, 1)), az(i + vec2(1, 1)), f.x), f.y); }
float raya(float h, float ancho) { float d = abs(fract(h - .5) - .5) / fwidth(h); return 1. - smoothstep(ancho - .5, ancho + .7, d); }
void main() {
  vec2 q = gl_FragCoord.xy / unidad, p = q * 2.1 + corre; float h = ruido(p) * .68 + ruido(p * 2.1 + 7.) * .24 + ruido(p * 4.3 + t * .012) * .05;
  float menor = raya(h * 22., .55), maestra = raya(h * 4.4, .85);
  vec2 u = gl_FragCoord.xy / pantalla; float claro = smoothstep(.12, .75, h) * mix(.55, 1., smoothstep(.25, .6, u.x));
  vec3 c = vec3(.17, .5, .72) * (menor * .13 + maestra * .24) * claro + vec3(.02, .075, .115) * h * claro;
  vec2 g = abs(fract(q * 5. - .5) - .5) / 5. * unidad; float cruz = step(max(min(g.x, g.y) - .6, 0.), .0) * step(max(g.x, g.y), 5.);
  gl_FragColor = vec4(vec3(.018, .036, .058) + c + vec3(.3, .55, .7) * cruz * .3, 1.);
}`;
export function crearFondo(lienzo) {
  const gl = lienzo.getContext('webgl', { alpha: true, antialias: false });
  if (!gl?.getExtension('OES_standard_derivatives')) return null;
  const prog = gl.createProgram();
  for (const [tipo, codigo] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'], [gl.FRAGMENT_SHADER, RELIEVE]]) { const q = gl.createShader(tipo); gl.shaderSource(q, codigo); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(q)); gl.attachShader(prog, q); }
  gl.linkProgram(prog); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); gl.useProgram(prog); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const [pantalla, corre, t, unidad] = ['pantalla', 'corre', 't', 'unidad'].map(k => gl.getUniformLocation(prog, k));
  return (ahora, x, y) => { gl.viewport(0, 0, lienzo.width, lienzo.height); gl.uniform2f(pantalla, lienzo.width, lienzo.height); gl.uniform2f(corre, x, y); gl.uniform1f(t, ahora / 1000 % 5000); gl.uniform1f(unidad, Math.max(lienzo.width, lienzo.height) / 1.9); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}
