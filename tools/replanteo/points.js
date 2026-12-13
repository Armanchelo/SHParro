/*
 * Texto de CSV o pegado → filas → puntos { name, n, e }, y avisos sobre ellos.
 */
import { normalizeText, parseNumber } from "../../assets/js/core/format.js";
import { parsePastedTable } from "../../assets/js/core/io.js";
import { distance } from "./radiation.js";

// En orden de preferencia: "N" sola puede ser número de punto, así que va al final.
const HEADERS = {
  n: ["norte", "northing", "north", "y", "n"],
  e: ["este", "easting", "east", "x", "e"],
  name: ["punto", "nombre", "name", "vertice", "pv", "pt", "p", "id", "no", "num", "numero", "n"]
};

/** Texto → filas. Separado por tabuladores, punto y coma, comas o, si no hay ninguno, espacios. */
export function splitTable(text) {
  const rows = parsePastedTable(text, { commaSeparated: true });
  return rows.every(row => row.length === 1) ? rows.map(([line]) => line.split(/\s+/)) : rows;
}

/** Propone qué columna es cada dato: por encabezado o, sin él, nombre, norte, este. */
export function guessColumns(rows) {
  const header = (rows[0] ?? []).map(cell => normalizeText(cell).split(/[^a-z0-9]+/));
  const used = new Set();
  const find = key => {
    for (const word of HEADERS[key]) {
      const index = header.findIndex((words, i) => !used.has(i) && words.includes(word));
      if (index >= 0) { used.add(index); return index; }
    }
    return null;
  };
  const n = find("n"), e = find("e");
  if (n !== null && e !== null) return { name: find("name"), n, e };
  const width = Math.max(0, ...rows.map(row => row.length));
  return width === 2 ? { name: null, n: 0, e: 1 } : { name: 0, n: 1, e: 2 };
}

/** Devuelve los puntos y las filas que no se pudieron leer (`row` cuenta desde 1). */
export function readPoints(rows, columns = guessColumns(rows)) {
  const points = [];
  const invalid = [];
  rows.forEach((row, index) => {
    if (row.every(cell => !cell)) return;
    const n = parseNumber(row[columns.n]);
    const e = parseNumber(row[columns.e]);
    if (n === null || e === null) {
      const isHeader = index === 0 && n === null && e === null && row[columns.n] && row[columns.e];
      if (!isHeader) invalid.push({ row: index + 1, text: row.join(" ") });
      return;
    }
    const name = columns.name === null ? "" : String(row[columns.name] ?? "").trim();
    points.push({ name: name || String(points.length + 1), n, e });
  });
  return { points, invalid };
}

const looksUtm = (n, e) => e >= 100000 && e <= 900000 && n > 900000 && n < 10000000;

/**
 * Nombres repetidos, pares encimados (a menos de `tolerance` metros) y, en UTM,
 * norte y este invertidos o puntos fuera de rango.
 */
export function checkPoints(points, { utm = false, tolerance = 0.01 } = {}) {
  const counts = new Map();
  points.forEach(({ name }) => {
    const key = normalizeText(name);
    counts.set(key, { name, total: (counts.get(key)?.total ?? 0) + 1 });
  });
  const overlaps = [];
  const sorted = [...points].sort((a, b) => a.e - b.e);
  sorted.forEach((point, i) => {
    for (let j = i + 1; j < sorted.length && sorted[j].e - point.e <= tolerance; j++) {
      if (distance(point, sorted[j]) <= tolerance) overlaps.push([point, sorted[j]]);
    }
  });
  const swapped = utm && points.length > 0
    && points.filter(({ n, e }) => looksUtm(e, n)).length > points.length / 2;
  return {
    duplicates: [...counts.values()].filter(({ total }) => total > 1).map(({ name }) => name),
    overlaps,
    swapped,
    outOfRange: utm && !swapped ? points.filter(({ n, e }) => !looksUtm(n, e)) : []
  };
}

const some = names => names.slice(0, 5).join(", ") + (names.length > 5 ? ` y ${names.length - 5} más` : "");

/** Los avisos de checkPoints en palabras. */
export function warningTexts({ duplicates, overlaps, swapped, outOfRange }) {
  return [
    swapped && "Norte y este parecen invertidos.",
    outOfRange.length && `No parecen coordenadas UTM: ${some(outOfRange.map(({ name }) => name))}.`,
    duplicates.length && `Nombres repetidos: ${some(duplicates)}.`,
    overlaps.length && `Puntos encimados (a menos de 1 cm): ${some(overlaps.map(([a, b]) => `${a.name} y ${b.name}`))}.`
  ].filter(Boolean);
}
