// Variables: qué sirve en cada campo, conversiones y que nada pierda precisión. Correr con: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { describe, deviceName, fingerprint, fits, pointsFor, withIds } from "../assets/js/core/variables.js";
import { clearPoints, createJob, importPoints } from "../tools/stakeout/job.js";
import { resultVariable } from "../tools/tran-all/variable.js";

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
  assert.match(fits(list(utm(13, "nad27"), [P]), need(utm())).reason, /NAD27.*ITRF2008/);
  assert.match(fits(local, need(utm())).reason, /locales/);
  assert.match(fits(list(utm(), [P]), need({ kind: "local" })).reason, /locales/);
  assert.match(fits(local, need(null, { local: false })).reason, /zona UTM/);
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

test("ids estables con nombres repetidos, huella y textos", () => {
  assert.deepEqual(withIds([{ name: "A" }, { name: "A" }, { name: "B" }]).map(({ id }) => id), ["A", "A#2", "B"]);
  assert.equal(fingerprint({ a: [1, 2] }), fingerprint({ a: [1, 2] }));
  assert.notEqual(fingerprint({ a: [1, 2] }), fingerprint({ a: [2, 1] }));
  assert.equal(describe(list(utm(), [P])), "1 punto · UTM zona 13 · ITRF2008");
  assert.equal(describe({ type: "number", data: { value: 1432.5, unit: "m", quantity: "orthometric" } }), "1,432.500 m · elevación sobre el nivel del mar");
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18)", true), "iPhone");
  assert.equal(deviceName("Mozilla/5.0 (Windows NT 10.0)", false), "PC con Windows");
});
