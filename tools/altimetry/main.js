import { $, $$, html, on, plural, raw, render } from "../../assets/js/core/dom.js";
import { formatNumber, parseNumber } from "../../assets/js/core/format.js";
import { icon } from "../../assets/js/core/icons.js";
import { downloadBlob } from "../../assets/js/core/io.js";
import { BASEMAPS } from "../../assets/js/core/basemaps.js";
import { createPlan } from "../../assets/js/core/plan.js";
import { confirmDialog, initTabs, notice, openDialog, toast } from "../../assets/js/core/ui.js";
import { addPoints, createJob, distance, jobFrom, looksUtm, pendingOutliers, topOf } from "./survey.js";
import { buildSurface } from "./surface.js";
import { linkKey, suggestLines } from "./suggest.js";
import { INDEX_EVERY, MAX_LEVELS, traceContours } from "./contours.js";
import { toDxf } from "./dxf.js";
import { EXAGGERATIONS, createSolidView, startingExaggeration } from "./solid.js";
import { createBasemap } from "./basemap.js";
import { drawScene } from "./scene.js";
import { openImport } from "./import-dialog.js";
import { heightsOf, withIds } from "../../assets/js/core/variables.js";
import { saveButton, variableInput, watchVariables } from "../../assets/js/core/variables-ui.js";

const meters = value => formatNumber(value, 3, 3);
const centimeters = value => `${formatNumber(value * 100, 1, 1)} cm`;
const PHONE = window.matchMedia("(max-width: 760px)");
const PANEL_KEY = "shparro.altimetry.panel"; // fuera del trabajo: no entra en Deshacer
const PAIR_REACH = 1; // m: hasta dónde se ofrece formar un par a mano

/* ---------- Trabajo, guardado y deshacer ---------- */

// shortcut: un solo trabajo, solo en este navegador; varios trabajos cuando exista plan-projects.md.
const DRAFT_KEY = "shparro.altimetry.draft";

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    return draft?.version === 1 ? { ...createJob(), ...draft } : createJob(); // completa los campos nuevos
  } catch {
    return createJob();
  }
}

let job = loadDraft();
let surface = null;
let contours = []; // null: el intervalo daría demasiadas
let suggestions = []; // listas de ids, punteadas en el plano; no cuentan para la superficie hasta aceptarlas
let stale = true; // el trabajo cambió: hay que volver a calcular superficie, curvas y sugerencias
let undoStack = [], redoStack = [];
let saveFailed = false;
// start: primer punto de una línea que aún no existe. line: id de la línea que se está alargando.
const ui = { tool: "select", selection: null, start: null, line: null, drawingLimit: false, triangles: true, contours: true, breaks: true, map: false, solid: false };

const findPoint = id => job.points.find(point => point.id === id) ?? null;
const findLine = id => job.lines.find(line => line.id === id) ?? null;
const keyOf = ids => ids.join("-");
const findSuggestion = key => suggestions.find(ids => keyOf(ids) === key) ?? null;
const nameOf = id => findPoint(id).name;
const span = ids => ids.map(nameOf).join("–");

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
    stale = true;
    save();
  }
  update();
}

function travel(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(job));
  job = { ...createJob(), ...JSON.parse(from.pop()) };
  stale = true;
  save();
  update();
}

/* ---------- Plano ---------- */

const HINTS = {
  line: "Toca los puntos por donde pasa la guarnición o el quiebre.",
  limit: "Toca los puntos de la orilla, en orden."
};

/** Punto más cercano al cursor. Al dibujar, un par cuenta como su punto de arriba. */
function nearestPoint(cursor, tolerance) {
  let best = null, gap = tolerance;
  for (const point of job.points) {
    if (ui.tool !== "select" && job.excluded.includes(point.id)) continue;
    const d = distance(cursor, point);
    if (d <= gap) { best = point; gap = d; }
  }
  return best && ui.tool !== "select" ? findPoint(topOf(job, best.id)) : best;
}

/** Selección de la línea más cercana, dibujada o sugerida, o null. */
function nearestLine(cursor, tolerance) {
  let best = null, gap = tolerance;
  const lines = [...job.lines.map(({ id, points }) => ({ points, selection: { line: id } })), ...suggestions.map(points => ({ points, selection: { suggestion: keyOf(points) } }))];
  for (const { points, selection } of lines) {
    points.slice(1).forEach((id, i) => {
      const a = findPoint(points[i]), b = findPoint(id);
      const e = b.e - a.e, n = b.n - a.n;
      const t = Math.max(0, Math.min(1, ((cursor.e - a.e) * e + (cursor.n - a.n) * n) / (e * e + n * n || 1)));
      const d = distance(cursor, { e: a.e + t * e, n: a.n + t * n });
      if (d < gap) { best = selection; gap = d; }
    });
  }
  return best;
}

