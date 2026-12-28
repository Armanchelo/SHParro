/*
 * Mexican gravimetric geoid GGM10 (INEGI): undulation N, so H = h − N
 * (H: height above the geoid; h: ellipsoidal height, GRS80, ITRF2008 epoch 2010.0).
 * INEGI estimates its error at about 20 cm. Same grid and bilinear interpolation as Mary.
 * Source: D. Avalos Naranjo (2010), https://doi.org/10.5880/isg.2010.001, CC BY 4.0, distributed
 * by ISG. Converted to 16-bit integers in centimeters, rows north to south.
 */
const ROWS = 456;
const COLS = 792;
const NORTH = 32 + 58.75 / 60;
const WEST = -(118 + 58.75 / 60);
const PER_DEGREE = 24; // 2.5'

/** Grid (little-endian int16 bytes) → function (lat, lon) → N in meters, or null outside the grid. */
export function createGeoid(buffer) {
  if (buffer.byteLength !== ROWS * COLS * 2) throw new Error("La malla del geoide está incompleta.");
  const view = new DataView(buffer);
  const at = (row, col) => view.getInt16((row * COLS + col) * 2, true);
  return (lat, lon) => {
    const y = (NORTH - lat) * PER_DEGREE;
    const x = (lon - WEST) * PER_DEGREE;
    const row = Math.floor(y);
    const col = Math.floor(x);
    if (!(row >= 0 && row < ROWS - 1 && col >= 0 && col < COLS - 1)) return null;
    const dy = y - row;
    const dx = x - col;
    const top = at(row, col) * (1 - dx) + at(row, col + 1) * dx;
    const bottom = at(row + 1, col) * (1 - dx) + at(row + 1, col + 1) * dx;
    return (top * (1 - dy) + bottom * dy) / 100;
  };
}

let loading = null;

/** Downloads the grid (460 KB) the first time it is needed. */
export function loadGeoid() {
  loading ||= (async () => {
    const response = await fetch(new URL("../../data/ggm10.bin.gz", import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return createGeoid(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  })().catch(error => { loading = null; throw error; });
  return loading;
}
