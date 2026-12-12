// Projects live in this browser (IndexedDB) and travel as one .printmaking file.
// Photos are kept as their original bytes; a saved layer points at them by asset id.
import { DEFAULT_LOOK, PAPER_IN, type PhotoLayer, type Settings, type Sheet } from "../film/types";

export interface Project {
  id: string;
  name: string;
  updated: number;
  thumb: string | null; // data URL
  settings: Settings;
  sheet: Sheet; // layers' src and maskSrc hold asset ids when saved, object URLs when open
}
export type ProjectInfo = Pick<Project, "id" | "name" | "updated" | "thumb">;

/* ---------- photos in use: URL on screen <-> original bytes ---------- */

const byUrl = new Map<string, { id: string; blob: Blob }>();

export function urlFor(blob: Blob, id: string = crypto.randomUUID()) {
  const url = URL.createObjectURL(blob);
  byUrl.set(url, { id, blob });
  return url;
}

async function assetOf(url: string) {
  let a = byUrl.get(url);
  if (!a) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not read ${url}`);
    a = { id: crypto.randomUUID(), blob: await res.blob() };
    byUrl.set(url, a);
  }
  return a;
}

/** Swaps the layers' URLs for asset ids and collects the photos behind them. */
async function pack(p: Project) {
  const assets = new Map<string, Blob>();
  const keep = async (url: string) => {
    const a = await assetOf(url);
    assets.set(a.id, a.blob);
    return a.id;
  };
  const layers: PhotoLayer[] = [];
  for (const l of p.sheet.layers) {
    layers.push({ ...l, src: await keep(l.src), maskSrc: l.maskSrc && (await keep(l.maskSrc)) });
  }
  return { doc: { ...p, sheet: { ...p.sheet, layers } } as Project, assets };
}

function unpack(doc: Project, assets: Map<string, Blob>): Project {
  const urls = new Map<string, string>();
  const open = (id: string) => {
    const blob = assets.get(id);
    if (!blob) throw new Error("A photo is missing from this project.");
    if (!urls.has(id)) urls.set(id, urlFor(blob, id));
    return urls.get(id)!;
  };
  return {
    ...doc,
    sheet: { ...doc.sheet, layers: doc.sheet.layers.map((l) => ({ ...l, src: open(l.src), maskSrc: l.maskSrc && open(l.maskSrc) })) },
  };
}

/* ---------- this browser ---------- */

const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => {
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const finished = (t: IDBTransaction) => new Promise<void>((ok, no) => {
  t.oncomplete = () => ok();
  t.onabort = t.onerror = () => no(t.error);
});

let opening: Promise<IDBDatabase> | null = null;
function db() {
  opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("printmaking", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("projects", { keyPath: "id" });
      r.result.createObjectStore("assets"); // key: [project id, asset id]
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  opening.catch(() => (opening = null));
  return opening;
}

const assetsOf = (id: string) => IDBKeyRange.bound([id], [id, []]);

interface Stored { type: string; bytes: ArrayBuffer }
const toBlob = (s: Stored | Blob) => (s instanceof Blob ? s : new Blob([s.bytes], { type: s.type }));

let queue: Promise<unknown> = Promise.resolve();

/** Saves in order, writing only photos that are new and dropping ones no longer used. */
export function saveProject(p: Project): Promise<void> {
  const run = async () => {
    const { doc, assets } = await pack(p);
    const d = await db();
    const have = new Set((await done(d.transaction("assets").objectStore("assets").getAllKeys(assetsOf(p.id)))).map((k) => (k as string[])[1]));
    // Bytes rather than Blobs, which Safari can refuse to store. Read first: a transaction closes while waiting.
    const fresh: [string, Stored][] = [];
    for (const [id, blob] of assets) if (!have.has(id)) fresh.push([id, { type: blob.type, bytes: await blob.arrayBuffer() }]);
    const t = d.transaction(["projects", "assets"], "readwrite");
    const end = finished(t);
    const store = t.objectStore("assets");
    for (const [id, blob] of fresh) store.put(blob, [p.id, id]);
    for (const id of have) if (!assets.has(id)) store.delete([p.id, id]);
    t.objectStore("projects").put(doc);
    await end;
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

export async function loadProject(id: string): Promise<Project | null> {
  await queue; // a save from the page we just left may still be running
  const t = (await db()).transaction(["projects", "assets"]);
  const store = t.objectStore("assets");
  const [doc, keys, blobs] = await Promise.all([
    done(t.objectStore("projects").get(id) as IDBRequest<Project | undefined>),
    done(store.getAllKeys(assetsOf(id))),
    done(store.getAll(assetsOf(id)) as IDBRequest<(Stored | Blob)[]>),
  ]);
  return doc ? unpack(doc, new Map(keys.map((k, i) => [(k as string[])[1], toBlob(blobs[i])]))) : null;
}

export async function listProjects(): Promise<ProjectInfo[]> {
  await queue;
  const all = await done((await db()).transaction("projects").objectStore("projects").getAll() as IDBRequest<Project[]>);
  return all.sort((a, b) => b.updated - a.updated).map(({ id, name, updated, thumb }) => ({ id, name, updated, thumb }));
}

export async function deleteProject(id: string) {
  await queue;
  const t = (await db()).transaction(["projects", "assets"], "readwrite");
  t.objectStore("projects").delete(id);
  t.objectStore("assets").delete(assetsOf(id));
  await finished(t);
}

/* ---------- one file: "PRNTMK01", header length, JSON header, then the photos back to back ---------- */

const MAGIC = "PRNTMK01";
interface Header { project: Project; assets: { id: string; type: string; size: number }[] }

export async function toFile(p: Project): Promise<Blob> {
  const { doc, assets } = await pack(p);
  const header: Header = { project: doc, assets: [...assets].map(([id, b]) => ({ id, type: b.type, size: b.size })) };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const len = new DataView(new ArrayBuffer(4));
  len.setUint32(0, json.length);
  return new Blob([MAGIC, len.buffer, json, ...assets.values()], { type: "application/octet-stream" });
}

/** Opens a project file as a new project, so it never overwrites one already here. */
export async function fromFile(file: Blob): Promise<Project> {
  const bad = () => new Error("This isn't a Printmaking file, or it is damaged.");
  const start = MAGIC.length + 4;
  if ((await file.slice(0, MAGIC.length).text()) !== MAGIC || file.size < start) throw bad();
  const len = new DataView(await file.slice(MAGIC.length, start).arrayBuffer()).getUint32(0);
  let head: Header;
  try {
    head = JSON.parse(await file.slice(start, start + len).text());
  } catch {
    throw bad();
  }
  const { project, assets: list } = head;
  if (!Array.isArray(project?.sheet?.layers) || !Array.isArray(list) || !((project.settings?.paper ?? "") in PAPER_IN)) throw bad();

  const assets = new Map<string, Blob>();
  let at = start + len;
  for (const a of list) {
    if (!Number.isInteger(a.size) || a.size < 0 || at + a.size > file.size || !/^image\//.test(a.type)) throw bad();
    // Copy the bytes out, so the photos outlive the file being moved or deleted.
    assets.set(a.id, new Blob([await file.slice(at, at + a.size).arrayBuffer()], { type: a.type }));
    at += a.size;
  }
  const layers = project.sheet.layers.map((l) => {
    if (![l.x, l.y, l.width, l.height, l.rotation].every(Number.isFinite)) throw bad();
    return { ...l, look: { ...DEFAULT_LOOK, ...l.look } };
  });
  return unpack({
    ...project, id: crypto.randomUUID(), name: String(project.name),
    thumb: /^data:image\/png;base64,/.test(String(project.thumb)) ? project.thumb : null, updated: Date.now(), sheet: { ...project.sheet, layers },
  }, assets);
}
