// One maker per kind of furniture. Each builds around its own middle: x along the width, +z toward whoever stands at it.
import * as THREE from "three";
import type { Kit } from "./kit";
import type { Mats } from "./materials";
import type { Movers } from "./movers";

export const TOP = 0.9; // working height, the same everywhere
const PLINTH = 0.1;

interface Front { drawers?: number; doors?: number; paper?: boolean }
/** A closed cabinet: white panels around real space, so that its doors and drawers can open. */
function cabinet(k: Kit, v: Movers, m: Mats, w: number, d: number, h: number, bays: Front[]) {
  const t = 0.018, in0 = PLINTH, H = h - in0, bw = w / bays.length, back = -d / 2, front = d / 2 - 0.02, deep = front - back;
  k.box(w - 0.02, PLINTH, d - 0.1, m.plinth, 0, PLINTH / 2, 0);
  k.box(w, t, deep, m.inside, 0, in0 + t / 2, (back + front) / 2, { r: 0 });
  k.box(w, H, 0.008, m.inside, 0, in0 + H / 2, back + 0.004, { r: 0 });
  k.box(w, 0.05, t, m.inside, 0, h - 0.025, front - t / 2 - 0.002, { r: 0 });
  for (const s of [-1, 1]) k.box(t, H, deep, m.white, s * (w / 2 - t / 2), in0 + H / 2, (back + front) / 2, { r: 0.0015 });
  bays.forEach((bay, i) => {
    const x = -w / 2 + bw * (i + 0.5), z = front + 0.0105;
    if (i) k.box(t, H, deep - 0.004, m.inside, x - bw / 2, in0 + H / 2, (back + front) / 2 - 0.002, { r: 0 });
    let top = h;
    const n = bay.drawers ?? 0, dh = bay.doors ? 0.16 : H / n;
    for (let q = 0; q < n; q++) { v.add("drawer", k.local(x, top - dh / 2, z), bw, dh, deep - 0.06, 1, bay.paper); top -= dh; }
    const doors = bay.doors ?? 0, hh = top - in0;
    if (doors) k.box(bw - t, t, deep - 0.03, m.inside, x, in0 + hh * 0.48, (back + front) / 2 - 0.013, { r: 0 });
    for (let q = 0; q < doors; q++) v.add("door", k.local(x - bw / 2 + (bw / doors) * (q + 0.5), in0 + hh / 2, z), bw / doors, hh, 0.5, doors === 1 ? 1 : q ? -1 : 1);
  });
}

/** Every worktop: birch with a sheet of glass on it, so ink and paint wipe off. `h` is the top of the glass. */
function worktop(k: Kit, m: Mats, w: number, d: number, h: number) {
  k.box(w, 0.036, d, m.birch, 0, h - 0.026, 0, { r: 0.001 });
  k.box(w, 0.008, d, m.glass, 0, h - 0.004, 0, { r: 0 });
  k.box(w, 0.007, 0.0016, m.glassEdge, 0, h - 0.004, d / 2 + 0.0005, { r: 0 });
}

export function counter(k: Kit, v: Movers, m: Mats, w: number, d: number, h = TOP) {
  const bays = Math.max(1, Math.round(w / 0.62));
  cabinet(k, v, m, w, d - 0.03, h - 0.044, Array.from({ length: bays }, (_, i) => (i % 2 ? { doors: 1 } : { drawers: 1, doors: 1 })));
  worktop(k, m, w, d, h);
}
/** Flat files: wide shallow drawers, where paper lies flat. */
export function drawers(k: Kit, v: Movers, m: Mats, w: number, d: number) {
  cabinet(k, v, m, w, d - 0.03, TOP - 0.044, [{ drawers: 8, paper: true }, { drawers: 8, paper: true }]);
  worktop(k, m, w, d, TOP);
}
/** The middle tables: cabinets to both sides would waste knees, so one side; the top is birch under a sheet of glass. */
export function table(k: Kit, v: Movers, m: Mats, w: number, d: number) {
  k.place(0, -0.018, 0, () => cabinet(k, v, m, w, d - 0.036, TOP - 0.046, [{ drawers: 1, doors: 2 }, { drawers: 3 }, { drawers: 1, doors: 2 }])); // flush at the back, where two stand together
  worktop(k, m, w, d, TOP);
}

