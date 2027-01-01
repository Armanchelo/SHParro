/*
 * Variables in the interface: the button that uses one in a field, the button that saves a result
 * and the dialogs both share with the shell panel (variables-panel.js). Rules and store: variables.js.
 */
import { $, $$, html, on, raw, render } from "./dom.js";
import { formatNumber, matchesQuery, normalizeText } from "./format.js";
import { DATUMS, zoneForLongitude } from "./geodesy.js";
import { HubError } from "./hub.js";
import { icon } from "./icons.js";
import { notice, openDialog, setBusy, toast } from "./ui.js";
import {
  activeProject, asList, changedSince, createVariable, describe, findTransformed, findVariable, fits, heightsOf, isRecent, markUsed, onVariables,
  pointsFor, projectName, recordResult, withIds,
  replaceVariable, changeVariable, syncVariables, variablesState
} from "./variables.js";

export const TOOL_NAMES = {
  "tran-all": "TRAN-ALL", "utm-converter": "Conversor UTM", "cem-elevation": "Elevaciones CEM", stakeout: "Replanteo",
  altimetry: "Altimetría", armaps: "ArMAPS", jarvis: "JARVIS"
};
const TYPE_ICONS = { points: "pin", number: "ruler", figure: "line", sheet: "map", surface: "mountain" };
const when = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const dateText = iso => when.format(new Date(iso));
export const originText = ({ origin, device, updated }) => [TOOL_NAMES[origin?.tool], device, dateText(updated)].filter(Boolean).join(" · ");

/** Qué decirle al usuario cuando JARVIS no guardó. */
export const explain = error => (error instanceof HubError && variablesState().live ? error.message
  : "JARVIS no contesta. Las variables se pueden usar, pero crear o cambiar espera a que vuelva.");

const byNewest = (a, b) => b.updated.localeCompare(a.updated);
const byName = (a, b) => a.name.localeCompare(b.name, "es", { numeric: true });

/** Recientes, las del proyecto activo, Generales y las de otros proyectos, ya filtradas. */
export function variableGroups(query = "") {
  const alive = variablesState().variables.filter(item => !item.deleted && matchesQuery(`${item.name} ${describe(item)} ${originText(item)}`, query));
  const saved = alive.filter(item => !isRecent(item)).sort(byName);
  const active = activeProject();
  const others = [...new Set(saved.map(item => item.project))].filter(id => id && id !== active);
  return [
    ["Recientes", alive.filter(isRecent).sort(byNewest)],
    ...(active ? [[projectName(active), saved.filter(item => item.project === active)]] : []),
    ["Generales", saved.filter(item => !item.project)],
    ...others.map(id => [projectName(id) ?? "Otro proyecto", saved.filter(item => item.project === id)])
  ].filter(([, items]) => items.length);
}

/** Renglón de una variable. fit: resultado de fits(); si no sirve va en gris y dice por qué. */
export function variableRow(variable, fit = null) {
  const blocked = fit && !fit.ok;
  return html`<button class="sp-var" type="button" data-variable="${variable.id}" ${raw(blocked ? 'aria-disabled="true"' : "")}>
    ${icon(TYPE_ICONS[variable.type] ?? "database")}
    <span class="sp-var__body"><span class="sp-var__name">${variable.name}</span>
      <span class="sp-var__meta">${describe(variable)}</span>
      ${blocked ? html`<span class="sp-var__why">${fit.reason}</span>` : html`<span class="sp-var__meta">${originText(variable)}</span>`}</span>
    ${variable.original ? html`<span class="sp-badge sp-badge--warning">Corregida a mano</span>` : ""}</button>`;
}

export const variableList = (query, fitOf = () => null) => {
  const groups = variableGroups(query);
  return groups.length ? groups.map(([title, items]) => html`<section class="sp-vars" aria-label="${title}"><h3 class="sp-vars__title">${title}</h3>${items.map(item => variableRow(item, fitOf(item)))}</section>`)
    : html`<div class="sp-empty">${icon("database")}<strong>${query ? "Ninguna coincide" : "Todavía no hay variables"}</strong><span>${query ? "Prueba con otra palabra." : "Lo que calcules en una herramienta aparece aquí."}</span></div>`;
};

