/*
 * Puntos + líneas de quiebre → triángulos (Delaunay restringida).
 *
 * Cada línea pasa por los puntos de arriba; la de abajo se arma con los pares. Si en planta el punto de
 * abajo quedó del otro lado, para la superficie se pone a MIN_FACE de la línea, con su elevación medida.
 */
import Delaunator from "./vendor/delaunator.js";
import Constrainautor from "./vendor/constrainautor.min.mjs";
import { orient2d } from "./vendor/orient2d.js";

export const MIN_FACE = 0.01; // m en planta entre arriba y abajo

const length = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const edgeKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const side = (a, b, p) => Math.sign(orient2d(a.x, a.y, b.x, b.y, p.x, p.y));
const boxesTouch = (a, b, c, d) => Math.max(a.x, b.x) >= Math.min(c.x, d.x) && Math.max(c.x, d.x) >= Math.min(a.x, b.x)
  && Math.max(a.y, b.y) >= Math.min(c.y, d.y) && Math.max(c.y, d.y) >= Math.min(a.y, b.y);
const crosses = (a, b, c, d) => boxesTouch(a, b, c, d) && side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Normales izquierdas de los tramos que llegan y salen del vértice k. */
function normalsAt(path, k, closed) {
  const at = i => path[closed ? (i + path.length) % path.length : i];
  return [[at(k - 1), path[k]], [path[k], at(k + 1)]].filter(([a, b]) => a && b && length(a, b) > 0)
    .map(([a, b]) => ({ x: -(b.y - a.y) / length(a, b), y: (b.x - a.x) / length(a, b) }));
}

/** Pone los puntos de abajo del mismo lado de la línea. Devuelve los que tuvo que mover. */
function settleBottoms(path, closed, bottoms, flip, placed) {
  const faces = path.map((top, k) => ({ top, bottom: bottoms.get(top), normals: normalsAt(path, k, closed) }))
    .filter(({ bottom, normals }) => bottom && normals.length);
  const reach = ({ top, bottom, normals }, sign) => Math.min(...normals.map(({ x, y }) => sign * ((bottom.x - top.x) * x + (bottom.y - top.y) * y)));
  const lean = face => reach(face, 1) - reach(face, -1);
  // Lado de la mayoría; en empate, el de mayor separación acumulada.
  const votes = faces.reduce((sum, face) => sum + Math.sign(lean(face)), 0) || faces.reduce((sum, face) => sum + lean(face), 0);
  const sign = (votes < 0 ? -1 : 1) * (flip ? -1 : 1);
  const moved = [];
  for (const face of faces) {
    const { top, bottom, normals } = face;
    if (placed.has(bottom)) continue;
    placed.add(bottom);
    if (reach(face, sign) >= MIN_FACE) continue;
    const [u, v = u] = normals;
    // Inglete: la misma separación a los dos tramos. El mínimo evita picos en vueltas muy cerradas.
    const scale = sign * MIN_FACE / Math.max(0.1, 1 + u.x * v.x + u.y * v.y);
    const from = { x: bottom.x, y: bottom.y };
    bottom.x = top.x + scale * (u.x + v.x);
    bottom.y = top.y + scale * (u.y + v.y);
    moved.push({ id: bottom.id, top: top.id, meters: length(from, bottom) });
  }
  return moved;
}

/** Tramos sin repetir, partidos donde pasan justo sobre otro punto. */
function splitSegments(segments, vertices) {
  const result = new Map();
  const sorted = [...vertices].sort((p, q) => p.x - q.x);
  for (const [a, b] of segments) {
    const east = Math.max(a.x, b.x), on = [];
    let from = 0;
    for (let to = sorted.length; from < to;) {
      const middle = (from + to) >> 1;
      if (sorted[middle].x < Math.min(a.x, b.x)) from = middle + 1; else to = middle;
    }
    for (let i = from; i < sorted.length && sorted[i].x <= east; i++) {
      const p = sorted[i];
      if (p !== a && p !== b && boxesTouch(a, b, p, p) && side(a, b, p) === 0) on.push(p);
    }
    on.sort((p, q) => length(a, p) - length(a, q));
    [a, ...on, b].forEach((p, i, stops) => {
      if (i && p !== stops[i - 1]) result.set(edgeKey(stops[i - 1].index, p.index), [stops[i - 1], p]);
    });
  }
  return [...result.values()];
}

function insidePolygon(ring, x, y) {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  });
  return inside;
}

/** Quita desde la orilla los triángulos cuyo lado exterior pasa de maxSide; nunca a través de una línea. */
function trimLongSides({ triangles, halfedges }, keep, vertices, fixed, maxSide) {
  const start = e => vertices[triangles[e]], end = e => vertices[triangles[e % 3 === 2 ? e - 2 : e + 1]];
  const open = e => halfedges[e] === -1 || !keep[Math.floor(halfedges[e] / 3)];
  const queue = [...triangles.keys()].filter(open);
  while (queue.length) {
    const e = queue.pop(), t = Math.floor(e / 3);
    if (!keep[t] || length(start(e), end(e)) <= maxSide || fixed.has(edgeKey(start(e).index, end(e).index))) continue;
    keep[t] = false;
    for (let side = 3 * t; side < 3 * t + 3; side++) if (halfedges[side] !== -1) queue.push(halfedges[side]);
  }
}

