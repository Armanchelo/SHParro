import { $, $$, html, on, plural, raw, render } from "../../assets/js/core/dom.js";
import { fixed, formatNumber, parseNumber } from "../../assets/js/core/format.js";
import { icon } from "../../assets/js/core/icons.js";
import { confirmDialog, initTabs, notice, setBusy, setStatus, toast } from "../../assets/js/core/ui.js";
import {
  activeBase, addBase, addPoint, baseFactors, baseTable, clearPoints, connect, createJob, findPoint, importPoints, keepUnassigned,
  lineNear, nextName, pointNear, removeBase, removePoint, snap
} from "./job.js";
import { azimuth, checkBase, distance, formatAngle, pointFrom, readAngle } from "./radiation.js";
import { checkPoints, warningTexts } from "./points.js";
import { createPlan } from "../../assets/js/core/plan.js";
import { meanElevation } from "../../assets/js/core/dem.js";
import { DATUMS, utmToGeographic } from "../../assets/js/core/geodesy.js";
import { withIds } from "../../assets/js/core/variables.js";
import { saveButton, variableInput, watchVariables } from "../../assets/js/core/variables-ui.js";
import { drawScene } from "./scene.js";
import { distanceLabel, factorList, fieldSheets } from "./field-sheet.js";
import { datumOptions, openImport } from "./import-dialog.js";

const meters = value => formatNumber(value, 3, 3);
const signed = value => `${value > 0 ? "+" : ""}${meters(value)}`;

/* ---------- Trabajo, guardado y deshacer ---------- */

// shortcut: un solo trabajo, solo en este navegador; el paso 3 lo pasa a JARVIS con varios trabajos.
// Conserva el nombre anterior de la herramienta: cambiarlo perdería el trabajo guardado.
const DRAFT_KEY = "shparro.replanteo.draft";

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    return draft?.version === 1 ? draft : createJob();
  } catch {
    return createJob();
  }
}

let job = loadDraft();
let table = null;
let undoStack = [], redoStack = [];
let saveFailed = false;
// addFrom/addZero: undefined = los de la base activa; addZero "" = norte.
const ui = { tool: "select", ortho: false, anchor: null, selection: null, measured: null, add: "coordinates", addFrom: undefined, addZero: undefined };

function save() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(job));
    saveFailed = false;
  } catch {
    if (!saveFailed) toast("El navegador no dejó guardar el trabajo; se perderá al cerrar.", { tone: "danger" });
    saveFailed = true;
  }
}

/** Todo cambio al trabajo pasa por aquí, para poder deshacerlo. */
function change(edit) {
  const before = JSON.stringify(job);
  edit();
  if (JSON.stringify(job) !== before) {
    undoStack = [...undoStack.slice(-99), before];
    redoStack = [];
    save();
  }
  update();
}

function travel(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(job));
  job = JSON.parse(from.pop());
  ui.anchor = ui.measured = null;
  save();
  update();
}

/* ---------- Plano ---------- */

const plan = createPlan($("#plan"), {
  getState: () => ({ points: job.points, tool: ui.tool, anchor: currentAnchor() }),
  drawScene: viewport => drawScene({ job, base: activeBase(job), table, selection: ui.selection, ...viewport }),
  snapTo: (cursor, tolerance, { square = false, moving = null }) => snap(job, cursor, tolerance, { from: moving === null ? currentAnchor() : null, ortho: ui.ortho || square, moving }),
  grab: (cursor, tolerance) => pointNear(job, cursor, tolerance),
  onTap: handleTap,
  onMove: (id, { n, e }) => change(() => Object.assign(findPoint(job, id), { n, e })),
  onHover: showHover
});

/** De dónde sale la línea en curso. Al poner puntos solo cuenta con el ángulo recto activo. */
function currentAnchor() {
  if (ui.tool === "point") return ui.ortho ? findPoint(job, ui.selection?.point) ?? job.points.at(-1) ?? null : null;
  return ui.tool === "line" || ui.tool === "measure" ? ui.anchor : null;
}