export const offlineNotice = () => (variablesState().live ? "" : notice("warning", `Se ve la copia de este equipo${variablesState().asOf ? ` del ${dateText(variablesState().asOf)}` : ""}`, "Sin conexión con JARVIS"));

/* ---------- Saving ---------- */

/**
 * Pide nombre y lugar, y guarda. Con un nombre que ya existe ahí pregunta si actualiza o crea otra.
 * target: un resultado { type, name, system, data, origin } o una variable que ya existe.
 */
export async function saveVariable(target) {
  const known = Boolean(target.id);
  const project = known && !isRecent(target) ? target.project : activeProject();
  const projects = variablesState().projects;
  const asksSystem = !known && target.system === null; // la herramienta no lo sabe: se pregunta, no se supone
  let name = target.name, place = project ?? "", system = target.system;
  const answer = await openDialog(html`
    <form method="dialog" class="sp-dialog__body">
      <h2 class="sp-dialog__title">${known && !isRecent(target) ? "Nombre y lugar" : "Guardar como variable"}</h2>
      <p class="sp-dialog__text">${asksSystem ? `${target.data.points?.length ?? ""} puntos. ¿En qué coordenadas están?` : describe(target)}</p>
      <label class="sp-field">Nombre<input class="sp-input" name="name" maxlength="120" value="${name}" autocomplete="off" required></label>
      <label class="sp-field">Lugar<select class="sp-select" name="place"><option value="">General, sin proyecto</option>
        ${projects.map(item => html`<option value="${item.id}" ${raw(item.id === project ? "selected" : "")}>${item.nombre}</option>`)}</select></label>
      ${asksSystem ? html`<label class="sp-field">Coordenadas<select class="sp-select" name="zone"><option value="">Locales</option>${[11, 12, 13, 14, 15, 16].map(zone => html`<option value="${zone}" ${raw(zone === target.zone ? "selected" : "")}>UTM zona ${zone}</option>`)}</select></label>
        <label class="sp-field">Datum<select class="sp-select" name="datum"><option value="">Elige…</option>${Object.entries(DATUMS).map(([id, item]) => html`<option value="${id}">${item.name}</option>`)}</select><span class="sp-field__error" role="alert"></span></label>` : ""}
      <div class="sp-dialog__actions"><button class="sp-btn" value="cancel" formnovalidate>Cancelar</button><button class="sp-btn sp-btn--primary" value="save">Guardar</button></div>
    </form>`, {
    onReady(dialog) {
      const { name: input, place: select } = dialog.querySelector("form").elements;
      input.select();
      input.addEventListener("keydown", event => {
        if (event.key === "Enter") { event.preventDefault(); dialog.querySelector('[value="save"]').click(); }
      });
      const { zone, datum } = dialog.querySelector("form").elements;
      if (asksSystem) {
        const sync = () => { datum.closest("label").hidden = !zone.value; };
        zone.addEventListener("change", sync);
        sync();
      }
      dialog.querySelector("form").addEventListener("submit", event => {
        name = input.value.trim();
        place = select.value;
        if (!asksSystem || event.submitter?.value !== "save") return;
        if (zone.value && !datum.value) {
          event.preventDefault();
          datum.closest("label").querySelector(".sp-field__error").textContent = "Elige el datum.";
          datum.focus();
          return;
        }
        system = zone.value ? { kind: "utm", zone: Number(zone.value), datum: datum.value, epoch: null } : { kind: "local" };
      });
    }
  });
  if (answer !== "save" || !name) return null;
  const where = { name, project: place || null };
  if (asksSystem) target = { ...target, system };
  try {
    const twin = variablesState().variables.find(item => !item.deleted && !isRecent(item) && item.id !== target.id
      && item.project === where.project && normalizeText(item.name) === normalizeText(name));
    let saved;
    if (twin) {
      const choice = await openDialog(html`
        <form method="dialog" class="sp-dialog__body">
          <h2 class="sp-dialog__title">Ya existe «${twin.name}»</h2>
          <p class="sp-dialog__text">Tiene ${describe(twin)}, de ${originText(twin)}.${twin.type === target.type ? "" : " Es de otro tipo, así que no se puede actualizar con este resultado."}</p>
          <div class="sp-dialog__actions"><button class="sp-btn" value="cancel">Cancelar</button><button class="sp-btn" value="other">Crear otra</button>
            ${twin.type === target.type ? html`<button class="sp-btn sp-btn--primary" value="update">Actualizarla</button>` : ""}</div>
        </form>`);
      if (choice === "update") {
        const { type, system, data, origin } = target;
        saved = await replaceVariable(twin, { type, system, data, origin });
      } else if (choice === "other") {
        for (let n = 2; ; n++) {
          where.name = `${name} (${n})`;
          if (!variablesState().variables.some(item => !item.deleted && !isRecent(item) && item.project === where.project && normalizeText(item.name) === normalizeText(where.name))) break;
        }
      } else return null;
    }
    saved ??= known ? await changeVariable(target, { ...where, keep: true }) : await createVariable(target, where);
    toast(`Guardada: «${saved.name}»${saved.project ? ` en ${projectName(saved.project)}` : ""}.`, { tone: "success" });
    return saved;
  } catch (error) {
    toast(explain(error), { tone: "danger", timeout: 7000 });
    return null;
  }
}

