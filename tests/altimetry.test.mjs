// Pruebas de tools/altimetry/ con datos inventados: los levantamientos reales no entran a git.
import test from "node:test";
import assert from "node:assert/strict";
import { splitTable } from "../assets/js/core/io.js";
import { findPairs, guessColumns, jobFrom, pendingOutliers, readSurvey, topOf } from "../tools/altimetry/survey.js";
import { traceContours } from "../tools/altimetry/contours.js";
import { toDxf } from "../tools/altimetry/dxf.js";
import { suggestLines } from "../tools/altimetry/suggest.js";
import { tileCorner, toTile, visibleTiles } from "../tools/altimetry/basemap.js";
import { firstHit, solidMesh, startingExaggeration } from "../tools/altimetry/solid.js";
import { geographicToUtm } from "../assets/js/core/geodesy.js";
import { MIN_FACE, buildSurface } from "../tools/altimetry/surface.js";

const read = text => readSurvey(splitTable(text));

/* ---------- Calle sintética ---------- */

// Perfil a lo ancho (t) con pendiente a lo largo (s): banqueta, arroyo, camellón, arroyo y banqueta.
const CURBS = [{ t: -12, road: 1 }, { t: -2, road: -1 }, { t: 2, road: 1 }, { t: 12, road: -1 }];
const height = (s, t) => 100 + 0.01 * s + (Math.abs(t) >= 12 || Math.abs(t) <= 2 ? 0.15 : 0);
const ANGLE = 0.8;
const ground = (s, t) => ({ e: 400000 + s * Math.cos(ANGLE) - t * Math.sin(ANGLE), n: 3000000 + s * Math.sin(ANGLE) + t * Math.cos(ANGLE) });

/** Secciones a distancias desiguales y en zigzag. wrong: guarniciones con el punto de abajo del lado contrario. */
function street(wrong = []) {
  const points = [];
  const curbs = CURBS.map(() => []);
  const add = (s, t, z) => points.push({ id: points.length + 1, name: "x", ...ground(s, t), z }) && points.length;
  [0, 31, 58, 112, 140].forEach((s, row) => {
    const order = CURBS.map((_, i) => i);
    if (row % 2) order.reverse();
    add(s, row % 2 ? 15 : -15, height(s, 15));
    for (const i of order) {
      const along = s + (i * 7) % 5; // nadie pone el bastón exactamente en escuadra
      const { t, road } = CURBS[i];
      const offset = wrong.includes(`${row}-${i}`) ? -0.04 : 0.05;
      const top = add(along, t, height(along, t));
      add(along + 0.03, t + road * offset, 100 + 0.01 * (along + 0.03));
      curbs[i].push(top);
    }
    add(s, row % 2 ? -15 : 15, height(s, 15));
  });
  return { points, curbs };
}
const withLines = ({ points, curbs }) => ({ ...jobFrom(points), lines: curbs.map((ids, i) => ({ id: i + 1, points: ids, flip: false })) });

function elevation({ vertices, triangles }, { e, n }) {
  for (const [a, b, c] of triangles.map(t => t.map(i => vertices[i]))) {
    const area = (p, q, r) => (q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e);
    const total = area(a, b, c);
    const w = [area({ e, n }, b, c) / total, area(a, { e, n }, c) / total, area(a, b, { e, n }) / total];
    if (w.every(value => value >= -1e-9)) return w[0] * a.z + w[1] * b.z + w[2] * c.z;
  }
  return NaN;
}
/** Peor diferencia contra el perfil teórico, lejos de las caras verticales. */
function worstError(surface) {
  let worst = 0;
  for (let s = 8; s <= 135; s += 3.7) {
    for (const t of [-13, -11.5, -7, -2.5, -1.5, 0, 1.5, 2.5, 7, 11.5, 13]) {
      const error = Math.abs(elevation(surface, ground(s, t)) - height(s, t));
      worst = Math.max(worst, Number.isNaN(error) ? Infinity : error);
    }
  }
  return worst;
}
const totalArea = ({ vertices, triangles }) => triangles.reduce((sum, t) => {
  const [a, b, c] = t.map(i => vertices[i]);
  return sum + Math.abs((b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e)) / 2;
}, 0);
const flat = (...list) => list.map(([e, n, z = 0], i) => ({ id: i + 1, name: String(i + 1), e, n, z }));

