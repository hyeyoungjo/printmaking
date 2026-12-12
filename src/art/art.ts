import { drawingSvg, type PenStroke } from "./drawing";
import { patternSvg, type PatternSpec } from "./patterns";

/** What a layer is drawn from, when it isn't a photo. w and h are in points. */
export type Art = { w: number; h: number; fill: boolean } & (
  // fill: covers the whole sheet, until moved by hand
  | { type: "pattern"; spec: PatternSpec }
  | { type: "drawing"; strokes: PenStroke[] }
);

const PIXELS = 7200; // only a ceiling: the SVG is drawn at whatever size is needed, up to 600 dpi on Letter

export const artBlob = (a: Art) =>
  new Blob([a.type === "pattern" ? patternSvg(a.spec, a.w, a.h, PIXELS) : drawingSvg(a.strokes, a.w, a.h, PIXELS)], { type: "image/svg+xml" });

/** Equal when the picture would be. */
export const sameArt = (a: Art | undefined, b: Art) =>
  !!a && a.w === b.w && a.h === b.h && (a.type === "pattern" ? b.type === "pattern" && a.spec === b.spec : b.type === "drawing" && a.strokes === b.strokes);

/** Fits art to a new sheet. A drawing keeps its size and stays centered; a pattern is drawn anew. */
export function refill(a: Art, w: number, h: number): Art {
  if (a.type === "pattern") return { ...a, w, h };
  const dx = (w - a.w) / 2, dy = (h - a.h) / 2;
  return { ...a, w, h, strokes: a.strokes.map((s) => ({ ...s, points: s.points.map(([x, y]) => [x + dx, y + dy]) })) };
}
