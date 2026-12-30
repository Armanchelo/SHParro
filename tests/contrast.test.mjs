// Contraste WCAG AA de los tokens del tema oscuro (assets/css/tokens.css).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../assets/css/tokens.css", import.meta.url), "utf8");
const dark = css.slice(css.indexOf(':root[data-theme="dark"] {'));
const token = Object.fromEntries([...dark.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map(match => [match[1], match[2]]));

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const SURFACES = ["bg", "bg-subtle", "surface", "surface-2", "surface-3"];
// [color, fondos, mínimo]: 4.5 en texto; 3 en bordes de control, foco y líneas de gráfica.
const PAIRS = [
  ["text", SURFACES, 4.5], ["text-2", SURFACES, 4.5], ["text-3", SURFACES, 4.5],
  ["accent-text", [...SURFACES, "accent-soft"], 4.5],
  ["text-on-accent", ["accent", "accent-hover"], 4.5],
  ["success", ["bg", "surface", "success-soft"], 4.5],
  ["warning", ["bg", "surface", "warning-soft"], 4.5],
  ["danger", ["bg", "surface", "danger-soft"], 4.5],
  ["surface", ["danger"], 4.5],
  ["border-strong", ["bg", "surface"], 3], ["accent", ["bg", "surface"], 3], ["focus", SURFACES, 3], ["contour", ["bg", "surface"], 3]
];

test("los tokens cumplen contraste AA", () => {
  const failures = [];
  for (const [color, backgrounds, minimum] of PAIRS) for (const background of backgrounds) {
    assert.ok(token[color] && token[background], `falta --${color} o --${background}`);
    const [high, low] = [luminance(token[color]), luminance(token[background])].sort((a, b) => b - a);
    const ratio = (high + 0.05) / (low + 0.05);
    if (ratio < minimum) failures.push(`--${color} sobre --${background}: ${ratio.toFixed(2)} < ${minimum}`);
  }
  assert.deepEqual(failures, []);
});