test("leer: punto, este, norte, elevación sin encabezado; nombres repetidos se conservan", () => {
  const { points, invalid } = read("0001,400100.125,3400900.25,1200.5\nPV,400120.5,3400910.75,1200.625\nPV,400139,3400904,1190.9\nmal,1,2\n");
  assert.deepEqual(points[0], { id: 1, name: "0001", e: 400100.125, n: 3400900.25, z: 1200.5 });
  assert.deepEqual(points.map(({ id, name }) => [id, name]), [[1, "0001"], [2, "PV"], [3, "PV"]]);
  assert.deepEqual(invalid, [{ row: 4, text: "mal 1 2" }]);
});

test("leer: reconoce norte antes que este por su tamaño, y las columnas por encabezado", () => {
  assert.deepEqual(guessColumns(splitTable("1,3400910.7,400144.8,1190.7,PV")), { name: 0, e: 2, n: 1, z: 3 });
  assert.deepEqual(guessColumns(splitTable("Punto,Norte,Este,Elevación\n1,10,20,30")), { name: 0, e: 2, n: 1, z: 3 });
  assert.deepEqual(read("Punto,Norte,Este,Elevación\n1,10,20,30").points, [{ id: 1, name: "1", e: 20, n: 10, z: 30 }]);
  assert.equal(read("5\t6\t7").points[0].z, 7);
});

test("pares: arriba primero, sin repetir puntos y solo con desnivel", () => {
  const points = flat([0, 0, 10], [0.1, 0, 10.15], [0.25, 0, 10], [5, 5, 10], [5.1, 5, 10.02]);
  assert.deepEqual(findPairs(points), [[2, 1]]);
  const job = jobFrom(points);
  assert.equal(topOf(job, 1), 2);
  assert.equal(topOf(job, 4), 4);
});

test("elevaciones raras: señala la mal capturada, no una guarnición ni una ladera", () => {
  const job = jobFrom(street().points);
  assert.deepEqual(pendingOutliers(job), []);
  job.points[10].z -= 9;
  assert.deepEqual(pendingOutliers(job), [11]);
  assert.deepEqual(pendingOutliers({ ...job, reviewed: [11] }), []);
  assert.deepEqual(pendingOutliers({ ...job, excluded: [11] }), []);
  const slope = flat(...Array.from({ length: 49 }, (_, i) => [i % 7 * 10, Math.floor(i / 7) * 10, i % 7 * 8]));
  assert.deepEqual(pendingOutliers(jobFrom(slope)), []);
});

test("calle: sin líneas los triángulos brincan la guarnición; con líneas la superficie es la correcta", () => {
  const data = street();
  assert.ok(worstError(buildSurface(jobFrom(data.points))) > 0.05);
  const surface = buildSurface(withLines(data));
  assert.deepEqual([surface.crossings, surface.moved], [[], []]);
  assert.ok(worstError(surface) < 0.002, `error ${worstError(surface)}`);
});

test("calle: el orden en que se levantaron los puntos no cambia el resultado", () => {
  const data = street(["1-0", "3-2"]);
  const shuffled = data.points.map((point, i) => [(i * 17) % data.points.length, point]).sort((a, b) => a[0] - b[0]);
  const newId = new Map(shuffled.map(([, { id }], i) => [id, i + 1]));
  const job = withLines({ points: shuffled.map(([, point], i) => ({ ...point, id: i + 1 })), curbs: data.curbs.map(ids => ids.map(id => newId.get(id))) });
  const pairs = list => list.map(String).sort();
  assert.equal(newId.size, data.points.length);
  assert.deepEqual(pairs(job.pairs), pairs(jobFrom(data.points).pairs.map(pair => pair.map(id => newId.get(id)))));
  const surface = buildSurface(job);
  assert.equal(surface.moved.length, 2);
  assert.ok(worstError(surface) < 0.002);
});

