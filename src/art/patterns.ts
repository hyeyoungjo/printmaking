// Ornament drawn from formulas: nothing here is traced or sampled from existing artwork.
// Everything is black on transparent, as SVG, so it stays sharp at any print size.

import { strokeSvg, type PenStroke } from "./drawing";

export type PatternKind = "custom" | "mandala" | "stars" | "scales" | "arcs" | "cracks" | "waves" | "seeds" | "vines";
export const PATTERNS: [PatternKind, string][] = [
  ["mandala", "Mandala"], ["stars", "Stars"], ["scales", "Scales"], ["arcs", "Arcs"],
  ["cracks", "Cracks"], ["waves", "Waves"], ["seeds", "Seeds"], ["vines", "Vines"],
];
/** size and weight run 0..1; the same seed always draws the same ornament. */
export interface PatternSpec { kind: PatternKind; size: number; weight: number; seed: number; tile?: Tile }

/** The user's own pattern: one square tile, drawn on or holding a picture, and how it repeats. */
export interface Tile { strokes: PenStroke[]; picture?: { href: string; ratio: number }; layout: "grid" | "brick" | "mirror" }
export const TILE = 100; // a tile's own units
export const EMPTY_TILE: Tile = { strokes: [], layout: "grid" };

type Rng = () => number;
const rng = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const f = (n: number) => +n.toFixed(2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;
const at = (x: number, y: number, r: number, a: number) => `${f(x + r * Math.cos(a))} ${f(y + r * Math.sin(a))}`;

/** A leaf or petal from the origin along +x. */
export const leaf = (len: number, wid: number) =>
  `M0 0C${f(len * 0.3)} ${f(-wid)} ${f(len * 0.7)} ${f(-wid * 0.8)} ${f(len)} 0C${f(len * 0.7)} ${f(wid * 0.8)} ${f(len * 0.3)} ${f(wid)} 0 0Z`;
const turn = (x: number, y: number, a: number, body: string) => `<g transform="translate(${f(x)} ${f(y)})rotate(${f((a * 180) / Math.PI)})">${body}</g>`;
const ring = (n: number, body: (i: number) => string, cx: number, cy: number, from = 0) =>
  Array.from({ length: n }, (_, i) => turn(cx, cy, from + (i / n) * TAU, body(i))).join("");

function mandala(w: number, h: number, p: PatternSpec, r: Rng) {
  const cx = w / 2, cy = h / 2, R = (Math.min(w, h) / 2) * mix(0.35, 0.97, p.size), sw = mix(0.6, 3.2, p.weight) * (R / 250);
  const base = [8, 10, 12][Math.floor(r() * 3)], rings = 6;
  let out = `<circle cx="${cx}" cy="${cy}" r="${f(R)}" fill="#fff" stroke="none"/>`;
  for (let k = 0; k < rings; k++) {
    const outer = R * (1 - k / rings) ** 1.05, deep = outer - R * (1 - (k + 1) / rings) ** 1.05;
    const n = base * (k < 2 ? 2 : 1), half = (outer * Math.PI) / n, from = k % 2 ? Math.PI / n : 0, kind = Math.floor(r() * 4), inner = outer - deep;
    if (kind === 0) {
      out += ring(n, () => `<path d="M${f(inner * 0.8)} 0C${f(inner)} ${f(-half * 1.15)} ${f(outer * 0.93)} ${f(-half)} ${f(outer)} 0C${f(outer * 0.93)} ${f(half)} ${f(inner)} ${f(half * 1.15)} ${f(inner * 0.8)} 0Z" fill="#fff"/><g transform="translate(${f(inner)} 0)"><path d="${leaf(deep * 0.72, half * 0.38)}" fill="#000"/></g>`, cx, cy, from);
    } else if (kind === 1) {
      const c = outer - half * 0.95;
      out += ring(n, () => `<circle cx="${f(c)}" r="${f(half * 0.95)}" fill="#fff"/><circle cx="${f(c)}" r="${f(half * 0.55)}" fill="none"/><circle cx="${f(c)}" r="${f(half * 0.22)}" fill="#000"/>`, cx, cy, from);
    } else if (kind === 2) {
      out += `<circle cx="${cx}" cy="${cy}" r="${f(outer)}" fill="#000"/>` + ring(n, () => `<g transform="translate(${f(inner * 1.02)} 0)"><path d="${leaf(deep * 0.9, half * 0.62)}" fill="#fff"/><path d="M${f(deep * 0.15)} 0H${f(deep * 0.65)}"/></g>`, cx, cy, from);
    } else {
      out += `<circle cx="${cx}" cy="${cy}" r="${f(outer)}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${f(outer - sw * 3)}" fill="none"/>`
        + ring(n * 2, (i) => (i % 2 ? `<circle cx="${f((outer + inner) / 2)}" r="${f(Math.min(half, deep) * 0.2)}" fill="#000"/>` : `<path d="M${f(inner)} 0H${f(outer - sw * 3)}"/>`), cx, cy, from);
    }
    out += `<circle cx="${cx}" cy="${cy}" r="${f(inner)}" fill="#fff"/>`;
  }
  return { sw, body: out };
}

function stars(w: number, h: number, p: PatternSpec, r: Rng) {
  const s = mix(34, 170, p.size), sw = mix(0.7, 5, p.weight) * (s / 80), deep = mix(0.52, 0.74, r()), solid = r() < 0.5, petals = r() < 0.6;
  const star = (R: number, k: number) => `M${Array.from({ length: 16 }, (_, i) => at(0, 0, i % 2 ? R * k : R, (i / 16) * TAU)).join("L")}Z`;
  let one = `<path d="${star(s / 2, deep)}" fill="${solid ? "#000" : "none"}"/>`;
  one += petals ? ring(8, () => `<g transform="translate(${f(s * 0.05)} 0)"><path d="${leaf(s * 0.25, s * 0.06)}" fill="${solid ? "#fff" : "#000"}" stroke="none"/></g>`, 0, 0, TAU / 16)
    : `<path d="${star(s * 0.25, 0.5)}" fill="${solid ? "#fff" : "#000"}" stroke="none"/>`;
  const q = s * 0.145; // the gap between four stars
  const gap = `<path d="M${f(-q)} 0L0 ${f(-q)}L${f(q)} 0L0 ${f(q)}Z" fill="${solid ? "none" : "#000"}"/>`;
  let out = "";
  for (let y = 0; y < h + s; y += s) for (let x = 0; x < w + s; x += s) out += `<g transform="translate(${f(x)} ${f(y)})">${one}</g><g transform="translate(${f(x + s / 2)} ${f(y + s / 2)})">${gap}</g>`;
  return { sw, body: out };
}

function scales(w: number, h: number, p: PatternSpec, r: Rng) {
  const R = mix(16, 95, p.size), sw = mix(0.7, 5, p.weight) * (R / 40), kind = Math.floor(r() * 3);
  let one = `<circle r="${f(R)}" fill="#fff"/>`;
  if (kind === 0) one += [0.75, 0.5, 0.25].map((k) => `<circle r="${f(R * k)}" fill="${k === 0.25 ? "#000" : "none"}"/>`).join("");
  if (kind === 1) one += `<path d="${Array.from({ length: 9 }, (_, i) => `M0 0L${at(0, 0, R, Math.PI + (i + 0.5) * (Math.PI / 9))}`).join("")}" fill="none"/><circle r="${f(R * 0.3)}" fill="#000"/>`;
  if (kind === 2) one += ring(7, () => `<g transform="translate(${f(R * 0.22)} 0)"><path d="${leaf(R * 0.66, R * 0.13)}" fill="#000" stroke="none"/></g>`, 0, 0, Math.PI).replace(/rotate\(([^)]+)\)/g, (_, a) => `rotate(${f(180 + ((Number(a) - 180) / 360) * 180 + 12.9)})`);
  let out = "";
  for (let j = 0; j * R * 0.5 < h + R; j++) for (let x = j % 2 ? R : 0; x < w + R; x += 2 * R) out += `<g transform="translate(${f(x)} ${f(j * R * 0.5)})">${one}</g>`;
  return { sw, body: out };
}

