// La copia sin conexión (sw.js): lista completa y qué contesta cuando el servidor falla.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const SCOPE = "https://x/shparro/";

function load({ saved = {}, network = async () => new Response("red") } = {}) {
  const store = new Map(Object.entries(saved).map(([path, response]) => [SCOPE + path, response]));
  const cache = {
    match: async url => store.get(url)?.clone(),
    put: async (url, response) => { store.set(url, response); },
    addAll: async requests => { cache.renewed = requests.length; }
  };
  const listeners = {};
  const self = { registration: { scope: SCOPE }, addEventListener: (type, listener) => { listeners[type] = listener; } };
  // setTimeout inmediato: la espera por el servidor vence al instante.
  const context = vm.createContext({ self, URL, Set, Map, Date, Promise, Error, console, Request: class { constructor(url) { this.url = url; } },
    caches: { open: async () => cache }, fetch: network, setTimeout: (run, _ms, value) => setTimeout(run, 20, value), clearTimeout });
  vm.runInContext(`${read("sw.js")};self.files = FILES;`, context);
  const ask = async (path, options = {}) => {
    let reply;
    const waits = [];
    listeners.fetch({ request: { url: new URL(path, SCOPE).href, method: "GET", headers: new Headers(), ...options }, respondWith: value => { reply = value; }, waitUntil: value => waits.push(value) });
    const response = await reply;
    await Promise.all(waits);
    return response;
  };
  return { files: [...self.files], ask, cache, store };
}

test("la copia incluye todo lo que usan la shell y las herramientas sin conexión", () => {
  const list = folder => readdirSync(new URL(folder, root), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.endsWith(".md"))
    .map(entry => `${entry.parentPath.replaceAll("\\", "/")}/${entry.name}`.replaceAll("//", "/"))
    .map(path => path.slice(path.lastIndexOf(`/${folder}`) + 1).replace(/^(tools\/[^/]+\/)index\.html$/, "$1"));
  const offline = JSON.parse(read("tools.json")).filter(tool => tool.offline).map(tool => `tools/${tool.id}/`);
  assert.deepEqual(load().files.sort(), ["./", "tools.json", ...["assets/", ...offline].flatMap(list)].sort());
});

test("con servidor contesta la red, y un archivo cambiado renueva toda la copia", async () => {
  const etag = value => ({ headers: { etag: value } });
  const same = load({ saved: { "tools.json": new Response("copia", etag("a")) }, network: async () => new Response("red", etag("a")) });
  assert.equal(await (await same.ask("tools.json?x=1")).text(), "red");
  assert.equal(same.cache.renewed, undefined);
  const changed = load({ saved: { "tools.json": new Response("copia", etag("a")) }, network: async () => new Response("red", etag("b")) });
  assert.equal(await (await changed.ask("tools.json")).text(), "red");
  assert.equal(changed.cache.renewed, changed.files.length);
});

test("sin red, con el servidor colgado o con error 502 contesta la copia, y no vuelve a esperar", async () => {
  for (const failure of [async () => { throw new TypeError("sin red"); }, () => new Promise(() => {}), async () => new Response("", { status: 502 })]) {
    let requests = 0;
    const { ask } = load({ saved: { "tools.json": new Response("copia"), "": new Response("inicio") }, network: () => { requests += 1; return failure(); } });
    assert.equal(await (await ask("tools.json")).text(), "copia");
    assert.equal(await (await ask("./")).text(), "inicio");
    assert.equal(requests, 1);
  }
});

test("no toca la API, otros sitios ni lo que no es GET", async () => {
  const { ask } = load();
  assert.equal(await ask("https://x/api/salud"), undefined);
  assert.equal(await ask("https://otro/shparro/"), undefined);
  assert.equal(await ask("tools.json", { method: "POST" }), undefined);
});
