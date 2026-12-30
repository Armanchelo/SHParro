/*
 * Sugiere líneas de quiebre uniendo pares arriba/abajo. No supone cómo se levantó: el orden de los puntos no cuenta.
 * La guarnición vecina suele estar más cerca que el siguiente punto de la misma, así que la cercanía sola cruzaría la calle.
 * Las pistas son hacia dónde cae el de abajo (promediado: un par suelto engaña) y la dirección que más se repite alrededor.
 * Ante la duda no une: una línea cortada se continúa a mano; una mal unida hay que borrarla.
 */
import { distance } from "./survey.js";

const NEAR = 8; // pares vecinos que opinan sobre la dirección
const REACH = 24; // pares vecinos con los que se intenta unir
const DEG = Math.PI / 180;
const FAMILY = 35 * DEG; // lo que puede errar el promedio de las caídas
const SPREAD = 3 * DEG; // qué tan parecidos deben ser dos tramos para contar como la misma dirección
const SIDEWAYS = 14; // cuánto más cuesta un metro de lado que uno a lo largo
const MAX_STRAY = 25 * DEG;
// shortcut: separación máxima relativa a los demás tramos; pedirla al usuario si un levantamiento la mezcla demasiado.
const MAX_GAP = 2;

const turn = angle => angle - Math.PI * Math.round(angle / Math.PI); // diferencia entre direcciones sin sentido, ±90°
const side = (a, b, c) => (b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e);
export const linkKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

const crosses = ([a, b], [c, d]) => a !== c && a !== d && b !== c && b !== d
  && side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Los REACH vecinos más cercanos, buscando hacia los dos lados en este hasta que ya no pueda haber otro más cerca. */
function nearest(nodes, i) {
  const node = nodes[i], found = [];
  const reach = other => {
    if (!other || (found.length === REACH && Math.abs(other.e - node.e) > found[REACH - 1].gap)) return false;
    const gap = distance(node, other);
    if (gap > 0 && (found.length < REACH || gap < found[REACH - 1].gap)) {
      let k = found.length;
      while (k && found[k - 1].gap > gap) k--;
      found.splice(k, 0, { other, gap, angle: Math.atan2(other.n - node.n, other.e - node.e) });
      found.length = Math.min(found.length, REACH);
    }
    return true;
  };
  for (let k = 1, left = true, right = true; left || right; k++) {
    left &&= reach(nodes[i - k]);
    right &&= reach(nodes[i + k]);
  }
  return found;
}

/** El par y sus vecinos, con más peso los cercanos: en una esquina, los de enfrente apuntan a otro lado. */
function around(node) {
  const near = node.near.slice(0, NEAR), scale = near[Math.min(2, near.length - 1)]?.gap;
  return [{ ...node, weight: 1 }, ...near.map(({ other, gap }) => ({ ...other, weight: 1 / (1 + (gap / scale) ** 2) }))];
}

