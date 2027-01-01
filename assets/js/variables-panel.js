/*
 * Variables panel of the shell: list, detail, edit and trash. On desktop it is a column at the right;
 * on phones, a sheet from the bottom. Which ones fit is asked to the open tool (window.shparroVariables).
 */
import { $, html, on, render } from "./core/dom.js";
import { formatNumber, parseNumber } from "./core/format.js";
import { icon } from "./core/icons.js";
import { createSheet } from "./core/sheet.js";
import { confirmDialog, openDialog, promptDialog, toast } from "./core/ui.js";
import {
  HEIGHT_NAMES, changeVariable, describe, emptyTrash, findVariable, isRecent, onVariables, projectName, restoreVariable,
  syncVariables, systemText, trashVariable, valueText, variablesState
} from "./core/variables.js";
import { TOOL_NAMES, dateText, explain, offlineNotice, saveVariable, variableList, variableRow } from "./core/variables-ui.js";

/** startVariablesPanel({ tool(), onToggle(open) }) → { refresh, close } */
export function startVariablesPanel({ tool, onToggle }) {
  const panel = $("#variablesPanel"), button = $("#openVariables");
  let view = "list", shown = null, query = "";

  const receiver = () => { try { return tool()?.window?.shparroVariables ?? null; } catch { return null; } };
  const fitOf = variable => receiver()?.check(variable) ?? null;
  const trashed = () => variablesState().variables.filter(item => item.deleted).sort((a, b) => b.deleted.localeCompare(a.deleted));

  const head = (title, back = true) => html`<div class="shell-variables__head">
    ${back ? html`<button class="sp-btn sp-btn--ghost sp-btn--icon sp-btn--sm" type="button" data-do="list" aria-label="Volver a la lista">${icon("chevron-left")}</button>` : ""}
    <h2 tabindex="-1">${title}</h2>
    <button class="sp-btn sp-btn--ghost sp-btn--icon sp-btn--sm" type="button" data-do="close" aria-label="Cerrar variables">${icon("x")}</button></div>`;

  /** De qué tipo es la altura que se ve: la primera de cada punto, que también es la que se corrige. */
  function heightText(points) {
    const types = [...new Set(points.flatMap(({ heights }) => heights?.slice(0, 1).map(({ type }) => type) ?? []))];
    return types.length > 1 ? "de distinto tipo según el punto" : HEIGHT_NAMES[types[0]] ?? "sin tipo; no se usa para calcular";
  }

  function pointsTable({ system, data }) {
    const geographic = system.kind === "geographic", digits = geographic ? 8 : 3;
    const heights = data.points.some(point => point.heights?.length);
    const axes = geographic ? [["Latitud", "lat"], ["Longitud", "lon"]] : [["Norte", "n"], ["Este", "e"]];
    return html`<div class="sp-table-wrap" style="--table-max-h: 320px"><table class="sp-table" aria-label="Puntos">
      <thead><tr><th scope="col">Punto</th>${axes.map(([label]) => html`<th scope="col" class="is-num">${label}</th>`)}${heights ? html`<th scope="col" class="is-num">Altura (m)</th>` : ""}</tr></thead>
      <tbody>${data.points.map(point => html`<tr><td>${point.name}</td>${axes.map(([, key]) => html`<td class="is-num">${formatNumber(point[key], digits, digits)}</td>`)}${heights ? html`<td class="is-num">${formatNumber(point.heights?.[0]?.value, 3, 3)}</td>` : ""}</tr>`)}</tbody></table></div>
      ${heights ? html`<p class="sp-muted">Altura: ${heightText(data.points)}.</p>` : ""}`;
  }

  function detail(variable) {
    const { live } = variablesState();
    const fit = fitOf(variable), name = tool()?.name;
    const facts = [
      ["Lugar", isRecent(variable) ? `Recientes, hasta el ${dateText(variable.expires)}` : variable.project ? projectName(variable.project) ?? "Otro proyecto" : "Generales"],
      variable.system && ["Sistema", systemText(variable.system)],
      ["Salió de", TOOL_NAMES[variable.origin?.tool] ?? "—"], ["Equipo", variable.device ?? "—"], ["Fecha", dateText(variable.updated)],
      ...Object.entries(variable.origin?.params ?? {}).filter(([, value]) => value !== null && typeof value !== "object").map(([key, value]) => [key[0].toUpperCase() + key.slice(1), value])
    ].filter(Boolean);
    return html`${head(variable.name)}<div class="shell-variables__body">
      ${offlineNotice()}
      ${variable.original ? html`<div class="sp-notice sp-notice--warning">${icon("edit")}<div class="sp-notice__body"><strong class="sp-notice__title">Corregida a mano</strong>
        <span>${variable.type === "number" ? `El original era ${valueText(variable.original.data)}.` : `El original: ${describe({ ...variable, ...variable.original })}.`}</span>
        ${live ? html`<button class="sp-btn sp-btn--sm" type="button" data-do="original">Volver al original</button>` : ""}</div></div>` : ""}
      ${variable.type === "number" ? html`<div class="sp-metric sp-metric--hero"><span class="sp-metric__label">${HEIGHT_NAMES[variable.data.quantity] ?? variable.data.about ?? "Valor"}</span><span class="sp-metric__value">${valueText(variable.data)}</span></div>` : ""}
      ${fit ? html`<div><button class="sp-btn sp-btn--primary sp-btn--block" type="button" data-do="use" ${fit.ok ? "" : "disabled"}>Usar en ${name}</button>
        ${fit.ok ? "" : html`<p class="sp-var__why">${fit.reason}</p>`}</div>` : ""}
      ${live ? html`<div class="sp-toolbar">
        <button class="sp-btn sp-btn--sm" type="button" data-do="save">${icon(isRecent(variable) ? "save" : "folder")}${isRecent(variable) ? "Guardar con nombre" : "Nombre y lugar"}</button>
        ${["points", "number"].includes(variable.type) ? html`<button class="sp-btn sp-btn--sm" type="button" data-do="edit">${icon("edit")}Corregir</button>` : ""}
        <button class="sp-btn sp-btn--sm sp-btn--danger" type="button" data-do="trash">${icon("trash")}A la papelera</button></div>` : ""}
      ${["points", "number"].includes(variable.type) ? "" : html`<p>${describe(variable)}</p>`}${variable.data.points ? pointsTable(variable) : ""}
      <dl class="sp-kv">${facts.map(([label, value]) => html`<dt>${label}</dt><dd>${value}</dd>`)}</dl></div>`;
  }

  function trash() {
    const items = trashed();
    return html`${head("Papelera")}<div class="shell-variables__body">
      ${items.length ? items.map(item => html`<div class="sp-cluster">${variableRow(item)}${variablesState().live ? html`<button class="sp-btn sp-btn--sm" type="button" data-restore="${item.id}">${icon("undo")}Recuperar</button>` : ""}</div>`)
        : html`<div class="sp-empty">${icon("trash")}<strong>La papelera está vacía</strong></div>`}
      ${items.length && variablesState().live ? html`<button class="sp-btn sp-btn--danger" type="button" data-do="empty">Vaciar papelera</button>` : ""}</div>`;
  }

  function paint() {
    const { live, variables } = variablesState();
    button.hidden = !live && !variables.length;
    if (panel.hidden) return;
    const variable = view === "detail" && findVariable(shown);
    if (view === "detail" && (!variable || variable.deleted)) view = "list";
    if (view === "detail") { render(panel, detail(variable)); return; }
    if (view === "trash") { render(panel, trash()); return; }
    if (!$("#variablesList", panel)) {
      render(panel, html`${head("Variables", false)}
        <label class="sp-search">${icon("search")}<input class="sp-input" id="variablesSearch" type="search" placeholder="Buscar…" aria-label="Buscar variable" autocomplete="off"></label>
        <div class="shell-variables__body" id="variablesList"></div>
        <button class="sp-btn sp-btn--ghost sp-btn--sm" type="button" data-do="bin" id="variablesBin"></button>`);
      $("#variablesSearch", panel).value = query;
    }
    render($("#variablesList", panel), html`${offlineNotice()}${variableList(query, fitOf)}`);
    render($("#variablesBin", panel), html`${icon("trash")}Papelera (${trashed().length})`);
  }

  function show(next, id = shown) {
    view = next;
    shown = id;
    render(panel, "");
    paint();
    $("h2", panel)?.focus();
  }

  function toggle(open) {
    if (panel.hidden === !open) return;
    panel.hidden = !open;
    panel.parentElement.dataset.variables = open ? "open" : "";
    button.setAttribute("aria-expanded", String(open));
    onToggle(open);
    if (open) { show("list"); syncVariables().then(paint); } else button.focus();
  }

  /** Corregir puntos: una hoja con las mismas columnas; lo demás de cada punto se conserva. */
  async function editPoints({ name, system, data }) {
    const geographic = system.kind === "geographic";
    const keys = geographic ? ["lat", "lon"] : ["n", "e"];
    const heights = data.points.some(point => point.heights?.length);
    let sheet;
    const read = () => sheet.getRows().map(({ point, ...row }) => {
      const [a, b] = keys.map(key => parseNumber(row[key], { decimalComma: geographic })), height = parseNumber(row.height);
      if (!row.name.trim() || a === null || b === null || (row.height?.trim() && height === null)) return null;
      const changed = { ...point, name: row.name.trim(), [keys[0]]: a, [keys[1]]: b };
      if (height !== null) changed.heights = [{ type: null, ...point.heights?.[0], value: height }, ...(point.heights?.slice(1) ?? [])];
      return changed;
    });
    const answer = await openDialog(html`<form method="dialog" class="sp-dialog__body"><h2 class="sp-dialog__title">Corregir «${name}»</h2>
      ${heights ? html`<p class="sp-dialog__text">Altura: ${heightText(data.points)}.</p>` : ""}
      <div class="sp-table-wrap" style="--table-max-h: 50vh"><table id="editSheet" aria-label="Puntos"></table></div><div class="sp-status" role="alert"></div>
      <div class="sp-dialog__actions"><button class="sp-btn" value="cancel">Cancelar</button><button class="sp-btn sp-btn--primary" value="save">Guardar</button></div></form>`, {
      className: "sp-dialog--wide",
      onReady(dialog) {
        sheet = createSheet($("#editSheet", dialog), {
          minRows: 0, parse: value => parseNumber(value, { decimalComma: geographic }),
          columns: [{ key: "name", label: "Punto" }, { key: keys[0], label: geographic ? "Latitud" : "Norte", numeric: true }, { key: keys[1], label: geographic ? "Longitud" : "Este", numeric: true }, ...(heights ? [{ key: "height", label: "Altura", numeric: true }] : [])],
          rows: data.points.map(point => ({ point, name: point.name, [keys[0]]: String(point[keys[0]]), [keys[1]]: String(point[keys[1]]), height: String(point.heights?.[0]?.value ?? "") }))
        });
        $("form", dialog).addEventListener("submit", event => {
          if (event.submitter?.value !== "save") return;
          const points = read();
          if (points.length && points.every(Boolean)) return;
          event.preventDefault();
          $(".sp-status", dialog).textContent = points.length ? "Cada punto necesita nombre y coordenadas válidas." : "La lista no puede quedar vacía.";
        });
      }
    });
    return answer === "save" ? { ...data, points: read() } : null;
  }

  async function editNumber({ name, data }) {
    const text = await promptDialog({ title: `Corregir «${name}»`, label: `Valor (${data.unit || "sin unidad"})`, value: String(data.value), validate: value => (parseNumber(value) === null ? "Escribe un número." : "") });
    return text === null ? null : { ...data, value: parseNumber(text) };
  }

  const actions = {
    close: () => toggle(false),
    list: () => show("list"),
    bin: () => show("trash"),
    save: variable => saveVariable(variable),
    use: variable => { if (matchMedia("(max-width: 760px)").matches) toggle(false); receiver()?.use(variable.id); },
    original: variable => changeVariable(variable, { original: true }),
    async edit(variable) {
      const data = await (variable.type === "points" ? editPoints(variable) : editNumber(variable));
      if (data && JSON.stringify(data) !== JSON.stringify(variable.data)) await changeVariable(variable, { data, corrected: true });
    },
    async trash(variable) {
      await trashVariable(variable);
      toast(`«${variable.name}» está en la papelera.`, { timeout: 7000, action: { label: "Deshacer", run: () => act(() => restoreVariable(variable)) } });
    },
    async empty() {
      const count = trashed().length;
      if (await confirmDialog({ title: "Vaciar la papelera", message: `Se borran ${count === 1 ? "1 variable" : `${count} variables`} para siempre. Lo que ya las usó conserva su valor.`, confirmLabel: "Vaciar", tone: "danger" })) await emptyTrash();
    }
  };
  async function act(run) {
    try { await run(); } catch (error) { toast(explain(error), { tone: "danger", timeout: 7000 }); }
  }

  button.addEventListener("click", () => toggle(panel.hidden));
  on(panel, "click", "[data-do]", (_, element) => act(() => actions[element.dataset.do](findVariable(shown))));
  on(panel, "click", "[data-variable]", (_, row) => { if (view === "list") show("detail", row.dataset.variable); });
  on(panel, "click", "[data-restore]", (_, element) => act(() => restoreVariable({ id: element.dataset.restore })));
  on(panel, "input", "#variablesSearch", (_, input) => { query = input.value; paint(); });
  onVariables(paint);
  syncVariables().then(paint);
  window.addEventListener("focus", () => syncVariables());

  return { refresh: paint, close: () => toggle(false) };
}
