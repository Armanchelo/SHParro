// El chat de JARVIS contesta con docs/user-guide.md: cada herramienta debe tener su sección.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("la guía de uso tiene una sección por herramienta", () => {
  const sections = [...read("docs/user-guide.md").matchAll(/^## (.+?)\r?$/gm)].map(match => match[1]);
  assert.deepEqual(sections.sort(), JSON.parse(read("tools.json")).map(tool => tool.id).sort());
});

// JARVIS reads the ArMAPS catalog with this same expression (api/tools.py) to turn layers on from the chat.
test("JARVIS puede leer el catálogo de capas de ArMAPS", async () => {
  const { CATALOG } = await import("../tools/armaps/layers.js");
  const layers = CATALOG.flatMap(source => source.groups.flatMap(group => group.layers.map(({ id, title }) => [id, title])));
  const seen = [...read("tools/armaps/layers.js").matchAll(/\bid: "([^"]+)",\s*title: "([^"]+)"/g)].map(match => match.slice(1));
  assert.deepEqual(seen, layers);
  assert.ok(layers.every(([id]) => !id.includes(",")));
});
