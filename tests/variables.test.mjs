// Variables: qué sirve en cada campo, conversiones y que nada pierda precisión. Correr con: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { asList, changedSince, describe, deviceName, findTransformed, fingerprint, fits, pointsFor, withIds } from "../assets/js/core/variables.js";
import { clearPoints, createJob, importPoints } from "../tools/stakeout/job.js";
import { resultVariable } from "../tools/tran-all/variable.js";
import { elevationVariable, heightsAt } from "../tools/cem-elevation/variable.js";
import { addPoints, jobFrom } from "../tools/altimetry/survey.js";
import { figureVariable, stationVariable } from "../tools/armaps/variable.js";
import { transformList } from "../assets/js/core/datum-change.js";

const utm = (zone = 13, datum = "itrf2008") => ({ kind: "utm", zone, datum });
const list = (system, points) => ({ id: "v", revision: 1, type: "points", name: "Lote", system, data: { points: withIds(points) } });
const need = (system = null, extra = {}) => ({ types: ["points"], kind: "utm", zones: [11, 12, 13, 14, 15, 16], system, ...extra });
const P = { name: "V-1", n: 3170000.1234567, e: 400000.7654321 };

test("los 40 puntos de TRAN-ALL entran a Replanteo idénticos, también al elegir algunos", () => {
  const points = Array.from({ length: 40 }, (_, i) => ({
    id: `P${i}`, status: "transformado", source: { easting: 4e5 + i, northing: 31e5, z: 1500 + i },
    target: { easting: 400000.123456789 + i / 7, northing: 3170000.987654321 + i / 3 }, target_height: 1500.1234 + i
  }));
  points.push({ id: "MAL", status: "bloqueado", source: {} });
  const config = { source_frame: "itrf92", target_frame: "itrf2008", zone: 13, z_type: "ellipsoidal" };
  const variable = { id: "v", revision: 3, ...JSON.parse(JSON.stringify(resultVariable({ points, configuration: config, route: ["TRANITRF"] }))) };
  assert.equal(variable.data.points.length, 40);
  const fit = fits(variable, need());
  assert.ok(fit.ok && !fit.note);
  const job = createJob();
  const some = { ...variable, data: { points: variable.data.points.filter((_, i) => i % 2) } };
  assert.equal(importPoints(job, pointsFor(some, fit.system)), 20);
  job.points.forEach((point, i) => {
    const { northing, easting } = points[2 * i + 1].target;
    assert.deepEqual([point.n, point.e], [northing, easting]);
    assert.deepEqual(point.from, { variable: "v", point: point.name, revision: 3, n: northing, e: easting });
  });
  assert.equal(importPoints(job, pointsFor(some, fit.system)), 0); // otra vez no los duplica
  const last = job.nextId;
  clearPoints(job);
  importPoints(job, pointsFor(some, fit.system));
  assert.equal(job.points[0].id, last); // reemplazar no reutiliza ids
});

test("cada altura de TRAN-ALL dice su tipo; la que no se transformó no se hace pasar por buena", () => {
  const type = (z_type, route, target_height) => resultVariable({
    points: [{ id: "A", status: "transformado", source: { easting: 1, northing: 2, z: 9 }, target: { easting: 1, northing: 2 }, target_height }],
    configuration: { source_frame: "nad27", target_frame: "itrf92", zone: 13, z_type }, route
  }).data.points[0].heights[0];
  assert.deepEqual(type("ellipsoidal", ["TRANITRF"], 9.5), { value: 9.5, type: "ellipsoidal", reference: "TRANITRF" });
  assert.equal(type("ellipsoidal", ["TRANINV"]).type, null);
  assert.equal(type("orthometric", ["TRANINV"]).type, "orthometric");
  assert.equal(type("unconfirmed", []).type, null);
  assert.equal(resultVariable({ points: [{ id: "A", status: "bloqueado" }], configuration: { target_frame: "itrf92" }, route: [] }), null);
});