test("calle: el punto de abajo del lado contrario se corrige, se informa y no cambia el original", () => {
  const data = street(["1-0", "3-2", "4-3"]);
  const job = withLines(data);
  const before = JSON.stringify(job);
  const surface = buildSurface(job);
  assert.equal(JSON.stringify(job), before);
  assert.equal(surface.moved.length, 3);
  surface.moved.forEach(({ id, top, meters }) => {
    const [a, b] = [id, top].map(want => surface.vertices.find(vertex => vertex.id === want));
    assert.ok(Math.abs(Math.hypot(a.e - b.e, a.n - b.n) - MIN_FACE) < 1e-6);
    assert.ok(meters > 0.04 && meters < 0.07);
    assert.equal(a.z, data.points[id - 1].z);
  });
  assert.ok(worstError(surface) < 0.002, `error ${worstError(surface)}`);
});

/* ---------- Sugerencias ---------- */

const NORMAL = lines => lines.map(ids => (ids[0] < ids.at(-1) ? ids : [...ids].reverse()).join()).sort();

test("sugerir: en la calle propone las cuatro guarniciones, en cualquier orden y con un punto del lado contrario", () => {
  const { points, curbs } = street(["1-2"]);
  assert.deepEqual(NORMAL(suggestLines(jobFrom(points))), NORMAL(curbs));
  const mixed = [...points].sort((a, b) => (a.id * 37) % 101 - (b.id * 37) % 101).map((point, i) => ({ ...point, id: i + 1, was: point.id }));
  const was = new Map(mixed.map(({ id, was: old }) => [id, old]));
  assert.deepEqual(NORMAL(suggestLines(jobFrom(mixed)).map(ids => ids.map(id => was.get(id)))), NORMAL(curbs));
});

test("sugerir: respeta lo dibujado, lo descartado y lo excluido, y no toca la superficie", () => {
  const { points, curbs } = street();
  const job = jobFrom(points);
  const [first, second] = curbs;
  job.lines = [{ id: 1, points: first.slice(0, 3), flip: false }];
  assert.deepEqual(NORMAL(suggestLines(job)), NORMAL([first.slice(2), ...curbs.slice(1)]), "sigue desde donde quedó");
  job.dismissed = second.slice(1).map((id, i) => `${Math.min(id, second[i])}-${Math.max(id, second[i])}`);
  assert.deepEqual(NORMAL(suggestLines(job)), NORMAL([first.slice(2), ...curbs.slice(2)]), "lo descartado no regresa por otro camino");
  job.excluded = [curbs[2][4]];
  assert.ok(suggestLines(job).flat().every(id => id !== curbs[2][4]));
});

test("sugerir: no salta un hueco mucho mayor que los demás tramos ni inventa con pocos pares", () => {
  const { points } = street();
  const far = points.map(point => ({ ...point, id: point.id + points.length, e: point.e + 900 * Math.cos(ANGLE), n: point.n + 900 * Math.sin(ANGLE) }));
  const lines = suggestLines(jobFrom([...points, ...far]));
  assert.equal(lines.length, 8);
  assert.ok(lines.every(ids => ids.every(id => (id > points.length) === (ids[0] > points.length))));
  assert.deepEqual(suggestLines(jobFrom([])), []);
  assert.deepEqual(suggestLines(jobFrom(points.slice(1, 3))), []);
});

test("invertir el lado de una línea mueve todos sus puntos de abajo", () => {
  const job = withLines(street());
  job.lines[1].flip = true;
  const { moved, crossings } = buildSurface(job);
  assert.deepEqual([moved.length, crossings.length], [5, 0]);
});

