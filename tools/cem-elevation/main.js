/*
 * CEM: elevation queries against INEGI.
 * - Chart downloads (MDE 1:10,000) from the elevacionesmex catalog.
 * - Point and batch elevation from the national CEM WCS (GeoTIFF read with geotiff.js), with the
 *   GGM10 geoid: ellipsoidal height of the terrain, and elevation of a height measured with GNSS.
 */
import { $, html, render } from "../../assets/js/core/dom.js";
import { icon } from "../../assets/js/core/icons.js";
import { setStatus, setBusy, flashLabel, initTabs, toast } from "../../assets/js/core/ui.js";
import { parseNumber, formatNumber, fixed } from "../../assets/js/core/format.js";
import { copyText, toTsv, downloadCsv } from "../../assets/js/core/io.js";
import { createSheet } from "../../assets/js/core/sheet.js";
import { hubAvailable, hubJson } from "../../assets/js/core/hub.js";
import { SHEET_HANDOFF_KEY, SHEET_CHANNEL, sheetAt, sheetBounds } from "../../assets/js/core/map-sheets.js";
import { zoneForLongitude } from "../../assets/js/core/geodesy.js";
import { pointFacts, sheetKeys } from "../../assets/js/core/point-info.js";
import { loadGeoid } from "../../assets/js/core/geoid.js";
import { initViewer } from "./viewer.js";
import { elevationVariable, heightsAt } from "./variable.js";
import { pointsFor, recordResult } from "../../assets/js/core/variables.js";
import { saveButton, variableInput } from "../../assets/js/core/variables-ui.js";

const WCS_URL = "https://gaia.inegi.org.mx/geoserver/cem30_workespace/wcs";
const CHART_BASE = "https://www.inegi.org.mx/app/geo2/elevacionesmex/";
const COVERAGES = { 15: "cem3_r15", 30: "cem3_r30", 60: "cem3_r60", 90: "cem3_r90", 120: "cem3_r120" };
const BOUNDS = { south: 14.5, north: 32.75, west: -117.2, east: -86.7 };

const toNumber = value => parseNumber(value, { decimalComma: true }) ?? NaN;

/* ---------- Services ---------- */

function wcsUrl(lat, lon, resolution) {
  const delta = resolution === 15 ? 0.002 : 0.01;
  const params = new URLSearchParams({
    service: "WCS", version: "1.0.0", request: "GetCoverage",
    coverage: `cem30_workespace:${COVERAGES[resolution]}`,
    crs: "EPSG:4326", bbox: [lon - delta, lat - delta, lon + delta, lat + delta].join(","),
    format: "GeoTIFF", width: "32", height: "32"
  });
  return `${WCS_URL}?${params}`;
}

const insideMexico = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon)
  && lat >= BOUNDS.south && lat <= BOUNDS.north && lon >= BOUNDS.west && lon <= BOUNDS.east;

/** Elevación del punto, y mínimo y máximo de la ventana que llega con él. */
async function queryElevation(lat, lon, resolution) {
  if (!window.GeoTIFF) throw new Error("No se pudo cargar la librería GeoTIFF; revisa la conexión.");
  const response = await fetch(wcsUrl(lat, lon, resolution));
  if (!response.ok) throw new Error(`INEGI respondió ${response.status}.`);
  const tiff = await GeoTIFF.fromArrayBuffer(await response.arrayBuffer());
  const image = await tiff.getImage();
  const raster = await image.readRasters({ samples: [0] });
  const [minX, minY, maxX, maxY] = image.getBoundingBox();
  const width = image.getWidth();
  const height = image.getHeight();
  const col = Math.max(0, Math.min(width - 1, Math.floor((lon - minX) / (maxX - minX) * width)));
  const row = Math.max(0, Math.min(height - 1, Math.floor((maxY - lat) / (maxY - minY) * height)));
  const nodata = Number(image.getGDALNoData?.()); // nodata real del CEM = 32767 (no -32768)
  const valid = value => Number.isFinite(value) && value !== 32767 && value !== nodata && value > -32768;
  const elevation = Number(raster[0][row * width + col]);
  if (!valid(elevation)) throw new Error("El punto no contiene una elevación válida.");
  const around = Array.from(raster[0], Number).filter(valid);
  return { elevation, min: Math.min(...around), max: Math.max(...around), side: (maxY - minY) * 111.2 };
}

/* ---------- Chart downloads ---------- */

