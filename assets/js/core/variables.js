/*
 * Variables: results saved by one tool to be used in another. Format in docs/project-format.md.
 * First half: pure rules (what fits where, conversions), tested in tests/variables.test.mjs.
 * Second half: the store. JARVIS keeps them; this browser keeps the last copy to use it without JARVIS.
 * The interface lives in variables-ui.js; tools only declare what they give and what they take.
 */
import { DATUMS, centralMeridian, geographicToUtm, utmToGeographic, zoneForLongitude } from "./geodesy.js";
import { formatNumber } from "./format.js";
import { HubError, hubJson } from "./hub.js";
import { FRAME_NAMES, routeFor } from "./inegi.js";

/* ---------- Describing ---------- */

export const HEIGHT_NAMES = { orthometric: "elevación sobre el nivel del mar", ellipsoidal: "altura elipsoidal" };
const TYPE_NAMES = { points: "puntos", number: "un número", figure: "una figura", sheet: "una carta", surface: "una superficie" };
const DIGITS = { m: 3, km: 3, "m²": 2, ha: 4 };

export function systemText(system) {
  if (!system) return "Sin sistema de coordenadas";
  if (system.kind === "local") return "Coordenadas locales";
  const datum = DATUMS[system.datum]?.name ?? "datum desconocido";
  return system.kind === "utm" ? `UTM zona ${system.zone} · ${datum}` : `Latitud y longitud · ${datum}`;
}

export const valueText = ({ value, unit }) => `${formatNumber(value, DIGITS[unit] ?? 6, unit === "m" ? 3 : 0)}${unit ? ` ${unit}` : ""}`;

/** Una línea: «40 puntos · UTM zona 13 · ITRF2008», «1,432.500 m · elevación…». */
export function describe({ type, system, data }) {
  if (type === "points") return `${data.points.length} ${data.points.length === 1 ? "punto" : "puntos"} · ${systemText(system)}`;
  if (type === "number") return [valueText(data), HEIGHT_NAMES[data.quantity] ?? data.about].filter(Boolean).join(" · ");
  return [data.about, system && systemText(system)].filter(Boolean).join(" · ") || TYPE_NAMES[type] || type;
}

/** Ids que siguen siendo los mismos al volver a calcular: el nombre, y un número si se repite. */
export function withIds(points) {
  const seen = new Map();
  return points.map(point => {
    const count = (seen.get(point.name) ?? 0) + 1;
    seen.set(point.name, count);
    return { id: count === 1 ? point.name : `${point.name}#${count}`, ...point };
  });
}

