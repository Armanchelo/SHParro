/*
 * INEGI sheet grids as a Leaflet layer, drawn in the browser from the key formula (map-sheets.js).
 * Used by ArMAPS and the CEM viewer. Labels: .sp-sheet-label in components.css.
 */
import { sheetsIn } from "./map-sheets.js";

const MEXICO = { south: 14, west: -119, north: 33, east: -86 }; // outside, the keys mean nothing
export const inMexico = (lat, lon) => lat >= MEXICO.south && lat <= MEXICO.north && lon >= MEXICO.west && lon <= MEXICO.east;

/** minZoom: below it the keys do not fit inside their sheets. */
export const GRIDS = {
  "250k": { label: "1:250,000", minZoom: 6, color: "#8a4b08", weight: 2.6 },
  "50k": { label: "1:50,000", minZoom: 8, color: "#7b2d8b", weight: 2.2 },
  "10k": { label: "1:10,000", minZoom: 11, color: "#1f5fbf", weight: 1.1 }
};

/** Layer group that redraws the sheets in view after each move. */
export function createGridOverlay(map, scale, { pane, opacity = 1, onDraw = () => {} }) {
  const { minZoom, color, weight } = GRIDS[scale];
  const group = L.layerGroup();
  let current = opacity;

  function draw() {
    group.clearLayers();
    if (map.getZoom() < minZoom) return;
    const view = map.getBounds().pad(0.1);
    const sheets = sheetsIn({
      south: Math.max(view.getSouth(), MEXICO.south), west: Math.max(view.getWest(), MEXICO.west),
      north: Math.min(view.getNorth(), MEXICO.north), east: Math.min(view.getEast(), MEXICO.east)
    }, scale);
    // Each sheet contributes its south and west sides: shared sides are drawn once.
    const lines = sheets.map(({ bounds: b }) => [[b.south, b.east], [b.south, b.west], [b.north, b.west]]);
    const common = { pane, interactive: false };
    // White edge below the line, so it reads on satellite images and on dark basemaps.
    group.addLayer(L.polyline(lines, { ...common, color: "#fff", weight: weight + 2, opacity: current * 0.6 }));
    group.addLayer(L.polyline(lines, { ...common, color, weight, opacity: current }));
    sheets.forEach(({ key, bounds: b }) => group.addLayer(L.marker([(b.south + b.north) / 2, (b.west + b.east) / 2], {
      ...common, keyboard: false, opacity: current,
      icon: L.divIcon({ className: `sp-sheet-label sp-sheet-label--${scale}`, html: `<span>${key}</span>`, iconSize: [0, 0] })
    })));
    onDraw();
  }

  group.setOpacity = value => { current = value; draw(); };
  group.on("add", () => { map.on("moveend", draw); draw(); });
  group.on("remove", () => map.off("moveend", draw));
  return group;
}