const HINTS = {
  select: "Clic en un punto o una línea para elegirlo. Arrastra para mover la vista.",
  point: "Clic para poner un punto.",
  line: "Clic en los puntos que quieras unir. Esc termina la línea.",
  measure: "Clic en dos lugares para medir entre ellos.",
  move: "Arrastra un punto para moverlo."
};

function describeSpan(from, to) {
  const direction = azimuth(from, to);
  const plane = distance(from, to);
  const length = table?.ground ? `${meters(plane)} m de coordenadas, ${meters(plane / table.factor)} m de terreno` : `${meters(plane)} m`;
  return `${length}${direction === null ? "" : ` · azimut ${formatAngle(direction)}`}`;
}

function showHover(spot, from) {
  const status = $("#planStatus");
  if (spot) {
    const where = { point: ` · en el punto ${findPoint(job, spot.id)?.name}`, line: " · sobre una línea", ortho: " · ángulo recto" }[spot.kind] ?? "";
    status.textContent = `N ${meters(spot.n)}  E ${meters(spot.e)}${where}${from ? ` · ${describeSpan(from, spot)}` : ""}`;
  } else {
    status.textContent = ui.measured ?? HINTS[ui.tool];
  }
}

function handleTap(target, ground, tolerance) {
  const id = target.kind === "point" ? target.id : null;
  if (ui.tool === "select" || ui.tool === "move") {
    const line = id === null ? lineNear(job, ground, tolerance)?.line : null;
    select(id !== null ? { point: id } : line ? { line: line.id } : null);
  } else if (ui.tool === "point") {
    if (id !== null) { select({ point: id }); return; }
    change(() => { ui.selection = { point: addPoint(job, target).id }; });
  } else if (ui.tool === "line") {
    if (id !== null && id === ui.anchor?.id) { ui.anchor = null; return; }
    change(() => {
      const point = id !== null ? findPoint(job, id) : addPoint(job, target);
      if (ui.anchor) connect(job, ui.anchor.id, point.id);
      ui.anchor = point;
    });
  } else if (ui.anchor) {
    ui.measured = describeSpan(ui.anchor, target);
    ui.anchor = null;
    toast(ui.measured, { timeout: 8000 });
  } else {
    ui.measured = null;
    ui.anchor = { n: target.n, e: target.e };
  }
}

function setTool(tool) {
  Object.assign(ui, { tool, anchor: null, measured: null });
  $("#plan").dataset.tool = tool;
  pressed(".sp-plan__tools [data-tool]", "tool", tool);
  showHover(null);
  plan.redraw();
}

function select(selection) {
  ui.selection = selection;
  if (selection) showTab("pointsTab");
  update();
  // Solo se desplaza la tabla, no la página: en el teléfono el plano se perdería de vista.
  const row = $("#points .is-selected"), wrap = row?.closest(".sp-table-wrap");
  if (row) wrap.scrollTop = Math.max(0, row.offsetTop - wrap.clientHeight / 2);
}

function deleteSelection() {
  const { selection } = ui;
  if (!selection) return;
  ui.selection = null;
  change(() => {
    if (selection.point) removePoint(job, selection.point);
    else job.lines = job.lines.filter(({ id }) => id !== selection.line);
  });
  toast("Borrado. Puedes recuperarlo con Deshacer.");
}

/* ---------- Pantalla ---------- */

function pressed(selector, key, value) {
  $$(selector).forEach(button => button.setAttribute("aria-pressed", String(button.dataset[key] === String(value))));
}
const sortedPoints = () => [...job.points].sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));

function fillPoints(element, value, emptyLabel) {
  render(element, html`<option value="">${emptyLabel}</option>${sortedPoints().map(({ id, name }) => html`<option value="${id}">${name}</option>`)}`);
  element.value = value ?? "";
}

function renderJob() {
  $("#jobName").value = job.name;
  $("#jobZone").value = job.zone ?? "";
  $("#jobDatumField").hidden = !job.zone;
  if (job.datum) $("#jobDatum").value = job.datum;
  const warnings = job.points.length ? warningTexts(checkPoints(job.points, { utm: Boolean(job.zone) })) : [];
  render($("#jobWarnings"), warnings.length ? notice("warning", warnings.join(" ")) : "");
  $("#undo").disabled = !undoStack.length;
  $("#redo").disabled = !redoStack.length;
  $("#planEmpty").hidden = job.points.length > 0;
}