test("toda línea queda como lado de triángulo y no se pierde superficie", () => {
  const job = withLines(street(["2-1"]));
  const surface = buildSurface(job);
  const edges = new Set(surface.triangles.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(pair => pair.sort((x, y) => x - y).join())));
  surface.breaks.forEach(pair => assert.ok(edges.has([...pair].sort((x, y) => x - y).join())));
  assert.ok(Math.abs(totalArea(surface) - totalArea(buildSurface({ ...job, lines: [] }))) < 0.5);
});

test("línea cerrada: una isleta con guarnición por fuera, también en las esquinas", () => {
  const points = flat([0, 0, 1], [10, 0, 1], [10, 10, 1], [0, 10, 1], [-0.05, -0.05], [10.05, -0.05], [10.05, 10.05], [0.04, 9.96], [-20, -20], [30, -20], [30, 30], [-20, 30]);
  const surface = buildSurface({ ...jobFrom(points), lines: [{ id: 1, points: [1, 2, 3, 4, 1], flip: false }] });
  assert.deepEqual(surface.moved.map(({ id }) => id), [8]);
  const corner = surface.vertices.find(({ id }) => id === 8);
  assert.ok(Math.abs(corner.e + 0.01) < 1e-9 && Math.abs(corner.n - 10.01) < 1e-9);
  assert.ok(Math.abs(elevation(surface, { e: 5, n: 9.5 }) - 1) < 1e-9);
  assert.ok(Math.abs(elevation(surface, { e: 5, n: 10.5 })) < 1e-9);
  // Sin su primer punto sigue cerrada: 2-3, 3-4 y 4-2, arriba y abajo.
  assert.equal(buildSurface({ ...jobFrom(points), excluded: [1, 5], lines: [{ id: 1, points: [1, 2, 3, 4, 1], flip: false }] }).breaks.length, 6);
});

test("líneas cruzadas: dice dónde y no triangula; al tocarse en un punto no hay cruce", () => {
  const job = { ...jobFrom(flat([0, 0], [10, 10], [0, 10], [10, 0], [5, 20])), lines: [{ id: 1, points: [1, 2] }, { id: 2, points: [3, 4] }] };
  const { crossings, triangles } = buildSurface(job);
  assert.equal(triangles.length, 0);
  assert.deepEqual(crossings, [{ e: 5, n: 5, first: [1, 2], second: [3, 4] }]);
  assert.equal(buildSurface({ ...job, lines: [{ id: 1, points: [1, 2] }, { id: 2, points: [2, 4] }] }).crossings.length, 0);
});

test("una línea que pasa justo sobre otro punto se parte en él", () => {
  const { breaks, triangles } = buildSurface({ ...jobFrom(flat([0, 0], [10, 0], [5, 0], [5, 8], [5, -8])), lines: [{ id: 1, points: [1, 2] }] });
  assert.equal(breaks.length, 2);
  assert.equal(triangles.length, 4);
});

test("límite y lado máximo recortan la orilla, no el interior ni una línea", () => {
  const points = flat([0, 0], [10, 0], [10, 10], [0, 10], [5, 5], [60, 5]);
  assert.equal(totalArea(buildSurface(jobFrom(points))), 350);
  assert.equal(totalArea(buildSurface({ ...jobFrom(points), boundary: [1, 2, 3, 4] })), 100);
  assert.equal(totalArea(buildSurface({ ...jobFrom(points), maxSide: 20 })), 100);
  const held = { ...jobFrom(points), maxSide: 20, lines: [{ id: 1, points: [2, 6] }, { id: 2, points: [6, 3] }] };
  assert.equal(totalArea(buildSurface(held)), 350);
});

test("casos sin superficie: vacío, en una recta, y puntos encimados", () => {
  assert.equal(buildSurface(jobFrom([])).triangles.length, 0);
  assert.equal(buildSurface(jobFrom(flat([0, 0], [1, 1], [2, 2]))).triangles.length, 0);
  assert.deepEqual(buildSurface(jobFrom(flat([0, 0], [5, 0], [0, 5], [0, 0]))).merged, [[1, 4]]);
});

/* ---------- Curvas y DXF ---------- */

