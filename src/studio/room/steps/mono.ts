// Monotype: one print from a plate that holds no image of its own. Ink is rolled on, things are laid in it, and paper
// takes whatever is there, once. On plexiglass it goes through the press; on a gel plate it is rubbed by hand.
import * as THREE from "three";
import { hiss, sfx } from "../../audio";
import type { Game, Station } from "../../game";
import type { Rack } from "../../main";
import { bambooBaren } from "../../props/barens";
import { DECKLE_GLSL } from "../../sheet";
import { INKS, TOP } from "../furniture";
import type { Room } from "../room";

export interface PaperSource { take: () => { w: number; h: number } | null; has: () => boolean }
interface Item { name: string; size: number; img: HTMLCanvasElement; soft?: boolean }
interface Laid { item: Item; mesh: THREE.Mesh; x: number; z: number; turn: number }
const ease = (k: number) => k * k * (3 - 2 * k);
const ACRYLICS = ["#f2c81b", "#e4572e", "#d83a7c", "#17a398", "#2d4fa1", "#7a3fa0"];
const FOUND = ["fern", "ginkgo", "euca", "maple", "monstera", "grass", "queen", "lace"];

/** A found thing as a picture with nothing around it. The files are the user's own and may not be there: then a leaf is drawn. */
function loadItem(name: string, i: number): Promise<Item> {
  const c = document.createElement("canvas"), n = (c.width = c.height = 256), g = c.getContext("2d", { willReadFrequently: true })!;
  const drawn = (): Item => {
    g.clearRect(0, 0, n, n); g.translate(n / 2, n / 2); g.rotate(i * 0.7); g.fillStyle = "#3d5a3a";
    for (let k = 0; k < 9; k++) { g.save(); g.translate(0, -90 + k * 20); g.rotate(k % 2 ? 0.9 : -0.9); g.beginPath(); g.ellipse(0, -24, 9, 26, 0, 0, 7); g.fill(); g.restore(); }
    g.fillRect(-2, -100, 4, 210); g.setTransform(1, 0, 0, 1, 0, 0);
    return { name, size: 0.12, img: c };
  };
  return new Promise((done) => {
    const im = new Image();
    im.onerror = () => done(drawn());
    im.onload = () => {
      g.drawImage(im, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n), p = d.data, bg = [p[0], p[1], p[2]];
      for (let q = 0; q < p.length; q += 4) p[q + 3] = 255 * Math.min(1, Math.max(0, (Math.max(Math.abs(p[q] - bg[0]), Math.abs(p[q + 1] - bg[1]), Math.abs(p[q + 2] - bg[2])) / 255 - 0.1) / 0.16));
      g.putImageData(d, 0, 0);
      done({ name, size: 0.13, img: c });
    };
    im.src = `${import.meta.env.BASE_URL}studio-props/img/f-${name}_00001_.png`;
  });
}
/** A page from a magazine: its dark parts hold the paint back, so the picture comes through in the colour beneath. */
function loadPage(): Promise<Item | null> {
  return new Promise((done) => {
    const im = new Image();
    im.onerror = () => done(null);
    im.onload = () => {
      const c = document.createElement("canvas"), n = (c.width = c.height = 256), g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(im, im.width * 0.2, im.height * 0.15, im.width * 0.6, im.height * 0.7, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n), p = d.data;
      for (let q = 0; q < p.length; q += 4) { const dark = 1 - (p[q] * 0.3 + p[q + 1] * 0.6 + p[q + 2] * 0.1) / 255; p[q + 3] = 255 * Math.min(1, 0.12 + dark * 1.1); }
      g.putImageData(d, 0, 0);
      done({ name: "magazine page", size: 0.2, img: c, soft: true });
    };
    im.src = `${import.meta.env.BASE_URL}studio-props/img/fash2-a_00001_.png`;
  });
}
function brayer(m: Room["m"]) {
  const g = new THREE.Group(), roll = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.1, 28).rotateZ(Math.PI / 2), m.rubber);
  roll.position.y = 0.021; roll.castShadow = true;
  g.add(roll);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.07), m.chrome); arm.position.set(s * 0.055, 0.03, 0.03); arm.rotation.x = -0.35; g.add(arm); }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.012, 0.004), m.chrome); bar.position.set(0, 0.042, 0.062); g.add(bar);
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.085, 6, 14).rotateX(Math.PI / 2), m.birch); grip.position.set(0, 0.052, 0.12); grip.rotation.x = 0.25; grip.castShadow = true; g.add(grip);
  return { g, roll };
}

