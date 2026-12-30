// Conversión UTM, factor de escala y convergencia contra ejemplos publicados.
import test from "node:test";
import assert from "node:assert/strict";
import { ELLIPSOIDS, geographicToUtm, utmToGeographic, gridFactors, formatDms, formatDmm } from "../assets/js/core/geodesy.js";
import { neighborZone, pointFacts } from "../assets/js/core/point-info.js";

const near = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected}`);
const dms = (d, m, s) => Math.sign(d) * (Math.abs(d) + m / 60 + s / 3600);

test("Snyder (1987), ejemplo numérico: Clarke 1866, 40°30' N, 73°30' O, zona 18", () => {
  const options = { ellipsoid: ELLIPSOIDS.clarke1866 };
  const { easting, northing } = geographicToUtm(40.5, -73.5, 18, options);
  near(easting - 500000, 127106.5, 0.05);
  near(northing, 4484124.4, 0.05);
  near(gridFactors(40.5, -73.5, 18, options).k, 0.9997989, 5e-8);
});

test("Flinders Peak (manual técnico de GDA): zona 55, GRS80", () => {
  const latitude = dms(-37, 57, 3.7203), longitude = dms(144, 25, 29.5244);
  const { easting, northing } = geographicToUtm(latitude, longitude, 55);
  near(easting, 273741.297, 0.001);
  near(northing, 5796489.777, 0.001);
  const { k, convergence } = gridFactors(latitude, longitude, 55);
  near(k, 1.00023056, 1e-8);
  // El manual da −1°35'03.65" con el signo contrario al de aquí.
  near(convergence, dms(1, 35, 3.65), 0.01 / 3600);
});

test("la convergencia coincide con girar el norte verdadero en la cuadrícula", () => {
  const a = geographicToUtm(28, -103.5, 13), b = geographicToUtm(28.0001, -103.5, 13);
  // Rumbo de cuadrícula del norte verdadero = −convergencia
  near(-Math.atan2(b.easting - a.easting, b.northing - a.northing) * 180 / Math.PI, gridFactors(28, -103.5, 13).convergence, 1e-5);
  const back = utmToGeographic(a.easting, a.northing, 13);
  near(back.latitude, 28, 1e-8);
  near(back.longitude, -103.5, 1e-8);
});

test("los formatos redondean antes de separar", () => {
  assert.equal(formatDms(-19.99999999, 2), `-20° 0' 0.00"`);
  assert.equal(formatDms(-19.5), `-19° 30' 0.000000"`);
  assert.equal(formatDmm(-0.99999999999), `-1° 0.000000'`);
});

test("datos del punto: zona vecina solo cerca del borde y cartas solo en México", () => {
  assert.equal(neighborZone(-105, 13), null);
  assert.equal(neighborZone(-102.2, 13), 14);
  assert.equal(neighborZone(-107.9, 13), 12);
  const facts = Object.fromEntries(pointFacts(19.4326, -99.1332, 14));
  assert.equal(facts["Carta 1:50,000"], "E14A39");
  assert.ok(!("Carta 1:50,000" in Object.fromEntries(pointFacts(40.5, -73.5, 18))));
});

test("Cielo GNSS: el cono de visión pasa por los puntos que se ven a la elevación de la máscara", async () => {
  const { pointInView } = await import("../tools/gnss-sky/globe.js");
  const xyz = (lat, lng, radius) => [Math.cos(lat) * Math.cos(lng), Math.cos(lat) * Math.sin(lng), Math.sin(lat)].map(v => v * radius);
  const D = Math.PI / 180, R = 6371, here = { lat: 28.64, lon: -106.08 };
  const up = xyz(here.lat * D, here.lon * D, 1), base = up.map(v => v * R);
  for (const mask of [10, 15, 20]) for (const azimuth of [0, 90, 215]) for (const altitude of [500, 20200]) {
    const [lat, lng] = pointInView(here, azimuth, mask, altitude);
    const ray = xyz(lat * D, lng * D, R + altitude).map((v, i) => v - base[i]);
    const elevation = Math.asin(ray.reduce((sum, v, i) => sum + v * up[i], 0) / Math.hypot(...ray)) / D;
    assert.ok(Math.abs(elevation - mask) < 1e-6, `${mask}° ${azimuth}° ${altitude} km → ${elevation}`);
  }
  assert.ok(pointInView(here, 0, 15, 20200)[0] > here.lat); // azimut 0: hacia el norte
  assert.ok(pointInView(here, 90, 15, 500)[1] > here.lon); // azimut 90: hacia el este
});
