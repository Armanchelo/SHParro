/*
 * Storage for field notes, with two modes:
 *
 * - "server": SHParro runs inside JARVIS. Projects, notes and photos live in the JARVIS API
 *   (/api/campo/...), so every device sees the same data. A note saved without connection is
 *   kept in IndexedDB marked `pendingSync` and uploaded by sync() when the connection returns.
 *   Once a device has used this mode it keeps it: opened without connection, it shows the last
 *   list of projects and the pending notes.
 *   Notes created before this mode existed (local only, no flag) can be moved with migrateLocal().
 * - "local": SHParro runs on its own. Everything stays in this browser's IndexedDB.
 *
 * Notes use the same shape in both modes:
 *   { id, projectId, title, description, category, createdAt, pending, remote,
 *     images: [{ id, name, location, file?, previewUrl, originalUrl?, remote }] }
 *   previewUrl is the thumbnail for photos on the server; originalUrl is the full photo.
 */
import * as db from "./db.js";
import { hubAvailable, hubJson, hubFetch, hubUrl } from "../../assets/js/core/hub.js";

/** No connection (TypeError), no answer in time, or Caddy running without the API (502 to 504). */
export const isOfflineError = error => error instanceof TypeError || error?.name === "TimeoutError" || [502, 503, 504].includes(error?.status);

/** Last project list seen in JARVIS. It exists only on devices that have used the server mode. */
const PROJECTS_KEY = "shparro.fieldProjects";
function savedProjects() {
  try { return JSON.parse(localStorage.getItem(PROJECTS_KEY)); } catch { return null; }
}
function rememberProjects(projects) {
  try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); } catch { /* storage blocked */ }
}

/** GET that does not hang when JARVIS is off but Tailscale is on. */
const readJson = (path, wait = 8000) => hubJson(path, { signal: AbortSignal.timeout(wait) });
const checkHub = () => readJson("/salud", 4000);

const THUMBNAIL_SIZE = 480;
const photoPath = id => `/campo/imagenes/${encodeURIComponent(id)}`;
const remotePhoto = id => ({ previewUrl: hubUrl(`${photoPath(id)}/miniatura`), originalUrl: hubUrl(photoPath(id)), remote: true });

