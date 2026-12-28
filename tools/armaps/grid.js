/*
 * ArMAPS: INEGI sheet grids (1:50,000 and 1:10,000), drawn in the browser from the key formula
 * (core/map-sheets.js), and the popup of the sheet that was clicked.
 */
import { html, render } from "../../assets/js/core/dom.js";
import { icon } from "../../assets/js/core/icons.js";
import { flashLabel, toast } from "../../assets/js/core/ui.js";
import { copyText } from "../../assets/js/core/io.js";
import { hubAvailable, hubJson } from "../../assets/js/core/hub.js";
import { sheetAt, sheetBounds, sheetsIn, SHEET_HANDOFF_KEY, SHEET_CHANNEL } from "../../assets/js/core/map-sheets.js";

const MEXICO = { south: 14, west: -119, north: 33, east: -86 }; // outside, the keys mean nothing
const STYLES = { "50k": { color: "#7b2d8b", weight: 2.2 }, "10k": { color: "#1f5fbf", weight: 1.1 } };
const SCALE_LABELS = { "50k": "1:50,000", "10k": "1:10,000" };

/** Layer group that redraws the sheets in view after each move. */
export function createGridOverlay(map, layer, { opacity, onDraw }) {
  const group = L.layerGroup();
  let current = opacity;

  function draw() {
    group.clearLayers();
    if (map.getZoom() < layer.minZoom) return;
    const view = map.getBounds().pad(0.1);
    const sheets = sheetsIn({
      south: Math.max(view.getSouth(), MEXICO.south), west: Math.max(view.getWest(), MEXICO.west),
      north: Math.min(view.getNorth(), MEXICO.north), east: Math.min(view.getEast(), MEXICO.east)
    }, layer.scale);
    // Each sheet contributes its south and west sides: shared sides are drawn once.
    const lines = sheets.map(({ bounds: b }) => [[b.south, b.east], [b.south, b.west], [b.north, b.west]]);
    const style = STYLES[layer.scale];
    const common = { pane: "overlays", interactive: false, opacity: current };
    // White edge below the line, so it reads on satellite images and on dark basemaps.
    group.addLayer(L.polyline(lines, { ...common, color: "#fff", weight: style.weight + 2, opacity: current * 0.6 }));
    group.addLayer(L.polyline(lines, { ...common, ...style }));
    sheets.forEach(({ key, bounds: b }) => group.addLayer(L.marker([(b.south + b.north) / 2, (b.west + b.east) / 2], {
      pane: "overlays", interactive: false, keyboard: false, opacity: current,
      icon: L.divIcon({ className: `am-sheet-label am-sheet-label--${layer.scale}`, html: `<span>${key}</span>`, iconSize: [0, 0] })
    })));
    onDraw();
  }

  group.setOpacity = value => { current = value; draw(); };
  group.on("add", () => { map.on("moveend", draw); draw(); });
  group.on("remove", () => map.off("moveend", draw));
  return group;
}

/** Opens the CEM tool on its sheet search with this key. */
function openInCem(key) {
  const payload = { key, at: Date.now() };
  try { sessionStorage.setItem(SHEET_HANDOFF_KEY, JSON.stringify(payload)); } catch { /* storage blocked */ }
  try { new BroadcastChannel(SHEET_CHANNEL).postMessage(payload); } catch { /* no BroadcastChannel */ }
  if (window.parent !== window) {
    try { window.parent.location.hash = "tool=cem-elevation"; return; } catch { /* other origin: use the link */ }
  }
  location.href = "../cem-elevation/";
}

/** Popup of the sheet under a point. `onLoad(key)` puts its 5 m relief on the map. */
export function openSheetPopup(map, latlng, scale, { onLoad }) {
  if (latlng.lat < MEXICO.south || latlng.lat > MEXICO.north || latlng.lng < MEXICO.west || latlng.lng > MEXICO.east) return;
  const key = sheetAt(latlng.lat, latlng.lng, scale);
  const b = sheetBounds(key);
  const element = document.createElement("div");
  element.className = "am-pop am-sheet";
  render(element, html`
    <span class="sp-muted">Carta ${SCALE_LABELS[scale]}</span>
    <strong class="am-sheet__key">${key}</strong>
    ${scale === "10k" ? html`<span class="sp-muted">Dentro de la ${key.slice(0, 6)} (1:50,000)</span>` : ""}
    <span class="sp-muted" data-sheet-status role="status">${scale === "10k" ? "Consultando el relieve disponible…" : "Acércate y enciende la cuadrícula 1:10,000 para ver el relieve de cada carta."}</span>
    <div class="am-sheet__actions">
      <button class="sp-btn sp-btn--sm" type="button" data-sheet="copy">${icon("copy")}Copiar clave</button>
      <button class="sp-btn sp-btn--sm sp-btn--primary" type="button" data-sheet="load" hidden>${icon("mountain")}Ver relieve 5 m</button>
      <button class="sp-btn sp-btn--sm" type="button" data-sheet="cem" hidden>${icon("download")}Descargas en CEM</button>
    </div>`);
  const popup = L.popup({ maxWidth: 280, autoPanPaddingTopLeft: [12, 72] }).setLatLng(latlng).setContent(element).openOn(map);
  const outline = L.rectangle([[b.south, b.west], [b.north, b.east]], { pane: "overlays", interactive: false, color: STYLES[scale].color, weight: 3, fillOpacity: 0.12 }).addTo(map);
  popup.on("remove", () => outline.remove());

  element.addEventListener("click", async event => {
    const button = event.target.closest("[data-sheet]");
    if (!button) return;
    if (button.dataset.sheet === "copy") {
      if (await copyText(key)) flashLabel(button, "Copiada");
      else toast("No se pudo copiar al portapapeles.", { tone: "danger" });
    } else {
      map.closePopup(popup);
      if (button.dataset.sheet === "load") onLoad(key);
      else openInCem(key);
    }
  });
  if (scale === "10k") showAvailability(element, key).then(() => popup.update());
}

/** Asks INEGI's catalog (through JARVIS) whether the sheet has 5 m relief. */
async function showAvailability(element, key) {
  const status = element.querySelector("[data-sheet-status]");
  if (!await hubAvailable()) {
    status.textContent = "El relieve de 5 m por carta necesita JARVIS.";
    return;
  }
  try {
    const records = await hubJson("/inegi/cem/cartas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave: key, resolucion: "5", modelo: "S" })
    });
    status.textContent = records.length ? "INEGI tiene relieve de 5 m de esta carta." : "INEGI no tiene relieve de 5 m de esta carta.";
    element.querySelectorAll('[data-sheet="load"], [data-sheet="cem"]').forEach(button => { button.hidden = !records.length; });
  } catch {
    status.textContent = "No se pudo consultar el catálogo de INEGI. Inténtalo de nuevo.";
  }
}
