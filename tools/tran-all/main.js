/*
 * TRAN-ALL interface: configuration, editable point sheet, transformation run and results.
 * Service logic lives in core/inegi.js; the printable report in report.js.
 */
import { $, $$, html, render } from "../../assets/js/core/dom.js";
import { icon } from "../../assets/js/core/icons.js";
import { setStatus, setBusy, flashLabel, notice, toast } from "../../assets/js/core/ui.js";
import { parseNumber, formatNumber, fixed } from "../../assets/js/core/format.js";
import { copyText, toTsv } from "../../assets/js/core/io.js";
import { createSheet } from "../../assets/js/core/sheet.js";
import { ELLIPSOIDS, utmToGeographic } from "../../assets/js/core/geodesy.js";
import { createPointsMap } from "../../assets/js/core/points-map.js";
import { FRAME_NAMES, routeFor, transformPoints } from "../../assets/js/core/inegi.js";
import { openReport } from "./report.js";
import { resultVariable } from "./variable.js";
import { recordResult } from "../../assets/js/core/variables.js";
import { saveButton, variableInput } from "../../assets/js/core/variables-ui.js";

const FIELDS = { sourceFrame: "source_frame", targetFrame: "target_frame", zone: "zone", zType: "z_type" };
const STATUS = {
  transformado: { label: "Transformado", tone: "success" },
  sin_transformacion: { label: "Sin transformación", tone: "" },
  procesando: { label: "Procesando", tone: "warning" },
  bloqueado: { label: "Bloqueado", tone: "danger" }
};
const HEADERS = ["ID", "Este origen", "Norte origen", "Z original", "Este destino", "Norte destino", "Altura destino", "Estado", "Observaciones"];

// Van tras las columnas de siempre al copiar; el reporte impreso no las lleva.
const EXTRA_HEADERS = ["ΔE (m)", "ΔN (m)", "Desplazamiento (m)", "Latitud destino", "Longitud destino"];
const FRAMES = {
  nad27: { ellipsoid: ELLIPSOIDS.clarke1866, epoch: "Sin época" },
  itrf92: { ellipsoid: ELLIPSOIDS.grs80, epoch: "1988.0" },
  itrf2008: { ellipsoid: ELLIPSOIDS.grs80, epoch: "2010.0" }
};

let busy = false;
let lastRun = null;

/* ---------- Configuration ---------- */

function configuration() {
  const config = Object.fromEntries(Object.entries(FIELDS).map(([id, key]) => {
    const value = $(`#${id}`).value;
    return [key, id === "zone" && value ? Number(value) : value];
  }));
  config.hemisphere = "N";
  return config;
}

const configComplete = config => Object.values(FIELDS).every(key => config[key]);

function renderRouteNotice() {
  const config = configuration();
  const container = $("#routeNotice");
  if (!config.source_frame || !config.target_frame) {
    render(container, "");
    return;
  }
  const route = routeFor(config);
  if (!route.length) {
    render(container, notice("info", "Los marcos son iguales: las coordenadas se conservan sin consultar a INEGI."));
  } else if (route.includes("TRANITRF") && config.z_type && config.z_type !== "ellipsoidal") {
    render(container, notice("warning", `La ruta ${route.join(" → ")} usa TRANITRF, que requiere Z como altura elipsoidal.`, "Tipo de Z incompatible"));
  } else {
    const detail = route.includes("TRANITRF") ? "TRANITRF procesa el lote completo y requiere altura elipsoidal." : "TRANINV consulta cada punto por separado.";
    render(container, notice("info", detail, `Ruta: ${route.join(" → ")}`));
  }
}

/* ---------- Points ---------- */

const newPoint = index => ({ id: `P${String(index + 1).padStart(2, "0")}`, easting: "", northing: "", z: "" });

