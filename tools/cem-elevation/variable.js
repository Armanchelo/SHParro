/* Las consultas del CEM como variable: cada altura con su tipo y de dónde salió, sin redondear. */
import { withIds } from "../../assets/js/core/variables.js";

/**
 * Alturas de un punto. La medida con GNSS va primero: es mejor que el modelo.
 * elevation: terreno del CEM; n: ondulación; measured: altura elipsoidal GNSS. Lo que falte va en null.
 */
export function heightsAt({ elevation, n, measured, resolution }) {
  const known = (value, type, reference) => (Number.isFinite(value) ? [{ value, type, reference }] : []);
  const gives = (a, b, run) => (Number.isFinite(a) && Number.isFinite(b) ? run(a, b) : null);
  return [
    ...known(gives(measured, n, (height, undulation) => height - undulation), "orthometric", "GNSS − GGM10"),
    ...known(elevation, "orthometric", `CEM ${resolution} m`),
    ...known(measured, "ellipsoidal", "GNSS"),
    ...known(gives(elevation, n, (height, undulation) => height + undulation), "ellipsoidal", `CEM ${resolution} m + GGM10`)
  ];
}

/**
 * entries: [{ name, lat, lon, heights, source }]. source = { point, system } si el renglón vino de una variable y no cambió:
 * entonces salen sus coordenadas originales. Con mezcla, todo sale en latitud y longitud.
 */
export function elevationVariable(entries, resolution) {
  const done = entries.filter(({ heights }) => heights.length);
  if (!done.length) return null;
  const systems = new Set(done.map(({ source }) => JSON.stringify(source?.system ?? null)));
  const kept = systems.size === 1 && done[0].source;
  return {
    type: "points",
    name: done.length === 1 ? "Elevación CEM" : "Puntos con elevación CEM",
    system: kept ? kept.system : { kind: "geographic", datum: "wgs84", epoch: null },
    data: {
      points: withIds(done.map(({ name, lat, lon, heights, source }) => {
        if (!kept) return { name, lat, lon, heights, source: { method: "model" } };
        const { from, id, ...point } = source.point;
        return { ...point, heights };
      }))
    },
    origin: { tool: "cem-elevation", params: { modelo: `CEM ${resolution} m`, geoide: "GGM10" } }
  };
}
