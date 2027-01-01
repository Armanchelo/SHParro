/* Cambio de datum de una lista de puntos UTM con los servicios de INEGI que usa TRAN-ALL. */
import { routeFor, transformPoints } from "./inegi.js";

/**
 * Devuelve los mismos puntos en el otro datum. O entran todos o lanza un error con lo que dijo INEGI.
 * La altura no influye en la planta (comprobado con TRANITRF a 0, 1,500 y 3,000 m), así que un punto sin
 * altura elipsoidal se manda con 0 y conserva la que traía: la elevación no depende del datum horizontal.
 */
export async function transformList(points, { zone, from, to }, onProgress) {
  const config = { source_frame: from, target_frame: to, zone, z_type: "ellipsoidal", hemisphere: "N" };
  const ellipsoidal = point => point.heights?.find(({ type }) => type === "ellipsoidal");
  const { report, messages } = await transformPoints(
    points.map((point, index) => ({ id: `P${index + 1}`, easting: point.e, northing: point.n, z: ellipsoidal(point)?.value ?? 0 })), config, { onProgress });
  const failed = messages.find(({ tone }) => tone === "danger");
  const done = report.points.filter(({ target }) => Number.isFinite(target?.easting) && Number.isFinite(target?.northing));
  if (failed || done.length !== points.length) throw new Error(failed?.text ?? "INEGI no devolvió todos los puntos.");
  return points.map((point, index) => {
    const { target, target_height: height } = report.points[index];
    const heights = point.heights?.map(item => (item !== ellipsoidal(point) ? item
      : Number.isFinite(height) ? { ...item, value: height, reference: "TRANITRF" }
        : { ...item, type: null, reference: `Elipsoidal de ${from.toUpperCase()}, sin transformar` }));
    return { ...point, n: target.northing, e: target.easting, ...(heights && { heights }) };
  });
}

export const routeText = (from, to) => routeFor({ source_frame: from, target_frame: to }).join(" → ");
