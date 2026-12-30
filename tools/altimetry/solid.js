/*
 * La superficie como sólido cerrado y su vista 3D en WebGL, sin librerías: es una malla y unas líneas.
 * La exageración vertical se aplica al dibujar; los datos conservan sus metros.
 */
const BASE = 0.25; // grosor bajo el punto más bajo, como parte del desnivel
const EXAGGERATIONS = [1, 2, 3, 5, 10, 15, 20, 30, 50, 100];
const RELIEF = 0.12; // al inicio, el desnivel se exagera hasta parecer esta parte del ancho
const HALF_VIEW = Math.tan(20 * Math.PI / 180);
const START = { heading: 0, pitch: 40 * Math.PI / 180 }; // mirando al norte
const TOP = Math.PI / 2;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * → { positions, normals, topCount, edges, center, size } o null sin triángulos. Metros desde center.
 * positions trae tres vértices por cara: primero las de arriba (topCount vértices), luego costados y base.
 */
export function solidMesh({ vertices, triangles }) {
  if (!triangles.length) return null;
  const used = [...new Set(triangles.flat())].map(i => vertices[i]);
  const range = key => used.reduce(([low, high], point) => [Math.min(low, point[key]), Math.max(high, point[key])], [Infinity, -Infinity]);
  const [e, n, z] = ["e", "n", "z"].map(range);
  const center = { e: (e[0] + e[1]) / 2, n: (n[0] + n[1]) / 2, z: (z[0] + z[1]) / 2 };
  const size = { across: Math.hypot(e[1] - e[0], n[1] - n[0]), relief: z[1] - z[0] };
  const floor = z[0] - center.z - (size.relief * BASE || size.across * 0.02);
  const at = i => [vertices[i].e - center.e, vertices[i].n - center.n, vertices[i].z - center.z];
  const under = i => [...at(i).slice(0, 2), floor];

  const positions = [], normals = [];
  const face = (a, b, c) => {
    const [u, v] = [b, c].map(p => p.map((value, k) => value - a[k]));
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...normal) || 1;
    for (const p of [a, b, c]) { positions.push(...p); normals.push(...normal.map(value => value / length)); }
  };
  // Todas en sentido contrario al reloj vistas desde arriba, para que las normales salgan del sólido.
  const faces = triangles.map(([i, j, k]) => {
    const [a, b, c] = [i, j, k].map(at);
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0 ? [i, k, j] : [i, j, k];
  });
  for (const ids of faces) face(...ids.map(at));
  const topCount = positions.length / 3;
  const sides = new Map(faces.flatMap(ids => ids.map((i, k) => [`${i}_${ids[(k + 1) % 3]}`, [i, ids[(k + 1) % 3]]])));
  for (const [i, j] of sides.values()) {
    if (sides.has(`${j}_${i}`)) continue; // lado compartido: no es orilla
    face(under(i), under(j), at(j));
    face(under(i), at(j), at(i));
  }
  for (const [i, j, k] of faces) face(under(i), under(k), under(j));
  const edges = [...sides.values()].filter(([i, j]) => i < j || !sides.has(`${j}_${i}`));
  return { positions, normals, topCount, edges: edges.flatMap(([i, j]) => [...at(i), ...at(j)]), center, size };
}

/** Distancia a lo largo de ray desde eye hasta la primera cara, o null. faces: seis números por vértice (posición y normal). */
export function firstHit(faces, lift, eye, ray) {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let nearest = null;
  for (let i = 0; i < faces.length; i += 18) {
    const [a, b, c] = [i, i + 6, i + 12].map(k => [faces[k], faces[k + 1], faces[k + 2] * lift]);
    const u = b.map((value, k) => value - a[k]), v = c.map((value, k) => value - a[k]), from = eye.map((value, k) => value - a[k]);
    const p = cross(ray, v), size = dot(u, p);
    if (Math.abs(size) < 1e-12) continue;
    const q = cross(from, u), s = dot(from, p) / size, t = dot(ray, q) / size;
    const away = dot(v, q) / size;
    if (s >= 0 && t >= 0 && s + t <= 1 && away > 0 && (nearest === null || away < nearest)) nearest = away;
  }
  return nearest;
}

/** La exageración con la que se distingue el relieve sin deformarlo de más. */
export function startingExaggeration({ across, relief }) {
  const wanted = relief ? across * RELIEF / relief : 1;
  return EXAGGERATIONS.findLast(value => value <= wanted) ?? 1;
}
export { EXAGGERATIONS };

