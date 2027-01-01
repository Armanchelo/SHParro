/*
 * Conversor UTM: UTM ⇄ geographic conversion for a single point or a pasted sheet.
 */
import { $, $$, html, render } from "../../assets/js/core/dom.js";
import { icon } from "../../assets/js/core/icons.js";
import { setStatus, flashLabel, initTabs } from "../../assets/js/core/ui.js";
import { parseNumber, fixed } from "../../assets/js/core/format.js";
import { copyText, toTsv, downloadCsv } from "../../assets/js/core/io.js";
import { createSheet } from "../../assets/js/core/sheet.js";
import {
  ELLIPSOIDS, utmToGeographic, geographicToUtm, assertGeographicInZone,
  validateZone, zoneForLongitude, centralMeridian, gridFactors, formatDms, parseAngle
} from "../../assets/js/core/geodesy.js";
import { loadGeoid } from "../../assets/js/core/geoid.js";
import { pointFacts, sheetKeys } from "../../assets/js/core/point-info.js";
import { createPointsMap } from "../../assets/js/core/points-map.js";
import { recordResult, withIds } from "../../assets/js/core/variables.js";
import { saveButton, variableInput } from "../../assets/js/core/variables-ui.js";

const PRECISION = 6;
const DATUMS = {
  wgs84: { name: "WGS84", ellipsoid: ELLIPSOIDS.wgs84, axis: "6 378 137 m", flattening: "1 / 298.257223563", epoch: "Fijo", note: "Marco mundial compatible con GNSS moderno." },
  nad27: { name: "NAD27", ellipsoid: ELLIPSOIDS.clarke1866, axis: "6 378 206.4 m", flattening: "1 / 294.978698214", epoch: "Sin época dinámica", note: "Datum local norteamericano. Las transformaciones precisas requieren la rejilla regional oficial." },
  itrf92: { name: "ITRF92", ellipsoid: ELLIPSOIDS.grs80, axis: "6 378 137 m", flattening: "1 / 298.257222101", epoch: "1988.0", note: "Marco terrestre internacional referido a la época 1988.0." },
  itrf2008: { name: "ITRF2008", ellipsoid: ELLIPSOIDS.grs80, axis: "6 378 137 m", flattening: "1 / 298.257222101", epoch: "2010.0", note: "Marco terrestre internacional referido a la época 2010.0." },
  itrf2014: { name: "ITRF2014", ellipsoid: ELLIPSOIDS.grs80, axis: "6 378 137 m", flattening: "1 / 298.257222101", epoch: "2010.0", note: "Requiere coordenadas en la época indicada y el movimiento de placa para otros periodos." }
};
const MODES = {
  "utm-geographic": {
    inputs: [{ key: "a", label: "Este", numeric: true, placeholder: "500000" }, { key: "b", label: "Norte", numeric: true, placeholder: "2300000" }],
    outputs: ["Latitud", "Longitud"],
    help: "Pega desde Excel dos columnas: Este y Norte."
  },
  "geographic-utm": {
    inputs: [{ key: "a", label: "Latitud", placeholder: "20.674" }, { key: "b", label: "Longitud", placeholder: "-103.343" }],
    outputs: ["Este", "Norte", "Zona"],
    help: "Pega desde Excel dos columnas: Latitud y Longitud, en el formato seleccionado."
  }
};

let mode = "utm-geographic";
const toNumber = value => parseNumber(value, { decimalComma: true }) ?? NaN;
const datum = () => DATUMS[$("#sourceDatum").value];
const isNad27 = () => datum() === DATUMS.nad27;

/* ---------- Conversion ---------- */

function resolveZone(longitude) {
  const value = $("#zone").value;
  if (value === "auto") {
    if (!Number.isFinite(longitude)) throw new Error("Captura una longitud válida para calcular la zona.");
    return zoneForLongitude(longitude);
  }
  return validateZone(value);
}

/** Converts one pair of raw inputs; the result always carries latitude and longitude. */
function convert(a, b) {
  const { ellipsoid } = datum();
  if (mode === "utm-geographic") {
    const zone = resolveZone();
    const result = utmToGeographic(toNumber(a), toNumber(b), zone, { south: $("#hemisphere").value === "S", ellipsoid });
    return { ...result, zone };
  }
  const format = $("#geoFormat").value;
  const latitude = parseAngle(a, format, toNumber);
  const longitude = parseAngle(b, format, toNumber);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("Revisa el formato de latitud y longitud.");
  const zone = resolveZone(longitude);
  assertGeographicInZone(latitude, longitude, zone);
  return { ...geographicToUtm(latitude, longitude, zone, { ellipsoid }), zone, latitude, longitude };
}

