// The floor plan, as data: move or add a line here and the room follows. Meters, from the room's back left corner,
// taken from the user's own sketch. `front` is the side you stand at: 0 = toward the entrance, 1 = left, 2 = back, 3 = right.
export type Kind = "counter" | "drawers" | "sink" | "shallow" | "table" | "press" | "rack" | "uv" | "hooks" | "mirror" | "board";
export interface Item { kind: Kind; name?: string; x: number; y: number; w: number; d: number; front: 0 | 1 | 2 | 3 }

export const SIZE = { w: 10, d: 7.2, h: 3 };
export const HALL = { x: 0, y: 7.2, w: 1.6, d: 1.9 };
export const DARK = { x: 3.35, y: 7.2, w: 4.3, d: 1.9 };
export const DOOR = { x0: 5.05, x1: 6.4 }; // the curtain, in the wall between the room and the darkroom
export const WINDOWS = { y0: 0.45, y1: 3.75, sill: 1.0, top: 2.55, panes: 3 }; // in the right wall

export const ITEMS: Record<string, Item> = {
  desk: { kind: "counter", name: "Desk", x: 0, y: 0.75, w: 0.75, d: 1.6, front: 3 },
  paper: { kind: "drawers", name: "Paper", x: 0, y: 2.35, w: 0.75, d: 1.85, front: 3 },
  corner: { kind: "counter", x: 0, y: 0, w: 0.75, d: 0.75, front: 3 },
  ink: { kind: "counter", name: "Inks", x: 0.75, y: 0, w: 1.9, d: 0.75, front: 0 },
  sink: { kind: "sink", name: "Sink", x: 2.65, y: 0, w: 2.2, d: 0.75, front: 0 },
  blot: { kind: "counter", name: "Towels", x: 4.85, y: 0, w: 2.35, d: 0.75, front: 0 },
  soak: { kind: "shallow", name: "Paper bath", x: 7.2, y: 0, w: 2.4, d: 0.75, front: 0 },
  press: { kind: "press", name: "Press", x: 3.2, y: 1.75, w: 2.6, d: 0.9, front: 0 },
  t1: { kind: "table", x: 2.4, y: 3.6, w: 1.8, d: 0.9, front: 2 },
  plexi: { kind: "table", name: "Plexiglass monotype", x: 4.2, y: 3.6, w: 1.8, d: 0.9, front: 2 },
  t3: { kind: "table", x: 6.0, y: 3.6, w: 1.8, d: 0.9, front: 2 },
  silk: { kind: "table", name: "Screen print", x: 2.4, y: 4.5, w: 1.8, d: 0.9, front: 0 },
  t5: { kind: "table", x: 4.2, y: 4.5, w: 1.8, d: 0.9, front: 0 },
  gel: { kind: "table", name: "Gel plate monotype", x: 6.0, y: 4.5, w: 1.8, d: 0.9, front: 0 },
  rack: { kind: "rack", name: "Drying rack", x: 1.95, y: 6.5, w: 1.35, d: 0.7, front: 2 },
  rack2: { kind: "rack", x: 3.4, y: 6.5, w: 1.35, d: 0.7, front: 2 },
  uv: { kind: "uv", name: "UV unit", x: 6.6, y: 6.4, w: 1.2, d: 0.8, front: 2 },
  align: { kind: "counter", name: "Line up the film", x: 8.1, y: 6.45, w: 1.9, d: 0.75, front: 2 },
  hooks: { kind: "hooks", x: 0, y: 4.3, w: 0.14, d: 1.6, front: 3 },
  mirror: { kind: "mirror", x: 0, y: 5.95, w: 0.5, d: 0.8, front: 3 },
  board: { kind: "board", x: 9.86, y: 4.1, w: 0.14, d: 2.0, front: 1 },
  darkRack: { kind: "rack", name: "Dry in the dark", x: 3.4, y: 7.3, w: 0.7, d: 1.05, front: 3 },
  coat: { kind: "counter", name: "Coat paper", x: 3.35, y: 8.4, w: 1.75, d: 0.7, front: 2 },
  emulsion: { kind: "counter", name: "Coat screens", x: 5.1, y: 8.4, w: 1.75, d: 0.7, front: 2 },
  chem: { kind: "counter", name: "Chemicals", x: 6.95, y: 7.3, w: 0.7, d: 1.8, front: 1 },
};

/** Plan to world: the middle of the main room is the origin. */
export const wx = (x: number) => x - SIZE.w / 2;
export const wz = (y: number) => y - SIZE.d / 2;
