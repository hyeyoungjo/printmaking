// Two barens for rubbing a print by hand: a Japanese one wrapped in bamboo sheath, and a padded one with a wooden grip.
import * as THREE from "three";
import { canvasTexture, rng } from "../textures";

const shade = (g: THREE.Group) => { g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); return g; };
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Bamboo sheath: straw fibers along u, with the brown flecks and blotches of the leaf. */
const sheath = () => {
  const t = canvasTexture(1024, 256, (c, w, h) => {
    const r = rng(17);
    c.fillStyle = "#c19c5c";
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(${r() > 0.5 ? "255,236,186" : "120,82,34"},${0.05 + r() * 0.16})`; c.fillRect(0, y, w, 1 + r() * 1.5); }
    for (let i = 0; i < 26; i++) { // blotches, drawn out along the fiber
      const x = r() * w, y = r() * h, l = 40 + r() * 170;
      for (let k = 0; k < 22; k++) { c.fillStyle = `rgba(92,56,22,${0.05 + r() * 0.12})`; c.beginPath(); c.ellipse(x + (r() - 0.5) * l, y + (r() - 0.5) * 22, 8 + r() * l * 0.22, 1 + r() * 4, 0, 0, 7); c.fill(); }
    }
    for (let i = 0; i < 620; i++) { c.fillStyle = `rgba(74,44,18,${0.25 + r() * 0.5})`; c.beginPath(); c.ellipse(r() * w, r() * h, 1.5 + r() * 7, 0.6 + r() * 1.7, 0, 0, 7); c.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** Origin at the center of the rubbing face, handle up. */
export function bambooBaren() {
  const g = new THREE.Group(), R = 0.064, H = 0.009, tex = sheath();
  const leaf = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.2, roughness: 0.55, side: THREE.DoubleSide });
  const back = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.003, R - 0.003, 0.0012, 48), new THREE.MeshStandardMaterial({ color: "#101012", roughness: 0.28 }));
  back.position.y = H - 0.0012;
  // the leaf: under the disc, round its edge, and folded over the back in straight pleats
  const N = 96, M = 9, v: number[] = [], uv: number[] = [], ix: number[] = [], S = 7;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, f = (((a / (Math.PI * 2)) * S) % 1), side = Math.PI / S;
    const edge = R * (0.985 + 0.015 * Math.cos((f - 0.5) * 2 * side * 2)), inner = (0.048 * Math.cos(side)) / Math.cos((f - 0.5) * 2 * side), fold = 0.0011 * f; // each pleat lies over the one before
    const path: [number, number][] = [[edge - 0.012, 0], [edge - 0.004, 0.0002], [edge - 0.0008, 0.0022], [edge, H * 0.5], [edge - 0.0008, H - 0.001 + fold], [edge - 0.004, H + 0.0012 + fold], [(edge + inner) / 2, H + 0.0016 + fold], [inner + 0.001, H + 0.001 + fold], [inner, H]];
    path.forEach(([rad, y], k) => { v.push(Math.cos(a) * rad, y, Math.sin(a) * rad); uv.push((i / N) * 2.6, k / (M - 1) * 0.8 + Math.floor((a / (Math.PI * 2)) * S) * 0.31); });
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < M - 1; k++) { const p = i * M + k; ix.push(p, p + 1, p + M, p + 1, p + M + 1, p + M); }
  const wrap = new THREE.BufferGeometry();
  wrap.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  wrap.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  wrap.setIndex(ix);
  wrap.computeVertexNormals();
  const face = new THREE.Mesh(new THREE.CircleGeometry(R - 0.011, 40), leaf);
  face.rotation.x = Math.PI / 2;
  face.position.y = 0.0001;
  g.add(back, new THREE.Mesh(wrap, leaf), face);
  // the two ends of the leaf, twisted together into a grip across the back
  const L = 40, C = 22, hv: number[] = [], hu: number[] = [], hi: number[] = [], r = rng(3), crease = Array.from({ length: C }, () => (r() - 0.5) * 0.28);
  crease.push(crease[0]);
  for (let i = 0; i <= L; i++) {
    const s = (i / L) * 2 - 1, e = Math.abs(s), fan = smooth(0.5, 1, e), w = 0.0078 + fan * 0.026, h = 0.0074 * (1 - fan * 0.72), y = H + 0.0095 - fan * 0.0078, x = s * (R - 0.004), tie = 1 - 0.14 * Math.exp(-(((e - 0.34) / 0.05) ** 2));
    for (let k = 0; k <= C; k++) {
      const a = (k / C) * Math.PI * 2 + s * 0.9, c = 1 + crease[k] * (0.7 + 0.5 * Math.sin(s * 7 + k));
      const z = Math.cos(a) * w * c * tie + Math.sin(s * 2.2) * 0.002, out = Math.hypot(x, z) / (R - 0.0015), k2 = out > 1 ? 1 / out : 1; // the ends are tucked in at the rim
      hv.push(x * k2, y + Math.sin(a) * h * c * tie - (out > 1 ? Math.min(0.002, (out - 1) * 0.01) : 0), z * k2);
      hu.push(s * 0.9, (k / C) * 0.5);
    }
  }
  for (let i = 0; i < L; i++) for (let k = 0; k < C; k++) { const p = i * (C + 1) + k; hi.push(p, p + C + 1, p + 1, p + 1, p + C + 1, p + C + 2); }
  const grip = new THREE.BufferGeometry();
  grip.setAttribute("position", new THREE.Float32BufferAttribute(hv, 3));
  grip.setAttribute("uv", new THREE.Float32BufferAttribute(hu, 2));
  grip.setIndex(hi);
  grip.computeVertexNormals();
  g.add(new THREE.Mesh(grip, leaf));
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0078, 0.0011, 8, 26), new THREE.MeshStandardMaterial({ color: "#17120f", roughness: 0.4 }));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(s * 0.34 * (R - 0.004), H + 0.0095, Math.sin(s * 0.34 * 2.2) * 0.002);
    g.add(ring);
  }
  return shade(g);
}

export function gripBaren() {
  const g = new THREE.Group(), R = 0.049;
  const cream = new THREE.MeshStandardMaterial({ color: "#cfc4a3", roughness: 0.42, side: THREE.DoubleSide }), steel = new THREE.MeshStandardMaterial({ color: "#b9c2c4", roughness: 0.3, metalness: 0.9 });
  const lathe = (pts: [number, number][], m: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48), m);
  g.add(lathe([[0, 0], [R - 0.004, 0], [R - 0.0012, 0.0012], [R, 0.004], [R, 0.011], [0, 0.011]], new THREE.MeshStandardMaterial({ color: "#ece8de", roughness: 0.95 }))); // the pad, under cloth
  g.add(lathe([[R + 0.0002, 0.009], [R + 0.0012, 0.009], [R + 0.0012, 0.0205], [R + 0.0002, 0.0205]], steel));
  g.add(lathe([[R, 0.011], [R, 0.031], [R - 0.0012, 0.0325], [R - 0.0034, 0.0325], [R - 0.0044, 0.031], [R - 0.0056, 0.019], [0, 0.018]], cream)); // a shallow cup
  const ears = new THREE.Shape();
  ears.moveTo(-0.033, 0); ears.quadraticCurveTo(-0.027, 0.008, -0.0185, 0.034); ears.quadraticCurveTo(-0.0165, 0.041, -0.009, 0.041); ears.lineTo(0.009, 0.041); ears.quadraticCurveTo(0.0165, 0.041, 0.0185, 0.034); ears.quadraticCurveTo(0.027, 0.008, 0.033, 0);
  for (const s of [-1, 1]) {
    const geo = new THREE.ExtrudeGeometry(ears, { depth: 0.0032, bevelEnabled: true, bevelSize: 0.0007, bevelThickness: 0.0007, bevelSegments: 2, curveSegments: 10 }), p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { // curved with the cup at its foot, flat where the grip is held
      const z = p.getX(i), y = p.getY(i), d = p.getZ(i), k = 1 - smooth(0.004, 0.026, y), round = Math.sqrt(Math.max(0, R * R - z * z)) - 0.0040;
      p.setXYZ(i, s * ((R - 0.0062) * (1 - k) + round * k + d), y + 0.03 - k * 0.004, z);
    }
    if (s < 0) { const ix = geo.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, cream));
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0046, 0.0026, 18), steel);
    screw.rotation.z = -s * Math.PI / 2;
    screw.position.set(s * (R - 0.0012), 0.058, 0);
    g.add(screw);
  }
  const oak = canvasTexture(512, 128, (c, w, h) => {
    const r = rng(12);
    c.fillStyle = "#bd7c43"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) { c.strokeStyle = `rgba(${r() > 0.6 ? "226,170,110" : "96,52,20"},${0.06 + r() * 0.16})`; c.lineWidth = 0.6 + r() * 1.4; const x = r() * w, y = r() * h, l = 40 + r() * 240; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + (r() - 0.5) * 7, x + l, y + (r() - 0.5) * 5); c.stroke(); }
  });
  oak.rotation = Math.PI / 2;
  const half = R - 0.0068;
  const grip = lathe([[0, -half], [0.0105, -half], [0.0124, -half + 0.002], [0.0138, -half * 0.5], [0.0143, 0], [0.0138, half * 0.5], [0.0124, half - 0.002], [0.0105, half], [0, half]], new THREE.MeshStandardMaterial({ map: oak, roughness: 0.42 }));
  grip.rotation.z = Math.PI / 2;
  grip.position.y = 0.058;
  g.add(grip);
  return shade(g);
}