const outputValues = result => mode === "utm-geographic"
  ? [fixed(result.latitude, PRECISION), fixed(result.longitude, PRECISION)]
  : [fixed(result.easting, PRECISION), fixed(result.northing, PRECISION), `${result.zone}${result.south ? "S" : "N"}`];

/** Columnas de consulta: van al final para no mover las que ya se pegaban en Excel. */
const EXTRA_HEADERS = ["Factor k", "Convergencia", "Carta 1:50,000"];
function extraValues({ latitude, longitude, zone }) {
  const { k, convergence } = gridFactors(latitude, longitude, zone, datum());
  return [fixed(k, 8), formatDms(convergence, 1), isNad27() ? "" : sheetKeys(latitude, longitude)["50k"] ?? ""];
}

/* ---------- Single point ---------- */

let shown = null; // resultado en pantalla; la ondulación llega después y puede ser de otro

/** Todo lo que se sabe del punto. title dice de qué fila salió. */
function renderPoint(result, title = "") {
  shown = result;
  const values = outputValues(result);
  const { latitude, longitude, zone } = result;
  const metrics = mode === "utm-geographic"
    ? [metric("Latitud", values[0]), metric("Longitud", values[1])]
    : [metric("Este (m)", values[0]), metric("Norte (m)", values[1]), metric("Zona", values[2])];
  render($("#singleResult"), html`
    ${title ? html`<strong>${title}</strong>` : ""}
    <div class="sp-result__grid">${metrics}</div>
    <dl class="sp-kv sp-kv--lines utm-facts">
      ${pointFacts(latitude, longitude, zone, { ellipsoid: datum().ellipsoid, approximate: isNad27() }).map(([label, value]) => html`<dt>${label}</dt><dd>${value}</dd>`)}
      ${isNad27() ? "" : html`<dt>Ondulación del geoide N</dt><dd id="undulation">…</dd>`}
    </dl>
    <div class="sp-cluster">
      <span class="sp-muted">Datum de origen: ${datum().name}</span>
      <button class="sp-btn sp-btn--sm sp-spacer" type="button" id="copySingle">${icon("copy")}Copiar</button>
    </div>`);
  $("#singleResult").hidden = false;
  $("#copySingle").addEventListener("click", async event => {
    if (await copyText(values.join("\t"))) flashLabel(event.currentTarget, "Copiado");
  });
  if (!isNad27()) {
    loadGeoid().then(geoid => geoid(latitude, longitude), () => null).then(n => {
      if (shown === result) $("#undulation").textContent = n === null ? "—" : `${fixed(n, 2)} m`;
    });
  }
}

function hidePoint() {
  shown = null;
  $("#singleResult").hidden = true;
}

function metric(label, value) {
  return html`<div class="sp-metric"><span class="sp-metric__label">${label}</span><span class="sp-metric__value">${value}</span></div>`;
}

$("#singleForm").addEventListener("submit", event => {
  event.preventDefault();
  const status = $("#singleStatus");
  try {
    const [a, b] = mode === "utm-geographic"
      ? [$("#singleEasting").value, $("#singleNorthing").value]
      : [$("#latitude").value, $("#longitude").value];
    single = convert(a, b);
    renderPoint(single);
    recordResult(variableOf([["Coordenada", single]]));
    renderDatum();
    showMap();
    setStatus(status, "");
  } catch (error) {
    hidePoint();
    setStatus(status, error.message, "danger");
  }
});

/* ---------- Sheet ---------- */

let batchDone = false;
const sheet = createSheet($("#sheet"), {
  columns: MODES[mode].inputs,
  resultColumns: resultColumns(),
  commaSeparated: false,
  parse: value => parseNumber(value, { decimalComma: true }),
  onChange: () => {
    if (!batchDone) return;
    clearBatch();
    if (shown !== single) hidePoint();
    sheet.refresh();
    setBatchOutputs(false);
    showMap();
  }
});

function clearBatch() {
  batchDone = false;
  sheet.getRows().forEach(row => { delete row.out; delete row.error; delete row.result; });
}

function resultColumns() {
  return [...MODES[mode].outputs, ...EXTRA_HEADERS].map((label, index) => ({
    key: `out${index}`,
    label,
    numeric: true,
    render: row => row.error && index === 0
      ? html`<span class="utm-row-error">${row.error}</span>`
      : row.out?.[index] ?? ""
  }));
}

function setBatchOutputs(enabled) {
  $("#copyResults").disabled = !enabled;
  $("#downloadCsv").disabled = !enabled;
}

