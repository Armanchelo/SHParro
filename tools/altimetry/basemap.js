/*
 * Mapa base detrás del plano. Las teselas vienen en Web Mercator y el plano está en UTM:
 * cada una se acomoda por sus esquinas, con su giro y escala. Va en su propio canvas porque el SVG se rehace en cada cuadro.
 */
import { geographicToUtm, utmToGeographic } from "../../assets/js/core/geodesy.js";
import { toGround, toScreen } from "../../assets/js/core/plan.js";

const EQUATOR = 156543.03392804097; // m por pixel de una tesela de 256 en el nivel 0
const MAX_SPAN = 600000; // m: más allá una zona UTM deja de servir
const MAX_PARENTS = 6; // niveles que se sube cuando no hay imagen de cerca
const MAX_CACHE = 400;
const WAIT = 150; // ms quieto antes de pedir, para no descargar los niveles de paso
const DEG = Math.PI / 180;

/** Posición en teselas (con fracción) de unas coordenadas geográficas en el nivel z. */
export function toTile({ latitude, longitude }, z) {
  const count = 2 ** z;
  return [(longitude + 180) / 360 * count, (1 - Math.asinh(Math.tan(latitude * DEG)) / Math.PI) / 2 * count];
}

/** Coordenadas UTM de la esquina noroeste de la tesela. */
export function tileCorner(z, x, y, zone) {
  const count = 2 ** z;
  const { easting, northing } = geographicToUtm(Math.atan(Math.sinh(Math.PI * (1 - 2 * y / count))) / DEG, x / count * 360 - 180, zone);
  return { e: easting, n: northing };
}

/** Teselas [z, x, y] que cubren la vista, al nivel más parecido a su escala. */
export function visibleTiles({ view, width, height, zone, maxZoom }) {
  if (Math.max(width, height) / view.scale > MAX_SPAN) return [];
  const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => {
    const { e, n } = toGround(view, width, height, x, y);
    return utmToGeographic(e, n, zone);
  });
  const resolution = EQUATOR * Math.cos(corners[0].latitude * DEG) * view.scale;
  const z = Math.max(0, Math.min(maxZoom, Math.round(Math.log2(resolution))));
  const spots = corners.map(corner => toTile(corner, z));
  const range = axis => { const all = spots.map(spot => spot[axis]); return [Math.floor(Math.min(...all)), Math.floor(Math.max(...all))]; };
  const [x0, x1] = range(0), [y0, y1] = range(1);
  const tiles = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push([z, x, y]);
  return tiles;
}

/** onFail: ninguna tesela de la vista se pudo descargar, ni con menor acercamiento. draw(null) apaga el mapa. */
export function createBasemap(canvas, { onFail }) {
  const context = canvas.getContext("2d");
  const cache = new Map(); // dirección → { image, state: "loading" | "ready" | "failed" }
  let shown = null, timer = 0, frame = 0, warned = false;

  const address = ([z, x, y]) => {
    const url = shown.basemap.url.replace("{s}", "abc"[(x + y) % 3]).replace("{z}", z).replace("{x}", x).replace("{y}", y);
    return url.includes("arcgisonline") ? `${url}?blankTile=false` : url; // 404 en vez de un letrero de «sin imagen»
  };

  function request(tile) {
    const url = address(tile);
    if (cache.has(url)) return;
    const image = new Image(), entry = { image, state: "loading" };
    cache.set(url, entry);
    image.onload = () => { entry.state = "ready"; frame ||= requestAnimationFrame(paint); };
    image.onerror = () => { entry.state = "failed"; if (shown) schedule(); }; // toca pedir el nivel de arriba
    image.src = url;
  }

  /** La tesela o, si no hay, el pedazo de una de menor acercamiento: [imagen, sx, sy, tamaño]. */
  function source([z, x, y]) {
    for (let up = 0; up <= MAX_PARENTS && up <= z; up++) {
      const parts = 2 ** up, entry = cache.get(address([z - up, Math.floor(x / parts), Math.floor(y / parts)]));
      if (entry?.state !== "ready") continue;
      const size = entry.image.naturalWidth / parts;
      return [entry.image, (x % parts) * size, (y % parts) * size, size];
    }
    return null;
  }

  function load() {
    timer = 0;
    if (!shown) return;
    const tiles = visibleTiles(shown);
    for (const [z, x, y] of tiles) {
      for (let up = 0; up <= MAX_PARENTS && up <= z; up++) {
        const tile = [z - up, Math.floor(x / 2 ** up), Math.floor(y / 2 ** up)];
        request(tile);
        if (cache.get(address(tile)).state !== "failed") break;
      }
    }
    const waiting = [...cache.values()].some(({ state }) => state === "loading");
    if (tiles.length && !waiting && !warned && !tiles.some(source)) { warned = true; onFail(); }
    for (const url of cache.keys()) { if (cache.size <= MAX_CACHE) break; cache.delete(url); }
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(load, WAIT); };

  function paint() {
    frame = 0;
    if (!shown) return;
    const { view, width, height, zone } = shown, ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    const at = (z, x, y) => toScreen(view, width, height, tileCorner(z, x, y, zone));
    for (const [z, x, y] of visibleTiles(shown)) {
      const found = source([z, x, y]);
      if (!found) continue;
      const [image, sx, sy, size] = found;
      const [x0, y0] = at(z, x, y), [x1, y1] = at(z, x + 1, y), [x2, y2] = at(z, x, y + 1);
      const lap = 1 + 0.7 / Math.hypot(x1 - x0, y1 - y0); // medio pixel encimado, para que no se vean las uniones
      context.setTransform((x1 - x0) * ratio, (y1 - y0) * ratio, (x2 - x0) * ratio, (y2 - y0) * ratio, x0 * ratio, y0 * ratio);
      context.drawImage(image, sx, sy, size, size, 0, 0, lap, lap);
    }
  }

  const forget = () => { for (const [url, { state }] of cache) if (state === "failed") cache.delete(url); warned = false; };
  window.addEventListener("online", () => { forget(); if (shown) schedule(); });

  return {
    /** next: { view, width, height, zone, basemap, maxZoom } o null. */
    draw(next) {
      if (!next && shown) { clearTimeout(timer); forget(); }
      shown = next;
      canvas.hidden = !next;
      if (!next) return;
      paint();
      schedule();
    }
  };
}
