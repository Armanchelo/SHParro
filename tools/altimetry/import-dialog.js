/* Diálogo "Abrir puntos": lee el archivo o lo pegado, muestra lo que entendió y lo entrega al confirmar. */
import { $, $$, html, plural, render } from "../../assets/js/core/dom.js";
import { formatNumber } from "../../assets/js/core/format.js";
import { decodeText, splitTable } from "../../assets/js/core/io.js";
import { notice } from "../../assets/js/core/ui.js";
import { guessColumns, readSurvey } from "./survey.js";

const meters = value => formatNumber(value, 3, 3);
const dialog = $("#importDialog");
const text = $("#importText");
const selects = Object.fromEntries($$("[data-column]", dialog).map(select => [select.dataset.column, select]));

let rows = [];
let points = [];
let fileName = "";

function proposeColumns() {
  rows = splitTable(text.value);
  const guess = guessColumns(rows);
  const sample = rows.reduce((widest, row) => (row.length > widest.length ? row : widest), []);
  const options = sample.map((cell, i) => html`<option value="${i}">${i + 1}: ${cell.slice(0, 24) || "vacía"}</option>`);
  Object.entries(selects).forEach(([key, select]) => {
    render(select, html`<option value="">${key === "name" ? "Numerar solos" : "Elige…"}</option>${options}`);
    select.value = guess[key] ?? "";
  });
}

function readTable() {
  const columns = Object.fromEntries(Object.entries(selects).map(([key, { value }]) => [key, value === "" ? null : Number(value)]));
  const needed = [columns.e, columns.n, columns.z];
  if (needed.includes(null)) return notice("info", "Elige qué columna es este, norte y elevación.");
  if (new Set(needed).size < 3) return notice("danger", "Este, norte y elevación deben ser columnas distintas.");
  const survey = readSurvey(rows, columns);
  points = survey.points;
  const listed = survey.invalid.slice(0, 5).map(({ row, text: line }) => `${row}: ${line}`).join(" / ");
  return html`${points.length ? "" : notice("danger", "No se encontraron puntos. Revisa las columnas.")}
    ${survey.invalid.length ? notice("warning", listed, plural(survey.invalid.length, "fila no se pudo leer", "filas no se pudieron leer")) : ""}`;
}

/** fresh: el contenido cambió, así que se proponen columnas otra vez. */
function update(fresh) {
  const empty = !text.value.trim();
  $("#importColumns").hidden = empty;
  points = [];
  if (fresh && !empty) proposeColumns();
  const notices = empty ? "" : readTable();
  render($("#importPreview"), html`
    ${points.length ? html`<p><strong>${plural(points.length, "punto", "puntos")}</strong></p>
      <div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>Punto</th><th class="is-num">Este</th><th class="is-num">Norte</th><th class="is-num">Elevación</th></tr></thead>
      <tbody>${points.slice(0, 4).map(({ name, e, n, z }) => html`<tr><td>${name}</td><td class="is-num">${meters(e)}</td><td class="is-num">${meters(n)}</td><td class="is-num">${meters(z)}</td></tr>`)}</tbody></table></div>` : ""}
    ${notices}`);
  $("#importConfirm").disabled = !points.length;
}

text.addEventListener("input", () => update(true));
Object.values(selects).forEach(select => select.addEventListener("change", () => update(false)));
$("#importFile").addEventListener("change", async event => {
  const [file] = event.target.files;
  if (!file) return;
  const buffer = await file.arrayBuffer();
  event.target.value = ""; // permite volver a elegir el mismo archivo
  fileName = file.name.replace(/\.[^.]+$/, "");
  text.value = decodeText(buffer);
  update(true);
});

/** Resuelve { points, name } o null si se cancela. */
export function openImport() {
  text.value = fileName = "";
  update(true);
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm" && points.length ? { points, name: fileName } : null), { once: true });
  });
}
