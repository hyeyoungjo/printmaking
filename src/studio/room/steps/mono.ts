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

  /* the plate */
  const plate = new THREE.Group(), thick = press ? 0.004 : 0.009;
  plate.position.copy(P);
  const sheetOfPlate = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.012, thick, ph + 0.012), new THREE.MeshStandardMaterial(press ? { color: "#d9ecf2", roughness: 0.08, transparent: true, opacity: 0.3 } : { color: "#e6edf0", roughness: 0.25, transparent: true, opacity: 0.72 }));
  sheetOfPlate.position.y = thick / 2; sheetOfPlate.castShadow = !press;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.013, thick * 0.9, 0.0015), m.glassEdge); rim.position.set(0, thick / 2, (ph + 0.012) / 2);
  const film = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshStandardMaterial({ map: inkTex, transparent: true, roughness: press ? 0.24 : 0.42, depthWrite: false }));
  film.rotation.x = -Math.PI / 2; film.position.y = thick + 0.0004;
  plate.add(sheetOfPlate, film); if (press) plate.add(rim);
  G.add(plate);

  /* the slab: a sheet of glass where ink is put down, mixed and rolled out before any of it goes on the plate */
  const SW = 0.34, SH = 0.26, S = new THREE.Vector3(-0.43, 0, 0.17), SCW = 384, SCH = Math.round(384 * SH / SW);
  const slabInk = canvas(SCW, SCH), slabCtx = slabInk.getContext("2d", { willReadFrequently: true })!, slabTex = new THREE.CanvasTexture(slabInk);
  slabTex.colorSpace = THREE.SRGBColorSpace;
  const grain = canvas(128, 128), gg = grain.getContext("2d")!; // the pebbled skin of rolled ink
  for (let i = 0; i < 128 * 128; i++) { const v = 110 + Math.random() * 90; gg.fillStyle = `rgb(${v},${v},${v})`; gg.fillRect(i % 128, Math.floor(i / 128), 1, 1); }
  const grainTex = new THREE.CanvasTexture(grain); grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.repeat.set(5, 5);
  const wet = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: press ? 0.22 : 0.4, bumpMap: grainTex, bumpScale: 1.2, depthWrite: false });
  const slab = new THREE.Group();
  slab.position.copy(S);
  { const glass = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.02, 0.006, SH + 0.02), new THREE.MeshStandardMaterial({ color: "#eef4f2", roughness: 0.06, transparent: true, opacity: 0.55 })), edge = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.021, 0.0055, 0.0015), m.glassEdge), on = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), wet(slabTex));
    glass.position.y = 0.003; edge.position.set(0, 0.003, (SH + 0.02) / 2); on.rotation.x = -Math.PI / 2; on.position.y = 0.0065; slab.add(glass, edge, on); }
  G.add(slab);
  // How thick the ink lies, in films: 1 is a good even skin, a dab from the knife is dozens. Colour is in the canvas.
  interface Surface { ctx: CanvasRenderingContext2D; cw: number; ch: number; w: number; h: number; tex: THREE.Texture; give: number; amt: Float32Array; px: number }
  const surface = (ctx: CanvasRenderingContext2D, cw: number, ch: number, w: number, h: number, tex: THREE.Texture, give: number): Surface => ({ ctx, cw, ch, w, h, tex, give, amt: new Float32Array(cw * ch), px: (w / cw) * (h / ch) });
  const onPlateInk = surface(inkCtx, CW, CH, pw, ph, inkTex, 0.34), onSlab = surface(slabCtx, SCW, SCH, SW, SH, slabTex, 0.4);
  const seen = (amount: number) => Math.round(255 * (1 - Math.exp(-amount * 2.6))); // a thin film lets the glass show through
  /** Takes ink off a surface: all of it, or leaving a share as a ghost. */
  const thin = (f: Surface, keep: number) => {
    const img = f.ctx.getImageData(0, 0, f.cw, f.ch), d = img.data;
    for (let i = 0; i < f.amt.length; i++) { f.amt[i] *= keep; d[i * 4 + 3] = seen(f.amt[i]); }
    f.ctx.putImageData(img, 0, 0); f.tex.needsUpdate = true;
  };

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
  const rollerMat = new THREE.MeshStandardMaterial({ color: "#1b1c1e", roughness: 0.3 }), bare = new THREE.Color("#1b1c1e");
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
   *  some of what it carries, until both hold the same thin film. So a blob on the slab comes up onto the roller and
   *  is laid down again beside it; two colours rolled together become a third, as pigments do (blue and yellow go
   *  green); a loaded roller leaves its film on a bare plate and runs dry doing it; and a roller taken over another
   *  colour comes away dirty. */
  const rollerRGB = [0.03, 0.03, 0.03], streak = Array.from({ length: 24 }, () => 0.86 + Math.random() * 0.24), ROLLER = 0.1 * 0.13; // the roller's own skin, in square meters
  const lin = (v: number) => Math.pow(v / 255, 2.2), out = (v: number) => Math.round(255 * Math.pow(v, 1 / 2.2));
  const roll = (f: Surface, a: THREE.Vector3, b: THREE.Vector3) => {
    const ax = (a.x / f.w + 0.5) * f.cw, ay = (a.z / f.h + 0.5) * f.ch, bx = (b.x / f.w + 0.5) * f.cw, by = (b.z / f.h + 0.5) * f.ch, len = Math.hypot(bx - ax, by - ay);
    if (len < 0.5) return;
    const half = 0.05 / f.w * f.cw, ux = (bx - ax) / len, uy = (by - ay) / len, pad = half + 2;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad)), x1 = Math.min(f.cw, Math.ceil(Math.max(ax, bx) + pad)), y1 = Math.min(f.ch, Math.ceil(Math.max(ay, by) + pad));
    if (x1 <= x0 || y1 <= y0) return;
    const img = f.ctx.getImageData(x0, y0, x1 - x0, y1 - y0), d = img.data, got = [0, 0, 0], unit = f.px / ROLLER; // one pixel of film, as a share of what the roller holds
    let came = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const rx = x + 0.5 - ax, ry = y + 0.5 - ay, along = rx * ux + ry * uy, across = -rx * uy + ry * ux;
      if (along < 0 || along > len || Math.abs(across) > half) continue;
      const at = y * f.cw + x, i = ((y - y0) * (x1 - x0) + (x - x0)) * 4, has = f.amt[at], load = tool.load;
      const edge = Math.abs(across) > half - 2 ? 1.2 : 1, tack = (0.72 + Math.random() * 0.56) * streak[Math.floor((across / half * 0.5 + 0.5) * 23.99)]; // never quite even: that is the pebbled skin
      const want = load * edge * tack;
      let next = has + (want - has) * f.give; // toward the same film on both
      if (next < has) next = Math.max(next, has - Math.max(0, 1.5 - load) / unit * 0.02, has - 6); // a roller only lifts so much from a pile in one turn
      if (next > has) { // the roller lays some down
        const share = (next - has) / Math.max(0.004, next);
        if (has < 0.01) { d[i] = out(rollerRGB[0]); d[i + 1] = out(rollerRGB[1]); d[i + 2] = out(rollerRGB[2]); }
        else for (let c = 0; c < 3; c++) d[i + c] = out(Math.exp((1 - share) * Math.log(Math.max(0.02, lin(d[i + c]))) + share * Math.log(rollerRGB[c])));
      } else if (has > 0.01) { // the roller lifts some, and takes its colour with it
        const up = (has - next) * unit, share = Math.min(0.95, up / (up + Math.max(0.01, load)));
        for (let c = 0; c < 3; c++) rollerRGB[c] = Math.exp((1 - share) * Math.log(rollerRGB[c]) + share * Math.log(Math.max(0.02, lin(d[i + c]))));
        came += up;
      }
      if (has > 0.05 && load > 0.05) { // and where both are wet, the colours work into each other
        const w = 0.2 * Math.min(1, load) / (Math.min(1, load) + Math.min(1, has));
        for (let c = 0; c < 3; c++) { const here = Math.max(0.02, lin(d[i + c])); d[i + c] = out(Math.exp((1 - w) * Math.log(here) + w * Math.log(rollerRGB[c]))); rollerRGB[c] = Math.exp((1 - unit * 0.3) * Math.log(rollerRGB[c]) + unit * 0.3 * Math.log(here)); }
      }
      tool.load = Math.max(0, Math.min(1.6, load - (next - has) * unit));
      f.amt[at] = next;
      d[i + 3] = seen(next);
    }
    void got; void came;
    f.ctx.putImageData(img, x0, y0);
    f.tex.needsUpdate = true;
    rollerMat.color.setRGB(rollerRGB[0], rollerRGB[1], rollerRGB[2]).lerp(bare, 1 - Math.min(1, tool.load * 2.5));
  };
  /** A dab of ink on the slab, as from a knife or a tube. */
  const dab = (hex: string) => {
    const cx = (0.2 + Math.random() * 0.6) * SCW, cy = (0.25 + Math.random() * 0.5) * SCH, c = new THREE.Color(hex), rgb = [out(Math.max(0.02, c.r)), out(Math.max(0.02, c.g)), out(Math.max(0.02, c.b))];
    const img = slabCtx.getImageData(0, 0, SCW, SCH), d = img.data, lumps = Array.from({ length: 5 }, () => [cx + (Math.random() - 0.5) * 22, cy + (Math.random() - 0.5) * 14, 9 + Math.random() * 7]);
    for (let y = 0; y < SCH; y++) for (let x = 0; x < SCW; x++) {
      let thick = 0;
      for (const [lx, ly, lr] of lumps) { const q = 1 - Math.hypot(x - lx, y - ly) / lr; if (q > 0) thick = Math.max(thick, 22 + q * 60); } // piled up, highest in the middle
      if (!thick) continue;
      const at = y * SCW + x, i = at * 4, has = onSlab.amt[at], share = thick / (thick + has);
      for (let k = 0; k < 3; k++) d[i + k] = has < 0.01 ? rgb[k] : out(Math.exp((1 - share) * Math.log(Math.max(0.02, lin(d[i + k]))) + share * Math.log(lin(rgb[k]))));
      onSlab.amt[at] = has + thick;
      d[i + 3] = seen(onSlab.amt[at]);
    }
    slabCtx.putImageData(img, 0, 0);
    slabTex.needsUpdate = true;
  };
  const cover = (ctx: CanvasRenderingContext2D) => { const d = ctx.getImageData(0, 0, CW, CH).data; let n = 0; for (let i = 3; i < d.length; i += 64) if (d[i] > 60) n++; return n / (d.length / 64); };
  const station: Station = {
    name: kind, width: 1.25,
    eye: new THREE.Vector3(-0.08, 0.66, 0.66).applyEuler(G.rotation).add(G.position), look: new THREE.Vector3(-0.08, 0, 0.08).applyEuler(G.rotation).add(G.position),
    enter: () => { game.feet(G.position.x + Math.sin(G.rotation.y) * 0.95, G.position.z + Math.cos(G.rotation.y) * 0.95, G.rotation.y); bring(); game.setHud({ objective: press ? "A monotype on plexiglass: ink, things, the press" : "A monotype on the gel plate: paint, things, rub" }); refresh(); },
    leave: () => { hiss("roll", 0); tool.held = false; tool.last = null; tool.to.copy(rest); },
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
          if (type === "up") { tool.held = false; tool.last = null; hiss("roll", 0); q.inked = cover(inkCtx); q.slab = cover(slabCtx); refresh(); return; }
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
        if (type === "up") { tool.last = null; hiss("roll", 0); q.rubbed = cover(rubCtx); refresh(); return; }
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
        }, () => { cloth.visible = false; thin(onPlateInk, 0); for (const o of laid.splice(0)) o.mesh.removeFromParent(); q.inked = 0; q.dirty = false; tool.colour = null; tool.load = 0; rollerRGB.fill(0.03); rollerMat.color.set("#1b1c1e"); tool.to.copy(rest); refresh(); });
      }
      if (id === "slab") { thin(onSlab, 0); q.slab = 0; sfx.cloth(); refresh(); }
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
  jars.forEach((jar, i) => game.add({ obj: jar, reach: 2.2, label: () => (here() && q.step === "ink" ? "Put some of this ink on the slab" : null), use: () => { dab(colours[i]); sfx.plop(); q.slab = cover(slabCtx); tool.colour = colours[i]; refresh(); } }));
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
