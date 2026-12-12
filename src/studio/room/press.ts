// An etching press whose parts move as the real ones do: the wheel turns the roller, the rollers carry the bed, and
// the felts are caught under the roller, lie over the plate, or fold back over the roller to make room for it.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { sfx } from "../audio";
import type { Game } from "../game";
import type { Mats } from "./materials";

const BED = { y: 0.86, len: 1.5, w: 0.62, t: 0.018 }, TOP_R = 0.085, LOW_R = 0.07, TRAVEL = 1.0;
const FELT = { len: 0.86, w: 0.55, n: 56, t: 0.0045 };

/** A strip of felt with real thickness, bent by giving each piece its own heading. */
class Felt {
  mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private lift: number;
  private short: number;
  constructor(m: THREE.Material, lift: number, short: number) {
    this.lift = lift; this.short = short;
    const g = new THREE.BufferGeometry(), n = FELT.n + 1, idx: number[] = [], uv: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) uv.push(i / FELT.n * 3, j % 2 * 2);
    for (let i = 0; i < FELT.n; i++) { const a = i * 4, b = a + 4; idx.push(a, a + 1, b + 1, a, b + 1, b, a + 2, b + 3, a + 3, a + 2, b + 2, b + 3, a + 1, a + 3, b + 3, a + 1, b + 3, b + 1, a, b + 2, a + 2, a, b, b + 2); }
    g.setAttribute("position", this.pos); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  /** `up` 0 = flat on the bed, 1 = over the roller. `x0` is where it is caught. */
  bend(up: number, x0: number) {
    const ds = (FELT.len - this.short) / FELT.n, R = TOP_R + 0.012 + this.lift * 0.8;
    // Thrown back: up around the roller, over the top, down its far side, and the rest lying on the bed behind it.
    const over = 1.5 * Math.PI * R, drop = over + R * 0.55, bend = 0.035, land = drop + bend * Math.PI / 2;
    const heading = (s: number) => (s < over ? s / R : s < drop ? 1.5 * Math.PI : s < land ? 1.5 * Math.PI - (s - drop) / bend : Math.PI);
    let x = x0, y = BED.y + BED.t / 2 + this.lift + 0.001;
    for (let i = 0; i <= FELT.n; i++) {
      const a = heading(i * ds) * up, nx = -Math.sin(a) * FELT.t, ny = Math.cos(a) * FELT.t;
      const p = i * 4, z = FELT.w / 2 - this.short * 0.3;
      this.pos.setXYZ(p, x + nx, y + ny, -z); this.pos.setXYZ(p + 1, x + nx, y + ny, z); this.pos.setXYZ(p + 2, x, y, -z); this.pos.setXYZ(p + 3, x, y, z);
      x += Math.cos(a) * ds; y += Math.sin(a) * ds;
    }
    this.pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export function press(m: Mats) {
  const group = new THREE.Group();
  const put = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = group) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  const bar = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, to?: THREE.Object3D, r = 0.006) => put(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, to);
  const rod = (r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, axis: "x" | "y" | "z" = "z", to?: THREE.Object3D, seg = 36) => {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    if (axis === "z") g.rotateX(Math.PI / 2); else if (axis === "x") g.rotateZ(Math.PI / 2);
    return put(g, mat, x, y, z, to);
  };
  const side = BED.w / 2 + 0.07, topY = BED.y + BED.t / 2 + TOP_R + 0.016, lowY = BED.y - BED.t / 2 - LOW_R;

  // the two cheeks: white plates with a window for the bearings, standing on a broad foot
  const plate = new THREE.Shape();
  plate.moveTo(-0.3, 0); plate.lineTo(0.3, 0); plate.lineTo(0.3, 0.05); plate.quadraticCurveTo(0.17, 0.1, 0.16, 0.3); plate.lineTo(0.15, 1.13); plate.quadraticCurveTo(0.15, 1.2, 0.08, 1.2); plate.lineTo(-0.08, 1.2); plate.quadraticCurveTo(-0.15, 1.2, -0.15, 1.13); plate.lineTo(-0.16, 0.3); plate.quadraticCurveTo(-0.17, 0.1, -0.3, 0.05); plate.closePath();
  const slot = new THREE.Path();
  slot.moveTo(-0.06, lowY - 0.06); slot.lineTo(-0.06, 1.09); slot.lineTo(0.06, 1.09); slot.lineTo(0.06, lowY - 0.06); slot.closePath();
  plate.holes.push(slot);
  const cheek = new THREE.ExtrudeGeometry(plate, { depth: 0.04, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 14 });
  for (const s of [-1, 1]) {
    put(cheek, m.paintedSteel, 0, 0, s * side - 0.02);
    bar(0.116, 0.13, 0.05, m.steel, 0, topY, s * side); // bearing blocks
    bar(0.116, 0.12, 0.05, m.steel, 0, lowY, s * side);
    rod(0.014, 0.2, m.chrome, 0, 1.17, s * side, "y"); // the pressure screw, with its dial and bar
    rod(0.036, 0.02, m.steel, 0, 1.225, s * side, "y");
    rod(0.0075, 0.2, m.chrome, 0, 1.268, s * side, "x");
    for (const e of [-1, 1]) put(new THREE.SphereGeometry(0.013, 14, 10), m.black, e * 0.1, 1.268, s * side);
    bar(2.46, 0.05, 0.035, m.paintedSteel, 0, BED.y - 0.085, s * (BED.w / 2 - 0.03)); // the rails the bed runs along
    for (const e of [-1, 1]) { bar(0.045, BED.y - 0.11, 0.045, m.paintedSteel, e * 1.17, (BED.y - 0.11) / 2, s * (BED.w / 2 - 0.03)); rod(0.026, 0.012, m.rubber, e * 1.17, 0.006, s * (BED.w / 2 - 0.03), "y"); }
  }
  for (const e of [-1, 1]) { bar(0.04, 0.04, BED.w - 0.06, m.paintedSteel, e * 1.17, 0.2, 0); for (const k of [0.45, 0.8, 1.1]) rod(0.022, BED.w - 0.1, m.chrome, e * k, BED.y - BED.t / 2 - 0.022, 0); }
  bar(0.06, 0.06, side * 2, m.paintedSteel, 0, 0.2, 0);
  bar(0.5, 0.02, BED.w, m.birch, 0, 0.24, 0);

