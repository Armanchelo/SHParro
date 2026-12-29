/*
 * Dibujo del plano en SVG: el mismo para la pantalla y para el croquis de la hoja impresa.
 * Los colores van en stakeout.css.
 */
import { html } from "../../assets/js/core/dom.js";
import { drawFrame, placeLabels, toScreen } from "../../assets/js/core/plan.js";
import { findPoint } from "./job.js";

// shortcut: se redibuja todo en cada cuadro; con miles de puntos habrá que pasar a canvas (fase 2, DXF).
const MAX_LABELS = 400;

function marker(kind, x, y) {
  if (kind === "station") return html`<path class="rep-mark rep-mark--station" d="M${x} ${y - 9}l8 14h-16z"/><circle class="rep-dot" cx="${x}" cy="${y}" r="1.5"/>`;
  if (kind === "reference") return html`<circle class="rep-mark rep-mark--reference" cx="${x}" cy="${y}" r="7"/><circle class="rep-dot" cx="${x}" cy="${y}" r="2.5"/>`;
  if (kind === "measured") return html`<rect class="rep-mark rep-mark--target" x="${x - 4}" y="${y - 4}" width="8" height="8"/>`;
  return html`<circle class="rep-mark rep-mark--${kind}" cx="${x}" cy="${y}" r="4"/>`;
}

/**
 * all: dibuja todos los puntos del trabajo; si no, solo los de la base (croquis impreso).
 * table: resultado de baseTable, o null.
 */
export function drawScene({ job, base, table, view, width, height, selection = null, all = true }) {
  const at = point => toScreen(view, width, height, point);
  const included = new Set(table?.rows.map(({ point }) => point.id));
  if (table) included.add(table.station.id);
  const visible = ([x, y]) => x > -20 && y > -20 && x < width + 20 && y < height + 20;

  const segment = (a, b, className) => {
    const [x1, y1] = at(a), [x2, y2] = at(b);
    return html`<line class="${className}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  };
  const lines = job.lines.filter(({ a, b }) => all || (included.has(a) && included.has(b)))
    .map(line => segment(findPoint(job, line.a), findPoint(job, line.b), selection?.line === line.id ? "rep-line is-selected" : "rep-line"));
  const rays = table ? table.rows.map(row => segment(table.station, row.point, row.isReference ? "rep-baseline" : "rep-ray")) : [];

  const shown = job.points.filter(({ id }) => all || included.has(id))
    .map(point => ({ point, name: point.name, xy: at(point) })).filter(({ xy }) => visible(xy));
  const marks = shown.map(({ point, xy: [x, y] }) => {
    const kind = point.id === base?.station ? "station" : point.id === base?.reference ? "reference"
      : table && !included.has(point.id) ? "excluded" : point.measured ? "measured" : "target";
    return html`${point.id === selection?.point ? html`<circle class="sp-plan-halo" cx="${x}" cy="${y}" r="12"/>` : ""}${marker(kind, x, y)}`;
  });
  const labelled = shown.length <= MAX_LABELS ? shown
    : shown.filter(({ point: { id } }) => id === selection?.point || id === base?.station || id === base?.reference);
  // Tramos de la línea de la base junto a sus dos extremos, para que no pase sobre los nombres.
  const baseline = [];
  const reference = table?.rows.find(({ isReference }) => isReference);
  if (reference) {
    const [x1, y1] = at(table.station), [x2, y2] = at(reference.point), length = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 12; d <= Math.min(60, length); d += 8) {
      const x = (x2 - x1) * d / length, y = (y2 - y1) * d / length;
      baseline.push({ x: x1 + x, y: y1 + y }, { x: x2 - x, y: y2 - y });
    }
  }
  const labels = placeLabels(labelled.map(({ name, xy: [x, y] }) => ({ name, x, y })), baseline)
    .map(({ name, x, y }) => html`<text class="sp-plan-label" x="${x}" y="${y}">${name}</text>`);

  const { grid, legend } = drawFrame(view, width, height);
  return html`${grid}${rays}${lines}${marks}${labels}${legend}`;
}