function anchor() {
  if (ui.drawingLimit) return findPoint(job.boundary.at(-1));
  return ui.tool === "line" ? findPoint(findLine(ui.line)?.points.at(-1) ?? ui.start) : null;
}

const MAP_KEY = "shparro.altimetry.map"; // imagen y opacidad; la zona va en el trabajo
let mapStyle = { id: "satellite", opacity: 0.6 };
try { mapStyle = { ...mapStyle, ...JSON.parse(localStorage.getItem(MAP_KEY)) }; } catch { /* las de fábrica */ }
const mapKind = () => BASEMAPS.find(({ id }) => id === mapStyle.id) ?? BASEMAPS[0];
const basemap = createBasemap($("#basemap"), { onFail: () => toast("No se pudo descargar el mapa. Revisa la conexión.", { tone: "danger" }) });

const plan = createPlan($("#plan"), {
  getState: () => ({ points: job.points, tool: ui.tool, anchor: anchor() }),
  drawScene: viewport => {
    basemap.draw(ui.map ? { ...viewport, zone: job.zone, basemap: mapKind(), maxZoom: mapKind().options.maxZoom } : null);
    return drawScene({ job, surface, suggestions, contours: ui.contours ? contours ?? [] : [], selection: ui.selection, current: ui.line, showTriangles: ui.triangles, ...viewport });
  },
  snapTo: (cursor, tolerance) => {
    const point = nearestPoint(cursor, tolerance);
    return point ? { kind: "point", id: point.id, n: point.n, e: point.e } : { kind: "free", ...cursor };
  },
  grab: () => null,
  onTap: handleTap,
  onMove: () => {},
  onHover: showHover,
  covered: () => ({ top: $("#top .alt-bar").offsetHeight, card: ui.selection ? $("#selection").getBoundingClientRect() : null })
});

/* ---------- Vista 3D ---------- */

let solid = null; // se crea la primera vez que se pide
let solidOf = null; // superficie y curvas que tiene cargadas
let turned = 0, solidHinted = false;
const coveredTop = () => $("#top .alt-bar").offsetHeight;

/** Pone al día lo que se esté viendo, plano o sólido. */
function redraw() {
  if (ui.solid && !surface.triangles.length) showSolid(false); // se deshizo la superficie, o hay cruces
  $("#toggleSolid").disabled = !surface.triangles.length;
  if (!ui.solid) { plan.redraw(); return; }
  if (solidOf?.surface !== surface || solidOf.contours !== contours) {
    solid.load(surface, contours);
    solidOf = { surface, contours };
  }
  solid.show({ triangles: ui.triangles, contours: ui.contours, breaks: ui.breaks });
}

function setLift(index) {
  $("#liftRange").value = index;
  $("#liftValue").textContent = `V ${EXAGGERATIONS[index]}×`;
  solid.setLift(EXAGGERATIONS[index]);
}

function resetSolid() {
  setLift(EXAGGERATIONS.indexOf(startingExaggeration(solid.size)));
  solid.fit(undefined, coveredTop());
}

function showSolid(on) {
  if (on && !solid) {
    solid = createSolidView($("#solid"), { onTurn: heading => { if (heading !== turned) { turned = heading; $("#solidNorth").style.transform = `rotate(${-heading}rad)`; } } });
    if (!solid) { toast("Este navegador no puede mostrar 3D (falta WebGL 2).", { tone: "danger" }); return; }
    $("#liftRange").max = EXAGGERATIONS.length - 1;
  }
  if (on) setTool("select"); // termina la línea en curso: se dibuja en planta
  ui.solid = on;
  if (on) select(null);
  $("#stage").toggleAttribute("data-solid", on);
  $("#toggleSolid").setAttribute("aria-pressed", String(on));
  for (const id of ["solid", "lift", "fromAbove", "showBreaks"]) $(`#${id}`).hidden = !on;
  renderHint();
  redraw();
  if (on) resetSolid();
}

function showHover(spot) {
  if (ui.solid) return; // ahí va la ayuda del 3D
  const point = spot?.kind === "point" ? findPoint(spot.id) : null;
  $("#planStatus").textContent = point ? `${point.name} · E ${meters(point.e)}  N ${meters(point.n)}  Z ${meters(point.z)}` : HINTS[ui.tool] ?? "";
}

const isDrawing = () => ui.start !== null || ui.line !== null || ui.drawingLimit;

/** Ayuda de la herramienta y, a media línea, el botón para terminarla: en el teléfono no hay Esc. */
function renderHint() {
  $("#hint").hidden = ui.solid ? solidHinted : ui.tool === "select";
  if (ui.solid) $("#planStatus").textContent = "Arrastra para girar. Para mover, usa dos dedos, el botón derecho o Mayús.";
  $("#finish").hidden = !isDrawing();
}