test("sin el mismo datum o con coordenadas locales no entra, y dice por qué", () => {
  const local = list({ kind: "local" }, [P]);
  assert.match(fits(list(utm(13, "wgs84"), [P]), need(utm())).reason, /WGS84.*ITRF2008.*INEGI no publica/);
  assert.match(fits(local, need(utm())).reason, /locales/);
  assert.match(fits(list(utm(), [P]), need({ kind: "local" })).reason, /locales/);
  assert.match(fits(local, need(null, { local: false })).reason, /su zona y datum/);
  assert.match(fits(list(utm(13, "wgs84"), [P]), need(null, { datums: ["itrf92"] })).reason, /WGS84/);
  assert.match(fits(list(utm(10), [P]), need()).reason, /zona UTM 10/);
  assert.match(fits({ type: "number", data: { value: 1, unit: "m" } }, need()).reason, /puntos/);
  const height = quantity => fits({ type: "number", data: { value: 1, unit: "m", quantity } }, { types: ["number"], quantities: ["orthometric"] });
  assert.ok(height("orthometric").ok);
  assert.ok(!height("ellipsoidal").ok && !height(null).ok);
});

test("otra zona o latitud y longitud se convierten, lo dicen y regresan al mismo lugar", () => {
  assert.match(fits(list(utm(13), [P]), need(utm(12))).reason, /precisión/); // a 5° del meridiano de la 12
  const variable = list(utm(13), [{ ...P, e: 210000 }]); // orilla de la 13
  const fit = fits(variable, need(utm(12)));
  assert.match(fit.note, /zona 12/);
  const back = list(utm(12), pointsFor(variable, fit.system));
  const [point] = pointsFor(back, fits(back, need(utm(13))).system);
  assert.ok(Math.hypot(point.n - P.n, point.e - 210000) < 1e-3);
  const geographic = list({ kind: "geographic", datum: "itrf2008" }, pointsFor(variable, { kind: "geographic", datum: "itrf2008" }));
  assert.ok(!("n" in geographic.data.points[0]));
  const empty = fits(geographic, need());
  assert.deepEqual(empty.system, utm(13)); // el trabajo vacío toma la zona de sus puntos
  const [again] = pointsFor(geographic, empty.system);
  assert.ok(Math.hypot(again.n - P.n, again.e - 210000) < 1e-3);
  assert.equal(fits(geographic, need(null, { kind: undefined })).system.kind, "geographic");
});

test("otro datum se transforma con INEGI si hay ruta; si INEGI falla no entra nada", async t => {
  const variable = list(utm(13, "nad27"), [{ ...P, heights: [{ value: 1500, type: "orthometric" }] }, { name: "V-2", n: 3170010, e: 400010, heights: [{ value: 9, type: "ellipsoidal" }] }]);
  const fit = fits(variable, need(utm(13, "itrf92")));
  assert.deepEqual(fit.transform, { from: "nad27", to: "itrf92" });
  assert.match(fit.note, /INEGI/);
  assert.deepEqual(fits(variable, need(null, { datums: ["itrf2008", "wgs84"] })).transform, { from: "nad27", to: "itrf2008" });
  const step = { zone: 13, from: "nad27", to: "itrf92" };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_, { body }) => {
    const { x, y } = JSON.parse(body);
    if (++calls === 99) throw new TypeError("network");
    return new Response(JSON.stringify([{ proy: "utm", nad27: { x, y }, itrf92: { x: x - 50, y: y + 200 } }]));
  });
  const moved = await transformList(variable.data.points, step);
  assert.deepEqual([moved[0].n, moved[0].e, moved[0].name], [P.n + 200, P.e - 50, "V-1"]);
  assert.equal(moved[0].heights[0].type, "orthometric"); // la elevación no depende del datum horizontal
  assert.equal(moved[1].heights[0].type, null); // una elipsoidal de NAD27 ya no vale en ITRF92
  t.mock.method(globalThis, "fetch", async () => new Response("caído", { status: 503 }));
  await assert.rejects(transformList(variable.data.points, step), /503|JSON/);
  // La misma versión ya transformada se reutiliza; otra versión, no.
  const linked = { ...list(utm(13, "itrf92"), moved), origin: { from: "v", revision: 1 } };
  const wanted = { ...variable, data: { points: [variable.data.points[1]] } };
  assert.deepEqual(findTransformed(wanted, { zone: 13, datum: "itrf92" }, [linked]).points, [linked.data.points[1]]);
  assert.equal(findTransformed({ ...wanted, revision: 2 }, { zone: 13, datum: "itrf92" }, [linked]), null);
  assert.equal(findTransformed(wanted, { zone: 12, datum: "itrf92" }, [linked]), null);
});

