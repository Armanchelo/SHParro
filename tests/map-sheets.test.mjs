import assert from "node:assert/strict";
import { test } from "node:test";
import { sheetAt, sheetBounds, sheetsIn } from "../assets/js/core/map-sheets.js";

// Key and center [lat, lon] published by INEGI (elevacionesmex: getFormato10k.do and getFormato50k.do).
// Sample taken on 2026-12-27; that day the formula matched all 26,334 + 2,350 sheets.
const OFFICIAL = [
  ["D14B15B1", 15.968753, -97.527778],
  ["E13B28F3", 19.531253, -102.416667],
  ["E14A22B3", 19.656253, -101.527778],
  ["E14A79D3", 18.281253, -99.305556],
  ["E14B45A1", 19.218753, -97.638889],
  ["E14B76A2", 18.468753, -97.25],
  ["E14D19F3", 17.781253, -96.083333],
  ["E14D75E4", 16.281253, -97.472222],
  ["E15A89C4", 18.156253, -93.027778],
  ["E15B85C2", 18.218753, -91.361111],
  ["E15C33B2", 17.468753, -95.138889],
  ["E15C76A4", 16.406253, -94.25],
  ["E15D53A2", 16.968753, -92.25],
  ["F13A48E2", 23.093754, -105.472222],
  ["F13B78D2", 22.343754, -102.583333],
  ["F13D39F1", 21.343753, -102.083333],
  ["F13D78E4", 20.281253, -102.472222],
  ["F14A38F1", 23.343754, -99.416667],
  ["F14B33C2", 23.468754, -98.027778],
  ["F14C24F2", 21.593753, -100.694445],
  ["F14C71A1", 20.468753, -101.972222],
  ["F14D33F1", 21.343753, -98.083333],
  ["F16C49C3", 21.156253, -87.083333],
  ["G12A22C3", 27.656254, -113.416667],
  ["G12B47E4", 27.031254, -108.805556],
  ["G12C66C3", 24.656254, -112.083333],
  ["G13A18D4", 27.781254, -105.583333],
  ["G13B84D4", 26.031254, -103.916667],
  ["G13C85F1", 24.093754, -106.416667],
  ["G14A15E1", 27.843754, -100.527778],
  ["G14A54D2", 26.843754, -100.916667],
  ["G14A87D4", 26.031254, -99.916667],
  ["G14C35A1", 25.468754, -100.638889],
  ["G14C67E1", 24.593754, -99.861111],
  ["G14D24D3", 25.531254, -97.972222],
  ["G14D73F4", 24.281254, -98.027778],
  ["H11B56E4", 30.781255, -115.138889],
  ["H12A11A4", 31.906255, -113.916667],
  ["H12A49D4", 31.031255, -111.25],
  ["H12B33E4", 31.281255, -110.138889],
  ["H12B63F3", 30.531255, -110.083333],
  ["H12C25E2", 29.593755, -112.472222],
  ["H12D17B1", 29.968755, -108.861111],
  ["H13A41E3", 31.031255, -107.861111],
  ["H13A84A3", 30.156255, -106.972222],
  ["H13C63E2", 28.593755, -107.138889],
  ["H13D41B1", 29.218755, -104.861111],
  ["H14C75A4", 28.406254, -100.583333],
  ["D14B14", 15.875038, -97.833333],
  ["E13B89", 18.125044, -102.166667],
  ["E14B36", 19.375047, -97.166667],
  ["E14D21", 17.625043, -98.833333],
  ["E15B55", 18.875046, -91.5],
  ["E15C83", 16.125039, -95.166666],
  ["E16A47", 19.125047, -87.833333],
  ["F13B24", 23.625059, -103.833333],
  ["F13D35", 21.375053, -103.5],
  ["F14A63", 22.625056, -101.166667],
  ["F14C55", 20.875052, -100.5],
  ["F16C32", 21.375053, -89.5],
  ["G12A54", 26.875069, -112.833332],
  ["G12C67", 24.625062, -111.833333],
  ["G13A77", 26.375067, -105.833333],
  ["G13C25", 25.625065, -106.499999],
  ["G13D54", 24.875063, -103.833333],
  ["G14A87", 26.125066, -99.833332],
  ["G14D34", 25.375065, -97.833333],
  ["H11D48", 29.125075, -114.5],
  ["H12B67", 30.62508, -108.833333],
  ["H12D38", 29.375076, -108.5],
  ["H13A77", 30.375079, -105.833333],
  ["H13D31", 29.375076, -104.833333]
];

test("keys and centers match INEGI's catalog", () => {
  for (const [key, lat, lon] of OFFICIAL) {
    assert.equal(sheetAt(lat, lon, key.length === 8 ? "10k" : "50k"), key);
    const b = sheetBounds(key);
    // INEGI's center is the middle of the sheet in Web Mercator: it differs a little in latitude.
    assert.ok(Math.abs((b.south + b.north) / 2 - lat) < 0.0005 && Math.abs((b.west + b.east) / 2 - lon) < 0.00001, key);
  }
});

test("limits of a known sheet, invalid keys and shared edges", () => {
  assert.deepEqual(sheetBounds("e14a39"), { south: 19.25, west: -180 + 242 / 3, north: 19.5, east: -99 });
  for (const key of ["", "E14A39F5", "E14A39G1", "E14E39", "E14A90", "E14A39F"]) assert.equal(sheetBounds(key), null, key);
  assert.equal(sheetAt(19.5, -99, "50k"), "E14B21"); // a corner belongs to the sheet to its north-east
});

test("1:250,000 sheets contain the city they are named after", () => {
  // Names from INEGI's series II (archive.eol.ucar.edu/projects/name/science_planning/MX_maps).
  const cities = { "H13-10": [28.635, -106.089], "H13-1": [31.69, -106.424], "F13-6": [22.775, -102.572], "F13-9": [21.885, -102.291],
    "F13-8": [21.504, -104.895], "F14-4": [22.156, -100.985], "F14-7": [21.019, -101.257], "G13-5": [26.932, -105.666], "G12-11": [24.142, -110.313], "G12-9": [25.79, -108.99] };
  for (const [key, [lat, lon]] of Object.entries(cities)) {
    assert.equal(sheetAt(lat, lon, "250k"), key);
    const b = sheetBounds(key);
    assert.ok(lat >= b.south && lat < b.north && lon >= b.west && lon < b.east && b.north - b.south === 1 && b.east - b.west === 2, key);
  }
  for (const key of ["H13-0", "H13-13", "H13-"]) assert.equal(sheetBounds(key), null);
  assert.equal(new Set(sheetsIn({ south: 28, west: -108, north: 32, east: -102 }, "250k").map(sheet => sheet.key)).size, 12);
});

test("the sheets of a view cover it without repeats", () => {
  const keys = sheetsIn({ south: 19.2501, west: -99.3332, north: 19.4999, east: -99.0001 }).map(sheet => sheet.key);
  assert.equal(new Set(keys).size, 24);
  assert.ok(keys.every(key => key.startsWith("E14A39")));
});