function handleTap(target, ground, tolerance) {
  const id = target.kind === "point" ? target.id : null;
  if (ui.tool === "select") {
    const line = id === null ? nearestLine(ground, tolerance) : null;
    if (id === null && !line) select(null);
    else pick(line ?? { point: id }, line ? ground : findPoint(id));
  } else if (id === null) {
    toast("Las líneas van de punto a punto: haz clic sobre un punto.");
  } else if (ui.tool === "limit") {
    tapLimit(id);
  } else {
    tapLine(id);
  }
}

function tapLine(id) {
  const line = findLine(ui.line);
  if (!line) {
    if (ui.start === null || id === ui.start) { ui.start = ui.start === null ? id : null; renderHint(); plan.redraw(); return; }
    change(() => {
      ui.line = Math.max(0, ...job.lines.map(item => item.id)) + 1;
      job.lines.push({ id: ui.line, points: [ui.start, id], flip: false });
      ui.start = null;
    });
    return;
  }
  if (id === line.points.at(-1)) { finish(); return; }
  if (id !== line.points[0] && line.points.includes(id)) { toast("La línea ya pasa por ese punto."); return; }
  if (id === line.points[0] && line.points.length < 3) return;
  change(() => { line.points.push(id); });
  if (id === line.points[0]) finish(); // cerrada
}

function tapLimit(id) {
  if (!ui.drawingLimit) {
    ui.drawingLimit = true;
    change(() => { job.boundary = [id]; });
  } else if (id === job.boundary[0] || id === job.boundary.at(-1)) {
    finish();
  } else if (job.boundary.includes(id)) {
    toast("El límite ya pasa por ese punto.");
  } else {
    change(() => { job.boundary.push(id); });
  }
}

/** Termina la línea o el límite en curso. Devuelve si había algo que terminar. */
function finish() {
  const active = isDrawing();
  if (ui.drawingLimit && job.boundary.length < 3) {
    change(() => { job.boundary = []; });
    toast("El límite necesita al menos tres puntos.");
  }
  if (ui.line !== null) ui.selection = { line: ui.line };
  Object.assign(ui, { start: null, line: null, drawingLimit: false });
  if (active) update();
  return active;
}

function setTool(tool) {
  finish();
  ui.tool = tool;
  if (tool !== "select") {
    select(null); // la ficha taparía los puntos por tocar
    if (PHONE.matches) showPanel(false);
  }
  $("#plan").dataset.tool = tool;
  $$("[data-tool]", $("#tools")).forEach(button => button.setAttribute("aria-pressed", String(button.dataset.tool === tool)));
  showHover(null);
  renderHint();
  redraw();
}

/** Elegir en el plano o en una lista: lo elegido queda a la vista, sin la hoja en el teléfono ni la ficha encima. */
function pick(selection, point) {
  if (ui.solid) showSolid(false); // la ficha y lo elegido se ven en planta
  if (PHONE.matches) showPanel(false);
  select(selection);
  plan.reveal(point);
}

function select(selection) {
  ui.selection = selection;
  update();
  if (!selection?.point) return;
  // Solo se desplaza la tabla, no la página: en el teléfono el plano se perdería de vista.
  const row = $("#points .is-selected"), wrap = row?.closest(".sp-table-wrap");
  if (row) wrap.scrollTop = Math.max(0, row.offsetTop - wrap.clientHeight / 2);
}

function removeLine(id) {
  ui.selection = null;
  if (ui.line === id) ui.line = null;
  change(() => { job.lines = job.lines.filter(line => line.id !== id); });
  toast("Línea borrada. Puedes recuperarla con Deshacer.");
}

/* ---------- Pantalla ---------- */

const button = (action, label, iconName, extra = "") => html`<button class="sp-btn sp-btn--sm ${extra}" type="button" data-action="${action}">${iconName ? icon(iconName) : ""}${label}</button>`;

/** El punto suelto más cercano con el que se puede formar un par, o null. */
function pairCandidate(point) {
  const paired = new Set(job.pairs.flat());
  return job.points.filter(other => other !== point && !paired.has(other.id) && other.z !== point.z && distance(point, other) <= PAIR_REACH)
    .sort((a, b) => distance(point, a) - distance(point, b))[0] ?? null;
}

const cardHead = title => html`<div class="alt-selection__head"><strong>${title}</strong><button class="sp-btn sp-btn--ghost sp-btn--icon sp-btn--sm" type="button" data-deselect aria-label="Cerrar la ficha">${icon("x")}</button></div>`;