const FILE_FORMATS = { "_b": "Binario (BIL)", "_as": "ASCII", "_gr": "GRID", "_tif": "GeoTIFF", "_xyz": "XYZ" };

/**
 * INEGI record → product with its files. `url_descarga` is the base URL and `archivo` lists the
 * variants as "|_b.zip,4.65 MB|_as.zip,8.42 MB"; each file is base + suffix.
 */
function chartProduct(record) {
  const files = String(record.archivo || "").split("|").filter(Boolean).map(entry => {
    const [suffix, size = ""] = entry.split(",");
    const key = suffix.replace(/\.zip$/i, "");
    return { href: `${record.url_descarga}${suffix}`, label: FILE_FORMATS[key] || suffix, size: size.trim() };
  });
  return {
    title: String(record.titulo || record.cve_carta || "Modelo digital de elevación").replace(/\s+\S+$/, ""),
    meta: [record.edicion && `Edición ${record.edicion}`, record.datum].filter(Boolean).join(" · "),
    files
  };
}

async function fetchCharts(params) {
  // INEGI no permite CORS en este catálogo, así que solo funciona por el proxy de JARVIS.
  if (!await hubAvailable()) {
    throw new Error("El catálogo de cartas de INEGI necesita JARVIS (lo bloquea por CORS). Abre SHParro desde JARVIS para descargar cartas.");
  }
  return hubJson("/inegi/cem/cartas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clave: params.cve, resolucion: params.res, modelo: params.mod })
  });
}

/** Límites de la carta y sus ocho vecinas: salen de la clave, sin consultar a INEGI. */
function renderCoverage(key) {
  const bounds = key.length === 8 ? sheetBounds(key) : null;
  const box = $("#chartCoverage");
  box.hidden = !bounds;
  if (!bounds) return;
  const { south, west, north, east } = bounds;
  const lat = (south + north) / 2, lon = (west + east) / 2;
  const neighbors = [1, 0, -1].flatMap(row => [-1, 0, 1].map(col => sheetAt(lat + row * (north - south), lon + col * (east - west))));
  render(box, html`
    <dl class="sp-kv">
      <dt>Latitud</dt><dd>${fixed(south, 6)} a ${fixed(north, 6)}</dd>
      <dt>Longitud</dt><dd>${fixed(west, 6)} a ${fixed(east, 6)}</dd>
      <dt>Carta 1:50,000</dt><dd>${sheetAt(lat, lon, "50k")}</dd>
      <dt>Carta 1:250,000</dt><dd>${sheetAt(lat, lon, "250k")}</dd>
      <dt>Zona UTM</dt><dd>${zoneForLongitude(lon)}</dd>
    </dl>
    <h3>Cartas vecinas</h3>
    <div class="cem-neighbors">${neighbors.map(item => html`<button class="sp-btn sp-btn--sm" type="button" data-sheet="${item}" aria-pressed="${item === key}">${item}</button>`)}</div>`);
  if (wide.matches) viewer.frameSheet(bounds);
}
$("#chartCoverage").addEventListener("click", event => {
  const button = event.target.closest("[data-sheet]");
  if (button) findSheet(button.dataset.sheet);
});

