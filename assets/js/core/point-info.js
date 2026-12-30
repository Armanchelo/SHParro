/*
 * Lo que se puede saber de una posición sin consultar a nadie: formatos, zona UTM, convergencia,
 * factor de escala y cartas del INEGI. Pares [etiqueta, valor] para una lista .sp-kv--lines.
 */
import { ELLIPSOIDS, centralMeridian, geographicToUtm, gridFactors, formatDms, formatDmm } from "./geodesy.js";
import { fixed, formatNumber } from "./format.js";
import { sheetAt } from "./map-sheets.js";
import { inMexico } from "./sheet-grid.js";

const EDGE = 0.5; // grados al borde de la zona desde los que interesa la zona vecina

/** Zona al otro lado del borde más cercano, o null si el punto está lejos de los bordes. */
export function neighborZone(longitude, zone) {
  const offset = longitude - centralMeridian(zone);
  if (Math.abs(offset) < 3 - EDGE) return null;
  return (zone - 1 + Math.sign(offset) + 60) % 60 + 1;
}

/** Claves de las cartas que contienen el punto; vacío fuera de México. */
export const sheetKeys = (latitude, longitude) => inMexico(latitude, longitude)
  ? { "250k": sheetAt(latitude, longitude, "250k"), "50k": sheetAt(latitude, longitude, "50k"), "10k": sheetAt(latitude, longitude) }
  : {};

const utmRow = ({ easting, northing, south }, zone, note = "") =>
  [`UTM ${zone}${south ? "S" : "N"}${note}`, `E ${formatNumber(easting, 3, 3)}\nN ${formatNumber(northing, 3, 3)}`];

/** approximate: NAD27, cuyas coordenadas caen hasta unos 200 m de su lugar en el marco de las cartas. */
export function pointFacts(latitude, longitude, zone, { ellipsoid = ELLIPSOIDS.grs80, approximate = false } = {}) {
  const { k, convergence } = gridFactors(latitude, longitude, zone, { ellipsoid });
  const neighbor = neighborZone(longitude, zone);
  const sheets = sheetKeys(latitude, longitude);
  const near = approximate ? " (aprox.)" : "";
  return [
    ["Grados decimales", `${fixed(latitude, 8)}\n${fixed(longitude, 8)}`],
    ["Grados, minutos, segundos", `${formatDms(latitude, 4)}\n${formatDms(longitude, 4)}`],
    ["Grados, minutos decimales", `${formatDmm(latitude)}\n${formatDmm(longitude)}`],
    utmRow(geographicToUtm(latitude, longitude, zone, { ellipsoid }), zone),
    ...(neighbor ? [utmRow(geographicToUtm(latitude, longitude, neighbor, { ellipsoid }), neighbor, " (zona vecina)")] : []),
    ["Factor de escala k", `${fixed(k, 8)} (${formatNumber((k - 1) * 1e6, 0)} ppm)`],
    ["Convergencia", formatDms(convergence, 2)],
    ...(sheets["250k"] ? [[`Carta 1:250,000${near}`, sheets["250k"]], [`Carta 1:50,000${near}`, sheets["50k"]], [`Carta 1:10,000${near}`, sheets["10k"]]] : [])
  ];
}