/** Al editar el mismo punto solo se actualizan los valores: rehacer el formulario perdería el foco y el clic en curso. */
function renderSelection() {
  const box = $("#selection");
  const point = findPoint(job, ui.selection?.point);
  const line = job.lines.find(({ id }) => id === ui.selection?.line);
  if (!point && !line) ui.selection = null;
  box.hidden = !ui.selection;
  if (line) {
    box.dataset.point = "";
    const a = findPoint(job, line.a), b = findPoint(job, line.b);
    render(box, html`<strong>Línea ${a.name} a ${b.name}</strong><span class="sp-muted">${describeSpan(a, b)}</span>
      <div><button class="sp-btn sp-btn--sm sp-btn--danger" type="button" data-action="delete">${icon("trash")}Borrar línea</button></div>`);
  } else if (point) {
    if (box.dataset.point !== String(point.id)) {
      box.dataset.point = point.id;
      render(box, html`
        <label class="sp-field">Punto${point.measured ? " (medido en campo)" : ""}<input class="sp-input" data-edit="name" autocomplete="off"></label>
        <div class="rep-pair">
          <label class="sp-field">Norte (m)<input class="sp-input sp-input--mono" data-edit="n" inputmode="decimal" autocomplete="off"></label>
          <label class="sp-field">Este (m)<input class="sp-input sp-input--mono" data-edit="e" inputmode="decimal" autocomplete="off"></label>
        </div>
        <div class="sp-cluster">
          <button class="sp-btn sp-btn--sm" type="button" data-action="station">${icon("station")}Estación</button>
          <button class="sp-btn sp-btn--sm" type="button" data-action="reference">${icon("locate")}Referencia</button>
          <button class="sp-btn sp-btn--sm sp-btn--danger" type="button" data-action="delete">${icon("trash")}Borrar</button>
        </div>`);
    }
    $$("[data-edit]", box).forEach(input => {
      const { edit } = input.dataset;
      input.value = edit === "name" ? point.name : fixed(point[edit], 4);
      input.removeAttribute("aria-invalid");
    });
    const base = activeBase(job);
    ["station", "reference"].forEach(role => $(`[data-action="${role}"]`, box).setAttribute("aria-pressed", String(base[role] === point.id)));
  } else {
    box.dataset.point = "";
  }
}

function renderPoints() {
  const body = $("#points");
  const focused = body.contains(document.activeElement) ? document.activeElement.dataset : null;
  const base = activeBase(job);
  const excluded = new Set(base.excluded);
  $("#includeBar").hidden = !job.points.length;
  render(body, job.points.length ? sortedPoints().map(({ id, name, n, e }) => {
    const role = id === base.station ? "Estación" : id === base.reference ? "Referencia" : "";
    return html`<tr data-row="${id}" class="${ui.selection?.point === id ? "is-selected" : ""}">
      <td>${role ? html`<span title="${role}">${icon(id === base.station ? "station" : "locate")}<span class="visually-hidden">${role}</span></span>`
        : html`<input type="checkbox" data-target="${id}" aria-label="Marcar ${name} desde esta base" ${raw(excluded.has(id) ? "" : "checked")}>`}</td>
      <td><button type="button" data-name="${id}">${name}</button></td><td class="is-num">${meters(n)}</td><td class="is-num">${meters(e)}</td></tr>`;
  }) : html`<tr class="sp-table__empty"><td colspan="4">Sin puntos todavía.</td></tr>`);
  if (focused) $(focused.target ? `[data-target="${focused.target}"]` : `[data-name="${focused.name}"]`, body)?.focus({ preventScroll: true });
}

