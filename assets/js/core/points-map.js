/*
 * Mapa que confirma dónde caen unos puntos. Los límites de las zonas UTM y los puntos son vectores,
 * así que sirve sin internet. En pantallas angostas no se crea ni baja nada (datos móviles).
 */
import { BASEMAPS } from "./basemaps.js";

const WIDE = "(min-width: 961px)";
const VENDOR = new URL("../../vendor/leaflet/", import.meta.url).href;
const ZONES = [11, 12, 13, 14, 15, 16];
const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

let leaflet = null;
function loadLeaflet() {
  leaflet ??= new Promise((resolve, reject) => {
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${VENDOR}leaflet.css` }));
    document.head.append(Object.assign(document.createElement("script"), { src: `${VENDOR}leaflet.js`, onload: () => resolve(window.L), onerror: reject }));
  });
  return leaflet;
}

/** onPick(index): clic en un punto. */
export function createPointsMap(element, { onPick } = {}) {
  let map = null, zones = null, marks = null, frame = null, wanted = null;

  async function build() {
    const L = await loadLeaflet();
    if (map) return;
    map = L.map(element, { preferCanvas: true, minZoom: 4, zoomSnap: 0.25 }).setView([23.8, -102], 4.5);
    const base = Object.fromEntries(BASEMAPS.map(({ id, label, url, options }) =>
      [label, L.tileLayer(url, { ...options, maxNativeZoom: options.maxZoom, maxZoom: 19, id })]));
    base[BASEMAPS.find(({ id }) => id === "dark").label].addTo(map);
    L.control.layers(base, null, { position: "topright" }).addTo(map);
    zones = L.layerGroup().addTo(map);
    marks = L.layerGroup().addTo(map);
    new ResizeObserver(() => { map.invalidateSize(); if (frame) map.fitBounds(...frame); }).observe(element);
    map.on("dragstart zoomstart", event => { if (event.type === "dragstart") frame = null; });
  }

  function draw() {
    const { points, zone, focus } = wanted;
    const accent = token("--accent"), muted = token("--text-3");
    zones.clearLayers();
    marks.clearLayers();
    ZONES.forEach(number => {
      const west = number * 6 - 186, selected = number === zone;
      L.rectangle([[14, west], [33, west + 6]], { color: selected ? accent : muted, weight: selected ? 2 : 1, opacity: selected ? 1 : 0.5, fillOpacity: selected ? 0.06 : 0, interactive: false })
        .bindTooltip(String(number), { permanent: true, direction: "center", className: "sp-zone-label" }).addTo(zones);
      if (selected) L.polyline([[14, west + 3], [33, west + 3]], { color: accent, weight: 1, dashArray: "4 6", interactive: false }).addTo(zones);
    });
    points.forEach(({ latitude, longitude, label }, index) => {
      const mark = L.circleMarker([latitude, longitude], { radius: index === focus ? 8 : 5, color: "#021523", weight: 1.5, fillColor: index === focus ? token("--focus") : accent, fillOpacity: 1 }).addTo(marks);
      mark.bindTooltip(label);
      if (onPick) mark.on("click", () => onPick(index));
    });
    frame = points.length
      ? [L.latLngBounds(points.map(({ latitude, longitude }) => [latitude, longitude])), { padding: [32, 32], maxZoom: 15, animate: false }]
      : [[[14, (zone || 11) * 6 - 186], [33, (zone || 16) * 6 - 180]], { animate: false }];
    if (focus === undefined || !points.length) map.fitBounds(...frame);
    else map.panInside([points[focus].latitude, points[focus].longitude], { padding: [40, 40] });
  }

  /** points: [{ latitude, longitude, label }] · zone: la elegida · focus: índice por resaltar sin mover el encuadre. */
  async function show(points, { zone = null, focus } = {}) {
    wanted = { points: points.slice(0, 2000), zone, focus }; // shortcut: 2000 marcas; agruparlas si alguien pega más
    if (!matchMedia(WIDE).matches) return;
    try {
      await build();
      draw();
    } catch (error) {
      element.hidden = true; // sin Leaflet la herramienta sigue completa
      console.warn(error);
    }
  }
  matchMedia(WIDE).addEventListener("change", () => { if (wanted) show(wanted.points, wanted); });

  return { show };
}