/* ---------- Visibility ---------- */

/** Sin JARVIS y sin copia no hay nada que ofrecer: los botones no aparecen. */
const gated = [];
function applyGate() {
  const { live, variables } = variablesState();
  gated.forEach(({ button, needsJarvis }) => { button.hidden = needsJarvis ? !live : !live && !variables.length; });
}
function gate(button, needsJarvis) {
  button.hidden = true;
  gated.push({ button, needsJarvis });
  if (gated.length > 1) { applyGate(); return; }
  onVariables(applyGate);
  syncVariables().then(applyGate);
}

/** Botón «Guardar como variable». getDraft() devuelve el resultado, null si no hay, o undefined si se canceló. */
export function saveButton(button, getDraft) {
  gate(button, true);
  button.addEventListener("click", () => saveDraft(button, getDraft));
}

export async function saveDraft(button, getDraft) {
  const draft = await getDraft();
  if (draft === undefined) return; // se canceló
  if (!draft) { toast("Todavía no hay un resultado que guardar."); return; }
  setBusy(button, true);
  await syncVariables();
  setBusy(button, false);
  await saveVariable(draft);
}

/* ---------- Using ---------- */

const inputs = [];

function pointRows(points, system, single) {
  const geographic = system.kind === "geographic";
  const text = value => formatNumber(value, geographic ? 8 : 3, geographic ? 8 : 3);
  return points.map((point, index) => html`<tr><td><input type="${single ? "radio" : "checkbox"}" name="pick" data-pick="${index}" ${raw(!single || !index ? "checked" : "")} aria-label="Usar ${point.name}"></td><td>${point.name}</td>
    <td class="is-num">${text(geographic ? point.lat : point.n)}</td><td class="is-num">${text(geographic ? point.lon : point.e)}</td></tr>`);
}