function renderBase() {
  const base = activeBase(job);
  render($("#baseSelect"), job.bases.map((item, i) => {
    const station = findPoint(job, item.station), reference = findPoint(job, item.reference);
    return html`<option value="${i}">${i + 1}: ${station && reference ? `${station.name} viendo a ${reference.name}` : "sin completar"}</option>`;
  }));
  $("#baseSelect").value = job.active;
  $("#removeBase").disabled = job.bases.length < 2;
  fillPoints($("#baseStation"), base.station, "Elige…");
  fillPoints($("#baseReference"), base.reference, "Elige…");
  pressed("[data-azimuth]", "azimuth", base.useAzimuth);

  const factors = baseFactors(job, base);
  $("#height").value = job.height ?? "";
  $("#height").disabled = !job.zone;
  $("#height").removeAttribute("aria-invalid");
  if (!$("#demHeight").hasAttribute("aria-busy")) $("#demHeight").disabled = !job.zone || !job.points.length;
  $("#correct").checked = job.correct;
  $("#correct").disabled = !job.correct && (!job.zone || job.height === null);
  const reference = table?.rows.find(({ isReference }) => isReference);
  const plane = reference && distance(table.station, reference.point);
  $("#correctHint").textContent = !job.zone ? "Solo se puede corregir con coordenadas UTM."
    : job.height === null ? "Para activarlo, escribe arriba la altura de la obra o tómala del CEM."
      : !factors ? "Elige una estación con coordenadas UTM."
        : `${job.correct ? "Activado: la tabla y la hoja llevan distancias de terreno." : "Apagado: la tabla y la hoja llevan distancias de coordenadas."}${
          reference ? ` ${job.correct ? "La referencia pasó" : "Al activarlo, la referencia pasa"} de ${meters(plane)} a ${meters(plane / factors.C)} m (${signed(plane / factors.C - plane)} m).` : ""}`;
  render($("#factors"), html`
    ${factors ? html`<dl class="sp-kv">${factorList(factors).map(([label, value]) => html`<dt>${label}</dt><dd>${value}</dd>`)}</dl>` : ""}
    ${!job.correct ? "" : factors ? notice("warning", "Revisa que la estación total no tenga también un factor de escala.", "Distancias de terreno")
      : notice("danger", "Faltan los factores de esta base: sus distancias siguen siendo de coordenadas.")}`);
}

function renderTable() {
  const base = activeBase(job);
  $("#printBase").disabled = !table;
  $("#printAll").hidden = job.bases.filter(item => baseTable(job, item)).length < 2;
  pressed("[data-order]", "order", job.order);
  if (!table) {
    const same = base.station !== null && base.reference !== null;
    $("#tableSubtitle").textContent = "";
    render($("#radiation"), html`<div class="sp-empty">${icon("station")}<strong>${same ? "La estación y la referencia están en el mismo lugar" : "Falta la base"}</strong>
      <span>${same ? "Elige otro punto como referencia." : "Elige la estación y la referencia en la pestaña Base, o desde un punto del plano."}</span></div>`);
    return;
  }
  const { station, reference, rows, ground } = table;
  $("#tableSubtitle").textContent = `Estación ${station.name}, viendo a ${reference.name} en ${formatAngle(rows[0].angle)} · ${distanceLabel(ground)} · ${plural(rows.length - 1, "punto", "puntos")}`;
  render($("#radiation"), html`<div class="sp-table-wrap" style="--table-max-h: 520px"><table class="sp-table" aria-labelledby="tableTitle">
    <thead><tr><th scope="col">Punto</th><th scope="col" class="is-num" title="Ángulo a la derecha">Ángulo der.</th><th scope="col" class="is-num">${ground ? "Dist. terreno (m)" : "Distancia (m)"}</th>${ground ? html`<th scope="col" class="is-num" title="Lo que se sumó a la distancia de coordenadas">Corrección (m)</th>` : ""}<th scope="col" class="is-num" title="Cinta al punto anterior">Cinta (m)</th><th scope="col" class="is-num">Azimut</th><th scope="col">Nota</th></tr></thead>
    <tbody>${rows.map(row => html`<tr><td><strong>${row.point.name}</strong></td>
      <td class="is-num">${row.angle === null ? "—" : formatAngle(row.angle)}</td><td class="is-num">${meters(row.distance)}</td>${ground ? html`<td class="is-num">${signed(row.distance * (1 - table.factor))}</td>` : ""}
      <td class="is-num">${row.tape === null ? "" : meters(row.tape)}</td>
      <td class="is-num">${row.angle === null ? "—" : formatAngle(azimuth(station, row.point))}</td>
      <td>${row.isReference ? html`<span class="sp-badge sp-badge--accent">Referencia</span>` : ""}
        ${row.beyondReference ? html`<span class="sp-badge sp-badge--warning" title="Más lejos que la referencia: ahí crece el error de orientación">Más lejos que la ref.</span>` : ""}
        ${row.point.measured ? html`<span class="sp-badge">Medido en campo</span>` : ""}</td></tr>`)}</tbody>
  </table></div>`);
}

