/* Dibujo del levantamiento en SVG: triángulos, curvas, líneas de quiebre, límite y puntos. Los colores van en altimetry.css. */
import { html } from "../../assets/js/core/dom.js";
import { formatNumber } from "../../assets/js/core/format.js";
import { drawFrame, placeLabels, toScreen } from "../../assets/js/core/plan.js";

// shortcut: se redibuja todo en cada cuadro; con miles de puntos habrá que pasar a canvas.
const MAX_LABELS = 300;
const SPLIT_PX = 12; // separación en pantalla desde la que se ve también el punto de abajo de un par

const LABEL_GAP = 60; // px entre rótulos de curvas

/** Rótulos de las maestras, a la mitad de su tramo visible más largo y siempre legibles de izquierda a derecha. */
function labelContours(contours, visible) {
  const labels = [];
  for (const { level, path } of contours) {
    let best = null;
    path.slice(1).forEach((b, i) => {
      const a = path[i], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (size > (best?.size ?? 0) && visible([x, y])) best = { x, y, size, angle: Math.atan((b[1] - a[1]) / (b[0] - a[0] || 1e-9)) * 180 / Math.PI };
    });
    if (best && !labels.some(({ x, y }) => Math.hypot(x - best.x, y - best.y) < LABEL_GAP)) labels.push({ ...best, text: formatNumber(level, 3, 2) });
  }
  return labels;
}

/** selection: { point } | { line } | { suggestion } | null. current: id de la línea en curso. */
export function drawScene({ job, surface, suggestions, contours, selection, current, showTriangles, view, width, height }) {
  const at = point => toScreen(view, width, height, point);
  const visible = ([x, y]) => x > -20 && y > -20 && x < width + 20 && y < height + 20;
  const byId = new Map(job.points.map(point => [point.id, point]));
  const spot = new Map(job.points.map(({ id }) => [id, at(byId.get(id))]));
  const path = points => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const corners = surface.vertices.map(at);

  const triangles = showTriangles ? surface.triangles.map(t => `${path(t.map(i => corners[i]))}Z`).join("") : "";
  const curves = contours.map(({ level, index, closed, points }) => {
    const screen = points.map(at);
    return { level, index, path: closed ? [...screen, screen[0]] : screen };
  });
  const [thin, thick] = [false, true].map(index => curves.filter(curve => curve.index === index));
  const levels = labelContours(thick, visible);
  const breaks = surface.breaks.map(pair => path(pair.map(i => corners[i]))).join("");
  const lines = job.lines.map(({ id, points }) => {
    const state = selection?.line === id || current === id ? " is-selected" : "";
    return html`<path class="alt-line${state}" d="${path(points.map(point => spot.get(point)))}"/>`;
  });
  const dashed = suggestions.map(ids => html`<path class="alt-suggestion${selection?.suggestion === ids.join("-") ? " is-selected" : ""}" d="${path(ids.map(id => spot.get(id)))}"/>`);
  const limit = job.boundary.length ? `${path(job.boundary.map(id => spot.get(id)))}${job.boundary.length > 2 ? "Z" : ""}` : "";

  const tops = new Map(job.pairs), bottoms = new Map(job.pairs.map(([top, bottom]) => [bottom, top]));
  const excluded = new Set(job.excluded);
  const apart = id => {
    const [x, y] = spot.get(id), [tx, ty] = spot.get(bottoms.get(id));
    return Math.hypot(x - tx, y - ty) > SPLIT_PX;
  };
  const shown = job.points.filter(({ id }) => visible(spot.get(id)) && (!bottoms.has(id) || apart(id) || id === selection?.point));
  const marks = shown.map(({ id }) => {
    const [x, y] = spot.get(id);
    const kind = excluded.has(id) ? "excluded" : tops.has(id) ? "top" : bottoms.has(id) ? "bottom" : "single";
    return html`${id === selection?.point ? html`<circle class="sp-plan-halo" cx="${x}" cy="${y}" r="11"/>` : ""}<circle class="alt-mark alt-mark--${kind}" cx="${x}" cy="${y}" r="${kind === "bottom" ? 2.5 : 3.5}"/>`;
  });

  // Un nombre sin lugar se omite: aparece al acercarse. El del punto elegido va primero.
  const isSelected = ({ id }) => id === selection?.point;
  const labelled = shown.length > MAX_LABELS ? shown.filter(isSelected) : [...shown.filter(isSelected), ...shown.filter(point => !isSelected(point))];
  const labels = placeLabels(labelled.map(({ id, name }) => ({ name, x: spot.get(id)[0], y: spot.get(id)[1] })), levels, { hideCrowded: true })
    .map(({ name, x, y }) => html`<text class="sp-plan-label" x="${x}" y="${y}">${name}</text>`);

  const crossings = surface.crossings.map(crossing => {
    const [x, y] = at(crossing);
    return html`<path class="alt-crossing" d="M${x - 7} ${y - 7}l14 14m0 -14l-14 14"/>`;
  });
  const { grid, legend } = drawFrame(view, width, height, [28, height - 62]); // el norte, sobre la escala: arriba van los controles
  return html`${grid}<path class="alt-triangles" d="${triangles}"/><path class="alt-limit" d="${limit}"/>
    <path class="alt-contour" d="${thin.map(({ path: points }) => path(points)).join("")}"/><path class="alt-contour alt-contour--index" d="${thick.map(({ path: points }) => path(points)).join("")}"/>
    <path class="alt-break" d="${breaks}"/>${dashed}${lines}${marks}${levels.map(({ x, y, angle, text }) => html`<text class="alt-contour-label" transform="translate(${x} ${y}) rotate(${angle})" dy="3">${text}</text>`)}${labels}${crossings}${legend}`;
}