let lastChart = null; // la carta encontrada, como variable: solo su clave, no el archivo
$("#chartForm").addEventListener("submit", async event => {
  event.preventDefault();
  const code = $("#chartCode").value.trim().toUpperCase();
  const resolution = $("#chartResolution").value;
  const model = $("#chartModel").value;
  const list = $("#chartResult");
  const status = $("#chartStatus");
  list.hidden = true;
  $("#viewChartInViewer").hidden = true;
  lastChart = null;
  if (!code) {
    setStatus(status, "Captura una clave de carta.", "warning");
    $("#chartCode").focus();
    return;
  }
  renderCoverage(code);
  setBusy($("#findChart"), true, "Buscando…");
  setStatus(status, "Consultando el catálogo oficial de cartas…", "busy");
  try {
    const records = await fetchCharts({ res: resolution, mod: model, cve: code });
    if (!Array.isArray(records) || !records.length) {
      setStatus(status, `No se encontró la carta ${code} con resolución ${resolution} m en el modelo seleccionado. Las claves 1:10,000 tienen 8 caracteres, por ejemplo E14A39F2.`, "warning");
      return;
    }
    const products = records.map(chartProduct);
    render(list, products.map(product => html`
      <li class="cem-download">${icon("file")}
        <span class="cem-download__info"><span class="cem-download__name">${product.title}</span><span class="sp-muted">${product.meta}</span></span>
        <span class="sp-cluster cem-download__files">${product.files.map(file => html`
          <a class="sp-btn sp-btn--sm" href="${file.href}" download>${icon("download")}${file.label}${file.size ? html` <span class="sp-muted">${file.size}</span>` : ""}</a>`)}
        </span></li>`));
    list.hidden = false;
    // La carta de 5 m se puede abrir en el visor (mapa de color + elevación). El 1.5 m suele ser demasiado grande.
    const viewBtn = $("#viewChartInViewer");
    if (resolution === "5") {
      viewBtn.dataset.clave = code;
      viewBtn.dataset.modelo = model;
      viewBtn.hidden = false;
    }
    lastChart = {
      type: "sheet", name: `Carta ${code}`, data: { key: code, resolution, model, about: `Carta 1:10,000 ${code}, ${model === "T" ? "terreno" : "superficie"} de ${resolution} m` },
      origin: { tool: "cem-elevation", params: {} }
    };
    recordResult(lastChart);
    setStatus(status, `${products.length} ${products.length === 1 ? "producto disponible" : "productos disponibles"} para ${code}.`, "success");
  } catch (error) {
    const detail = error instanceof TypeError ? "no se pudo conectar con JARVIS" : error.message;
    render(status, html`${icon("x-circle")}<span>${detail} <a href="${CHART_BASE}" target="_blank" rel="noopener">Abrir el catálogo oficial de INEGI</a></span>`);
    status.dataset.tone = "danger";
  } finally {
    setBusy($("#findChart"), false);
  }
});

/* ---------- Point query ---------- */

const geoidUndulation = async (lat, lon) => (await loadGeoid())(lat, lon);

function metric(label, value, hero = false) {
  return html`<div class="sp-metric${hero ? " sp-metric--hero" : ""}"><span class="sp-metric__label">${label}</span><span class="sp-metric__value">${value}</span></div>`;
}

let lastPoint = null; // resultado en pantalla, como variable
$("#pointForm").addEventListener("submit", async event => {
  event.preventDefault();
  const lat = toNumber($("#latitude").value);
  const lon = toNumber($("#longitude").value);
  const resolution = Number($("#pointResolution").value);
  const measuredText = $("#measuredHeight").value.trim();
  const measured = measuredText ? toNumber(measuredText) : null;
  const result = $("#pointResult");
  const status = $("#pointStatus");
  result.hidden = true;
  lastPoint = null;
  if (!insideMexico(lat, lon)) {
    setStatus(status, "Captura coordenadas geográficas válidas dentro de la cobertura del CEM (territorio nacional).", "warning");
    return;
  }
  if (Number.isNaN(measured)) {
    setStatus(status, "La altura GNSS no es un número. Captúrala en metros o deja el campo vacío.", "warning");
    return;
  }
  setBusy($("#queryPoint"), true, "Consultando…");
  setStatus(status, "Consultando la cobertura WCS de INEGI…", "busy");
  try {
    // The geoid does not need INEGI: a measured height gets its elevation even if the CEM fails.
    const [cem, geoid] = await Promise.allSettled([queryElevation(lat, lon, resolution), geoidUndulation(lat, lon)]);
    const n = geoid.status === "fulfilled" ? geoid.value : null;
    const { elevation = null, min, max, side } = cem.status === "fulfilled" ? cem.value : {};
    const meters = value => value === null ? "—" : `${formatNumber(value, 2, 2)} m`;
    const own = n === null || measured === null ? null : measured - n;
    if (elevation === null && own === null) throw cem.reason;
    render(result, html`
      ${metric("Elevación del terreno (CEM)", meters(elevation), true)}
      <div class="sp-result__grid">
        ${metric("Modelo", `CEM ${resolution} m`)}
        ${elevation === null ? "" : html`${metric(`Relieve en un cuadro de ${formatNumber(side, 1)} km`, `${formatNumber(min, 0)} a ${formatNumber(max, 0)} m`)}${metric("Desnivel", meters(max - min))}`}
        ${metric("Ondulación del geoide (N)", meters(n))}${metric("Altura elipsoidal del terreno", meters(n === null || elevation === null ? null : elevation + n))}
      </div>
      ${measured === null ? "" : html`
        <h3 class="cem-geoid-title">Tu medición GNSS</h3>
        <div class="sp-result__grid">
          ${metric("Altura elipsoidal medida", meters(measured))}${metric("Elevación (GNSS − N)", meters(own))}${metric("Diferencia con el terreno del CEM", meters(own === null || elevation === null ? null : own - elevation))}
        </div>`}
      <dl class="sp-kv sp-kv--lines">${pointFacts(lat, lon, zoneForLongitude(lon)).map(([label, value]) => html`<dt>${label}</dt><dd>${value}</dd>`)}</dl>
      <div class="sp-cluster">
        <a class="sp-btn sp-btn--sm" href="${wcsUrl(lat, lon, resolution)}" target="_blank" rel="noopener">${icon("download")}Raster del área (GeoTIFF)</a>
      </div>`);
    result.hidden = false;
    lastPoint = elevationVariable([{ name: keptPoint("point", lat, lon)?.point.name ?? "Punto", lat, lon, heights: heightsAt({ elevation, n, measured, resolution }), source: keptPoint("point", lat, lon) }], resolution);
    if (lastPoint) recordResult(lastPoint);
    if (wide.matches) viewer.mark(lat, lon);
    if (elevation === null) setStatus(status, `El CEM no respondió: ${cem.reason.message}`, "warning");
    else if (n === null) setStatus(status, "No se pudo leer el geoide: faltan las alturas elipsoidales.", "warning");
    else setStatus(status, "");
  } catch (error) {
    setStatus(status, `${error.message} El servicio de INEGI puede no estar disponible o bloquear solicitudes desde este sitio (CORS).`, "danger");
  } finally {
    setBusy($("#queryPoint"), false);
  }
});