function renderAddForm() {
  const base = activeBase(job);
  const from = findPoint(job, ui.addFrom) ?? findPoint(job, base.station);
  const zero = ui.addZero === "" ? null : findPoint(job, ui.addZero) ?? findPoint(job, base.reference);
  fillPoints($("#addFrom"), from?.id, "Elige…");
  fillPoints($("#addZero"), zero?.id, "Norte (azimut)");
  $("#addName").placeholder = nextName(job);
}

function update() {
  table = baseTable(job, activeBase(job));
  if (ui.anchor?.id && !findPoint(job, ui.anchor.id)) ui.anchor = null;
  renderJob();
  renderSelection();
  renderPoints();
  renderBase();
  renderTable();
  renderAddForm();
  refreshVariables();
  render($("#checkResult"), ""); // la comparación era con la base anterior
  plan.redraw();
}

/* ---------- Trabajo: campos y archivos ---------- */

render($("#jobDatum"), datumOptions);
$("#jobName").addEventListener("change", event => change(() => { job.name = event.target.value.trim(); }));

function setSystem(zone, datum) {
  Object.assign(job, { zone, datum: zone ? datum : null });
  if (!zone) job.correct = false;
}
function systemChanged() {
  change(() => setSystem(Number($("#jobZone").value) || null, $("#jobDatum").value));
  if (job.points.length) toast("Las coordenadas no se transformaron; solo cambió cómo se interpretan.", { timeout: 6000 });
}
$("#jobZone").addEventListener("change", systemChanged);
$("#jobDatum").addEventListener("change", systemChanged);

$("#openImport").addEventListener("click", async () => {
  const data = await openImport(job);
  if (!data) return;
  let added = 0;
  change(() => {
    if (!job.points.length) setSystem(data.zone, data.datum);
    added = importPoints(job, data.points, data.stations);
  });
  plan.fit();
  const repeated = data.points.length - added;
  toast(`${plural(added, "punto agregado", "puntos agregados")}${repeated ? `; ${repeated} ya estaban` : ""}.`, { tone: "success" });
});

/* ---------- Variables ---------- */

const jobSystem = () => (job.zone ? { kind: "utm", zone: job.zone, datum: job.datum, epoch: null } : { kind: "local" });

variableInput({
  button: $("#useVariable"),
  need: () => ({ types: ["points"], system: job.points.length ? jobSystem() : null, kind: "utm", zones: [11, 12, 13, 14, 15, 16] }),
  hasData: () => job.points.length > 0,
  apply({ points, system, replace }) {
    let added = 0;
    const steps = undoStack.length;
    change(() => {
      if (replace) clearPoints(job);
      if (!job.points.length) setSystem(system.zone ?? null, system.datum ?? null);
      added = importPoints(job, points);
    });
    plan.fit();
    const repeated = points.length - added;
    return {
      message: `${plural(added, "punto agregado", "puntos agregados")}${repeated ? `; ${repeated} ya estaban` : ""}.`,
      // Solo si es lo último que se hizo: después, deshacer quitaría otra cosa.
      undo: () => { if (undoStack.length === steps + 1) travel(undoStack, redoStack); else toast("Ya hubo otros cambios: usa Deshacer las veces que haga falta."); }
    };
  }
});

variableInput({
  button: $("#useHeight"),
  need: () => ({ types: ["number"], quantities: ["orthometric"] }),
  hasData: () => job.height !== null,
  apply({ variable, value, note, from }) {
    if (!job.zone) throw new Error("La altura solo se usa con coordenadas UTM.");
    if (value < -100 || value > 6000) throw new Error("La altura va en metros, entre -100 y 6,000.");
    const steps = undoStack.length;
    change(() => Object.assign(job, { height: value, heightFrom: from }));
    return { message: `Altura de la obra: ${meters(value)} m, de «${variable.name}». ${note}`, undo: () => { if (undoStack.length === steps + 1) travel(undoStack, redoStack); } };
  }
});

