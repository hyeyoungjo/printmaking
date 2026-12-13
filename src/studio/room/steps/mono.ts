// Monotype: one print from a plate that holds no image of its own. Ink is rolled on, things are laid in it, and paper
// takes whatever is there, once. On plexiglass it goes through the press; on a gel plate it is rubbed by hand.
import * as THREE from "three";
import { armFrom } from "../hands";
import { Film, N as INK, inkOf, look } from "../ink";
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
  const SCW0 = 640, plateFilm = new Film(CW, CH), gloss = press ? 0.2 : 0.3;

  /* the plate */
  const plate = new THREE.Group(), thick = press ? 0.004 : 0.009;
  plate.position.copy(P);
  const sheetOfPlate = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.012, thick, ph + 0.012), new THREE.MeshStandardMaterial(press ? { color: "#d9ecf2", roughness: 0.08, transparent: true, opacity: 0.3 } : { color: "#e6edf0", roughness: 0.25, transparent: true, opacity: 0.72 }));
  sheetOfPlate.position.y = thick / 2; sheetOfPlate.castShadow = !press;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.013, thick * 0.9, 0.0015), m.glassEdge); rim.position.set(0, thick / 2, (ph + 0.012) / 2);
  const film = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), plateFilm.material(sheen(), gloss));
  film.rotation.x = -Math.PI / 2; film.position.y = thick + 0.0004;
  plate.add(sheetOfPlate, film); if (press) plate.add(rim);
  G.add(plate);

  /* the slab: a sheet of glass where ink is put down, mixed and rolled out before any of it goes on the plate */
  const SW = 0.34, SH = 0.26, S = new THREE.Vector3(-0.43, 0, 0.17), SCW = SCW0, SCH = Math.round(SCW0 * SH / SW), slabFilm = new Film(SCW, SCH);
  const slab = new THREE.Group();
  slab.position.copy(S);
  { // a pane of float glass: clear from above, green at every edge, and it mirrors the lamps and the window
    const pane = new THREE.MeshPhysicalMaterial({ color: "#f2faf7", roughness: 0.03, transparent: true, opacity: 0.07, envMap: sheen(), envMapIntensity: 0.9, depthWrite: false });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.02, 0.006, SH + 0.02), pane), on = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), slabFilm.material(sheen(), gloss));
    glass.position.y = 0.003; on.rotation.x = -Math.PI / 2; on.position.y = 0.0065; slab.add(glass, on);
    for (const [w, d, x, z] of [[SW + 0.021, 0.0016, 0, (SH + 0.02) / 2], [SW + 0.021, 0.0016, 0, -(SH + 0.02) / 2], [0.0016, SH + 0.021, (SW + 0.02) / 2, 0], [0.0016, SH + 0.021, -(SW + 0.02) / 2, 0]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0058, d), m.glassEdge); e.position.set(x, 0.003, z); slab.add(e); }
  }
  G.add(slab);
  // A surface and the ink on it (ink.ts): amounts per texel, in films; 1 is a good even skin, a knife-load is dozens.
  interface Surface { film: Film; cw: number; ch: number; w: number; h: number }
  const onPlateInk: Surface = { film: plateFilm, cw: CW, ch: CH, w: pw, h: ph }, onSlab: Surface = { film: slabFilm, cw: SCW, ch: SCH, w: SW, h: SH };
  /** Takes ink off a surface: all of it, or leaving a share as a ghost. */
  const thin = (f: Surface, keep: number) => f.film.thin(keep);
  const cover = (f: Surface) => f.film.cover();

  /** The top of a tin's lid: enamel, with the ink that fingers and knives have left on it. */
  const lidTop = (hex: string) => {
    const el = document.createElement("canvas"); el.width = el.height = 128; const x = el.getContext("2d")!;
    x.fillStyle = "#e9e6de"; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = "rgba(120,112,100,.5)"; x.lineWidth = 2; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke();
    x.fillStyle = hex;
    for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, d = 18 + Math.random() * 40; x.globalAlpha = 0.55 + Math.random() * 0.4; x.beginPath(); x.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 5 + Math.random() * 16, 3 + Math.random() * 9, Math.random() * 3, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 });
  };
  /* inks, each in its own jar */
  const colours = press ? INKS : ACRYLICS, jars: THREE.Mesh[] = [];
  colours.forEach((c, i) => {
    const jar = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, press ? 0.05 : 0.085, 24), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMap: sheen(), envMapIntensity: 0.5 })); // ink seen through glass
    body.position.y = press ? 0.025 : 0.0425; body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(press ? 0.03 : 0.012, press ? 0.03 : 0.016, press ? 0.012 : 0.022, 24), press ? [m.paintedSteel, lidTop(c), m.paintedSteel] : m.white);
    lid.position.y = press ? 0.056 : 0.096;
    jar.add(body, lid);
    jar.position.set(-0.78 + (i % 2) * 0.075, 0, -0.3 + Math.floor(i / 2) * 0.085);
    G.add(jar);
    jars.push(body);
  });
  /* the roller, and for the gel plate the baren that rubs the paper down */
  // The roller's skin, bit by bit across it and around it, each bit the size of a texel of the slab so that rolling
  // maps one onto the other. And the bank of ink a roller pushes ahead of itself when there is more than passes under.
  const CIRC = 2 * Math.PI * 0.021, TEXEL = SW / SCW, ACROSS = Math.round(0.1 / TEXEL), AROUND = Math.round(CIRC / TEXEL), CELLS = ACROSS * AROUND;
  const skin = { ink: new Float32Array(CELLS * INK), bank: new Float32Array(ACROSS * INK), turn: 0 };
  const SK = 4, skinPic = canvas(Math.ceil(AROUND / SK), Math.ceil(ACROSS / SK)), skinCtx = skinPic.getContext("2d")!, skinTex = new THREE.CanvasTexture(skinPic);
  skinTex.colorSpace = THREE.SRGBColorSpace; skinTex.wrapS = THREE.RepeatWrapping;
  const rollerMat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: skinTex, roughness: 0.32, envMap: sheen(), envMapIntensity: 0.6 });
  const br = brayer(m), rest = new THREE.Vector3(0.02, 0, 0.31), tool = { held: false, on: null as Surface | null, colour: null as string | null, load: 0, kind: "roller" as "roller" | "knife", run: 0, way: new THREE.Vector2(0, 1), at: new THREE.Vector2(), last: null as THREE.Vector3 | null, to: rest.clone(), speed: 0 };
  br.roll.material = rollerMat;
  br.g.position.copy(rest);
  G.add(br.g);
  const baren = bambooBaren();
  baren.position.set(0.62, 0.0, -0.1);
  if (!press) G.add(baren);
  const blob = (w: number, d: number, dark: number) => {
    const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d")!, g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, `rgba(30,22,14,${dark})`); g.addColorStop(1, "rgba(30,22,14,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    s.rotation.x = -Math.PI / 2; s.renderOrder = 1; return s;
  };
  const underRoller = blob(0.2, 0.13, 0.5), underHandle = blob(0.12, 0.26, 0.38);
  underRoller.position.set(0, 0.0012, 0.004); underHandle.position.set(0.012, 0.0012, 0.13); br.g.add(underRoller, underHandle);
  game.grips.push({ obj: br.g, on: () => game.station === station && q.step === "ink" && tool.kind === "roller" && (tool.held || tool.load > 0.02 || q.slab > 0.01), at: [0, 0.055, 0.125], dir: [0, 0, 1] });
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
    plateFilm.paint(inkCtx); // the ink as a picture, as the paper will find it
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
      if (q.slab > 0.01) a.unshift({ id: "knife", label: tool.kind === "knife" ? "Take the roller" : "Mix with the knife" });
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
  /** One pass of the roller over wet ink.
   *  Where roller and surface meet, the ink on both becomes one film and splits again, half to each: that is all a
   *  nip does (Abbott, Printing Science). Only so much passes under a roller; the rest is pushed ahead as a bank,
   *  spreads along the roller and is laid down further on. So a heap from the knife is flattened and carried, what
   *  the roller lifts it lays down again a turn later, two colours meet in thinner and thinner layers until they are
   *  one, and a loaded roller leaves half its film on a bare plate with every pass. The ink is left pulled up into
   *  points, coarse where it is thick, fine where it is thin. */
  const NIP = 1.7, t = new Float32Array(INK), tmp = [0, 0, 0, 0], bare = [0.012, 0.012, 0.013];
  const lin = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const showSkin = () => {
    const w = skinPic.width, h = skinPic.height, img = skinCtx.createImageData(w, h), d = img.data;
    let sum = 0;
    for (let c = INK - 1; c < skin.ink.length; c += INK) sum += skin.ink[c];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = (Math.min(ACROSS - 1, y * SK) * AROUND + Math.min(AROUND - 1, x * SK)) * INK, i = (y * w + x) * 4;
      look(skin.ink, c, tmp);
      for (let k = 0; k < 3; k++) d[i + k] = 255 * lin(Math.min(1, tmp[k] + bare[k] * (1 - tmp[3])));
      d[i + 3] = 255;
    }
    skinCtx.putImageData(img, 0, 0); skinTex.needsUpdate = true;
    tool.load = sum / CELLS;
  };
  const cleanRoller = () => { skin.ink.fill(0); skin.bank.fill(0); showSkin(); };
  const roll = (f: Surface, a: THREE.Vector3, b: THREE.Vector3) => {
    const ax = (a.x / f.w + 0.5) * f.cw, ay = (a.z / f.h + 0.5) * f.ch, bx = (b.x / f.w + 0.5) * f.cw, by = (b.z / f.h + 0.5) * f.ch, len = Math.hypot(bx - ax, by - ay);
    if (len < 0.5) return;
    const ux = (bx - ax) / len, uy = (by - ay) / len, way = uy >= 0 ? 1 : -1, px = -uy * way, py = ux * way, film = f.film, A = film.a, B = film.b, bank = skin.bank, ink = skin.ink;
    const steps = Math.ceil(len * 2), step = len / steps; // half a texel at a time, so that no texel is stepped over
    for (let s = 0; s < steps; s++) {
      const cx = ax + ux * (s + 0.5) * step, cy = ay + uy * (s + 0.5) * step, around = (((Math.floor(skin.turn + way * (s + 0.5) * step) % AROUND) + AROUND) % AROUND);
      for (let j = 0; j < ACROSS; j++) {
        const off = j - ACROSS / 2 + 0.5, x = Math.round(cx + px * off - 0.5), y = Math.round(cy + py * off - 0.5);
        if (x < 0 || y < 0 || x >= f.cw || y >= f.ch) continue; // hanging over the edge of the glass
        const at = y * f.cw + x, i = at * 4, c = (j * AROUND + around) * INK, k = j * INK;
        const touch = Math.min(1, (ACROSS / 2 - Math.abs(off)) / 9) * Math.min(1, 0.25 + (tool.run + s * step) / 14); // the ends of a roller bear less, and it does not come down all at once
        // all the ink that meets here
        t[0] = A[i] + ink[c] + bank[k]; t[1] = A[i + 1] + ink[c + 1] + bank[k + 1]; t[2] = A[i + 2] + ink[c + 2] + bank[k + 2]; t[3] = A[i + 3] + ink[c + 3] + bank[k + 3];
        t[4] = B[i] + ink[c + 4] + bank[k + 4]; t[5] = B[i + 1] + ink[c + 5] + bank[k + 5]; t[6] = B[i + 2] + ink[c + 6] + bank[k + 6]; t[7] = B[i + 3] + ink[c + 7] + bank[k + 7];
        const all = t[7];
        if (all < 1e-5) continue;
        const pass = Math.min(1, 2 * NIP / all), half = 0.5 * pass * touch, keep = 1 - touch; // what is not touched stays as it was
        const rest = 1 - pass; // what does not fit under the roller goes on ahead
        for (let n = 0; n < 4; n++) {
          const sa = A[i + n], sb = B[i + n], ra = ink[c + n], rb = ink[c + n + 4], ka = bank[k + n], kb = bank[k + n + 4];
          A[i + n] = sa * keep + t[n] * half; B[i + n] = sb * keep + t[n + 4] * half;
          ink[c + n] = ra * keep + t[n] * half; ink[c + n + 4] = rb * keep + t[n + 4] * half;
          bank[k + n] = ka * keep + t[n] * rest * touch; bank[k + n + 4] = kb * keep + t[n + 4] * rest * touch;
        }
        const left = B[i + 3];
        film.skin[at] = left < 0.02 ? 0 : Math.min(255, 70 + 150 * Math.min(1, left / NIP)); // thicker ink, coarser points
      }
      // the bank spreads along the roller as it is pushed
      for (let n = 0; n < INK; n++) { let prev = bank[n]; for (let j = 1; j < ACROSS - 1; j++) { const k = j * INK + n, here = bank[k], next = bank[k + INK]; bank[k] = here + 0.22 * (prev + next - 2 * here); prev = here; } }
    }
    skin.turn += way * len; tool.run += len;
    tool.way.set(ux, uy); tool.at.set(bx, by);
    film.changed();
    showSkin();
  };
  /** The roller comes off the surface: the bank it was pushing is left where it stopped, as a ridge. */
  const setDown = (f: Surface) => {
    const ux = tool.way.x, uy = tool.way.y, way = uy >= 0 ? 1 : -1, px = -uy * way, py = ux * way, bank = skin.bank;
    for (let j = 0; j < ACROSS; j++) {
      const off = j - ACROSS / 2 + 0.5, x = Math.round(tool.at.x + px * off + ux * 1.5 - 0.5), y = Math.round(tool.at.y + py * off + uy * 1.5 - 0.5), k = j * INK;
      if (bank[k + INK - 1] < 1e-5 || x < 0 || y < 0 || x >= f.cw || y >= f.ch) continue;
      for (const [back, share] of [[0, 0.4], [1, 0.3], [2, 0.2], [3, 0.1]]) { // trailing off behind where it stopped
        const xx = Math.round(x - ux * back), yy = Math.round(y - uy * back);
        if (xx < 0 || yy < 0 || xx >= f.cw || yy >= f.ch) continue;
        const i = (yy * f.cw + xx) * 4;
        for (let n = 0; n < 4; n++) { f.film.a[i + n] += bank[k + n] * share; f.film.b[i + n] += bank[k + n + 4] * share; }
      }
    }
    bank.fill(0);
    f.film.changed();
  };
  /** A knife-load of ink wiped off onto the slab: a heap where the knife lands, a ridged smear trailing from it, a lip
   *  where the blade lifts. from and to are how far along the wipe this call lays (0 to 1), so it can follow the knife. */
  interface Wipe { cx: number; cy: number; ux: number; uy: number; len: number; wide: number; ink: Float32Array; phase: number[] }
  const wipe = (hex: string): Wipe => {
    const turn = -0.5 + Math.random() * 1.0 + (Math.random() < 0.5 ? Math.PI : 0), len = 110 + Math.random() * 40;
    return { cx: (0.26 + Math.random() * 0.48) * SCW, cy: (0.3 + Math.random() * 0.4) * SCH, ux: Math.cos(turn), uy: Math.sin(turn), len, wide: 20 + Math.random() * 6, ink: inkOf(hex), phase: Array.from({ length: 6 }, () => Math.random() * 6.28) };
  };
  const smear = (w: Wipe, from: number, to: number) => {
    const sx = w.cx - w.ux * w.len / 2, sy = w.cy - w.uy * w.len / 2, r = w.len / 2 + w.wide + 20;
    const x0 = Math.max(0, Math.floor(w.cx - r)), y0 = Math.max(0, Math.floor(w.cy - r)), x1 = Math.min(SCW, Math.ceil(w.cx + r)), y1 = Math.min(SCH, Math.ceil(w.cy + r));
    const P = w.phase;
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
      const at = y * SCW + x;
      slabFilm.add(at, w.ink, thick); slabFilm.skin[at] = 0; // smooth as the blade left it
    }
    slabFilm.changed();
  };
  /** The knife drawn over the slab by hand. The blade scrapes up what lies under it, all but a thin smear, and
   *  carries it along as a bank that mixes as it goes; it combs the smear it leaves into streaks, lets ink out past
   *  both ends as ridges, and where it is lifted the bank stays as a heap. This is how two inks are worked into each
   *  other before any rolling. */
  const BLADE = Math.round(0.05 / TEXEL), blade = { bank: new Float32Array(BLADE * INK), comb: Float32Array.from({ length: BLADE }, (_, j) => (0.5 + Math.random() * 1.3) * (j < 3 || j > BLADE - 4 ? 5 : 1)), ax: -0.5, ay: -0.866 };
  const scrape = (a: THREE.Vector3, b: THREE.Vector3) => {
    const f = onSlab, ax = (a.x / f.w + 0.5) * f.cw, ay = (a.z / f.h + 0.5) * f.ch, bx = (b.x / f.w + 0.5) * f.cw, by = (b.z / f.h + 0.5) * f.ch, len = Math.hypot(bx - ax, by - ay);
    if (len < 0.5) return;
    const steps = Math.ceil(len * 2), A = slabFilm.a, B = slabFilm.b, bank = blade.bank, LEAVES = 0.22, HOLDS = 70;
    for (let s = 0; s < steps; s++) {
      const tx = ax + (bx - ax) * (s + 0.5) / steps, ty = ay + (by - ay) * (s + 0.5) / steps;
      for (let j = 0; j < BLADE; j++) {
        const x = Math.round(tx - blade.ax * j - 0.5), y = Math.round(ty - blade.ay * j - 0.5);
        if (x < 0 || y < 0 || x >= f.cw || y >= f.ch) continue;
        const at = y * f.cw + x, i = at * 4, k = j * INK, all = B[i + 3] + bank[k + 7];
        if (all < 1e-5) continue;
        const stays = Math.min(all, LEAVES * blade.comb[j] + Math.max(0, all - HOLDS)), part = stays / all, rest = 1 - part;
        for (let n = 0; n < 4; n++) { const ta = A[i + n] + bank[k + n], tb = B[i + n] + bank[k + n + 4]; A[i + n] = ta * part; B[i + n] = tb * part; bank[k + n] = ta * rest; bank[k + n + 4] = tb * rest; }
        slabFilm.skin[at] = 0;
      }
      for (let n = 0; n < INK; n++) { let prev = bank[n]; for (let j = 1; j < BLADE - 1; j++) { const k = j * INK + n, here = bank[k], next = bank[k + INK]; bank[k] = here + 0.2 * (prev + next - 2 * here); prev = here; } } // it works along the blade
    }
    tool.at.set(bx, by);
    slabFilm.changed();
  };
  /** The knife comes off the glass: what it carried is left there. */
  const unload = () => {
    const bank = blade.bank;
    for (let j = 0; j < BLADE; j++) {
      const k = j * INK;
      if (bank[k + 7] < 1e-5) continue;
      for (const [dx, dy, share] of [[0, 0, 0.4], [1, 0, 0.15], [-1, 0, 0.15], [0, 1, 0.15], [0, -1, 0.15]]) {
        const x = Math.round(tool.at.x - blade.ax * j + dx - 0.5), y = Math.round(tool.at.y - blade.ay * j + dy - 0.5);
        if (x < 0 || y < 0 || x >= SCW || y >= SCH) continue;
        const i = (y * SCW + x) * 4;
        for (let n = 0; n < 4; n++) { slabFilm.a[i + n] += bank[k + n] * share; slabFilm.b[i + n] += bank[k + n + 4] * share; }
      }
    }
    bank.fill(0); slabFilm.changed();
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
  const knifeAt = new THREE.Vector3(S.x + 0.06, 0.03, S.z + 0.07), YAW = Math.atan2(-blade.ay, blade.ax); // where the tip is while it is in the hand
  game.ticks.push((dt) => {
    if (tool.kind !== "knife" || knifeBusy) return false;
    const tip = new THREE.Vector3(knifeAt.x, tool.held ? 0.008 : 0.03, knifeAt.z), want = new THREE.Vector3(tip.x - Math.cos(YAW) * 0.085, tip.y + Math.sin(0.3) * 0.085, tip.z + Math.sin(YAW) * 0.085);
    knife.rotation.set(0, YAW, -0.3);
    if (knife.position.distanceTo(want) < 0.0005) return false;
    knife.position.lerp(want, 1 - Math.pow(0.0001, dt)); return true;
  });
  game.grips.unshift({ obj: knife, on: () => tool.kind === "knife" && !knifeBusy && game.station === station && q.step === "ink", at: [-0.05, 0.004, 0], dir: [1, 0, 0], hold: "light" });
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
  const near = { on: false, look: new THREE.Vector3(-0.3, 0, 0.14).applyEuler(G.rotation).add(G.position) }; // slab and plate, looked at closely from where you stand
  const lean = (inward: boolean) => {
    if (near.on === inward || !here()) return;
    near.on = inward;
    if (inward) game.view(station.eye, near.look, 0.7, 1.8); else game.view(station.eye, station.look, 0.7, 1);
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
          if (tool.kind === "knife") { if (onGlass && !knifeBusy) { tool.held = true; tool.on = onSlab; tool.last = sp.clone(); tool.at.set((sp.x / SW + 0.5) * SCW, (sp.z / SH + 0.5) * SCH); } return true; }
          if (inside || onGlass) { tool.held = true; tool.run = 0; tool.on = onGlass ? onSlab : onPlateInk; tool.last = (onGlass ? sp : p).clone(); return true; }
          return;
        }
        if (q.drag) {
          if (type === "move") { q.drag.x = p.x; q.drag.z = p.z; q.drag.mesh.position.x = p.x; q.drag.mesh.position.z = p.z; }
          if (type === "up") { if (Math.abs(p.x) > pw / 2 + 0.02 || Math.abs(p.z) > ph / 2 + 0.02) { laid.splice(laid.indexOf(q.drag), 1); q.drag.mesh.removeFromParent(); } q.drag = null; refresh(); }
          return;
        }
        if (tool.kind === "knife") {
          if (!tool.held || !tool.last) return true;
          if (type === "up") { unload(); tool.held = false; tool.last = null; hiss("roll", 0); q.slab = cover(onSlab); refresh(); game.wake(); return true; }
          if (sp.distanceTo(tool.last) > 0.002) { scrape(tool.last, sp); hiss("roll", 0.025, 420, 1.4); tool.last.copy(sp); }
          knifeAt.set(S.x + sp.x, 0.012, S.z + sp.z);
          game.wake();
          return true;
        }
        if (tool.held && tool.last && tool.on) {
          const at = tool.on === onSlab ? sp : p, base = tool.on === onSlab ? S : P, top = tool.on === onSlab ? 0.007 : thick;
          if (type === "up") { setDown(tool.on); tool.held = false; tool.last = null; hiss("roll", 0); q.inked = cover(onPlateInk); q.slab = cover(onSlab); if (q.inked > 0.12) lean(false); refresh(); return; }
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
      if (id === "knife") { if (tool.kind === "knife") { tool.kind = "roller"; knife.position.copy(knifeRest); knife.rotation.set(0, 0.5, 0); } else { tool.kind = "knife"; tool.to.copy(rest); lean(true); } tool.held = false; tool.last = null; refresh(); game.wake(); }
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
  jars.forEach((jar, i) => game.add({ obj: jar, reach: 2.2, label: () => (here() && q.step === "ink" ? "Put some of this ink on the slab" : null), use: () => { if (tool.kind === "knife") { tool.kind = "roller"; tool.held = false; } dab(colours[i], jar, () => { sfx.plop(); q.slab = cover(onSlab); tool.colour = colours[i]; if (q.inked < 0.12) lean(true); refresh(); }); } }));
  // The roller turns toward the arm that holds it, handle up: nobody rolls with the handle lying flat and square to
  // the wrist. It settles a little behind the hand, so that it has some weight.
  br.g.rotation.order = "YXZ";
  const sh = new THREE.Vector3(), sh2 = new THREE.Vector3();
  game.ticks.push((dt) => {
    const inHand = here() && q.step === "ink" && tool.kind === "roller" && (tool.held || tool.load > 0.02 || q.slab > 0.01);
    let yaw = 0, pitch = 0;
    if (inHand) { G.worldToLocal(armFrom(game, false, br.g.getWorldPosition(sh2), sh)); yaw = Math.max(-1, Math.min(1, Math.atan2(sh.x - br.g.position.x, sh.z - br.g.position.z) * 0.9)); pitch = -0.42; }
    const away = br.g.position.distanceTo(tool.to), turn = Math.abs(yaw - br.g.rotation.y) + Math.abs(pitch - br.g.rotation.x);
    if (away < 0.0005 && turn < 0.002) return false;
    br.g.position.lerp(tool.to, 1 - Math.exp(-dt * Math.LN2 / 0.05));
    const k = 1 - Math.exp(-dt * Math.LN2 / 0.14);
    br.g.rotation.y += (yaw - br.g.rotation.y) * k; br.g.rotation.x += (pitch - br.g.rotation.x) * k;
    return true;
  });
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
