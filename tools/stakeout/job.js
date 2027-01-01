/*
 * El trabajo de replanteo: datos planos (se guardan como JSON) y operaciones sobre ellos, sin interfaz.
 * Los puntos se enlazan por `id`; el nombre se puede repetir y cambiar.
 */
import { DATUMS } from "../../assets/js/core/geodesy.js";
import { azimuth, angleDifference, distance, radiate, scaleFactors } from "./radiation.js";

/** zone null = coordenadas locales. excluded: puntos que no se marcan desde esa base. */
export function createJob() {
  return {
    version: 1, name: "", zone: null, datum: null,
    points: [], lines: [], bases: [{ station: null, reference: null, useAzimuth: false, excluded: [] }],
    active: 0, correct: false, height: null, order: "angle", nextId: 1
  };
}

export const systemLabel = ({ zone, datum }) => (zone ? `UTM zona ${zone} · ${DATUMS[datum].name}` : "Coordenadas locales");
export const findPoint = (job, id) => job.points.find(point => point.id === id) ?? null;
export const activeBase = job => job.bases[job.active];

/** Siguiente número libre, sin chocar con nombres como "12". */
export function nextName(job) {
  return String(1 + job.points.reduce((max, { name }) => (/^\d{1,9}$/.test(name) ? Math.max(max, Number(name)) : max), 0));
}

/** from: la variable de donde salió y las coordenadas que tenía, para avisar si cambian. */
export function addPoint(job, { n, e, name, measured = false, from = null }) {
  const point = { id: job.nextId++, name: name || nextName(job), n, e, ...(measured && { measured: true }), ...(from && { from }) };
  job.points.push(point);
  return point;
}

export function removePoint(job, id) {
  job.points = job.points.filter(point => point.id !== id);
  job.lines = job.lines.filter(({ a, b }) => a !== id && b !== id);
  job.bases.forEach(base => {
    if (base.station === id) base.station = null;
    if (base.reference === id) base.reference = null;
    base.excluded = base.excluded.filter(other => other !== id);
  });
}

export function connect(job, a, b) {
  if (a === b || job.lines.some(line => (line.a === a && line.b === b) || (line.a === b && line.b === a))) return;
  job.lines.push({ id: job.nextId++, a, b });
}

export function addBase(job) {
  job.bases.push({ station: null, reference: null, useAzimuth: false, excluded: [] });
  job.active = job.bases.length - 1;
}

export function removeBase(job, index) {
  job.bases.splice(index, 1);
  if (!job.bases.length) addBase(job);
  job.active = Math.min(job.active, job.bases.length - 1);
}

/** Deja en la base solo los puntos que no se marcan desde ninguna otra. */
export function keepUnassigned(job, index) {
  const others = job.bases.filter((base, i) => i !== index && base.station !== null && base.reference !== null);
  job.bases[index].excluded = job.points
    .filter(({ id }) => others.some(base => !base.excluded.includes(id) || id === base.station))
    .map(({ id }) => id);
}

/**
 * Agrega puntos leídos. Uno con el mismo nombre y las mismas coordenadas no se duplica.
 * stations: las de readCivilcadReport; se agregan como bases. Devuelve cuántos puntos eran nuevos.
 */
export function importPoints(job, points, stations = []) {
  const known = new Map(job.points.map(point => [`${point.name}|${point.n}|${point.e}`, point.id]));
  const byName = new Map();
  let added = 0;
  points.forEach(point => {
    const key = `${point.name}|${point.n}|${point.e}`;
    if (!known.has(key)) { known.set(key, addPoint(job, point).id); added++; }
    if (!byName.has(point.name)) byName.set(point.name, known.get(key));
  });
  if (stations.length) {
    job.bases = job.bases.filter(base => base.station !== null || base.reference !== null);
    job.active = job.bases.length;
    stations.forEach(station => {
      const targets = new Set(station.targets.map(name => byName.get(name)));
      job.bases.push({
        station: byName.get(station.name), reference: byName.get(station.reference), useAzimuth: station.useAzimuth,
        excluded: job.points.map(({ id }) => id).filter(id => !targets.has(id))
      });
    });
  }
  return added;
}

/** Quita puntos, líneas y bases, pero conserva nombre y sistema. Los ids no se reutilizan. */
export function clearPoints(job) {
  Object.assign(job, { points: [], lines: [], bases: [], active: 0 });
  addBase(job);
}

