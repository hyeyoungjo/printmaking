import { useLayoutEffect, useRef } from "react";
import { makePrintFilter, makeToneFilter, type Processed } from "./processing";
import { PT_PER_IN, type PhotoLayer, type PrintLook } from "./types";

const SIZE = 108; // css px across
const CELL = 9; // css px per dot

/** The sheet around one point, enlarged until its dots can be seen. Only this small patch is drawn, so it can follow the pointer. */
function drawPatch(ctx: CanvasRenderingContext2D, layers: PhotoLayer[], processed: Record<string, Processed>, background: string, at: { x: number; y: number }, k: number) {
  const n = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, n, n);
  for (const l of layers) {
    const p = processed[l.id], { tones } = l.look;
    if (!l.visible || !p) continue;
    // The same point in the layer's own, unturned pixels; a patch wide enough to cover the view at any angle.
    const a = (l.rotation * Math.PI) / 180, dx = at.x - l.x, dy = at.y - l.y;
    const side = Math.ceil(n * 1.5);
    const x0 = Math.round((dx * Math.cos(a) + dy * Math.sin(a)) * k - side / 2), y0 = Math.round((dy * Math.cos(a) - dx * Math.sin(a)) * k - side / 2);
    const c = document.createElement("canvas");
    c.width = c.height = side;
    const cx = c.getContext("2d", { willReadFrequently: true })!;
    cx.drawImage(tones.tone === "continuous" ? p.shown : p.film, -x0, -y0, l.width * k, l.height * k);
    if (tones.tone !== "continuous") {
      const d = cx.getImageData(0, 0, side, side);
      makeToneFilter(tones, side / k / PT_PER_IN, { x: x0, y: y0 })(d);
      cx.putImageData(d, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, n / 2 - at.x * k, n / 2 - at.y * k);
    ctx.translate(l.x * k, l.y * k);
    ctx.rotate(a);
    ctx.drawImage(c, x0, y0);
  }
}

/** A printer's loupe: shows the real dots or lines where the preview is too small for them. */
export default function Loupe({ layers, processed, print, at, spot, place, scale }: {
  layers: PhotoLayer[]; processed: Record<string, Processed>; print: PrintLook;
  at: { x: number; y: number }; // on the sheet, in points
  spot: { x: number; y: number }; // the same point in the view
  place: { x: number; y: number }; // where the glass lies, its center
  scale: number; // css px per point in the view
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const finest = Math.max(...layers.filter((l) => l.visible && l.look.tones.tone === "halftone").map((l) => l.look.tones.halftone.lpi));
  const zoom = (CELL * finest) / PT_PER_IN;

  useLayoutEffect(() => {
    const c = ref.current!, dpr = Math.min(2, devicePixelRatio);
    c.width = c.height = SIZE * dpr;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    drawPatch(ctx, layers, processed, "#fff", at, zoom * dpr);
    const d = ctx.getImageData(0, 0, c.width, c.height);
    makePrintFilter(print)(d);
    ctx.putImageData(d, 0, 0);
  }, [layers, processed, print, at.x, at.y, zoom]);

  const seen = Math.max(8, (SIZE / zoom) * scale);
  return (
    <>
      <span className="loupe-spot" style={{ left: spot.x, top: spot.y, width: seen, height: seen }} />
      <canvas ref={ref} className="loupe" style={{ left: place.x, top: place.y, width: SIZE, height: SIZE }} role="img" aria-label="Dots, enlarged" />
    </>
  );
}
export const LOUPE = SIZE;
