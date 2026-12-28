/*
 * ArMAPS: popup of the sheet that was clicked on a grid (core/sheet-grid.js).
 */
import { html, render } from "../../assets/js/core/dom.js";
import { icon } from "../../assets/js/core/icons.js";
import { flashLabel, toast } from "../../assets/js/core/ui.js";
import { copyText } from "../../assets/js/core/io.js";
import { hubAvailable, hubJson } from "../../assets/js/core/hub.js";
import { GRIDS, inMexico } from "../../assets/js/core/sheet-grid.js";
import { sheetAt, sheetBounds, SHEET_HANDOFF_KEY, SHEET_CHANNEL } from "../../assets/js/core/map-sheets.js";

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
  if (!inMexico(latlng.lat, latlng.lng)) return;
  const key = sheetAt(latlng.lat, latlng.lng, scale);
  const b = sheetBounds(key);
  const element = document.createElement("div");
  element.className = "am-pop am-sheet";
  render(element, html`
    <span class="sp-muted">Carta ${GRIDS[scale].label}</span>
    <strong class="am-sheet__key">${key}</strong>
    ${scale === "10k" ? html`<span class="sp-muted">Dentro de la ${key.slice(0, 6)} (1:50,000)</span>` : ""}
    <span class="sp-muted" data-sheet-status role="status">${scale === "10k" ? "Consultando el relieve disponible…" : "Acércate y enciende la cuadrícula 1:10,000 para ver el relieve de cada carta."}</span>
    <div class="am-sheet__actions">
      <button class="sp-btn sp-btn--sm" type="button" data-sheet="copy">${icon("copy")}Copiar clave</button>
      <button class="sp-btn sp-btn--sm sp-btn--primary" type="button" data-sheet="load" hidden>${icon("mountain")}Ver relieve 5 m</button>
      <button class="sp-btn sp-btn--sm" type="button" data-sheet="cem" hidden>${icon("download")}Descargas en CEM</button>
    </div>`);
  const popup = L.popup({ maxWidth: 280, autoPanPaddingTopLeft: [12, 72] }).setLatLng(latlng).setContent(element).openOn(map);
  const outline = L.rectangle([[b.south, b.west], [b.north, b.east]], { pane: "overlays", interactive: false, color: GRIDS[scale].color, weight: 3, fillOpacity: 0.12 }).addTo(map);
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
