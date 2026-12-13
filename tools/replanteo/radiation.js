/*
 * Cálculo de replanteo por radiación. Puntos: { name, n, e } en metros.
 * Ángulos en grados decimales, en sentido de las manecillas.
 * `factor` es C = k·F de la estación: terreno = coordenadas / C. Con 1 no se corrige.
 */
import { ELLIPSOIDS, utmToGeographic } from "../../assets/js/core/geodesy.js";

const K0 = 0.9996;
const DEG = Math.PI / 180;

/** Lleva un ángulo a [0, 360). */
export function normalizeAngle(angle) {
  const value = ((angle % 360) + 360) % 360;
  return value === 360 ? 0 : value; // un negativo diminuto redondea a 360
}

/** Diferencia con signo entre dos ángulos, en [-180, 180). */
export function angleDifference(a, b) {
  return normalizeAngle(a - b + 180) - 180;
}

export function distance(from, to) {
  return Math.hypot(to.n - from.n, to.e - from.e);
}

/** Azimut desde el norte; null si los puntos coinciden. */
export function azimuth(from, to) {
  if (from.n === to.n && from.e === to.e) return null;
  return normalizeAngle(Math.atan2(to.e - from.e, to.n - from.n) / DEG);
}

/** 252.18872 → 252° 11' 19.40". Redondea antes de separar: nunca da 60" ni 360°. */
export function formatAngle(angle, digits = 0) {
  const scale = 10 ** digits;
  const units = Math.round(normalizeAngle(angle) * 3600 * scale) % (1296000 * scale);
  const minutes = Math.floor(units / (60 * scale));
  const pad = value => String(value).padStart(2, "0");
  const seconds = ((units % (60 * scale)) / scale).toFixed(digits).padStart(digits ? digits + 3 : 2, "0");
  return `${Math.floor(minutes / 60)}° ${pad(minutes % 60)}' ${seconds}"`;
}

/**
 * Lee un ángulo tecleado: "252 11 19.4", "252°11'19.4\"", "252 11.32" o grados decimales "252.1887".
 * NaN si no se entiende o si minutos o segundos pasan de 60.
 */
export function readAngle(text) {
  const parts = String(text ?? "").trim().replace(/,/g, ".").split(/[\s°º'′"″]+/).filter(Boolean);
  if (!parts.length || parts.length > 3 || parts.some(part => !/^\d+(\.\d+)?$/.test(part))) return NaN;
  const [degrees, minutes = 0, seconds = 0] = parts.map(Number);
  if (minutes >= 60 || seconds >= 60 || degrees > 360) return NaN;
  return normalizeAngle(degrees + minutes / 60 + seconds / 3600);
}

function baseAzimuth(station, reference) {
  const value = azimuth(station, reference);
  if (value === null) throw new Error("La estación y la referencia están en el mismo lugar.");
  return value;
}

/**
 * Ángulo a la derecha y distancia horizontal de la estación a cada punto.
 * useAzimuth: la referencia se visa en su azimut, no en 0°00'00".
 * beyondReference marca los puntos más lejanos que la referencia.
 */
export function radiate(station, reference, points, { useAzimuth = false, factor = 1 } = {}) {
  const origin = useAzimuth ? 0 : baseAzimuth(station, reference);
  const referenceDistance = distance(station, reference);
  return points.map(point => {
    const direction = azimuth(station, point);
    const plane = distance(station, point);
    return {
      point,
      angle: direction === null ? null : normalizeAngle(direction - origin),
      distance: plane / factor,
      beyondReference: plane > referenceDistance
    };
  });
}

/** Coordenadas de un punto medido con ángulo a la derecha y distancia horizontal (estación auxiliar). */
export function pointFrom(station, reference, angle, measured, { useAzimuth = false, factor = 1 } = {}) {
  if (!Number.isFinite(angle)) throw new Error("El ángulo no es válido.");
  if (!(measured > 0) || !Number.isFinite(measured)) throw new Error("La distancia debe ser mayor que cero.");
  const direction = (angle + (useAzimuth ? 0 : baseAzimuth(station, reference))) * DEG;
  const plane = measured * factor;
  return { n: station.n + plane * Math.cos(direction), e: station.e + plane * Math.sin(direction) };
}

/** Factores de escala (k), de altura (F) y combinado (C) en una estación UTM, con R = √(M·N). */
export function scaleFactors(station, { zone, height, south = false, ellipsoid = ELLIPSOIDS.grs80 }) {
  if (!Number.isFinite(height)) throw new Error("Falta la altura aproximada de la obra.");
  if (!(station.e >= 100000 && station.e <= 900000)) throw new Error("El este de la estación no parece UTM.");
  const { latitude } = utmToGeographic(station.e, station.n, zone, { south, ellipsoid });
  const e2 = ellipsoid.f * (2 - ellipsoid.f);
  const radius = ellipsoid.a * Math.sqrt(1 - e2) / (1 - e2 * Math.sin(latitude * DEG) ** 2);
  const x = (station.e - 500000) / K0;
  const k = K0 * (1 + x * x / (2 * radius * radius));
  const F = radius / (radius + height);
  return { k, F, C: k * F, radius, height };
}

/**
 * Compara la distancia medida de la base con la de coordenadas y, si hay factor, con la de terreno.
 * match: "coordinates", "ground", "none" o "unclear" (base corta: las dos se parecen demasiado).
 * tolerance: lo que pueden sumar el centrado de los dos puntos y el distanciómetro.
 */
export function checkBase(station, reference, measured, { factor = null, tolerance = 0.01 } = {}) {
  const plane = distance(station, reference);
  const ground = factor ? plane / factor : null;
  const fitsPlane = Math.abs(measured - plane) <= tolerance;
  const fitsGround = ground !== null && Math.abs(measured - ground) <= tolerance;
  let match = "none";
  if (fitsPlane || fitsGround) {
    if (ground !== null && Math.abs(ground - plane) <= 2 * tolerance) match = "unclear";
    else match = fitsPlane ? "coordinates" : "ground";
  }
  return { match, coordinates: plane, ground };
}