/** Qué puntos entran y si se agregan o reemplazan. Devuelve { indexes, replace } o null. */
async function choosePoints(variable, fit, hasData, { single, replaceOnly, whole }) {
  const { points } = variable.data;
  if (whole && (!fit.transform || knownTransform(variable, fit))) return { indexes: points.map((_, index) => index), replace: false };
  if (points.length === 1 && (!hasData || single) && !fit.note) return { indexes: [0], replace: false };
  let chosen = points.map((_, index) => index), replace = false;
  const answer = await openDialog(html`
    <form method="dialog" class="sp-dialog__body">
      <h2 class="sp-dialog__title">${variable.name}</h2>
      ${fit.note ? notice("info", fit.note) : ""}
      ${hasData && replaceOnly ? notice("warning", replaceOnly) : ""}
      ${points.length > 1 && !single ? html`<div class="sp-toolbar"><span class="sp-toolbar__label" id="pickCount" role="status"></span>
        <button class="sp-btn sp-btn--sm sp-spacer" type="button" data-all="true">Todos</button><button class="sp-btn sp-btn--sm" type="button" data-all="false">Ninguno</button></div>` : ""}
      <div class="sp-table-wrap" style="--table-max-h: min(320px, 40vh)"><table class="sp-table sp-var-points" aria-label="Puntos de la variable">
        <thead><tr><th scope="col"><span class="visually-hidden">Usar</span></th><th scope="col">Punto</th><th scope="col" class="is-num">${variable.system.kind === "geographic" ? "Latitud" : "Norte"}</th><th scope="col" class="is-num">${variable.system.kind === "geographic" ? "Longitud" : "Este"}</th></tr></thead>
        <tbody>${pointRows(points, variable.system, single)}</tbody></table></div>
      <div class="sp-dialog__actions"><button class="sp-btn" value="cancel">Cancelar</button>
        ${hasData && replaceOnly ? html`<button class="sp-btn sp-btn--primary" value="replace" data-use>Reemplazar lo que hay</button>` : hasData && !single ? html`<button class="sp-btn" value="replace" data-use>Reemplazar lo que hay</button><button class="sp-btn sp-btn--primary" value="add" data-use>Agregar</button>`
          : html`<button class="sp-btn sp-btn--primary" value="add" data-use>Usar</button>`}</div>
    </form>`, {
    className: "sp-dialog--wide",
    onReady(dialog) {
      const boxes = $$("[data-pick]", dialog);
      const count = () => {
        chosen = boxes.filter(box => box.checked).map(box => Number(box.dataset.pick));
        const label = $("#pickCount", dialog);
        if (label) label.textContent = `${chosen.length} de ${points.length} puntos`;
        $$("[data-use]", dialog).forEach(button => { button.disabled = !chosen.length; });
      };
      dialog.addEventListener("change", count);
      on(dialog, "click", "[data-all]", (_, button) => { boxes.forEach(box => { box.checked = button.dataset.all === "true"; }); count(); });
      count();
    }
  });
  if (answer !== "add" && answer !== "replace") return null;
  replace = answer === "replace";
  return { indexes: chosen, replace };
}

/** Una altura sin tipo se pregunta una vez y queda en la variable. Devuelve la variable ya con tipo, o null. */
async function askHeight(variable) {
  const count = variable.data.points.filter(({ heights }) => heights?.length && heights.every(({ type }) => !type)).length;
  const type = await openDialog(html`
    <form method="dialog" class="sp-dialog__body">
      <h2 class="sp-dialog__title">¿Qué altura trae «${variable.name}»?</h2>
      <p class="sp-dialog__text">${count === 1 ? "1 punto trae" : `${count} puntos traen`} Z sin decir de qué tipo es. Queda anotado para la próxima vez.</p>
      <button class="sp-btn" value="orthometric">Elevación sobre el nivel del mar</button>
      <button class="sp-btn" value="ellipsoidal">Altura elipsoidal (GNSS)</button>
      <div class="sp-dialog__actions"><button class="sp-btn sp-btn--ghost" value="cancel">Cancelar</button></div>
    </form>`);
  if (type !== "orthometric" && type !== "ellipsoidal") return null;
  const data = { ...variable.data, points: variable.data.points.map(point => (!point.heights?.length || point.heights.some(item => item.type) ? point
    : { ...point, heights: [{ ...point.heights[0], type }, ...point.heights.slice(1)] })) };
  // Sin JARVIS vale para este uso y se vuelve a preguntar la próxima vez.
  return changeVariable(variable, { data }).catch(() => ({ ...variable, data }));
}