function convertBatch() {
  const filled = sheet.getFilledRows();
  if (!filled.length) {
    setStatus($("#batchStatus"), "Captura o pega al menos una coordenada.", "warning");
    return;
  }
  let errors = 0;
  clearBatch();
  filled.forEach(({ row }) => {
    try {
      row.result = convert(row.a, row.b);
      row.out = [...outputValues(row.result), ...extraValues(row.result)];
    } catch (error) {
      row.error = error.message;
      errors += 1;
    }
  });
  sheet.refresh();
  batchDone = true;
  setBatchOutputs(filled.length > errors);
  showMap();
  const converted = filled.length - errors;
  setStatus($("#batchStatus"),
    errors
      ? `${converted} de ${filled.length} filas convertidas; ${errors === 1 ? "revisa la fila con error" : `revisa las ${errors} filas con error`}.`
      : `${converted} ${converted === 1 ? "coordenada convertida" : "coordenadas convertidas"} con ${datum().name}.`,
    errors ? "warning" : "success");
}

function batchTable() {
  const header = [...MODES[mode].inputs.map(column => column.label), ...MODES[mode].outputs, "Datum", ...EXTRA_HEADERS];
  const rows = sheet.getFilledRows().filter(({ row }) => row.out).map(({ row }) => {
    const main = MODES[mode].outputs.length;
    return [row.a, row.b, ...row.out.slice(0, main), datum().name, ...row.out.slice(main)];
  });
  return [header, ...rows];
}

$("#convertBatch").addEventListener("click", () => {
  convertBatch();
  const draft = batchVariable();
  if (draft) recordResult(draft);
});
$("#swapColumns").addEventListener("click", () => sheet.swap("a", "b"));
$("#clearSheet").addEventListener("click", () => {
  sheet.clear();
  setStatus($("#batchStatus"), "");
});
$("#copyResults").addEventListener("click", async event => {
  if (await copyText(toTsv(batchTable()))) flashLabel(event.currentTarget, "Copiado");
});
$("#downloadCsv").addEventListener("click", () => downloadCsv(batchTable(), "coordenadas_convertidas.csv"));

/* ---------- Variables ---------- */

/** UTM si todo quedó en una zona del norte; si no, latitud y longitud, que sirven para cualquier zona. */
function variableOf(entries) {
  const zones = new Set(entries.map(([, { zone, south }]) => `${zone}${south ? "S" : "N"}`));
  const utm = mode === "geographic-utm" && zones.size === 1 && !entries[0][1].south;
  const sourceDatum = $("#sourceDatum").value;
  return {
    type: "points",
    name: entries.length === 1 ? "Punto convertido" : "Puntos convertidos",
    system: utm ? { kind: "utm", zone: entries[0][1].zone, datum: sourceDatum, epoch: null } : { kind: "geographic", datum: sourceDatum, epoch: null },
    data: {
      points: withIds(entries.map(([name, { latitude, longitude, easting, northing, zone }]) => {
        const { k, convergence } = gridFactors(latitude, longitude, zone, datum());
        return { name, ...(utm ? { n: northing, e: easting } : { lat: latitude, lon: longitude }), scale: k, convergence, source: { method: "calculated" } };
      }))
    },
    origin: { tool: "utm-converter", params: { conversión: mode === "geographic-utm" ? "Geográficas → UTM" : "UTM → Geográficas", datum: datum().name } }
  };
}

/** El nombre que traía el punto vale mientras no cambien sus coordenadas. */
const rowName = ({ row, index }) => (row.from && row.from.a === row.a && row.from.b === row.b ? row.from.name : `Fila ${index + 1}`);
const batchVariable = () => {
  const entries = mapped().map(entry => [rowName(entry), entry.row.result]);
  return batchDone && entries.length ? variableOf(entries) : null;
};
saveButton($("#saveVariable"), batchVariable);

