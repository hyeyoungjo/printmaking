// The new studio: walls, light and furniture, all read from the plan.
import * as THREE from "three";
import { canvasTexture, cloth } from "../textures";
import type { Rect, World } from "../world";
import { shadeFilm, type Block } from "./ao";
import { INKS, TOP, bottle, counter, drawers, jar, lamp, laptop, pump, rack, sink, stool, table, towelRoll, towels } from "./furniture";
import { Kit } from "./kit";
import { materials } from "./materials";
import { mirror } from "./mirror";
import { stand } from "./models";
import { DARK, DOOR, HALL, ITEMS, SIZE, WINDOWS, wx, wz, type Item } from "./plan";

export interface Room extends World {
  /** Opens the curtain near it, and swaps white light for red behind it. Call each frame; true while something moves. */
  tick: (dt: number, at: THREE.Vector3) => boolean;
  ready: Promise<void>; // the model files
}
const T = 0.12, H = SIZE.h;

export function buildRoom(renderer: THREE.WebGLRenderer): Room {
  const scene = new THREE.Scene();
  const m = materials(), k = new Kit(), solids: Rect[] = [];
  scene.background = new THREE.Color("#d9d5cc");
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps whites white and inks their own color
  renderer.toneMappingExposure = 1;
  const add = <O extends THREE.Object3D>(o: O) => { scene.add(o); return o; };
  const X0 = wx(0), X1 = wx(SIZE.w), Z0 = wz(0), Z1 = wz(SIZE.d);
  const dark = { x0: wx(DARK.x), x1: wx(DARK.x + DARK.w), z0: wz(DARK.y), z1: wz(DARK.y + DARK.d) };
  const hall = { x0: wx(HALL.x), x1: wx(HALL.x + HALL.w), z0: wz(HALL.y), z1: wz(HALL.y + HALL.d) };
  const door = { x0: wx(DOOR.x0), x1: wx(DOOR.x1), h: 2.15 };

  /* shell */
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, up: boolean, mat: THREE.Material) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (z1 - z0));
    const p = new THREE.Mesh(g, mat);
    p.rotation.x = up ? -Math.PI / 2 : Math.PI / 2;
    p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    p.receiveShadow = true;
    add(p);
  };
  slab(X0, X1, Z0, hall.z1, 0, true, m.floor);
  slab(X0, X1, Z0, Z1 + T, H, false, m.ceiling);
  slab(hall.x0, hall.x1, Z1, hall.z1, H, false, m.ceiling);
  slab(dark.x0, dark.x1, Z1 + T, dark.z1, H - 0.4, false, m.darkWall);
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = H, mat: THREE.Material = m.wall) => k.box(x1 - x0, y1 - y0, z1 - z0, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, { r: 0 });
  wall(X0 - T, X1 + T, Z0 - T, Z0);
  wall(X0 - T, X0, Z0, hall.z1 + T);
  const w0 = wz(WINDOWS.y0), w1 = wz(WINDOWS.y1);
  wall(X1, X1 + T, Z0, w0); wall(X1, X1 + T, w1, Z1 + T);
  wall(X1, X1 + T, w0, w1, 0, WINDOWS.sill); wall(X1, X1 + T, w0, w1, WINDOWS.top, H);
  // between the room and the darkroom: painted on each side
  wall(hall.x1, door.x0, Z1, Z1 + T / 2); wall(door.x1, X1, Z1, Z1 + T / 2); wall(door.x0, door.x1, Z1, Z1 + T / 2, door.h, H);
  wall(dark.x0, door.x0, Z1 + T / 2, Z1 + T, 0, H, m.darkWall); wall(door.x1, dark.x1, Z1 + T / 2, Z1 + T, 0, H, m.darkWall); wall(door.x0, door.x1, Z1 + T / 2, Z1 + T, door.h, H, m.darkWall);
  wall(dark.x0 - T, dark.x0, Z1 + T / 2, dark.z1 + T, 0, H, m.darkWall); wall(dark.x1, dark.x1 + T, Z1 + T / 2, dark.z1 + T, 0, H, m.darkWall); wall(dark.x0, dark.x1, dark.z1, dark.z1 + T, 0, H, m.darkWall);
  wall(hall.x1, hall.x1 + T, Z1 + T / 2, hall.z1 + T); wall(hall.x0, hall.x1, hall.z1, hall.z1 + T);
  // the way in
  k.box(0.94, 2.1, 0.04, m.birch, hall.x0 + 0.8, 1.05, hall.z1 - 0.015);
  k.cyl(0.009, 0.14, m.chrome, hall.x0 + 1.16, 1.02, hall.z1 - 0.07, { rz: Math.PI / 2 });
  // skirting
  for (const [a, b, z] of [[hall.x1, door.x0, Z1 - 0.006], [door.x1, X1, Z1 - 0.006]]) k.box(b - a, 0.07, 0.012, m.white, (a + b) / 2, 0.035, z);
  k.box(0.012, 0.07, hall.z1 - wz(4.2), m.white, X0 + 0.006, 0.035, (hall.z1 + wz(4.2)) / 2);
  k.box(0.012, 0.07, wz(6.45) - wz(0.75), m.white, X1 - 0.006, 0.035, (wz(6.45) + wz(0.75)) / 2);

  /* windows: white frames, and a bright soft day behind them */
  const n = WINDOWS.panes, wh = WINDOWS.top - WINDOWS.sill, wy = (WINDOWS.top + WINDOWS.sill) / 2;
  for (let i = 0; i <= n; i++) k.box(0.07, wh, 0.05, m.paintedSteel, X1 + 0.05, wy, w0 + ((w1 - w0) / n) * i);
  for (const y of [WINDOWS.sill, WINDOWS.top]) k.box(0.07, 0.05, w1 - w0 + 0.05, m.paintedSteel, X1 + 0.05, y, (w0 + w1) / 2);
  k.box(0.2, 0.03, w1 - w0 + 0.1, m.birch, X1 - 0.03, WINDOWS.sill + 0.015, (w0 + w1) / 2);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: canvasTexture(512, 284, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#cfe6fb"); g.addColorStop(0.6, "#f6fbff"); g.addColorStop(1, "#eef3e6");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.filter = "blur(9px)";
    for (let i = 0; i < 70; i++) { const a = (i * 137.5) % w, b = h * (0.66 + ((i * 53) % 30) / 90); c.fillStyle = `rgba(${120 + (i % 7) * 11},${160 + (i % 5) * 12},${110 + (i % 4) * 10},.55)`; c.beginPath(); c.arc(a, b, 14 + (i % 6) * 7, 0, 7); c.fill(); }
  }), color: new THREE.Color(1.5, 1.5, 1.5) }));
  sky.rotation.y = -Math.PI / 2;
  sky.position.set(X1 + 2.2, 1.9, (w0 + w1) / 2);
  add(sky);

  /* furniture */
  const blocks: Block[] = [];
  const turnOf = (f: Item["front"]) => [0, -Math.PI / 2, Math.PI, Math.PI / 2][f];
  const spot = (id: string) => { const i = ITEMS[id]; return { x: wx(i.x + i.w / 2), z: wz(i.y + i.d / 2), ry: turnOf(i.front), w: i.front % 2 ? i.d : i.w, d: i.front % 2 ? i.w : i.d }; };
  /** Puts small things on an item: x along it, z toward you, from the middle of its top. */
  const on = (id: string, make: () => void) => { const s = spot(id); k.place(s.x, s.z, s.ry, make, TOP); };
  const models: Promise<unknown>[] = [], mirrors: THREE.Object3D[] = [];
  for (const [id, it] of Object.entries(ITEMS)) {
    const s = spot(id), r = { x0: wx(it.x), z0: wz(it.y), x1: wx(it.x + it.w), z1: wz(it.y + it.d) };
    if (it.kind !== "hooks" && it.kind !== "board") {
      solids.push(r);
      const open = it.kind === "rack" ? 0.4 : it.kind === "press" ? 0.7 : 1; // how much light it stops
      if (it.kind !== "mirror") blocks.push({ ...r, y0: 0, y1: it.kind === "rack" ? 1.5 : it.kind === "press" ? 1.1 : TOP, a: open });
    }
    k.place(s.x, s.z, s.ry, () => {
      if (it.kind === "counter") counter(k, m, s.w, s.d);
      if (it.kind === "drawers") drawers(k, m, s.w, s.d);
      if (it.kind === "table") table(k, m, s.w, s.d);
      if (it.kind === "sink") sink(k, m, s.w, s.d, 0.26, [-s.w / 4, s.w / 4]);
      if (it.kind === "shallow") sink(k, m, s.w, s.d, 0.1, [0]);
      if (it.kind === "rack") rack(k, m, s.w, s.d);
      if (it.kind === "board") {
        k.box(s.w, 1.15, 0.018, m.birch, 0, 1.62, -0.055);
        k.box(s.w - 0.05, 1.1, 0.004, m.white, 0, 1.62, -0.044);
      }
      if (it.kind === "hooks") {
        k.box(s.w, 0.09, 0.02, m.birch, 0, 1.72, -0.06);
        for (let i = 0; i < 4; i++) k.cyl(0.011, 0.06, m.chrome, -s.w / 2 + s.w * (i + 0.5) / 4, 1.725, -0.025, { rx: Math.PI / 2 });
      }
      if (it.kind === "mirror") {
        k.box(s.w, 1.86, 0.025, m.birch, 0, 1.03, -s.d / 2 + 0.0125);
        // a low bench: somewhere to sit, and it keeps you an arm's length from the glass
        k.box(s.w, 0.034, 0.3, m.birch, 0, 0.42, s.d / 2 - 0.16);
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl(0.011, 0.4, m.paintedSteel, a * (s.w / 2 - 0.05), 0.2, s.d / 2 - 0.16 + b * 0.11);
      }
    });
    if (it.kind === "press") models.push(stand(scene, "press", { w: s.w * 0.8 }, s.x, 0, s.z, s.ry));
    if (it.kind === "uv") models.push(stand(scene, "unit", { w: s.w }, s.x, 0, s.z, s.ry));
    if (it.kind === "mirror") {
      const g = mirror(s.w - 0.05, 1.8);
      g.position.set(s.x - s.d / 2 + 0.027, 1.03, s.z);
      g.rotation.y = s.ry;
      mirrors.push(add(g));
    }
  }

  /* what stands on it */
  const screen = new THREE.MeshBasicMaterial({ map: canvasTexture(256, 160, (c, w, h) => { c.fillStyle = "#f7f6f2"; c.fillRect(0, 0, w, h); c.fillStyle = "#1f5fa8"; c.fillRect(82, 22, 92, 116); c.fillStyle = "#fff"; c.beginPath(); c.arc(128, 80, 30, 0, 7); c.fill(); c.fillStyle = "#e3e1da"; c.fillRect(0, 0, w, 10); }) });
  on("desk", () => laptop(k, m, screen, 0.36, 0, 0.04));
  const desk = spot("desk");
  models.push(stand(scene, "printer", { w: 0.46 }, desk.x - 0.02, TOP, desk.z + 0.4, desk.ry));
  const inks = INKS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }));
  on("ink", () => {
    // a shelf for the ten inks, and the stone they are rolled out on
    k.box(1.5, 0.028, 0.16, m.birch, 0, 0.5, -0.29);
    for (const s of [-1, 1]) k.box(0.02, 0.1, 0.14, m.paintedSteel, s * 0.6, 0.44, -0.29);
    inks.forEach((c, i) => jar(k, m, c, -0.6 + i * 0.133, 0.514, -0.29));
    k.box(0.6, 0.008, 0.42, m.glass, 0.1, 0.005, 0.08, { r: 0 });
    k.box(0.6, 0.007, 0.002, m.glassEdge, 0.1, 0.004, 0.29, { r: 0 });
    towelRoll(k, m, -0.78, 0, -0.12);
  });
  const ink = spot("ink");
  models.push(stand(scene, "brayer", { w: 0.17 }, ink.x + 0.56, TOP, ink.z + 0.05, 0.5));
  on("sink", () => { pump(k, m, 0, 0, -0.31); towelRoll(k, m, 0.98, 0.0, -0.31); });
  on("blot", () => {
    towels(k, m, -0.85, 0, -0.14, 6); towels(k, m, -0.5, 0, -0.14, 4); towelRoll(k, m, 0.95, 0, -0.18);
    k.box(0.95, 0.012, 0.6, m.towel, 0.15, 0.006, 0.02, { r: 0.006 });
  });
  on("soak", () => pump(k, m, 0.95, 0, -0.31));
  on("silk", () => towelRoll(k, m, 0.76, 0, -0.3)); on("gel", () => towelRoll(k, m, 0.76, 0, -0.3)); on("plexi", () => towels(k, m, 0.68, 0, -0.26, 4));
  on("chem", () => { for (let i = 0; i < 5; i++) bottle(k, m.amber, i % 2 ? m.white : m.black, -0.6 + i * 0.12, 0, -0.2, i > 2 ? 1.25 : 1); towels(k, m, 0.55, 0, -0.1, 4); });
  on("coat", () => { for (let i = 0; i < 2; i++) bottle(k, m.amber, i ? m.white : m.black, 0.5 + i * 0.11, 0, -0.2); });
  const coat = spot("coat"), em = spot("emulsion");
  models.push(stand(scene, "hake", { d: 0.23 }, coat.x + 0.2, TOP, coat.z - 0.05, 0.4));
  models.push(stand(scene, "fan", { h: 0.42 }, em.x + 0.62, TOP, em.z + 0.05, Math.PI - 0.5));
  models.push(stand(scene, "plant", { h: 0.75 }, wx(9.8), WINDOWS.sill - 0.22, w0 + 0.16, -Math.PI / 2));
  models.push(stand(scene, "plant", { h: 0.62 }, wx(0.2), 1.5, wz(0.2), 0.8));
  k.box(0.3, 0.026, 0.3, m.birch, wx(0.15), 1.86, wz(0.15));
  for (const [x, y] of [[2.9, 3.2], [4.75, 3.25], [7.4, 3.25], [3.0, 5.8], [5.3, 5.75], [7.3, 5.8], [1.15, 1.55]]) { stool(k, m, wx(x), wz(y)); blocks.push({ x0: wx(x) - 0.17, z0: wz(y) - 0.17, x1: wx(x) + 0.17, z1: wz(y) + 0.17, y0: 0.6, y1: 0.66, a: 0.9 }); solids.push({ x0: wx(x) - 0.13, z0: wz(y) - 0.13, x1: wx(x) + 0.13, z1: wz(y) + 0.13 }); }

  // prints on the board
  const loadTex = new THREE.TextureLoader();
  const pin = (file: string, dx: number, w: number, h: number) => {
    const tex = loadTex.load(`${import.meta.env.BASE_URL}samples/${file}`, () => scene.userData.wake?.());
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })), b = spot("board");
    p.position.set(X1 - 0.027 - 0.0, 1.64, b.z + dx);
    p.rotation.y = -Math.PI / 2;
    p.receiveShadow = true;
    add(p);
  };
  pin("print-cyanotype.jpg", -0.45, 0.5, 0.62); pin("print-screen.jpg", 0.4, 0.5, 0.62);

  // aprons on the hooks: one hook is empty, because you are wearing that one
  const hooks = spot("hooks");
  for (const i of [0, 2]) models.push(stand(scene, "apron", { h: 0.98 }, X0 + 0.085, 0.765, hooks.z + hooks.w / 2 - hooks.w * (i + 0.5) / 4, Math.PI / 2)
    .then((g) => g?.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.setRGB(0.74, 0.8, 1); }))); // toward the canvas you are wearing
  // plants and textures for the plexiglass plate, in their boxes
  const plexi = spot("plexi");
  models.push(stand(scene, "boxplants", { w: 0.36 }, plexi.x - 0.1, TOP, plexi.z + 0.2, Math.PI), stand(scene, "boxtextures", { w: 0.36 }, plexi.x + 0.32, TOP, plexi.z + 0.2, Math.PI));

  /* light: the day from the right, lines of LED above, and red behind the curtain */
  const white: [THREE.Light, number][] = [], red: [THREE.Light, number][] = [];
  const lit = <L extends THREE.Light>(list: [THREE.Light, number][], l: L) => { list.push([l, l.intensity]); return add(l); };
  lit(white, new THREE.HemisphereLight("#f1f5ff", "#d6cfc5", 0.8));
  const sun = lit(white, new THREE.DirectionalLight("#fff0da", 3.1));
  sun.position.set(X1 + 6, 6.4, wz(0.2)); sun.target.position.set(wx(7.2), 0, wz(2.6));
  const above = lit(white, new THREE.DirectionalLight("#fffdf8", 0.8)); // stands for all the lamps together: soft shadows straight down
  above.position.set(wx(5) + 0.8, 8, wz(3.6) + 0.5); above.target.position.set(wx(5), 0, wz(3.6));
  for (const [l, size, r] of [[sun, 2048, 2.2], [above, 2048, 5]] as const) {
    l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.radius = r; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.025;
    const c = l.shadow.camera; c.left = -6.5; c.right = 6.5; c.top = 5.5; c.bottom = -5.5; c.near = 0.5; c.far = 20;
    add(l.target);
  }
  for (const [x, y] of [[3.4, 4.5], [6.8, 4.5], [5, 1.3]]) { const p = lit(white, new THREE.PointLight("#fffaf3", 2.1, 8, 1.6)); p.position.set(wx(x), 2.1, wz(y)); }
  for (const [x, y, len] of [[3.6, 4.05, 2], [6.6, 4.05, 2], [3.6, 4.95, 2], [6.6, 4.95, 2], [4.5, 1.15, 2], [8.4, 1.15, 1.7]]) lamp(k, m, wx(x), wz(y), len, 2.35, H);
  k.box(0.1, 0.3, 0.035, m.paintedSteel, wx(5.6), 1.95, dark.z1 - 0.02, { r: 0.012 });
  k.box(0.075, 0.24, 0.004, m.red, wx(5.6), 1.95, dark.z1 - 0.039, { r: 0 });
  const r1 = lit(red, new THREE.PointLight("#ff2312", 4.5, 6, 1.1)); r1.position.set(wx(5.6), 1.95, dark.z1 - 0.25);
  const r2 = lit(red, new THREE.HemisphereLight("#ff3a22", "#c01a0c", 1.1));
  r2.position.set(0, 1, 0);

  /* the curtain */
  const cw = door.x1 - door.x0 + 0.16, cg = new THREE.PlaneGeometry(cw, door.h + 0.02, 90, 1);
  for (let i = 0; i < cg.attributes.position.count; i++) cg.attributes.position.setZ(i, Math.sin((cg.attributes.position.getX(i) / cw) * Math.PI * 2 * 11) * 0.028);
  cg.translate(cw / 2, 0, 0); cg.computeVertexNormals();
  const curtain = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ map: cloth("#3a3634", 9, [8, 12]), roughness: 1, side: THREE.DoubleSide }));
  curtain.position.set(door.x0 - 0.08, door.h / 2 + 0.02, Z1 - 0.05);
  curtain.receiveShadow = true;
  add(curtain);
  k.cyl(0.011, cw + 0.16, m.chrome, (door.x0 + door.x1) / 2, door.h + 0.045, Z1 - 0.05, { rz: Math.PI / 2 });

  k.build(scene);

  /* shade in the corners and under things */
  blocks.push({ x0: X0 - 1, x1: X0, y0: 0, y1: H, z0: Z0, z1: hall.z1, a: 1 }, { x0: X1, x1: X1 + 1, y0: 0, y1: H, z0: Z0, z1: Z1, a: 1 }, { x0: X0, x1: X1, y0: 0, y1: H, z0: Z0 - 1, z1: Z0, a: 1 },
    { x0: hall.x1, x1: X1, y0: 0, y1: H, z0: Z1, z1: Z1 + T, a: 1 }, { x0: X0, x1: X1, y0: -1, y1: 0, z0: Z0, z1: hall.z1, a: 1 }, { x0: X0, x1: X1, y0: H, y1: H + 1, z0: Z0, z1: hall.z1, a: 1 },
    { x0: dark.x0 - T, x1: dark.x0, y0: 0, y1: H, z0: Z1, z1: dark.z1, a: 1 }, { x0: dark.x1, x1: dark.x1 + T, y0: 0, y1: H, z0: Z1, z1: dark.z1, a: 1 }, { x0: dark.x0, x1: dark.x1, y0: 0, y1: H, z0: dark.z1, z1: dark.z1 + 1, a: 1 });
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), px = v(1, 0, 0), py = v(0, 1, 0), pz = v(0, 0, 1);
  const film = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, w: number, h: number, s: number, skip?: (s: number, t: number) => boolean) => add(shadeFilm(o, a, b, n, w, h, blocks, s, skip));
  film(v(X0, 0, Z0), px, pz, py, SIZE.w, SIZE.d, 0.95);
  film(v(hall.x0, 0, Z1), px, pz, py, HALL.w, HALL.d, 0.95); film(v(dark.x0, 0, Z1 + T), px, pz, py, DARK.w, DARK.d - T, 0.95);
  film(v(X0, H, Z0), px, pz, v(0, -1, 0), SIZE.w, SIZE.d, 0.4);
  film(v(X0, 0, Z0), px, py, pz, SIZE.w, H, 0.5);
  film(v(X0, 0, Z0), pz, py, px, hall.z1 - Z0, H, 0.5, (s, t) => s > wz(5.97) - Z0 && s < wz(6.73) - Z0 && t < 2);
  film(v(X1, 0, Z0), pz, py, v(-1, 0, 0), SIZE.d, H, 0.5, (s, t) => s > w0 - Z0 - 0.06 && s < w1 - Z0 + 0.06 && t > WINDOWS.sill - 0.03 && t < WINDOWS.top + 0.03);
  film(v(hall.x1, 0, Z1), px, py, v(0, 0, -1), X1 - hall.x1, H, 0.5, (s, t) => s > door.x0 - hall.x1 && s < door.x1 - hall.x1 && t < door.h);

  const floors: Rect[] = [{ x0: X0, x1: X1, z0: Z0, z1: Z1 }, { x0: hall.x0, x1: hall.x1, z0: Z1 - 1, z1: hall.z1 }, { x0: door.x0, x1: door.x1, z0: Z1 - 1, z1: Z1 + 1 }, { x0: dark.x0, x1: dark.x1, z0: Z1 + T, z1: dark.z1 }];
  let open = 0, night = 0;
  let dayEnv: THREE.Texture | null = null, darkEnv: THREE.Texture | null = null;
  const env = 0.62, apply = () => {
    for (const [l, i] of white) l.intensity = i * (1 - night); // dimmed, never removed: changing the number of lights rebuilds every shader
    for (const [l, i] of red) l.intensity = i * night;
    if (dayEnv && darkEnv) { scene.environment = night > 0.5 ? darkEnv : dayEnv; scene.environmentIntensity = env * Math.abs(1 - night * 2); }
    else scene.environmentIntensity = env * (1 - night);
    curtain.scale.x = 1 - open * 0.8;
    curtain.scale.z = 1 + open * 1.4;
  };
  apply();
  /** Steel and glass should reflect this room, not a stock one: looked at once from each side of the curtain. */
  const reflect = () => {
    mirrors.forEach((g) => { g.visible = false; });
    const p = new THREE.PMREMGenerator(renderer), was = night, see = (n: number, at: THREE.Vector3) => { night = n; apply(); return p.fromScene(scene, 0, 0.1, 30, { size: 256, position: at }).texture; };
    renderer.shadowMap.needsUpdate = true;
    const a = see(0, v(wx(4.6), 2.2, wz(1.6))), b = see(1, v(wx(5.5), 1.6, wz(8)));
    dayEnv = a; darkEnv = b; night = was;
    p.dispose();
    mirrors.forEach((g) => { g.visible = true; });
    apply();
  };
  const ease = (x: number, to: number, dt: number) => (Math.abs(to - x) < 0.004 ? to : x + (to - x) * Math.min(1, dt * 6));
  const tick = (dt: number, at: THREE.Vector3) => {
    const near = at.x > door.x0 - 0.5 && at.x < door.x1 + 0.5 && Math.abs(at.z - Z1) < 1.05, inside = at.z > Z1 + 0.02 && at.x > hall.x1;
    const o = ease(open, near ? 1 : 0, dt), d = ease(night, inside ? 1 : 0, dt);
    if (o === open && d === night) return false;
    open = o; night = d;
    apply();
    return true;
  };

  // What the old stations ask of a room. They get real places as each one moves in.
  const old = { wood: m.birch, woodDark: m.plinth, steel: m.steel, white: m.white, black: m.black, glass: m.glass, cork: m.birch, enamel: m.paintedSteel };
  return {
    scene, solids, floors, mats: old, sun, blind: new THREE.Object3D(), clock: { minute: new THREE.Object3D(), hour: new THREE.Object3D() }, apron: new THREE.Group(),
    table: () => new THREE.Group(), named: (at, from) => at.z > Z1 === from.z > Z1 && Math.hypot(at.x - from.x, at.z - from.z) < 3.2, relight: () => { renderer.shadowMap.needsUpdate = true; }, tick, ready: Promise.all(models).then(reflect),
  };
}