function tap(k: Kit, m: Mats, x: number, z: number, y = TOP, reach = 0.23) {
  k.cyl(0.026, 0.012, m.chrome, x, y + 0.006, z);
  k.cyl(0.018, 0.09, m.chrome, x, y + 0.05, z);
  const r = reach / 2, up = y + 0.27;
  k.tube([[x, y + 0.09, z], [x, up, z], [x, up + r * 0.72, z + r * 0.3], [x, up + r, z + r], [x, up + r * 0.72, z + r * 1.7], [x, up, z + reach], [x, up - 0.06, z + reach]], 0.0105, m.chrome, 40);
  k.cyl(0.013, 0.03, m.chrome, x, up - 0.07, z + reach);
  k.cyl(0.006, 0.085, m.chrome, x + 0.055, y + 0.075, z, { rz: Math.PI / 2 - 0.35 });
}
/** A steel sink on cabinets. `deep` 0.26 for washing up, 0.1 for floating paper. */
export function sink(k: Kit, v: Movers, m: Mats, w: number, d: number, deep: number, taps: number[]) {
  cabinet(k, v, m, w, d - 0.03, TOP - deep - 0.02, Array.from({ length: Math.round(w / 0.6) }, () => ({ doors: 1 })));
  const rim = 0.055, back = 0.12, iw = w - rim * 2, id = d - rim - back, cz = (back - rim) / 2, t = 0.004;
  k.box(w, 0.022, rim, m.steel, 0, TOP - 0.011, d / 2 - rim / 2);
  k.box(w, 0.022, back, m.steel, 0, TOP - 0.011, -d / 2 + back / 2);
  for (const s of [-1, 1]) k.box(rim, 0.022, id, m.steel, s * (w / 2 - rim / 2), TOP - 0.011, cz);
  k.box(w, 0.13, 0.014, m.steel, 0, TOP + 0.065, -d / 2 + 0.007);
  for (const s of [-1, 1]) {
    k.box(t, deep, id, m.steel, s * iw / 2, TOP - deep / 2, cz, { r: 0 });
    k.box(iw, deep, t, m.steel, 0, TOP - deep / 2, cz + s * id / 2, { r: 0 });
    k.box(0.008, deep, d - 0.05, m.white, s * (w / 2 - 0.004), TOP - deep / 2 - 0.02, -0.004, { r: 0 });
  }
  k.box(w, deep, 0.017, m.white, 0, TOP - deep / 2 - 0.02, d / 2 - 0.026);
  k.box(iw, t, id, m.steel, 0, TOP - deep, cz, { r: 0 });
  for (const x of taps) { k.cyl(0.036, 0.005, m.chrome, x, TOP - deep + 0.003, cz); k.cyl(0.022, 0.006, m.black, x, TOP - deep + 0.0035, cz); tap(k, m, x, -d / 2 + 0.07); }
}
/** A drying rack: many wire shelves in a white frame, on castors. */
export const RACK = { base: 0.24, gap: 0.085, n: 15 };
export function rack(k: Kit, v: Movers, m: Mats, w: number, d: number, lift = true) {
  const h = RACK.base + RACK.gap * RACK.n + 0.03;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.box(0.026, h - 0.07, 0.026, m.paintedSteel, sx * (w / 2 - 0.013), (h + 0.07) / 2, sz * (d / 2 - 0.013));
      k.cyl(0.032, 0.022, m.rubber, sx * (w / 2 - 0.013), 0.033, sz * (d / 2 - 0.013), { rz: Math.PI / 2 });
    }
    k.box(0.02, 0.02, d - 0.026, m.paintedSteel, sx * (w / 2 - 0.013), 0.1, 0); k.box(0.02, 0.02, d - 0.026, m.paintedSteel, sx * (w / 2 - 0.013), h - 0.01, 0);
  }
  k.box(w - 0.026, 0.02, 0.02, m.paintedSteel, 0, 0.1, -d / 2 + 0.013); k.box(w - 0.026, 0.02, 0.02, m.paintedSteel, 0, h - 0.01, -d / 2 + 0.013);
  // each shelf is a sprung wire tray hinged at the back: lift one and those above go up with it
  const stack: unknown[] = [];
  for (let i = 0; i < RACK.n; i++) {
    const y = RACK.base + i * RACK.gap, W = w - 0.06, D = d - 0.04;
    if (lift) { v.shelf(k.local(0, y, 0), W, D, stack); continue; }
    for (const s of [-1, 1]) { k.box(W, 0.007, 0.007, m.chrome, 0, y, s * D / 2, { r: 0 }); k.box(0.007, 0.007, D, m.chrome, s * W / 2, y, 0, { r: 0 }); }
    for (let j = 1; j < 14; j++) k.box(0.003, 0.003, D, m.chrome, -W / 2 + (W / 14) * j, y, 0, { r: 0 });
  }
}
export function stool(k: Kit, m: Mats, x: number, z: number) {
  k.place(x, z, x * 3, () => {
    k.cyl(0.172, 0.034, m.birch, 0, 0.64, 0, { seg: 40 });
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      k.tube([[c * 0.115, 0.624, s * 0.115], [c * 0.2, 0.012, s * 0.2]], 0.0105, m.paintedSteel, 2);
      k.cyl(0.015, 0.014, m.rubber, c * 0.2, 0.007, s * 0.2);
    }
    k.geo(new THREE.TorusGeometry(0.168, 0.008, 8, 40), m.paintedSteel, 0, 0.24, 0, { rx: Math.PI / 2 });
  });
}
/** A slim line of light on two wires. */
export function lamp(k: Kit, m: Mats, x: number, z: number, len: number, y: number, ceiling: number) {
  k.box(len, 0.055, 0.045, m.paintedSteel, x, y, z);
  k.box(len - 0.03, 0.004, 0.034, m.led, x, y - 0.029, z, { r: 0 });
  for (const s of [-1, 1]) k.cyl(0.0012, ceiling - y, m.black, x + s * len * 0.36, (ceiling + y) / 2, z, { seg: 5 });
}

