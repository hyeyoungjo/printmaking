// Soft shade where surfaces meet: how much of the room each point of the floor and walls can see, worked out once
// at the start by casting rays against the furniture as plain boxes, then laid over the surface as a dark film.
import * as THREE from "three";

export interface Block { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; a: number } // a: how solid, 0-1
const REACH = 1.5, CELL = 0.075;

/** Rays over the hemisphere, denser toward the normal, as light arrives. */
function rays(n: number) {
  const out: [number, number, number][] = [];
  for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996; out.push([Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)]); }
  return out;
}
const DIRS = rays(40);

/** A w x h surface from `o`, spanned by `u` and `v`, facing `n`. `skip` leaves holes (windows, doors) clear. */
export function shadeFilm(o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, n: THREE.Vector3, w: number, h: number, blocks: Block[], strength: number, skip?: (s: number, t: number) => boolean) {
  const nx = Math.max(2, Math.round(w / CELL)), ny = Math.max(2, Math.round(h / CELL)), data = new Uint8Array(nx * ny * 4);
  const dirs = DIRS.map(([a, b, c]) => [u.x * a + v.x * b + n.x * c, u.y * a + v.y * b + n.y * c, u.z * a + v.z * b + n.z * c]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = (i + 0.5) / nx * w, t = (j + 0.5) / ny * h, at = (j * nx + i) * 4;
    data[at] = 30; data[at + 1] = 23; data[at + 2] = 17;
    if (skip?.(s, t)) continue;
    const px = o.x + u.x * s + v.x * t + n.x * 0.004, py = o.y + u.y * s + v.y * t + n.y * 0.004, pz = o.z + u.z * s + v.z * t + n.z * 0.004;
    let shut = 0;
    for (const [dx, dy, dz] of dirs) {
      let best = 0;
      for (const b of blocks) {
        let t0 = 0, t1 = REACH;
        const ax = (b.x0 - px) / dx, bx = (b.x1 - px) / dx; t0 = Math.max(t0, Math.min(ax, bx)); t1 = Math.min(t1, Math.max(ax, bx)); if (t0 > t1) continue;
        const ay = (b.y0 - py) / dy, by = (b.y1 - py) / dy; t0 = Math.max(t0, Math.min(ay, by)); t1 = Math.min(t1, Math.max(ay, by)); if (t0 > t1) continue;
        const az = (b.z0 - pz) / dz, bz = (b.z1 - pz) / dz; t0 = Math.max(t0, Math.min(az, bz)); t1 = Math.min(t1, Math.max(az, bz)); if (t0 > t1) continue;
        const f = 1 - t0 / REACH;
        best = Math.max(best, f * b.a);
      }
      shut += best;
    }
    data[at + 3] = Math.min(255, 255 * strength * (shut / dirs.length));
  }
  const tex = new THREE.DataTexture(data, nx, ny);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const g = new THREE.BufferGeometry(), p = (s: number, t: number) => [o.x + u.x * s + v.x * t + n.x * 0.0025, o.y + u.y * s + v.y * t + n.y * 0.0025, o.z + u.z * s + v.z * t + n.z * 0.0025];
  g.setAttribute("position", new THREE.Float32BufferAttribute([...p(0, 0), ...p(w, 0), ...p(w, h), ...p(0, h)], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
}