function pointCard(point) {
  const pair = job.pairs.find(ids => ids.includes(point.id));
  const candidate = pair ? null : pairCandidate(point);
  const out = job.excluded.includes(point.id);
  const [top, bottom] = pair?.map(findPoint) ?? [];
  return html`${cardHead(point.name)}
    <dl class="sp-kv"><dt>Este</dt><dd>${meters(point.e)}</dd><dt>Norte</dt><dd>${meters(point.n)}</dd><dt>Elevación</dt><dd>${meters(point.z)}</dd>
      ${pair ? html`<dt>Par</dt><dd>${top.name} arriba, ${bottom.name} abajo</dd><dt>Desnivel</dt><dd>${centimeters(top.z - bottom.z)}</dd>` : ""}</dl>
    <div class="sp-cluster">${button("exclude", out ? "Usar en la superficie" : "No usar en la superficie")}
      ${pair ? button("unpair", "Separar el par") : ""}
      ${candidate ? button("pair", `Formar par con ${candidate.name} (${centimeters(distance(point, candidate))})`) : ""}</div>`;
}

function lineCard(line) {
  const paired = new Set(job.pairs.flat());
  const loose = [...new Set(line.points)].filter(id => !paired.has(id));
  const isCurb = loose.length < new Set(line.points).size;
  return html`${cardHead(`Línea ${line.id}`)}
    <p class="sp-muted">${line.points.map(nameOf).join(", ")}</p>
    ${isCurb && loose.length ? notice("warning", `Sin punto de abajo: ${loose.map(nameOf).join(", ")}. Ahí la guarnición se cierra a cero.`) : ""}
    <div class="sp-cluster">${line.points[0] === line.points.at(-1) ? "" : button("continue", "Continuar", "line")}
      ${isCurb ? button("flip", "Invertir lado", "swap") : ""}${button("delete-line", "Borrar", "trash", "sp-btn--danger")}</div>`;
}

function suggestionCard(ids) {
  return html`${cardHead("Línea sugerida")}
    <p class="sp-muted">${ids.map(nameOf).join(", ")}</p>
    <div class="sp-cluster">${button("accept", "Aceptar", "check", "sp-btn--primary")}${button("dismiss", "Descartar", "x")}</div>`;
}

function renderSelection() {
  const point = findPoint(ui.selection?.point), line = findLine(ui.selection?.line), suggestion = findSuggestion(ui.selection?.suggestion);
  if (!point && !line && !suggestion) ui.selection = null;
  $("#selection").hidden = !ui.selection || isDrawing();
  render($("#selection"), point ? pointCard(point) : line ? lineCard(line) : suggestion ? suggestionCard(suggestion) : "");
}

function renderNotices() {
  const outliers = pendingOutliers(job), { crossings } = surface;
  // En el plano, solo lo que espera una decisión; así se ve aunque el panel esté cerrado.
  render($("#alerts"), html`${crossings.length ? html`<button class="sp-btn sp-btn--sm" type="button" data-alert data-tone="danger">${icon("x-circle")}${plural(crossings.length, "cruce", "cruces")}: sin superficie</button>` : ""}
    ${outliers.length ? html`<button class="sp-btn sp-btn--sm" type="button" data-alert>${icon("alert")}${plural(outliers.length, "elevación rara", "elevaciones raras")}</button>` : ""}
    ${suggestions.length ? html`<button class="sp-btn sp-btn--sm" type="button" data-alert="suggested" data-tone="info">${icon("line")}${plural(suggestions.length, "línea sugerida", "líneas sugeridas")}</button>` : ""}`);
  render($("#notices"), outliers.length ? html`<div class="sp-stack">
    ${notice("warning", outliers.map(id => `${nameOf(id)}: ${meters(findPoint(id).z)}`).join(" · "), plural(outliers.length, "elevación se aparta mucho de sus vecinos", "elevaciones se apartan mucho de sus vecinos"))}
    <div class="sp-cluster">${button("outliers-exclude", "No usarlas en la superficie")}${button("outliers-keep", "Son correctas")}</div></div>` : "");
}

