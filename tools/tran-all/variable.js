/* El resultado de TRAN-ALL como variable: con los valores que devolvió INEGI, no los redondeados de la tabla. */
import { fingerprint, withIds } from "../../assets/js/core/variables.js";
import { FRAME_NAMES, Z_TYPE_NAMES } from "../../assets/js/core/inegi.js";

const EPOCHS = { nad27: null, itrf92: 1988, itrf2008: 2010 };

/** TRANITRF devuelve altura elipsoidal. Por las otras rutas Z no se transforma: solo una elevación sigue valiendo igual. */
function heightOf(point, { z_type: type }, route) {
  if (Number.isFinite(point.target_height)) return { value: point.target_height, type: "ellipsoidal", reference: "TRANITRF" };
  const kept = type === "orthometric" || (type === "ellipsoidal" && !route.length);
  return { value: point.source.z, type: kept ? type : null, reference: "Z de origen, sin transformar" };
}

/** null si no quedó ningún punto. Los bloqueados no van. */
export function resultVariable({ points, configuration: config, route }) {
  const done = points.filter(({ status, target }) => ["transformado", "sin_transformacion"].includes(status) && Number.isFinite(target?.easting) && Number.isFinite(target?.northing));
  if (!done.length) return null;
  const input = done.map(({ id, source }) => [id, source.easting, source.northing, source.z]);
  return {
    type: "points",
    name: `Puntos en ${config.target_frame.toUpperCase()}`,
    system: { kind: "utm", zone: config.zone, datum: config.target_frame, epoch: EPOCHS[config.target_frame] },
    data: {
      points: withIds(done.map(point => ({
        name: point.id, n: point.target.northing, e: point.target.easting, heights: [heightOf(point, config, route)], source: { method: "calculated" }
      })))
    },
    origin: {
      tool: "tran-all", input: fingerprint(input),
      params: { origen: FRAME_NAMES[config.source_frame], destino: FRAME_NAMES[config.target_frame], zona: config.zone, "tipo de Z": Z_TYPE_NAMES[config.z_type], ruta: route.join(" → ") || "sin transformar" }
    }
  };
}
