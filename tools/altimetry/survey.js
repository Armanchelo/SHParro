/*
 * El levantamiento, sin nada de pantalla: leer puntos con elevación, reconocer pares arriba/abajo
 * y señalar elevaciones raras. Las coordenadas medidas nunca se modifican.
 */
import { parseNumber } from "../../assets/js/core/format.js";
import { findColumns } from "../../assets/js/core/io.js";

export const PAIR_DISTANCE = 0.3; // m en planta
export const PAIR_HEIGHT = 0.05; // m de desnivel

const HEADERS = {
  z: ["elevacion", "cota", "altura", "elevation", "elev", "z"],
  n: ["norte", "northing", "north", "y", "n"],
  e: ["este", "easting", "east", "x", "e"],
  name: ["punto", "nombre", "name", "descripcion", "pv", "pt", "p", "id", "no", "num", "numero", "n"]
};

export const distance = (a, b) => Math.hypot(a.e - b.e, a.n - b.n);
export const looksUtm = (e, n) => e >= 100000 && e <= 900000 && n > 900000 && n < 10000000;

/** Propone columnas por encabezado; sin él, punto, este, norte, elevación, o norte antes si las UTM lo muestran. */
export function guessColumns(rows) {
  const named = findColumns(rows[0], HEADERS);
  if (named.n !== null && named.e !== null && named.z !== null) return named;
  const first = Math.max(0, ...rows.map(row => row.length)) === 3 ? 0 : 1;
  const swapped = rows.filter(row => looksUtm(parseNumber(row[first + 1]), parseNumber(row[first]))).length > rows.length / 2;
  return { name: first ? 0 : null, e: first + (swapped ? 1 : 0), n: first + (swapped ? 0 : 1), z: first + 2 };
}

/** Filas → { points: [{ id, name, e, n, z }], invalid }. Los nombres se pueden repetir: son descripciones. */
export function readSurvey(rows, columns = guessColumns(rows)) {
  const points = [], invalid = [];
  rows.forEach((row, index) => {
    if (row.every(cell => !cell)) return;
    const [e, n, z] = ["e", "n", "z"].map(key => parseNumber(row[columns[key]]));
    if (e === null || n === null || z === null) {
      const isHeader = index === 0 && e === null && n === null && z === null;
      if (!isHeader) invalid.push({ row: index + 1, text: row.join(" ") });
      return;
    }
    const id = points.length + 1;
    points.push({ id, name: (columns.name === null ? "" : String(row[columns.name] ?? "").trim()) || String(id), e, n, z });
  });
  return { points, invalid };
}

/** Pares [arriba, abajo] de ids: cercanos en planta y con desnivel. Cada punto va en un solo par, el más cerrado. */
export function findPairs(points) {
  const sorted = [...points].sort((a, b) => a.e - b.e);
  const candidates = [];
  sorted.forEach((a, i) => {
    for (let j = i + 1; j < sorted.length && sorted[j].e - a.e <= PAIR_DISTANCE; j++) {
      const b = sorted[j], gap = distance(a, b);
      if (gap <= PAIR_DISTANCE && Math.abs(a.z - b.z) >= PAIR_HEIGHT) candidates.push({ gap, pair: a.z > b.z ? [a.id, b.id] : [b.id, a.id] });
    }
  });
  const used = new Set();
  return candidates.sort((a, b) => a.gap - b.gap).map(({ pair }) => pair).filter(pair => {
    if (pair.some(id => used.has(id))) return false;
    pair.forEach(id => used.add(id));
    return true;
  });
}

/**
 * Ids cuya elevación queda fuera de la de sus 8 vecinos por más de 1 m y más de lo que varían entre ellos.
 * Se descartan el vecino más alto y el más bajo, por si también están mal.
 */
export function findOutliers(points) {
  if (points.length < 9) return [];
  const sorted = [...points].sort((a, b) => a.e - b.e);
  return sorted.filter((point, i) => {
    // Desde el punto hacia los dos lados en este, hasta que ya no pueda haber uno más cercano que el octavo.
    const found = [];
    const reach = other => {
      if (!other || (found.length === 8 && Math.abs(other.e - point.e) > found[7][0])) return false;
      const gap = distance(point, other);
      if (found.length < 8 || gap < found[7][0]) {
        found.push([gap, other.z]);
        found.sort((a, b) => a[0] - b[0]).splice(8);
      }
      return true;
    };
    for (let k = 1, left = true, right = true; left || right; k++) {
      left &&= reach(sorted[i - k]);
      right &&= reach(sorted[i + k]);
    }
    const near = found.map(([, z]) => z).sort((a, b) => a - b);
    const low = near[1], high = near[6];
    return Math.max(low - point.z, point.z - high) > Math.max(1, high - low);
  }).map(({ id }) => id).sort((a, b) => a - b);
}

export const createJob = () => ({ version: 1, name: "", points: [], pairs: [], excluded: [], reviewed: [], lines: [], dismissed: [], boundary: [], maxSide: null, interval: 0.25, zone: null, system: null });

/** Trabajo nuevo con estos puntos y sus pares reconocidos. */
export const jobFrom = (points, name = "") => ({ ...createJob(), name, points, pairs: findPairs(points) });

/** Agrega puntos con ids nuevos. Solo busca pares entre ellos: los que ya había no se tocan. */
export function addPoints(job, points) {
  const last = Math.max(0, ...job.points.map(({ id }) => id));
  const added = points.map((point, index) => ({ ...point, id: last + index + 1 }));
  job.points = [...job.points, ...added];
  job.pairs = [...job.pairs, ...findPairs(added)];
}

/** El punto por donde pasa una línea: el de arriba si es parte de un par. */
export function topOf(job, id) {
  const top = job.pairs.find(pair => pair.includes(id))?.[0] ?? id;
  return job.excluded.includes(top) ? id : top;
}

/** Elevaciones raras que siguen en la superficie y nadie ha dado por buenas. */
export function pendingOutliers(job) {
  const skip = new Set([...job.excluded, ...job.reviewed]);
  return findOutliers(job.points.filter(({ id }) => !job.excluded.includes(id))).filter(id => !skip.has(id));
}
