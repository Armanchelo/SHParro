/*
 * Service worker: opens SHParro and its offline tools without connection to the server.
 * Network first, so a reload always shows the latest change; the saved copy answers when the
 * server does not. When a saved file changed on the server, the whole copy is renewed at once,
 * so it never mixes versions. tests/offline.test.mjs keeps FILES in step with the folders.
 */
const CACHE = "shparro-offline-1";
const WAIT = 3000; // ms for the server to answer when there is a saved copy
const REST = 10000; // ms using the copy directly after a failure: each level of imports would wait again

const FILES = [
  "./",
  "tools.json",
  "assets/css/base.css",
  "assets/css/components.css",
  "assets/css/shell.css",
  "assets/css/tokens.css",
  "assets/data/ggm10.bin.gz",
  "assets/favicon.svg",
  "assets/fonts/OFL.txt",
  "assets/fonts/atkinson-hyperlegible-next.woff2",
  "assets/icons.svg",
  "assets/js/boot.js",
  "assets/js/core/alignment.js",
  "assets/js/core/basemaps.js",
  "assets/js/core/bil.js",
  "assets/js/core/datum-change.js",
  "assets/js/core/dem.js",
  "assets/js/core/dom.js",
  "assets/js/core/format.js",
  "assets/js/core/geodesy.js",
  "assets/js/core/geoid.js",
  "assets/js/core/hub.js",
  "assets/js/core/icons.js",
  "assets/js/core/inegi.js",
  "assets/js/core/io.js",
  "assets/js/core/kml.js",
  "assets/js/core/map-sheet-cache.js",
  "assets/js/core/map-sheets.js",
  "assets/js/core/plan.js",
  "assets/js/core/point-info.js",
  "assets/js/core/points-map.js",
  "assets/js/core/sheet-grid.js",
  "assets/js/core/sheet.js",
  "assets/js/core/ui.js",
  "assets/js/core/variables-ui.js",
  "assets/js/core/variables.js",
  "assets/js/core/zip.js",
  "assets/js/home-cloud.js",
  "assets/js/shell.js",
  "assets/js/variables-panel.js",
  "assets/vendor/geotiff/LICENSE.txt",
  "assets/vendor/geotiff/geotiff.js",
  "assets/vendor/leaflet/LICENSE.txt",
  "assets/vendor/leaflet/images/layers-2x.png",
  "assets/vendor/leaflet/images/layers.png",
  "assets/vendor/leaflet/images/marker-icon-2x.png",
  "assets/vendor/leaflet/images/marker-icon.png",
  "assets/vendor/leaflet/images/marker-shadow.png",
  "assets/vendor/leaflet/leaflet.css",
  "assets/vendor/leaflet/leaflet.js",
  "tools/altimetry/altimetry.css",
  "tools/altimetry/basemap.js",
  "tools/altimetry/contours.js",
  "tools/altimetry/dxf.js",
  "tools/altimetry/import-dialog.js",
  "tools/altimetry/",
  "tools/altimetry/main.js",
  "tools/altimetry/scene.js",
  "tools/altimetry/solid.js",
  "tools/altimetry/suggest.js",
  "tools/altimetry/surface.js",
  "tools/altimetry/survey.js",
  "tools/altimetry/vendor/constrainautor.LICENSE",
  "tools/altimetry/vendor/constrainautor.min.mjs",
  "tools/altimetry/vendor/delaunator.LICENSE",
  "tools/altimetry/vendor/delaunator.js",
  "tools/altimetry/vendor/orient2d.js",
  "tools/altimetry/vendor/robust-predicates.LICENSE",
  "tools/altimetry/vendor/util.js",
  "tools/field-notes/db.js",
  "tools/field-notes/field-notes.css",
  "tools/field-notes/",
  "tools/field-notes/main.js",
  "tools/field-notes/store.js",
  "tools/stakeout/civilcad.js",
  "tools/stakeout/field-sheet.js",
  "tools/stakeout/import-dialog.js",
  "tools/stakeout/",
  "tools/stakeout/job.js",
  "tools/stakeout/main.js",
  "tools/stakeout/points.js",
  "tools/stakeout/radiation.js",
  "tools/stakeout/scene.js",
  "tools/stakeout/stakeout.css",
  "tools/table-extract/",
  "tools/table-extract/main.js",
  "tools/table-extract/table-extract.css",
  "tools/table-extract/templates.json",
  "tools/table-extract/vendor/PDFJS-LICENSE.txt",
  "tools/table-extract/vendor/pdf.min.mjs",
  "tools/table-extract/vendor/pdf.worker.min.mjs",
  "tools/utm-converter/",
  "tools/utm-converter/main.js",
  "tools/utm-converter/utm-converter.css"
];

const urlOf = path => new URL(path, self.registration.scope).href;
const PRECACHED = new Set(FILES.map(urlOf));
const versionOf = response => response.headers.get("etag") || response.headers.get("last-modified");

let downUntil = 0;
let renewing = null;

/** All or nothing: if one file fails, the previous copy stays complete. */
const saveAll = async () => (await caches.open(CACHE)).addAll([...PRECACHED].map(url => new Request(url, { cache: "no-cache" })));

function renew() {
  renewing ||= saveAll().catch(error => console.warn("No se pudo renovar la copia sin conexión.", error)).finally(() => { renewing = null; });
  return renewing;
}

async function answer(event, url) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(url);
  if (saved && Date.now() < downUntil) return saved;
  const network = fetch(event.request).then(response => {
    if (response.status >= 500) throw new Error(`HTTP ${response.status}`);
    return response;
  });
  if (!saved) {
    const response = await network;
    if (response.status === 200 && !response.redirected) event.waitUntil(cache.put(url, response.clone()).catch(() => {}));
    return response;
  }
  let timer;
  try {
    const response = await Promise.race([network, new Promise((_, reject) => { timer = setTimeout(reject, WAIT, new Error("Sin respuesta")); })]);
    downUntil = 0;
    if (response.status === 200 && versionOf(response) !== versionOf(saved)) {
      event.waitUntil(PRECACHED.has(url) ? renew() : cache.put(url, response.clone()).catch(() => {}));
    }
    return response;
  } catch {
    downUntil = Date.now() + REST;
    return saved;
  } finally {
    clearTimeout(timer);
    network.catch(() => {});
  }
}

self.addEventListener("install", event => event.waitUntil(saveAll().then(() => self.skipWaiting())));

self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("shparro-offline-") && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
  const url = event.request.url.split(/[?#]/)[0];
  if (event.request.method !== "GET" || event.request.headers.has("range") || !url.startsWith(self.registration.scope) || url.startsWith(urlOf("api/"))) return;
  event.respondWith(answer(event, url));
});
