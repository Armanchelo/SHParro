/*
 * Variables in the interface: the button that uses one in a field, the button that saves a result
 * and the dialogs both share with the shell panel (variables-panel.js). Rules and store: variables.js.
 */
import { $, $$, html, on, raw, render } from "./dom.js";
import { formatNumber, matchesQuery, normalizeText } from "./format.js";
import { HubError } from "./hub.js";
import { icon } from "./icons.js";
import { notice, openDialog, setBusy, toast } from "./ui.js";
import {
  activeProject, createVariable, describe, findVariable, fits, isRecent, markUsed, onVariables, pointsFor, projectName,
  replaceVariable, changeVariable, syncVariables, variablesState
} from "./variables.js";

export const TOOL_NAMES = {
  "tran-all": "TRAN-ALL", "utm-converter": "Conversor UTM", "cem-elevation": "Elevaciones CEM", stakeout: "Replanteo",
  altimetry: "Altimetría", armaps: "ArMAPS", jarvis: "JARVIS"
};
const TYPE_ICONS = { points: "pin", number: "ruler", figure: "line", station: "satellite", sheet: "map", surface: "mountain" };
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
  let name = target.name, place = project ?? "";
  const answer = await openDialog(html`
    <form method="dialog" class="sp-dialog__body">
      <h2 class="sp-dialog__title">${known && !isRecent(target) ? "Nombre y lugar" : "Guardar como variable"}</h2>
      <p class="sp-dialog__text">${describe(target)}</p>
      <label class="sp-field">Nombre<input class="sp-input" name="name" maxlength="120" value="${name}" autocomplete="off" required></label>
      <label class="sp-field">Lugar<select class="sp-select" name="place"><option value="">General, sin proyecto</option>
        ${projects.map(item => html`<option value="${item.id}" ${raw(item.id === project ? "selected" : "")}>${item.nombre}</option>`)}</select></label>
      <div class="sp-dialog__actions"><button class="sp-btn" value="cancel" formnovalidate>Cancelar</button><button class="sp-btn sp-btn--primary" value="save">Guardar</button></div>
    </form>`, {
    onReady(dialog) {
      const { name: input, place: select } = dialog.querySelector("form").elements;
      input.select();
      input.addEventListener("keydown", event => {
        if (event.key === "Enter") { event.preventDefault(); dialog.querySelector('[value="save"]').click(); }
      });
      dialog.querySelector("form").addEventListener("submit", () => { name = input.value.trim(); place = select.value; });
    }
  });
  if (answer !== "save" || !name) return null;
  const where = { name, project: place || null };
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

/** Botón «Guardar como variable». getDraft() devuelve el resultado, o null si no hay. */
export function saveButton(button, getDraft) {
  gate(button, true);
  button.addEventListener("click", async () => {
    const draft = getDraft();
    if (!draft) { toast("Todavía no hay un resultado que guardar."); return; }
    setBusy(button, true);
    await syncVariables();
    setBusy(button, false);
    await saveVariable(draft);
  });
}

/* ---------- Using ---------- */

const inputs = [];

function pointRows(points, system) {
  const geographic = system.kind === "geographic";
  const text = value => formatNumber(value, geographic ? 8 : 3, geographic ? 8 : 3);
  return points.map((point, index) => html`<tr><td><input type="checkbox" data-pick="${index}" checked aria-label="Usar ${point.name}"></td><td>${point.name}</td>
    <td class="is-num">${text(geographic ? point.lat : point.n)}</td><td class="is-num">${text(geographic ? point.lon : point.e)}</td></tr>`);
}

/** Qué puntos entran y si se agregan o reemplazan. Devuelve { indexes, replace } o null. */
async function choosePoints(variable, fit, hasData) {
  const { points } = variable.data;
  if (points.length === 1 && !hasData && !fit.note) return { indexes: [0], replace: false };
  let chosen = points.map((_, index) => index), replace = false;
  const answer = await openDialog(html`
    <form method="dialog" class="sp-dialog__body">
      <h2 class="sp-dialog__title">${variable.name}</h2>
      ${fit.note ? notice("info", fit.note) : ""}
      ${points.length > 1 ? html`<div class="sp-toolbar"><span class="sp-toolbar__label" id="pickCount" role="status"></span>
        <button class="sp-btn sp-btn--sm sp-spacer" type="button" data-all="true">Todos</button><button class="sp-btn sp-btn--sm" type="button" data-all="false">Ninguno</button></div>` : ""}
      <div class="sp-table-wrap" style="--table-max-h: min(320px, 40vh)"><table class="sp-table sp-var-points" aria-label="Puntos de la variable">
        <thead><tr><th scope="col"><span class="visually-hidden">Usar</span></th><th scope="col">Punto</th><th scope="col" class="is-num">${variable.system.kind === "geographic" ? "Latitud" : "Norte"}</th><th scope="col" class="is-num">${variable.system.kind === "geographic" ? "Longitud" : "Este"}</th></tr></thead>
        <tbody>${pointRows(points, variable.system)}</tbody></table></div>
      <div class="sp-dialog__actions"><button class="sp-btn" value="cancel">Cancelar</button>
        ${hasData ? html`<button class="sp-btn" value="replace" data-use>Reemplazar lo que hay</button><button class="sp-btn sp-btn--primary" value="add" data-use>Agregar</button>`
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

async function useIn(input, id) {
  const variable = findVariable(id);
  if (!variable) return;
  const fit = fits(variable, input.need());
  if (!fit.ok) { toast(fit.reason, { tone: "danger", timeout: 7000 }); return; }
  try {
    let result;
    if (variable.type === "points") {
      const choice = await choosePoints(variable, fit, input.hasData());
      if (!choice) return;
      const points = pointsFor({ ...variable, data: { points: choice.indexes.map(index => variable.data.points[index]) } }, fit.system);
      result = await input.apply({ variable, points, system: fit.system, replace: choice.replace });
    } else {
      result = await input.apply({ variable, value: variable.data.value, system: fit.system });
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
 * button    el botón junto al campo
 * need()    qué admite ahora (ver fits)
 * hasData() si ya hay algo, para preguntar si se agrega o reemplaza
 * apply({ variable, points, system, replace, value }) lo aplica y devuelve { message, undo }, o null si se canceló
 */
export function variableInput(input) {
  inputs.push(input);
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