function arcs(w: number, h: number, p: PatternSpec, r: Rng) {
  const s = mix(18, 110, p.size), bands = 1 + Math.floor(r() * 3), sw = (s * mix(0.12, 0.62, p.weight)) / bands;
  let d = "";
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
    const flip = r() < 0.5;
    for (let b = 0; b < bands; b++) {
      const R = (s * (b + 0.5)) / bands;
      const [x1, x2] = flip ? [x, x + s] : [x + s, x], dir = flip ? 1 : -1;
      d += `M${f(x1 + dir * R)} ${f(y)}A${f(R)} ${f(R)} 0 0 ${flip ? 1 : 0} ${f(x1)} ${f(y + R)}`;
      if (R <= s / 2 + 0.01) d += `M${f(x2 - dir * R)} ${f(y + s)}A${f(R)} ${f(R)} 0 0 ${flip ? 1 : 0} ${f(x2)} ${f(y + s - R)}`;
    }
  }
  return { sw, body: `<path d="${d}" fill="none"/>` };
}

function cracks(w: number, h: number, p: PatternSpec, r: Rng) {
  const s = mix(20, 130, p.size), gap = s * mix(0.02, 0.16, p.weight), cols = Math.ceil(w / s) + 4, rows = Math.ceil(h / s) + 4;
  const pts = Array.from({ length: cols * rows }, (_, i) => [((i % cols) - 1.5 + (r() - 0.5) * 0.95) * s, (Math.floor(i / cols) - 1.5 + (r() - 0.5) * 0.95) * s]);
  let d = `M0 0H${w}V${h}H0Z`;
  pts.forEach(([x, y], i) => {
    let cell = [[x - s * 2, y - s * 2], [x + s * 2, y - s * 2], [x + s * 2, y + s * 2], [x - s * 2, y + s * 2]];
    const c = i % cols, v = Math.floor(i / cols);
    for (let b = Math.max(0, v - 2); b <= Math.min(rows - 1, v + 2); b++) for (let a = Math.max(0, c - 2); a <= Math.min(cols - 1, c + 2); a++) {
      const [qx, qy] = pts[b * cols + a], dx = qx - x, dy = qy - y, len = Math.hypot(dx, dy);
      if (!len) continue;
      // Keep the side nearer this point, stopping short of the halfway line by the crack's width.
      const side = ([u, t]: number[]) => ((u - x) * dx + (t - y) * dy) / len - (len / 2 - gap);
      cell = cell.flatMap((m, k) => {
        const n = cell[(k + 1) % cell.length], sm = side(m), sn = side(n), cut = [m[0] + ((n[0] - m[0]) * sm) / (sm - sn), m[1] + ((n[1] - m[1]) * sm) / (sm - sn)];
        return sm <= 0 ? (sn <= 0 ? [m] : [m, cut]) : sn <= 0 ? [cut] : [];
      });
    }
    if (cell.length < 3) return;
    const mid = cell.map((m, k) => { const n = cell[(k + 1) % cell.length]; return [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2]; });
    d += `M${f(mid[0][0])} ${f(mid[0][1])}` + mid.map((_, k) => { const q = cell[(k + 1) % cell.length], m = mid[(k + 1) % mid.length]; return `Q${f(q[0])} ${f(q[1])} ${f(m[0])} ${f(m[1])}`; }).join("") + "Z";
  });
  return { sw: 0, body: `<path d="${d}" fill="#000" fill-rule="evenodd" stroke="none"/>` };
}

