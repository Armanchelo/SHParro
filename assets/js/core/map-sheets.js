/*
 * INEGI map-sheet grid (1:250,000, 1:50,000 and 1:10,000): key ↔ limits, in degrees ITRF.
 *
 * E14A39F2 reads as: E = 4° latitude band, 14 = UTM zone (together, the 1:1,000,000 sheet);
 * A–D = quarter of that sheet; 39 = row 3, column 9 (15' × 20', the 1:50,000 sheet);
 * F = sixth (A B C / D E F); 2 = quarter (1 2 / 3 4), 3'45" × 3'20".
 * H13-10 (1:250,000) is sheet 10 of the 12 (3 columns, 1° × 2°) of the 1:1,000,000 sheet. INEGI
 * prints some coastal sheets joined (F13-1-4): here each number is its own sheet.
 * INEGI publishes no grid service; the formula matches the keys and centers of every sheet in
 * its elevation catalog (tests/map-sheets.test.mjs has a sample of them).
 */

const ROWS = 16; // 1:10,000 sheets per degree of latitude
const COLS = 18; // and of longitude
const KEY = /^([A-Z])(\d{2})([A-D])([1-8])([1-9])(?:([A-F])([1-4]))?$/;

/** ArMAPS → CEM: sheet to look up. sessionStorage when CEM opens; channel if it was already open. */
export const SHEET_HANDOFF_KEY = "shparro.sheet.handoff";
export const SHEET_CHANNEL = "shparro-sheet";

/** Sheets per degree, by scale. */
const KEY_250K = /^([A-Z])(\d{2})-(1[0-2]|[1-9])$/;
const SCALES = { "250k": { rows: 1, cols: 0.5 }, "10k": { rows: ROWS, cols: COLS }, "50k": { rows: 4, cols: 3 } };

/** Key of the sheet that contains a point (northern hemisphere). */
export function sheetAt(lat, lon, scale = "10k") {
  const row = Math.floor(lat * ROWS);
  const col = Math.floor((lon + 180) * COLS);
  const band = String.fromCharCode(65 + Math.floor(row / (4 * ROWS)));
  const zone = String(Math.floor(col / (6 * COLS)) + 1).padStart(2, "0");
  const down = 4 * ROWS - 1 - row % (4 * ROWS); // rows are counted from the north
  const right = col % (6 * COLS);
  if (scale === "250k") return `${band}${zone}-${Math.floor(down / ROWS) * 3 + Math.floor(right / (2 * COLS)) + 1}`;
  const row50 = Math.floor(down / 4);
  const col50 = Math.floor(right / 6);
  const key50 = `${band}${zone}${"ABCD"[(row50 >= 8 ? 2 : 0) + (col50 >= 9 ? 1 : 0)]}${row50 % 8 + 1}${col50 % 9 + 1}`;
  if (scale === "50k") return key50;
  const r = down % 4;
  const c = right % 6;
  return `${key50}${"ABCDEF"[Math.floor(r / 2) * 3 + Math.floor(c / 2)]}${r % 2 * 2 + c % 2 + 1}`;
}

/** { south, west, north, east } of a key of any scale; null if the key is not valid. */
export function sheetBounds(key) {
  const text = String(key).trim().toUpperCase();
  const small = KEY_250K.exec(text);
  if (small) {
    const index = Number(small[3]) - 1;
    const top = (small[1].charCodeAt(0) - 64) * 4 - Math.floor(index / 3);
    const left = (Number(small[2]) - 1) * 6 - 180 + index % 3 * 2;
    return { south: top - 1, west: left, north: top, east: left + 2 };
  }
  const parts = KEY.exec(text);
  if (!parts) return null;
  const [, band, zone, quarter, row, column, sixth, digit] = parts;
  const q = "ABCD".indexOf(quarter);
  let down = ((q >> 1) * 8 + Number(row) - 1) * 4;
  let right = ((q & 1) * 9 + Number(column) - 1) * 6;
  if (sixth) {
    const s = "ABCDEF".indexOf(sixth);
    down += Math.floor(s / 3) * 2 + (Number(digit) - 1 >> 1);
    right += s % 3 * 2 + (Number(digit) - 1 & 1);
  }
  const [height, width] = sixth ? [1, 1] : [4, 6];
  const north = (band.charCodeAt(0) - 64) * 4 - down / ROWS;
  const col = (Number(zone) - 1) * 6 * COLS + right;
  return { south: north - height / ROWS, west: col / COLS - 180, north, east: (col + width) / COLS - 180 };
}

/** Sheets that touch a view: [{ key, bounds }]. */
export function sheetsIn({ south, west, north, east }, scale = "10k") {
  const { rows, cols } = SCALES[scale];
  const sheets = [];
  for (let r = Math.floor(south * rows); r < north * rows; r++) {
    for (let c = Math.floor(west * cols); c < east * cols; c++) {
      const key = sheetAt((r + 0.5) / rows, (c + 0.5) / cols, scale);
      sheets.push({ key, bounds: sheetBounds(key) });
    }
  }
  return sheets;
}