/* ---------- Batch query ---------- */

let batchDone = false, batchResult = null;
const sheet = createSheet($("#batchSheet"), {
  columns: [
    { key: "lat", label: "Latitud", numeric: true, placeholder: "19.4326" },
    { key: "lon", label: "Longitud", numeric: true, placeholder: "-99.1332" },
    { key: "measured", label: "Altura GNSS (m)", numeric: true, placeholder: "Opcional" }
  ],
  resultColumns: [{
    key: "elevation",
    label: "Terreno CEM (m)",
    numeric: true,
    render: row => row.error ? html`<span class="sp-badge sp-badge--danger">${row.error}</span>` : row.elevation ?? ""
  },
  { key: "undulation", label: "N GGM10 (m)", numeric: true, render: row => row.undulation ?? "" },
  { key: "ellipsoidal", label: "Elipsoidal terreno (m)", numeric: true, render: row => row.ellipsoidal ?? "" },
  { key: "own", label: "Elevación GNSS (m)", numeric: true, render: row => row.own ?? "" },
  { key: "sheet", label: "Carta 1:10,000", render: row => row.sheet ?? "" }],
  autoGrow: true,
  commaSeparated: true,
  parse: value => parseNumber(value, { decimalComma: true }),
  onChange: () => {
    if (!batchDone) return;
    batchDone = false;
    batchResult = null;
    $("#copyBatch").disabled = true;
    $("#downloadCsv").disabled = true;
  }
});

function batchTable() {
  return [
    ["Latitud", "Longitud", "Elevación CEM m", "N GGM10 m", "Altura elipsoidal del terreno m", "Altura elipsoidal GNSS m", "Elevación GNSS m", "Carta 1:10,000"],
    ...sheet.getFilledRows().map(({ row }) => [row.lat, row.lon, row.error || row.elevation || "", row.undulation ?? "", row.ellipsoidal ?? "", row.measured ?? "", row.own ?? "", row.sheet ?? ""])
  ];
}