async function uploadThumbnail(id, photo) {
  const url = URL.createObjectURL(photo);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, THUMBNAIL_SIZE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; // JPEG has no transparency
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const body = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.8));
    await hubFetch(`${photoPath(id)}/miniatura`, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Creates the thumbnail of a photo uploaded before thumbnails existed. Resolves the URL to show. */
export async function repairThumbnail(id) {
  const { previewUrl, originalUrl } = remotePhoto(id);
  try {
    await uploadThumbnail(id, await (await hubFetch(photoPath(id))).blob());
    return previewUrl;
  } catch (error) {
    console.warn(error);
    return originalUrl;
  }
}

/** IndexedDB record → note. Images without blob are already on the server. */
function hydrate(record) {
  return {
    ...record,
    pending: Boolean(record.pendingSync),
    remote: false,
    images: record.images.map(image => image.blob
      ? { ...image, file: image.blob, previewUrl: URL.createObjectURL(image.blob), remote: false }
      : { ...image, ...remotePhoto(image.id) })
  };
}

/** note → IndexedDB record. */
function serialize(note, extra = {}) {
  return {
    id: note.id,
    projectId: note.projectId,
    title: note.title,
    description: note.description,
    category: note.category,
    createdAt: note.createdAt,
    images: note.images.map(image => ({
      id: image.id,
      name: image.name,
      location: image.location || null,
      ...(image.remote ? {} : { blob: image.blob || image.file })
    })),
    ...extra
  };
}

const fromServerProject = row => ({ id: row.id, name: row.nombre, createdAt: row.creado, updatedAt: row.actualizado });

const fromServerNote = row => ({
  id: row.id,
  projectId: row.proyecto_id,
  title: row.titulo,
  description: row.descripcion,
  category: row.categoria,
  createdAt: row.creado,
  pending: false,
  remote: true,
  images: row.imagenes.map(image => ({ id: image.id, name: image.nombre, location: image.ubicacion, ...remotePhoto(image.id) }))
});

const toServerNote = note => ({
  proyecto_id: note.projectId,
  titulo: note.title,
  descripcion: note.description || "",
  categoria: note.category,
  creado: note.createdAt,
  imagenes: note.images.map(image => ({ id: image.id, nombre: image.name, ubicacion: image.location || null }))
});

function localStore(persistent) {
  return {
    mode: "local",
    persistent,
    listProjects: () => db.getProjects(),
    saveProject: project => db.saveProject(project),
    deleteProject: id => db.deleteProjectRecords(id),
    async listNotes(projectId) {
      return (await db.getProjectNotes(projectId)).map(hydrate);
    },
    async saveNote(note) {
      await db.saveNoteRecord(serialize(note));
      return { pending: false };
    },
    deleteNote: note => db.deleteNoteRecord(note.id),
    sync: async () => ({ uploaded: 0, remaining: 0 }),
    localNotesCount: async () => 0,
    migrateLocal: async () => 0
  };
}

function serverStore(localReady, offline) {
  const json = { "Content-Type": "application/json" };

  async function upload(note) {
    for (const image of note.images) {
      if (image.remote) continue;
      const blob = image.blob || image.file;
      await hubFetch(photoPath(image.id), {
        method: "PUT",
        headers: { "Content-Type": blob.type || "image/jpeg" },
        body: blob
      });
      image.remote = true;
      // The note does not depend on the thumbnail: if it fails, repairThumbnail() creates it later.
      await uploadThumbnail(image.id, blob).catch(error => console.warn(error));
    }
    await hubJson(`/campo/notas/${encodeURIComponent(note.id)}`, { method: "PUT", headers: json, body: JSON.stringify(toServerNote(note)) });
    if (localReady) await db.deleteNoteRecord(note.id);
    note.pending = false;
    note.remote = true;
  }

  async function localRecords(filter) {
    if (!localReady) return [];
    return (await db.getAllNotes()).filter(filter);
  }

  return {
    mode: "server",
    persistent: true,
    /** True while JARVIS does not answer: only pending notes are listed. sync() checks again. */
    offline,
    async listProjects() {
      const saved = savedProjects();
      if (this.offline && saved?.length) return saved;
      try {
        const projects = (await readJson("/campo/proyectos")).map(fromServerProject);
        rememberProjects(projects);
        return projects;
      } catch (error) {
        if (!isOfflineError(error) || !saved?.length) throw error;
        this.offline = true;
        return saved;
      }
    },
    async saveProject(project) {
      await hubJson(`/campo/proyectos/${encodeURIComponent(project.id)}`, {
        method: "PUT", headers: json, body: JSON.stringify({ nombre: project.name, creado: project.createdAt })
      });
      const saved = savedProjects() || [];
      rememberProjects(saved.some(item => item.id === project.id) ? saved.map(item => item.id === project.id ? project : item) : [...saved, project]);
    },
    async deleteProject(id) {
      await hubFetch(`/campo/proyectos/${encodeURIComponent(id)}`, { method: "DELETE" });
      rememberProjects((savedProjects() || []).filter(item => item.id !== id));
      for (const record of await localRecords(record => record.projectId === id)) await db.deleteNoteRecord(record.id);
    },
    async listNotes(projectId) {
      let remote = [];
      if (!this.offline) try {
        remote = (await readJson(`/campo/proyectos/${encodeURIComponent(projectId)}/notas`)).map(fromServerNote);
      } catch (error) {
        if (!isOfflineError(error)) throw error;
        this.offline = true;
      }
      const pending = (await localRecords(record => record.pendingSync && record.projectId === projectId)).map(hydrate);
      const byId = new Map(remote.map(note => [note.id, note]));
      pending.forEach(note => byId.set(note.id, { ...note, remote: byId.has(note.id) }));
      return [...byId.values()];
    },
    /** Uploads the note; without connection it is kept on the device as pending. */
    async saveNote(note) {
      try {
        await checkHub(); // fail soon: a photo upload has no time limit
        await upload(note);
        return { pending: false };
      } catch (error) {
        if (!isOfflineError(error) || !localReady) throw error;
        await db.saveNoteRecord(serialize(note, { pendingSync: true }));
        note.pending = true;
        return { pending: true };
      }
    },
    async deleteNote(note) {
      try {
        await hubFetch(`/campo/notas/${encodeURIComponent(note.id)}`, { method: "DELETE" });
      } catch (error) {
        // A note that only exists on this device (never uploaded) can be deleted offline.
        const onlyLocal = error.status === 404 || (isOfflineError(error) && note.pending && !note.remote);
        if (!onlyLocal) throw error;
      }
      if (localReady) await db.deleteNoteRecord(note.id);
    },
    /** Uploads notes saved without connection. */
    async sync() {
      const pending = await localRecords(record => record.pendingSync);
      let uploaded = 0;
      try {
        await checkHub();
        this.offline = false;
      } catch (error) {
        this.offline = true;
        return { uploaded, remaining: pending.length };
      }
      for (const record of pending) {
        try {
          await upload(hydrate(record));
          uploaded += 1;
        } catch (error) {
          if (isOfflineError(error)) break;
        }
      }
      return { uploaded, remaining: pending.length - uploaded };
    },
    /** Notes created on this device before JARVIS stored them (no pendingSync flag). */
    async localNotesCount() {
      return (await localRecords(record => !record.pendingSync)).length;
    },
    /** Copies those local notes, with their projects and photos, to JARVIS. */
    async migrateLocal() {
      const notes = await localRecords(record => !record.pendingSync);
      const projects = new Map((await db.getProjects()).map(project => [project.id, project]));
      const remoteProjects = new Set((await hubJson("/campo/proyectos")).map(row => row.id));
      let moved = 0;
      for (const record of notes) {
        const project = projects.get(record.projectId) || { id: record.projectId, name: "Proyecto de campo", createdAt: record.createdAt };
        if (!remoteProjects.has(project.id)) {
          await this.saveProject(project);
          remoteProjects.add(project.id);
        }
        await upload(hydrate(record));
        moved += 1;
      }
      for (const project of projects.values()) {
        if (!(await db.getProjectNotes(project.id)).length) await db.deleteProjectRecords(project.id);
      }
      return moved;
    }
  };
}

export async function createStore() {
  let localReady = false;
  try {
    await db.openDatabase();
    localReady = true;
  } catch (error) {
    console.warn(error);
  }
  // Without connection a JARVIS device must not fall into local mode: its notes would never upload by themselves.
  const hub = await hubAvailable();
  return hub || savedProjects() ? serverStore(localReady, !hub) : localStore(localReady);
}