/** Factores en la estación de la base, o null si no hay zona, altura o un este razonable. */
export function baseFactors(job, base) {
  const station = findPoint(job, base.station);
  if (!station || !job.zone || job.height === null) return null;
  try {
    return scaleFactors(station, { zone: job.zone, height: job.height, ellipsoid: DATUMS[job.datum].ellipsoid });
  } catch {
    return null;
  }
}

/**
 * Tabla de radiación de una base, con la referencia en el primer renglón; null si la base no está completa.
 * ground dice si las distancias quedaron corregidas a terreno. tape: distancia al renglón anterior.
 */
export function baseTable(job, base) {
  const station = findPoint(job, base.station);
  const reference = findPoint(job, base.reference);
  if (!station || !reference || azimuth(station, reference) === null) return null;
  const factors = baseFactors(job, base);
  const ground = job.correct && factors !== null;
  const options = { useAzimuth: base.useAzimuth, factor: ground ? factors.C : 1 };
  const excluded = new Set(base.excluded);
  const targets = job.points.filter(point => point !== station && point !== reference && !excluded.has(point.id));
  const byName = (a, b) => a.point.name.localeCompare(b.point.name, "es", { numeric: true });
  const rows = radiate(station, reference, targets, options)
    .sort(job.order === "name" ? byName : (a, b) => (a.angle ?? -1) - (b.angle ?? -1) || byName(a, b));
  rows.unshift({ ...radiate(station, reference, [reference], options)[0], isReference: true });
  rows.forEach((row, i) => { row.tape = i ? distance(rows[i - 1].point, row.point) / options.factor : null; });
  return { station, reference, factors, ground, factor: options.factor, rows };
}

/** Punto de la recta a-b más cercano a p; t = 0 en a y 1 en b. */
function project(a, b, p) {
  const n = b.n - a.n, e = b.e - a.e;
  const t = ((p.n - a.n) * n + (p.e - a.e) * e) / (n * n + e * e || 1);
  return { n: a.n + t * n, e: a.e + t * e, t };
}

/** Línea a menos de `tolerance` metros, con el punto más cercano sobre ella. */
export function lineNear(job, cursor, tolerance, skipId = null) {
  let best = null;
  for (const line of job.lines) {
    if (line.a === skipId || line.b === skipId) continue;
    const foot = project(findPoint(job, line.a), findPoint(job, line.b), cursor);
    const gap = distance(cursor, foot);
    if (foot.t >= 0 && foot.t <= 1 && gap <= tolerance && gap < (best?.gap ?? Infinity)) best = { line, n: foot.n, e: foot.e, gap };
  }
  return best;
}

export function pointNear(job, cursor, tolerance, skipId = null) {
  let best = null, gap = tolerance;
  for (const point of job.points) {
    const d = distance(cursor, point);
    if (point.id !== skipId && d <= gap) { best = point; gap = d; }
  }
  return best;
}

/**
 * Dónde cae el cursor: en un punto, en ángulo recto desde `from`, en una línea o libre.
 * El ángulo recto va respecto a las líneas que llegan a `from`; si no tiene, respecto al norte.
 * moving: punto que se está moviendo; no se pega a otros puntos para no encimarlos.
 */
export function snap(job, cursor, tolerance, { from = null, ortho = false, moving = null } = {}) {
  const point = moving === null ? pointNear(job, cursor, tolerance) : null;
  if (point) return { kind: "point", id: point.id, n: point.n, e: point.e };
  if (ortho && from) {
    const direction = azimuth(from, cursor);
    if (direction === null) return { kind: "free", ...cursor };
    const axes = job.lines.filter(({ a, b }) => a === from.id || b === from.id)
      .map(({ a, b }) => azimuth(findPoint(job, a), findPoint(job, b))).filter(value => value !== null);
    const turns = (axes.length ? axes : [0]).map(axis => {
      const offset = angleDifference(direction, axis);
      return Math.round(offset / 90) * 90 - offset;
    });
    const turn = turns.reduce((best, value) => (Math.abs(value) < Math.abs(best) ? value : best));
    const angle = (direction + turn) * Math.PI / 180;
    const length = distance(from, cursor) * Math.cos(turn * Math.PI / 180);
    return { kind: "ortho", n: from.n + length * Math.cos(angle), e: from.e + length * Math.sin(angle) };
  }
  const line = lineNear(job, cursor, tolerance, moving);
  return line ? { kind: "line", n: line.n, e: line.e } : { kind: "free", n: cursor.n, e: cursor.e };
}