function waves(w: number, h: number, p: PatternSpec, r: Rng) {
  const s = mix(9, 60, p.size), A = mix(0.8, 2.6, r()) * s, k = [1, 2, 3].map((m) => [(m * TAU) / (w * mix(0.5, 1.1, r())), r() * TAU, r() * 3 + 1]);
  const bend = (x: number, y: number) => k.reduce((z, [a, b, c], i) => z + (Math.sin(x * a + b + (y / h) * c * 2) * A) / (i + 1), 0);
  let d = "";
  for (let y = -A * 2; y < h + A * 2; y += s) {
    const top: string[] = [], low: string[] = [];
    for (let x = 0; x <= w + 8; x += 8) {
      const t = (s * mix(0.14, 0.8, p.weight) * (0.65 + 0.35 * Math.sin(x * k[1][0] * 2.3 + y * 0.05 + k[0][1]))) / 2, m = y + bend(x, y);
      top.push(`${x} ${f(m - t)}`);
      low.unshift(`${x} ${f(m + t)}`);
    }
    d += `M${top.join("L")}L${low.join("L")}Z`;
  }
  return { sw: 0, body: `<path d="${d}" fill="#000" stroke="none"/>` };
}

function seeds(w: number, h: number, p: PatternSpec, r: Rng) {
  const c = mix(6, 24, p.size), cx = w * mix(0.35, 0.65, r()), cy = h * mix(0.35, 0.65, r()), far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)), round = r() < 0.4;
  let out = "";
  for (let i = 1; i < 6000; i++) {
    const R = c * Math.sqrt(i), a = i * Math.PI * (3 - Math.sqrt(5)), x = cx + R * Math.cos(a), y = cy + R * Math.sin(a); // golden angle, as in a sunflower
    if (R > far + c) break;
    if (x < -c || y < -c || x > w + c || y > h + c) continue;
    const z = c * mix(0.3, 0.85, p.weight) * Math.min(1, 0.45 + R / far);
    out += round ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(z * 0.85)}"/>` : `<path transform="translate(${f(x)} ${f(y)})rotate(${f((a * 180) / Math.PI)})" d="${leaf(z * 2.3, z * 0.85)}"/>`;
  }
  return { sw: 0, body: `<g fill="#000" stroke="none">${out}</g>` };
}

