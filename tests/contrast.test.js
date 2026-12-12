// WCAG AA contrast of the design tokens, in both themes (assets/css/tokens.css).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../assets/css/tokens.css", import.meta.url), "utf8");

function block(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `missing ${selector}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  const vars = {};
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)) vars[name] = value;
  return vars;
}

const light = block(":root");
const dark = { ...light, ...block(':root[data-theme="dark"]') };

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ["bg", "bg-subtle", "surface", "surface-2", "surface-3"];
// [foreground, backgrounds, minimum]
const PAIRS = [
  ["text", SURFACES, 4.5],
  ["text-2", SURFACES, 4.5],
  ["text-3", SURFACES, 4.5],
  ["accent-text", ["bg", "surface", "surface-2", "accent-soft"], 4.5],
  ["text-on-accent", ["accent", "accent-hover"], 4.5],
  ["success", ["surface", "success-soft"], 4.5],
  ["warning", ["surface", "warning-soft"], 4.5],
  ["danger", ["surface", "danger-soft"], 4.5],
  // Non-text: control borders, focus and active marks.
  ["border-strong", ["bg", "surface"], 3],
  ["accent", ["bg", "surface"], 3],
  // Chart status marks and bands.
  ["good", ["bg", "surface"], 3],
  ["fair", ["bg", "surface"], 3],
  ["bad", ["bg", "surface"], 3],
];

for (const [name, theme] of [["claro", light], ["oscuro", dark]]) {
  test(`contraste AA, tema ${name}`, () => {
    const failures = [];
    for (const [fg, bgs, min] of PAIRS) {
      for (const bg of bgs) {
        assert.ok(theme[fg] && theme[bg], `falta --${fg} o --${bg}`);
        const r = ratio(theme[fg], theme[bg]);
        if (r < min) failures.push(`--${fg} sobre --${bg}: ${r.toFixed(2)} < ${min}`);
      }
    }
    assert.deepEqual(failures, []);
  });
}