/** Huella del cálculo: los mismos datos y parámetros dan la misma (cyrb53; no es para seguridad). */
export function fingerprint(value) {
  const text = JSON.stringify(value);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * La variable como lista de puntos, si el campo los acepta: los vértices de una figura
 * o los puntos medidos de una superficie. Si no aplica, la devuelve igual.
 */
export function asList(variable, { types }) {
  const { type, data } = variable;
  if (types.includes(type) || !(type === "figure" || type === "surface") || !types.some(item => item === "points" || item === "number")) return variable;
  const points = type === "figure" ? data.points
    : withIds(data.job.points.map(({ name, n, e, z }) => ({ name, n, e, heights: [{ value: z, type: "orthometric", reference: "Altimetría" }], source: { method: "unknown" } })));
  return { ...variable, type: "points", data: { ...data, points } };
}

/* ---------- What fits where ---------- */

const no = reason => ({ ok: false, reason });
const MAX_OFFSET = 3.5; // grados al meridiano central: hasta ahí la conversión pierde menos de 1 mm

/** Posición de un punto en latitud y longitud, con su mismo datum. */
export const position = ({ lat, lon, n, e }, system) => (system.kind === "geographic" ? { latitude: lat, longitude: lon }
  : utmToGeographic(e, n, system.zone, ellipsoidOf(system)));
const ellipsoidOf = system => ({ ellipsoid: DATUMS[system.datum].ellipsoid });

/** INEGI solo publica cómo pasar entre NAD27, ITRF92 e ITRF2008. */
const canTransform = (from, to) => from in FRAME_NAMES && to in FRAME_NAMES;

/** El sistema con que entra a un trabajo vacío: el suyo, salvo que el campo pida UTM u otro datum. */
function ownSystem(system, points, { kind, datums }) {
  if (system.kind === "local") return system;
  const datum = !datums || datums.includes(system.datum) ? system.datum : datums.find(item => canTransform(system.datum, item)) ?? system.datum;
  return system.kind === "geographic" && kind === "utm" ? { kind: "utm", zone: zoneForLongitude(points[0].lon), datum } : { ...system, datum };
}

/** Alturas del tipo pedido, una por punto; null si falta en alguno. */
export function heightsOf(points, types) {
  const values = points.map(point => point.heights?.find(({ type }) => types.includes(type))?.value);
  return values.every(Number.isFinite) ? values : null;
}
/** ¿Trae alturas sin tipo? Entonces se pregunta una vez cuál es. */
const untyped = points => points.some(({ heights }) => heights?.length && heights.every(({ type }) => !type));

/** Una lista con elevaciones también sirve donde va una altura: entra su promedio. */
function fitsMean({ data }, need) {
  const wanted = need.quantities.map(item => HEIGHT_NAMES[item]).join(" o ");
  const values = heightsOf(data.points, need.quantities);
  if (values) return { ok: true, value: values.reduce((sum, value) => sum + value, 0) / values.length, note: values.length > 1 ? `Es el promedio de ${values.length} puntos.` : "" };
  return untyped(data.points) ? { ok: true, askHeight: true, note: "" } : no(`Los puntos no traen ${wanted}.`);
}

/**
 * ¿Sirve esta variable para este campo? Devuelve { ok, reason } o { ok, note, system }.
 * need = {
 *   types        ["points"], ["number"]…
 *   quantities   para números: ["orthometric", …]
 *   system       el del trabajo; null si está vacío y toma el de la variable
 *   kind         "utm" si un trabajo vacío no admite latitud y longitud
 *   zones        zonas UTM que admite; sin ella, todas
 *   local        false si no admite coordenadas locales
 *   datums       datums que admite; sin ella, todos
 *   heights      "orthometric" si cada punto necesita elevación
 *   replaceOnly  motivo por el que no se puede agregar a lo que hay, solo reemplazar
 *   single       solo cabe un punto
 * }
 * transform: { from, to } si antes hay que pasar por INEGI. askHeight: primero hay que preguntar el tipo de Z.
 */
export function fits(variable, need) {
  const { type, system, data } = asList(variable, need);
  if (type === "points" && !need.types.includes("points") && need.types.includes("number") && data.points?.length) return fitsMean({ data }, need);
  if (!need.types.includes(type)) return no(`Aquí van ${need.types.map(item => TYPE_NAMES[item]).join(" o ")}; esta es ${type === "points" ? "una lista de puntos" : TYPE_NAMES[type] ?? "de otro tipo"}.`);
  if (type === "number") {
    if (need.quantities.includes(data.quantity)) return { ok: true, value: data.value, note: "" };
    return no(data.quantity ? `Aquí va ${need.quantities.map(item => HEIGHT_NAMES[item] ?? item).join(" o ")}; esta es ${HEIGHT_NAMES[data.quantity] ?? data.about ?? "otra medida"}.` : "No dice qué tipo de altura es.");
  }
  if (type !== "points") return { ok: true, note: "", system };
  if (!data.points?.length) return no("La lista no tiene puntos.");
  if (!system) return no("No dice en qué coordenadas está.");
  if (system.kind !== "local" && !DATUMS[system.datum]) return no("No se sabe en qué datum está.");
  const target = need.system ?? ownSystem(system, data.points, need);
  if ((system.kind === "local") !== (target.kind === "local")) {
    return no(system.kind === "local" ? `Está en coordenadas locales y el trabajo en ${systemText(target)}.` : `Está en ${systemText(system)} y el trabajo en coordenadas locales.`);
  }
  if (target.kind === "local") {
    if (need.local === false) return no("Está en coordenadas locales; aquí hace falta saber su zona y datum.");
    return { ok: true, system: target, note: need.system ? "Comprueba que sean las mismas coordenadas locales." : "" };
  }
  const [own, other] = [DATUMS[system.datum].name, DATUMS[target.datum].name];
  if (need.datums && !need.datums.includes(target.datum)) return no(`Aquí no se puede usar ${other}.`);
  if (system.datum !== target.datum && !canTransform(system.datum, target.datum)) return no(`Está en ${own} y el trabajo en ${other}: INEGI no publica cómo pasar de uno a otro.`);
  if (target.kind === "utm" && need.zones && !need.zones.includes(target.zone)) return no(`La zona UTM ${target.zone} no está disponible aquí.`);
  const asks = untyped(data.points) && (Boolean(need.heights) || (system.datum !== target.datum && routeFor({ source_frame: system.datum, target_frame: target.datum }).includes("TRANITRF")));
  if (need.heights && !asks && !heightsOf(data.points, [need.heights])) {
    const ellipsoidal = heightsOf(data.points, ["ellipsoidal"]);
    return no(ellipsoidal ? `Trae altura elipsoidal y aquí va ${HEIGHT_NAMES[need.heights]}. Pásala antes por Elevaciones CEM.` : `Hay puntos sin ${HEIGHT_NAMES[need.heights]}.`);
  }
  const extra = asks && { askHeight: true };
  const same = system.kind === target.kind && system.zone === target.zone;
  if (!same && target.kind === "utm" && data.points.some(point => Math.abs(position(point, system).longitude - centralMeridian(target.zone)) > MAX_OFFSET)) {
    return no(`Hay puntos lejos de la zona ${target.zone}: al convertirlos se perdería precisión.`);
  }
  if (system.datum !== target.datum) {
    return { ok: true, system: target, transform: { from: system.datum, to: target.datum }, note: `Se transforma de ${own} a ${other} con INEGI; para eso se le mandan las coordenadas.`, ...extra };
  }
  return { ok: true, system: target, note: same ? "" : `Se convierte a ${systemText(target)}.`, ...extra };
}

/** Los puntos en otro sistema con el mismo datum. Cada uno recuerda de dónde salió (`from`). */
export function pointsFor({ id, revision, system, data }, target) {
  return data.points.map(point => {
    const { lat, lon, n, e, ...rest } = point;
    const origin = system.kind === "geographic" ? { lat, lon } : { n, e };
    let spot = origin;
    if (system.kind !== "local" && (system.kind !== target.kind || system.zone !== target.zone)) {
      const { latitude, longitude } = position(point, system);
      if (target.kind === "geographic") spot = { lat: latitude, lon: longitude };
      else {
        const utm = geographicToUtm(latitude, longitude, target.zone, ellipsoidOf(target));
        spot = { n: utm.northing, e: utm.easting };
      }
    }
    return { ...rest, ...spot, from: { variable: id, point: point.id, revision, ...origin } };
  });
}

/**
 * ¿Ya se había transformado esta versión? Busca un resultado ligado que traiga todos los puntos pedidos.
 * Devuelve { variable, points } con los puntos en el orden pedido, o null.
 */
export function findTransformed({ id, revision, data }, { zone, datum }, variables) {
  for (const item of variables) {
    if (item.deleted || item.original || item.type !== "points" || item.origin?.from !== id || item.origin.revision !== revision) continue;
    if (item.system.kind !== "utm" || item.system.zone !== zone || item.system.datum !== datum) continue;
    const byId = new Map(item.data.points.map(point => [point.id, point]));
    if (data.points.every(point => byId.has(point.id))) return { variable: item, points: data.points.map(point => byId.get(point.id)) };
  }
  return null;
}

const AXES = ["n", "e", "lat", "lon"];
/**
 * Puntos o valores de un trabajo cuya variable cambió después de usarla.
 * used: [{ key, name, from }], con from = { variable, point, …coordenadas } o { variable, value }.
 */
export function changedSince(used, find) {
  return used.flatMap(({ key, name, from }) => {
    const found = from && find(from.variable);
    const variable = found && asList(found, { types: ["points", "number"] });
    if (!variable || variable.deleted) return []; // borrada: lo usado conserva su valor
    if (!from.point) {
      const value = variable.type === "number" ? variable.data.value : heightsOf(variable.data.points, ["orthometric"])?.reduce((sum, item, _, all) => sum + item / all.length, 0);
      return Number.isFinite(value) && value !== from.value ? [{ key, name, variable, value }] : [];
    }
    const point = variable.data.points?.find(item => item.id === from.point);
    if (!point) return [];
    const z = "z" in from ? heightsOf([point], ["orthometric"])?.[0] ?? from.z : undefined;
    return AXES.some(axis => point[axis] !== from[axis]) || z !== from.z ? [{ key, name, variable, point }] : [];
  });
}

/* ---------- Store ---------- */

const ACTIVE_PROJECT_KEY = "shparro.activeFieldProject"; // la misma de Notas de campo
const channel = globalThis.BroadcastChannel ? new BroadcastChannel("shparro.variables") : null;
channel?.unref?.(); // en las pruebas, que no detenga la salida de Node
const listeners = new Set();
const empty = () => ({ cambio: 0, variables: [], projects: [], live: false, asOf: null });
let state = empty();
let ready = null;
let syncing = null;

export const variablesState = () => state;
export const findVariable = id => state.variables.find(item => item.id === id) ?? null;
export const isRecent = variable => Boolean(variable.expires);
export const projectName = id => state.projects.find(project => project.id === id)?.nombre ?? null;
/** El proyecto activo, solo si JARVIS lo conoce. */
export function activeProject() {
  let id = null;
  try { id = localStorage.getItem(ACTIVE_PROJECT_KEY); } catch { /* storage blocked */ }
  return projectName(id) ? id : null;
}

/** listener() corre cada vez que algo cambia, también en otra pestaña o herramienta. */
export function onVariables(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const announce = () => listeners.forEach(listener => listener());

// En IndexedDB y no en localStorage: ahí vive el borrador de Replanteo y no debe quedarse sin lugar.
function copyStore(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("shparro-variables", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("copy");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction("copy", mode);
      const request = run(transaction.objectStore("copy"));
      transaction.oncomplete = () => { open.result.close(); resolve(request.result); };
      transaction.onabort = () => { open.result.close(); reject(transaction.error); };
    };
  });
}

