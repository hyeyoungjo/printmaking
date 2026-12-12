// The floor plan, as data: move or add a line here and the room follows. Meters, from the room's back left corner,
// taken from the user's own sketch. `front` is the side you stand at: 0 = toward the entrance, 1 = left, 2 = back, 3 = right.
export type Kind = "counter" | "drawers" | "sink" | "shallow" | "table" | "press" | "rack" | "uv" | "hooks" | "mirror" | "board";
export interface Item { kind: Kind; name?: string; x: number; y: number; w: number; d: number; front: 0 | 1 | 2 | 3 }

export const SIZE = { w: 11.2, d: 8.5, h: 3.4 };
export const HALL = { x: 0, y: 8.5, w: 1.75, d: 1.9 };
export const DARK = { x: 3.6, y: 8.5, w: 4.7, d: 2.5 };
export const DOOR = { x0: 5.4, x1: 6.8 }; // the curtain, in the wall between the room and the darkroom
export const WINDOWS = { y0: 0.5, y1: 4.0, sill: 1.0, top: 2.75, panes: 3 }; // in the right wall

// Aisles are at least 1.35 m, so nobody squeezes past anything.
export const ITEMS: Record<string, Item> = {
  // left wall
  corner: { kind: "counter", x: 0, y: 0, w: 0.75, d: 0.75, front: 3 },
  desk: { kind: "counter", name: "Desk", x: 0, y: 0.75, w: 0.75, d: 1.7, front: 3 },
  paper: { kind: "drawers", name: "Paper", x: 0, y: 2.45, w: 0.75, d: 1.9, front: 3 },
  hooks: { kind: "hooks", x: 0, y: 4.75, w: 0.14, d: 1.6, front: 3 },
  mirror: { kind: "mirror", x: 0, y: 6.75, w: 0.5, d: 0.85, front: 3 },
  // back wall
  ink: { kind: "counter", name: "Inks", x: 0.75, y: 0, w: 1.9, d: 0.75, front: 0 },
  sink: { kind: "sink", name: "Sink", x: 2.65, y: 0, w: 2.3, d: 0.75, front: 0 },
  blot: { kind: "counter", name: "Towels", x: 4.95, y: 0, w: 2.6, d: 0.75, front: 0 },
  soak: { kind: "shallow", name: "Paper bath", x: 7.55, y: 0, w: 2.9, d: 0.75, front: 0 },
  // right wall: under the windows and the whiteboard
  corner2: { kind: "counter", x: 10.45, y: 0, w: 0.75, d: 0.75, front: 1 },
  window1: { kind: "drawers", x: 10.45, y: 0.75, w: 0.75, d: 1.7, front: 1 },
  window2: { kind: "counter", x: 10.45, y: 2.45, w: 0.75, d: 1.7, front: 1 },
  board1: { kind: "drawers", x: 10.45, y: 4.15, w: 0.75, d: 1.7, front: 1 },
  board2: { kind: "counter", x: 10.45, y: 5.85, w: 0.75, d: 1.9, front: 1 },
  corner3: { kind: "counter", x: 10.45, y: 7.75, w: 0.75, d: 0.75, front: 1 },
  board: { kind: "board", x: 11.06, y: 4.55, w: 0.14, d: 2.4, front: 1 },
  // the middle
  press: { kind: "press", name: "Press", x: 4.0, y: 2.1, w: 2.6, d: 0.9, front: 0 },
  t1: { kind: "table", x: 2.6, y: 4.4, w: 1.8, d: 0.9, front: 2 },
  plexi: { kind: "table", name: "Plexiglass monotype", x: 4.4, y: 4.4, w: 1.8, d: 0.9, front: 2 },
  t3: { kind: "table", x: 6.2, y: 4.4, w: 1.8, d: 0.9, front: 2 },
  silk: { kind: "table", name: "Screen print", x: 2.6, y: 5.3, w: 1.8, d: 0.9, front: 0 },
  t5: { kind: "table", x: 4.4, y: 5.3, w: 1.8, d: 0.9, front: 0 },
  gel: { kind: "table", name: "Gel plate monotype", x: 6.2, y: 5.3, w: 1.8, d: 0.9, front: 0 },
  // the near wall, around the curtain
  rack: { kind: "rack", name: "Drying rack", x: 2.3, y: 7.8, w: 1.35, d: 0.7, front: 2 },
  rack2: { kind: "rack", x: 3.75, y: 7.8, w: 1.35, d: 0.7, front: 2 },
  uv: { kind: "counter", name: "UV unit", x: 7.1, y: 7.75, w: 1.25, d: 0.75, front: 2 },
  align: { kind: "counter", name: "Line up the film", x: 8.95, y: 7.75, w: 1.5, d: 0.75, front: 2 },
  // the darkroom
  darkRack: { kind: "rack", name: "Dry in the dark", x: 3.65, y: 8.65, w: 0.7, d: 1.05, front: 3 },
  coat: { kind: "counter", name: "Coat paper", x: 3.6, y: 10.3, w: 2.0, d: 0.7, front: 2 },
  emulsion: { kind: "counter", name: "Coat screens", x: 5.6, y: 10.3, w: 2.0, d: 0.7, front: 2 },
  chem: { kind: "counter", name: "Chemicals", x: 7.6, y: 8.65, w: 0.7, d: 2.35, front: 1 },
};

/** Plan to world: the middle of the main room is the origin. */
export const wx = (x: number) => x - SIZE.w / 2;
export const wz = (y: number) => y - SIZE.d / 2;