function renderSurface() {
  const { triangles, crossings, moved, merged } = surface;
  const status = !job.points.length ? notice("info", "Abre los puntos del levantamiento para empezar.")
    : crossings.length ? notice("danger", `${crossings.slice(0, 5).map(({ first, second }) => `${span(first)} con ${span(second)}`).join("; ")}. Corrige las líneas para poder triangular.`, `${plural(crossings.length, "cruce", "cruces")} entre líneas`)
      : !triangles.length ? notice("warning", "Faltan puntos dentro de la superficie, o están todos en una recta.", "Sin triángulos")
        : html`<p class="sp-muted">Superficie lista: ${plural(triangles.length, "triángulo", "triángulos")} con ${plural(job.lines.length, "línea", "líneas")} de quiebre.</p>`;
  render($("#surface"), html`${status}
    ${merged.length ? notice("warning", `${merged.slice(0, 5).map(span).join(", ")}. Se usa la elevación del primero.`, "Puntos en el mismo lugar") : ""}`);
  $("#moved").hidden = !moved.length;
  $("#movedTitle").textContent = plural(moved.length, "punto de abajo se acomodó", "puntos de abajo se acomodaron");
  $("#movedText").textContent = `${moved.map(({ id, meters: gap }) => `${nameOf(id)} (${centimeters(gap)})`).join(", ")}. Quedaron en planta del otro lado de la guarnición. Solo cambia su lugar en la superficie, no su elevación ni la tabla. En el DXF los puntos van donde se midieron: usa sus triángulos o curvas en vez de volver a triangular.`;
  render($("#lines"), job.lines.length ? job.lines.map(({ id, points }) => html`<li><button class="sp-btn sp-btn--sm sp-btn--block" type="button" data-line="${id}" aria-pressed="${ui.selection?.line === id}">Línea ${id}: ${nameOf(points[0])} a ${nameOf(points.at(-1))}, ${plural(points.length, "punto", "puntos")}</button></li>`)
    : html`<li class="sp-muted">Elige «Línea» y haz clic en los puntos de arriba de cada guarnición. La de abajo se hace sola.</li>`);
  $("#suggested").hidden = !suggestions.length;
  render($("#suggestions"), suggestions.map(ids => html`<li><button class="sp-btn sp-btn--sm sp-btn--block" type="button" data-suggestion="${keyOf(ids)}" aria-pressed="${ui.selection?.suggestion === keyOf(ids)}">${nameOf(ids[0])} a ${nameOf(ids.at(-1))}, ${plural(ids.length, "punto", "puntos")}</button></li>`));
  $("#clearLimit").hidden = !job.boundary.length;
  $("#maxSide").value = job.maxSide ?? "";
  renderContours();
}

function renderContours() {
  $("#interval").value = job.interval;
  $("#exportDxf").disabled = !surface.triangles.length || !contours;
  const levels = [...new Set(contours?.map(({ level }) => level))];
  render($("#contours"), !contours ? notice("danger", `Con ese intervalo saldrían más de ${formatNumber(MAX_LEVELS)} niveles. Escribe uno mayor.`)
    : !surface.triangles.length ? html`<p class="sp-muted">Aparecen cuando la superficie está lista.</p>`
      : !levels.length ? notice("info", "Ningún nivel cruza la superficie. Prueba con un intervalo menor.")
        : html`<p class="sp-muted">${plural(levels.length, "nivel", "niveles")}, de ${meters(levels[0])} a ${meters(levels.at(-1))}. Maestras cada ${formatNumber(job.interval * INDEX_EVERY, 3)} m.</p>`);
}

function renderMap() {
  if (!job.zone) ui.map = false; // otro levantamiento, o se deshizo la zona
  $("#toggleMap").disabled = !job.points.length;
  $("#toggleMap").setAttribute("aria-pressed", String(ui.map));
  $("#stage").toggleAttribute("data-map", ui.map);
  $("#mapSettings").hidden = !job.zone;
  $("#mapZone").value = job.zone ?? "";
  $("#mapKind").value = mapKind().id;
  $("#mapOpacity").value = mapStyle.opacity;
  $("#basemap").style.opacity = mapStyle.opacity;
  $("#mapCredit").hidden = !ui.map;
  render($("#mapCredit"), raw(mapKind().options.attribution));
}

function renderPoints() {
  const body = $("#points");
  const focused = body.contains(document.activeElement) ? document.activeElement.dataset : null;
  const tops = new Set(job.pairs.map(([top]) => top)), bottoms = new Set(job.pairs.map(([, bottom]) => bottom));
  const excluded = new Set(job.excluded);
  render(body, job.points.length ? job.points.map(({ id, name, z }) => html`<tr class="${ui.selection?.point === id ? "is-selected" : ""}">
    <td><input type="checkbox" data-use="${id}" aria-label="Usar ${name} en la superficie" ${raw(excluded.has(id) ? "" : "checked")}></td>
    <td><button type="button" data-point="${id}">${name}</button></td><td>${tops.has(id) ? "Arriba" : bottoms.has(id) ? "Abajo" : ""}</td><td class="is-num">${meters(z)}</td></tr>`)
    : html`<tr class="sp-table__empty"><td colspan="4">Sin puntos todavía.</td></tr>`);
  if (focused) $(focused.use ? `[data-use="${focused.use}"]` : `[data-point="${focused.point}"]`, body)?.focus({ preventScroll: true });
}

function update() {
  if (!findLine(ui.line)) ui.line = null; // al deshacer pudo desaparecer
  if (!job.boundary.length) ui.drawingLimit = false;
  if (stale) {
    surface = buildSurface(job);
    contours = traceContours(surface, job.interval);
    suggestions = suggestLines(job);
    stale = false;
  }
  $("#jobName").value = job.name;
  $("#planEmpty").hidden = job.points.length > 0;
  $("#undo").disabled = !undoStack.length;
  $("#redo").disabled = !redoStack.length;
  renderNotices();
  refreshVariables();
  renderSelection();
  renderSurface();
  renderPoints();
  renderMap();
  renderHint();
  redraw();
}

