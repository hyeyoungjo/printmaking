// The film designed in the image editor, as the studio needs it: one negative, one positive.
import { renderSheet } from "../film/render";
import { paperPt } from "../film/grid";
import type { PhotoLayer } from "../film/types";
import { fromFile, listProjects, loadProject, type Project } from "../projects/store";

export interface Films {
  id?: string; // when it is a project saved in this browser
  name: string;
  aspect: number; // width / height
  film: HTMLCanvasElement; // exactly what the editor would export: negative or positive is the designer's choice
  plates: HTMLCanvasElement[]; // one film for each colour of a screen print: one, or two
}

async function find(id?: string): Promise<Project & { saved?: boolean }> {
  if (id) {
    const p = await loadProject(id).catch(() => null);
    if (p?.sheet.layers.length) return { ...p, saved: true };
  }
  const recent = (await listProjects().catch(() => [])).sort((a, b) => b.updated - a.updated);
  for (const r of recent) {
    const p = await loadProject(r.id).catch(() => null);
    if (p?.sheet.layers.length) return { ...p, saved: true };
  }
  return fromFile(await (await fetch(`${import.meta.env.BASE_URL}samples/example.printmaking`)).blob());
}

export async function loadFilms(id?: string): Promise<Films> {
  const p = await find(id);
  const [sheetW, sheetH] = paperPt(p.settings.paper, p.sheet.orientation);
  const background = p.settings.background === "white" ? "#fff" : "#000";
  const extras = { mirror: false, strip: false, marks: false };
  // The mesh map can't hold dots finer than about 20 to the inch, so finer halftones are drawn at 20.
  const layers: PhotoLayer[] = p.sheet.layers.map((l) => (l.look.tones.tone === "halftone" && l.look.tones.halftone.lpi > 20
    ? { ...l, look: { ...l.look, tones: { ...l.look.tones, halftone: { ...l.look.tones.halftone, lpi: 20 } } } } : l));
  // For trying two colours without making a project for it: `?two` prints the front layer in a second colour,
  // or, when there is one layer only, the same picture the other way round.
  if (import.meta.env.DEV && location.search.includes("two") && !layers.some((l) => l.ink === 2)) {
    if (layers.length > 1) layers[layers.length - 1] = { ...layers[layers.length - 1], ink: 2 };
    else if (layers.length) { const l = layers[0]; layers.unshift({ ...l, id: l.id + "-2", ink: 2, flipX: !l.flipX }); }
  }
  const film = await renderSheet({ layers, background, sheetW, sheetH, extras }, 96);
  const two = layers.some((l) => l.ink === 2) && layers.some((l) => (l.ink ?? 1) === 1);
  const plates = two ? await Promise.all([1, 2].map((n) => renderSheet({ layers: layers.filter((l) => (l.ink ?? 1) === n), background, sheetW, sheetH, extras }, 96))) : [film];
  return { id: p.saved ? p.id : undefined, name: p.name, aspect: sheetW / sheetH, film, plates };
}

/** The film as a see-through sheet: ink where the picture is dark, nothing where it is clear. */
export function inkOnClear(film: HTMLCanvasElement) {
  const c = document.createElement("canvas");
  c.width = film.width;
  c.height = film.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(film, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    px[i + 3] = 255 - px[i + 1];
    px[i] = px[i + 1] = px[i + 2] = 14;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}