test("las alturas no se confunden: elipsoidal, elevación y sin tipo", () => {
  const with_ = (...types) => list(utm(), types.map((type, i) => ({ ...P, name: `V-${i}`, heights: [{ value: 1400 + i * 10, type }] })));
  const height = { types: ["number"], quantities: ["orthometric"] };
  assert.deepEqual([fits(with_("orthometric", "orthometric"), height).value, fits(with_("orthometric", "orthometric"), height).note], [1405, "Es el promedio de 2 puntos."]);
  assert.match(fits(with_("ellipsoidal"), height).reason, /no traen elevación/);
  assert.ok(fits(with_(null), height).askHeight);
  const survey = need(null, { heights: "orthometric" });
  assert.ok(fits(with_("orthometric"), survey).ok);
  assert.match(fits(with_("ellipsoidal"), survey).reason, /elipsoidal/);
  assert.match(fits(list(utm(), [P]), survey).reason, /sin elevación/);
  assert.ok(fits(with_(null), survey).askHeight);
  assert.ok(!fits(with_(null), need()).askHeight); // Replanteo no usa Z: no pregunta
});

test("el CEM devuelve los puntos con sus coordenadas originales y cada altura con su origen", () => {
  const heights = heightsAt({ elevation: 1400.5, n: -25, measured: 1376, resolution: 30 });
  assert.deepEqual(heights.map(({ value, type }) => [value, type]), [[1401, "orthometric"], [1400.5, "orthometric"], [1376, "ellipsoidal"], [1375.5, "ellipsoidal"]]);
  assert.deepEqual(heightsAt({ elevation: null, n: -25, measured: null, resolution: 30 }), []);
  const source = { point: { ...P, id: "V-1", from: { variable: "v" } }, system: utm() };
  const kept = elevationVariable([{ name: "V-1", lat: 28, lon: -106, heights, source }], 30);
  assert.deepEqual([kept.system, kept.data.points[0].n, kept.data.points[0].from], [utm(), P.n, undefined]);
  const mixed = elevationVariable([{ name: "V-1", lat: 28, lon: -106, heights, source }, { name: "F", lat: 28, lon: -106, heights, source: null }], 30);
  assert.deepEqual([mixed.system.kind, mixed.data.points[0].lat], ["geographic", 28]);
  assert.equal(elevationVariable([{ name: "x", heights: [] }], 30), null);
});

test("avisa si la variable cambió, y no si se borró o se dejó así", () => {
  const variable = list(utm(), [{ ...P, heights: [{ value: 1400, type: "orthometric" }] }]);
  const [point] = pointsFor(variable, utm());
  const used = [{ key: 1, name: "V-1", from: point.from }];
  assert.equal(changedSince(used, () => variable).length, 0);
  const moved = list(utm(), [{ ...P, n: P.n + 1 }]);
  assert.equal(changedSince(used, () => moved)[0].point.n, P.n + 1);
  assert.equal(changedSince(used, () => ({ ...moved, deleted: "2027" })).length, 0);
  assert.equal(changedSince(used, () => null).length, 0);
  // Altimetría también sigue la elevación; una altura suelta, su valor.
  assert.equal(changedSince([{ key: 1, from: { ...point.from, z: 1400 } }], () => variable).length, 0);
  assert.equal(changedSince([{ key: 1, from: { ...point.from, z: 1399 } }], () => variable).length, 1);
  assert.equal(changedSince([{ key: "h", from: { variable: "v", value: 1432.5 } }], () => ({ type: "number", data: { value: 1433.1 } }))[0].value, 1433.1);
});