const transformZone = ({ system: own, data }, system) => (system.kind === "utm" ? system.zone : own.zone ?? zoneForLongitude(data.points[0].lon));
const knownTransform = (variable, { transform, system }) => findTransformed(variable, { zone: transformZone(variable, system), datum: transform.to }, variablesState().variables);

/** Los puntos de la variable en el otro datum. Muestra el avance y, si INEGI falla, deja reintentar. Devuelve null si se cancela. */
async function transformed(variable, { from, to }, system) {
  const zone = transformZone(variable, system);
  const known = knownTransform(variable, { transform: { to }, system });
  if (known) return { zone, points: known.points };
  const source = { kind: "utm", zone, datum: from };
  const input = pointsFor(variable, source).map(({ from: _, ...point }) => point);
  const { routeText, transformList } = await import("./datum-change.js");
  let points = null;
  await openDialog(html`
    <div class="sp-dialog__body"><h2 class="sp-dialog__title">${DATUMS[from].name} a ${DATUMS[to].name}</h2>
      <div id="transformState"></div>
      <div class="sp-dialog__actions"><button class="sp-btn" type="button" data-cancel>Cancelar</button><button class="sp-btn sp-btn--primary" type="button" data-retry hidden>Reintentar</button></div></div>`, {
    onReady(dialog) {
      const box = $("#transformState", dialog), retry = $("[data-retry]", dialog);
      async function run() {
        retry.hidden = true;
        render(box, html`<div class="sp-status" role="status" data-tone="busy"><span class="sp-spinner" aria-hidden="true"></span><span>Consultando a INEGI…</span></div>`);
        try {
          const result = await transformList(input, { zone, from, to }, text => { const line = $(".sp-status span:last-child", box); if (line) line.textContent = text; });
          if (!dialog.open) return; // se canceló mientras contestaba
          points = result;
          dialog.close();
        } catch (error) {
          render(box, notice("danger", error.message, "No entró ningún punto"));
          retry.hidden = false;
          retry.focus();
        }
      }
      retry.addEventListener("click", run);
      $("[data-cancel]", dialog).addEventListener("click", () => dialog.close());
      run();
    }
  });
  if (!points) return null;
  recordResult({
    type: "points", name: `${variable.name} en ${DATUMS[to].name}`, system: { kind: "utm", zone, datum: to, epoch: null }, data: { points },
    origin: { tool: "tran-all", from: variable.id, revision: variable.revision, params: { "salió de la variable": variable.name, origen: DATUMS[from].name, destino: DATUMS[to].name, zona: zone, ruta: routeText(from, to) } }
  }).then(result => result && markUsed(result));
  return { zone, points };
}

/** Los puntos elegidos, en el sistema del trabajo y con `from`. Devuelve null si se cancela o, con `quiet`, si habría que consultar a INEGI. */
export async function bring(variable, fit, { quiet = false } = {}) {
  if (quiet && fit.transform && !knownTransform(variable, fit)) return null;
  const direct = pointsFor(variable, fit.transform ? variable.system : fit.system);
  if (!fit.transform) return direct;
  const moved = await transformed(variable, fit.transform, fit.system);
  if (!moved) return null;
  const inTarget = pointsFor({ id: "", revision: 0, system: { kind: "utm", zone: moved.zone, datum: fit.transform.to }, data: { points: moved.points } }, fit.system);
  return inTarget.map((point, index) => ({ ...point, from: direct[index].from })); // ligado al original, no al transformado
}