/* ---------- Eventos ---------- */

$("#jobName").addEventListener("change", event => change(() => { job.name = event.target.value.trim(); }));

on(document, "click", "[data-open]", async () => {
  const data = await openImport();
  if (!data) return;
  if (job.points.length && !await confirmDialog({
    title: "Reemplazar el levantamiento",
    message: "Los puntos y líneas actuales se cambian por los del archivo nuevo. Puedes recuperarlos con Deshacer mientras no cierres la página.",
    confirmLabel: "Reemplazar", tone: "danger"
  })) return;
  finish();
  ui.selection = null;
  if (ui.solid) showSolid(false);
  change(() => { job = jobFrom(data.points, data.name); });
  plan.fit();
  toast(`${plural(job.points.length, "punto", "puntos")} y ${plural(job.pairs.length, "par", "pares")} arriba/abajo.`, { tone: "success" });
});

/* ---------- Variables ---------- */

/** null si no se sabe: un archivo no dice su datum, y la zona del mapa base es solo de referencia. */
const jobSystem = () => (job.system && (job.system.kind === "local" || job.system.zone === job.zone) ? job.system : null);

variableInput({
  button: $("#useVariable"),
  need: () => ({
    types: ["points", "surface"], kind: "utm", zones: [11, 12, 13, 14, 15, 16], heights: "orthometric", system: job.points.length ? jobSystem() : null,
    replaceOnly: job.points.length && !jobSystem() ? "Este levantamiento no dice en qué datum está, así que no se le pueden agregar puntos." : ""
  }),
  hasData: () => job.points.length > 0,
  async apply({ variable, points, system, replace }) {
    if (!points && job.points.length && !await confirmDialog({ title: "Reemplazar el levantamiento", message: "La superficie guardada trae sus puntos y quiebres. Puedes recuperar lo actual con Deshacer.", confirmLabel: "Reemplazar", tone: "danger" })) return null;
    finish();
    ui.selection = null;
    if (ui.solid) showSolid(false);
    const steps = undoStack.length;
    change(() => {
      if (!points) {
        job = { ...createJob(), ...variable.data.job, name: variable.name };
        return;
      }
      const z = heightsOf(points, ["orthometric"]);
      const survey = points.map(({ name, n, e, from }, index) => ({ id: index + 1, name, e, n, z: z[index], from: { ...from, z: z[index] } }));
      if (replace || !job.points.length) job = { ...jobFrom(survey, variable.name), zone: system.zone ?? null, system };
      else addPoints(job, survey);
    });
    plan.fit();
    return { message: `${plural(points?.length ?? job.points.length, "punto", "puntos")} de «${variable.name}».`, undo: () => { if (undoStack.length === steps + 1) { travel(undoStack, redoStack); plan.fit(); } else toast("Ya hubo otros cambios: usa Deshacer las veces que haga falta."); } };
  }
});

const refreshVariables = watchVariables({
  box: $("#variableNotices"),
  used: () => job.points.filter(({ from }) => from).map(({ id, name, from }) => ({ key: id, name, from })),
  current: id => { const { n, e, z } = findPoint(id); return `${meters(n)}, ${meters(e)}, elevación ${meters(z)}`; },
  system: () => job.system ?? { kind: "local" },
  apply: updates => change(() => {
    job.points = job.points.map(point => {
      const update = updates.get(point.id);
      if (!update) return point;
      const { point: fresh, from } = update;
      return { ...point, from, ...(fresh && { n: fresh.n, e: fresh.e, z: from.z }) };
    });
  })
});

/** Puntos sueltos, o la superficie: lo necesario para volver a calcularla, no la malla. */
async function chooseDraft() {
  if (!job.points.length) return null;
  const answer = job.lines.length || job.boundary.length || job.excluded.length || job.maxSide ? await openDialog(html`
    <form method="dialog" class="sp-dialog__body"><h2 class="sp-dialog__title">¿Qué guardas?</h2>
      <button class="sp-btn" value="points">Los puntos, para usarlos en otra herramienta</button>
      <button class="sp-btn" value="surface">La superficie, con sus quiebres y orilla</button>
      <div class="sp-dialog__actions"><button class="sp-btn sp-btn--ghost" value="cancel">Cancelar</button></div></form>`) : "points";
  const name = job.name || "Levantamiento", origin = { tool: "altimetry", params: {} };
  if (answer === "surface") {
    const { name: _, ...saved } = job;
    return { type: "surface", name, system: jobSystem() ?? undefined, data: { about: `${plural(job.points.length, "punto", "puntos")}, ${plural(job.lines.length, "quiebre", "quiebres")}`, job: saved }, origin };
  }
  return answer === "points" ? {
    type: "points", name, system: jobSystem(), zone: job.zone,
    data: { points: withIds(job.points.map(({ name: label, n, e, z }) => ({ name: label, n, e, heights: [{ value: z, type: "orthometric", reference: "Altimetría" }], source: { method: "unknown" } }))) }, origin
  } : undefined;
}
saveButton($("#saveVariable"), chooseDraft);