test("agregar puntos a Altimetría no reutiliza ids ni toca los pares que ya había", () => {
  const at = (id, e, z) => ({ id, name: `${id}`, e, n: 0, z });
  const job = jobFrom([at(1, 0, 10), at(2, 0.1, 10.2), at(3, 50, 9)]);
  job.pairs = []; // la persona lo deshizo
  addPoints(job, [at(1, 0.05, 10.5), at(2, 80, 9), at(3, 80.1, 9.2)]);
  assert.deepEqual(job.points.map(({ id }) => id), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(job.pairs, [[6, 5]]);
});

test("ids estables con nombres repetidos, huella y textos", () => {
  assert.deepEqual(withIds([{ name: "A" }, { name: "A" }, { name: "B" }]).map(({ id }) => id), ["A", "A#2", "B"]);
  assert.equal(fingerprint({ a: [1, 2] }), fingerprint({ a: [1, 2] }));
  assert.notEqual(fingerprint({ a: [1, 2] }), fingerprint({ a: [2, 1] }));
  assert.equal(describe(list(utm(), [P])), "1 punto · UTM zona 13 · ITRF2008");
  assert.equal(describe({ type: "number", data: { value: 1432.5, unit: "m", quantity: "orthometric" } }), "1,432.500 m · elevación sobre el nivel del mar");
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18)", true), "iPhone");
  assert.equal(deviceName("Mozilla/5.0 (Windows NT 10.0)", false), "PC con Windows");
});

test("una figura, una estación y una superficie entran como puntos; una carta no", () => {
  const figure = { id: "f", revision: 1, ...figureVariable({ shape: "polygon", name: "Predio", about: "Área 1 ha", points: [{ lat: 28.6, lon: -106.1 }, { lat: 28.6, lon: -106.09 }, { lat: 28.61, lon: -106.1 }], measures: [] }) };
  const fit = fits(figure, need());
  assert.ok(fit.ok);
  assert.deepEqual([fit.system.zone, fit.system.datum], [13, "wgs84"]);
  assert.equal(pointsFor(asList(figure, need()), fit.system).length, 3);
  assert.match(fits(figure, need(utm())).reason, /INEGI no publica/); // trazada en WGS84, no entra a un trabajo ITRF2008
  const station = { id: "s", revision: 1, ...stationVariable({ code: "CHI3", place: "Chihuahua", lat: 28.6, lon: -106.1, height: 1413.2 }) };
  assert.ok(fits(station, need(utm())).ok);
  assert.ok(!fits(station, need(null, { heights: "orthometric" })).ok); // su altura es elipsoidal
  const job = { points: [{ id: 1, name: "A", n: 3170000, e: 400000, z: 1400 }, { id: 2, name: "A", n: 3170010, e: 400000, z: 1402 }] };
  const surface = { id: "p", revision: 2, type: "surface", system: utm(), data: { job } };
  assert.equal(fits(surface, { types: ["number"], quantities: ["orthometric"] }).value, 1401);
  assert.ok(fits(surface, need(utm(), { types: ["points", "surface"] })).ok);
  const [first] = pointsFor(asList(surface, need()), utm());
  assert.deepEqual([first.n, first.e, first.heights[0].value], [3170000, 400000, 1400]);
  assert.equal(changedSince([{ key: 1, name: "A", from: { ...first.from, e: 1 } }], () => surface).length, 1);
  assert.match(fits({ ...surface, system: undefined }, need()).reason, /qué coordenadas/);
  const sheet = { type: "sheet", data: { key: "H13C46A1", about: "Carta" } };
  assert.ok(!fits(sheet, need()).ok && fits(sheet, { types: ["points", "sheet"] }).ok);
});