const sheet = createSheet($("#pointsSheet"), {
  columns: [
    { key: "id", label: "ID", placeholder: "P01" },
    { key: "easting", label: "Este", numeric: true, placeholder: "500000" },
    { key: "northing", label: "Norte", numeric: true, placeholder: "2300000" },
    { key: "z", label: "Z", numeric: true, placeholder: "0" }
  ],
  minRows: 0,
  newRow: newPoint,
  emptyText: "No hay puntos. Pega datos desde Excel o agrega una fila.",
  onChange: () => {
    updateInterface();
    if (!lastRun) showMap();
  }
});

function validPoints() {
  return sheet.getRows().map(row => ({
    id: String(row.id ?? "").trim(),
    easting: parseNumber(row.easting),
    northing: parseNumber(row.northing),
    z: parseNumber(row.z)
  })).filter(point => point.id && point.easting !== null && point.northing !== null && point.z !== null);
}

/* ---------- Interface state ---------- */

function setStep(name, state) {
  const step = $(`.sp-step[data-step="${name}"]`);
  step.dataset.state = state;
  render(step.querySelector(".sp-step__num"), state === "done" ? icon("check") : String([...step.parentElement.children].indexOf(step) + 1));
}

function updateInterface() {
  const config = configuration();
  const total = sheet.getRows().length;
  const valid = validPoints().length;
  const incompatibleZ = routeFor(config).includes("TRANITRF") && config.z_type && config.z_type !== "ellipsoidal";
  const ready = configComplete(config) && valid > 0 && !incompatibleZ;
  $("#transform").disabled = busy || !ready;
  setStep("config", configComplete(config) ? "done" : "current");
  setStep("points", valid ? "done" : configComplete(config) ? "current" : "");
  setStep("results", lastRun ? "done" : ready ? "current" : "");

  const status = $("#pointsStatus");
  if (!total) setStatus(status, "");
  else if (valid === total) setStatus(status, `${valid} ${valid === 1 ? "punto válido" : "puntos válidos"}.`, "success");
  else setStatus(status, `${valid} de ${total} filas válidas. Cada punto necesita ID, Este, Norte y Z numéricos.`, "warning");
}

/* ---------- Results ---------- */

const map = createPointsMap($("#map"));

/** Lo que cambió el punto en planta y su posición geográfica en el marco de destino. */
function comparison(source, point, config) {
  const { easting, northing } = point.target ?? {};
  if (!Number.isFinite(easting) || !Number.isFinite(northing)) return null;
  const dE = easting - source.easting, dN = northing - source.northing;
  return { dE, dN, shift: Math.hypot(dE, dN), ...utmToGeographic(easting, northing, config.zone, FRAMES[config.target_frame]) };
}
const extraCells = result => (result
  ? [formatNumber(result.dE, 3, 3), formatNumber(result.dN, 3, 3), formatNumber(result.shift, 3, 3), fixed(result.latitude, 8), fixed(result.longitude, 8)]
  : EXTRA_HEADERS.map(() => "")).map(text => ({ text, numeric: true }));

/** En pantalla, estado y observaciones cierran la fila. */
const screenOrder = (base, extra) => [...base.slice(0, 7), ...extra, ...base.slice(7)];