const refreshVariables = watchVariables({
  box: $("#variableNotices"),
  used: () => [...job.points.filter(({ from }) => from).map(({ id, name, from }) => ({ key: id, name, from })), ...(job.heightFrom ? [{ key: "height", name: "Altura de la obra", from: job.heightFrom }] : [])],
  current: key => { const point = findPoint(job, key); return point ? `${meters(point.n)}, ${meters(point.e)}` : `${meters(job.height)} m`; },
  system: jobSystem,
  apply: updates => change(() => updates.forEach(({ point, value, from }, key) => {
    if (key === "height") Object.assign(job, { heightFrom: from, ...(value !== undefined && { height: value }) });
    else Object.assign(findPoint(job, key), { from, ...(point && { n: point.n, e: point.e }) });
  }))
});

saveButton($("#saveVariable"), () => (job.points.length ? {
  type: "points", name: job.name || "Puntos de Replanteo", system: jobSystem(),
  data: { points: withIds(job.points.map(({ name, n, e, measured }) => ({ name, n, e, source: { method: measured ? "total-station" : "unknown" } }))) },
  origin: { tool: "stakeout", params: {} }
} : null));

$("#newJob").addEventListener("click", async () => {
  if (job.points.length && !await confirmDialog({
    title: "Empezar un trabajo nuevo",
    message: "El trabajo actual se borra de este navegador. Puedes recuperarlo con Deshacer mientras no cierres la página.",
    confirmLabel: "Empezar de nuevo", tone: "danger"
  })) return;
  Object.assign(ui, { selection: null, anchor: null, addFrom: undefined, addZero: undefined });
  change(() => { job = createJob(); });
  plan.fit();
});

/* ---------- Barra del plano y teclado ---------- */

on($(".sp-plan__tools"), "click", "[data-tool]", (_, button) => setTool(button.dataset.tool));
$("#ortho").addEventListener("click", event => {
  ui.ortho = !ui.ortho;
  event.currentTarget.setAttribute("aria-pressed", String(ui.ortho));
  plan.redraw();
});
$("#undo").addEventListener("click", () => travel(undoStack, redoStack));
$("#redo").addEventListener("click", () => travel(redoStack, undoStack));
$("#zoomIn").addEventListener("click", () => plan.zoom(1.5));
$("#zoomOut").addEventListener("click", () => plan.zoom(1 / 1.5));
$("#fit").addEventListener("click", () => plan.fit());

document.addEventListener("keydown", event => {
  if (event.target.closest?.("input:not([type=checkbox]), textarea, select, dialog")) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
    event.preventDefault();
    if (key === "y" || event.shiftKey) travel(redoStack, undoStack); else travel(undoStack, redoStack);
  } else if (event.key === "Escape") {
    if (ui.anchor) { ui.anchor = null; plan.redraw(); } else if (ui.tool !== "select") setTool("select"); else select(null);
  } else if (event.key === "Delete") {
    deleteSelection();
  }
});

/* ---------- Puntos ---------- */

const showTab = initTabs($("#sideTabs"));

on($("#selection"), "change", "[data-edit]", (_, input) => {
  const field = input.dataset.edit;
  const value = field === "name" ? input.value.trim() : parseNumber(input.value);
  if (value === null || value === "") {
    input.setAttribute("aria-invalid", "true");
    toast(field === "name" ? "El punto necesita un nombre." : "Escribe un número válido.", { tone: "danger" });
    return;
  }
  const id = Number($("#selection").dataset.point);
  change(() => { findPoint(job, id)[field] = value; });
});

on($("#selection"), "click", "[data-action]", (_, button) => {
  const { action } = button.dataset;
  if (action === "delete") { deleteSelection(); return; }
  const other = action === "station" ? "reference" : "station";
  change(() => {
    const base = activeBase(job), id = ui.selection.point;
    if (base[other] === id) base[other] = null;
    base[action] = base[action] === id ? null : id;
  });
});

