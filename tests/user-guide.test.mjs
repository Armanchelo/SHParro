// El chat de JARVIS contesta con docs/user-guide.md: cada herramienta debe tener su sección.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("la guía de uso tiene una sección por herramienta", () => {
  const sections = [...read("docs/user-guide.md").matchAll(/^## (.+?)\r?$/gm)].map(match => match[1]);
  assert.deepEqual(sections.sort(), JSON.parse(read("tools.json")).map(tool => tool.id).sort());
});