const FACES = [`#version 300 es
  in vec3 position; in vec3 normal;
  uniform mat4 camera; uniform vec3 target; uniform float lift;
  out float light;
  void main() {
    vec3 n = normalize(vec3(normal.xy * lift, normal.z));
    light = 0.62 + 0.42 * max(dot(n, normalize(vec3(-0.5, 0.45, 0.74))), 0.0);
    gl_Position = camera * vec4((position - target) * vec3(1.0, 1.0, lift), 1.0);
  }`, `#version 300 es
  precision mediump float;
  in float light; uniform vec3 color; out vec4 pixel;
  void main() { pixel = vec4(min(color * light, 1.0), 1.0); }`];
// Cada tramo es un rectángulo de ancho fijo en pantalla: las líneas de WebGL solo miden un pixel.
const LINES = [`#version 300 es
  in vec3 from; in vec3 to;
  uniform mat4 camera; uniform vec3 target; uniform float lift; uniform vec2 screen; uniform float width; uniform float near;
  void main() {
    vec3 scale = vec3(1.0, 1.0, lift);
    vec4 a = camera * vec4((from - target) * scale, 1.0), b = camera * vec4((to - target) * scale, 1.0);
    if (max(a.w, b.w) <= near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (a.w < near) a = mix(a, b, (near - a.w) / (b.w - a.w)); // la parte detrás de la cámara no se puede proyectar
    if (b.w < near) b = mix(b, a, (near - b.w) / (a.w - b.w));
    vec2 along = (b.xy / b.w - a.xy / a.w) * screen;
    along = length(along) > 0.0 ? normalize(along) : vec2(1.0, 0.0);
    vec4 point = gl_VertexID < 2 ? a : b;
    point.xy += vec2(-along.y, along.x) * (gl_VertexID % 2 == 0 ? 1.0 : -1.0) * width / screen * point.w;
    gl_Position = point;
  }`, `#version 300 es
  precision mediump float;
  uniform vec3 color; out vec4 pixel;
  void main() { pixel = vec4(color, 1.0); }`];