export async function useIn(input, id) {
  const found = findVariable(id);
  if (!found) return;
  const need = input.need();
  let variable = asList(found, need);
  let fit = fits(variable, need);
  if (fit.ok && fit.askHeight) {
    variable = await askHeight(variable);
    if (!variable) return;
    fit = fits(variable, need);
  }
  if (!fit.ok) { toast(fit.reason, { tone: "danger", timeout: 7000 }); return; }
  try {
    let result;
    if (variable.type === "points" && need.types.includes("points")) {
      const choice = await choosePoints(variable, fit, input.hasData(), need);
      if (!choice) return;
      const points = await bring({ ...variable, data: { points: choice.indexes.map(index => variable.data.points[index]) } }, fit);
      if (!points) return;
      result = await input.apply({ variable, points, system: fit.system, replace: choice.replace });
    } else {
      result = await input.apply({ variable, value: fit.value, note: fit.note, system: fit.system, from: { variable: variable.id, revision: variable.revision, value: fit.value } });
    }
    if (!result) return;
    toast([result.message, variable.original ? "Ojo: fue corregida a mano." : ""].filter(Boolean).join(" "), {
      tone: "success", timeout: 9000, action: result.undo && { label: "Deshacer", run: result.undo }
    });
    markUsed(variable);
  } catch (error) {
    toast(error.message, { tone: "danger", timeout: 7000 });
  }
}

/**
 * Avisa en `box` si algo que se usó en el trabajo cambió en su variable; la persona decide.
 * used()          [{ key, name, from }] de lo que hay en el trabajo
 * current(key)    texto del valor que tiene hoy el trabajo
 * system()        sistema del trabajo
 * apply(updates)  Map key → { point, value, from }; con point y value vacíos, solo se anota que se dejó así
 * Devuelve refresh(), para llamarla cuando el trabajo cambia.
 */
export function watchVariables({ box, used, current, system, apply }) {
  const textOf = ({ point, value }) => (point ? [point.n ?? point.lat, point.e ?? point.lon].map(item => formatNumber(item, "n" in point ? 3 : 8, 3)).join(", ") : `${formatNumber(value, 3, 3)} m`);
  const groups = () => {
    const found = new Map();
    changedSince(used(), findVariable).forEach(change => { found.set(change.variable.id, [...(found.get(change.variable.id) ?? []), change]); });
    return found;
  };
  const refresh = () => render(box, [...groups().values()].map(changes => {
    const { variable, key, name } = changes[0];
    const same = !changes[0].point || variable.system.kind === system().kind && variable.system.zone === system().zone && variable.system.datum === system().datum;
    return html`<div class="sp-notice sp-notice--warning">${icon("refresh")}<div class="sp-notice__body"><strong class="sp-notice__title">«${variable.name}» cambió</strong>
      <span>${name}: ${current(key)}${same ? ` → ${textOf(changes[0])}` : ""}${changes.length > 1 ? `, y ${changes.length - 1} más` : ""}.${variable.original ? " Fue corregida a mano." : ""}</span>
      <div class="sp-toolbar"><button class="sp-btn sp-btn--sm" type="button" data-take="${variable.id}">Actualizar</button><button class="sp-btn sp-btn--sm sp-btn--ghost" type="button" data-keep="${variable.id}">Dejar como está</button></div></div></div>`;
  }));
  const sourceOf = ({ variable, point, value }, old) => (point ? { variable: variable.id, point: point.id, revision: variable.revision,
    ...("lat" in point ? { lat: point.lat, lon: point.lon } : { n: point.n, e: point.e }), ...("z" in old && { z: heightsOf([point], ["orthometric"])?.[0] ?? old.z }) }
    : { variable: variable.id, revision: variable.revision, value });
  const fromOf = key => used().find(item => item.key === key).from;
  on(box, "click", "[data-keep]", (_, button) => {
    const changes = groups().get(button.dataset.keep) ?? [];
    apply(new Map(changes.map(change => [change.key, { from: sourceOf(change, fromOf(change.key)) }])));
  });
  on(box, "click", "[data-take]", async (_, button) => {
    const changes = groups().get(button.dataset.take) ?? [];
    if (!changes.length) return;
    try {
      const moved = changes.filter(({ point }) => point); // la misma lista puede dar puntos y una altura media
      const fresh = new Map();
      if (moved.length) {
        const variable = asList(moved[0].variable, { types: ["points"] }), target = system();
        const fit = fits(variable, { types: ["points"], system: target });
        if (!fit.ok) { toast(fit.reason, { tone: "danger", timeout: 7000 }); return; }
        const points = await bring({ ...variable, data: { points: moved.map(({ point }) => point) } }, fit);
        if (!points) return;
        moved.forEach(({ key }, index) => fresh.set(key, points[index]));
      }
      apply(new Map(changes.map(change => [change.key, { point: fresh.get(change.key), value: change.value, from: sourceOf(change, fromOf(change.key)) }])));
    } catch (error) { toast(error.message, { tone: "danger", timeout: 7000 }); }
  });
  onVariables(refresh);
  syncVariables().then(refresh);
  window.addEventListener("focus", () => syncVariables());
  return refresh;
}

