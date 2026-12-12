// Image processing on Canvas 2D, shared by the screen and the export.
import { WHOLE, type Bounds } from "./grid";
import type { LayerLook, Mix, PhotoLayer, PrintLook, Stroke, ToneLook } from "./types";

const SCREEN_SIDE = 1000; // photos are worked on at this size on screen, and larger for export
const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    imageCache.set(src, p);
  }
  return p;
}

function canvasFor(img: HTMLImageElement, side = SCREEN_SIDE) {
  const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  return c;
}

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Black-and-white value of a color. The mix pushes each channel's share, leaving neutrals alone. */
function toGray(r: number, g: number, b: number, m: Mix) {
  const y = luma(r, g, b);
  return Math.min(255, Math.max(0, y + m.r * (r - y) + m.g * (g - y) + m.b * (b - y)));
}

function pixels(img: HTMLImageElement, side = SCREEN_SIDE, onWhite = false) {
  const c = canvasFor(img, side);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  if (onWhite) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return { c, ctx, data: ctx.getImageData(0, 0, c.width, c.height) };
}

/** 256-bin luminance histogram, normalized to 0..1. */
export function histogram(img: HTMLImageElement, mix: Mix): number[] {
  const { data } = pixels(img);
  const px = data.data;
  const bins = new Array(256).fill(0);
  for (let i = 0; i < px.length; i += 16) bins[Math.round(toGray(px[i], px[i + 1], px[i + 2], mix))]++;
  const max = Math.max(...bins.slice(2, 254), 1);
  return bins.map((b) => Math.min(1, b / max));
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-6)));
  return t * t * (3 - 2 * t);
};

/** Paints hand corrections over the finished mask, so edge and softness never undo them. */
function paintStrokes(alpha: Uint8ClampedArray, w: number, h: number, strokes: Stroke[]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const d = ctx.createImageData(w, h);
  for (let i = 0; i < alpha.length; i++) {
    d.data[i * 4] = alpha[i];
    d.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const s of strokes) {
    ctx.strokeStyle = s.mode === "keep" ? "#fff" : "#000";
    ctx.lineWidth = s.size * w;
    ctx.beginPath();
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * w) : ctx.moveTo(x * w, y * w)));
    if (s.inside) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      continue;
    }
    if (s.points.length === 1) ctx.lineTo(s.points[0][0] * w, s.points[0][1] * w);
    ctx.stroke();
  }
  const p = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < alpha.length; i++) alpha[i] = p[i * 4];
}

/** The removed part of the photo under a rubylith tint, shown while touching up a cutout. */
function removedOverlay(img: HTMLImageElement, alpha: Uint8ClampedArray) {
  const { c, ctx, data } = pixels(img);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    px[i] = px[i] * 0.45 + 201 * 0.55;
    px[i + 1] = px[i + 1] * 0.45 + 42 * 0.55;
    px[i + 2] = px[i + 2] * 0.45 + 66 * 0.55;
    px[i + 3] = (255 - alpha[i / 4]) * 0.6;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

/** Gaussian-like blur in place (three box passes). Canvas has one built in, but not in every Safari. */
function blur(a: Float32Array, w: number, h: number, sigma: number) {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const line = new Float32Array(Math.max(w, h));
  const run = (start: number, step: number, n: number) => {
    const at = (i: number) => line[i < 0 ? 0 : i >= n ? n - 1 : i];
    for (let i = 0; i < n; i++) line[i] = a[start + i * step];
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < n; i++) {
      a[start + i * step] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) run(y * w, 1, w);
    for (let x = 0; x < w; x++) run(x, w, h);
  }
}