on($("#points"), "click", "[data-row]", (event, row) => {
  if (!event.target.closest("input")) select({ point: Number(row.dataset.row) });
});
on($("#points"), "change", "[data-target]", (_, input) => change(() => {
  const base = activeBase(job), id = Number(input.dataset.target);
  base.excluded = input.checked ? base.excluded.filter(other => other !== id) : [...base.excluded, id];
}));
on($("#includeBar"), "click", "[data-include]", (_, button) => change(() => {
  const mode = button.dataset.include;
  if (mode === "unassigned") keepUnassigned(job, job.active);
  else activeBase(job).excluded = mode === "all" ? [] : job.points.map(({ id }) => id);
}));

/* ---------- Agregar tecleando ---------- */

on($("#addForm"), "click", "[data-add]", (_, button) => {
  ui.add = button.dataset.add;
  pressed("[data-add]", "add", ui.add);
  $$("[data-add-panel]").forEach(panel => { panel.hidden = panel.dataset.addPanel !== ui.add; });
});
$("#addFrom").addEventListener("change", event => { ui.addFrom = Number(event.target.value) || undefined; });
$("#addZero").addEventListener("change", event => { ui.addZero = event.target.value && Number(event.target.value); });

/** Dice cómo se leyó el ángulo, para notar un error de tecleo antes de agregar. */
function echoAngle() {
  const angle = readAngle($("#addAngle").value);
  $("#addEcho").textContent = Number.isNaN(angle) ? "Grados, minutos y segundos separados por espacios." : `Se lee como ${formatAngle(angle, 1)}`;
}
$("#addAngle").addEventListener("input", echoAngle);

function typedPoint() {
  if (ui.add === "coordinates") {
    const n = parseNumber($("#addN").value), e = parseNumber($("#addE").value);
    if (n === null || e === null) throw new Error("Escribe norte y este.");
    return { n, e };
  }
  const from = findPoint(job, Number($("#addFrom").value));
  const zero = findPoint(job, Number($("#addZero").value));
  if (!from) throw new Error("Elige desde qué punto se mide.");
  const measured = $("#addMeasured").checked;
  let factor = 1;
  if (measured && job.correct) {
    const factors = baseFactors(job, { station: from.id });
    if (!factors) throw new Error("Con «Corregir a terreno» encendido, el punto desde donde se mide necesita coordenadas UTM.");
    factor = factors.C;
  }
  const spot = pointFrom(from, zero, readAngle($("#addAngle").value), parseNumber($("#addDistance").value), { useAzimuth: !zero, factor });
  return { ...spot, measured, factor };
}

$("#addForm").addEventListener("submit", event => {
  event.preventDefault();
  const status = $("#addStatus");
  let spot;
  try {
    spot = typedPoint();
  } catch (error) {
    setStatus(status, error.message, "danger");
    return;
  }
  let point;
  change(() => {
    point = addPoint(job, { ...spot, name: $("#addName").value.trim() });
    ui.selection = { point: point.id };
  });
  ["#addName", "#addN", "#addE", "#addAngle", "#addDistance"].forEach(id => { $(id).value = ""; });
  echoAngle();
  const corrected = (spot.factor ?? 1) === 1 ? "" : ` Distancia multiplicada por C = ${fixed(spot.factor, 7)}.`;
  setStatus(status, `Punto ${point.name} agregado en N ${meters(point.n)}, E ${meters(point.e)}.${corrected}`, "success");
  $("#addName").focus();
});

/* ---------- Base ---------- */

$("#baseSelect").addEventListener("change", event => {
  job.active = Number(event.target.value);
  save();
  update();
});
$("#addBase").addEventListener("click", () => change(() => addBase(job)));
$("#removeBase").addEventListener("click", () => change(() => removeBase(job, job.active)));
for (const [id, key] of [["#baseStation", "station"], ["#baseReference", "reference"]]) {
  $(id).addEventListener("change", event => change(() => { activeBase(job)[key] = Number(event.target.value) || null; }));
}
on($("#basePanel"), "click", "[data-azimuth]", (_, button) => change(() => { activeBase(job).useAzimuth = button.dataset.azimuth === "true"; }));