async function readCopy() {
  const copy = await copyStore("readonly", store => store.get("state")).catch(() => null);
  if (copy && copy.cambio >= state.cambio) state = { ...state, ...copy };
}

function writeCopy() {
  const { cambio, variables, projects, asOf } = state;
  return copyStore("readwrite", store => store.put({ cambio, variables, projects, asOf }, "state")).catch(error => console.warn(error));
}

/** JARVIS no contestó (o no está): se sigue con la copia. Un rechazo suyo sí es un error. */
export const isOffline = error => !(error instanceof HubError) || [404, 405, 502, 503, 504].includes(error.status);

const request = (path, options = {}) => hubJson(path, { cache: "no-store", signal: AbortSignal.timeout(15000), ...options });

/** Pone al día la copia. Nunca falla: sin JARVIS, `live` queda en false. */
export function syncVariables() {
  syncing ||= (async () => {
    ready ||= readCopy();
    await ready;
    try {
      const [news, projects] = await Promise.all([request(`/variables?desde=${state.cambio}`), request("/campo/proyectos")]);
      const changed = new Map(news.variables.map(item => [item.id, item]));
      const alive = new Set(news.ids);
      const before = JSON.stringify([state.live, state.projects]);
      const gone = state.variables.some(item => !alive.has(item.id));
      state = {
        cambio: news.cambio, live: true, asOf: Date.now(),
        projects: projects.map(({ id, nombre }) => ({ id, nombre })),
        variables: [...state.variables.filter(item => alive.has(item.id) && !changed.has(item.id)), ...changed.values()]
      };
      await writeCopy();
      if (changed.size || gone) channel?.postMessage("changed"); // las demás ventanas; cada una avisa una vez y para
      if (changed.size || gone || before !== JSON.stringify([state.live, state.projects])) announce();
    } catch (error) {
      if (!isOffline(error)) console.warn(error);
      const was = state.live;
      state = { ...state, live: false };
      if (was) announce();
    }
    return state;
  })().finally(() => { syncing = null; });
  return syncing;
}

