// Freehand strokes as SVG: a plain pen, plus brushes that lay ornament along the line.
import { leaf, svgDoc } from "./patterns";

export type PenBrush = "pen" | "dots" | "leaves" | "lace";
/** vertical and horizontal name the mirror line; a number is a kaleidoscope with that many mirrored wedges. */
export type Symmetry = "off" | "vertical" | "horizontal" | "4" | "6" | "8" | "12";
export interface Pen { brush: PenBrush; color: "#000" | "#fff"; size: number; symmetry: Symmetry } // size in points
export type Point = [number, number];
export interface PenStroke extends Pen { points: Point[] }

const f = (n: number) => +n.toFixed(2);

/** Points evenly spaced along the line, each with the direction it is heading. */
function walk(points: Point[], gap: number) {
  const out: { x: number; y: number; a: number }[] = [];
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    for (; left <= len; left += gap) out.push({ x: x0 + Math.cos(a) * left, y: y0 + Math.sin(a) * left, a });
    left -= len;
  }
  return out.length ? out : [{ x: points[0][0], y: points[0][1], a: 0 }];
}

const line = (p: Point[]) => {
  if (p.length < 3) return `M${p.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}${p.length === 1 ? "h.01" : ""}`;
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${f(p[i][0])} ${f(p[i][1])} ${f((p[i][0] + p[i + 1][0]) / 2)} ${f((p[i][1] + p[i + 1][1]) / 2)}`;
  return `${d}L${f(p[p.length - 1][0])} ${f(p[p.length - 1][1])}`;
};
const put = (s: { x: number; y: number; a: number }, body: string, spin = 0) =>
  `<g transform="translate(${f(s.x)} ${f(s.y)})rotate(${f(((s.a + spin) * 180) / Math.PI)})">${body}</g>`;

function one({ brush, color, size: z, points }: PenStroke) {
  const pen = (w: number) => `fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"`;
  if (brush === "pen") return `<path d="${line(points)}" ${pen(z)}/>`;
  if (brush === "dots") return walk(points, z * 1.7).map((s, i) => `<circle cx="${f(s.x)}" cy="${f(s.y)}" r="${f(z * (i % 2 ? 0.28 : 0.55))}" fill="${color}"/>`).join("");
  if (brush === "leaves") {
    return `<path d="${line(points)}" ${pen(z * 0.22)}/>`
      + walk(points, z * 1.15).map((s, i) => put(s, `<path d="${leaf(z * 2, z * 0.62)}" fill="${color}"/>`, i % 2 ? 0.8 : -0.8)).join("");
  }
  return `<path d="${line(points)}" ${pen(z * 0.2)}/>`
    + walk(points, z * 1.9).map((s) => put(s, `<path d="M${f(-z * 0.95)} 0A${f(z * 0.95)} ${f(z * 0.95)} 0 0 1 ${f(z * 0.95)} 0" ${pen(z * 0.2)}/><circle cy="${f(-z * 0.42)}" r="${f(z * 0.2)}" fill="${color}"/><circle cy="${f(-z * 1.25)}" r="${f(z * 0.13)}" fill="${color}"/>`)).join("");
}

/** One stroke with its reflections and turns around the middle of the sheet. */
export function strokeSvg(s: PenStroke, w: number, h: number) {
  const body = one(s), cx = w / 2, cy = h / 2;
  if (s.symmetry === "off") return body;
  if (s.symmetry === "horizontal") return `${body}<g transform="translate(0 ${f(h)})scale(1 -1)">${body}</g>`;
  const both = `${body}<g transform="translate(${f(w)} 0)scale(-1 1)">${body}</g>`;
  if (s.symmetry === "vertical" || !Number(s.symmetry)) return both;
  const n = Number(s.symmetry);
  return Array.from({ length: n }, (_, i) => `<g transform="rotate(${f((i * 360) / n)} ${f(cx)} ${f(cy)})">${both}</g>`).join("");
}

export const drawingSvg = (strokes: PenStroke[], w: number, h: number, pixels?: number) =>
  svgDoc(w, h, strokes.map((s) => strokeSvg(s, w, h)).join(""), pixels);