$("#height").addEventListener("change", event => {
  const height = parseNumber(event.target.value);
  if (event.target.value.trim() && (height === null || height < -100 || height > 6000)) {
    event.target.setAttribute("aria-invalid", "true");
    toast("La altura va en metros, entre -100 y 6,000.", { tone: "danger" });
    return;
  }
  change(() => {
    job.height = height;
    job.heightFrom = null;
    if (height === null) job.correct = false;
  });
});
$("#demHeight").addEventListener("click", async () => {
  const button = $("#demHeight");
  const state = () => JSON.stringify([job.zone, job.datum, job.points]);
  const asked = state();
  setBusy(button, true, "Consultando…");
  try {
    // shortcut: NAD27 se consulta sin transformar (unos 200 m corrido); basta para el factor de altura.
    const { mean, min, max, count, resolution } = await meanElevation(job.points.flatMap(({ e, n }) => {
      try { return [utmToGeographic(e, n, job.zone, { ellipsoid: DATUMS[job.datum].ellipsoid })]; } catch { return []; }
    }));
    if (state() !== asked) throw new Error("El trabajo cambió durante la consulta. Vuelve a pedir la altura.");
    change(() => { job.height = Math.round(mean); job.heightFrom = null; });
    const which = count === job.points.length ? plural(count, "punto", "puntos") : `${count} de ${job.points.length} puntos`;
    toast(`Altura media de ${which} según el CEM de ${resolution} m: ${formatNumber(Math.round(mean), 0)} m (de ${formatNumber(min, 0)} a ${formatNumber(max, 0)}).`, { tone: "success" });
  } catch (error) {
    toast(error instanceof TypeError ? "No se pudo consultar a INEGI. Revisa la conexión o escribe la altura." : error.message, { tone: "danger" });
  } finally {
    setBusy(button, false);
    renderBase();
  }
});
$("#correct").addEventListener("change", event => change(() => { job.correct = event.target.checked; }));

$("#checkForm").addEventListener("submit", event => {
  event.preventDefault();
  const output = $("#checkResult");
  const measured = parseNumber($("#checkDistance").value);
  if (!table) { render(output, notice("danger", "Primero elige la estación y la referencia.")); return; }
  if (!(measured > 0)) { render(output, notice("danger", "Escribe la distancia medida en metros.")); return; }
  const { match, coordinates, ground } = checkBase(table.station, table.reference, measured, { factor: table.factors?.C ?? null });
  const compared = `Coordenadas: ${meters(coordinates)} m.${ground === null ? "" : ` Terreno: ${meters(ground)} m.`} Medida: ${meters(measured)} m.`;
  const [tone, title, advice = ""] = {
    coordinates: ["success", "Se parece a la distancia de las coordenadas"],
    ground: ["success", "Se parece a la distancia de terreno"],
    unclear: ["warning", "La base es corta para distinguirlas", " Comprueba con un tercer punto conocido, más lejos."],
    none: ["danger", "No coincide", ` Puede ser un punto equivocado o movido.${ground === null && job.zone ? " Escribe la altura de la obra para comparar también con la de terreno." : ""}`]
  }[match];
  render(output, notice(tone, compared + advice, title));
});

/* ---------- Tabla y hoja impresa ---------- */

on(document, "click", "[data-order]", (_, button) => change(() => { job.order = button.dataset.order; }));

let sheets = null; // bases que pidió el botón; con Ctrl P, la activa
function print(indexes) {
  sheets = indexes;
  window.print();
}
$("#printBase").addEventListener("click", () => print([job.active]));
$("#printAll").addEventListener("click", () => print(job.bases.map((_, i) => i)));

window.addEventListener("beforeprint", () => {
  render($("#printArea"), table || sheets ? fieldSheets(job, sheets ?? [job.active]) : html`<p>Elige la estación y la referencia para imprimir la hoja de campo.</p>`);
});
window.addEventListener("afterprint", () => {
  sheets = null;
  render($("#printArea"), "");
});

echoAngle();
setTool("select");
update();
plan.fit();
