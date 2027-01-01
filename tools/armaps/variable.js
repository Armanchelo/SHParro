/*
 * ArMAPS y las variables: lo trazado y las estaciones como variables, y cómo se dibuja una en el mapa.
 * Lo trazado a mano sale en WGS84, el datum de los mapas base: vale lo que vale el mapa, unos metros.
 */
import { html, render } from "../../assets/js/core/dom.js";
import { formatNumber } from "../../assets/js/core/format.js";
import { HEIGHT_NAMES, describe, position, systemText, withIds } from "../../assets/js/core/variables.js";

const WGS84 = { kind: "geographic", datum: "wgs84", epoch: null };
const LABEL_LIMIT = 200; // con más nombres el mapa no se lee y se vuelve lento

/** shape: "line" | "polygon" | "axis". measures: [{ name, value, unit }], sin redondear. */
export function figureVariable({ shape, name, about, points, measures }) {
  return {
    type: "figure", name, system: WGS84,
    data: { shape, about, measures, points: withIds(points.map(({ lat, lon }, index) => ({ name: `${shape === "axis" ? "PI" : "V"}-${index + 1}`, lat, lon, source: { method: "map" } }))) },
    origin: { tool: "armaps", params: {} }
  };
}

/** Una estación RGNA es una lista de un punto: así sirve igual que cualquier otro. */
export function stationVariable({ code, place, lat, lon, height }) {
  return {
    type: "points", name: `RGNA ${code}`, system: { kind: "geographic", datum: "itrf2008", epoch: 2010 },
    data: { points: withIds([{ name: code, lat, lon, heights: Number.isFinite(height) ? [{ value: height, type: "ellipsoidal", reference: "RGNA" }] : [], source: { method: "rgna" } }]) },
    origin: { tool: "armaps", params: { "estación": code, lugar: place } }
  };
}

/** Ficha: el valor original de la variable, no el convertido para dibujar. */
function card(variable, point, source, onProfile = null) {
  const { from } = point ?? {};
  const pair = from && ("lat" in from ? [["Latitud", from.lat, 8], ["Longitud", from.lon, 8]] : [["Norte", from.n, 3], ["Este", from.e, 3]]);
  const element = document.createElement("div");
  element.className = "am-pop";
  render(element, html`<strong class="am-pop__name">${point?.name ?? variable.name}</strong>
    <p class="am-pop__desc">${point ? variable.name : variable.data.about ?? describe(variable)}</p>
    <dl class="sp-kv am-pop__kv">
      ${pair?.map(([label, value, digits]) => html`<dt>${label}</dt><dd>${formatNumber(value, digits, digits)}</dd>`)}
      ${point?.heights?.map(({ value, type }) => html`<dt>${type ? HEIGHT_NAMES[type] : "altura sin tipo"}</dt><dd>${formatNumber(value, 3, 3)} m</dd>`)}
      <dt>Sistema</dt><dd>${systemText(variable.system)}</dd><dt>Salió de</dt><dd>${source}</dd>
      ${variable.original ? html`<dt>Ojo</dt><dd>Corregida a mano</dd>` : ""}</dl>
    ${onProfile ? html`<button class="sp-btn sp-btn--sm" type="button">Ver perfil</button>` : ""}`);
  if (onProfile) element.querySelector("button").addEventListener("click", onProfile);
  return element;
}

/**
 * Dibuja una variable. points vienen en `system`, con `from` (coordenadas originales).
 * source: texto de su origen. onProfile(latlngs): para abrir el perfil de una línea o eje.
 */
export function drawVariable(variable, points, system, { pane, renderer, color, source, onProfile }) {
  const layer = L.featureGroup();
  const spots = points.map(point => { const { latitude, longitude } = position(point, system); return [latitude, longitude]; });
  const { shape } = variable.data;
  const options = { maxWidth: 300, autoPanPaddingTopLeft: [12, 72] };
  if (shape) {
    const style = { pane, renderer, color, weight: 3, fillOpacity: 0.15 };
    const line = shape === "polygon" ? L.polygon(spots, style) : L.polyline(spots, style);
    line.bindPopup(() => card(variable, null, source, shape === "polygon" ? null : () => onProfile(spots)), options).addTo(layer);
  }
  points.forEach((point, index) => {
    const mark = L.circleMarker(spots[index], { pane, renderer, radius: shape ? 4 : 6, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 });
    mark.bindPopup(() => card(variable, point, source), options);
    if (!shape) mark.bindTooltip(label(point.name), { permanent: points.length <= LABEL_LIMIT, direction: "right", offset: [8, 0], className: "am-var-label" });
    mark.addTo(layer);
  });
  return layer;
}

/** El nombre viene de un archivo: como texto, nunca como HTML. */
function label(text) {
  const element = document.createElement("span");
  element.textContent = text;
  return element;
}
