/* Diálogo "Abrir puntos": lee el archivo o lo pegado, muestra lo que entendió y lo entrega al confirmar. */
import { $, $$, html, plural, render } from "../../assets/js/core/dom.js";
import { formatNumber } from "../../assets/js/core/format.js";
import { notice } from "../../assets/js/core/ui.js";
import { readCivilcadReport } from "./civilcad.js";
import { DATUMS, systemLabel } from "./job.js";
import { checkPoints, guessColumns, readPoints, splitTable, warningTexts } from "./points.js";
import { formatAngle } from "./radiation.js";

const meters = value => formatNumber(value, 3, 3);
const reading = ({ angle, distance }) => `${angle === null ? "sin ángulo" : formatAngle(angle)} y ${meters(distance)} m`;

/** Excel guarda CSV en UTF-8 o en Windows-1252, y "texto Unicode" en UTF-16; CivilCAD, en Windows-1252. */
function decode(buffer) {
  const [a, b] = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(buffer);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

export const datumOptions = html`${Object.entries(DATUMS).map(([id, { name }]) => html`<option value="${id}">${name}</option>`)}`;

const dialog = $("#importDialog");
const text = $("#importText"), zone = $("#importZone"), datum = $("#importDatum");
const columnSelects = Object.fromEntries($$("[data-column]", dialog).map(select => [select.dataset.column, select]));
render(datum, html`<option value="">Elige…</option>${datumOptions}`);

let job = null;
let rows = [];
let result = null; // { points, stations }

const isReport = () => /ESTACADO DE PUNTOS/i.test(text.value);
const isUtm = () => Boolean(zone.value) && zone.value !== "local";

function readReport() {
  const report = readCivilcadReport(text.value);
  const differences = report.mismatches.slice(0, 5)
    .map(({ point, reported, computed }) => `${point}: el reporte dice ${reading(reported)}; sus coordenadas dan ${reading(computed)}.`);
  const notices = html`
    ${differences.length ? notice("warning", differences.join(" "), `${plural(report.mismatches.length, "punto no coincide", "puntos no coinciden")} al recalcular`)
      : notice("success", "Los ángulos y distancias del reporte coinciden al recalcularlos.")}
    ${report.conflicts.length ? notice("warning", `Aparecen con coordenadas distintas: ${report.conflicts.join(", ")}. Se usa la primera.`) : ""}
    ${report.skipped.length ? notice("warning", report.skipped.slice(0, 5).join(" / "), `${plural(report.skipped.length, "renglón no se entendió", "renglones no se entendieron")}`) : ""}`;
  return { result: report, notices };
}

function proposeColumns() {
  rows = splitTable(text.value);
  const guess = guessColumns(rows);
  const sample = rows.reduce((widest, row) => (row.length > widest.length ? row : widest), []);
  const options = sample.map((cell, i) => html`<option value="${i}">${i + 1}: ${String(cell).slice(0, 24) || "vacía"}</option>`);
  Object.entries(columnSelects).forEach(([key, select]) => {
    render(select, html`<option value="">${key === "name" ? "Numerar solos" : "Elige…"}</option>${options}`);
    select.value = guess?.[key] ?? "";
  });
}

function readTable() {
  const pick = key => (columnSelects[key].value === "" ? null : Number(columnSelects[key].value));
  const columns = { name: pick("name"), n: pick("n"), e: pick("e") };
  if (columns.n === null || columns.e === null) return { result: null, notices: notice("info", "Elige qué columna es norte y cuál es este.") };
  if (columns.n === columns.e) return { result: null, notices: notice("danger", "Norte y este no pueden ser la misma columna.") };
  const { points, invalid } = readPoints(rows, columns);
  const listed = invalid.slice(0, 5).map(({ row, text: line }) => `${row}: ${line}`).join(" / ");
  return {
    result: { points, stations: [] },
    notices: html`${points.length ? "" : notice("danger", "No se encontraron puntos. Revisa qué columna es norte y cuál es este.")}
      ${invalid.length ? notice("warning", listed, plural(invalid.length, "fila no se pudo leer", "filas no se pudieron leer")) : ""}`
  };
}

/** Vuelve a leer el texto. fresh: el contenido cambió, así que se proponen columnas otra vez. */
function update(fresh) {
  const utm = isUtm();
  const empty = !text.value.trim();
  $("#importDatumField").hidden = !utm;
  $("#importColumns").hidden = empty || isReport();

  let notices = "";
  result = null;
  if (!empty) {
    try {
      if (fresh && !isReport()) proposeColumns();
      ({ result, notices } = isReport() ? readReport() : readTable());
    } catch (error) {
      notices = notice("danger", error.message);
    }
  }

  const sameSystem = !job.points.length || !zone.value
    || (utm ? job.zone === Number(zone.value) && (!datum.value || job.datum === datum.value) : job.zone === null);
  const points = result?.points ?? [];
  const warnings = points.length ? warningTexts(checkPoints(points, { utm })) : [];
  render($("#importPreview"), html`
    ${points.length ? html`<p><strong>${plural(points.length, "punto", "puntos")}${result.stations.length ? ` y ${plural(result.stations.length, "base", "bases")}` : ""}</strong></p>
      <div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>Punto</th><th class="is-num">Norte</th><th class="is-num">Este</th></tr></thead>
      <tbody>${points.slice(0, 4).map(({ name, n, e }) => html`<tr><td>${name}</td><td class="is-num">${meters(n)}</td><td class="is-num">${meters(e)}</td></tr>`)}</tbody></table></div>` : ""}
    ${notices}
    ${warnings.length ? notice("warning", warnings.join(" ")) : ""}
    ${sameSystem ? "" : notice("danger", `El trabajo está en ${systemLabel(job)} y no se pueden mezclar coordenadas distintas. Transfórmalas antes o empieza un trabajo nuevo.`)}`);
  $("#importConfirm").disabled = !points.length || !zone.value || (utm && !datum.value) || !sameSystem;
}

text.addEventListener("input", () => update(true));
[zone, datum, ...Object.values(columnSelects)].forEach(select => select.addEventListener("change", () => update(false)));
$("#importFile").addEventListener("change", async event => {
  const [file] = event.target.files;
  if (!file) return;
  const buffer = await file.arrayBuffer();
  event.target.value = ""; // permite volver a elegir el mismo archivo
  text.value = decode(buffer);
  update(true);
});

/** Resuelve { points, stations, zone, datum } o null si se cancela. */
export function openImport(currentJob) {
  job = currentJob;
  text.value = "";
  zone.value = job.points.length ? String(job.zone ?? "local") : "";
  datum.value = job.points.length ? job.datum ?? "" : "";
  update(true);
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => {
      if (dialog.returnValue !== "confirm" || !result) { resolve(null); return; }
      const utm = isUtm();
      resolve({ points: result.points, stations: result.stations, zone: utm ? Number(zone.value) : null, datum: utm ? datum.value : null });
    }, { once: true });
  });
}