/** Black-and-white mix + local contrast + levels + cutout mask with edge offset. */
function processLayer(
  img: HTMLImageElement,
  mask: HTMLImageElement | null,
  look: LayerLook,
  side = SCREEN_SIDE,
  byHand = false, // cut with scissors and brush alone, no mask to start from
  onWhite = false, // give a see-through picture a white ground, so its negative gets a black one
): { canvas: HTMLCanvasElement; photo: HTMLCanvasElement; alpha: Uint8ClampedArray | null } {
  const { c, ctx, data } = pixels(img, side, onWhite);
  const px = data.data;
  const { black, mid, white } = look.levels;

  let blurred: Float32Array | null = null;
  if (look.localContrast > 0) {
    blurred = new Float32Array(px.length / 4);
    for (let i = 0; i < blurred.length; i++) blurred[i] = toGray(px[i * 4], px[i * 4 + 1], px[i * 4 + 2], look.mix);
    blur(blurred, c.width, c.height, Math.max(4, c.width / 40));
  }

  let alpha: Float32Array | null = null;
  if (look.cutout.on && mask) {
    const mc = document.createElement("canvas");
    mc.width = c.width;
    mc.height = c.height;
    const mctx = mc.getContext("2d", { willReadFrequently: true })!;
    mctx.drawImage(mask, 0, 0, c.width, c.height);
    const m = mctx.getImageData(0, 0, c.width, c.height).data;
    alpha = new Float32Array(m.length / 4);
    for (let i = 0; i < alpha.length; i++) alpha[i] = m[i * 4];
    const r = Math.abs(look.cutout.edge) * (c.width / 1000);
    if (r > 0) blur(alpha, c.width, c.height, r);
  }
  // Cutting a shape out starts from nothing; rubbing a hole starts from the whole.
  if (byHand && look.cutout.strokes.length) alpha = new Float32Array(px.length / 4).fill(look.cutout.strokes[0].mode === "keep" ? 0 : 255);
  // Expanding lowers the threshold on the blurred mask, shrinking raises it.
  const t = look.cutout.edge > 0 ? 0.12 : look.cutout.edge < 0 ? 0.88 : 0.5;
  const soft = Math.max(0.02, look.cutout.soft * 0.045);
  const gamma = Math.log(0.5) / Math.log(Math.min(0.99, Math.max(0.01, mid)));
  const lc = look.localContrast * 1.6;

  // Same tones with the color put back, for the photo view.
  const photoData = new ImageData(c.width, c.height);
  const ph = photoData.data;
  const { mix, saturation } = look;

  const outAlpha = alpha ? new Uint8ClampedArray(px.length / 4) : null;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const y = luma(r, g, b);
    let v = toGray(r, g, b, mix);
    if (blurred) v = v + lc * (v - blurred[i / 4]);
    let n = (v - black) / Math.max(1, white - black);
    n = Math.min(1, Math.max(0, n));
    n = Math.pow(n, gamma);
    const out = n * 255;
    px[i] = px[i + 1] = px[i + 2] = out;
    ph[i] = out + saturation * (r - y);
    ph[i + 1] = out + saturation * (g - y);
    ph[i + 2] = out + saturation * (b - y);
    if (alpha) outAlpha![i / 4] = 255 * smooth(t - soft, t + soft, alpha[i / 4] / 255);
  }
  if (outAlpha) paintStrokes(outAlpha, c.width, c.height, look.cutout.strokes);
  for (let i = 3; i < px.length; i += 4) {
    ph[i] = px[i] = outAlpha ? (outAlpha[(i - 3) / 4] * px[i]) / 255 : px[i]; // patterns are see-through already
  }
  ctx.putImageData(data, 0, 0);
  const photo = canvasFor(img, side);
  photo.getContext("2d")!.putImageData(photoData, 0, 0);
  return { canvas: c, photo, alpha: outAlpha };
}

/** The photo as it looks on negative film. */
function negativeOf(c: HTMLCanvasElement) {
  const o = document.createElement("canvas");
  o.width = c.width;
  o.height = c.height;
  const ctx = o.getContext("2d")!;
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    for (let k = i; k < i + 3; k++) d.data[k] = 255 - d.data[k];
  }
  ctx.putImageData(d, 0, 0);
  return o;
}

/** Below this many pixels per halftone cell the dots alias into noise, so preview shows gray. */
export const MIN_CELL = 2.5;
/** Cells are drawn at least this wide, then scaled down, so small dots stay round. */
export const DRAW_CELL = 8;
export const halftoneVisible = (look: ToneLook, pxPerIn: number) =>
  look.tone !== "halftone" || pxPerIn / look.halftone.lpi >= MIN_CELL;

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Turns a photo's grays (0 = black, 255 = clear film) into dots, lines or solid black and clear. */
export function makeToneFilter(look: ToneLook, widthIn: number, from = { x: 0, y: 0 }) { // from: where this piece starts in the photo, in px
  return function toneFilter(this: unknown, image: ImageData) {
    const { width: w, height: h, data: d } = image;
    const { lpi, angle, shape } = look.halftone;
    const cell = w / widthIn / lpi;
    const ang = (angle * Math.PI) / 180;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let film = d[i];
        if (look.tone === "threshold") {
          film = film < look.threshold ? 0 : 255;
        } else if (look.tone === "halftone" && cell >= MIN_CELL) {
          const px = x + from.x, py = y + from.y, u = (px * ca + py * sa) / cell, v = (-px * sa + py * ca) / cell;
          const fu = u - Math.floor(u) - 0.5, fv = v - Math.floor(v) - 0.5;
          const dark = 1 - film / 255;
          const dist = shape === "line" ? Math.abs(fv) : Math.hypot(fu, fv);
          film = dist < (shape === "line" ? dark / 2 : Math.sqrt(dark / Math.PI)) ? 0 : 255;
        }
        d[i] = d[i + 1] = d[i + 2] = film;
      }
    }
  };
}

