// The new studio: walls, light and furniture, all read from the plan.
import * as THREE from "three";
import { cloth } from "../textures";
import type { Rect, World } from "../world";
import { shadeFilm, type Block } from "./ao";
import { INKS, TOP, bottle, counter, drawers, jar, lamp, pump, rack, sink, stool, table, towelRoll, towels } from "./furniture";
import { Kit } from "./kit";
import { materials, type Mats } from "./materials";
import { mirror } from "./mirror";
import { stand } from "./models";
import { Movers } from "./movers";
import { flatirons, photoView } from "./outside";
import { press, type PressControl } from "./press";
import type { Game } from "../game";
import { LightProbeGridWebGL } from "three/addons/lighting/LightProbeGridWebGL.js";
import { bothSides } from "./zone";
import { DARK, DOOR, HALL, ITEMS, SIZE, WINDOWS, wx, wz, type Item } from "./plan";

export interface Room extends World {
  /** Opens the curtain near it. Call each frame; true while it moves. */
  tick: (dt: number, at: THREE.Vector3) => boolean;
  ready: Promise<void>; // the model files
  /** Makes the drawers, doors and the press answer to a click. */
  use: (game: Game) => void;
  movers: Movers;
  uvLamp: (on: number) => void;
  press: { ctl: PressControl; at: THREE.Vector3 };
  m: Mats;
  /** The middle of an item's top, and which way it faces. */
  spot: (id: string) => { x: number; z: number; ry: number; w: number; d: number };
}
const T = 0.12, H = SIZE.h;