function renderSummary() {
  const config = lastRun?.config ?? configuration();
  const frames = [config.source_frame, config.target_frame].map(id => ({ id, ...FRAMES[id] }));
  const compared = lastRun?.compared.filter(Boolean) ?? [];
  const range = key => {
    const values = compared.map(item => item[key]);
    return [Math.min(...values), values.reduce((sum, value) => sum + value, 0) / values.length, Math.max(...values)].map(value => html`<td class="is-num">${formatNumber(value, 3, 3)}</td>`);
  };
  render($("#summary"), html`
    ${compared.length ? html`<div class="sp-table-wrap"><table class="sp-table" aria-label="Desplazamiento del lote">
      <thead><tr><th>Desplazamiento (m)</th><th class="is-num">Mínimo</th><th class="is-num">Promedio</th><th class="is-num">Máximo</th></tr></thead>
      <tbody>${[["ΔE", "dE"], ["ΔN", "dN"], ["En planta", "shift"]].map(([label, key]) => html`<tr><td>${label}</td>${range(key)}</tr>`)}</tbody>
    </table></div>
    <p class="sp-muted">Un punto con un desplazamiento distinto al del resto suele ser un error de captura.</p>` : ""}
    <div class="sp-table-wrap"><table class="sp-table" aria-label="Marcos de referencia">
      <thead><tr><th>Marco</th><th>Origen</th><th>Destino</th></tr></thead>
      <tbody>${[["Nombre", item => FRAME_NAMES[item.id]], ["Elipsoide", item => item.ellipsoid?.name],
        ["Semieje mayor", item => item.ellipsoid && `${formatNumber(item.ellipsoid.a, 1)} m`],
        ["Aplanamiento", item => item.ellipsoid && `1 / ${fixed(1 / item.ellipsoid.f, 9)}`], ["Época", item => item.epoch]]
        .map(([label, value]) => html`<tr><td>${label}</td>${frames.map(item => html`<td>${value(item) ?? "—"}</td>`)}</tr>`)}</tbody>
    </table></div>`);
}

/** Antes de transformar, el mapa ubica los puntos capturados con el marco de origen. */
function showMap() {
  const config = configuration();
  const zone = config.zone || null;
  if (lastRun) {
    map.show(lastRun.compared.flatMap((item, index) => item ? [{ ...item, label: lastRun.rows[index][0].text }] : []), { zone: lastRun.config.zone });
    return;
  }
  const frame = FRAMES[config.source_frame];
  map.show(zone && frame ? validPoints().map(point => ({ ...utmToGeographic(point.easting, point.northing, zone, frame), label: point.id })) : [], { zone });
}

render($("#resultHead"), html`<tr>${screenOrder(HEADERS, EXTRA_HEADERS).map((label, index) => html`<th scope="col" class="${index > 0 && index < 12 ? "is-num" : ""}">${label}</th>`)}</tr>`);
render($("#resultRows"), html`<tr class="sp-table__empty"><td colspan="${HEADERS.length + EXTRA_HEADERS.length}">Los resultados aparecerán aquí después de transformar.</td></tr>`);

function resultCells(source, point) {
  const status = STATUS[point.status] || { label: point.status || "", tone: "" };
  return [
    { text: source.id },
    { text: formatNumber(source.easting), numeric: true },
    { text: formatNumber(source.northing), numeric: true },
    { text: formatNumber(source.z), numeric: true },
    ...[point.target?.easting, point.target?.northing, point.target_height].map(value => ({ text: formatNumber(value), screen: formatNumber(value, 4), numeric: true })),
    { text: status.label, tone: status.tone, badge: true },
    { text: point.warning || "", wrap: true }
  ];
}

function renderResults(points, report, messages, config) {
  const byId = new Map(report.points.map(point => [point.id, point]));
  const failed = messages.some(message => message.tone === "danger");
  const rows = points.map(source => resultCells(source, byId.get(source.id) || { status: "bloqueado", warning: failed ? "El proceso se detuvo antes de este punto." : "" }));
  const compared = points.map(source => comparison(source, byId.get(source.id) || {}, config));
  lastRun = { report, rows, compared, config };
  render($("#resultRows"), rows.map((base, index) => html`<tr>${screenOrder(base, extraCells(compared[index])).map(cell => cell.badge
    ? html`<td><span class="sp-badge${cell.tone ? ` sp-badge--${cell.tone}` : ""}">${cell.text}</span></td>`
    : html`<td class="${cell.numeric ? "is-num" : cell.wrap ? "is-wrap" : ""}" title="${cell.screen ? cell.text : ""}">${cell.screen ?? cell.text}</td>`)}</tr>`));
  render($("#messages"), messages.map(message => notice(message.tone, message.text)));
  $("#copyResults").disabled = !rows.length;
  $("#generateReport").disabled = !rows.length;
  renderSummary();
  showMap();
}

