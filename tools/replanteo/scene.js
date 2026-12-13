/*
 * Dibujo del plano en SVG: el mismo para la pantalla y para el croquis de la hoja impresa.
 * view: { n, e, scale } = centro en metros y píxeles por metro. Los colores van en replanteo.css.
 */
import { html } from "../../assets/js/core/dom.js";
import { formatNumber } from "../../assets/js/core/format.js";
import { niceStep } from "../../assets/js/core/alignment.js";
import { findPoint } from "./job.js";

// shortcut: se redibuja todo en cada cuadro; con miles de puntos habrá que pasar a canvas (fase 2, DXF).
const MAX_LABELS = 400;

export const toScreen = (view, width, height, { n, e }) => [
  width / 2 + (e - view.e) * view.scale,
  height / 2 - (n - view.n) * view.scale
];

export const toGround = (view, width, height, x, y) => ({
  n: view.n - (y - height / 2) / view.scale,
  e: view.e + (x - width / 2) / view.scale
});

/** Vista que encuadra los puntos; sin puntos, unos 100 m alrededor del origen. */
export function fitView(points, width, height, padding = 48) {
  if (!points.length) return { n: 0, e: 0, scale: width / 100 };
  let n0 = Infinity, n1 = -Infinity, e0 = Infinity, e1 = -Infinity;
  points.forEach(({ n, e }) => { n0 = Math.min(n0, n); n1 = Math.max(n1, n); e0 = Math.min(e0, e); e1 = Math.max(e1, e); });
  const scale = Math.min((width - 2 * padding) / (e1 - e0), (height - 2 * padding) / (n1 - n0));
  return { n: (n0 + n1) / 2, e: (e0 + e1) / 2, scale: Number.isFinite(scale) && scale > 0 ? scale : width / 100 };
}

function marker(kind, x, y) {
  if (kind === "station") return html`<path class="rep-mark rep-mark--station" d="M${x} ${y - 9}l8 14h-16z"/><circle class="rep-dot" cx="${x}" cy="${y}" r="1.5"/>`;
  if (kind === "reference") return html`<circle class="rep-mark rep-mark--reference" cx="${x}" cy="${y}" r="7"/><circle class="rep-dot" cx="${x}" cy="${y}" r="2.5"/>`;
  if (kind === "measured") return html`<rect class="rep-mark rep-mark--target" x="${x - 4}" y="${y - 4}" width="8" height="8"/>`;
  return html`<circle class="rep-mark rep-mark--${kind}" cx="${x}" cy="${y}" r="4"/>`;
}

/** Busca un lado libre para cada nombre, sin tapar taken; si no hay, lo deja a la derecha. */
function placeLabels(items, taken) {
  const boxes = [...items, ...taken].map(({ x, y }) => [x - 6, y - 6, x + 6, y + 6]);
  const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  return items.map(({ name, x, y }, index) => {
    const w = name.length * 6.8 + 2, h = 13;
    const options = [[10, -h / 2], [-10 - w, -h / 2], [-w / 2, -11 - h], [-w / 2, 11], [8, -9 - h], [8, 8], [-8 - w, -9 - h], [-8 - w, 8]]
      .map(([dx, dy]) => [x + dx, y + dy, x + dx + w, y + dy + h]);
    const box = options.find(option => !boxes.some((other, i) => i !== index && overlaps(option, other))) ?? options[0];
    boxes.push(box);
    return { name, x: box[0] + 1, y: box[3] - 3 };
  });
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

  const step = niceStep(110 / view.scale, 1);
  const grid = [];
  for (let e = Math.ceil((view.e - width / 2 / view.scale) / step) * step, x; (x = at({ n: view.n, e })[0]) <= width; e += step) grid.push(html`<path d="M${x} 0V${height}"/>`);
  for (let n = Math.ceil((view.n - height / 2 / view.scale) / step) * step, y; (y = at({ n, e: view.e })[1]) >= 0; n += step) grid.push(html`<path d="M0 ${y}H${width}"/>`);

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
    return html`${point.id === selection?.point ? html`<circle class="rep-halo" cx="${x}" cy="${y}" r="12"/>` : ""}${marker(kind, x, y)}`;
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
    .map(({ name, x, y }) => html`<text class="rep-label" x="${x}" y="${y}">${name}</text>`);

  const bar = step * view.scale;
  return html`<g class="rep-grid">${grid}</g>${rays}${lines}${marks}${labels}
    <g class="rep-scale" transform="translate(16 ${height - 16})"><path d="M0 -5V0H${bar}V-5"/><text x="${bar / 2}" y="-6" text-anchor="middle">${formatNumber(step, 6)} m</text></g>
    <g class="rep-north" transform="translate(${width - 24} 30)"><path d="M0 -12L6 10L0 5L-6 10Z"/><text y="-15" text-anchor="middle">N</text></g>`;
}