export function setupMonotype(game: Game, room: Room, kind: "plexi" | "gel", aspect: number, paper: PaperSource, rack: Rack) {
  const at = room.spot(kind), G = new THREE.Group(), m = room.m, press = kind === "plexi";
  G.position.set(at.x, TOP + 0.0005, at.z); G.rotation.y = at.ry;
  game.scene.add(G);
  const long = 0.27, pw = aspect >= 1 ? long : long * aspect, ph = aspect >= 1 ? long / aspect : long, P = new THREE.Vector3(0, 0, 0.13);
  const CW = 512, CH = Math.round(CW * ph / pw);
  const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const ink = canvas(CW, CH), inkCtx = ink.getContext("2d", { willReadFrequently: true })!, rub = canvas(CW, CH), rubCtx = rub.getContext("2d")!;
  const inkTex = new THREE.CanvasTexture(ink);
  inkTex.colorSpace = THREE.SRGBColorSpace;

  /* what wet ink mirrors: the lamps overhead as long bright bars and a window to one side, the rest of the room dim.
     The room's own surroundings are too even to show a wet surface as wet. */
  const sheen = () => {
    const made = game.scene.userData.inkSheen as THREE.Texture | undefined;
    if (made) return made;
    // Lamps are many times brighter than anything they light, and it is that difference a wet surface shows.
    const W = 256, H = 128, d = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat;
    const lit = (u: number, v: number) => { // v 0 is straight up
      let l = 0.34 - 0.2 * v;
      for (const [u0, w] of [[0.06, 0.13], [0.33, 0.11], [0.58, 0.15], [0.84, 0.09]]) l += 34 * Math.max(0, 1 - Math.abs(u - u0 - w / 2) / (w / 2)) ** 0.35 * Math.max(0, 1 - Math.abs(v - 0.15) / 0.022) ** 0.5;
      l += 9 * Math.max(0, Math.min(1, (0.115 - Math.abs(u - 0.5)) / 0.012)) * Math.max(0, Math.min(1, (0.085 - Math.abs(v - 0.39)) / 0.012));
      return l;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = lit((x + 0.5) / W, 1 - (y + 0.5) / H), i = (y * W + x) * 4; d[i] = half(l); d[i + 1] = half(l); d[i + 2] = half(l * 1.03); d[i + 3] = half(1); }
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    game.scene.userData.inkSheen = t;
    return t;
  };
  /* wet ink: colour and cover from its canvas, the way it catches light from its relief */
  interface Relief { data: Uint8Array; tex: THREE.DataTexture }
  const reliefTex = (w: number, h: number): Relief => {
    const data = new Uint8Array(w * h * 4); for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = 128; data[i + 2] = 255; data[i + 3] = 255; }
    const tex = new THREE.DataTexture(data, w, h); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    return { data, tex };
  };
  const wet = (map: THREE.Texture, n: Relief) => new THREE.MeshPhysicalMaterial({ map, transparent: true, roughness: press ? 0.16 : 0.26, normalMap: n.tex, clearcoat: press ? 0.7 : 0.35, clearcoatRoughness: 0.1, envMap: sheen(), envMapIntensity: 1, depthWrite: false });
  const SCW0 = 640, plateN = reliefTex(CW, CH);

  /* the plate */
  const plate = new THREE.Group(), thick = press ? 0.004 : 0.009;
  plate.position.copy(P);
  const sheetOfPlate = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.012, thick, ph + 0.012), new THREE.MeshStandardMaterial(press ? { color: "#d9ecf2", roughness: 0.08, transparent: true, opacity: 0.3 } : { color: "#e6edf0", roughness: 0.25, transparent: true, opacity: 0.72 }));
  sheetOfPlate.position.y = thick / 2; sheetOfPlate.castShadow = !press;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.013, thick * 0.9, 0.0015), m.glassEdge); rim.position.set(0, thick / 2, (ph + 0.012) / 2);
  const film = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), wet(inkTex, plateN));
  film.rotation.x = -Math.PI / 2; film.position.y = thick + 0.0004;
  plate.add(sheetOfPlate, film); if (press) plate.add(rim);
  G.add(plate);

  /* the slab: a sheet of glass where ink is put down, mixed and rolled out before any of it goes on the plate */
  const SW = 0.34, SH = 0.26, S = new THREE.Vector3(-0.43, 0, 0.17), SCW = SCW0, SCH = Math.round(SCW0 * SH / SW), slabN = reliefTex(SCW, SCH);
  const slabInk = canvas(SCW, SCH), slabCtx = slabInk.getContext("2d", { willReadFrequently: true })!, slabTex = new THREE.CanvasTexture(slabInk);
  slabTex.colorSpace = THREE.SRGBColorSpace;
  const slab = new THREE.Group();
  slab.position.copy(S);
  { const glass = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.02, 0.006, SH + 0.02), new THREE.MeshStandardMaterial({ color: "#eef4f2", roughness: 0.06, transparent: true, opacity: 0.55 })), edge = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.021, 0.0055, 0.0015), m.glassEdge), on = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), wet(slabTex, slabN));
    glass.position.y = 0.003; edge.position.set(0, 0.003, (SH + 0.02) / 2); on.rotation.x = -Math.PI / 2; on.position.y = 0.0065; slab.add(glass, edge, on); }
  G.add(slab);
  // How thick the ink lies, in films: 1 is a good even skin, a dab from the knife is dozens. Colour is in the canvas.
  // How ink lies on a surface. amt is its thickness in films (1 is a good even skin, a knife-load is dozens), bump is
  // the fine relief the last tool left in it (the pebbled skin a roller pulls up), and the colour is in the canvas.
  // Both thickness and relief become a height, and the height a normal map: thick ink catches the lamps as a wet
  // mound does, rolled ink glitters in points.
  interface Surface { ctx: CanvasRenderingContext2D; cw: number; ch: number; w: number; h: number; tex: THREE.Texture; give: number; amt: Float32Array; bump: Float32Array; n: Relief; px: number }
  const surface = (ctx: CanvasRenderingContext2D, cw: number, ch: number, w: number, h: number, tex: THREE.Texture, give: number, n: Relief): Surface => ({ ctx, cw, ch, w, h, tex, give, n, amt: new Float32Array(cw * ch), bump: new Float32Array(cw * ch), px: (w / cw) * (h / ch) });
  const onPlateInk = surface(inkCtx, CW, CH, pw, ph, inkTex, 0.34, plateN), onSlab = surface(slabCtx, SCW, SCH, SW, SH, slabTex, 0.5, slabN);
  const seen = (amount: number) => Math.round(255 * (1 - Math.exp(-amount * 2.6))); // a thin film lets the glass show through
  const high = (f: Surface, at: number) => 0.95 * Math.log1p(f.amt[at] / 3) + f.bump[at];
  /** Works out the slopes of the ink again inside a rectangle that has changed. */
  const relief = (f: Surface, x0: number, y0: number, x1: number, y1: number) => {
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(f.cw, x1 + 1); y1 = Math.min(f.ch, y1 + 1);
    const d = f.n.data, K = 2.6;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const at = y * f.cw + x, l = high(f, x > 0 ? at - 1 : at), r = high(f, x < f.cw - 1 ? at + 1 : at), u = high(f, y > 0 ? at - f.cw : at), dn = high(f, y < f.ch - 1 ? at + f.cw : at);
      const nx = (l - r) * K, ny = (dn - u) * K, k = 127 / Math.hypot(nx, ny, 1), i = ((f.ch - 1 - y) * f.cw + x) * 4;
      d[i] = 128 + nx * k; d[i + 1] = 128 + ny * k; d[i + 2] = 128 + k;
    }
    f.n.tex.needsUpdate = true;
  };
  /** Takes ink off a surface: all of it, or leaving a share as a ghost. */
  const thin = (f: Surface, keep: number) => {
    const img = f.ctx.getImageData(0, 0, f.cw, f.ch), d = img.data;
    for (let i = 0; i < f.amt.length; i++) { f.amt[i] *= keep; f.bump[i] *= keep; d[i * 4 + 3] = seen(f.amt[i]); }
    f.ctx.putImageData(img, 0, 0); f.tex.needsUpdate = true; relief(f, 0, 0, f.cw, f.ch);
  };
  const cover = (f: Surface) => { let n = 0; for (let i = 0; i < f.amt.length; i += 16) if (f.amt[i] > 0.1) n++; return n / (f.amt.length / 16); };

  /* inks, each in its own jar */
  const colours = press ? INKS : ACRYLICS, jars: THREE.Mesh[] = [];
  colours.forEach((c, i) => {
    const jar = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, press ? 0.05 : 0.085, 24), new THREE.MeshStandardMaterial({ color: c, roughness: 0.3 }));
    body.position.y = press ? 0.025 : 0.0425; body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(press ? 0.03 : 0.012, press ? 0.03 : 0.016, press ? 0.012 : 0.022, 24), press ? m.paintedSteel : m.white);
    lid.position.y = press ? 0.056 : 0.096;
    jar.add(body, lid);
    jar.position.set(-0.78 + (i % 2) * 0.075, 0, -0.3 + Math.floor(i / 2) * 0.085);
    G.add(jar);
    jars.push(body);
  });
  /* the roller, and for the gel plate the baren that rubs the paper down */
  // The roller's skin, cell by cell across it and around it: how much ink each bit carries and of what colour.
  const ACROSS = 64, AROUND = 128, CELLS = ACROSS * AROUND, CIRC = 2 * Math.PI * 0.021, CELL = 0.1 * CIRC / CELLS, HOLDS = 2.2;
  const skin = { load: new Float32Array(CELLS), rgb: new Float32Array(CELLS * 3).fill(0.03), turn: 0 };
  const skinPic = canvas(AROUND, ACROSS), skinCtx = skinPic.getContext("2d")!, skinTex = new THREE.CanvasTexture(skinPic);
  skinTex.colorSpace = THREE.SRGBColorSpace; skinTex.wrapS = THREE.RepeatWrapping;
  const rollerMat = new THREE.MeshStandardMaterial({ color: "#ffffff", map: skinTex, roughness: 0.3 });
  const br = brayer(m), rest = new THREE.Vector3(0.02, 0, 0.31), tool = { held: false, on: null as Surface | null, colour: null as string | null, load: 0, last: null as THREE.Vector3 | null, to: rest.clone(), speed: 0 };
  br.roll.material = rollerMat;
  br.g.position.copy(rest);
  G.add(br.g);
  const baren = bambooBaren();
  baren.position.set(0.62, 0.0, -0.1);
  if (!press) G.add(baren);
  game.grips.push({ obj: br.g, on: () => game.station === station && q.step === "ink" && (tool.held || tool.load > 0.02 || q.slab > 0.01), at: [0, 0.055, 0.125], dir: [0, 0, 1] });
  game.grips.push({ obj: baren, on: () => game.station === station && q.step === "rub", at: [0, 0.03, 0], dir: [1, 0, 0] });

  /* found things, laid out to choose from */
  const laid: Laid[] = [], choices: { item: Item; mesh: THREE.Mesh }[] = [];
  const show = (item: Item, x: number, z: number, s: number) => {
    const t = new THREE.CanvasTexture(item.img);
    t.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, roughness: 0.9, side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.003, z);
    return mesh;
  };
  const ready = Promise.all([...FOUND.map(loadItem), ...(press ? [] : [loadPage()])]).then((items) => {
    (items.filter(Boolean) as Item[]).forEach((item, i) => {
      const mesh = show(item, 0.22 + (i % 5) * 0.1, -0.12 + Math.floor(i / 5) * 0.1, 0.09);
      G.add(mesh);
      choices.push({ item, mesh });
      game.add({ obj: mesh, reach: 2.2, label: () => (here() && q.step === "ink" ? `Lay the ${item.name} on the plate` : null), use: () => lay(item) });
    });
    game.wake(1);
  });
  const lay = (item: Item) => {
    const mesh = show(item, 0, 0, item.size), x = (Math.random() - 0.5) * pw * 0.4, z = (Math.random() - 0.5) * ph * 0.4, turn = item.soft ? 0 : Math.random() * Math.PI * 2;
    mesh.position.set(x, thick + 0.0012 + laid.length * 0.0003, z); mesh.rotation.z = turn;
    plate.add(mesh);
    laid.push({ item, mesh, x, z, turn });
    sfx.paper(); refresh();
  };

  /* the paper: torn elsewhere, waiting here beside the plate */
  const q = { step: "ink" as "ink" | "press" | "rub" | "lift" | "done", sheet: null as THREE.Mesh | null, size: { w: 0, h: 0 }, print: null as HTMLCanvasElement | null, inked: 0, rubbed: 0, drag: null as Laid | null, carrying: false, dirty: false, damp: 0 as 0 | 1 | 2, slab: 0 };
  const paperMat = (w: number, h: number, map?: THREE.Texture) => {
    const mat = new THREE.MeshStandardMaterial({ color: map ? "#ffffff" : "#f4f1e6", map: map ?? null, roughness: 0.95, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${DECKLE_GLSL}`).replace("#include <map_fragment>", `if (deckle(vUv, vec2(${w.toFixed(4)}, ${h.toFixed(4)})) < 0.0) discard;\n#include <map_fragment>`);
    };
    mat.defines = { USE_UV: "" };
    mat.customProgramCacheKey = () => `mono${w.toFixed(3)}x${h.toFixed(3)}${map ? "p" : ""}`;
    return mat;
  };
  const PARK = new THREE.Vector3(0.52, 0.001, 0.25);
  const side = new THREE.Group(); side.position.copy(PARK); side.rotation.x = -Math.PI / 2; G.add(side);
  const onPlate = new THREE.Group(); onPlate.position.set(0, thick + 0.004, 0); onPlate.rotation.x = -Math.PI / 2; plate.add(onPlate);
  const here = () => game.station === station;
  // a cloth for wiping, and for the press a mister and a towel: paper takes oil ink best when it is damp
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.018, ph * 0.55), m.grayTowel); cloth.visible = false; G.add(cloth);
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.36), m.towel); towel.visible = false; G.add(towel);
  const spray = new THREE.Group(), dryColour = new THREE.Color("#f4f1e6"), dampColour = new THREE.Color("#ddd8c6"), blottedColour = new THREE.Color("#ebe7d8");
  { const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.12, 20), m.clear), water = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.07, 20), new THREE.MeshStandardMaterial({ color: "#cfe8f2", roughness: 0.1, transparent: true, opacity: 0.6 })), head = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.07), m.white), trig = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.04, 0.012), m.white);
    body.position.y = 0.06; water.position.y = 0.037; head.position.set(0, 0.14, 0.012); trig.position.set(0, 0.115, 0.03); trig.rotation.x = 0.4; spray.add(body, water, head, trig); }
  spray.position.set(0.8, 0, 0.36);
  const mistCloud = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.12, depthWrite: false })); mistCloud.visible = false; mistCloud.scale.set(1.6, 0.5, 1.2);
  if (press) G.add(spray, mistCloud);
  const bring = () => {
    if (q.sheet || !paper.has()) return;
    const size = paper.take();
    if (!size) return;
    q.size = size;
    q.sheet = new THREE.Mesh(new THREE.PlaneGeometry(size.w, size.h), paperMat(size.w, size.h));
    q.sheet.castShadow = q.sheet.receiveShadow = true;
    q.damp = 0;
    side.add(q.sheet);
    sfx.paper();
  };

  /** What the paper takes: the ink that is on the plate, less what lay in the way, the other way round. */
  const pull = () => {
    const W = 760, H = Math.round(W * q.size.h / q.size.w), c = canvas(W, H), g = c.getContext("2d")!, t = canvas(CW, CH), tg = t.getContext("2d")!;
    tg.drawImage(ink, 0, 0);
    tg.globalCompositeOperation = "destination-out";
    for (const o of laid) { // things in the way keep the ink off the paper; a magazine page only holds some of it back
      const s = o.item.size / pw * CW;
      tg.save(); tg.translate((o.x / pw + 0.5) * CW, (o.z / ph + 0.5) * CH); tg.rotate(-o.turn); tg.globalAlpha = o.item.soft ? 0.75 : 1; tg.drawImage(o.item.img, -s / 2, -s / 2, s, s); tg.restore();
    }
    tg.globalAlpha = 1;
    for (let i = 0; i < 5000; i++) { tg.globalAlpha = Math.random() * (press ? 0.22 : 0.35); tg.fillRect(Math.random() * CW, Math.random() * CH, 1 + Math.random() * 2, 1 + Math.random() * 2); } // the grain of rolled ink
    if (!press) { tg.globalAlpha = 1; tg.globalCompositeOperation = "destination-in"; tg.drawImage(rub, 0, 0); } // only where it was rubbed
    g.fillStyle = "#f4f1e6"; g.fillRect(0, 0, W, H);
    const x0 = (q.size.w - pw) / 2 / q.size.w * W, y0 = (q.size.h - ph) / 2 / q.size.h * H, w = pw / q.size.w * W, h = ph / q.size.h * H;
    g.save(); g.translate(x0 + w, y0); g.scale(-1, 1); g.globalCompositeOperation = "multiply"; g.drawImage(t, 0, 0, w, h); g.restore();
    if (press) { g.strokeStyle = "rgba(60,50,40,.16)"; g.lineWidth = 2; g.strokeRect(x0 - 3, y0 - 3, w + 6, h + 6); g.strokeStyle = "rgba(255,255,255,.5)"; g.strokeRect(x0 - 5, y0 - 5, w + 10, h + 10); } // the plate mark
    return c;
  };
  const reveal = () => {
    const c = pull(), tex = new THREE.CanvasTexture(c), sheet = q.sheet!;
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    q.print = c;
    (sheet.material as THREE.Material).dispose();
    sheet.material = paperMat(q.size.w, q.size.h, tex);
    sfx.paper();
    // peeled from one edge, turned over, and laid face up beside the plate
    const from = sheet.getWorldPosition(new THREE.Vector3());
    G.attach(sheet);
    const p0 = sheet.position.clone(), q0 = sheet.quaternion.clone(), p1 = press ? new THREE.Vector3(p0.x, p0.y + 0.012, p0.z + ph + 0.12) : PARK.clone(), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    void from;
    game.tween(1.4, (k) => { const e = ease(k); sheet.position.lerpVectors(p0, p1, e); sheet.position.y += Math.sin(k * Math.PI) * 0.16; sheet.quaternion.slerpQuaternions(q0, q1, e); }, () => {
      q.step = "done";
      // the plate gave most of what it had: a ghost stays, and so do the things that lay in it, until it is wiped
      thin(onPlateInk, 0.2); rubCtx.clearRect(0, 0, CW, CH);
      q.inked = q.rubbed = 0; q.dirty = true;
      refresh();
    });
  };

  /* the table */
  const refresh = () => {
    if (!here() && game.station !== pressStation) return;
    const a: { id: string; label: string }[] = [];
    let hint: string | null = null;
    if (q.step === "ink") {
      hint = q.slab < 0.01 && tool.load < 0.05 && q.inked < 0.02 ? "Put ink on the glass slab." : q.slab < 0.35 && q.inked < 0.02 ? "Roll it out on the slab until it is an even skin. Two colours rolled together mix." : q.inked < 0.12 ? "Now roll it onto the plate." : laid.length === 0 ? "Lay leaves or lace in the ink, or leave it bare." : !q.sheet ? "It needs paper: tear a sheet first." : null;
      if (q.inked > 0.02 || laid.length || q.dirty) a.push({ id: "wipe", label: "Wipe the plate and the roller" });
      if (q.slab > 0.01) a.push({ id: "slab", label: "Clean the slab" });
      if (q.dirty && q.inked < 0.02) hint = "Wipe the plate clean before the next one.";
      if (press && q.sheet && q.damp === 0) a.push({ id: "mist", label: "Mist the paper" });
      if (press && q.sheet && q.damp === 1) a.push({ id: "blot", label: "Blot it" });
      if (press && q.sheet && q.inked > 0.12 && q.damp < 2 && hint === null) hint = "Paper for the press must be damp: mist it, then blot it.";
      if (q.inked > 0.12 && q.sheet && (!press || q.damp === 2)) a.push(press ? { id: "press", label: "Take it to the press" } : { id: "paper", label: "Lay the paper on" });
    } else if (q.step === "rub") { hint = q.rubbed < 0.5 ? "Rub the back of the paper, all over." : null; if (q.rubbed > 0.15) a.push({ id: "peel", label: "Peel the print" }); }
    else if (q.step === "press") hint = "Turn the wheel.";
    else if (q.step === "lift") { hint = null; a.push({ id: "peel", label: "Lift the paper" }); }
    else if (q.step === "done") a.push({ id: "take", label: "Take the print" });
    game.setHud({ hint, actions: a });
  };
  const hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + thick + 0.002));
  const stroke = (ctx: CanvasRenderingContext2D, a: THREE.Vector3, b: THREE.Vector3, wide: number, style: string, alpha: number) => {
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = style; ctx.lineCap = "round"; ctx.lineWidth = wide / pw * CW;
    ctx.beginPath(); ctx.moveTo((a.x / pw + 0.5) * CW, (a.z / ph + 0.5) * CH); ctx.lineTo((b.x / pw + 0.5) * CW, (b.z / ph + 0.5) * CH); ctx.stroke(); ctx.restore();
  };
  /** One pass of the roller over wet ink. Ink is a material: wherever roller and surface touch, each gives the other
   *  some of what it carries, until both hold the same thin film. The roller's skin is kept bit by bit, so what it
   *  lifts from a blob it lays down again one turn later, in the same stripe; two colours rolled together streak, then
   *  marble, then become a third, as pigments do; a loaded roller leaves its film on a bare plate and runs dry doing
   *  it; and wherever it has been, the ink is left pulled up into fine points. */
  const lin = (v: number) => Math.pow(v / 255, 2.2), out = (v: number) => Math.round(255 * Math.pow(v, 1 / 2.2));
  const pebbles = (() => { // smooth noise, a millimetre or so across, for the skin a roller leaves
    const n = 128, a = new Float32Array(n * n), b = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += a[((y + j + n) % n) * n + (x + i + n) % n] * (i || j ? 0.6 : 1); b[y * n + x] = s / 2.6; }
    return b;
  })();
  const bare = [0.012, 0.012, 0.013];
  const showSkin = () => {
    const img = skinCtx.createImageData(AROUND, ACROSS), d = img.data;
    let sum = 0;
    for (let c = 0; c < CELLS; c++) { const k = Math.min(1, skin.load[c] * 2.5); sum += skin.load[c]; for (let j = 0; j < 3; j++) d[c * 4 + j] = out(bare[j] + (skin.rgb[c * 3 + j] - bare[j]) * k); d[c * 4 + 3] = 255; }
    skinCtx.putImageData(img, 0, 0); skinTex.needsUpdate = true;
    tool.load = sum / CELLS;
  };
  const cleanRoller = () => { skin.load.fill(0); skin.rgb.fill(0.03); showSkin(); };
  const roll = (f: Surface, a: THREE.Vector3, b: THREE.Vector3) => {
    const ax = (a.x / f.w + 0.5) * f.cw, ay = (a.z / f.h + 0.5) * f.ch, bx = (b.x / f.w + 0.5) * f.cw, by = (b.z / f.h + 0.5) * f.ch, len = Math.hypot(bx - ax, by - ay);
    if (len < 0.5) return;
    const half = 0.05 / f.w * f.cw, ux = (bx - ax) / len, uy = (by - ay) / len, pad = half + 2, way = uy >= 0 ? 1 : -1;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad)), x1 = Math.min(f.cw, Math.ceil(Math.max(ax, bx) + pad)), y1 = Math.min(f.ch, Math.ceil(Math.max(ay, by) + pad));
    if (x1 <= x0 || y1 <= y0) return;
    const img = f.ctx.getImageData(x0, y0, x1 - x0, y1 - y0), d = img.data, unit = f.px / CELL; // one pixel of film, as a share of what one bit of the skin holds
    const perPx = f.w / f.cw / CIRC * AROUND, ox = Math.floor(Math.random() * 128), oy = Math.floor(Math.random() * 128);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const rx = x + 0.5 - ax, ry = y + 0.5 - ay, along = rx * ux + ry * uy, across = (-rx * uy + ry * ux) * way;
      if (along < 0 || along > len || Math.abs(across) > half) continue;
      const around = Math.floor(skin.turn + way * along * perPx + Math.random() - 0.5), c = Math.max(0, Math.min(ACROSS - 1, Math.floor((across / half * 0.5 + 0.5) * ACROSS + Math.random() - 0.5))) * AROUND + ((around % AROUND) + AROUND) % AROUND, c3 = c * 3;
      const at = y * f.cw + x, i = ((y - y0) * (x1 - x0) + (x - x0)) * 4, has = f.amt[at], load = skin.load[c];
      const touch = Math.min(1, (half - Math.abs(across)) / (half * 0.16)); // the ends of a roller bear less
      let next = has + (load * (0.92 + Math.random() * 0.16) - has) * f.give * touch; // toward the same film on both
      if (next < has) next = has - Math.min(has - next, 6, Math.max(0, HOLDS - load) / unit); // a roller only lifts so much from a pile in one turn
      else next = has + Math.min(next - has, load / unit);
      // Where the two films meet they become one and split again, so each side leaves with some of the other's colour.
      if (has < 0.01) { if (next > has) for (let k = 0; k < 3; k++) d[i + k] = out(skin.rgb[c3 + k]); }
      else if (load < 0.01) { const share = Math.min(0.95, (has - next) * unit / 0.01); for (let k = 0; k < 3; k++) skin.rgb[c3 + k] = Math.exp((1 - share) * Math.log(skin.rgb[c3 + k]) + share * Math.log(Math.max(0.02, lin(d[i + k])))); }
      else {
        const mine = Math.min(has, 3) / (Math.min(has, 3) + Math.min(load, 3)), onto = 0.7 * (1 - mine) * touch, back = Math.min(0.6, 0.7 * mine * unit * Math.min(4, has / Math.max(0.05, load)));
        for (let k = 0; k < 3; k++) { const here = Math.log(Math.max(0.02, lin(d[i + k]))), there = Math.log(skin.rgb[c3 + k]); d[i + k] = out(Math.exp(here + (there - here) * onto)); skin.rgb[c3 + k] = Math.exp(there + (here - there) * back); }
      }
      skin.load[c] = Math.max(0, Math.min(HOLDS, load - (next - has) * unit));
      f.amt[at] = next;
      // the skin it leaves: fine points on a thin film, coarse ones where there is too much ink
      f.bump[at] = next < 0.02 ? 0 : pebbles[((y + oy) & 127) * 128 + ((x + ox) & 127)] * (0.07 + 0.2 * Math.min(1, next / 1.5) + 0.3 * Math.min(1, Math.max(0, next - 3) / 20));
      d[i + 3] = seen(next);
    }
    skin.turn += way * len * perPx;
    f.ctx.putImageData(img, x0, y0);
    f.tex.needsUpdate = true;
    relief(f, x0, y0, x1, y1);
    showSkin();
  };
  /** A knife-load of ink wiped off onto the slab: a heap where the knife lands, a ridged smear trailing from it, a lip
   *  where the blade lifts. from and to are how far along the wipe this call lays (0 to 1), so it can follow the knife. */
  interface Wipe { cx: number; cy: number; ux: number; uy: number; len: number; wide: number; rgb: number[]; phase: number[] }
  const wipe = (hex: string): Wipe => {
    const c = new THREE.Color(hex), turn = -0.5 + Math.random() * 1.0 + (Math.random() < 0.5 ? Math.PI : 0), len = 110 + Math.random() * 40;
    return { cx: (0.26 + Math.random() * 0.48) * SCW, cy: (0.3 + Math.random() * 0.4) * SCH, ux: Math.cos(turn), uy: Math.sin(turn), len, wide: 20 + Math.random() * 6, rgb: [out(Math.max(0.02, c.r)), out(Math.max(0.02, c.g)), out(Math.max(0.02, c.b))], phase: Array.from({ length: 6 }, () => Math.random() * 6.28) };
  };
  const smear = (w: Wipe, from: number, to: number) => {
    const sx = w.cx - w.ux * w.len / 2, sy = w.cy - w.uy * w.len / 2, r = w.len / 2 + w.wide + 20;
    const x0 = Math.max(0, Math.floor(w.cx - r)), y0 = Math.max(0, Math.floor(w.cy - r)), x1 = Math.min(SCW, Math.ceil(w.cx + r)), y1 = Math.min(SCH, Math.ceil(w.cy + r));
    const img = slabCtx.getImageData(x0, y0, x1 - x0, y1 - y0), d = img.data, P = w.phase;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const rx = x + 0.5 - sx, ry = y + 0.5 - sy, s = rx * w.ux + ry * w.uy, t = -rx * w.uy + ry * w.ux;
      if (s < w.len * from - (from === 0 ? 30 : 0) || s >= w.len * to + (to === 1 ? 8 : 0)) continue;
      const q = t > 0 ? 0 : 2.4, edge = w.wide * (0.8 + 0.2 * Math.sin(s * 0.043 + P[0] + q) + 0.1 * Math.sin(s * 0.104 + P[1] - q) + 0.035 * Math.sin(s * 0.29 + P[5] + q)) * (s > w.len * 0.6 ? 1 - 0.5 * Math.pow((s - w.len * 0.6) / (w.len * 0.4), 2) : 1);
      const lean = Math.atan2(t, s - 14), heap = 1 - Math.hypot((s - 14) / 27, t / (w.wide * 0.95)) / (1 + 0.13 * Math.sin(lean * 2 + P[2]) + 0.08 * Math.sin(lean * 5 + P[4])); // where the knife lands
      let thick = heap > 0 ? 110 * Math.pow(heap, 0.75) * (0.88 + 0.12 * Math.sin(t * 0.33 + s * 0.21 + P[2])) : 0;
      if (s > 0 && s < w.len + 4 && Math.abs(t) < edge) { // the smear, combed by the blade, with a ridge down each side
        const along = 30 - 20 * s / w.len, comb = 0.55 + 0.28 * Math.sin(t * 0.7 + s * 0.012 + P[3]) + 0.17 * Math.sin(t * 1.9 - s * 0.02 + P[4]);
        const side = 16 * Math.exp(-Math.pow((Math.abs(t) - edge + 2.5) / 1.8, 2)), lip = 26 * Math.exp(-Math.pow((s - w.len + 1) / 2.6, 2));
        thick = Math.max(thick, (along * comb + side + lip) * Math.min(1, (edge - Math.abs(t)) / 1.5) * Math.min(1, (w.len + 4 - s) / 2));
      }
      if (thick < 0.05) continue;
      const at = y * SCW + x, i = ((y - y0) * (x1 - x0) + (x - x0)) * 4, has = onSlab.amt[at], share = thick / (thick + has);
      for (let k = 0; k < 3; k++) d[i + k] = has < 0.01 ? w.rgb[k] : out(Math.exp((1 - share) * Math.log(Math.max(0.02, lin(d[i + k]))) + share * Math.log(lin(w.rgb[k]))));
      onSlab.amt[at] = has + thick; onSlab.bump[at] = 0;
      d[i + 3] = seen(onSlab.amt[at]);
    }
    slabCtx.putImageData(img, x0, y0);
    slabTex.needsUpdate = true;
    relief(onSlab, x0, y0, x1, y1);
  };
  /* the palette knife that brings ink from a jar to the slab */
  const knife = new THREE.Group(), knifeRest = new THREE.Vector3(-0.66, 0.004, 0.06);
  { const shape = new THREE.Shape(); shape.moveTo(0, -0.004); shape.lineTo(0.075, -0.011); shape.quadraticCurveTo(0.098, 0, 0.075, 0.011); shape.lineTo(0, 0.004); shape.closePath();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.0006, bevelEnabled: false }).rotateX(Math.PI / 2), m.chrome), grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.075, 6, 12).rotateZ(Math.PI / 2), m.birch);
    grip.position.set(-0.045, 0.004, 0); blade.castShadow = grip.castShadow = true; knife.add(blade, grip); }
  knife.position.copy(knifeRest); knife.rotation.y = 0.5;
  G.add(knife);
  const knifeInk = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 }));
  knifeInk.scale.set(1.5, 0.5, 0.9); knifeInk.position.set(0.07, 0.004, 0); knifeInk.visible = false; knife.add(knifeInk);
  let knifeBusy = false;
  game.grips.unshift({ obj: knife, on: () => knifeBusy && game.station === station, at: [-0.05, 0.004, 0], dir: [1, 0, 0], hold: "light", left: true });
  const waiting: (() => void)[] = []; // asked for while the knife was still out
  /** Takes a knife-load from a jar and wipes it off on the slab. */
  const dab = (hex: string, jar: THREE.Object3D, done: () => void) => {
    if (knifeBusy) { waiting.push(() => dab(hex, jar, done)); return; }
    knifeBusy = true;
    const w = wipe(hex), from = knife.position.clone(), over = jar.parent!.position.clone().setY(0.1), turn = Math.atan2(-w.uy, w.ux);
    const spot = (s: number) => new THREE.Vector3(S.x + ((w.cx + w.ux * w.len * (s - 0.5)) / SCW - 0.5) * SW, 0.012, S.z + ((w.cy + w.uy * w.len * (s - 0.5)) / SCH - 0.5) * SH);
    // the blade's tip is 0.085 along the knife from its origin: hold the knife so the tip is on the point wanted
    const hold = (p: THREE.Vector3, yaw: number, tilt: number) => { knife.rotation.set(0, yaw, tilt); knife.position.set(p.x - Math.cos(yaw) * 0.085, p.y + Math.sin(-tilt) * 0.085, p.z + Math.sin(yaw) * 0.085); };
    (knifeInk.material as THREE.MeshPhysicalMaterial).color.set(hex);
    let laid = 0;
    game.tween(waiting.length ? 1.0 : 1.5, (k) => {
      if (k < 0.3) { const e = ease(k / 0.3); knife.position.lerpVectors(from, over, e); knife.position.y += Math.sin(e * Math.PI) * 0.05; knife.rotation.set(0, 0.5, -0.9 * e); }
      else if (k < 0.4) { knifeInk.visible = true; knife.position.copy(over).setY(0.1 - Math.sin((k - 0.3) / 0.1 * Math.PI) * 0.035); }
      else if (k < 0.62) { const e = ease((k - 0.4) / 0.22), a = spot(0).setY(0.03); hold(new THREE.Vector3().lerpVectors(over, a, e).setY(0.1 - 0.07 * e + Math.sin(e * Math.PI) * 0.04), 0.5 + (turn + Math.PI - 0.5) * e, -0.9 + 0.55 * e); }
      else if (k < 0.9) { const e = (k - 0.62) / 0.28, p = spot(e); hold(p, turn + Math.PI, -0.35); if (e > laid + 0.08 || e > 0.99) { smear(w, laid, Math.min(1, e)); laid = Math.min(1, e); if (laid > 0.3) knifeInk.visible = false; } }
      else { if (laid < 1) { smear(w, laid, 1); laid = 1; } const e = ease((k - 0.9) / 0.1); knife.position.lerp(knifeRest, e); knife.rotation.set(0, 0.5, 0); }
    }, () => { knife.position.copy(knifeRest); knife.rotation.set(0, 0.5, 0); knifeInk.visible = false; knifeBusy = false; done(); waiting.shift()?.(); });
  };
  // Ink is looked at from close by: once there is some on the slab the eye comes down over slab and plate, and it
  // draws back when the plate is inked and the things to lay on it are wanted.
  const near = { on: false, eye: new THREE.Vector3(-0.3, 0.37, 0.52).applyEuler(G.rotation).add(G.position), look: new THREE.Vector3(-0.3, 0, 0.13).applyEuler(G.rotation).add(G.position) };
  const lean = (inward: boolean) => {
    if (near.on === inward || !here()) return;
    near.on = inward;
    if (inward) game.view(near.eye, near.look); else game.view(station.eye, station.look);
  };
  const rubbed = () => { const d = rubCtx.getImageData(0, 0, CW, CH).data; let n = 0; for (let i = 3; i < d.length; i += 64) if (d[i] > 60) n++; return n / (d.length / 64); };
  const station: Station = {
    name: kind, width: 1.25,
    eye: new THREE.Vector3(-0.08, 0.66, 0.66).applyEuler(G.rotation).add(G.position), look: new THREE.Vector3(-0.08, 0, 0.08).applyEuler(G.rotation).add(G.position),
    enter: () => { game.feet(G.position.x + Math.sin(G.rotation.y) * 0.95, G.position.z + Math.cos(G.rotation.y) * 0.95, G.rotation.y); bring(); game.setHud({ objective: press ? "A monotype on plexiglass: ink, things, the press" : "A monotype on the gel plate: paint, things, rub" }); refresh(); },
    leave: () => { near.on = false; hiss("roll", 0); tool.held = false; tool.last = null; tool.to.copy(rest); },
    hint: () => game.hud.hint,
    pointer: (type, ray) => {
      if (!ray.intersectPlane(plane, hit)) return;
      const p = plate.worldToLocal(hit.clone()), inside = Math.abs(p.x) < pw / 2 + 0.03 && Math.abs(p.z) < ph / 2 + 0.03;
      const sp = slab.worldToLocal(hit.clone()), onGlass = Math.abs(sp.x) < SW / 2 + 0.03 && Math.abs(sp.z) < SH / 2 + 0.03;
      if (q.step === "ink") {
        if (type === "down") {
          const o = inside ? [...laid].reverse().find((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.item.size * 0.38) : undefined;
          if (o) { q.drag = o; return true; }
          if (inside || onGlass) { tool.held = true; tool.on = onGlass ? onSlab : onPlateInk; tool.last = (onGlass ? sp : p).clone(); return true; }
          return;
        }
        if (q.drag) {
          if (type === "move") { q.drag.x = p.x; q.drag.z = p.z; q.drag.mesh.position.x = p.x; q.drag.mesh.position.z = p.z; }
          if (type === "up") { if (Math.abs(p.x) > pw / 2 + 0.02 || Math.abs(p.z) > ph / 2 + 0.02) { laid.splice(laid.indexOf(q.drag), 1); q.drag.mesh.removeFromParent(); } q.drag = null; refresh(); }
          return;
        }
        if (tool.held && tool.last && tool.on) {
          const at = tool.on === onSlab ? sp : p, base = tool.on === onSlab ? S : P, top = tool.on === onSlab ? 0.007 : thick;
          if (type === "up") { tool.held = false; tool.last = null; hiss("roll", 0); q.inked = cover(onPlateInk); q.slab = cover(onSlab); if (q.inked > 0.12) lean(false); refresh(); return; }
          const d = at.distanceTo(tool.last);
          if (d > 0.004) {
            roll(tool.on, tool.last, at);
            tool.speed = d; br.roll.rotation.x += d / 0.021;
            hiss("roll", Math.min(0.07, d * 4) * (0.3 + tool.load), 700 + tool.load * 1500, 0.8); // tacky ink hisses under the roller; a dry one is almost silent
            tool.last.copy(at);
          }
          tool.to.set(base.x + at.x, top, base.z + at.z);
        }
      } else if (q.step === "rub") {
        if (type === "down") { tool.last = p.clone(); return true; }
        if (type === "up") { tool.last = null; hiss("roll", 0); q.rubbed = rubbed(); refresh(); return; }
        if (tool.last) { stroke(rubCtx, tool.last, p, 0.085, "#000", 0.6); hiss("roll", 0.03, 900, 0.7); tool.last.copy(p); baren.position.set(P.x + p.x, thick + 0.012, P.z + p.z); }
      }
      game.wake();
      return true;
    },
    action: (id) => {
      if (id === "wipe") { // a cloth across the plate, twice
        sfx.cloth();
        cloth.visible = true;
        game.tween(0.9, (k) => {
          const e = ease(Math.min(1, k * 2) ) , back = k > 0.5 ? ease((k - 0.5) * 2) : 0;
          cloth.position.set(P.x + (-0.5 + (k < 0.5 ? e : 1 - back)) * (pw + 0.1), thick + 0.012, P.z + (k < 0.5 ? -0.25 : 0.25) * ph);
        }, () => { cloth.visible = false; thin(onPlateInk, 0); for (const o of laid.splice(0)) o.mesh.removeFromParent(); q.inked = 0; q.dirty = false; tool.colour = null; cleanRoller(); tool.to.copy(rest); refresh(); });
      }
      if (id === "slab") { lean(false); thin(onSlab, 0); q.slab = 0; sfx.cloth(); refresh(); }
      if (id === "mist" && q.sheet && q.damp === 0) { // a fine spray, then a moment for it to sink in
        sfx.splash(0.4); hiss("mist", 0.05, 5200, 0.5);
        const from = spray.position.clone();
        game.tween(1.3, (k) => { spray.position.set(PARK.x + 0.12, 0.16 + Math.sin(k * Math.PI) * 0.02, PARK.z + 0.1 + Math.sin(k * 9) * 0.05); spray.rotation.z = 0.5; mistCloud.visible = k < 0.9; mistCloud.position.set(PARK.x + Math.sin(k * 9) * 0.06, 0.07, PARK.z); (q.sheet!.material as THREE.MeshStandardMaterial).color.lerpColors(dryColour, dampColour, k); }, () => { hiss("mist", 0); spray.position.copy(from); spray.rotation.z = 0; mistCloud.visible = false; q.damp = 1; refresh(); });
      }
      if (id === "blot" && q.sheet && q.damp === 1) { // pressed between towels: damp all through, wet nowhere
        sfx.cloth(); towel.visible = true;
        game.tween(1.1, (k) => { towel.position.set(PARK.x, 0.004 + Math.abs(Math.sin(k * Math.PI * 2)) * 0.03, PARK.z); (q.sheet!.material as THREE.MeshStandardMaterial).color.lerpColors(dampColour, blottedColour, k); }, () => { towel.visible = false; q.damp = 2; refresh(); });
      }
      if (id === "paper" && q.sheet) { // face down on the wet plate
        q.step = "rub";
        game.give(q.sheet, onPlate, new THREE.Vector3(0, 0, 0), new THREE.Euler(0, Math.PI, 0), 1, 0.7, () => { sfx.paper(); refresh(); });
        tool.to.copy(rest); refresh();
      }
      if (id === "press" && q.sheet) toPress();
      if (id === "peel") { q.step = "ink"; baren.position.set(0.62, 0, -0.1); if (game.station === pressStation) lift(); else reveal(); game.setHud({ actions: [], hint: null }); }
      if (id === "take" && q.sheet) { q.carrying = true; sfx.paper(); game.carry(q.sheet); game.setHud({ objective: "Lay the print on the drying rack" }); game.stepBack(); }
    },
  };
  jars.forEach((jar, i) => game.add({ obj: jar, reach: 2.2, label: () => (here() && q.step === "ink" ? "Put some of this ink on the slab" : null), use: () => dab(colours[i], jar, () => { sfx.plop(); q.slab = cover(onSlab); tool.colour = colours[i]; if (q.inked < 0.12) lean(true); refresh(); }) }));
  game.ticks.push((dt) => { if (br.g.position.distanceTo(tool.to) < 0.0005) return false; br.g.position.lerp(tool.to, 1 - Math.pow(0.0002, dt)); return true; });
  const aim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, at.d), new THREE.MeshBasicMaterial());
  aim.visible = false; aim.position.set(-0.1, 0.03, 0);
  G.add(aim);
  game.stand(aim, station, () => (q.carrying ? null : press ? (paper.has() ? "Lay the paper by the plexiglass plate" : "Ink the plexiglass plate") : paper.has() ? "Lay the paper by the gel plate" : "Ink the gel plate"));

  /* through the press: the plate on the bed, the paper on the plate, the felts over both */
  const ctl = room.press.ctl, pa = room.press.at;
  const pressStation: Station = { name: "press", width: 1.5, eye: new THREE.Vector3(pa.x + 0.55, 1.62, pa.z + 1.25), look: new THREE.Vector3(pa.x + 0.35, 0.92, pa.z), hint: () => game.hud.hint, action: (id) => station.action!(id), enter: () => game.feet(pa.x + 0.5, pa.z + 1.2, 0) };
  const toPress = () => {
    q.step = "press";
    tool.to.copy(rest);
    game.enter(pressStation);
    ctl.felts(1, () => {
      const turn = new THREE.Euler(0, G.rotation.y === 0 ? 0 : 0, 0);
      game.give(plate, ctl.bed, ctl.plateAt.clone(), turn, 1, 1.0, () => {
        sfx.set();
        game.give(q.sheet!, onPlate, new THREE.Vector3(0, 0, 0), new THREE.Euler(0, Math.PI, 0), 1, 0.8, () => {
          sfx.paper();
          ctl.felts(0, () => { ctl.job = () => { q.step = "lift"; refresh(); }; refresh(); });
        });
      });
    });
    refresh();
  };
  const lift = () => {
    reveal();
    game.wait(1.6, () => game.give(plate, G, P.clone(), new THREE.Euler(0, 0, 0), 1, 1.0, () => { sfx.set(); refresh(); })); // the plate goes back to its table
  };

  /* the rack */
  game.add({ obj: rack.obj, reach: 2.6, label: () => (q.carrying ? "Lay the print on the drying rack" : null), use: () => {
    const sheet = q.sheet!, pic = q.print!;
    q.carrying = false; q.sheet = null; q.step = "ink";
    game.give(sheet, rack.shelf(), new THREE.Vector3(0, 0, 0), new THREE.Euler(0, 0, 0), 1, 0.6, () => { sfx.paper(); game.setHud({ finished: pic.toDataURL("image/jpeg", 0.92), objective: "Make another: tear a new sheet of paper" }); });
  } });
  game.scene.userData[kind] = { q, tool, G, P, pw, ph, thick, ready, S, SW, SH };
  return { station, ready, where: () => (q.carrying ? "rack" : q.step === "press" || q.step === "lift" ? "press" : q.sheet || paper.has() ? kind : "paper") };
}