/**
 * job → { vertices: [{ id, e, n, z }], triangles: [[i, j, k]], breaks: [[i, j]], moved, crossings, merged }.
 * Con crossings no hay triángulos: donde dos líneas se cruzan habría dos elevaciones distintas.
 */
export function buildSurface({ points, pairs, excluded, lines, boundary, maxSide }) {
  const skip = new Set(excluded);
  const active = points.filter(({ id }) => !skip.has(id));
  const result = { vertices: [], triangles: [], breaks: [], moved: [], crossings: [], merged: [] };
  if (!active.length) return result;

  // Origen local: con UTM completas se pierde precisión en separaciones de 1 cm.
  const { e: e0, n: n0 } = active[0];
  const byId = new Map(active.map(({ id, e, n, z }) => [id, { id, x: e - e0, y: n - n0, z }]));
  const bottoms = new Map(pairs.filter(pair => pair.every(id => byId.has(id))).map(([top, bottom]) => [byId.get(top), byId.get(bottom)]));

  const placed = new Set();
  const segments = [];
  for (const line of lines) {
    const path = line.points.map(id => byId.get(id)).filter((p, i, all) => p && p !== all[i - 1]);
    if (path.length > 1 && path[0] === path.at(-1)) path.pop();
    const closed = line.points.length > 3 && line.points[0] === line.points.at(-1) && path.length > 2; // aunque se excluya el primero
    result.moved.push(...settleBottoms(path, closed, bottoms, line.flip, placed));
    const stops = closed ? [...path, path[0]] : path;
    stops.slice(1).forEach((b, i) => {
      const a = stops[i];
      segments.push([a, b]);
      // shortcut: donde un vértice no tiene par, la guarnición se cierra a cero en él; para otra altura haría falta teclearla.
      if (bottoms.has(a) || bottoms.has(b)) segments.push([bottoms.get(a) ?? a, bottoms.get(b) ?? b]);
    });
  }

  // Dos puntos en el mismo lugar: un TIN solo admite una elevación, se queda el primero.
  const seen = new Map();
  const vertices = [];
  for (const p of byId.values()) {
    const key = `${p.x},${p.y}`, same = seen.get(key);
    if (same) { p.index = same.index; result.merged.push([same.id, p.id]); continue; }
    p.index = vertices.length;
    seen.set(key, p);
    vertices.push(p);
  }
  const unique = p => vertices[p.index];
  const breaks = splitSegments(segments.map(([a, b]) => [unique(a), unique(b)]).filter(([a, b]) => a !== b), vertices);

  result.vertices = vertices.map(({ id, x, y, z }) => ({ id, e: x + e0, n: y + n0, z }));
  result.breaks = breaks.map(([a, b]) => [a.index, b.index]);
  // De oeste a este: cada tramo solo se compara con los que empiezan antes de que él termine.
  const west = ([a, b]) => Math.min(a.x, b.x);
  const sweep = [...breaks].sort((p, q) => west(p) - west(q));
  sweep.forEach(([a, b], i) => {
    for (let j = i + 1; j < sweep.length && west(sweep[j]) <= Math.max(a.x, b.x); j++) {
      const [c, d] = sweep[j];
      if (!crosses(a, b, c, d)) continue;
      const from = orient2d(c.x, c.y, d.x, d.y, a.x, a.y);
      const t = from / (from - orient2d(c.x, c.y, d.x, d.y, b.x, b.y));
      result.crossings.push({ e: a.x + t * (b.x - a.x) + e0, n: a.y + t * (b.y - a.y) + n0, first: [a.id, b.id], second: [c.id, d.id] });
    }
  });
  if (result.crossings.length || vertices.length < 3) return result;

  const mesh = new Delaunator(Float64Array.from(vertices.flatMap(({ x, y }) => [x, y])));
  if (!mesh.triangles.length) return result; // todos en una recta
  const constrain = new Constrainautor(mesh);
  breaks.forEach(([a, b]) => constrain.constrainOne(a.index, b.index));

  const fixed = new Set(breaks.map(([a, b]) => edgeKey(a.index, b.index)));
  const keep = Array(mesh.triangles.length / 3).fill(true);
  const ring = boundary.map(id => byId.get(id)).filter(Boolean).map(unique);
  if (ring.length >= 3) {
    // El límite cede ante las líneas de quiebre: donde las cruza no se fuerza, para no pedir que se corrija.
    const sides = splitSegments(ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).filter(([a, b]) => a !== b), vertices);
    const done = [...breaks];
    for (const [a, b] of sides) {
      if (done.some(([c, d]) => crosses(a, b, c, d))) continue;
      constrain.constrainOne(a.index, b.index);
      done.push([a, b]);
      fixed.add(edgeKey(a.index, b.index));
    }
  }
  const corners = t => [0, 1, 2].map(i => vertices[mesh.triangles[3 * t + i]]);
  if (ring.length >= 3) {
    keep.forEach((_, t) => {
      const [a, b, c] = corners(t);
      keep[t] = insidePolygon(ring, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3);
    });
  }
  if (maxSide) trimLongSides(mesh, keep, vertices, fixed, maxSide);
  result.triangles = keep.flatMap((kept, t) => (kept ? [corners(t).map(({ index }) => index)] : []));
  return result;
}
