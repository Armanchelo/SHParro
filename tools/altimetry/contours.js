/*
 * Curvas de nivel: corta cada triángulo en cada nivel y une los tramos por el lado que comparten,
 * no por cercanía: en una guarnición hay curvas distintas a milímetros.
 */
export const INDEX_EVERY = 5; // una maestra cada cinco
export const MAX_LEVELS = 1000;

/** Une tramos [a, b] de claves en cadenas de claves. Las cerradas repiten la primera al final. */
export function chain(segments) {
  const links = new Map();
  const seen = new Set();
  for (const [a, b] of segments) {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (a === b || seen.has(key)) continue;
    seen.add(key);
    for (const [from, to] of [[a, b], [b, a]]) links.has(from) ? links.get(from).add(to) : links.set(from, new Set([to]));
  }
  const walk = start => {
    const path = [start];
    for (let at = start, next; ([next] = links.get(at)), next !== undefined; at = next) {
      links.get(at).delete(next);
      links.get(next).delete(at);
      path.push(next);
    }
    return path;
  };
  const chains = [];
  for (const [node, others] of links) if (others.size % 2) chains.push(walk(node)); // abiertas, desde un extremo
  for (const [node, others] of links) while (others.size) chains.push(walk(node));
  return chains.filter(path => path.length > 1);
}

/**
 * → [{ level, index, closed, points: [{ e, n }] }], index = maestra. null si saldrían más de MAX_LEVELS niveles.
 * Un vértice justo en el nivel cuenta como arriba: así cada triángulo da un tramo o ninguno, también los planos.
 */
export function traceContours({ vertices, triangles }, interval) {
  const levelAt = k => Number((k * interval).toFixed(6)); // 0.1 * 3 debe dar 0.3
  const byLevel = new Map();
  const heights = triangles.flat().map(i => vertices[i].z);
  const span = heights.reduce(([low, high], z) => [Math.min(low, z), Math.max(high, z)], [Infinity, -Infinity]);
  if ((span[1] - span[0]) / interval > MAX_LEVELS) return null;

  for (const corners of triangles) {
    const zs = corners.map(i => vertices[i].z);
    const low = Math.min(...zs), high = Math.max(...zs);
    for (let k = Math.floor(low / interval) - 1; levelAt(k) <= high; k++) {
      const level = levelAt(k);
      if (level <= low) continue; // los tres arriba
      const cut = [0, 1, 2].map(i => [corners[i], corners[(i + 1) % 3]]).filter(([a, b]) => vertices[a].z >= level !== vertices[b].z >= level)
        .map(([a, b]) => {
          const [under, over] = vertices[a].z < level ? [a, b] : [b, a];
          return vertices[over].z === level ? `${over}` : `${under}_${over}`;
        });
      byLevel.has(k) ? byLevel.get(k).push(cut) : byLevel.set(k, [cut]);
    }
  }

  return [...byLevel].sort(([a], [b]) => a - b).flatMap(([k, segments]) => {
    const level = levelAt(k);
    const place = key => {
      const [a, b = a] = key.split("_").map(i => vertices[i]);
      const t = a === b ? 0 : (level - a.z) / (b.z - a.z);
      return { e: a.e + t * (b.e - a.e), n: a.n + t * (b.n - a.n) };
    };
    return chain(segments).map(keys => {
      const closed = keys[0] === keys.at(-1);
      return { level, index: k % INDEX_EVERY === 0, closed, points: (closed ? keys.slice(0, -1) : keys).map(place) };
    });
  });
}