const mesh = (triangles, ...points) => ({ vertices: flat(...points), triangles });
const size = ({ points, closed }) => (closed ? [...points, points[0]] : points).slice(1).reduce((sum, p, i) => sum + Math.hypot(p.e - points[i].e, p.n - points[i].n), 0);

test("curvas: plano inclinado con vértices justo en los niveles", () => {
  const points = flat(...Array.from({ length: 25 }, (_, i) => [i % 5 * 10, Math.floor(i / 5) * 10, 100 + i % 5 * 0.5]));
  const curves = traceContours(buildSurface(jobFrom(points)), 0.25);
  assert.deepEqual(curves.map(({ level }) => level), [100.25, 100.5, 100.75, 101, 101.25, 101.5, 101.75, 102]);
  assert.deepEqual(curves.filter(({ index }) => index).map(({ level }) => level), [101.25]);
  curves.forEach(curve => {
    assert.equal(curve.closed, false);
    assert.ok(Math.abs(size(curve) - 40) < 1e-9);
    curve.points.forEach(({ e }) => assert.ok(Math.abs(e - (curve.level - 100) * 20) < 1e-9));
  });
});

test("curvas: cima, meseta y cresta no se duplican; un triángulo plano no estorba", () => {
  const roof = z => mesh([[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], [0, 0], [10, 0], [10, 10], [0, 10], [5, 5, z]);
  const [middle, ...rest] = traceContours(roof(1), 0.5);
  assert.deepEqual([middle.level, middle.closed, middle.points.length, rest.length], [0.5, true, 4, 0]); // en la cima justa no hay curva de un punto
  const ridge = traceContours(mesh([[0, 1, 2], [1, 0, 3]], [0, 0, 1], [10, 0, 1], [5, 5], [5, -5]), 1);
  assert.deepEqual(ridge.map(size), [10]);
  assert.deepEqual(traceContours(mesh([[0, 1, 2]], [0, 0, 1], [10, 0, 1], [5, 5, 1]), 1), []);
  const mesa = traceContours(mesh([[0, 1, 2], [1, 0, 3]], [0, 0, 1], [10, 0, 1], [5, 5, 1], [5, -5]), 1);
  assert.deepEqual(mesa.map(size), [10]);
});

test("curvas: niveles sin arrastrar decimales, bajo cero y con tope", () => {
  assert.deepEqual(traceContours(mesh([[0, 1, 2]], [0, 0, -0.25], [10, 0, 0.35], [0, 10, -0.25]), 0.1).map(({ level }) => level), [-0.2, -0.1, 0, 0.1, 0.2, 0.3]);
  assert.equal(traceContours(mesh([[0, 1, 2]], [0, 0, 0], [10, 0, 9], [0, 10, 0]), 0.001), null);
  assert.deepEqual(traceContours(buildSurface(jobFrom([])), 0.25), []);
});

test("curvas: en la calle siguen el perfil teórico y las de distinto nivel no se cruzan", () => {
  const surface = buildSurface(withLines(street(["1-0"])));
  const curves = traceContours(surface, 0.1);
  const toStreet = ({ e, n }) => [(e - 400000) * Math.cos(ANGLE) + (n - 3000000) * Math.sin(ANGLE), -(e - 400000) * Math.sin(ANGLE) + (n - 3000000) * Math.cos(ANGLE)];
  let checked = 0;
  curves.forEach(({ level, points }) => points.forEach(point => {
    const [s, t] = toStreet(point);
    // En la orilla (15 m) los puntos casi alineados dejan triángulos sin ancho, donde interpolar no es estable.
    if (Math.abs(t) < 14.99) assert.ok(Math.abs(elevation(surface, point) - level) < 1e-6);
    if (s < 8 || s > 135 || CURBS.some(curb => Math.abs(t - curb.t) < 0.3)) return; // fuera de las caras
    checked++;
    assert.ok(Math.abs(height(s, t) - level) < 0.002, `${s} ${t} ${level}`);
  }));
  assert.ok(checked > 30);
  const cross = (p, q, r) => Math.sign((q.e - p.e) * (r.n - p.n) - (q.n - p.n) * (r.e - p.e));
  const parts = curves.flatMap(({ level, points }) => points.slice(1).map((b, i) => [level, points[i], b]));
  parts.forEach(([l1, a, b]) => parts.forEach(([l2, c, d]) => {
    if (l1 < l2) assert.ok(!(cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0));
  }));
});

test("DXF: capas, conteos y elevaciones; los puntos van donde se midieron", () => {
  const job = withLines(street(["1-0"]));
  job.points[0].name = "Señal\n1";
  const surface = buildSurface(job), contours = traceContours(surface, 0.1);
  const lines = toDxf({ points: job.points, surface, contours }).split("\r\n");
  assert.equal(lines.pop(), "");
  const entities = [];
  for (let i = lines.indexOf("ENTITIES") + 1; i < lines.length; i += 2) {
    if (lines[i] === "0") entities.push({ type: lines[i + 1] }); else entities.at(-1)[lines[i]] = lines[i + 1];
  }
  const on = (type, layer) => entities.filter(entity => entity.type === type && entity[8] === layer);
  assert.equal(entities.at(-1).type, "EOF");
  assert.equal(on("3DFACE", "CVL_TRI").length, surface.triangles.length);
  assert.equal(on("POLYLINE", "ALT_QUIEBRES").length, 8); // cuatro guarniciones, arriba y abajo
  assert.deepEqual(on("POLYLINE", "CVL_CURV_G").map(entity => Number(entity[30])), contours.filter(({ index }) => index).map(({ level }) => level));
  assert.equal(on("POLYLINE", "CVL_CURV_D").length, contours.filter(({ index }) => !index).length);
  const points = on("POINT", "CVL_PUNTO");
  assert.deepEqual(points.map(entity => entity[10]), job.points.map(({ e }) => e.toFixed(4)));
  assert.deepEqual(points.map(entity => entity[30]), job.points.map(({ z }) => z.toFixed(4)));
  assert.equal(on("TEXT", "ALT_NOMBRES")[0][1], "Se\\U+00F1al 1");
});

/* ---------- Mapa base ---------- */

test("mapa: en las zonas 12, 13 y 14 cada punto cae en su lugar dentro de la tesela, sin giro ni separación", () => {
  for (const [zone, latitude, longitude] of [[12, 29.0729, -110.9559], [13, 20.6767, -103.3475], [14, 19.4326, -99.1332]]) {
    const { easting, northing } = geographicToUtm(latitude, longitude, zone);
    const view = { e: easting, n: northing, scale: 3 }, z = 19;
    const tiles = visibleTiles({ view, width: 1280, height: 800, zone, maxZoom: z });
    const [x, y] = toTile({ latitude, longitude }, z), [column, row] = [Math.floor(x), Math.floor(y)];
    assert.ok(tiles.length < 60 && tiles.some(tile => tile.join() === [z, column, row].join()));
    // Con tres esquinas, que es como se dibuja, el punto debe quedar en sus coordenadas.
    const [a, b, c] = [tileCorner(z, column, row, zone), tileCorner(z, column + 1, row, zone), tileCorner(z, column, row + 1, zone)];
    const place = key => a[key] + (x - column) * (b[key] - a[key]) + (y - row) * (c[key] - a[key]);
    assert.ok(Math.hypot(place("e") - easting, place("n") - northing) < 0.005);
    // La cuarta esquina, calculada con las otras tres, coincide con la de la tesela siguiente.
    const d = tileCorner(z, column + 1, row + 1, zone);
    assert.ok(Math.hypot(b.e + c.e - a.e - d.e, b.n + c.n - a.n - d.n) < 0.01);
  }
});

test("mapa: respeta el acercamiento máximo y no pide nada con la vista demasiado alejada", () => {
  const view = { e: 485000, n: 2148000, scale: 200 };
  const near = visibleTiles({ view, width: 1280, height: 800, zone: 14, maxZoom: 19 });
  assert.ok(near.length <= 4 && near.every(([z]) => z === 19));
  assert.deepEqual(visibleTiles({ view: { ...view, scale: 1e-4 }, width: 1280, height: 800, zone: 14, maxZoom: 19 }), []);
});

/* ---------- Sólido 3D ---------- */

/** Un sólido cierra si cada lado de cada cara lo recorre otra cara en sentido contrario. */
function openEdges({ positions }) {
  const count = new Map();
  const corner = i => positions.slice(3 * i, 3 * i + 3).map(value => value.toFixed(6)).join();
  for (let i = 0; i < positions.length / 3; i += 3) {
    for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]]) {
      const [p, q] = [corner(a), corner(b)];
      count.set(`${p}|${q}`, (count.get(`${p}|${q}`) ?? 0) + 1);
    }
  }
  return [...count].filter(([key, times]) => count.get(key.split("|").reverse().join("|")) !== times).length;
}
const volume = ({ positions: p }) => {
  let sum = 0;
  for (let i = 0; i < p.length; i += 9) sum += p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) + p[i + 1] * (p[i + 5] * p[i + 6] - p[i + 3] * p[i + 8]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6]);
  return sum / 6;
};

