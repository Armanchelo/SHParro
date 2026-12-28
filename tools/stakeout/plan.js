/*
 * Plano interactivo: acercar, mover la vista, pegar el cursor y arrastrar puntos.
 * Qué hace cada clic lo decide main.js con onTap.
 */
import { html, render } from "../../assets/js/core/dom.js";
import { pointNear, snap } from "./job.js";
import { drawScene, fitView, toGround, toScreen } from "./scene.js";

const DRAG_PX = 5;

/**
 * getState() → { job, base, table, selection, tool, ortho, anchor }. anchor: punto de donde sale la línea en curso.
 * onTap(target, ground, tolerance), onMove(id, target), onHover(target | null).
 */
export function createPlan(svg, { getState, onTap, onMove, onHover }) {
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
    const { job, ortho, anchor } = getState();
    return snap(job, ground(at), tolerance(at), { from: anchor, ortho: ortho || at.shift, moving: press?.moving?.id ?? null });
  };

  function drawOverlay() {
    const { tool, anchor } = getState();
    const from = press?.moving ?? anchor;
    if (!hover || (tool === "select") || (tool === "move" && !press?.moving)) { render(overlay, ""); onHover(null); return; }
    const spot = target(hover);
    const [x, y] = toScreen(view, width, height, spot);
    const [x0, y0] = from ? toScreen(view, width, height, from) : [];
    render(overlay, html`${from ? html`<line class="rep-rubber" x1="${x0}" y1="${y0}" x2="${x}" y2="${y}"/>` : ""}
      <circle class="rep-cursor" cx="${x}" cy="${y}" r="${spot.kind === "free" ? 3 : 7}"/>`);
    onHover(spot, from);
  }

  function draw() {
    frame = 0;
    if (!width || !view) return;
    const { job, base, table, selection } = getState();
    render(scene, drawScene({ job, base, table, selection, view, width, height }));
    drawOverlay();
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw); };

  function fit() {
    if (!width) return;
    view = fitView(getState().job.points, width, height);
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
    const { tool, job } = getState();
    press = { ...at, view, dragged: false, moving: tool === "move" ? pointNear(job, ground(at), tolerance(at)) : null };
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
      const { job } = getState();
      onMove(done.moving.id, snap(job, ground(at), tolerance(at), { moving: done.moving.id }));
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

  return { redraw, fit, zoom };
}