function vines(w: number, h: number, p: PatternSpec, r: Rng) {
  const s = mix(60, 230, p.size), sw = mix(0.9, 5, p.weight) * (s / 110), loops = mix(1.35, 2, r()), berries = r() < 0.6;
  // One scroll: a spiral off the stem, leaves along its outside, a flower or berry at the eye.
  const R = s * 0.4, pts: [number, number, number][] = [];
  for (let t = 0; t <= 1; t += 0.02) { const a = t * loops * TAU, q = R * (1 - t) ** 0.8 + s * 0.035; pts.push([q * Math.cos(a), q * Math.sin(a), a]); }
  let one = `<path d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}" fill="none"/>`;
  for (let i = 2; i < 34; i += 5) one += turn(pts[i][0], pts[i][1], pts[i][2] + 0.75, `<path d="${leaf(s * 0.27 * (1 - i / 55), s * 0.085)}" fill="#000" stroke="none"/>`);
  one += berries ? `<circle r="${f(s * 0.07)}" fill="#000" stroke="none"/>` : ring(6, () => `<path d="${leaf(s * 0.12, s * 0.04)}" fill="#000" stroke="none"/>`, 0, 0);
  let out = "";
  for (let y = s * 0.5, j = 0; y < h + s * 0.5; y += s, j++) {
    const shift = j % 2 ? -s / 2 : 0;
    let stem = `M${f(shift - s / 2)} ${f(y)}`;
    for (let x = shift, i = 0; x < w + s; x += s, i++) {
      const up = i % 2 ? 1 : -1;
      stem += `Q${f(x)} ${f(y + up * s * 0.95)} ${f(x + s / 2)} ${f(y)}`;
      out += `<g transform="translate(${f(x)} ${f(y - up * s * 0.02)})scale(${up} ${up})">${one}</g>`;
    }
    out += `<path d="${stem}" fill="none" stroke-width="${f(sw * 1.5)}"/>`;
  }
  return { sw, body: out };
}

export function tileBody({ strokes, picture }: Tile) {
  let out = "";
  if (picture && /^data:image\/png;base64,[\w+/=]+$/.test(picture.href)) {
    const w = TILE * 0.9 * Math.min(1, picture.ratio), h = w / picture.ratio;
    out = `<image href="${picture.href}" x="${f((TILE - w) / 2)}" y="${f((TILE - h) / 2)}" width="${f(w)}" height="${f(h)}"/>`;
  }
  return out + strokes.map((s) => strokeSvg(s, TILE, TILE)).join("");
}

/** Tiles are not clipped, so a line that leaves one carries on into the next. */
function custom(w: number, h: number, p: PatternSpec) {
  const tile = p.tile ?? EMPTY_TILE, s = mix(45, 330, p.size), k = (s / TILE) * mix(0.5, 1.5, p.weight), off = (s - TILE * k) / 2;
  let out = `<defs><g id="tile">${tileBody(tile)}</g></defs>`;
  for (let j = -1; (j - 1) * s < h; j++) for (let i = -1; (i - 1) * s < w; i++) {
    const x = i * s - (tile.layout === "brick" && j % 2 ? s / 2 : 0), y = j * s;
    const fx = tile.layout === "mirror" && i % 2 ? -1 : 1, fy = tile.layout === "mirror" && j % 2 ? -1 : 1;
    out += `<use href="#tile" transform="translate(${f(x + (fx < 0 ? s : 0))} ${f(y + (fy < 0 ? s : 0))})scale(${fx} ${fy})translate(${f(off)} ${f(off)})scale(${k.toFixed(4)})"/>`;
  }
  return { sw: 0, body: `</g><g>${out}` }; // strokes bring their own color and width
}

const DRAW = { custom, mandala, stars, scales, arcs, cracks, waves, seeds, vines };

export function svgDoc(w: number, h: number, body: string, pixels = 3000) {
  const k = pixels / Math.max(w, h);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * k)}" height="${Math.round(h * k)}" viewBox="0 0 ${f(w)} ${f(h)}">${body}</svg>`;
}

export function patternSvg(p: PatternSpec, w: number, h: number, pixels?: number) {
  const { sw, body } = DRAW[p.kind](w, h, p, rng(p.seed));
  return svgDoc(w, h, `<g stroke="#000" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`, pixels);
}