/** Shows the sheet as printed transparency film: white is bare, see-through film, the rest is toner on it. */
export function filmFilter(this: unknown, image: ImageData) {
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = 1 - Math.min(d[i], d[i + 1], d[i + 2]) / 255;
    if (a > 0) for (let k = i; k < i + 3; k++) d[k] = (d[k] - 255 * (1 - a)) / a;
    d[i + 3] = a * 255;
  }
}

/** Shows what a sheet of film prints. */
export function makePrintFilter(print: PrintLook) {
  const ink = hex(print.inkColor), paper = hex(print.paperColor);
  return function printFilter(this: unknown, image: ImageData) {
    const d = image.data, w = image.width, screen = print.process === "screen";
    // Squeegee streaks: the ink lies a little thinner in some lines down the sheet.
    const streak = Float32Array.from({ length: w }, (_, x) => {
      const u = (x / w) * 70;
      return 0.94 + 0.04 * Math.sin(u * 1.7 + Math.sin(u * 0.9) * 2) + 0.02 * Math.sin(u * 5.3);
    });
    for (let i = 0; i < d.length; i += 4) {
      // Cyanotype turns blue under clear film; screen print puts ink under black film.
      const a = screen ? (1 - d[i] / 255) * streak[(i / 4) % w] : d[i] / 255;
      for (let k = 0; k < 3; k++) d[i + k] = paper[k] * (1 - a) + ink[k] * a;
      d[i + 3] = 255;
    }
  };
}

function flip(c: HTMLCanvasElement) {
  const o = document.createElement("canvas");
  o.width = c.width;
  o.height = c.height;
  const ctx = o.getContext("2d")!;
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(c, 0, 0);
  return o;
}

export interface Processed {
  film: HTMLCanvasElement; // black and white, as it exposes: the positive or the negative
  shown: HTMLCanvasElement; // on the workbench: with the color its saturation leaves, positive or negative
  bounds: Bounds; // the part of the layer that can be seen
  removed: HTMLCanvasElement | null; // what the cutout took away, at screen size only
}

/** One photo with everything but its dots applied. The screen and the export both use this. */
export async function layerCanvases(l: PhotoLayer, side = SCREEN_SIDE): Promise<Processed> {
  const [img, mask] = await Promise.all([
    loadImage(l.src),
    l.maskSrc && l.look.cutout.on ? loadImage(l.maskSrc) : null,
  ]);
  const r = processLayer(img, mask, l.look, side, !!l.art, l.negative && l.art?.type === "pattern");
  const turn = (c: HTMLCanvasElement) => (l.flipX ? flip(c) : c);
  const film = turn(l.negative ? negativeOf(r.canvas) : r.canvas);
  const box = (r.alpha || l.art) && side === SCREEN_SIDE ? inkBox(film) : null;
  return {
    bounds: box ? { x: box.x / film.width, y: box.y / film.height, w: box.w / film.width, h: box.h / film.height } : WHOLE,
    film, shown: turn(l.negative ? negativeOf(r.photo) : r.photo),
    removed: r.alpha && side === SCREEN_SIDE ? turn(removedOverlay(img, r.alpha)) : null,
  };
}

/** The pixels that can be seen, or null if there are none. */
function inkBox(c: HTMLCanvasElement) {
  const { width: w, height: h } = c, { data } = c.getContext("2d")!.getImageData(0, 0, w, h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] < 24) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** A picture cropped to what is left after its cutout, ready to sit inside an SVG. */
export function trimmed(c: HTMLCanvasElement) {
  const b = inkBox(c) ?? { x: 0, y: 0, w: c.width, h: c.height };
  const o = document.createElement("canvas");
  o.width = b.w;
  o.height = b.h;
  o.getContext("2d")!.drawImage(c, -b.x, -b.y);
  return { href: o.toDataURL("image/png"), ratio: b.w / b.h };
}