/** Un cambio en JARVIS. Espera a tener la copia al día. */
async function send(method, path, body) {
  let result;
  try {
    result = await request(`/variables${path}`, { method, ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  } catch (error) {
    await syncVariables(); // para ver qué cambió, o que ya no está
    throw error;
  }
  await syncing;
  await syncVariables();
  return result;
}

/** Nombre del equipo, para saber de dónde salió cada una. */
export function deviceName(agent = navigator.userAgent, touch = navigator.maxTouchPoints > 1) {
  if (/iPhone/.test(agent)) return "iPhone";
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && touch)) return "iPad";
  if (/Android/.test(agent)) return /Mobile/.test(agent) ? "teléfono Android" : "tablet";
  return /Windows/.test(agent) ? "PC con Windows" : /Linux/.test(agent) ? "laptop con Linux" : "otro equipo";
}

const body = draft => ({ schema: 1, geometry: null, ...draft, device: deviceName() });
export const createVariable = (draft, { name, project = null }) => send("POST", "", { ...body(draft), name, project, keep: true });
export const changeVariable = (variable, changes) => send("PATCH", `/${variable.id}`, { revision: variable.revision, ...changes });
/** Actualiza una guardada con un resultado nuevo de la herramienta. */
export const replaceVariable = (variable, { type, name, key, ...draft }) => changeVariable(variable, { ...body(draft), keep: true });
export const trashVariable = variable => send("DELETE", `/${variable.id}`);
export const restoreVariable = variable => send("POST", `/${variable.id}/recuperar`);
export const emptyTrash = () => send("DELETE", "/papelera");

/** Marca que ya se usó: una Reciente deja de vencer. Sin JARVIS no importa: el trabajo ya tiene el valor. */
export const markUsed = variable => (isRecent(variable) ? send("POST", `/${variable.id}/usar`).catch(() => {}) : Promise.resolve());

/**
 * Anota un resultado en Recientes. Nunca falla ni detiene a la herramienta: sin JARVIS no se anota.
 * draft = { type, name, system, data, origin: { tool, params } }
 */
export async function recordResult(draft) {
  try {
    return await send("POST", "", { ...body(draft), key: fingerprint([draft.type, draft.system, draft.data, draft.origin]) });
  } catch (error) {
    if (!isOffline(error)) console.warn(error);
    return null;
  }
}

channel?.addEventListener("message", () => syncVariables());
