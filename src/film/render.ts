// Draws the sheet at print resolution, exactly as the workbench shows it, and packs it as PDF or PNG.
import { PT_PER_IN, type PhotoLayer } from "./types";
import { layerCanvases, makeToneFilter } from "./processing";

export interface Extras { mirror: boolean; strip: boolean; marks: boolean }
export interface SheetJob { layers: PhotoLayer[]; background: string; sheetW: number; sheetH: number; extras: Extras }

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser can't make a sheet that large. Try 300 dpi or smaller paper.");
  ctx.imageSmoothingQuality = "high";
  return { c, ctx };
}

export async function renderSheet({ layers, background, sheetW, sheetH, extras }: SheetJob, dpi: number) {
  const k = dpi / PT_PER_IN;
  const { c, ctx } = canvas(sheetW * k, sheetH * k);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, c.width, c.height);

  for (const l of layers) {
    if (!l.visible) continue;
    const w = l.width * k, h = l.height * k, { tones } = l.look;
    const { film, shown } = await layerCanvases(l, Math.ceil(Math.max(w, h)));
    let img = shown;
    if (tones.tone !== "continuous") {
      // Dots are drawn pixel by pixel at the final size, so they print sharp.
      const t = canvas(w, h);
      t.ctx.drawImage(film, 0, 0, t.c.width, t.c.height);
      const d = t.ctx.getImageData(0, 0, t.c.width, t.c.height);
      makeToneFilter(tones, l.width / PT_PER_IN)(d);
      t.ctx.putImageData(d, 0, 0);
      img = t.c;
    }
    ctx.save();
    ctx.translate(l.x * k, l.y * k);
    ctx.rotate((l.rotation * Math.PI) / 180);
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();
  }
  if (extras.strip) drawStrip(ctx, sheetW * k, sheetH * k, dpi);
  if (extras.marks) drawMarks(ctx, sheetW * k, sheetH * k, dpi);
  if (!extras.mirror) return c;
  const m = canvas(c.width, c.height);
  m.ctx.scale(-1, 1);
  m.ctx.drawImage(c, -c.width, 0);
  return m.c;
}

/** 21 even steps from clear to black along the bottom edge, to judge exposure time. */
function drawStrip(ctx: CanvasRenderingContext2D, w: number, h: number, dpi: number) {
  const step = 0.25 * dpi, hgt = 0.22 * dpi, x = (w - step * 21) / 2, y = h - 0.25 * dpi - hgt;
  for (let i = 0; i < 21; i++) {
    const v = Math.round(255 - (i / 20) * 255);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.round(x + i * step), y, Math.ceil(step), hgt);
  }
  ctx.strokeStyle = "#808080";
  ctx.lineWidth = dpi / 150;
  ctx.strokeRect(x, y, step * 21, hgt);
}

/** Crosshairs in the corners, black on a white patch so they show on any film. */
function drawMarks(ctx: CanvasRenderingContext2D, w: number, h: number, dpi: number) {
  const at = 0.4 * dpi, r = 0.13 * dpi;
  for (const x of [at, w - at]) {
    for (const y of [at, h - at]) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.strokeStyle = "#000";
      ctx.lineWidth = Math.max(1, dpi / 150);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.5, 0, Math.PI * 2);
      ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
      ctx.stroke();
    }
  }
}

const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) =>
  c.toBlob((b) => (b ? ok(b) : no(new Error("This browser can't make a file that large. Try 300 dpi."))), type, q));

/* ---------- PNG, with its real size written in ---------- */

