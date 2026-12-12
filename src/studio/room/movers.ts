// Doors and drawers that open. All of them are drawn together, one draw per material, however many there are.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sfx } from "../audio";
import type { Game } from "../game";
import type { Mats } from "./materials";

interface Part { mat: keyof Mats; key: string; make: () => THREE.BufferGeometry; local: THREE.Matrix4 }
export interface Mover { base: THREE.Matrix4; parts: Part[]; ids: [THREE.BatchedMesh, number][]; kind: "drawer" | "door" | "shelf"; stack?: Mover[]; hinge: number; reach: number; size: [number, number]; open: number; proxy: THREE.Mesh; busy: boolean }

const at = (x: number, y: number, z: number, rz = 0) => new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z);
const handle = () => {
  const bar = new THREE.CylinderGeometry(0.0048, 0.0048, 0.13, 10).rotateZ(Math.PI / 2).translate(0, 0, 0.032);
  return mergeGeometries([bar, ...[-1, 1].map((s) => new THREE.CylinderGeometry(0.004, 0.004, 0.03, 8).rotateX(Math.PI / 2).translate(s * 0.053, 0, 0.017))])!;
};

export class Movers {
  private list: Mover[] = [];
  private m: Mats;
  constructor(m: Mats) { this.m = m; }

  /** A front of w x h, its middle at `base`, facing +z. `depth` is the room behind it. `paper`: a drawer with sheets in it. */
  add(kind: "drawer" | "door", base: THREE.Matrix4, w: number, h: number, depth: number, side = 1, paper = false) {
    const gap = 0.0035, fw = w - gap, fh = h - gap, parts: Part[] = [{ mat: "white", key: `f${fw.toFixed(3)}x${fh.toFixed(3)}`, make: () => new RoundedBoxGeometry(fw, fh, 0.018, 1, 0.0022), local: at(0, 0, 0) }];
    if (kind === "drawer") {
      parts.push({ mat: "chrome", key: "h", make: handle, local: at(0, Math.max(0, h / 2 - 0.07), 0.009) });
      const bw = w - 0.05, bh = Math.max(0.035, h - 0.05), t = 0.01;
      parts.push({ mat: "birch", key: `t${bw.toFixed(3)}x${bh.toFixed(3)}x${depth.toFixed(2)}`, local: at(0, -h / 2 + 0.022 + bh / 2, -0.009 - depth / 2), make: () => mergeGeometries([
        new THREE.BoxGeometry(bw, 0.006, depth).translate(0, -bh / 2 + 0.003, 0), new THREE.BoxGeometry(bw, bh, t).translate(0, 0, -depth / 2 + t / 2), new THREE.BoxGeometry(bw, bh, t).translate(0, 0, depth / 2 - t / 2),
        ...[-1, 1].map((s) => new THREE.BoxGeometry(t, bh, depth).translate(s * (bw / 2 - t / 2), 0, 0)),
      ])! });
      if (paper) parts.push({ mat: "paper", key: `p${bw.toFixed(3)}x${depth.toFixed(2)}`, local: at(0, -h / 2 + 0.036, -0.009 - depth / 2), make: () => new THREE.BoxGeometry(bw - 0.07, 0.014, depth - 0.07) });
    } else parts.push({ mat: "chrome", key: "h", make: handle, local: at(side * (w / 2 - 0.045), h / 2 - 0.13, 0.009, Math.PI / 2) });
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.05));
    proxy.visible = false;
    this.list.push({ base: base.clone(), parts, ids: [], kind, hinge: -side * w / 2, reach: depth * 0.68, size: [w, h], open: 0, proxy, busy: false });
  }

  /** A wire tray of a drying rack, hinged along its back edge. `stack`: the trays of one rack, bottom first. */
  shelf(base: THREE.Matrix4, w: number, d: number, stack: unknown[]) {
    const make = () => mergeGeometries([
      ...[-1, 1].flatMap((s) => [new THREE.BoxGeometry(w, 0.007, 0.007).translate(0, 0, s * d / 2), new THREE.BoxGeometry(0.007, 0.007, d).translate(s * w / 2, 0, 0)]),
      ...Array.from({ length: 13 }, (_, j) => new THREE.BoxGeometry(0.003, 0.003, d).translate(-w / 2 + (w / 14) * (j + 1), 0, 0)),
    ])!;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d));
    proxy.visible = false;
    const x: Mover = { base: base.clone(), parts: [{ mat: "chrome", key: `s${w.toFixed(2)}x${d.toFixed(2)}`, make, local: at(0, 0, 0) }], ids: [], kind: "shelf", stack: stack as Mover[], hinge: -d / 2, reach: 0, size: [w, d], open: 0, proxy, busy: false };
    (stack as Mover[]).push(x);
    this.list.push(x);
  }

  build(scene: THREE.Scene) {
    for (const mat of new Set(this.list.flatMap((x) => x.parts.map((p) => p.mat)))) {
      const shapes = new Map<string, THREE.BufferGeometry>();
      for (const x of this.list) for (const p of x.parts) if (p.mat === mat && !shapes.has(p.key)) { const g = p.make(); shapes.set(p.key, g.index ? g.toNonIndexed() : g); }
      const count = this.list.reduce((n, x) => n + x.parts.filter((p) => p.mat === mat).length, 0), verts = [...shapes.values()].reduce((n, g) => n + g.attributes.position.count, 0);
      const mesh = new THREE.BatchedMesh(count, verts, 0, this.m[mat]), ids = new Map<string, number>();
      for (const [key, g] of shapes) ids.set(key, mesh.addGeometry(g));
      for (const x of this.list) for (const p of x.parts) if (p.mat === mat) x.ids[x.parts.indexOf(p)] = [mesh, mesh.addInstance(ids.get(p.key)!)];
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.sortObjects = false;
      mesh.frustumCulled = mesh.perObjectFrustumCulled = false;
      scene.add(mesh);
    }
    for (const x of this.list) { scene.add(x.proxy); this.set(x, 0); }
  }
  private set(x: Mover, k: number) {
    x.open = k;
    const move = new THREE.Matrix4();
    if (x.kind === "drawer") move.makeTranslation(0, 0, k * x.reach);
    else if (x.kind === "shelf") move.makeTranslation(0, 0, x.hinge).multiply(new THREE.Matrix4().makeRotationX(-k * 1.12)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -x.hinge));
    else move.makeTranslation(x.hinge, 0, 0.009).multiply(new THREE.Matrix4().makeRotationY(Math.sign(x.hinge) * k * 1.75)).multiply(new THREE.Matrix4().makeTranslation(-x.hinge, 0, -0.009));
    const now = x.base.clone().multiply(move), q = new THREE.Matrix4();
    x.parts.forEach((p, i) => { const [mesh, id] = x.ids[i]; mesh.setMatrixAt(id, q.multiplyMatrices(now, p.local)); });
    now.decompose(x.proxy.position, x.proxy.quaternion, x.proxy.scale);
    x.proxy.updateMatrixWorld();
  }
  /** Makes each of them something you can click. */
  use(game: Game) {
    const carrying = () => game.hand.children.some((c) => !c.userData.hand && c.visible); // hands full: the room keeps out of the way
    for (const x of this.list) game.add({ obj: x.proxy, quiet: true, reach: 1.75, label: () => (x.busy || carrying() ? null : x.kind === "shelf" ? (x.open ? "Lower" : "Lift") : x.open ? "Close" : "Open"), use: () => {
      const to = x.open ? 0 : 1, i = x.stack?.indexOf(x) ?? 0;
      // a tray takes those above it up with it, and those below it down
      const all = x.stack ? x.stack.filter((y, j) => y.open !== to && (to ? j >= i : j <= i)) : [x];
      (x.kind === "shelf" ? sfx.clip : sfx.drawer)();
      for (const y of all) {
        const from = y.open, late = x.stack ? Math.abs(x.stack.indexOf(y) - i) * 0.035 : 0;
        y.busy = true;
        game.tween(0.5 + late, (k) => { const q = Math.max(0, (k * (0.5 + late) - late) / 0.5); this.set(y, from + (to - from) * (1 - (1 - q) ** 3)); }, () => { y.busy = false; game.world.relight(); game.wake(); });
      }
    } });
  }
  /** The drawer or door whose front is nearest a point of the room. */
  nearest(kind: Mover["kind"], to: THREE.Vector3) {
    let best: Mover | null = null, d = Infinity;
    for (const x of this.list) if (x.kind === kind) { const q = x.proxy.position.distanceTo(to); if (q < d) { d = q; best = x; } }
    return best!;
  }
  /** Opens or closes one without a click. */
  slide(x: Mover, to: number, game: Game, done?: () => void) {
    const from = x.open;
    sfx.drawer();
    game.tween(0.5, (k) => this.set(x, from + (to - from) * (1 - (1 - k) ** 3)), () => { game.world.relight(); done?.(); });
  }
  get count() { return this.list.length; }
}