$("#queryBatch").addEventListener("click", async () => {
  const filled = sheet.getFilledRows();
  const status = $("#batchStatus");
  if (!filled.length) {
    setStatus(status, "Pega o captura al menos una coordenada.", "warning");
    return;
  }
  const resolution = Number($("#batchResolution").value);
  sheet.getRows().forEach(row => ["elevation", "error", "undulation", "ellipsoidal", "own", "sheet"].forEach(key => delete row[key]));
  setBusy($("#queryBatch"), true, "Consultando…");
  const geoid = await loadGeoid().catch(() => null);
  let failed = 0;
  const entries = [];
  if (wide.matches) viewer.showPoints(filled.map(({ row, index }) => ({ lat: toNumber(row.lat), lon: toNumber(row.lon), label: `Fila ${index + 1}` })).filter(({ lat, lon }) => insideMexico(lat, lon)));
  for (const [position, { row }] of filled.entries()) {
    setStatus(status, `Consultando ${position + 1} de ${filled.length}…`, "busy");
    const lat = toNumber(row.lat);
    const lon = toNumber(row.lon);
    if (!insideMexico(lat, lon)) {
      row.error = "Coordenada inválida";
      failed += 1;
    } else {
      row.sheet = sheetKeys(lat, lon)["10k"] ?? "";
      const n = geoid?.(lat, lon) ?? null;
      const measured = String(row.measured ?? "").trim() ? toNumber(row.measured) : null;
      let elevation = null;
      if (n !== null) row.undulation = fixed(n, 2);
      if (n !== null && measured !== null) row.own = Number.isNaN(measured) ? "Altura inválida" : fixed(measured - n, 2);
      try {
        ({ elevation } = await queryElevation(lat, lon, resolution));
        row.elevation = fixed(elevation, 2);
        if (n !== null) row.ellipsoidal = fixed(elevation + n, 2);
      } catch {
        row.error = "Sin respuesta";
        failed += 1;
      }
      const source = keptPoint(row, lat, lon);
      entries.push({ name: source?.point.name ?? `Fila ${position + 1}`, lat, lon, heights: heightsAt({ elevation, n, measured, resolution }), source });
    }
    sheet.refresh();
  }
  batchDone = true;
  batchResult = elevationVariable(entries, resolution);
  if (batchResult) recordResult(batchResult);
  setBusy($("#queryBatch"), false);
  $("#copyBatch").disabled = false;
  $("#downloadCsv").disabled = false;
  const done = filled.length - failed;
  setStatus(status, failed ? `${done} de ${filled.length} elevaciones obtenidas; ${failed} con error.` : `${done} ${done === 1 ? "elevación obtenida" : "elevaciones obtenidas"} con CEM ${resolution} m.${geoid ? "" : " No se pudo leer el geoide."}`, failed || !geoid ? "warning" : "success");
});

/* ---------- Variables ---------- */

/** De qué punto guardado salió un renglón, o null si ya se escribieron otras coordenadas. */
const origins = new WeakMap();
let pointOrigin = null;
function keptPoint(row, lat, lon) {
  const origin = row === "point" ? pointOrigin : origins.get(row);
  return origin && origin.lat === lat && origin.lon === lon ? origin.source : null;
}

// El CEM se consulta en latitud y longitud; NAD27 queda a unos 200 m, así que antes se transforma.
const CEM_DATUMS = ["itrf2008", "itrf92", "itrf2014", "wgs84"];
const geographic = (points, system) => pointsFor({ id: "", revision: 0, system, data: { points } }, { kind: "geographic", datum: system.datum });
/** Solo la altura elipsoidal en ITRF2008 entra como medición GNSS: el geoide está en ese marco. */
const gnssHeight = ({ heights }, { datum }) => (datum === "itrf2008" ? heights?.find(({ type, reference }) => type === "ellipsoidal" && !/CEM/.test(reference ?? ""))?.value : undefined) ?? "";

saveButton($("#savePoint"), () => lastPoint);
saveButton($("#saveChart"), () => lastChart);
variableInput({
  button: $("#useChart"),
  need: () => ({ types: ["sheet"] }),
  hasData: () => false,
  apply({ variable }) {
    selectTab("tabChart");
    const { key, resolution, model } = variable.data;
    Object.entries({ chartCode: key, chartResolution: resolution, chartModel: model }).forEach(([id, value]) => { $(`#${id}`).value = value; });
    $("#chartForm").requestSubmit();
    return { message: `Carta ${key}.` };
  }
});
saveButton($("#saveBatch"), () => batchResult);

// Primero la hoja: el panel de variables manda ahí las listas, y aquí abajo solo llegan las alturas sueltas.
variableInput({
  button: $("#useBatch"),
  need: () => ({ types: ["points"], system: null, datums: CEM_DATUMS, local: false }),
  hasData: () => sheet.getFilledRows().length > 0,
  apply({ variable, points, system, replace }) {
    const clean = ({ lat, lon, measured }) => ({ lat, lon, measured });
    const setRows = (rows, sources) => {
      sheet.setRows(rows);
      sheet.getRows().forEach((row, index) => { if (sources[index]) origins.set(row, sources[index]); });
    };
    const before = sheet.getFilledRows().map(({ row }) => ({ row: clean(row), source: origins.get(row) }));
    const kept = replace ? [] : before;
    const spots = geographic(points, system);
    setRows([...kept.map(({ row }) => row), ...spots.map(({ lat, lon }, index) => ({ lat: String(lat), lon: String(lon), measured: String(gnssHeight(points[index], system)) }))],
      [...kept.map(({ source }) => source), ...spots.map(({ lat, lon }, index) => ({ lat, lon, source: { point: points[index], system } }))]);
    selectTab("tabBatch");
    setStatus($("#batchStatus"), "");
    return { message: `${points.length === 1 ? "Entró 1 punto" : `Entraron ${points.length} puntos`} de «${variable.name}». Toca «Consultar hoja».`, undo: () => setRows(before.map(({ row }) => row), before.map(({ source }) => source)) };
  }
});