function crc(bytes: Uint8Array) {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

export async function toPng(c: HTMLCanvasElement, dpi: number) {
  const png = await toBlob(c, "image/png");
  const phys = new DataView(new ArrayBuffer(21)); // length, "pHYs", x, y, unit, crc
  const perMeter = Math.round(dpi / 0.0254);
  phys.setUint32(0, 9);
  phys.setUint32(4, 0x70485973);
  phys.setUint32(8, perMeter);
  phys.setUint32(12, perMeter);
  phys.setUint8(16, 1);
  phys.setUint32(17, crc(new Uint8Array(phys.buffer, 4, 13)));
  const head = 33; // signature + IHDR
  return new Blob([png.slice(0, head), phys.buffer, png.slice(head)], { type: "image/png" });
}

/* ---------- PDF: one page, one picture, at the paper's real size ---------- */

const ROWS = 256;

function isGray(c: HTMLCanvasElement) {
  const ctx = c.getContext("2d")!;
  for (let y = 0; y < c.height; y += ROWS) {
    const { data } = ctx.getImageData(0, y, c.width, Math.min(ROWS, c.height - y));
    for (let i = 0; i < data.length; i += 4) if (data[i] !== data[i + 1] || data[i] !== data[i + 2]) return false;
  }
  return true;
}

/** Lossless pixels, like a PNG: JPEG would blur the edges of dots and lines. `n` is 1 for gray, 3 for color.
 *  Each row stores its difference from the one above, which packs much smaller. */
async function pixelStream(c: HTMLCanvasElement, n: 1 | 3) {
  const ctx = c.getContext("2d")!, w = c.width * n;
  const zip = new CompressionStream("deflate");
  const out = new Response(zip.readable).blob();
  const writer = zip.writable.getWriter();
  let above = new Uint8Array(w);
  for (let y = 0; y < c.height; y += ROWS) {
    const rows = Math.min(ROWS, c.height - y);
    const { data } = ctx.getImageData(0, y, c.width, rows);
    const buf = new Uint8Array((w + 1) * rows);
    for (let r = 0; r < rows; r++) {
      const line = new Uint8Array(w);
      buf[r * (w + 1)] = 2; // PNG "up" filter
      for (let x = 0; x < w; x++) {
        line[x] = data[(r * c.width + Math.floor(x / n)) * 4 + (x % n)];
        buf[r * (w + 1) + 1 + x] = line[x] - above[x];
      }
      above = line;
    }
    await writer.write(buf);
  }
  await writer.close();
  return out;
}

export async function toPdf(c: HTMLCanvasElement, widthPt: number, heightPt: number) {
  const n = isGray(c) ? 1 : 3;
  const image = await pixelStream(c, n);
  const coding = `/ColorSpace /Device${n === 1 ? "Gray" : "RGB"} /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${n} /BitsPerComponent 8 /Columns ${c.width} >>`;
  const size = `${+widthPt.toFixed(2)} ${+heightPt.toFixed(2)}`;
  const draw = `q ${size.replace(" ", " 0 0 ")} 0 0 cm /Im Do Q`;

  const parts: (string | Blob)[] = ["%PDF-1.4\n"];
  const at: number[] = [];
  let pos = parts[0].toString().length;
  const add = (...p: (string | Blob)[]) => {
    for (const x of p) {
      parts.push(x);
      pos += typeof x === "string" ? x.length : x.size;
    }
  };
  const obj = (...body: (string | Blob)[]) => {
    at.push(pos);
    add(`${at.length} 0 obj\n`, ...body, "\nendobj\n");
  };
  obj("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>"); // print at 100%
  obj("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size}] /Resources << /XObject << /Im 5 0 R >> >> /Contents 4 0 R >>`);
  obj(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  obj(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /BitsPerComponent 8 ${coding} /Length ${image.size} >>\nstream\n`, image, "\nendstream");
  const xref = pos;
  add(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n`, ...at.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`));
  add(`trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

/* ---------- out of the browser ---------- */

export function download(blob: Blob, name: string, ext: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.trim().replace(/[\\/:*?"<>|]+/g, "-") || "Untitled"}.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the system print dialog on a PDF. */
export function printPdf(pdf: Blob) {
  document.getElementById("print-frame")?.remove();
  const frame = document.createElement("iframe");
  frame.id = "print-frame";
  frame.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;border:0;right:0;bottom:0";
  const url = URL.createObjectURL(pdf);
  frame.onload = () => {
    try {
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
    } catch {
      window.open(url); // print from the browser's own PDF view instead
    }
  };
  frame.src = url;
  document.body.append(frame);
}
