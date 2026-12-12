// A foam brush, modelled in code: wedge-tipped foam on a birch dowel. The foam bends when it is pressed.
import * as THREE from "three";
import { canvasTexture, rng } from "../textures";

const W = 0.052, L = 0.074, T = 0.021, WEDGE = 0.019, CORE = 0.03; // meters: width, length, thickness, cut tip, how far the stiff insert reaches in
const FREE = L - CORE; // the part that can bend

const foam = () => canvasTexture(512, 512, (c, w, h) => {
  const r = rng(31);
  c.fillStyle = "#27282a";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 15000; i++) { // open cells: dark pits, with glints on their walls
    const x = r() * w, y = r() * h, s = 0.7 + r() * 1.9, v = r();
    c.fillStyle = v < 0.62 ? `rgba(8,8,9,${0.35 + r() * 0.5})` : `rgba(${95 + r() * 70},${95 + r() * 70},${98 + r() * 70},${0.18 + r() * 0.3})`;
    c.beginPath();
    c.ellipse(x, y, s, s * (0.6 + r() * 0.5), r() * 3, 0, 7);
    c.fill();
  }
});
const birch = () => canvasTexture(128, 512, (c, w, h) => {
  const r = rng(8);
  c.fillStyle = "#d9b883";
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 130; i++) {
    c.strokeStyle = `rgba(150,105,55,${0.04 + r() * 0.1})`;
    c.lineWidth = 0.5 + r() * 1.4;
    const x = r() * w, y = r() * h, len = 60 + r() * 300;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + (r() - 0.5) * 5, y + len / 2, x + (r() - 0.5) * 4, y + len);
    c.stroke();
  }
});

/** Origin at the middle of the tip, handle up. `bend(angle)` curls the foam toward +z, in radians. */
export function foamBrush() {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(W, L, T, 10, 16, 4), pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const r = rng(5), rest = new Float32Array(pos.count * 3), seen = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i) + L / 2, z = pos.getZ(i);
    const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
    const n = seen.get(key) ?? [(r() - 0.5) * 0.0004, (r() - 0.5) * 0.0004, (r() - 0.5) * 0.0004]; // torn cells: never a perfect face
    seen.set(key, n);
    const k = y < WEDGE ? 0.07 + 0.93 * (y / WEDGE) : 1;
    rest.set([x + n[0], y + n[1], z * k + n[2]], i * 3);
    const n3 = geo.attributes.normal; // the same cell size on every side
    uv.setXY(i, (Math.abs(n3.getX(i)) > 0.5 ? z : x) / 0.055, (Math.abs(n3.getY(i)) > 0.5 ? z : y) / 0.055);
  }
  const tex = foam();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const head = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2.2, roughness: 1, envMapIntensity: 0.5 }));
  const bend = (angle: number) => {
    const y0 = L - CORE, R = FREE / Math.max(1e-4, Math.abs(angle)), dir = Math.sign(angle) || 1;
    for (let i = 0; i < pos.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2] * dir, s = y0 - y;
      if (s <= 0 || Math.abs(angle) < 1e-3) { pos.setXYZ(i, x, y, z * dir); continue; }
      const a = s / R;
      pos.setXYZ(i, x, y0 - R * Math.sin(a) + z * Math.sin(a), (R * (1 - Math.cos(a)) + z * Math.cos(a)) * dir);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
  bend(0);
  const black = new THREE.MeshStandardMaterial({ color: "#141415", roughness: 0.45 });
  const core = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.004, T * 0.34), black);
  core.position.y = L + 0.0004;
  const wood = new THREE.MeshStandardMaterial({ map: birch(), roughness: 0.62 });
  const dowel = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.118, 20), wood);
  dowel.position.y = L + 0.0035 + 0.059;
  const round = new THREE.Mesh(new THREE.TorusGeometry(0.0049, 0.0009, 6, 20), wood);
  round.rotation.x = Math.PI / 2;
  round.position.y = L + 0.0035 + 0.118;
  group.add(head, core, dowel, round);
  group.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return { group, bend, head: head.material };
}