function compile(gl, sources) {
  const program = gl.createProgram();
  sources.forEach((source, i) => {
    const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

/** null si el navegador no tiene WebGL 2. onTurn(rumbo en radianes): para girar el norte. */
export function createSolidView(canvas, { onTurn }) {
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) return null;
  let programs, buffers, data = null, layers = {}, lift = 1, frame = 0;
  let camera = { ...START, distance: 1, target: [0, 0, 0] }, farthest = 1, framed = null; // framed: encuadre que nadie ha movido

  const segments = lines => lines.flatMap(points => points.slice(1).flatMap((point, i) => [...points[i], ...point]));

  function upload() {
    programs = { faces: compile(gl, FACES), lines: compile(gl, LINES) };
    buffers = {};
    for (const [name, values] of Object.entries(data?.arrays ?? {})) {
      buffers[name] = { buffer: gl.createBuffer(), count: values.length / 6 };
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name].buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
    }
  }
  function release() {
    for (const { buffer } of Object.values(buffers ?? {})) gl.deleteBuffer(buffer);
    for (const program of Object.values(programs ?? {})) gl.deleteProgram(program);
  }

  /** Ejes de la cámara: derecha, arriba y hacia el fondo. */
  function axes({ heading, pitch } = camera) {
    const [sh, ch, sp, cp] = [Math.sin(heading), Math.cos(heading), Math.sin(pitch), Math.cos(pitch)];
    return [[ch, -sh, 0], [sh * sp, ch * sp, cp], [sh * cp, ch * cp, -sp]];
  }

  function draw() {
    frame = 0;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!data || !width || !height || gl.isContextLost()) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const [right, up, ahead] = axes(), { distance, target } = camera;
    const radius = data.size.across + (data.size.relief * 2 + data.size.across * 0.02) * lift + Math.hypot(target[0], target[1], target[2] * lift);
    const near = Math.max(distance - radius, distance * 0.02), far = distance + radius;
    const [fx, fy] = [height / width / HALF_VIEW, 1 / HALF_VIEW], p = (far + near) / (far - near), q = -2 * far * near / (far - near);
    const matrix = [0, 1, 2].flatMap(k => [right[k] * fx, up[k] * fy, ahead[k] * p, ahead[k]]).concat(0, 0, distance * p + q, distance);

    const style = getComputedStyle(canvas);
    const color = token => { const hex = parseInt(style.getPropertyValue(token).trim().slice(1), 16); return [hex >> 16, hex >> 8 & 255, hex & 255].map(value => value / 255); };
    const use = program => {
      gl.useProgram(program);
      const uniform = name => gl.getUniformLocation(program, name);
      gl.uniformMatrix4fv(uniform("camera"), false, matrix);
      gl.uniform3fv(uniform("target"), target);
      gl.uniform1f(uniform("lift"), lift);
      return uniform;
    };
    const attribute = (program, name, offset, divisor) => {
      const place = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 24, offset);
      gl.vertexAttribDivisor(place, divisor);
    };

    gl.enable(gl.POLYGON_OFFSET_FILL); // las caras, apenas detrás de las líneas que van sobre ellas
    gl.polygonOffset(1.5, 4);
    let uniform = use(programs.faces);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.faces.buffer);
    attribute(programs.faces, "position", 0, 0);
    attribute(programs.faces, "normal", 12, 0);
    const terrain = color("--terrain");
    gl.uniform3fv(uniform("color"), terrain);
    gl.drawArrays(gl.TRIANGLES, 0, data.topCount);
    gl.uniform3fv(uniform("color"), terrain.map(value => value * 0.8));
    gl.drawArrays(gl.TRIANGLES, data.topCount, buffers.faces.count - data.topCount);

    gl.disable(gl.POLYGON_OFFSET_FILL);
    uniform = use(programs.lines);
    gl.uniform2f(uniform("screen"), w, h);
    gl.uniform1f(uniform("near"), near);
    const lines = (name, token, thickness) => {
      if (!buffers[name].count) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[name].buffer);
      attribute(programs.lines, "from", 0, 1);
      attribute(programs.lines, "to", 12, 1);
      gl.uniform3fv(uniform("color"), color(token));
      gl.uniform1f(uniform("width"), thickness * ratio);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, buffers[name].count);
    };
    if (layers.triangles) lines("edges", "--text-3", 0.7);
    if (layers.contours) { lines("thin", "--contour", 1.2); lines("thick", "--contour", 2.4); }
    if (layers.breaks) lines("breaks", "--accent", 2.2);
    onTurn(camera.heading);
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw); };

  /** Encuadra todo el sólido con el giro indicado. top: px de arriba que tapan los controles. */
  function fit(pose = START, top = 0) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!data || !width || !height) return;
    camera = { ...pose, distance: 1, target: [0, 0, 0] };
    const [right, up, ahead] = axes();
    const [tx, ty] = [HALF_VIEW * width / height * 0.92, HALF_VIEW * (1 - top / height) * 0.9];
    const { faces } = data.arrays, points = [];
    for (let i = 0; i < faces.length; i += 6) {
      const point = [faces[i], faces[i + 1], faces[i + 2] * lift];
      points.push([dot(point, right), dot(point, up), dot(point, ahead)]);
    }
    // Lo cercano se ve más grande, así que el centro en pantalla no es el del terreno: se corrige y se vuelve a medir.
    let cx = 0, cy = 0;
    for (let pass = 0; pass < 6; pass++) {
      camera.distance = points.reduce((most, [x, y, z]) => Math.max(most, Math.abs(x - cx) / tx - z, Math.abs(y - cy) / ty - z), 1e-3);
      const middle = k => {
        const [low, high] = points.reduce(([a, b], point) => { const at = (point[k] - [cx, cy][k]) / (camera.distance + point[2]); return [Math.min(a, at), Math.max(b, at)]; }, [Infinity, -Infinity]);
        return (low + high) / 2 * camera.distance;
      };
      const [dx, dy] = [middle(0), middle(1)];
      cx += dx;
      cy += dy;
    }
    cy += top / height * HALF_VIEW * camera.distance; // el centro libre queda más abajo que el de la ventana
    camera.target = [0, 1, 2].map(k => (right[k] * cx + up[k] * cy) / (k === 2 ? lift : 1));
    farthest = camera.distance * 4;
    framed = [pose, top];
    redraw();
  }

  /** Lleva el centro de giro a la profundidad del terreno bajo x, y (px de la ventana), sin cambiar lo que se ve. */
  function focus(x, y) {
    if (!data) return;
    const box = canvas.getBoundingClientRect(), [right, up, ahead] = axes(), { distance, target } = camera;
    const unit = 2 * HALF_VIEW / box.height;
    const across = x === undefined ? 0 : (x - box.left - box.width / 2) * unit, above = x === undefined ? 0 : (box.top + box.height / 2 - y) * unit;
    const eye = ahead.map((value, k) => target[k] * (k === 2 ? lift : 1) - value * distance);
    const depth = firstHit(data.arrays.faces, lift, eye, ahead.map((value, k) => value + right[k] * across + up[k] * above));
    if (depth === null) return;
    camera.distance = Math.max(farthest / 2000, depth);
    camera.target = eye.map((value, k) => (value + ahead[k] * camera.distance) / (k === 2 ? lift : 1));
  }

  function turn(dx, dy) {
    framed = null;
    camera.heading += dx * 0.008; // lo cercano sigue al cursor
    camera.pitch = Math.max(0.03, Math.min(TOP, camera.pitch + dy * 0.008));
    redraw();
  }
  /** Arrastra el sólido dx, dy px hacia la derecha y hacia abajo. */
  function move(dx, dy) {
    framed = null;
    const unit = 2 * camera.distance * HALF_VIEW / canvas.clientHeight, [right, up] = axes();
    camera.target = camera.target.map((value, k) => value + (up[k] * dy - right[k] * dx) * unit / (k === 2 ? lift : 1));
    redraw();
  }
  /** Acerca hacia x, y (px de la ventana) o, sin ellos, hacia el centro. */
  function zoom(factor, x, y) {
    focus(x, y);
    const before = camera.distance;
    camera.distance = Math.max(farthest / 2000, Math.min(farthest, before / factor));
    const box = canvas.getBoundingClientRect(), grown = before / camera.distance - 1;
    if (x === undefined) move(0, 0);
    else move((box.left + box.width / 2 - x) * grown, (box.top + box.height / 2 - y) * grown);
  }

  /* Un dedo o el botón izquierdo giran; dos dedos, el botón derecho o Mayús desplazan. */
  const pointers = new Map();
  const spread = () => { const [a, b] = [...pointers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) }; };
  canvas.addEventListener("pointerdown", event => { focus(event.clientX, event.clientY); canvas.setPointerCapture(event.pointerId); pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); });
  canvas.addEventListener("pointermove", event => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? spread() : null;
    const dx = event.clientX - last.x, dy = event.clientY - last.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (before) {
      const after = spread();
      move(after.x - before.x, after.y - before.y);
      if (before.gap && after.gap) zoom(after.gap / before.gap, after.x, after.y);
    } else if (pointers.size === 1) {
      if (event.shiftKey || event.buttons & 6) move(dx, dy);
      else turn(dx, event.pointerType === "touch" ? -dy : dy); // con el dedo, subir muestra más desde arriba
    }
  });
  for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, event => pointers.delete(event.pointerId));
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  canvas.addEventListener("wheel", event => { event.preventDefault(); zoom(Math.exp(-Math.max(-240, Math.min(240, event.deltaY)) / 400), event.clientX, event.clientY); }, { passive: false });
  canvas.addEventListener("keydown", event => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (step) focus();
    if (step) (event.shiftKey ? move : turn)(step[0] * 24, step[1] * 24);
    else if (event.key === "+") zoom(1.25);
    else if (event.key === "-") zoom(1 / 1.25);
    else return;
    event.preventDefault();
  });

  canvas.addEventListener("webglcontextlost", event => event.preventDefault()); // el teléfono lo quita al cambiar de app
  canvas.addEventListener("webglcontextrestored", () => { upload(); redraw(); });
  new ResizeObserver(() => { if (framed) fit(...framed); else redraw(); }).observe(canvas);
  new MutationObserver(redraw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  return {
    fit, move, zoom, redraw,
    get size() { return data.size; },
    /** contours: null si no hay. Conserva el punto de vista. */
    load(surface, contours) {
      const mesh = solidMesh(surface), { center } = mesh;
      const at = ({ e, n, z }) => [e - center.e, n - center.n, z - center.z];
      const curves = thick => segments((contours ?? []).filter(({ index }) => index === thick)
        .map(({ level, closed, points }) => (closed ? [...points, points[0]] : points).map(({ e, n }) => at({ e, n, z: level }))));
      const faces = [];
      for (let i = 0; i < mesh.positions.length; i += 3) faces.push(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2], mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
      const inside = new Set(surface.triangles.flat());
      // Las coordenadas van desde el centro del sólido, y ese centro cambia al editar.
      if (data) camera.target = ["e", "n", "z"].map((key, k) => camera.target[k] + data.center[key] - center[key]);
      data = {
        center, size: mesh.size, topCount: mesh.topCount,
        arrays: {
          faces, edges: mesh.edges, thin: curves(false), thick: curves(true),
          breaks: surface.breaks.filter(pair => pair.every(i => inside.has(i))).flatMap(pair => pair.flatMap(i => at(surface.vertices[i])))
        }
      };
      release();
      upload();
      if (framed) fit(...framed); else redraw();
    },
    show(next) { layers = next; redraw(); },
    setLift(value) { lift = value; if (framed) fit(...framed); else redraw(); }
  };
}
