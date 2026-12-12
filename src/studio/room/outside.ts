// What the windows look out on: the Flatirons above Boulder, from the meadow, in late afternoon. Painted in code.
import * as THREE from "three";
import { canvasTexture, rng } from "../textures";

export function flatirons() {
  const tex = canvasTexture(4096, 1024, (c, w, h) => {
    const r = rng(77), base = h * 0.66, M = 92; // M: pixels to the meter on the backdrop
    const sky = c.createLinearGradient(0, 0, 0, base);
    sky.addColorStop(0, "#5f9bd8"); sky.addColorStop(0.55, "#a9cdee"); sky.addColorStop(1, "#e9f0ee");
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { // thin high cloud
      const x = r() * w, y = 40 + r() * h * 0.3, l = 200 + r() * 520, g = c.createRadialGradient(0, 0, 0, 0, 0, l);
      g.addColorStop(0, "rgba(255,255,255,.34)"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.save(); c.translate(x, y); c.rotate(-0.06); c.scale(1, 0.07 + r() * 0.06); c.fillStyle = g; c.fillRect(-l, -l, l * 2, l * 2); c.restore();
    }
    const ridge = (top: (x: number) => number, from: string, to: string, rough: number) => {
      c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 3) c.lineTo(x, top(x) + (r() - 0.5) * rough);
      c.lineTo(w, h); c.closePath();
      const g = c.createLinearGradient(0, base - 3.4 * M, 0, base); g.addColorStop(0, from); g.addColorStop(1, to);
      c.fillStyle = g; c.fill();
    };
    const hump = (x: number, at: number, wide: number, tall: number) => tall * M * Math.exp(-(((x / w - at) / wide) ** 2));
    // Bear Peak, Green Mountain and Flagstaff behind, dark with forest
    const back = (x: number) => base - 0.9 * M - hump(x, 0.2, 0.1, 2.6) - hump(x, 0.52, 0.17, 3.1) - hump(x, 0.84, 0.13, 1.2) + Math.sin(x * 0.011) * 9 + Math.sin(x * 0.031) * 5;
    ridge(back, "#5d7480", "#6e8478", 5);
    const trees = (n: number, where: (i: number) => [number, number, number], dark: string, light: string) => {
      for (let i = 0; i < n; i++) {
        const [x, y, s] = where(i);
        c.fillStyle = r() > 0.62 ? light : dark; c.globalAlpha = 0.45 + r() * 0.5;
        c.beginPath(); c.moveTo(x, y - s * 2.5); c.lineTo(x + s * 0.62, y); c.lineTo(x - s * 0.62, y); c.closePath(); c.fill();
      }
      c.globalAlpha = 1;
    };
    trees(5200, () => { const x = r() * w, t = back(x); return [x, t + r() * (base - t), 3 + r() * 4]; }, "#465f5c", "#728a78");
    // the slabs: sandstone leaning back against the mountain, each a tall blade with a lit face and a shaded edge
    const slab = (x: number, wide: number, tall: number, seed: number) => {
      const q = rng(seed), b = base - 0.62 * M, tip = [x + wide * (0.5 + q() * 0.25), b - tall * (0.9 + q() * 0.2)], L = [x, b + 14], R = [x + wide, b + 20], n = 13;
      const edge = (p: number[], e: number[], bow: number) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, j = i && i < n ? (q() - 0.5) * wide * 0.16 : 0; return [p[0] + (e[0] - p[0]) * t + j - Math.sin(t * Math.PI) * bow, p[1] + (e[1] - p[1]) * t + j * 0.6]; });
      const left = edge(L, tip, wide * 0.07), right = edge(tip, R, -wide * 0.1), path = new Path2D();
      [...left, ...right].forEach(([a, d], i) => (i ? path.lineTo(a, d) : path.moveTo(a, d))); path.closePath();
      const shade = new Path2D(); // the side turned from the sun
      [...right, ...[...right].reverse().map(([a, d]) => [a + wide * 0.1, d + wide * 0.06])].forEach(([a, d], i) => (i ? shade.lineTo(a, d) : shade.moveTo(a, d))); shade.closePath();
      c.fillStyle = "#5b4741"; c.fill(shade);
      const g = c.createLinearGradient(x, b - tall, x + wide, b); g.addColorStop(0, "#b99684"); g.addColorStop(0.5, "#a17c6c"); g.addColorStop(1, "#7d6258");
      c.fillStyle = g; c.fill(path);
      c.save(); c.clip(path);
      const dx = tip[0] - (L[0] + R[0]) / 2, dy = tip[1] - b, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      for (let i = 0; i < 420; i++) { // cracks and water streaks run down the slab
        const s = q() * wide * 1.3 + x - wide * 0.3, t = q() * tall, l = 12 + q() * tall * 0.4;
        c.strokeStyle = q() > 0.45 ? `rgba(86,52,42,${0.06 + q() * 0.22})` : `rgba(246,206,176,${0.05 + q() * 0.2})`; c.lineWidth = 0.6 + q() * 2.4;
        c.beginPath(); c.moveTo(s + ux * t, b + uy * t); c.lineTo(s + ux * (t + l) + (q() - 0.5) * 5, b + uy * (t + l)); c.stroke();
      }
      for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(80,50,42,${0.05 + q() * 0.12})`; c.lineWidth = 1 + q() * 2; const y = b - q() * tall; c.beginPath(); c.moveTo(x - 20, y); c.lineTo(x + wide + 20, y + (q() - 0.2) * 34); c.stroke(); }
      c.restore();
      for (let i = 0; i < 60; i++) { const [a, d] = (q() > 0.5 ? right : left)[1 + Math.floor(q() * (n - 1))]; trees(1, () => [a + wide * 0.1 + q() * 8, d + wide * 0.07 + q() * 12, 4 + q() * 4], "#3c5347", "#5f7a62"); }
    };
    const F = w * 0.5;
    for (const [x, wide, tall] of [[-8.2, 1.6, 1.1], [-6.3, 2.0, 1.6], [6.0, 1.7, 1.2], [7.6, 1.3, 0.8], [-4.6, 2.4, 2.2], [-2.6, 2.3, 2.7], [-0.6, 2.2, 2.5], [1.3, 2.5, 2.9], [3.4, 2.4, 2.3]]) slab(F + x * M, wide * M, tall * M, Math.round(900 + x * 31));
    // pines at their feet, then the meadow
    trees(4200, () => { const x = r() * w, t = r(); return [x, base - 0.78 * M + t * 0.8 * M + Math.sin(x * 0.006) * 12, 5 + t * 8]; }, "#34493c", "#5d7753");
    const grass = c.createLinearGradient(0, base - 10, 0, h); grass.addColorStop(0, "#b9a968"); grass.addColorStop(0.3, "#a8a35c"); grass.addColorStop(1, "#7d8a4a");
    c.fillStyle = grass; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, base - 6 + Math.sin(x * 0.004) * 11 + (r() - 0.5) * 3); c.lineTo(w, h); c.fill();
    for (let i = 0; i < 9000; i++) { const y = base + r() ** 0.8 * (h - base), s = (y - base) / (h - base); c.strokeStyle = r() > 0.5 ? "rgba(222,205,140,.3)" : "rgba(84,92,48,.28)"; c.lineWidth = 0.8 + s * 2; const x = r() * w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 5, y - 3 - s * 18); c.stroke(); }
    trees(46, () => { const t = r(); return [r() * w, base + 6 + t * 50, 13 + t * 20]; }, "#31452f", "#4f6a3f");
    // air between here and there
    const haze = c.createLinearGradient(0, base - 2.6 * M, 0, base + 10); haze.addColorStop(0, "rgba(196,214,232,.3)"); haze.addColorStop(1, "rgba(222,226,214,.42)");
    c.fillStyle = haze; c.fillRect(0, 0, w, base + 10);
  });
  tex.anisotropy = 8;
  const W = 4096 / 92, H = 1024 / 92, far = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.15, 1.15, 1.15) }));
  far.rotation.y = -Math.PI / 2;
  far.position.y = 1.25 + H * (0.66 - 0.5); // the far edge of the meadow a little under eye height
  return far;
}

/** A picture as the view: `horizon` is how far down the picture eye level is (0-1). Mirrored to the sides, and the
 *  meadow at its foot is carried on as ground up to the wall, so neither walking along the windows nor looking down
 *  from them finds an edge. `away` is how far off it stands. */
export function photoView(tex: THREE.Texture, width: number, horizon: number, eye: number, away: number) {
  const img = tex.image as HTMLImageElement, h = width * img.height / img.width, view = new THREE.Group();
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.wrapS = THREE.MirroredRepeatWrapping; tex.repeat.x = 7; tex.offset.x = -3;
  // taller than the picture: its top row of sky is drawn on upward, so there is no line where the picture stops
  const tall = new THREE.PlaneGeometry(width * 7, h * 1.8), uv = tall.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1.8);
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const far = new THREE.Mesh(tall, new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.12, 1.12, 1.12) }));
  far.rotation.y = -Math.PI / 2;
  far.position.set(away, eye + h * (horizon - 0.5) + h * 0.4, 0);
  // the ground: the picture's own foreground meadow as a tile, laid flat from the wall to where the picture's meadow begins
  const level = -0.4, c = document.createElement("canvas"); c.width = 512; c.height = 128;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, img.height * 0.8, img.width, img.height * 0.19, 0, 0, 512, 128);
  const tile = new THREE.CanvasTexture(c), deep = away + 2;
  tile.colorSpace = THREE.SRGBColorSpace; tile.anisotropy = 8; tile.wrapS = tile.wrapT = THREE.MirroredRepeatWrapping; tile.repeat.set(7, Math.round(deep / (width * 0.125))); tile.offset.x = -3;
  const lie = new THREE.Mesh(new THREE.PlaneGeometry(width * 7, deep), new THREE.MeshBasicMaterial({ map: tile, color: new THREE.Color(1.12, 1.12, 1.12) })), ground = new THREE.Group();
  lie.rotation.x = -Math.PI / 2;
  ground.add(lie);
  ground.rotation.y = -Math.PI / 2;
  ground.position.set(away - deep / 2, level, 0);
  // the sky above the picture goes on in the picture's own top colour
  const one = document.createElement("canvas"); one.width = one.height = 1;
  const og = one.getContext("2d")!;
  og.drawImage(img, 0, 0, img.width, 4, 0, 0, 1, 1);
  const px = og.getImageData(0, 0, 1, 1).data;
  view.userData.sky = new THREE.Color().setRGB(px[0] / 255, px[1] / 255, px[2] / 255, THREE.SRGBColorSpace).multiplyScalar(1.12);
  view.add(far, ground);
  return view;
}