/** Listas de ids de arriba, en orden, que podrían ser guarniciones y aún no están dibujadas ni descartadas. */
export function suggestLines(job) {
  const byId = new Map(job.points.map(point => [point.id, point]));
  const excluded = new Set(job.excluded), dismissed = new Set(job.dismissed);
  const nodes = job.pairs.filter(pair => !pair.some(id => excluded.has(id))).map(([top, bottom]) => {
    const { id, e, n } = byId.get(top), low = byId.get(bottom);
    return { id, e, n, fall: Math.atan2(low.n - n, low.e - e) };
  }).sort((a, b) => a.e - b.e || a.n - b.n); // por posición, para que el orden del archivo no decida empates
  if (nodes.length < 2) return [];

  nodes.forEach((node, i) => { node.near = nearest(nodes, i); });
  // Dirección de la guarnición en cada par: primero la perpendicular a las caídas, luego la que más se repite cerca de ella.
  for (const node of nodes) {
    let x = 0, y = 0;
    for (const { fall, weight } of around(node)) { x += weight * Math.cos(2 * fall); y += weight * Math.sin(2 * fall); }
    node.course = Math.atan2(y, x) / 2 + Math.PI / 2;
  }
  const refined = nodes.map(node => {
    const angles = around(node).flatMap(({ near, weight }) => near.slice(0, NEAR * 2).map(({ angle }) => ({ angle: turn(angle - node.course), weight })))
      .filter(({ angle }) => Math.abs(angle) < FAMILY);
    let best = 0, votes = 0;
    for (const { angle } of angles) {
      const total = angles.reduce((sum, { angle: other, weight }) => sum + weight * Math.exp(-(((other - angle) / SPREAD) ** 2)), 0);
      if (total > votes + 1e-9) { votes = total; best = angle; }
    }
    return node.course + best;
  });
  nodes.forEach((node, i) => { node.course = refined[i]; });

  // Lo ya dibujado ocupa su lugar: un punto a media línea no admite más tramos.
  const degree = new Map(), drawn = [];
  for (const { points } of job.lines) {
    points.slice(1).forEach((id, i) => {
      drawn.push([byId.get(points[i]), byId.get(id)]);
      for (const end of [points[i], id]) degree.set(end, (degree.get(end) ?? 0) + 1);
    });
  }
  const isDrawn = new Set(drawn.map(([a, b]) => linkKey(a.id, b.id)));

  // El mejor vecino hacia adelante y hacia atrás de cada par; se unen solo si se eligen mutuamente.
  const ahead = (node, angle) => Math.cos(angle - node.course) > 0;
  for (const node of nodes) {
    node.best = [null, null];
    for (const { other, gap, angle } of node.near) {
      const stray = Math.max(Math.abs(turn(angle - node.course)), Math.abs(turn(angle - other.course)));
      if (stray > MAX_STRAY) continue;
      const sameSide = Math.sin(node.fall - angle) * Math.sin(other.fall - angle); // negativo: caen a lados contrarios
      const cost = gap * (1 + SIDEWAYS * Math.sin(stray)) * (1 + Math.max(0, -sameSide) / 2);
      const slot = Number(ahead(node, angle));
      if (!node.best[slot] || cost < node.best[slot].cost) node.best[slot] = { other, cost, gap };
    }
  }
  let links = nodes.flatMap(node => node.best.filter(Boolean)
    .filter(({ other }) => node.id < other.id && other.best.some(back => back?.other === node))
    .map(({ other, gap }) => ({ ends: [node, other], gap })));
  const gaps = links.map(({ gap }) => gap).sort((a, b) => a - b);
  const longest = MAX_GAP * gaps[Math.floor(gaps.length * 0.75)];
  links = links.filter(({ gap }) => gap <= longest);
  // Donde se cruzan dos uniones posibles suele haber un cruce de calles: basta que un extremo proponga la otra para no unir.
  const possible = nodes.flatMap(node => node.best.filter(best => best && best.gap <= longest).map(({ other }) => [node, other]));
  links = links.filter(link => !possible.some(other => crosses(link.ends, other)))
    .filter(({ ends }) => !drawn.some(other => crosses(ends, other)))
    .filter(({ ends: [a, b] }) => !isDrawn.has(linkKey(a.id, b.id)) && !dismissed.has(linkKey(a.id, b.id))
      && (degree.get(a.id) ?? 0) < 2 && (degree.get(b.id) ?? 0) < 2);

  const next = new Map(nodes.map(({ id }) => [id, []]));
  for (const { ends: [a, b] } of links) { next.get(a.id).push(b.id); next.get(b.id).push(a.id); }
  const seen = new Set(), chains = [];
  const walk = start => {
    const chain = [start];
    seen.add(start);
    for (let id = start; (id = next.get(id).find(other => !seen.has(other))) !== undefined;) { seen.add(id); chain.push(id); }
    return chain;
  };
  for (const { id } of nodes) if (next.get(id).length === 1 && !seen.has(id)) chains.push(walk(id));
  for (const { id } of nodes) if (next.get(id).length === 2 && !seen.has(id)) { const loop = walk(id); chains.push([...loop, loop[0]]); }
  return chains;
}
