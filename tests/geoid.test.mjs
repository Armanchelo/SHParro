import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { test } from "node:test";
import { createGeoid } from "../assets/js/core/geoid.js";

const bytes = gunzipSync(readFileSync(new URL("../assets/data/ggm10.bin.gz", import.meta.url)));
const geoid = createGeoid(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

// [lat, lon, N] computed by Mary (mary/calc/geodesy.py), an independent implementation.
const FROM_MARY = [
  [28.64, -106.08, -24.27900000000001],
  [31.7, -106.45, -24.690800000000003],
  [27.75, -107.63, -24.12959999999998],
  [19.4326, -99.1332, -5.496865126399996],
  [20.98, -89.62, -13.190076000000007],
  [32.5, -117.02, -35.34869999999994],
  [14.53, -92.2, -4.059119999999992],
  [25.67, -100.31, -19.11795600000004]
];

test("undulation matches Mary's", () => {
  for (const [lat, lon, n] of FROM_MARY) assert.ok(Math.abs(geoid(lat, lon) - n) < 1e-9, `${lat}, ${lon}`);
});

test("a grid node keeps the published value, and outside the grid there is none", () => {
  // First value of the ISG file: 32°58'45" N, 118°58'45" W → -38.15 m.
  assert.ok(Math.abs(geoid(32 + 58.75 / 60 - 1e-9, -(118 + 58.75 / 60) + 1e-9) + 38.15) < 1e-4);
  for (const [lat, lon] of [[33.5, -106], [13, -92], [20, -120], [20, -80], [NaN, -100]]) assert.equal(geoid(lat, lon), null);
  assert.throws(() => createGeoid(new ArrayBuffer(10)));
});
