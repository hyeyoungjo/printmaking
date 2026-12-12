// The film designed in the image editor, as the studio needs it: one negative, one positive.
import { renderSheet } from "../film/render";
import { paperPt } from "../film/grid";
import type { PhotoLayer } from "../film/types";
import { fromFile, listProjects, loadProject, type Project } from "../projects/store";

export interface Films {
  id?: string; // when it is a project saved in this browser
  name: string;
  aspect: number; // width / height
  negative: HTMLCanvasElement; // for cyanotype
  positive: HTMLCanvasElement; // for screen print: black and clear only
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
  // Photos are turned to what each process needs; patterns and drawings stay as they were designed.
  const as = (negative: boolean): PhotoLayer[] => p.sheet.layers.map((l) => (l.art ? l : {
    ...l, negative,
    look: { ...l.look, saturation: 0, tones: negative ? { ...l.look.tones, tone: "continuous" } : coarse(l.look.tones) },
  }));
  // A screen can't hold gray, and this one's mesh is coarse: big dots, as on a poster.
  const coarse = (t: PhotoLayer["look"]["tones"]): PhotoLayer["look"]["tones"] => (t.tone === "threshold" ? t : { ...t, tone: "halftone", halftone: { ...t.halftone, lpi: Math.min(t.halftone.lpi, 13) } });
  const draw = (layers: PhotoLayer[]) => renderSheet({ layers, background, sheetW, sheetH, extras }, 96);
  return { id: p.saved ? p.id : undefined, name: p.name, aspect: sheetW / sheetH, negative: await draw(as(true)), positive: await draw(as(false)) };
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