const toggle = (list, id, inside) => (inside ? [...list.filter(other => other !== id), id] : list.filter(other => other !== id));

/** La sugerencia pasa a ser línea; si sigue a una ya dibujada, la alarga. */
function acceptSuggestion(ids) {
  const closed = ids[0] === ids.at(-1);
  const line = closed ? null : job.lines.find(({ points }) => points[0] !== points.at(-1) && [points[0], points.at(-1)].some(end => end === ids[0] || end === ids.at(-1)));
  if (!line) { job.lines.push({ id: Math.max(0, ...job.lines.map(({ id }) => id)) + 1, points: [...ids], flip: false }); return; }
  const start = line.points.at(-1) === ids[0] || line.points.at(-1) === ids.at(-1) ? line.points.at(-1) : line.points[0];
  const added = (ids[0] === start ? ids : [...ids].reverse()).slice(1);
  if (start === line.points.at(-1)) line.points.push(...added); else line.points.unshift(...added.reverse());
}

function dismissSuggestions(lines) {
  for (const ids of lines) ids.slice(1).forEach((id, i) => job.dismissed.push(linkKey(ids[i], id)));
}

const ACTIONS = {
  exclude: () => { const id = ui.selection.point; job.excluded = toggle(job.excluded, id, !job.excluded.includes(id)); },
  unpair: () => { job.pairs = job.pairs.filter(pair => !pair.includes(ui.selection.point)); },
  pair: () => {
    const point = findPoint(ui.selection.point), other = pairCandidate(point);
    const [top, bottom] = point.z > other.z ? [point.id, other.id] : [other.id, point.id];
    job.pairs.push([top, bottom]);
    // Las líneas van por arriba: si alguna pasaba por el que ahora es el de abajo, cambia de punto.
    const raise = ids => ids.map(id => (id === bottom ? top : id)).filter((id, i, all) => id !== all[i - 1]);
    job.lines = job.lines.map(line => ({ ...line, points: raise(line.points) })).filter(line => line.points.length > 1);
    job.boundary = raise(job.boundary);
  },
  flip: () => { const line = findLine(ui.selection.line); line.flip = !line.flip; },
  accept: () => acceptSuggestion(findSuggestion(ui.selection.suggestion)),
  dismiss: () => dismissSuggestions([findSuggestion(ui.selection.suggestion)]),
  "dismiss-all": () => dismissSuggestions(suggestions),
  "outliers-exclude": () => { job.excluded.push(...pendingOutliers(job)); },
  "outliers-keep": () => { job.reviewed.push(...pendingOutliers(job)); }
};

on(document, "click", "[data-action]", (_, { dataset: { action } }) => {
  if (action === "delete-line") removeLine(ui.selection.line);
  else if (action === "continue") {
    const { line } = ui.selection;
    setTool("line");
    ui.line = line;
    update();
  } else change(ACTIONS[action]);
});
on($("#lines"), "click", "[data-line]", (_, { dataset }) => { const line = findLine(Number(dataset.line)); pick({ line: line.id }, findPoint(line.points[0])); });
on($("#suggestions"), "click", "[data-suggestion]", (_, { dataset: { suggestion } }) => pick({ suggestion }, findPoint(findSuggestion(suggestion)[0])));
on($("#points"), "click", "[data-point]", (_, { dataset }) => { const point = findPoint(Number(dataset.point)); pick({ point: point.id }, point); });
on($("#points"), "change", "[data-use]", (_, input) => change(() => { job.excluded = toggle(job.excluded, Number(input.dataset.use), !input.checked); }));

for (const key of ["maxSide", "interval"]) {
  $(`#${key}`).addEventListener("change", ({ target }) => {
    const value = parseNumber(target.value);
    const empty = key === "maxSide" && !target.value.trim(); // sin tope
    target.removeAttribute("aria-invalid");
    if (!empty && !(value > 0)) { target.setAttribute("aria-invalid", "true"); toast("Escribe los metros con un número mayor que cero.", { tone: "danger" }); return; }
    change(() => { job[key] = value; });
  });
}
$("#clearLimit").addEventListener("click", () => change(() => { job.boundary = []; }));

on($("#tools"), "click", "[data-tool]", (_, { dataset }) => setTool(dataset.tool));
on($("#shows"), "click", "[data-show]", (_, toggleButton) => {
  const layer = toggleButton.dataset.show;
  ui[layer] = !ui[layer];
  toggleButton.setAttribute("aria-pressed", String(ui[layer]));
  redraw();
});
/* ---------- Mapa base ---------- */