variableInput({
  button: $("#usePoint"),
  need: () => ({ types: ["points", "number"], quantities: ["ellipsoidal"], system: null, datums: CEM_DATUMS, local: false, single: true }),
  hasData: () => false,
  apply({ variable, points, system, value }) {
    const fields = ["latitude", "longitude", "measuredHeight"], before = fields.map(id => $(`#${id}`).value), beforeOrigin = pointOrigin;
    if (points) {
      const [{ lat, lon }] = geographic(points, system);
      [lat, lon, gnssHeight(points[0], system)].forEach((item, index) => { $(`#${fields[index]}`).value = String(item); });
      pointOrigin = { lat, lon, source: { point: points[0], system } };
    } else $("#measuredHeight").value = String(value);
    selectTab("tabPoint");
    return { message: points ? `«${points[0].name}» listo para consultar.` : `Altura GNSS: ${formatNumber(value, 3)} m, de «${variable.name}».`, undo: () => { fields.forEach((id, index) => { $(`#${id}`).value = before[index]; }); pointOrigin = beforeOrigin; } };
  }
});

$("#clearBatch").addEventListener("click", () => {
  sheet.clear();
  setStatus($("#batchStatus"), "");
});
$("#copyBatch").addEventListener("click", async event => {
  if (await copyText(toTsv(batchTable()))) flashLabel(event.currentTarget, "Copiado");
  else toast("No se pudo copiar al portapapeles.", { tone: "danger" });
});
$("#downloadCsv").addEventListener("click", () => downloadCsv(batchTable(), "consultas_cem.csv"));

function findSheet(key) {
  selectTab("tabChart");
  $("#chartCode").value = key;
  $("#chartResolution").value = "5";
  $("#chartForm").requestSubmit();
}
const viewer = initViewer({
  onFindSheet: findSheet,
  onPick: (lat, lon) => {
    $("#latitude").value = fixed(lat, 6);
    $("#longitude").value = fixed(lon, 6);
  }
});
// Con espacio, el visor acompaña a las demás pestañas (misma condición que en el CSS).
const wide = matchMedia("(min-width: 1200px) and (min-height: 760px)");
const selectTab = initTabs($("#sourceTabs"), {
  onChange: id => {
    if (wide.matches) return;
    if (id === "tabViewer") viewer.invalidate(); else viewer.deactivate();
  }
});
function arrange() {
  if (wide.matches) {
    if ($("#tabViewer").getAttribute("aria-selected") === "true") selectTab("tabPoint");
    viewer.invalidate();
  } else if ($("#tabViewer").getAttribute("aria-selected") !== "true") viewer.deactivate();
}
wide.addEventListener("change", arrange);
arrange();
const showViewer = () => { if (!wide.matches) selectTab("tabViewer"); };
$("#viewChartInViewer").addEventListener("click", event => {
  const { clave, modelo } = event.currentTarget.dataset;
  showViewer();
  viewer.loadCartaFromHub({ clave, resolucion: "5", modelo });
});
hubAvailable().then(available => { $("#chartHubNotice").hidden = available; });

/* ---------- Sheet chosen on the ArMAPS grid ---------- */

let lastSheetAt = 0;
function consumeSheetHandoff(payload) {
  if (!payload?.key || payload.at === lastSheetAt) return;
  lastSheetAt = payload.at;
  try { sessionStorage.removeItem(SHEET_HANDOFF_KEY); } catch { /* storage blocked */ }
  findSheet(payload.key);
}
try { consumeSheetHandoff(JSON.parse(sessionStorage.getItem(SHEET_HANDOFF_KEY))); } catch { /* nothing to open */ }
try { new BroadcastChannel(SHEET_CHANNEL).onmessage = event => consumeSheetHandoff(event.data); } catch { /* no BroadcastChannel */ }