/* ---------- small things ---------- */

export function bottle(k: Kit, glass: THREE.Material, cap: THREE.Material, x: number, y: number, z: number, s = 1) {
  k.lathe([[0, 0], [0.036, 0], [0.04, 0.006], [0.04, 0.12], [0.034, 0.142], [0.016, 0.158], [0.015, 0.178]].map(([a, b]) => [a * s, b * s] as [number, number]), glass, x, y, z);
  k.cyl(0.019 * s, 0.026 * s, cap, x, y + 0.187 * s, z);
}
export function pump(k: Kit, m: Mats, x: number, y: number, z: number) {
  k.lathe([[0, 0], [0.036, 0], [0.039, 0.006], [0.039, 0.13], [0.03, 0.15], [0.014, 0.158]], m.orange, x, y, z);
  k.cyl(0.017, 0.022, m.black, x, y + 0.168, z);
  k.cyl(0.005, 0.03, m.black, x, y + 0.192, z);
  k.box(0.018, 0.011, 0.062, m.black, x, y + 0.208, z + 0.018);
}
export function towelRoll(k: Kit, m: Mats, x: number, y: number, z: number) {
  k.cyl(0.075, 0.012, m.birch, x, y + 0.006, z, { seg: 32 });
  k.cyl(0.058, 0.235, m.towel, x, y + 0.13, z, { seg: 36 });
  k.cyl(0.008, 0.29, m.birch, x, y + 0.15, z);
}
export function towels(k: Kit, m: Mats, x: number, y: number, z: number, n = 5) {
  for (let i = 0; i < n; i++) k.box(0.3 - (i % 2) * 0.006, 0.024, 0.22, i < 2 ? m.grayTowel : m.towel, x + (i % 3) * 0.002, y + 0.013 + i * 0.024, z, { r: 0.011 });
}
/** Ten inks in clear jars: the color is the label. */
export const INKS = ["#f4f1ea", "#f5c518", "#ef7d1a", "#d92b2b", "#e0679b", "#6b3fa0", "#1c3f94", "#2b8fd6", "#2c8a4b", "#17181a"];
export function jar(k: Kit, m: Mats, ink: THREE.Material, x: number, y: number, z: number) {
  k.cyl(0.034, 0.062, ink, x, y + 0.033, z, { seg: 28 });
  k.cyl(0.0365, 0.07, m.clear, x, y + 0.036, z, { seg: 28 });
  k.cyl(0.038, 0.02, m.white, x, y + 0.081, z, { seg: 28 });
}
export function laptop(k: Kit, m: Mats, screen: THREE.Material, x: number, y: number, z: number) {
  k.box(0.32, 0.012, 0.22, m.steel, x, y + 0.008, z, { r: 0.005 });
  k.box(0.275, 0.001, 0.1, m.black, x, y + 0.0145, z - 0.035, { r: 0 });
  const tilt = -0.3, hy = y + 0.014, hz = z - 0.108;
  k.box(0.32, 0.212, 0.006, m.steel, x, hy + 0.106 * Math.cos(tilt), hz + 0.106 * Math.sin(tilt), { rx: tilt });
  k.geo(new THREE.PlaneGeometry(0.306, 0.194), screen, x, hy + 0.107 * Math.cos(tilt) + 0.0035 * Math.sin(-tilt), hz + 0.107 * Math.sin(tilt) + 0.0036, { rx: tilt });
}
