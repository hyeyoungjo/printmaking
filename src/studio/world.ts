// The room itself: walls, light and furniture. Stations add their own tools on top of it.
import * as THREE from "three";
import { FONT, canvasTexture, cloth, floor, label, plaster, wood } from "./textures";

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export const ROOM = { x0: -3.5, x1: 3.5, z0: -2.75, z1: 2.75, h: 2.8 };
export const TABLE_H = 0.9;

export const std = (color: THREE.ColorRepresentation | THREE.Texture, roughness = 0.8, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial(color instanceof THREE.Texture ? { map: color, roughness, metalness, ...extra } : { color, roughness, metalness, ...extra });

export function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}
export function cyl(r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, r2 = r, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface World {
  scene: THREE.Scene;
  solids: Rect[];
  mats: Record<"wood" | "woodDark" | "steel" | "white" | "black" | "glass" | "cork" | "enamel", THREE.MeshStandardMaterial>;
  sun: THREE.DirectionalLight;
  blind: THREE.Object3D; // scale.y 1 = down
  clock: { minute: THREE.Object3D; hour: THREE.Object3D };
  apron: THREE.Group;
  table: (x0: number, z0: number, x1: number, z1: number, top?: THREE.Material, h?: number) => THREE.Group;
  /** Redraw the shadows: call after anything that casts one has moved. */
  relight: () => void;
}

export function buildWorld(renderer: THREE.WebGLRenderer): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1c1d1f");
  const solids: Rect[] = [];
  const mats = {
    wood: std(wood("#c9a36f", "#7a5630", 1, [2, 1]), 0.62),
    woodDark: std(wood("#7b5a3c", "#3d2a18", 2, [2, 1]), 0.6),
    steel: std("#b9bfc2", 0.32, 0.85),
    white: std("#f1efe8", 0.55),
    black: std("#1d1e20", 0.85),
    glass: std("#dfeef0", 0.05, 0, { transparent: true, opacity: 0.18 }),
    cork: std("#b98d5b", 0.95),
    enamel: std("#f6f5f0", 0.25),
  };
  const add = <T extends THREE.Object3D>(o: T) => { scene.add(o); return o; };
  const { x0, x1, z0, z1, h } = ROOM, W = x1 - x0, D = z1 - z0;

  // shell
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(floor([1.4, 1.1]), 0.7));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  add(ground);
  const wall = std(plaster("#e9e6dc", 3, [3, 1.5]), 0.95), dark = std(plaster("#3a3c3f", 4, [2, 1.5]), 0.95);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std("#dddad0", 1));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = h;
  add(ceil);
  const T = 0.12; // walls are thick so the sun only comes in through the window
  add(box(W + T * 2, h, T, wall, 0, h / 2, z0 - T / 2));
  add(box(W + T * 2, h, T, wall, 0, h / 2, z1 + T / 2));
  add(box(T, h, D, wall, x0 - T / 2, h / 2, 0));
  // east wall with the window in it
  const win = { z0: -1.35, z1: 0.35, y0: 1.02, y1: 2.25 };
  add(box(T, h, win.z0 - z0, wall, x1 + T / 2, h / 2, (z0 + win.z0) / 2));
  add(box(T, h, z1 - win.z1, wall, x1 + T / 2, h / 2, (z1 + win.z1) / 2));
  add(box(T, win.y0, win.z1 - win.z0, wall, x1 + T / 2, win.y0 / 2, (win.z0 + win.z1) / 2));
  add(box(T, h - win.y1, win.z1 - win.z0, wall, x1 + T / 2, (h + win.y1) / 2, (win.z0 + win.z1) / 2));
  const frame = std("#f4f2ea", 0.5), wz = (win.z0 + win.z1) / 2, wy = (win.y0 + win.y1) / 2;
  for (const z of [win.z0, wz, win.z1]) add(box(0.06, win.y1 - win.y0, 0.05, frame, x1 + 0.02, wy, z, false));
  for (const y of [win.y0, win.y1]) add(box(0.1, 0.05, win.z1 - win.z0 + 0.1, frame, x1 + 0.02, y, wz, false));
  add(box(0.22, 0.04, win.z1 - win.z0 + 0.16, frame, x1 - 0.08, win.y0 - 0.01, wz));
  // outside: sky, and something green
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({
    map: canvasTexture(256, 256, (c, w, hh) => {
      const g = c.createLinearGradient(0, 0, 0, hh);
      g.addColorStop(0, "#9fd0ff"); g.addColorStop(0.55, "#e8f4ff"); g.addColorStop(0.56, "#9cc487"); g.addColorStop(1, "#5d9a54");
      c.fillStyle = g; c.fillRect(0, 0, w, hh);
      for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${60 + i * 2},${130 + i},70,.5)`; c.beginPath(); c.arc((i * 53) % w, hh * 0.52 + ((i * 29) % 30), 16 + (i % 5) * 6, 0, 7); c.fill(); }
    }), toneMapped: false,
  }));
  sky.rotation.y = -Math.PI / 2;
  sky.position.set(x1 + 1.6, 1.7, wz);
  add(sky);
  const blind = box(0.02, win.y1 - win.y0 + 0.06, win.z1 - win.z0 + 0.04, std(cloth("#d9d3c1", 7, [6, 6]), 0.9, 0, { side: THREE.DoubleSide }), 0, -(win.y1 - win.y0 + 0.06) / 2, 0);
  const blindTop = new THREE.Group();
  blindTop.position.set(x1 - 0.03, win.y1 + 0.03, wz);
  blindTop.add(blind);
  add(blindTop);
  add(cyl(0.03, win.z1 - win.z0 + 0.1, frame, x1 - 0.03, win.y1 + 0.05, wz)).rotation.x = Math.PI / 2;
  // door, behind where you come in
  add(box(0.9, 2.05, 0.05, std(wood("#8a9a8f", "#4c5a52", 9), 0.6), -2.5, 1.025, z1 - 0.02, false));
  add(cyl(0.025, 0.1, mats.steel, -2.15, 1.0, z1 - 0.08)).rotation.x = Math.PI / 2;
  // skirting
  for (const [w2, d2, x, z] of [[W, 0.02, 0, z0 + 0.01], [W, 0.02, 0, z1 - 0.01], [0.02, D, x0 + 0.01, 0], [0.02, D, x1 - 0.01, 0]] as const) add(box(w2, 0.09, d2, mats.woodDark, x, 0.045, z, false));

  // light
  add(new THREE.HemisphereLight("#fff4e2", "#5b5a55", 0.7));
  const sun = new THREE.DirectionalLight("#fff1d6", 4.6); // high and steep, so it falls on the table under the window
  sun.position.set(x1 + 5.1, 10.9, wz - 1.0);
  sun.target.position.set(x1 - 0.4, 0.9, wz);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -4.5; sc.right = 4.5; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 22;
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.03;
  add(sun); add(sun.target);
  const lamp = (x: number, z: number, color: string, power: number, y = 2.25, shade = "#2c3a36") => {
    const g = new THREE.Group();
    g.add(cyl(0.004, h - y - 0.1, mats.black, 0, (h - y) / 2 + 0.1, 0));
    g.add(cyl(0.2, 0.16, std(shade, 0.5, 0.3, { side: THREE.DoubleSide }), 0, 0.08, 0, 0.06, 20));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color }));
    bulb.position.y = 0.03;
    g.add(bulb);
    const p = new THREE.PointLight(color, power, 6.5, 1.6);
    p.position.y = -0.02;
    g.add(p);
    g.position.set(x, y, z);
    g.traverse((o) => { o.castShadow = false; });
    return add(g);
  };
  lamp(0.6, 0.9, "#ffe2b8", 9);
  lamp(-2.6, 0.4, "#ffe2b8", 6);
  lamp(1.2, -1.9, "#fff0d8", 6, 2.1);
  lamp(-2.2, -2.2, "#ff9a3c", 5, 1.95, "#5a2a12"); // the dim amber corner where the sensitizer is handled

  const table = (tx0: number, tz0: number, tx1: number, tz1: number, top: THREE.Material = mats.wood, th = TABLE_H) => {
    const g = new THREE.Group(), w = tx1 - tx0, d = tz1 - tz0;
    g.add(box(w, 0.045, d, top, 0, th - 0.0225, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.06, th - 0.045, 0.06, mats.woodDark, sx * (w / 2 - 0.07), (th - 0.045) / 2, sz * (d / 2 - 0.07)));
    g.add(box(w - 0.16, 0.03, d - 0.16, mats.woodDark, 0, 0.22, 0));
    g.position.set((tx0 + tx1) / 2, 0, (tz0 + tz1) / 2);
    solids.push({ x0: tx0, z0: tz0, x1: tx1, z1: tz1 });
    return add(g);
  };

  // the dark corner: a painted partition, the coating table, and flat drawers where paper dries
  add(box(0.08, h, 1.55, dark, -1.42, h / 2, z0 + 0.775));
  solids.push({ x0: -1.5, z0, x1: -1.34, z1: z0 + 1.55 });
  add(box(1.9, h, 0.02, dark, -2.45, h / 2, z0 + 0.012, false));
  add(box(0.02, h, 1.3, dark, x0 + 0.012, h / 2, z0 + 0.65, false));
  table(-2.75, z0, -1.55, z0 + 0.68, std("#4a4d50", 0.7));
  const drawers = new THREE.Group();
  drawers.add(box(0.6, 0.86, 0.95, std("#6d7472", 0.5, 0.4), 0, 0.43, 0));
  for (let i = 0; i < 3; i++) { // the top two are real: they slide (see cyano.ts and silk.ts)
    drawers.add(box(0.02, 0.13, 0.89, std("#7c8482", 0.45, 0.4), 0.3, 0.12 + i * 0.158, 0, false));
    drawers.add(box(0.025, 0.02, 0.22, mats.steel, 0.32, 0.12 + i * 0.158, 0, false));
  }
  drawers.position.set(x0 + 0.3, 0, z0 + 1.1);
  add(drawers);
  solids.push({ x0, z0: z0 + 0.6, x1: x0 + 0.62, z1: z0 + 1.6 });

  // the long sink
  const sink = new THREE.Group(), sx0 = 0.1, sx1 = 2.3, sd = 0.66, rim = TABLE_H;
  const sw = sx1 - sx0;
  sink.add(box(sw, 0.03, sd, mats.steel, 0, rim - 0.27, 0));
  sink.add(box(sw, 0.27, 0.03, mats.steel, 0, rim - 0.135, sd / 2 - 0.015));
  sink.add(box(sw, 0.27, 0.03, mats.steel, 0, rim - 0.135, -sd / 2 + 0.015));
  for (const s of [-1, 1]) sink.add(box(0.03, 0.27, sd, mats.steel, s * (sw / 2 - 0.015), rim - 0.135, 0));
  for (const s of [-1, 1]) for (const k of [-1, 1]) sink.add(box(0.05, rim - 0.27, 0.05, mats.steel, s * (sw / 2 - 0.06), (rim - 0.27) / 2, k * (sd / 2 - 0.06)));
  sink.position.set((sx0 + sx1) / 2, 0, z0 + sd / 2 + 0.02);
  add(sink);
  solids.push({ x0: sx0, z0, x1: sx1, z1: z0 + sd + 0.02 });
  add(box(sw + 0.3, 0.75, 0.012, std(canvasTexture(256, 128, (c, w, hh) => {
    c.fillStyle = "#e8ecea"; c.fillRect(0, 0, w, hh);
    c.strokeStyle = "#b9c1bf"; c.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); }
    for (let y = 0; y <= hh; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  }, [3, 1]), 0.2), (sx0 + sx1) / 2, rim + 0.4, z0 + 0.008, false));

  // under the window: where the sun does the printing
  table(x1 - 0.72, win.z0 + 0.05, x1, win.z1 - 0.05);
  // the desk with the computer and the printer
  table(x0, -0.55, x0 + 0.72, 0.95, mats.wood, 0.76);
  const stool = new THREE.Group();
  stool.add(cyl(0.17, 0.04, mats.wood, 0, 0.5, 0));
  for (let i = 0; i < 3; i++) stool.add(cyl(0.015, 0.5, mats.steel, Math.cos(i * 2.1) * 0.12, 0.25, Math.sin(i * 2.1) * 0.12));
  stool.position.set(x0 + 1.05, 0, 0.1);
  add(stool);
  solids.push({ x0: x0 + 0.86, z0: -0.09, x1: x0 + 1.24, z1: 0.29 });

  // a clock everyone can see: drying is measured on it
  const clock = new THREE.Group();
  clock.add(cyl(0.17, 0.03, mats.black, 0, 0, 0, 0.17, 28));
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.155, 28), std(label(256, 256, (c, w) => {
    c.fillStyle = "#f7f5ee"; c.fillRect(0, 0, w, w);
    c.fillStyle = "#1f2326"; c.font = `700 30px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
    for (let i = 1; i <= 12; i++) c.fillText(String(i), w / 2 + Math.sin(i * Math.PI / 6) * 98, w / 2 - Math.cos(i * Math.PI / 6) * 98);
  }), 0.6));
  face.position.z = 0.017;
  clock.add(face);
  const hand = (len: number, wid: number) => {
    const pivot = new THREE.Group(), m = box(wid, len, 0.004, mats.black, 0, len / 2 - 0.015, 0, false);
    pivot.add(m);
    pivot.position.z = 0.022;
    clock.add(pivot);
    return pivot;
  };
  const hour = hand(0.085, 0.012), minute = hand(0.13, 0.008);
  hour.rotation.z = -Math.PI * 2 * (10 / 12);
  minute.rotation.z = -Math.PI * 2 * (10 / 60);
  clock.children[0].rotation.x = Math.PI / 2;
  clock.position.set(-0.55, 2.1, z0 + 0.03);
  add(clock);

  // pegs by the door, with the aprons
  add(box(0.03, 0.1, 1.0, mats.wood, x0 + 0.015, 1.72, 1.75, false));
  for (const z of [1.4, 1.75, 2.1]) add(cyl(0.012, 0.09, mats.woodDark, x0 + 0.07, 1.72, z)).rotation.z = Math.PI / 2;
  const makeApron = (color: string) => {
    const g = new THREE.Group(), m = std(cloth(color, 5, [5, 7]), 0.95, 0, { side: THREE.DoubleSide });
    const body = new THREE.Shape();
    body.moveTo(-0.13, 0); body.lineTo(0.13, 0); body.lineTo(0.16, -0.26); body.lineTo(0.27, -0.34); body.lineTo(0.27, -0.92); body.lineTo(-0.27, -0.92); body.lineTo(-0.27, -0.34); body.lineTo(-0.16, -0.26); body.closePath();
    const cloth3 = new THREE.Mesh(new THREE.ShapeGeometry(body), m);
    cloth3.castShadow = true;
    g.add(cloth3);
    g.add(box(0.2, 0.15, 0.004, std(cloth(color, 6, [3, 3]), 1, 0, { color: "#d8d8d8" }), 0, -0.52, 0.004, false)); // pocket
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.008, 6, 20, Math.PI), m);
    strap.position.y = 0;
    g.add(strap);
    return g;
  };
  const apron = makeApron("#2f4a63");
  apron.position.set(x0 + 0.075, 1.6, 1.75);
  apron.rotation.y = Math.PI / 2;
  add(apron);
  const spare = makeApron("#7b4b3a");
  spare.position.set(x0 + 0.07, 1.6, 2.1);
  spare.rotation.y = Math.PI / 2;
  add(spare);

  // things on the walls and shelves, so it reads as a place people print in
  const samples = `${import.meta.env.BASE_URL}samples/`;
  const hang = (file: string, x: number, y: number, z: number, w: number, hh: number, ry: number) => {
    const g = new THREE.Group(), tex = new THREE.TextureLoader().load(samples + file, () => renderer.info && (scene.userData.wake?.()));
    tex.colorSpace = THREE.SRGBColorSpace;
    g.add(box(w + 0.05, hh + 0.05, 0.015, mats.woodDark, 0, 0, 0, false));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), std(tex, 0.9));
    p.position.z = 0.009;
    g.add(p);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    add(g);
  };
  hang("print-cyanotype.jpg", -0.1, 1.72, z1 - 0.012, 0.36, 0.44, Math.PI);
  hang("print-screen.jpg", -0.62, 1.68, z1 - 0.012, 0.36, 0.45, Math.PI);
  const shelf = box(1.1, 0.03, 0.2, mats.wood, -2.15, 1.55, z0 + 0.12, false);
  add(shelf);
  for (const [i, col] of ["#d8432b", "#f2b51d", "#2459b8", "#1f8a4c", "#1a1a1a"].entries()) {
    add(cyl(0.05, 0.11, mats.steel, 2.75 + (i % 3) * 0.14, 1.32 + Math.floor(i / 3) * 0.3 + 0.055, z1 - 0.14));
    add(cyl(0.051, 0.05, std(col, 0.6), 2.75 + (i % 3) * 0.14, 1.32 + Math.floor(i / 3) * 0.3 + 0.055, z1 - 0.14));
  }
  add(box(0.6, 0.025, 0.2, mats.wood, 2.9, 1.3, z1 - 0.12, false));
  add(box(0.6, 0.025, 0.2, mats.wood, 2.9, 1.6, z1 - 0.12, false));

  const relight = () => { renderer.shadowMap.needsUpdate = true; };
  return { scene, solids, mats, sun, blind: blindTop, clock: { minute, hour }, apron, table, relight };
}
