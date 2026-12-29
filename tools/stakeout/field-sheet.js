/* Hoja de campo para imprimir: datos de la base, croquis y tabla con casilla de marcado. */
import { html } from "../../assets/js/core/dom.js";
import { fixed, formatNumber } from "../../assets/js/core/format.js";
import { baseTable, systemLabel } from "./job.js";
import { formatAngle } from "./radiation.js";
import { fitView } from "../../assets/js/core/plan.js";
import { drawScene } from "./scene.js";

const WIDTH = 760, HEIGHT = 330;
const meters = value => formatNumber(value, 3, 3);
const coordinates = ({ n, e }) => `N ${meters(n)}   E ${meters(e)}`;

export const distanceLabel = ground => (ground ? "Distancias de terreno" : "Distancias de coordenadas");

/** Factores como pares [etiqueta, valor]; los usan la pantalla y la hoja. */
export const factorList = ({ k, F, C, radius, height }) => [
  ["Escala k", fixed(k, 7)], ["Altura F", fixed(F, 7)], ["Combinado C", fixed(C, 7)],
  ["Altura de la obra", `${formatNumber(height, 1)} m`], ["Radio R", `${formatNumber(radius, 0)} m`]
];

/** Una hoja por base completa. indexes: posiciones en job.bases. */
export function fieldSheets(job, indexes) {
  return indexes.map(index => {
    const base = job.bases[index];
    const table = baseTable(job, base);
    if (!table) return "";
    const { station, reference, factors, ground, rows } = table;
    const points = [station, ...rows.map(({ point }) => point)];
    const beyond = rows.some(row => row.beyondReference);
    return html`<article class="rep-sheet">
      <header class="rep-sheet__header">
        <div><h1>${job.name || "Replanteo"}</h1><p>Radiación desde ${station.name}${job.bases.length > 1 ? ` · base ${index + 1} de ${job.bases.length}` : ""}</p></div>
        <p>${new Date().toLocaleDateString("es-MX", { dateStyle: "long" })}<br>${systemLabel(job)}</p>
      </header>
      <dl class="rep-sheet__base">
        <div><dt>Estación</dt><dd><strong>${station.name}</strong> ${coordinates(station)}</dd></div>
        <div><dt>Referencia</dt><dd><strong>${reference.name}</strong> ${coordinates(reference)}</dd></div>
        <div><dt>Ver la referencia en</dt><dd><strong>${formatAngle(rows[0].angle)}</strong> ${base.useAzimuth ? "(azimut)" : ""} a ${meters(rows[0].distance)} m</dd></div>
        <div><dt>Distancias</dt><dd><strong>${distanceLabel(ground)}</strong>${ground ? " · la estación no debe tener otro factor de escala" : ""}</dd></div>
      </dl>
      ${factors ? html`<p class="rep-sheet__factors">${ground ? "Factores aplicados (terreno = coordenadas / C): " : "Factores, sin aplicar: "}${factorList(factors).map(([label, value]) => `${label} ${value}`).join(" · ")}</p>` : ""}
      <svg class="rep-sheet__sketch" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Croquis de la base y sus puntos">${drawScene({
        job, base, table, width: WIDTH, height: HEIGHT, view: fitView(points, WIDTH, HEIGHT), all: false
      })}</svg>
      ${beyond ? html`<p class="rep-sheet__note">* Más lejos que la referencia: ahí crece el error de orientación.</p>` : ""}
      <table class="rep-sheet__table">
        <thead><tr><th>Marcado</th><th>Punto</th><th>Ángulo der.</th><th>Distancia</th><th>Cinta al anterior</th><th>Norte</th><th>Este</th></tr></thead>
        <tbody>${rows.map(row => html`<tr>
          <td>${row.isReference ? "Ref." : html`<span class="rep-sheet__box"></span>`}</td>
          <td>${row.point.name}${row.point.measured ? " (campo)" : ""}</td>
          <td>${row.angle === null ? "—" : formatAngle(row.angle)}</td>
          <td><strong>${meters(row.distance)}</strong>${row.beyondReference ? " *" : ""}</td>
          <td>${row.tape === null ? "" : meters(row.tape)}</td>
          <td>${meters(row.point.n)}</td><td>${meters(row.point.e)}</td></tr>`)}</tbody>
      </table>
    </article>`;
  });
}