async function runTransformation() {
  if (busy) return;
  const points = validPoints();
  const config = configuration();
  busy = true;
  updateInterface();
  setBusy($("#transform"), true, "Transformando…");
  render($("#messages"), "");
  $("#resultsCard").scrollIntoView({ behavior: "smooth", block: "start" });
  try {
    const { report, messages } = await transformPoints(points, config, {
      onProgress: text => setStatus($("#progress"), text, "busy")
    });
    renderResults(points, report, messages, config);
    const draft = resultVariable(report);
    if (draft) recordResult(draft);
  } finally {
    busy = false;
    setBusy($("#transform"), false);
    setStatus($("#progress"), "");
    updateInterface();
  }
}

async function copyResults(event) {
  if (!lastRun?.rows.length) return;
  const text = toTsv([[...HEADERS, ...EXTRA_HEADERS], ...lastRun.rows.map((cells, index) => [...cells, ...extraCells(lastRun.compared[index])].map(cell => cell.text))]);
  if (await copyText(text)) flashLabel(event.currentTarget, "Copiado");
  else toast("No se pudo copiar al portapapeles.", { tone: "danger" });
}

function generateReport() {
  if (!lastRun) return;
  if (!openReport(lastRun.report, HEADERS, lastRun.rows)) {
    toast("El navegador bloqueó la pestaña del reporte. Permite las ventanas emergentes para este sitio.", { tone: "danger" });
  }
}

/* ---------- Variables ---------- */

saveButton($("#saveVariable"), () => lastRun && resultVariable(lastRun.report));

variableInput({
  button: $("#useVariable"),
  need() {
    const { source_frame: datum, zone } = configuration();
    const started = sheet.getRows().length && datum && zone;
    return { types: ["points"], system: started ? { kind: "utm", zone, datum } : null, kind: "utm", zones: [11, 12, 13, 14, 15, 16], datums: Object.keys(FRAMES), local: false };
  },
  hasData: () => sheet.getRows().length > 0,
  apply({ points, system, replace }) {
    const before = { rows: structuredClone(sheet.getRows()), fields: Object.keys(FIELDS).map(id => [id, $(`#${id}`).value]) };
    const restore = ({ rows, fields }) => {
      fields.forEach(([id, value]) => { $(`#${id}`).value = value; });
      sheet.setRows(rows);
      renderRouteNotice();
      updateInterface();
    };
    const kept = replace ? [] : before.rows;
    const types = new Set(points.map(point => point.heights?.[0]?.type ?? null));
    const zType = types.size === 1 && !types.has(null) ? [...types][0] : null;
    const rows = points.map(({ name, n, e, heights }) => ({ id: name, easting: String(e), northing: String(n), z: heights?.length ? String(heights[0].value) : "" }));
    restore({
      rows: [...kept, ...rows],
      fields: [["sourceFrame", system.datum], ["zone", String(system.zone)], ...(kept.length ? [] : [["zType", zType ?? ""]])]
    });
    const missing = rows.filter(row => !row.z).length;
    return {
      message: `${rows.length === 1 ? "Entró 1 punto" : `Entraron ${rows.length} puntos`}.${missing ? ` ${missing === rows.length ? "No traen" : `${missing} no traen`} Z: escríbela antes de transformar.` : ""}`,
      undo: () => restore(before)
    };
  }
});

/* ---------- Events ---------- */

Object.keys(FIELDS).forEach(id => $(`#${id}`).addEventListener("change", () => {
  renderRouteNotice();
  updateInterface();
  if (!lastRun) { renderSummary(); showMap(); }
}));
$("#addPoint").addEventListener("click", () => sheet.addRow());
$("#swapCoordinates").addEventListener("click", () => sheet.swap("easting", "northing"));
$("#clearPoints").addEventListener("click", () => sheet.clear());
$("#transform").addEventListener("click", runTransformation);
$("#copyResults").addEventListener("click", copyResults);
$("#generateReport").addEventListener("click", generateReport);

$$(".sp-step").forEach(step => { step.dataset.state = ""; });
updateInterface();
renderSummary();
showMap();
