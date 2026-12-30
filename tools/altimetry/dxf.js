/*
 * Superficie → DXF R12 en texto, el formato más simple que abren AutoCAD y CivilCAD. X = este, Y = norte, en metros.
 */
import { chain } from "./contours.js";

// Las CVL_ son las capas de fábrica de CivilCAD: solo reconoce la triangulación en la de su variable CAPTRIT.
const LAYERS = { // nombre: color de AutoCAD
  CVL_PUNTO: 7, ALT_NOMBRES: 8, ALT_QUIEBRES: 1, CVL_TRI: 9, CVL_CURV_D: 34, CVL_CURV_G: 30
};
const TEXT_HEIGHT = 0.5; // m

const number = value => value.toFixed(4);
/** Una sola línea y solo ASCII: R12 no declara acentos y \U+00F1 lo entiende AutoCAD. */
const plain = text => String(text).replace(/[\x00-\x1f]+/g, " ").replace(/[^\x20-\x7e]/g, c => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`);
const xyz = ({ e, n, z }, corner = 0) => [10 + corner, number(e), 20 + corner, number(n), 30 + corner, number(z)];

function polyline(layer, points, { closed = false, elevation = null } = {}) {
  const flat = elevation !== null; // 2D con elevación, o 3D
  return [0, "POLYLINE", 8, layer, 66, 1, 10, "0.0", 20, "0.0", 30, flat ? number(elevation) : "0.0", 70, (flat ? 0 : 8) + (closed ? 1 : 0),
    ...points.flatMap(point => [0, "VERTEX", 8, layer, ...xyz(flat ? { ...point, z: elevation } : point), 70, flat ? 0 : 32]),
    0, "SEQEND", 8, layer];
}

/** points: los medidos que se usan. surface y contours: lo que se ve en pantalla. */
export function toDxf({ points, surface: { vertices, triangles, breaks }, contours }) {
  const all = [...points, ...vertices];
  const limit = (pick, key) => number(all.reduce((value, point) => pick(value, point[key]), all[0][key]));
  const corner = pick => [10, limit(pick, "e"), 20, limit(pick, "n"), 30, limit(pick, "z")];
  const layers = Object.entries(LAYERS);
  const pairs = [
    0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$EXTMIN", ...corner(Math.min), 9, "$EXTMAX", ...corner(Math.max), 0, "ENDSEC",
    0, "SECTION", 2, "TABLES",
    0, "TABLE", 2, "LTYPE", 70, 1, 0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, "0.0", 0, "ENDTAB",
    0, "TABLE", 2, "LAYER", 70, layers.length,
    ...layers.flatMap(([name, color]) => [0, "LAYER", 2, name, 70, 0, 62, color, 6, "CONTINUOUS"]), 0, "ENDTAB",
    0, "ENDSEC",
    0, "SECTION", 2, "ENTITIES",
    ...points.flatMap(point => [0, "POINT", 8, "CVL_PUNTO", ...xyz(point),
      0, "TEXT", 8, "ALT_NOMBRES", ...xyz(point), 40, TEXT_HEIGHT, 1, plain(point.name)]),
    ...chain(breaks).flatMap(path => {
      const closed = path.length > 3 && path[0] === path.at(-1);
      return polyline("ALT_QUIEBRES", (closed ? path.slice(0, -1) : path).map(i => vertices[i]), { closed });
    }),
    ...triangles.flatMap(([a, b, c]) => [0, "3DFACE", 8, "CVL_TRI", ...[a, b, c, c].flatMap((i, k) => xyz(vertices[i], k))]),
    ...contours.flatMap(({ level, index, closed, points: path }) => polyline(index ? "CVL_CURV_G" : "CVL_CURV_D", path, { closed, elevation: level })),
    0, "ENDSEC", 0, "EOF"
  ];
  let text = "";
  for (let i = 0; i < pairs.length; i += 2) text += `${pairs[i]}\r\n${pairs[i + 1]}\r\n`;
  return text;
}
