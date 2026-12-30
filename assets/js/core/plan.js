/*
 * Plano interactivo en SVG: acercar, mover la vista, pegar el cursor y arrastrar puntos.
 * Lo usan Replanteo y Altimetría: cada una dibuja su escena y decide qué hace cada clic.
 * view: { n, e, scale } = centro en metros y píxeles por metro.
 */
import { html, render } from "./dom.js";
import { formatNumber } from "./format.js";
import { niceStep } from "./alignment.js";

const DRAG_PX = 5;

export const toScreen = (view, width, height, { n, e }) => [
  width / 2 + (e - view.e) * view.scale,
  height / 2 - (n - view.n) * view.scale
];

export const toGround = (view, width, height, x, y) => ({
  n: view.n - (y - height / 2) / view.scale,
  e: view.e + (x - width / 2) / view.scale
});

/** Vista que encuadra los puntos; sin puntos, unos 100 m alrededor del origen. top: px de arriba tapados por controles. */
export function fitView(points, width, height, padding = 48, top = 0) {
  if (!points.length) return { n: 0, e: 0, scale: width / 100 };
  let n0 = Infinity, n1 = -Infinity, e0 = Infinity, e1 = -Infinity;
  points.forEach(({ n, e }) => { n0 = Math.min(n0, n); n1 = Math.max(n1, n); e0 = Math.min(e0, e); e1 = Math.max(e1, e); });
  const scale = Math.min((width - 2 * padding) / (e1 - e0), (height - top - 2 * padding) / (n1 - n0));
  const valid = Number.isFinite(scale) && scale > 0 ? scale : width / 100;
  return { n: (n0 + n1) / 2 + top / 2 / valid, e: (e0 + e1) / 2, scale: valid };
}

/** Busca un lado libre para cada nombre, sin tapar taken; si no hay, lo deja a la derecha o, con hideCrowded, lo omite. */
export function placeLabels(items, taken = [], { hideCrowded = false } = {}) {
  const boxes = [...items, ...taken].map(({ x, y }) => [x - 6, y - 6, x + 6, y + 6]);
  const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  return items.flatMap(({ name, x, y }, index) => {
    const w = name.length * 6.8 + 2, h = 13;
    const options = [[10, -h / 2], [-10 - w, -h / 2], [-w / 2, -11 - h], [-w / 2, 11], [8, -9 - h], [8, 8], [-8 - w, -9 - h], [-8 - w, 8]]
      .map(([dx, dy]) => [x + dx, y + dy, x + dx + w, y + dy + h]);
    const free = options.find(option => !boxes.some((other, i) => i !== index && overlaps(option, other)));
    if (!free && hideCrowded) return [];
    const box = free ?? options[0];
    boxes.push(box);
    return { name, x: box[0] + 1, y: box[3] - 3 };
  });
}

/** Cuadrícula de fondo (grid) y, para encima del dibujo, escala gráfica y norte (legend). */
export function drawFrame(view, width, height, north = [width - 24, 30]) {
  const at = point => toScreen(view, width, height, point);
  const step = niceStep(110 / view.scale, 1);
  const grid = [];
  for (let e = Math.ceil((view.e - width / 2 / view.scale) / step) * step, x; (x = at({ n: view.n, e })[0]) <= width; e += step) grid.push(html`<path d="M${x} 0V${height}"/>`);
  for (let n = Math.ceil((view.n - height / 2 / view.scale) / step) * step, y; (y = at({ n, e: view.e })[1]) >= 0; n += step) grid.push(html`<path d="M0 ${y}H${width}"/>`);
  const bar = step * view.scale;
  return {
    grid: html`<g class="sp-plan-grid">${grid}</g>`,
    legend: html`<g class="sp-plan-scale" transform="translate(16 ${height - 16})"><path d="M0 -5V0H${bar}V-5"/><text x="${bar / 2}" y="-6" text-anchor="middle">${formatNumber(step, 6)} m</text></g>
    <g class="sp-plan-north" transform="translate(${north[0]} ${north[1]})"><path d="M0 -12L6 10L0 5L-6 10Z"/><text y="-15" text-anchor="middle">N</text></g>`
  };
}

/**
 * getState() → { points, tool, anchor }. anchor: punto de donde sale la línea en curso.
 * drawScene({ view, width, height }) → html``.
 * covered() → { top, card }: px de arriba que tapan los controles y rectángulo de la ficha abierta (o null).
 * snapTo(ground, tolerance, { square, moving }) → { kind, id?, n, e }. grab(ground, tolerance) → punto a arrastrar.
 * onTap(target, ground, tolerance), onMove(id, target), onHover(target | null).
 */
