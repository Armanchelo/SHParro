/*
 * The 3D Earth (globe.gl, vendored): daily satellite texture, GNSS satellites as HTML glyphs
 * (shape + color per system), the observer and the orbit of the selected satellite.
 */
import { hubAvailable, hubUrl } from "../../assets/js/core/hub.js";
import { SYSTEMS, glyph } from "./systems.js";

const EARTH_RADIUS_KM = 6371;
/** Las órbitas se dibujan a esta parte de su altitud real, para que la Tierra no se vea diminuta. */
export const ORBIT_SCALE = 0.4;
const CONE_TOP_KM = 24000; // apenas arriba de Galileo, la constelación más alta de órbita media
const DEG = Math.PI / 180;
const GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi";

function gibsUrl(layer, date) {
  const params = new URLSearchParams({
    SERVICE: "WMS", REQUEST: "GetMap", VERSION: "1.1.1", SRS: "EPSG:4326", BBOX: "-180,-90,180,90",
    WIDTH: "2048", HEIGHT: "1024", FORMAT: "image/jpeg", LAYERS: layer
  });
  if (date) params.set("TIME", date);
  return `${GIBS}?${params}`;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

/** NASA forbids caching its images; JARVIS serves the same ones cacheable. Falls back to NASA. */
async function loadEarth(hubPath, layer, date) {
  const direct = gibsUrl(layer, date);
  if (!await hubAvailable()) return loadImage(direct);
  return loadImage(hubUrl(`/espacio/tierra/${hubPath}`)).catch(() => loadImage(direct));
}

/**
 * Yesterday's VIIRS true-color mosaic (today is still incomplete), with Blue Marble filling
 * the gaps: polar night and missing swaths come out black in VIIRS.
 */
export async function buildTexture() {
  // 30 h back: the date changes at 06 UTC, when yesterday's last swaths are in. The image is
  // cached for its whole day, so it must not be requested half done.
  const yesterday = new Date(Date.now() - 30 * 36e5).toISOString().slice(0, 10);
  const [base, daily] = await Promise.allSettled([
    // Shaded relief + bathymetry: its ocean is light enough that gaps don't look like holes.
    loadEarth("base", "BlueMarble_ShadedRelief_Bathymetry"),
    loadEarth(`diaria?fecha=${yesterday}`, "VIIRS_NOAA20_CorrectedReflectance_TrueColor", yesterday)
  ]);
  if (base.status !== "fulfilled") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(base.value, 0, 0, 2048, 1024);
  if (daily.status === "fulfilled") {
    const baseData = context.getImageData(0, 0, 2048, 1024);
    context.drawImage(daily.value, 0, 0, 2048, 1024);
    const dailyData = context.getImageData(0, 0, 2048, 1024);
    const b = baseData.data, d = dailyData.data;
    // Polar night and missing swaths are near-black (not exactly 0) in VIIRS: blend them
    // into Blue Marble with a soft ramp so the seam does not show.
    for (let i = 0; i < d.length; i += 4) {
      const sum = d[i] + d[i + 1] + d[i + 2];
      if (sum < 90) {
        const w = Math.max(0, (sum - 45) / 45); // 0 = all Blue Marble, 1 = all VIIRS
        d[i] = b[i] + (d[i] - b[i]) * w;
        d[i + 1] = b[i + 1] + (d[i + 1] - b[i + 1]) * w;
        d[i + 2] = b[i + 2] + (d[i + 2] - b[i + 2]) * w;
      }
    }
    context.putImageData(dailyData, 0, 0);
  }
  return { url: canvas.toDataURL("image/jpeg", 0.88), daily: daily.status === "fulfilled", date: yesterday };
}

/** Punto [lat, lng, km] que se ve desde el observador con esa elevación y azimut a esa altitud (Tierra esférica). */
export function pointInView({ lat, lon }, azimuth, elevation, altKm) {
  const angle = Math.acos(EARTH_RADIUS_KM * Math.cos(elevation * DEG) / (EARTH_RADIUS_KM + altKm)) - elevation * DEG;
  const [phi, az] = [lat * DEG, azimuth * DEG];
  const sinLat = Math.sin(phi) * Math.cos(angle) + Math.cos(phi) * Math.sin(angle) * Math.cos(az);
  const lng = lon + Math.atan2(Math.sin(az) * Math.sin(angle) * Math.cos(phi), Math.cos(angle) - Math.sin(phi) * sinLat) / DEG;
  return [Math.asin(sinLat) / DEG, lng, altKm];
}

/** Cámara a un lado del observador: de frente, el cono parece un círculo. */
const aside = (lat, lng) => ({ lat: lat - 20, lng: lng + 35, altitude: 4.6 });

/** Cono de visión: STEPS + 1 anillos a la elevación de la máscara, del observador hacia arriba. */
const STEPS = 16, SECTORS = 72;
const viewCone = (observer, mask) => Array.from({ length: STEPS + 1 }, (_, i) =>
  Array.from({ length: SECTORS + 1 }, (__, k) => pointInView(observer, k * 360 / SECTORS, mask, CONE_TOP_KM * (i / STEPS) ** 2)));

/**
 * Creates the globe. Returns an API to update satellites, observer and selection.
 * onSatClick(id) when a satellite is tapped; onPick({lat, lng}) when the globe is tapped.
 */
export function createGlobe(container, { onSatClick, onPick, reducedMotion }) {
  const markers = new Map(); // satellite id → { el, lat, lng, alt, ... }
  let markerList = [];
  let cone = [], track = [];

  const globe = window.Globe({ animateIn: !reducedMotion })(container)
    .backgroundColor("rgba(0,0,0,0)")
    .showAtmosphere(true)
    .atmosphereColor("#8fb8ff")
    .atmosphereAltitude(0.16)
    .htmlLat("lat").htmlLng("lng").htmlAltitude("alt")
    .htmlElement(d => d.el)
    .htmlTransitionDuration(0)
    .htmlElementVisibilityModifier((el, visible) => { el.dataset.behind = String(!visible); })
    .pointsData([]).pointLat("lat").pointLng("lng").pointColor(() => "#ffffff").pointAltitude(0.004).pointRadius(0.9)
    .ringsData([]).ringLat("lat").ringLng("lng").ringColor(() => t => `rgba(255,255,255,${1 - t})`)
    .ringMaxRadius(6).ringPropagationSpeed(reducedMotion ? 0 : 2).ringRepeatPeriod(reducedMotion ? 0 : 1600)
    .pathsData([]).pathPoints("points").pathPointLat(p => p[0]).pathPointLng(p => p[1]).pathPointAlt(p => p[2] / EARTH_RADIUS_KM * ORBIT_SCALE)
    .pathColor(d => d.color).pathStroke(d => d.stroke).pathTransitionDuration(0).pathResolution(360) // sin puntos intermedios: cerca del polo se desvían
    .pointerEventsFilter(object => object.__globeObjType !== "path") // las líneas del cono no deben tapar el globo al elegir un punto
    .onGlobeClick(({ lat, lng }) => onPick?.({ lat, lng }));

  const controls = globe.controls();
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 0.25;
  controls.enableDamping = true;
  controls.minDistance = 180;
  controls.maxDistance = 2400;
  globe.pointOfView(aside(25, -102), 0);
  ["pointerdown", "wheel"].forEach(type => container.addEventListener(type, () => { controls.autoRotate = false; }, { passive: true }));

  // globe.gl no expone three.js: las clases salen del propio globo.
  let surface = null, rings = null;
  function drawCone() {
    if (!rings) return;
    let sphere = null;
    globe.scene().traverse(object => { if (!sphere && object.isMesh && object.geometry?.type === "SphereGeometry") sphere = object; });
    if (!sphere) { window.setTimeout(drawCone, 200); return; } // globe.gl arma la escena poco después de crearse
    const at = ([lat, lng, km]) => Object.values(globe.getCoords(lat, lng, km / EARTH_RADIUS_KM * ORBIT_SCALE));
    const corners = rings.slice(1).flatMap((ring, i) => ring.slice(1).flatMap((_, k) =>
      [rings[i][k], ring[k], ring[k + 1], rings[i][k], ring[k + 1], rings[i][k + 1]])).flatMap(at);
    const Geometry = Object.getPrototypeOf(sphere.geometry.constructor);
    const geometry = new Geometry().setAttribute("position", new sphere.geometry.attributes.position.constructor(corners, 3));
    geometry.computeVertexNormals();
    if (surface) { surface.geometry.dispose(); surface.geometry = geometry; return; }
    const Material = globe.globeMaterial().constructor;
    surface = new sphere.constructor(geometry, new Material({ color: 0x000000, emissive: 0x4dbdff, transparent: true, opacity: 0.13, side: 2, depthWrite: false }));
    globe.scene().add(surface);
  }

  function markerFor(entry) {
    let marker = markers.get(entry.id);
    if (!marker) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "gs-sat";
      el.dataset.system = entry.system;
      el.innerHTML = `${glyph(entry.system, 16)}<span class="gs-sat__label"></span>`;
      el.querySelector(".gs-sat__label").textContent = entry.prn || "—";
      el.setAttribute("aria-label", `${SYSTEMS[entry.system].name} ${entry.prn || entry.name}`);
      el.addEventListener("click", event => { event.stopPropagation(); onSatClick?.(entry.id); });
      marker = { id: entry.id, el, lat: 0, lng: 0, alt: 0 };
      markers.set(entry.id, marker);
    }
    return marker;
  }

  return {
    globe,
    setTexture(url) { globe.globeImageUrl(url); },
    /** sky: output of skyAt() for the current observer and time. */
    updateSatellites(sky, { selectedId, systems }) {
      markerList = sky.map(item => {
        const marker = markerFor(item.entry);
        marker.lat = item.pos.lat;
        marker.lng = item.pos.lng;
        marker.alt = item.pos.altKm / EARTH_RADIUS_KM * ORBIT_SCALE;
        const el = marker.el;
        el.dataset.visible = String(item.visible);
        el.dataset.usable = String(item.usable);
        el.dataset.healthy = String(item.healthy && item.entry.active);
        el.dataset.selected = String(item.entry.id === selectedId);
        el.hidden = !systems.includes(item.entry.system);
        return marker;
      });
      globe.htmlElementsData(markerList);
    },
    setObserver(observer) {
      const point = [{ lat: observer.lat, lng: observer.lon }];
      globe.pointsData(point).ringsData(point);
    },
    setCone(observer, mask) {
      rings = viewCone(observer, mask);
      cone = [
        { points: rings.at(-1), color: "rgba(125,207,255,.7)", stroke: 1.4 },
        ...Array.from({ length: 12 }, (_, i) => ({ points: rings.map(ring => ring[i * SECTORS / 12]), color: "rgba(125,207,255,.25)", stroke: 0.6 }))
      ];
      drawCone();
      globe.pathsData([...cone, ...track]);
    },
    setTrack(points, color) {
      track = points ? [{ points, color, stroke: 1.6 }] : [];
      globe.pathsData([...cone, ...track]);
    },
    focus(lat, lng) {
      controls.autoRotate = false;
      globe.pointOfView(aside(lat, lng), 1200);
    },
    resize(width, height) { globe.width(width).height(height); },
    pause() { globe.pauseAnimation(); },
    resume() { globe.resumeAnimation(); }
  };
}
