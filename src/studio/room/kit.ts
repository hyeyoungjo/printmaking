// Building blocks. Everything that never moves is merged into one mesh per material, so a room full of cabinets
// costs a dozen draw calls.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

interface Opt { r?: number; ry?: number; rx?: number; rz?: number; shadow?: boolean }

export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private at = new THREE.Matrix4();

  /** Everything built inside `make` is placed there: x and z in the room, turned by `ry`. */
  place(x: number, z: number, ry: number, make: () => void, y = 0) {
    const was = this.at.clone();
    this.at.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
    make();
    this.at.copy(was);
  }
  /** Where things are being placed now, for parts that are not merged. */
  local(x: number, y: number, z: number) { return this.at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)); }
  geo(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, o: Opt = {}) {
    let q = g.index ? g.toNonIndexed() : g;
    q = q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)).setPosition(x, y, z)).applyMatrix4(this.at);
    const list = this.parts.get(m) ?? [];
    list.push(q);
    this.parts.set(m, list);
  }
  /** A box with softened edges: the thin highlight along an edge is most of what makes a cabinet look real. */
  box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, o: Opt = {}) {
    const r = Math.min(o.r ?? 0.003, w / 2.1, h / 2.1, d / 2.1);
    const g = r > 0.0004 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
    meters(g, w >= d, h > Math.max(w, d));
    this.geo(g, m, x, y, z, o);
  }
  cyl(r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, o: Opt & { top?: number; seg?: number } = {}) {
    this.geo(new THREE.CylinderGeometry(o.top ?? r, r, h, o.seg ?? 20), m, x, y, z, o);
  }
  lathe(pts: [number, number][], m: THREE.Material, x = 0, y = 0, z = 0, seg = 24) {
    this.geo(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), m, x, y, z);
  }
  tube(pts: [number, number, number][], r: number, m: THREE.Material, seg = 24, closed = false) {
    this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, "centripetal"), seg, r, 10, closed), m);
  }
  /** Turns all of it into meshes. Glass casts no shadow. */
  build(scene: THREE.Scene) {
    for (const [m, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list.map(plain))!, m);
      mesh.castShadow = !m.transparent && !(m instanceof THREE.MeshBasicMaterial);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
  }
}
/** Only what every part has, so they can be merged. */
function plain(g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
  g.clearGroups();
  return g;
}
/** Texture coordinates in meters, seen from the side each face points to, with the grain along the long side. */
function meters(g: THREE.BufferGeometry, alongX: boolean, upright: boolean) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, alongX ? x : z, alongX ? z : x);
    else { const side = ax > az ? z : x; if (upright) uv.setXY(i, y, side); else uv.setXY(i, side, y); }
  }
}
