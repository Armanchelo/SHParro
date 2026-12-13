// Pruebas de tools/replanteo/ (cálculo y lectores). Correr con: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import {
  azimuth, checkBase, distance, formatAngle, normalizeAngle, pointFrom, radiate, readAngle, scaleFactors
} from "../tools/replanteo/radiation.js";
import { checkPoints, guessColumns, readPoints, splitTable } from "../tools/replanteo/points.js";
import { readCivilcadReport } from "../tools/replanteo/civilcad.js";
import {
  addBase, addPoint, baseTable, connect, createJob, importPoints, keepUnassigned, nextName, removeBase, removePoint, snap
} from "../tools/replanteo/job.js";
import { parsePastedTable } from "../assets/js/core/io.js";
import { parseNumber } from "../assets/js/core/format.js";

const near = (actual, expected, tol, msg) => assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ""} ${actual} ≠ ${expected} ±${tol}`);
const at = (n, e, name = "") => ({ name, n, e });

// Reporte de CivilCAD con coordenadas trasladadas: ángulos y distancias son los que dio CivilCAD.
const REPORT = [
  "", "                       ESTACADO DE PUNTOS POR RADIACION", "",
  "                   C:\\Trabajos\\Ejemplo",
  "                                                 01/ENE/24   2:29pm  Pagina 1", "",
  " ______________________________________________________________________________",
  "   EST    PV     ANGULO HORZ.    DIST. HORIZ.             COORDENADAS",
  "                                                       Y               X",
  " ______________________________________________________________________________",
  "     1                                             2,749,474.4109613,862.4529",
  "          2     0\u00ba 00' 00.00\"       81.481     2,749,487.0231    613,942.9523",
  "          3   252\u00ba 11' 19.40\"       22.862     2,749,494.8326    613,852.1748",
  "          4   314\u00ba 57' 24.13\"       30.029     2,749,498.6885    613,880.1255",
  "          5   296\u00ba 56' 47.06\"       46.282     2,749,518.4174    613,876.7871",
  "          6   252\u00ba 49' 06.47\"       43.835     2,749,513.7809    613,843.1777",
  "          7   230\u00ba 50' 59.00\"       37.936     2,749,499.7682    613,834.2366",
  "          8   208\u00ba 06' 39.57\"       21.371     2,749,481.4413    613,842.2717",
  "          9    30\u00ba 23' 36.39\"       11.717     2,749,470.1188    613,873.3550",
  "         10    20\u00ba 45' 50.95\"       17.288     2,749,470.8579    613,879.3719",
  "         11   253\u00ba 31' 52.88\"       79.087     2,749,545.8692    613,828.5631",
  "         12    24\u00ba 27' 38.67\"       46.223     2,749,462.0147    613,906.9822",
  "\f"
].join("\r\n");
const bytes = text => Buffer.from(text, "latin1");

test("azimut: ejes, cuatro cuadrantes y puntos iguales", () => {
  const o = at(100, 100);
  [[10, 0, 0], [10, 10, 45], [0, 10, 90], [-10, 10, 135], [-10, 0, 180], [-10, -10, 225], [0, -10, 270], [10, -10, 315]]
    .forEach(([dn, de, expected]) => near(azimuth(o, at(100 + dn, 100 + de)), expected, 1e-9));
  assert.equal(azimuth(o, at(100, 100)), null);
  assert.equal(normalizeAngle(-1e-15), 0);
});

test("formatAngle redondea con acarreo", () => {
  assert.equal(formatAngle(252 + 11 / 60 + 19.4 / 3600, 2), "252° 11' 19.40\"");
  assert.equal(formatAngle(5 + 4 / 60 + 3 / 3600), "5° 04' 03\"");
  assert.equal(formatAngle(10 + 59 / 60 + 59.996 / 3600, 2), "11° 00' 00.00\"");
  assert.equal(formatAngle(359 + 59 / 60 + 59.996 / 3600, 2), "0° 00' 00.00\"");
});

test("radiación: referencia en cero o en su azimut, y punto más lejano que la referencia", () => {
  const station = at(0, 0), reference = at(0, 50);
  const [a, b] = radiate(station, reference, [at(-20, 0), at(100, 0)]);
  near(a.angle, 90, 1e-9);
  near(a.distance, 20, 1e-9);
  assert.equal(a.beyondReference, false);
  near(b.angle, 270, 1e-9);
  assert.equal(b.beyondReference, true);
  near(radiate(station, reference, [at(-20, 0)], { useAzimuth: true })[0].angle, 180, 1e-9);
  assert.equal(radiate(station, reference, [station])[0].angle, null);
  assert.throws(() => radiate(station, station, [reference]), /mismo lugar/);
});

test("pointFrom es la inversa de radiate, también con factor", () => {
  const station = at(1000, 2000), reference = at(1050, 1900), target = at(930, 2075);
  for (const options of [{}, { useAzimuth: true }, { factor: 0.9995 }]) {
    const [{ angle, distance: measured }] = radiate(station, reference, [target], options);
    const back = pointFrom(station, reference, angle, measured, options);
    near(back.n, target.n, 1e-8);
    near(back.e, target.e, 1e-8);
  }
  assert.throws(() => pointFrom(station, reference, NaN, 10), /ángulo/);
  assert.throws(() => pointFrom(station, reference, 10, 0), /distancia/);
});

test("factores en E 400,000, N 3,200,000, zona 13, 1,400 m", () => {
  // A mano: φ ≈ 28.92°, R = b / (1 − e² sen²φ) ≈ 6,366,720; x = 100,040.016;
  // k = 0.9996 (1 + x²/2R²) = 0.9997234; F = R / (R + 1400) = 0.9997802; C = 0.9995036
  const station = at(3200000, 400000);
  const { k, F, C, radius } = scaleFactors(station, { zone: 13, height: 1400 });
  near(radius, 6366720, 50);
  near(k, 0.9997234, 1e-7);
  near(F, 0.9997802, 1e-7);
  near(C, 0.9995036, 1e-7);
  // 100 m de coordenadas son 100.0497 m de terreno
  near(radiate(station, at(3200100, 400000), [at(3200000, 400100)], { factor: C })[0].distance, 100.0497, 1e-4);
  assert.throws(() => scaleFactors(station, { zone: 13, height: NaN }), /altura/);
  assert.throws(() => scaleFactors(at(100, 100), { zone: 13, height: 0 }), /UTM/);
});

test("comprobar base", () => {
  const station = at(0, 0), far = at(0, 100), close = at(0, 20), factor = 0.9995; // 100 m → 100.050
  assert.equal(checkBase(station, far, 100.003, { factor }).match, "coordinates");
  assert.equal(checkBase(station, far, 100.048, { factor }).match, "ground");
  assert.equal(checkBase(station, far, 100.3, { factor }).match, "none");
  assert.equal(checkBase(station, close, 20.005, { factor }).match, "unclear");
  assert.equal(checkBase(station, far, 100.003).match, "coordinates");
  assert.equal(checkBase(station, far, 100.048).match, "none");
});

test("CSV: encabezados, orden por omisión, miles con coma y filas inválidas", () => {
  const csv = parsePastedTable("\ufeffNo.,X,Y,Descripción\r\nM-1,\"412,345.45\",\"2,756,789.41\",a\r\n\r\nM-2,412351,x,b\r\n", { commaSeparated: true });
  assert.deepEqual(guessColumns(csv), { name: 0, n: 2, e: 1 });
  const { points, invalid } = readPoints(csv);
  assert.deepEqual(points, [at(2756789.41, 412345.45, "M-1")]);
  assert.deepEqual(invalid.map(({ row }) => row), [4]);

  assert.deepEqual(guessColumns([["N", "Norte", "Este"]]), { name: 0, n: 1, e: 2 });
  assert.deepEqual(readPoints(parsePastedTable("A\t10\t20\nB\t30\t40")).points, [at(10, 20, "A"), at(30, 40, "B")]);
  assert.deepEqual(readPoints(parsePastedTable("10\t20\n30\t40")).points, [at(10, 20, "1"), at(30, 40, "2")]);
});

test("parseNumber: la coma con tres decimales no multiplica por mil una coordenada", () => {
  assert.equal(parseNumber("412345,452"), 412345.452);
  assert.equal(parseNumber("2,345"), 2345);
  assert.equal(parseNumber("-0,345"), -0.345);
});

test("avisos: repetidos, encimados, invertidos y fuera de rango", () => {
  const local = checkPoints([at(0, 0, "a"), at(5, 5, "A"), at(5, 5.004, "b"), at(9, 5, "c")]);
  assert.deepEqual(local.duplicates, ["A"]);
  assert.deepEqual(local.overlaps.map(pair => pair.map(({ name }) => name)), [["A", "b"]]);
  assert.equal(local.swapped, false);
  assert.deepEqual(local.outOfRange, []);
  assert.equal(checkPoints([at(412345, 2756789)], { utm: true }).swapped, true);
  const utm = checkPoints([at(2756789, 412345, "a"), at(2756793, 412351, "b"), at(50, 50, "c")], { utm: true });
  assert.equal(utm.swapped, false);
  assert.deepEqual(utm.outOfRange.map(({ name }) => name), ["c"]);
});

test("reporte de CivilCAD: puntos, base y recálculo", () => {
  const report = readCivilcadReport(bytes(REPORT));
  assert.equal(report.points.length, 12);
  assert.deepEqual(report.points[0], at(2749474.4109, 613862.4529, "1")); // norte y este pegados
  assert.deepEqual(report.stations, [{
    name: "1", reference: "2", useAzimuth: false, targets: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]
  }]);
  assert.deepEqual([report.mismatches, report.conflicts, report.skipped], [[], [], []]);

  const [station, reference, p3] = report.points;
  const [{ angle, distance: d }] = radiate(station, reference, [p3]);
  near(angle, 252 + 11 / 60 + 19.4 / 3600, 1 / 3600);
  near(d, 22.862, 0.001);
  near(distance(station, reference), 81.481, 0.001);
});

test("reporte de CivilCAD: avisa lo que no coincide o no entiende", () => {
  const names = text => readCivilcadReport(bytes(text)).mismatches.map(({ point }) => point);
  assert.deepEqual(names(REPORT.replace("22.862", "22.872")), ["3"]);
  assert.deepEqual(names(REPORT.replace("314\u00ba 57' 24", "314\u00ba 58' 24")), ["4"]);

  const second = REPORT.slice(REPORT.indexOf("     1   ")).replace("2,749,487.0231", "2,749,487.5231").replace("11.717", "roto");
  const report = readCivilcadReport(bytes(REPORT + second));
  assert.equal(report.stations.length, 2);
  assert.deepEqual(report.conflicts, ["2"]);
  assert.equal(report.skipped.length, 1);
  assert.throws(() => readCivilcadReport("1,2,3"), /no es un reporte/);
});

test("reporte de CivilCAD: nombres con letras, dos decimales, coordenadas locales y base en azimut", () => {
  const report = readCivilcadReport([
    "ESTACADO DE PUNTOS POR RADIACION",
    "  E-1                          100.00200.00",
    "     M-5   90\u00ba 00' 00\"   50.00   100.00   250.00",
    "     L1A  180\u00ba 00' 00\"   1,050.00   -950.00   200.00"
  ].join("\n"));
  assert.deepEqual(report.points, [at(100, 200, "E-1"), at(100, 250, "M-5"), at(-950, 200, "L1A")]);
  assert.deepEqual(report.stations, [{ name: "E-1", reference: "M-5", useAzimuth: true, targets: ["L1A"] }]);
  assert.deepEqual(report.mismatches, []);
});

test("ángulo tecleado y tabla separada por espacios", () => {
  near(readAngle("252 11 19.4"), 252.1887222, 1e-6);
  near(readAngle("252°11'19,4\""), 252.1887222, 1e-6);
  near(readAngle("252.5"), 252.5, 0);
  near(readAngle("10 30"), 10.5, 0);
  ["", "10 60", "10 10 60", "-5", "361", "a", "1 2 3 4"].forEach(text => assert.ok(Number.isNaN(readAngle(text)), text));
  assert.deepEqual(splitTable("1 10.5 20.5\n2 30 40"), [["1", "10.5", "20.5"], ["2", "30", "40"]]);
  assert.deepEqual(splitTable("1,10.5,20.5"), [["1", "10.5", "20.5"]]);
});

test("trabajo: el reporte de CivilCAD entra como base y da la misma tabla", () => {
  const job = createJob();
  const report = readCivilcadReport(bytes(REPORT));
  assert.equal(importPoints(job, report.points, report.stations), 12);
  assert.equal(job.bases.length, 1);
  job.order = "name";
  const table = baseTable(job, job.bases[0]);
  assert.equal(table.ground, false);
  assert.deepEqual(table.rows.map(({ point }) => point.name), ["2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  assert.equal(table.rows[0].isReference, true);
  near(table.rows[9].distance, 79.087, 0.001);
  near(table.rows[1].tape, distance(report.points[1], report.points[2]), 1e-9);
  job.order = "angle";
  assert.deepEqual(baseTable(job, job.bases[0]).rows.slice(0, 4).map(({ point }) => point.name), ["2", "10", "12", "9"]);

  assert.equal(importPoints(job, report.points), 0); // volver a abrirlo no duplica
  assert.equal(job.points.length, 12);
  Object.assign(job, { zone: 13, datum: "itrf2008", correct: true });
  assert.equal(baseTable(job, job.bases[0]).ground, false); // sin altura no corrige
  job.height = 1400;
  const corrected = baseTable(job, job.bases[0]);
  assert.equal(corrected.ground, true);
  near(corrected.rows[0].distance, 81.481 / corrected.factors.C, 0.001);
});

test("trabajo: borrar un punto limpia líneas y bases; una base nueva puede tomar lo que falta", () => {
  const job = createJob();
  const [a, b, c, d] = [[0, 0], [10, 0], [10, 10], [0, 10]].map(([n, e]) => addPoint(job, { n, e }));
  assert.equal(nextName(job), "5");
  connect(job, a.id, b.id);
  connect(job, b.id, a.id);
  connect(job, b.id, c.id);
  assert.equal(job.lines.length, 2);
  Object.assign(job.bases[0], { station: a.id, reference: b.id, excluded: [d.id] });
  addBase(job);
  keepUnassigned(job, 1);
  assert.deepEqual(job.bases[1].excluded, [a.id, b.id, c.id]);
  removePoint(job, b.id);
  assert.equal(job.lines.length, 0);
  assert.equal(job.bases[0].reference, null);
  assert.equal(baseTable(job, job.bases[0]), null);
  removeBase(job, 1);
  removeBase(job, 0);
  assert.equal(job.bases.length, 1);
  assert.equal(job.active, 0);
});

test("cursor: se pega a puntos y líneas, y respeta el ángulo recto", () => {
  const job = createJob();
  const a = addPoint(job, at(0, 0, "a")), b = addPoint(job, at(10, 10, "b"));
  connect(job, a.id, b.id);
  assert.equal(snap(job, at(0.2, 0.1), 0.5).id, a.id);
  const onLine = snap(job, at(5.2, 4.8), 0.5);
  assert.equal(onLine.kind, "line");
  near(onLine.n, 5, 1e-9);
  assert.equal(snap(job, at(5, 8), 0.5).kind, "free");
  assert.equal(snap(job, at(0.2, 0.1), 0.5, { moving: b.id }).kind, "free");
  // Perpendicular a la línea a-b (45°), no al norte
  const right = snap(job, at(16, 5), 0.5, { from: b, ortho: true });
  near(azimuth(b, right), 315, 1e-9);
  // Sin líneas, respecto al norte
  const alone = addPoint(job, at(100, 100, "c"));
  const north = snap(job, at(120, 103), 0.5, { from: alone, ortho: true });
  near(north.e, 100, 1e-9);
  near(north.n, 120, 1e-9);
});