export function buildRoom(renderer: THREE.WebGLRenderer): Room {
  const scene = new THREE.Scene();
  const m = materials(), k = new Kit(), movers = new Movers(m), solids: Rect[] = [];
  scene.background = new THREE.Color("#3f7fd0"); // the sky above the view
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
  // the way in: a birch door with a narrow window, in a white frame
  k.place(hall.x0 + 0.88, hall.z1, 0, () => {
    for (const e of [-1, 1]) k.box(0.07, 2.16, 0.05, m.paintedSteel, e * 0.505, 1.08, -0.025);
    k.box(1.08, 0.07, 0.05, m.paintedSteel, 0, 2.165, -0.025);
    for (const e of [-1, 1]) k.box(e < 0 ? 0.58 : 0.1, 2.1, 0.04, m.birch, e < 0 ? -0.18 : 0.42, 1.06, -0.03);
    k.box(0.26, 0.92, 0.04, m.birch, 0.24, 0.47, -0.03); k.box(0.26, 0.2, 0.04, m.birch, 0.24, 2.01, -0.03);
    k.box(0.26, 0.98, 0.012, m.clear, 0.24, 1.42, -0.03, { r: 0 });
    k.box(0.05, 0.16, 0.008, m.chrome, -0.38, 1.02, -0.054); k.cyl(0.009, 0.05, m.chrome, -0.38, 1.03, -0.075, { rx: Math.PI / 2 }); k.cyl(0.009, 0.13, m.chrome, -0.325, 1.03, -0.098, { rz: Math.PI / 2 });
  });
  // skirting
  for (const [a, b, z] of [[hall.x1, door.x0, Z1 - 0.006], [door.x1, wx(8.95), Z1 - 0.006]]) k.box(b - a, 0.07, 0.012, m.white, (a + b) / 2, 0.035, z);
  k.box(0.012, 0.07, hall.z1 - wz(4.35), m.white, X0 + 0.006, 0.035, (hall.z1 + wz(4.35)) / 2);

  /* windows: white frames, and the Flatirons behind them */
  const n = WINDOWS.panes, wh = WINDOWS.top - WINDOWS.sill, wy = (WINDOWS.top + WINDOWS.sill) / 2;
  for (let i = 0; i <= n; i++) k.box(0.07, wh, 0.05, m.paintedSteel, X1 + 0.05, wy, w0 + ((w1 - w0) / n) * i);
  for (const y of [WINDOWS.sill, WINDOWS.top]) k.box(0.07, 0.05, w1 - w0 + 0.05, m.paintedSteel, X1 + 0.05, y, (w0 + w1) / 2);
  k.box(0.2, 0.03, w1 - w0 + 0.1, m.birch, X1 - 0.03, WINDOWS.sill + 0.015, (w0 + w1) / 2);
  // The view: a picture of the Flatirons from the meadow, when the file is there; a painted one otherwise.
  const outside = (far: THREE.Object3D, away: number) => { far.position.x = X1 + away; far.position.z = (w0 + w1) / 2; return add(far); };
  const painted = outside(flatirons(), 15);
  const view = new Promise<void>((done) => new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}studio-props/outside.jpg`, (t) => { scene.remove(painted); const v = outside(photoView(t, 34, 0.7, 1.5, 24), 0); scene.background = v.userData.sky; done(); }, undefined, () => done()));

  /* furniture */
  const blocks: Block[] = [];
  const turnOf = (f: Item["front"]) => [0, -Math.PI / 2, Math.PI, Math.PI / 2][f];
  const spot = (id: string) => { const i = ITEMS[id]; return { x: wx(i.x + i.w / 2), z: wz(i.y + i.d / 2), ry: turnOf(i.front), w: i.front % 2 ? i.d : i.w, d: i.front % 2 ? i.w : i.d }; };
  /** Puts small things on an item: x along it, z toward you, from the middle of its top. */
  const on = (id: string, make: () => void) => { const s = spot(id); k.place(s.x, s.z, s.ry, make, TOP); };
  let pressCtl: PressControl | null = null;
  const pressAt = new THREE.Vector3();
  const models: Promise<unknown>[] = [], mirrors: THREE.Object3D[] = [], uses: ((g: Game) => void)[] = [(g) => movers.use(g)];
  models.push(view);
  for (const [id, it] of Object.entries(ITEMS)) {
    const s = spot(id), r = { x0: wx(it.x), z0: wz(it.y), x1: wx(it.x + it.w), z1: wz(it.y + it.d) };
    if (it.kind !== "hooks" && it.kind !== "board") {
      solids.push(r);
      const open = it.kind === "rack" ? 0.4 : it.kind === "press" ? 0.7 : 1; // how much light it stops
      if (it.kind !== "mirror") blocks.push({ ...r, y0: it.kind === "press" ? 0.5 : 0, y1: it.kind === "rack" ? 1.5 : it.kind === "press" ? 1.1 : TOP, a: open });
    }
    k.place(s.x, s.z, s.ry, () => {
      if (it.kind === "counter") counter(k, movers, m, s.w, s.d);
      if (it.kind === "drawers") drawers(k, movers, m, s.w, s.d);
      if (it.kind === "table") table(k, movers, m, s.w, s.d);
      if (it.kind === "sink") sink(k, movers, m, s.w, s.d, 0.26, [-s.w / 4]); // the right half is where screens are washed out
      if (it.kind === "shallow") sink(k, movers, m, s.w, s.d, 0.1, []); // its tap comes with the wash trays
      if (it.kind === "rack") rack(k, movers, m, s.w, s.d, id !== "darkRack");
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
    if (it.kind === "press") { const p = press(m); p.group.position.set(s.x, 0, s.z); p.group.rotation.y = s.ry; add(p.group); uses.push(p.use); pressCtl = p.ctl; pressAt.set(s.x, 0, s.z); }
    if (it.kind === "mirror") {
      const g = mirror(s.w - 0.05, 1.8);
      g.position.set(s.x - s.d / 2 + 0.027, 1.03, s.z);
      g.rotation.y = s.ry;
      mirrors.push(add(g));
    }
  }

  /* what stands on it */
  const desk = spot("desk");
  models.push(stand(scene, "printer", { w: 0.46 }, desk.x - 0.02, TOP, desk.z - 0.35, desk.ry, true));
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
  on("sink", () => { pump(k, m, -0.05, 0, -0.31); });
  on("blot", () => {
    towels(k, m, -0.85, 0, -0.14, 6); towels(k, m, -0.5, 0, -0.14, 4); towelRoll(k, m, 0.95, 0, -0.18);
    k.box(0.95, 0.012, 0.6, m.towel, 0.15, 0.006, 0.02, { r: 0.006 });
  });
  on("soak", () => pump(k, m, 0.95, 0, -0.31));
  on("silk", () => towelRoll(k, m, -0.8, 0, -0.32)); on("gel", () => towelRoll(k, m, 0.76, 0, -0.3)); on("plexi", () => towels(k, m, 0.7, 0, -0.31, 4));
  on("chem", () => { for (let i = 0; i < 5; i++) bottle(k, m.amber, i % 2 ? m.white : m.black, -0.6 + i * 0.12, 0, -0.2, i > 2 ? 1.25 : 1); towels(k, m, 0.55, 0, -0.1, 4); });
  const em = spot("emulsion");
  models.push(stand(scene, "fan", { h: 0.42 }, em.x + 0.62, TOP, em.z + 0.05, Math.PI - 0.5));
  models.push(stand(scene, "plant", { h: 0.75 }, wx(10.9), TOP - 0.24, wz(0.3), -0.8));
  models.push(stand(scene, "plant", { h: 0.62 }, wx(0.2), 1.5, wz(0.2), 0.8));
  k.box(0.3, 0.026, 0.3, m.birch, wx(0.15), 1.86, wz(0.15));
  for (const [x, y] of [[8.3, 4.85], [8.3, 5.75], [2.3, 5.3]]) { stool(k, m, wx(x), wz(y)); blocks.push({ x0: wx(x) - 0.17, z0: wz(y) - 0.17, x1: wx(x) + 0.17, z1: wz(y) + 0.17, y0: 0.6, y1: 0.66, a: 0.9 }); solids.push({ x0: wx(x) - 0.13, z0: wz(y) - 0.13, x1: wx(x) + 0.13, z1: wz(y) + 0.13 }); }

  // prints on the walls, each in a thin birch frame with a white mat
  const loadTex = new THREE.TextureLoader(), paperMat = new THREE.MeshStandardMaterial({ color: "#fbfaf6", roughness: 0.95 });
  const hang = (file: string, x: number, y: number, z: number, ry: number, w = 0.42) => {
    const h = w * 1.25, tex = loadTex.load(`${import.meta.env.BASE_URL}studio-props/prints/${file}.jpg`, () => { scene.userData.wake?.(); }, undefined, () => {});
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    p.position.set(x + Math.sin(ry) * 0.021, y, z + Math.cos(ry) * 0.021); p.rotation.y = ry;
    add(p);
    k.place(x, z, ry, () => {
      const W = w + 0.12, Hh = h + 0.12, t = 0.014;
      k.box(W, Hh, 0.004, paperMat, 0, 0, 0.016, { r: 0 });
      for (const e of [-1, 1]) { k.box(t, Hh + t * 2, 0.03, m.birch, e * (W / 2 + t / 2), 0, 0.015, { r: 0.001 }); k.box(W, t, 0.03, m.birch, 0, e * (Hh / 2 + t / 2), 0.015, { r: 0.001 }); }
    }, y);
  };
  ["cyano-fern", "gel-coral", "cyano-ginkgo", "plexi-black", "gel-green"].forEach((f, i) => hang(f, X0, 1.62, wz(1.0 + i * 0.78), Math.PI / 2));
  ["cyano-lace", "screen-maple", "gel-violet"].forEach((f, i) => hang(f, wx(5.55 + i * 0.7), 1.62, Z0, 0));
  ["cyano-monstera", "plexi-ochre"].forEach((f, i) => hang(f, wx(8.3 + i * 0.7), 1.62, Z0, 0));
  const bd = spot("board");
  for (const [file, dz] of [["print-cyanotype.jpg", -0.5], ["print-screen.jpg", 0.45]] as const) {
    const tex = loadTex.load(`${import.meta.env.BASE_URL}samples/${file}`, () => scene.userData.wake?.());
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    p.position.set(X1 - 0.027, 1.64, bd.z + dz); p.rotation.y = -Math.PI / 2;
    add(p);
  }

  // aprons on the hooks: one hook is empty, because you are wearing that one
  const hooks = spot("hooks");
  for (const i of [0, 2]) models.push(stand(scene, "apron", { h: 1.12 }, X0 + 0.06, 0.63, hooks.z + hooks.w / 2 - hooks.w * (i + 0.5) / 4, Math.PI / 2));
  // plants and textures for the plexiglass plate, in their boxes
  const plexi = spot("plexi");
  models.push(stand(scene, "boxplants", { w: 0.3 }, plexi.x - 0.1, TOP, plexi.z + 0.31, Math.PI, true), stand(scene, "boxtextures", { w: 0.3 }, plexi.x + 0.25, TOP, plexi.z + 0.31, Math.PI, true));

  /* light: the day from the right, lines of LED above, and red behind the curtain */
  const skylight = add(new THREE.HemisphereLight("#f1f5ff", "#d6cfc5", 0.22));
  const sun = add(new THREE.DirectionalLight("#fff7ec", 2.9));
  sun.position.set(X1 + 6, 6.4, wz(0.2)); sun.target.position.set(wx(8.4), 0, wz(2.7));
  const above = add(new THREE.DirectionalLight("#fffdf8", 0.8)); // stands for all the lamps together: soft shadows straight down
  above.position.set(0.8, 8, 0.5); above.target.position.set(0, 0, 0);
  for (const [l, size, r] of [[sun, 2048, 2.2], [above, 2048, 5]] as const) {
    l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.radius = r; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.025;
    const c = l.shadow.camera; c.left = -7.2; c.right = 7.2; c.top = 6.2; c.bottom = -6.2; c.near = 0.5; c.far = 20;
    add(l.target);
  }
  for (const [x, y] of [[3.6, 5.3], [7.6, 5.3], [5.6, 1.6]]) { const p = add(new THREE.PointLight("#ffffff", 2.4, 9, 1.6)); p.position.set(wx(x), 2.55, wz(y)); }
  for (const [x, y, len] of [[3.8, 4.85, 2.1], [6.8, 4.85, 2.1], [3.8, 5.75, 2.1], [6.8, 5.75, 2.1], [3.4, 1.4, 2.1], [6.4, 1.4, 2.1], [9.0, 1.4, 1.8]]) lamp(k, m, wx(x), wz(y), len, 2.85, H);
  k.box(0.1, 0.3, 0.035, m.paintedSteel, wx(6), 1.95, dark.z1 - 0.02, { r: 0.012 });
  k.box(0.075, 0.24, 0.004, m.red, wx(6), 1.95, dark.z1 - 0.039, { r: 0 });
  const r1 = add(new THREE.PointLight("#ff2300", 3.2, 6, 1.1)); r1.position.set(wx(6), 1.95, dark.z1 - 0.25);
  const r2 = add(new THREE.HemisphereLight("#ff3000", "#c01a00", 0.8));
  r2.position.set(0, 1, 0);

  // a UV lamp over the counter where film and paper are put together
  const al = spot("align"), uvGlow = new THREE.MeshBasicMaterial({ color: "#2a2638" }), uvLight = add(new THREE.PointLight("#8f5cff", 0, 3, 1.4));
  k.box(0.56, 0.05, 0.3, m.paintedSteel, al.x, 1.62, al.z + 0.12, { r: 0.008 });
  for (const e of [-1, 1]) k.cyl(0.0012, H - 1.645, m.black, al.x + e * 0.22, (H + 1.645) / 2, al.z + 0.12, { seg: 5 });
  const tube = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.004, 0.24), uvGlow));
  tube.position.set(al.x, 1.593, al.z + 0.12);
  uvLight.position.set(al.x, 1.5, al.z + 0.1);
  const uvLamp = (on: number) => { uvGlow.color.set("#2a2638").lerp(new THREE.Color(1.6, 1.0, 3.2), on); uvLight.intensity = on * 3.5; };

  // a small amber lamp over the coating board: cyanotype is blind to it, and the yellow of the sensitizer shows
  const cs = spot("coat");
  k.box(0.3, 0.035, 0.1, m.paintedSteel, cs.x, 1.5, cs.z + 0.28, { r: 0.008 });
  k.box(0.03, 0.03, 0.08, m.paintedSteel, cs.x, 1.5, cs.z + 0.32, { r: 0 });
  k.box(0.26, 0.004, 0.07, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.25) }), cs.x, 1.481, cs.z + 0.28, { r: 0 });
  const amber = add(new THREE.PointLight("#ffa200", 1.5, 2.4, 1.5));
  amber.position.set(cs.x, 1.42, cs.z + 0.2);
  const es = spot("emulsion");
  k.box(0.3, 0.035, 0.1, m.paintedSteel, es.x - 0.35, 1.5, es.z + 0.28, { r: 0.008 });
  k.box(0.26, 0.004, 0.07, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.25) }), es.x - 0.35, 1.481, es.z + 0.28, { r: 0 });
  const amber2 = add(new THREE.PointLight("#ffa200", 1.5, 2.4, 1.5));
  amber2.position.set(es.x - 0.35, 1.42, es.z + 0.1);

  /* the curtain */
  const cw = door.x1 - door.x0 + 0.16, cg = new THREE.PlaneGeometry(cw, door.h + 0.02, 90, 1);
  for (let i = 0; i < cg.attributes.position.count; i++) cg.attributes.position.setZ(i, Math.sin((cg.attributes.position.getX(i) / cw) * Math.PI * 2 * 11) * 0.028);
  cg.translate(cw / 2, 0, 0); cg.computeVertexNormals();
  const curtain = new THREE.Mesh(cg, bothSides(new THREE.MeshStandardMaterial({ map: cloth("#3a3634", 9, [8, 12]), roughness: 1, side: THREE.DoubleSide })));
  curtain.position.set(door.x0 - 0.08, door.h / 2 + 0.02, Z1 - 0.05);
  curtain.receiveShadow = true;
  add(curtain);
  k.cyl(0.011, cw + 0.16, m.chrome, (door.x0 + door.x1) / 2, door.h + 0.045, Z1 - 0.05, { rz: Math.PI / 2 });

  k.build(scene);
  movers.build(scene);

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
  film(v(X0, 0, Z0), pz, py, px, hall.z1 - Z0, H, 0.5, (s, t) => s > ITEMS.mirror.y + 0.02 && s < ITEMS.mirror.y + ITEMS.mirror.d - 0.02 && t < 2);
  film(v(X1, 0, Z0), pz, py, v(-1, 0, 0), SIZE.d, H, 0.5, (s, t) => s > w0 - Z0 - 0.06 && s < w1 - Z0 + 0.06 && t > WINDOWS.sill - 0.03 && t < WINDOWS.top + 0.03);
  film(v(hall.x1, 0, Z1), px, py, v(0, 0, -1), X1 - hall.x1, H, 0.5, (s, t) => s > door.x0 - hall.x1 && s < door.x1 - hall.x1 && t < door.h);

  const floors: Rect[] = [{ x0: X0, x1: X1, z0: Z0, z1: Z1 }, { x0: hall.x0, x1: hall.x1, z0: Z1 - 1, z1: hall.z1 }, { x0: door.x0, x1: door.x1, z0: Z1 - 1, z1: Z1 + 1 }, { x0: dark.x0, x1: dark.x1, z0: Z1 + T, z1: dark.z1 }];
  let open = 0;
  scene.environmentIntensity = 0.62;
  const draw = () => { curtain.scale.x = 1 - open * 0.8; curtain.scale.z = 1 + open * 1.4; };
  draw();
  /** Steel and glass should reflect this room, not a stock one: looked at once, when everything is in. */
  const reflect = () => {
    const p = new THREE.PMREMGenerator(renderer), gl = renderer.getContext(), t0 = performance.now();
    mirrors.forEach((g) => { g.visible = false; });
    renderer.shadowMap.needsUpdate = true;
    scene.environment = p.fromScene(scene, 0, 0.1, 60, { size: 256, position: v(wx(6.6), 1.9, wz(3.6)) }).texture;
    mirrors.forEach((g) => { g.visible = true; });
    p.dispose();
    // On a machine without a graphics card the next step alone takes over a minute. There the walls get a plain even light instead.
    gl.finish();
    const info = gl.getExtension("WEBGL_debug_renderer_info"), name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    if (/swiftshader|llvmpipe|software|basic render/i.test(name) || performance.now() - t0 > 700) { skylight.intensity = 0.75; renderer.shadowMap.needsUpdate = true; return; }
    // Light that has bounced: measured on a grid through the room, twice over, so white walls lift each other and birch warms what is near it.
    const grid = new LightProbeGridWebGL(SIZE.w, H, SIZE.d, 11, 3, 8);
    grid.position.set(0, H / 2, 0);
    scene.add(grid);
    mirrors.forEach((g) => { g.visible = false; });
    grid.bake(renderer, scene, { cubemapSize: 8, near: 0.05, far: 40, bounces: 1 });
    grid.intensity = 0.8;
    mirrors.forEach((g) => { g.visible = true; });
    renderer.shadowMap.needsUpdate = true;
  };
  const ease = (x: number, to: number, dt: number) => (Math.abs(to - x) < 0.004 ? to : x + (to - x) * Math.min(1, dt * 6));
  const tick = (dt: number, at: THREE.Vector3) => {
    const near = at.x > door.x0 - 0.5 && at.x < door.x1 + 0.5 && Math.abs(at.z - Z1) < 1.05, o = ease(open, near ? 1 : 0, dt);
    if (o === open) return false;
    open = o;
    draw();
    return true;
  };

  // What the old stations ask of a room. They get real places as each one moves in.
  const old = { wood: m.birch, woodDark: m.plinth, steel: m.steel, white: m.white, black: m.black, glass: m.glass, cork: m.birch, enamel: m.paintedSteel };
  return {
    scene, solids, floors, mats: old, sun, blind: new THREE.Object3D(), clock: { minute: new THREE.Object3D(), hour: new THREE.Object3D() }, apron: new THREE.Group(),
    table: () => new THREE.Group(), named: (at, from) => at.z > Z1 === from.z > Z1 && Math.hypot(at.x - from.x, at.z - from.z) < 3.2, relight: () => { renderer.shadowMap.needsUpdate = true; }, tick, ready: Promise.all(models).then(reflect), use: (g) => uses.forEach((f) => f(g)), movers, m, spot, uvLamp, press: { ctl: pressCtl!, at: pressAt },
  };
}

