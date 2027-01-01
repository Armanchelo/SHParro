/*
 * Variables: results saved by one tool to be used in another. Format in docs/project-format.md.
 * First half: pure rules (what fits where, conversions), tested in tests/variables.test.mjs.
 * Second half: the store. JARVIS keeps them; this browser keeps the last copy to use it without JARVIS.
 * The interface lives in variables-ui.js; tools only declare what they give and what they take.
 */
import { DATUMS, centralMeridian, geographicToUtm, utmToGeographic, zoneForLongitude } from "./geodesy.js";
import { formatNumber } from "./format.js";
import { HubError, hubJson } from "./hub.js";

/* ---------- Describing ---------- */

export const HEIGHT_NAMES = { orthometric: "elevación sobre el nivel del mar", ellipsoidal: "altura elipsoidal" };
const TYPE_NAMES = { points: "puntos", number: "un número", figure: "una figura", station: "una estación RGNA", sheet: "una carta", surface: "una superficie" };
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

/* ---------- What fits where ---------- */

const no = reason => ({ ok: false, reason });
const MAX_OFFSET = 3.5; // grados al meridiano central: hasta ahí la conversión pierde menos de 1 mm

/** Posición de un punto en latitud y longitud, con su mismo datum. */
const position = ({ lat, lon, n, e }, system) => (system.kind === "geographic" ? { latitude: lat, longitude: lon }
  : utmToGeographic(e, n, system.zone, ellipsoidOf(system)));
const ellipsoidOf = system => ({ ellipsoid: DATUMS[system.datum].ellipsoid });

/** El sistema con que entra a un trabajo vacío: el suyo, o la zona de sus puntos si el campo pide UTM. */
function ownSystem(system, points, need) {
  if (system.kind !== "geographic" || need.kind !== "utm") return system;
  return { kind: "utm", zone: zoneForLongitude(points[0].lon), datum: system.datum };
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
 * }
 */
export function fits({ type, system, data }, need) {
  if (!need.types.includes(type)) return no(`Aquí van ${need.types.map(item => TYPE_NAMES[item]).join(" o ")}; esta es ${type === "points" ? "una lista de puntos" : TYPE_NAMES[type] ?? "de otro tipo"}.`);
  if (type === "number") {
    if (need.quantities.includes(data.quantity)) return { ok: true, note: "" };
    return no(data.quantity ? `Aquí va ${need.quantities.map(item => HEIGHT_NAMES[item] ?? item).join(" o ")}; esta es ${HEIGHT_NAMES[data.quantity] ?? data.about ?? "otra medida"}.` : "No dice qué tipo de altura es.");
  }
  if (type !== "points") return { ok: true, note: "", system };
  if (!data.points?.length) return no("La lista no tiene puntos.");
  if (system.kind !== "local" && !DATUMS[system.datum]) return no("No se sabe en qué datum está.");
  const target = need.system ?? ownSystem(system, data.points, need);
  if ((system.kind === "local") !== (target.kind === "local")) {
    return no(system.kind === "local" ? `Está en coordenadas locales y el trabajo en ${systemText(target)}.` : `Está en ${systemText(system)} y el trabajo en coordenadas locales.`);
  }
  if (target.kind === "local") {
    if (need.local === false) return no("Está en coordenadas locales; aquí hace falta una zona UTM.");
    return { ok: true, system: target, note: need.system ? "Comprueba que sean las mismas coordenadas locales." : "" };
  }
  if (need.datums && !need.datums.includes(target.datum)) return no(`Aquí no se puede usar ${DATUMS[target.datum].name}.`);
  if (system.datum !== target.datum) return no(`Está en ${DATUMS[system.datum].name} y el trabajo en ${DATUMS[target.datum].name}. Transfórmala primero con TRAN-ALL.`);
  if (target.kind === "utm" && need.zones && !need.zones.includes(target.zone)) return no(`La zona UTM ${target.zone} no está disponible aquí.`);
  const same = system.kind === target.kind && system.zone === target.zone;
  if (!same && target.kind === "utm" && data.points.some(point => Math.abs(position(point, system).longitude - centralMeridian(target.zone)) > MAX_OFFSET)) {
    return no(`Hay puntos lejos de la zona ${target.zone}: al convertirlos se perdería precisión.`);
  }
  return { ok: true, system: target, note: same ? "" : `Se convierte a ${systemText(target)}.` };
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

/** Un cambio en JARVIS. Espera a tener la copia al día y avisa a las demás ventanas. */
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
  channel?.postMessage("changed");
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