variableInput({
  button: $("#useVariable"),
  need() {
    const filled = sheet.getFilledRows().length > 0;
    const current = { datum: $("#sourceDatum").value, ...(mode === "utm-geographic" ? { kind: "utm", zone: Number($("#zone").value) } : { kind: "geographic" }) };
    return { types: ["points"], system: filled ? current : null, zones: [11, 12, 13, 14, 15, 16], local: false };
  },
  hasData: () => sheet.getFilledRows().length > 0,
  apply({ variable, points, system, replace }) {
    const read = () => ({ mode, rows: structuredClone(sheet.getRows().map(({ a, b, from }) => ({ a, b, from }))), fields: ["zone", "hemisphere", "sourceDatum", "geoFormat"].map(id => [id, $(`#${id}`).value]) });
    const restore = state => {
      if (state.mode !== mode) setMode(state.mode);
      state.fields.forEach(([id, value]) => { $(`#${id}`).value = value; });
      clearBatch();
      setBatchOutputs(false);
      hidePoint();
      single = null;
      sheet.setRows(state.rows);
      setStatus($("#batchStatus"), "");
      renderDatum();
      showMap();
    };
    const before = read();
    const filled = sheet.getFilledRows().map(({ row }) => row);
    const kept = replace ? [] : filled.map(({ a, b, from }) => ({ a, b, from }));
    const utm = system.kind === "utm";
    const rows = points.map(point => {
      const [a, b] = (utm ? [point.e, point.n] : [point.lat, point.lon]).map(String);
      return { a, b, from: { a, b, name: point.name } };
    });
    restore({
      mode: utm ? "utm-geographic" : "geographic-utm", rows: [...kept, ...rows],
      fields: [["sourceDatum", system.datum], ...(utm ? [["zone", String(system.zone)], ["hemisphere", "N"]] : kept.length ? [] : [["zone", "auto"], ["geoFormat", "dd"]])]
    });
    return { message: `${rows.length === 1 ? "Entró 1 punto" : `Entraron ${rows.length} puntos`} de «${variable.name}». Toca «Convertir hoja».`, undo: () => restore(before) };
  }
});

/* ---------- Map ---------- */

const map = createPointsMap($("#map"), { onPick: index => pick(mapped()[index]) });
let single = null; // punto suelto, cuando no salió de la hoja

const mapped = () => sheet.getFilledRows().filter(({ row }) => row.result);
const zoneChosen = () => shown?.zone ?? (Number($("#zone").value) || null);

function showMap(focus) {
  const points = mapped().map(({ row, index }) => ({ ...row.result, label: `Fila ${index + 1}` }));
  if (single) points.push({ ...single, label: "Coordenada individual" });
  map.show(points, { zone: zoneChosen(), focus });
}

/** Muestra una fila convertida en el panel del punto y la resalta en el mapa. */
function pick(entry) {
  if (!entry || shown === entry.row.result) return;
  renderPoint(entry.row.result, `Fila ${entry.index + 1}`);
  setStatus($("#singleStatus"), "");
  renderDatum();
  showMap(mapped().findIndex(({ index }) => index === entry.index));
}
$("#sheet").addEventListener("focusin", event => {
  const index = Number(event.target.dataset.row ?? NaN);
  pick(mapped().find(entry => entry.index === index));
});

/* ---------- Mode and datum ---------- */

function setMode(next) {
  mode = next;
  $("#sheet").dataset.mode = mode;
  $$("[data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
  $$("[data-mode-only]").forEach(element => { element.hidden = element.dataset.modeOnly !== mode; });
  const autoOption = $("#zone option[data-geo-only]");
  autoOption.hidden = mode !== "geographic-utm";
  autoOption.disabled = mode !== "geographic-utm";
  if (mode !== "geographic-utm" && $("#zone").value === "auto") $("#zone").value = "14";
  $("#batchHelp").textContent = MODES[mode].help;
  single = null;
  hidePoint();
  setStatus($("#singleStatus"), "");
  setStatus($("#batchStatus"), "");
  clearBatch();
  sheet.setColumns(MODES[mode].inputs, resultColumns());
  renderDatum();
  showMap();
}

function renderDatum() {
  const current = datum();
  const zone = zoneChosen();
  const meridian = zone && centralMeridian(zone);
  render($("#datumSummary"), html`
    <dl class="sp-kv">
      ${zone ? html`<dt>Zona ${zone}</dt><dd>${meridian - 3}° a ${meridian + 3}°</dd>
      <dt>Meridiano central</dt><dd>${meridian}°</dd>` : ""}
      <dt>Falso este</dt><dd>500 000 m</dd>
      <dt>Escala en el meridiano</dt><dd>0.9996</dd>
      <dt>Datum</dt><dd>${current.name}</dd>
      <dt>Elipsoide</dt><dd>${current.ellipsoid.name}</dd>
      <dt>Semieje mayor</dt><dd>${current.axis}</dd>
      <dt>Aplanamiento</dt><dd>${current.flattening}</dd>
      <dt>Época</dt><dd>${current.epoch}</dd>
    </dl>
    <p>${current.note}</p>
    <p>Azimut geodésico = azimut de cuadrícula + convergencia.</p>`);
}

$$("[data-mode]").forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));
["#sourceDatum", "#zone", "#hemisphere", "#geoFormat"].forEach(id => $(id).addEventListener("change", () => {
  single = null;
  hidePoint(); // salió con los parámetros anteriores
  if (batchDone) convertBatch();
  else showMap();
  renderDatum();
}));

if (window.matchMedia("(max-width: 760px)").matches) $("#datumDetails").open = false;
initTabs($(".utm-sections"));
setMode(mode);