/** «#variable=<id>» en la dirección: la plática de JARVIS abrió la herramienta con una variable. Se quita al usarla, para no repetirla al recargar. */
async function useFromAddress() {
  const id = new URLSearchParams(location.hash.slice(1)).get("variable");
  if (!id || !inputs.length) return; // en la shell no hay campos
  history.replaceState(null, "", location.pathname + location.search);
  if (parent !== window) parent.history.replaceState(null, "", parent.location.hash.replace(/&variable=[^&]*/, ""));
  await syncVariables();
  if (findVariable(id)) await window.shparroVariables.use(id);
  else toast("Esa variable ya no existe.", { tone: "danger" });
}
window.addEventListener("load", useFromAddress);
window.addEventListener("hashchange", useFromAddress);

/** Lista para elegir una; las que no sirven quedan en gris con el motivo. */
async function pickVariable(input) {
  let chosen = null;
  await openDialog(html`
    <div class="sp-dialog__body">
      <h2 class="sp-dialog__title">Usar una variable</h2>
      <div id="pickNotice"></div>
      <label class="sp-search">${icon("search")}<input class="sp-input" type="search" placeholder="Buscar…" aria-label="Buscar variable" autocomplete="off"></label>
      <div class="sp-var-scroll" id="pickList"></div>
      <div class="sp-dialog__actions"><button class="sp-btn" type="button" data-close>Cancelar</button></div>
    </div>`, {
    className: "sp-dialog--wide",
    onReady(dialog) {
      const search = $("input", dialog);
      const paint = () => {
        render($("#pickNotice", dialog), offlineNotice());
        render($("#pickList", dialog), variableList(search.value, item => fits(item, input.need())));
      };
      paint();
      search.addEventListener("input", paint);
      const stop = onVariables(paint);
      dialog.addEventListener("close", stop);
      on(dialog, "click", "[data-close]", () => dialog.close());
      on(dialog, "click", "[data-variable]", (_, row) => {
        if (row.getAttribute("aria-disabled")) return;
        chosen = row.dataset.variable;
        dialog.close();
      });
      syncVariables().then(paint);
    }
  });
  if (chosen) await useIn(input, chosen);
}

/**
 * Un campo que recibe variables.
 * button    el botón junto al campo; sin él, la herramienta llama a useIn()
 * need()    qué admite ahora (ver fits)
 * hasData() si ya hay algo, para preguntar si se agrega o reemplaza
 * apply({ variable, points, system, replace, value }) lo aplica y devuelve { message, undo }, o null si se canceló
 */
export function variableInput(input) {
  inputs.push(input);
  if (!input.button) return;
  gate(input.button, false);
  input.button.addEventListener("click", () => pickVariable(input));
}

// El panel de la shell vive en otra ventana: pregunta aquí qué sirve en la herramienta abierta.
window.shparroVariables = {
  check(variable) {
    const results = inputs.map(input => fits(variable, input.need()));
    return results.find(result => result.ok) ?? results[0] ?? null;
  },
  async use(id) {
    await syncVariables();
    const variable = findVariable(id);
    const input = variable && (inputs.find(item => fits(variable, item.need()).ok) ?? inputs[0]);
    if (input) await useIn(input, id);
  }
};
