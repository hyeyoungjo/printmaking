import { PAPER_IN, PT_PER_IN, type Orientation, type PhotoLayer, type Settings, type Sheet } from "./types";

const MARGIN = 0.25 * PT_PER_IN;

export function paperPt(paper: Settings["paper"], o: Orientation): [number, number] {
  const [w, h] = PAPER_IN[paper];
  return o === "portrait" ? [w * PT_PER_IN, h * PT_PER_IN] : [h * PT_PER_IN, w * PT_PER_IN];
}

export function fit(iw: number, ih: number, bx: number, by: number, bw: number, bh: number) {
  const k = Math.min(bw / iw, bh / ih);
  const w = iw * k, h = ih * k;
  return { x: bx + (bw - w) / 2, y: by + (bh - h) / 2, width: w, height: h, rotation: 0 };
}

/**
 * Lays the visible photos out in a grid, picking the columns and paper direction that print them
 * largest. Ties keep the paper as it is. `lock` keeps the paper direction the user just chose.
 */
export function gridSheet(sheet: Sheet, paper: Settings["paper"], lock?: Orientation): Sheet {
  const vis = sheet.layers.filter((l) => l.visible && !l.art); // patterns and drawings lie over the whole sheet
  const first = lock ?? sheet.orientation;
  const other: Orientation = first === "portrait" ? "landscape" : "portrait";
  let best = { orientation: first, area: 0, boxes: [] as ReturnType<typeof fit>[] };
  for (const o of lock ? [first] : [first, other]) {
    const [w, h] = paperPt(paper, o);
    for (let cols = 1; cols <= vis.length; cols++) {
      const rows = Math.ceil(vis.length / cols);
      const cw = (w - MARGIN * (cols + 1)) / cols, ch = (h - MARGIN * (rows + 1)) / rows;
      const boxes = vis.map((l, i) =>
        fit(l.width, l.height, MARGIN + (i % cols) * (cw + MARGIN), MARGIN + Math.floor(i / cols) * (ch + MARGIN), cw, ch));
      const area = boxes.reduce((sum, b) => sum + b.width * b.height, 0);
      if (area > best.area * 1.001) best = { orientation: o, area, boxes };
    }
  }
  const placed = new Map(vis.map((l, i) => [l.id, best.boxes[i]]));
  return {
    ...sheet, auto: true, orientation: best.orientation,
    layers: sheet.layers.map((l) => ({ ...l, ...placed.get(l.id) })),
  };
}

/** Changes the paper under a sheet: re-grids it, or keeps a hand-made collage centered as it is. */
export function changePaper(sheet: Sheet, from: Settings["paper"], to: Settings["paper"], o: Orientation): Sheet {
  if (sheet.auto) return gridSheet(sheet, to, o);
  const [w0, h0] = paperPt(from, sheet.orientation), [w1, h1] = paperPt(to, o);
  const dx = (w1 - w0) / 2, dy = (h1 - h0) / 2;
  return { ...sheet, orientation: o, layers: sheet.layers.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })) };
}

/** Turns a photo 90° clockwise around its own center. */
export function quarterTurn(l: Box) {
  const middle = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [(l.width * Math.cos(a) - l.height * Math.sin(a)) / 2, (l.width * Math.sin(a) + l.height * Math.cos(a)) / 2];
  };
  const [x0, y0] = middle(l.rotation), [x1, y1] = middle(l.rotation + 90);
  return { x: l.x + x0 - x1, y: l.y + y0 - y1, rotation: (l.rotation + 90) % 360 };
}

/** The part of a layer that can be seen, as fractions of its width and height. */
export interface Bounds { x: number; y: number; w: number; h: number }
export const WHOLE: Bounds = { x: 0, y: 0, w: 1, h: 1 };
type Box = Pick<PhotoLayer, "x" | "y" | "width" | "height" | "rotation">;

const corner = (b: Bounds, width: number, height: number, rotation: number) => {
  const a = (rotation * Math.PI) / 180, u = b.x * width, v = b.y * height;
  return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
};
/** The box around what can be seen: what gets picked up, scaled and turned. */
export function seenBox(l: Box, b: Bounds): Box {
  const [dx, dy] = corner(b, l.width, l.height, l.rotation);
  return { x: l.x + dx, y: l.y + dy, width: l.width * b.w, height: l.height * b.h, rotation: l.rotation };
}
/** Where the whole layer lies once that box has been moved. */
export function fromSeenBox(box: Box, b: Bounds): Box {
  const width = box.width / b.w, height = box.height / b.h, [dx, dy] = corner(b, width, height, box.rotation);
  return { x: box.x - dx, y: box.y - dy, width, height, rotation: box.rotation };
}
