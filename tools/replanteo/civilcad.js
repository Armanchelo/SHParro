/*
 * Lector del reporte TXT "Estacado de puntos por radiación" de CivilCAD.
 * Renglón de estación: EST  Y X (a veces pegadas). Renglón de punto: PV  ángulo  distancia  Y X.
 */
import { angleDifference, azimuth, normalizeAngle, radiate } from "./radiation.js";

const POINT = /^\s*(\S+)\s+(\d+)\D+(\d+)\D+(\d+(?:\.\d+)?)"\s+([\d,]+(?:\.\d+)?)\s+(\S.*)$/;
const FURNITURE = /^[\s_]*$|ESTACADO DE PUNTOS|ANGULO HORZ|^\s*Y\s+X\s*$|^\s*([A-Z]:)?\\|P[aá]gina\s+\d+\s*$/i;

const decimals = text => (text.split(".")[1] ?? "").length;
const toNumber = text => Number(text.replace(/,/g, ""));

/** Separa "2,750,000.1234400,000.5678": los decimales son fijos y el último número dice cuántos. */
function splitCoordinates(text) {
  const digits = text.match(/\.(\d+)\s*$/)?.[1].length;
  if (!digits) return null;
  const match = text.match(new RegExp(`^\\s*(-?[\\d,]*\\d\\.\\d{${digits}})\\s*(-?[\\d,]*\\d\\.\\d{${digits}})\\s*$`));
  return match && { n: toNumber(match[1]), e: toNumber(match[2]), digits };
}

/**
 * Bytes del archivo (o texto pegado) → { points, stations, mismatches, conflicts, skipped }.
 * stations: { name, reference, useAzimuth, targets }; la referencia es el primer punto visado.
 * mismatches: ángulos o distancias que no salen de las coordenadas del propio reporte.
 * conflicts: nombres con coordenadas distintas. skipped: renglones que no se entendieron.
 */
export function readCivilcadReport(source) {
  const text = typeof source === "string" ? source : new TextDecoder("windows-1252").decode(source);
  if (!/ESTACADO DE PUNTOS POR RADIACI[OÓ]N/i.test(text)) {
    throw new Error("El archivo no es un reporte de estacado de puntos por radiación de CivilCAD.");
  }
  const points = new Map();
  const setups = [];
  const conflicts = new Set();
  const skipped = [];
  const addPoint = (name, { n, e }) => {
    const known = points.get(name);
    if (!known) points.set(name, { name, n, e });
    else if (known.n !== n || known.e !== e) conflicts.add(name);
    return { name, n, e };
  };

  for (const line of text.split(/[\r\n\f]+/)) {
    if (FURNITURE.test(line)) continue;
    const sight = line.match(POINT);
    const coordinates = splitCoordinates(sight ? sight[6] : line.replace(/^\s*\S+\s/, ""));
    if (!coordinates || (sight && !setups.length)) { skipped.push(line.trim()); continue; }
    if (!sight) {
      setups.push({ station: addPoint(line.trim().split(/\s/)[0], coordinates), sights: [] });
      continue;
    }
    const [, name, degrees, minutes, seconds, length] = sight;
    const reported = toNumber(length);
    setups.at(-1).sights.push({
      point: addPoint(name, coordinates),
      angle: normalizeAngle(Number(degrees) + minutes / 60 + seconds / 3600),
      distance: reported,
      // Lo que mueve el redondeo del propio reporte, en metros. En segundos daría falsas alarmas de cerca.
      tolerance: 10 ** -decimals(length) + 2 * 10 ** -coordinates.digits
        + reported * 10 ** -decimals(seconds) * Math.PI / 648000
    });
  }

  const stations = [];
  const mismatches = [];
  for (const { station, sights } of setups) {
    if (!sights.length) continue;
    const reference = sights[0].point;
    const lateral = (sight, angle) => Math.abs(angleDifference(sight.angle, angle)) * Math.PI / 180 * sight.distance;
    const direction = azimuth(station, reference);
    if (direction === null) throw new Error(`La estación ${station.name} y su referencia están en el mismo lugar.`);
    const useAzimuth = lateral(sights[0], 0) > sights[0].tolerance
      && lateral(sights[0], direction) <= sights[0].tolerance;
    radiate(station, reference, sights.map(sight => sight.point), { useAzimuth }).forEach((computed, i) => {
      const sight = sights[i];
      const wrongAngle = computed.angle !== null && lateral(sight, computed.angle) > sight.tolerance;
      if (wrongAngle || Math.abs(computed.distance - sight.distance) > sight.tolerance) {
        mismatches.push({
          station: station.name, point: sight.point.name,
          reported: { angle: sight.angle, distance: sight.distance },
          computed: { angle: computed.angle, distance: computed.distance }
        });
      }
    });
    stations.push({
      name: station.name, reference: reference.name, useAzimuth,
      targets: sights.slice(1).map(sight => sight.point.name)
    });
  }
  if (!stations.length) throw new Error("El reporte no trae ninguna estación con puntos.");
  return { points: [...points.values()], stations, mismatches, conflicts: [...conflicts], skipped };
}