function setMap(on) {
  ui.map = on;
  renderMap();
  plan.redraw();
}
function setMapStyle(style) {
  mapStyle = { ...mapStyle, ...style };
  try { localStorage.setItem(MAP_KEY, JSON.stringify(mapStyle)); } catch { /* solo se pierde la preferencia */ }
  setMap(ui.map);
}
render($("#mapKind"), BASEMAPS.map(({ id, label }) => html`<option value="${id}">${label}</option>`));
$("#toggleMap").addEventListener("click", () => {
  if (ui.map || job.zone) { setMap(!ui.map); return; }
  if (!job.points.some(({ e, n }) => looksUtm(e, n))) { toast("El mapa necesita coordenadas UTM, y estas no lo parecen."); return; }
  $("#mapDialog").returnValue = "";
  $("#mapDialogZone").value = "";
  $("#mapDialog").showModal();
});
$("#mapDialog").addEventListener("close", () => {
  if ($("#mapDialog").returnValue !== "confirm") return;
  change(() => { job.zone = Number($("#mapDialogZone").value); });
  setMap(true);
});
$("#mapZone").addEventListener("change", ({ target }) => change(() => { job.zone = Number(target.value); }));
$("#mapKind").addEventListener("change", ({ target }) => setMapStyle({ id: target.value }));
$("#mapOpacity").addEventListener("input", ({ target }) => setMapStyle({ opacity: Number(target.value) }));

$("#exportDxf").addEventListener("click", () => {
  const points = job.points.filter(({ id }) => !job.excluded.includes(id));
  const name = (job.name || "altimetria").replace(/[\\/:*?"<>|]+/g, "-");
  downloadBlob(new Blob([toDxf({ points, surface, contours })], { type: "application/dxf" }), `${name}.dxf`);
  const left = job.excluded.length ? ` Sin ${plural(job.excluded.length, "punto excluido", "puntos excluidos")}.` : "";
  toast(`DXF descargado.${left}`, { tone: "success" });
});
$("#finish").addEventListener("click", finish);
on($("#selection"), "click", "[data-deselect]", () => select(null));
$("#undo").addEventListener("click", () => travel(undoStack, redoStack));
$("#redo").addEventListener("click", () => travel(redoStack, undoStack));
$("#zoomIn").addEventListener("click", () => (ui.solid ? solid : plan).zoom(1.5));
$("#zoomOut").addEventListener("click", () => (ui.solid ? solid : plan).zoom(1 / 1.5));
$("#fit").addEventListener("click", () => { if (ui.solid) resetSolid(); else plan.fit(); });
$("#toggleSolid").addEventListener("click", () => showSolid(!ui.solid));
for (const type of ["pointerdown", "keydown"]) $("#solid").addEventListener(type, () => { solidHinted = true; renderHint(); });
$("#fromAbove").addEventListener("click", () => solid.fit({ heading: 0, pitch: Math.PI / 2 }, coveredTop()));
$("#liftRange").addEventListener("input", ({ target }) => setLift(Number(target.value)));

document.addEventListener("keydown", event => {
  if (event.target.closest?.("input:not([type=checkbox]), textarea, select, dialog")) return;
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
    event.preventDefault();
    if (key === "y" || event.shiftKey) travel(redoStack, undoStack); else travel(undoStack, redoStack);
  } else if (event.key === "Escape") {
    if (!finish()) { if (ui.tool !== "select") setTool("select"); else select(null); }
  } else if (event.key === "Delete" && ui.selection?.line) {
    removeLine(ui.selection.line);
  }
});

/* ---------- Panel de datos ---------- */

function showPanel(open) {
  $("#shell").dataset.panel = open ? "open" : "closed";
  $("#panel").hidden = !open;
  $("#togglePanel").setAttribute("aria-expanded", String(open));
  if (!PHONE.matches) { try { localStorage.setItem(PANEL_KEY, open ? "open" : "closed"); } catch { /* solo se pierde la preferencia */ } }
}
const showTab = initTabs($("#sideTabs"));
$("#togglePanel").addEventListener("click", () => showPanel($("#panel").hidden));
$("#closePanel").addEventListener("click", () => { showPanel(false); $("#togglePanel").focus(); });
on($("#alerts"), "click", "[data-alert]", (_, { dataset }) => {
  showPanel(true);
  showTab("surface");
  const body = $("#surfacePanel");
  body.scrollTop = 0;
  if (dataset.alert) body.scrollTop = $(`#${dataset.alert}`).getBoundingClientRect().top - body.getBoundingClientRect().top;
});

// En el teléfono siempre empieza cerrado: abierto le quita la mitad al plano.
let panelOpen = false;
try { panelOpen = !PHONE.matches && localStorage.getItem(PANEL_KEY) === "open"; } catch { /* cerrado */ }
showPanel(panelOpen);
update();
setTool("select");
plan.fit();