test("3D: el sólido de la calle cierra sin huecos y sus caras miran hacia afuera, también con la orilla recortada", () => {
  const job = withLines(street(["1-2"]));
  for (const surface of [buildSurface(job), buildSurface({ ...job, maxSide: 30 })]) {
    const mesh = solidMesh(surface);
    assert.equal(openEdges(mesh), 0);
    assert.equal(mesh.topCount, surface.triangles.length * 3);
    // Volumen por las caras contra la suma de prismas hasta la base: solo coincide si está cerrado y bien orientado.
    const floor = mesh.positions.at(-1);
    const prisms = surface.triangles.reduce((sum, t) => {
      const [a, b, c] = t.map(i => surface.vertices[i]);
      return sum + Math.abs((b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e)) / 2 * ((a.z + b.z + c.z) / 3 - mesh.center.z - floor);
    }, 0);
    assert.ok(Math.abs(volume(mesh) - prisms) < 1e-3 * prisms);
  }
});

test("3D: el terreno bajo el cursor es la primera cara que toca la vista, con la exageración aplicada", () => {
  const { positions, normals } = solidMesh({ vertices: [{ e: 0, n: 0, z: 0 }, { e: 10, n: 0, z: 0 }, { e: 0, n: 10, z: 0 }, { e: 10, n: 10, z: 2 }], triangles: [[0, 1, 2], [1, 3, 2]] });
  const faces = positions.flatMap((_, i) => (i % 3 ? [] : [...positions.slice(i, i + 3), ...normals.slice(i, i + 3)]));
  // El centro está a media altura: la esquina baja queda a -1 y la alta a +1.
  assert.ok(Math.abs(firstHit(faces, 1, [-4, -4, 50], [0, 0, -1]) - 51) < 1e-9);
  assert.ok(Math.abs(firstHit(faces, 10, [4.999, 4.999, 50], [0, 0, -1]) - 40) < 0.02);
  assert.equal(firstHit(faces, 1, [20, 20, 50], [0, 0, -1]), null);
});

test("3D: sin triángulos no hay sólido; plano y con mucho desnivel también se ven bien", () => {
  assert.equal(solidMesh({ vertices: [], triangles: [] }), null);
  const flat = solidMesh({ vertices: [{ e: 0, n: 0, z: 5 }, { e: 10, n: 0, z: 5 }, { e: 0, n: 10, z: 5 }], triangles: [[0, 1, 2]] });
  assert.ok(volume(flat) > 0 && openEdges(flat) === 0);
  assert.equal(startingExaggeration(flat.size), 1);
  assert.equal(startingExaggeration({ across: 500, relief: 2 }), 30);
  assert.equal(startingExaggeration({ across: 500, relief: 200 }), 1);
});