  const bed = bar(BED.len, BED.t, BED.w, m.steel, 0, BED.y, 0, undefined, 0.003);
  const top = new THREE.Group(), low = new THREE.Group(), wheel = new THREE.Group();
  top.position.y = topY; low.position.y = lowY; wheel.position.set(0, topY, side + 0.11);
  group.add(top, low, wheel);
  rod(TOP_R, BED.w + 0.02, m.chrome, 0, 0, 0, "z", top, 64); rod(0.03, side * 2 + 0.24, m.steel, 0, 0, 0.06, "z", top);
  rod(LOW_R, BED.w + 0.02, m.chrome, 0, 0, 0, "z", low, 56); rod(0.026, side * 2 + 0.06, m.steel, 0, 0, 0, "z", low);
  const RIM = 0.33;
  put(new THREE.TorusGeometry(RIM, 0.0135, 14, 80), m.chrome, 0, 0, 0, wheel);
  rod(0.042, 0.06, m.steel, 0, 0, 0, "z", wheel);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, spoke = rod(0.0095, RIM - 0.03, m.chrome, Math.cos(a) * RIM / 2, Math.sin(a) * RIM / 2, 0, "x", wheel, 14);
    spoke.rotation.z = a;
    rod(0.0125, 0.1, m.birch, Math.cos(a) * RIM, Math.sin(a) * RIM, 0.062, "z", wheel, 18);
  }
  const wool = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
  const felts = [new Felt(wool("#f6f3ea"), 0, 0.05), new Felt(wool("#ddd6c4"), 0.005, 0.02), new Felt(wool("#efece3"), 0.01, 0)];
  felts.forEach((f) => group.add(f.mesh));

  const solid = new THREE.MeshBasicMaterial();
  const ghost = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, solid); o.visible = false; group.add(o); return o; };
  // The wheel answers only on its rim, so the felts behind it can still be reached.
  const wheelAim = ghost(new THREE.TorusGeometry(RIM, 0.06, 6, 24)), feltAim = ghost(new THREE.BoxGeometry(FELT.len, 0.1, FELT.w));
  wheelAim.position.copy(wheel.position);

  let run = 0, up = 0; // run 0 = the bed out to the right, 1 = through to the left
  const pose = () => {
    const s = TRAVEL * (0.5 - run);
    bed.position.x = s;
    top.rotation.z = -(s - 0.5) / TOP_R; wheel.rotation.z = top.rotation.z;
    low.rotation.z = (s - 0.5) / LOW_R;
    const x0 = s - 0.5;
    felts.forEach((f) => f.bend(up, x0));
    if (up > 0.5) feltAim.position.set(-0.08, topY + 0.12, 0); else feltAim.position.set(x0 + FELT.len / 2 + 0.06, BED.y + 0.05, 0);
    feltAim.scale.set(up > 0.5 ? 0.45 : 0.95, up > 0.5 ? 3 : 1, 1);
  };
  pose();
  /** For a plate brought to be printed: `job` takes over the wheel until the print is made. */
  const ctl = {
    bed, plateAt: new THREE.Vector3(-0.08, BED.t / 2 + 0.0005, 0), // on the bed, under where the felts lie
    job: null as null | (() => void), // called when the bed has gone through and come back
    felts: (_to: number, _done?: () => void) => {}, busy: () => false,
  };
  const use = (game: Game) => {
    let busy = false;
    const ease = (k: number) => k * k * (3 - 2 * k), done = () => { busy = false; game.world.relight(); game.wake(); };
    const lift = (to: number, then = done) => { const from = up; busy = true; sfx.cloth(); game.tween(0.9, (k) => { up = from + (to - from) * ease(k); pose(); }, () => { busy = false; then(); }); };
    const go = (to: number, then = done) => { const from = run; busy = true; sfx.drawer(); game.tween(3.2, (k) => { run = from + (to - from) * ease(k); pose(); }, () => { busy = false; then(); }); };
    const turn = () => {
      if (ctl.job) { const job = ctl.job; ctl.job = null; go(1, () => go(0, () => lift(1, () => { done(); job(); }))); return; } // through, back, and the felts thrown over
      go(run > 0.5 ? 0 : 1);
    };
    ctl.felts = (to, then) => lift(to, () => { done(); then?.(); });
    ctl.busy = () => busy;
    game.add({ obj: wheelAim, reach: 2.4, label: () => (busy ? null : "Turn the wheel"), use: () => (up > 0 ? lift(0, turn) : turn()) });
    game.add({ obj: feltAim, reach: 2, label: () => (busy || run > 0.01 || ctl.job ? null : up > 0.5 ? "Lay the felts down" : "Lift the felts"), use: () => lift(up > 0.5 ? 0 : 1) });
  };
  return { group, use, ctl };
}
export type PressControl = ReturnType<typeof press>["ctl"];