export function createPlan(svg, { getState, drawScene, snapTo, grab, onTap, onMove, onHover, covered = () => ({ top: 0, card: null }) }) {
  svg.innerHTML = "<g></g><g></g>";
  const [scene, overlay] = svg.children;
  const pointers = new Map();
  let width = 0, height = 0, view = null, frame = 0;
  let press = null; // { x, y, view, dragged, moving }
  let hover = null; // último puntero, para redibujar la guía al cambiar de herramienta

  const position = event => {
    const box = svg.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, shift: event.shiftKey, touch: event.pointerType !== "mouse" };
  };
  const ground = ({ x, y }) => toGround(view, width, height, x, y);
  const tolerance = ({ touch }) => (touch ? 20 : 10) / view.scale;
  const target = at => {
    return snapTo(ground(at), tolerance(at), { square: at.shift, moving: press?.moving?.id ?? null });
  };

  function drawOverlay() {
    const { tool, anchor } = getState();
    const from = press?.moving ?? anchor;
    if (!hover || (tool === "select") || (tool === "move" && !press?.moving)) { render(overlay, ""); onHover(null); return; }
    const spot = target(hover);
    const [x, y] = toScreen(view, width, height, spot);
    const [x0, y0] = from ? toScreen(view, width, height, from) : [];
    render(overlay, html`${from ? html`<line class="sp-plan-rubber" x1="${x0}" y1="${y0}" x2="${x}" y2="${y}"/>` : ""}
      <circle class="sp-plan-cursor" cx="${x}" cy="${y}" r="${spot.kind === "free" ? 3 : 7}"/>`);
    onHover(spot, from);
  }

  function draw() {
    frame = 0;
    if (!width || !view) return;
    render(scene, drawScene({ view, width, height }));
    drawOverlay();
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw); };

  function fit() {
    ({ width, height } = svg.getBoundingClientRect()); // pudo estar oculto hasta este mismo instante
    if (!width) return;
    view = fitView(getState().points, width, height, 48, covered().top);
    redraw();
  }

  /** Mueve la vista lo mínimo para que el punto se vea y no quede bajo los controles. */
  function reveal(point) {
    if (!view) return;
    const gap = 24;
    const box = svg.getBoundingClientRect(); // el panel pudo cerrarse en este mismo instante
    ({ width, height } = box);
    const [x, y] = toScreen(view, width, height, point);
    const { top, card } = covered();
    let x1 = Math.max(gap, Math.min(width - gap, x));
    let y1 = Math.max(top + gap, Math.min(height - gap, y));
    if (card) {
      const left = card.left - box.left - gap, right = card.right - box.left + gap;
      const above = card.top - box.top - gap, below = card.bottom - box.top + gap;
      if (x1 > left && x1 < right && y1 > above && y1 < below) {
        if (above > top + gap) y1 = above; else x1 = right;
      }
    }
    if (x1 === x && y1 === y) return;
    view = { ...view, e: view.e - (x1 - x) / view.scale, n: view.n + (y1 - y) / view.scale };
    redraw();
  }

  function zoom(factor, x = width / 2, y = height / 2) {
    const scale = Math.min(1e5, Math.max(1e-4, view.scale * factor));
    const fixedPoint = toGround(view, width, height, x, y);
    view = { n: fixedPoint.n + (y - height / 2) / scale, e: fixedPoint.e - (x - width / 2) / scale, scale };
    redraw();
  }

  svg.addEventListener("pointerdown", event => {
    if (event.button) return;
    svg.setPointerCapture(event.pointerId);
    const at = position(event);
    pointers.set(event.pointerId, at);
    if (pointers.size > 1) { press = null; return; } // dos dedos: solo acercar y mover
    const { tool } = getState();
    press = { ...at, view, dragged: false, moving: tool === "move" ? grab(ground(at), tolerance(at)) : null };
  });

  svg.addEventListener("pointermove", event => {
    const at = position(event);
    const before = pointers.get(event.pointerId);
    if (before) pointers.set(event.pointerId, at);
    if (pointers.size === 2 && before) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
      const gap = Math.hypot(before.x - other.x, before.y - other.y);
      const next = Math.hypot(at.x - other.x, at.y - other.y);
      view = { ...view, e: view.e - (at.x - before.x) / 2 / view.scale, n: view.n + (at.y - before.y) / 2 / view.scale };
      if (gap > 0) zoom(next / gap, (at.x + other.x) / 2, (at.y + other.y) / 2);
      return;
    }
    if (press) {
      press.dragged ||= Math.hypot(at.x - press.x, at.y - press.y) > DRAG_PX;
      if (press.dragged && !press.moving) {
        view = { ...press.view, e: press.view.e - (at.x - press.x) / view.scale, n: press.view.n + (at.y - press.y) / view.scale };
      }
      if (press.dragged) hover = at;
      redraw();
      return;
    }
    if (!at.touch) { hover = at; drawOverlay(); }
  });

  function release(event) {
    pointers.delete(event.pointerId);
    const done = press;
    press = null;
    const at = position(event);
    if (at.touch) hover = null;
    if (!done || event.type === "pointercancel") { redraw(); return; }
    if (done.moving && done.dragged) {
      onMove(done.moving.id, snapTo(ground(at), tolerance(at), { moving: done.moving.id }));
    } else if (!done.dragged) {
      onTap(target(at), ground(at), tolerance(at));
    }
    redraw();
  }
  svg.addEventListener("pointerup", release);
  svg.addEventListener("pointercancel", release);
  svg.addEventListener("pointerleave", () => { if (!press) { hover = null; drawOverlay(); } });
  svg.addEventListener("wheel", event => {
    event.preventDefault();
    const { x, y } = position(event);
    zoom(Math.exp(-Math.max(-240, Math.min(240, event.deltaY)) / 400), x, y);
  }, { passive: false });

  new ResizeObserver(([{ contentRect }]) => {
    ({ width, height } = contentRect);
    if (!width || !height) return;
    if (view) redraw(); else fit();
  }).observe(svg);

  return { redraw, fit, zoom, reveal };
}
