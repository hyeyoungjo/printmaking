// Cyanotype, from the film to the print on the line: coat, dry, expose, wash, hang.
import * as THREE from "three";
import { hiss, sfx } from "./audio";
import { inkOnClear, type Films } from "./film";
import type { Game, Station } from "./game";
import type { Pocket, Rack } from "./main";
import { Sheet } from "./sheet";
import { foamBrush } from "./props/foamBrush";
import { Field, NOISE, SHEET_GLSL, canFloat, wavePass } from "./sim";
import { FONT, label } from "./textures";
import { ROOM, TABLE_H, box, cyl, std } from "./world";

const FLAT = new THREE.Euler(0, 0, 0);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A place where a sheet lies flat with its top away from whoever stands at `yaw`. */
function spot(parent: { add: (o: THREE.Object3D) => unknown }, x: number, y: number, z: number, yaw = 0) {
  const turn = new THREE.Group(), flat = new THREE.Group();
  turn.position.set(x, y, z);
  turn.rotation.y = yaw;
  flat.rotation.x = -Math.PI / 2;
  turn.add(flat);
  parent.add(turn);
  return flat;
}

/** A part of the room the steps of one station live in. The old studio has them where they were written; another room moves them. */
export interface Zone {
  add: (o: THREE.Object3D) => void;
  stand: (game: Game, obj: THREE.Object3D, s: Station, label: () => string | null) => void;
  feet: (game: Game, x: number, z: number, yaw: number) => void;
  lean: (game: Game, eye: THREE.Vector3, look: THREE.Vector3) => void;
  /** A point of the station, as a point of the room. */
  world: (v: THREE.Vector3) => THREE.Vector3;
  /** A ray handed to a station's pointer, back as a ray of the room, for work done against things themselves. */
  ray: (r: THREE.Ray) => THREE.Ray;
}
export interface CyanoOptions {
  zones?: Partial<Record<"desk" | "coat" | "dry" | "frame" | "wash", Zone>>;
  uv?: boolean; // exposed under a UV lamp, not at the window
  lamp?: (on: number) => void; // the lamp, 0-1
  sinkDepth?: number;
  ownPaper?: boolean; // paper is torn first and brought here, not waiting on the table
  again?: () => void; // a print is finished: time for new paper
  words?: Record<string, string>; // other names for places, where the room differs
  hidePrinter?: boolean; // the room has its own
}

export function setupCyanotype(game: Game, films: Films, pocket: Pocket, rack: Rack, opts: CyanoOptions = {}) {
  const { scene, mats } = game.world, r = game.renderer;
  const here: Zone = { add: (o) => scene.add(o), stand: (g, obj, st, label) => g.stand(obj, st, label), feet: (g, x, z, yaw) => g.feet(x, z, yaw), lean: (g, eye, look) => g.lean(eye, look), world: (v) => v, ray: (ray) => ray };
  const zone = (name: keyof NonNullable<CyanoOptions["zones"]>) => opts.zones?.[name] ?? here;
  const say = (text: string) => opts.words?.[text] ?? text;
  const filmTex = new THREE.CanvasTexture(films.film);
  const q = {
    where: (opts.ownPaper ? "none" : "table") as "none" | "table" | "hand" | "drawer" | "frame" | "tray" | "held" | "line",
    sheet: null as unknown as Sheet,
    hung: [] as Sheet[],
  };
  const goal = (objective: string, step: number) => game.setHud({ objective: say(objective), progress: { ...game.hud.progress, cyano: step } });
  const items = pocket.show;

  /* ---------- the desk: the design, and the printer that puts it on film ---------- */
  {
    const Z = zone("desk");
    const x = ROOM.x0, top = 0.76;
    const laptop = new THREE.Group();
    laptop.add(box(0.24, 0.014, 0.33, mats.steel, 0, 0.007, 0));
    const screenTex = new THREE.CanvasTexture(films.film);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const lid = new THREE.Group(), sh = 0.22, sw = sh * Math.min(1.45, Math.max(0.7, films.aspect));
    lid.add(box(0.008, 0.23, 0.33, mats.steel, 0, 0.115, 0));
    const shown = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    shown.rotation.y = Math.PI / 2;
    shown.position.set(0.0045, 0.118, 0);
    lid.add(shown);
    lid.position.set(-0.115, 0.012, 0);
    lid.rotation.z = 0.28;
    laptop.add(lid);
    laptop.position.set(x + 0.36, top, 0.5);
    Z.add(laptop);
    if (films.id) game.add({ obj: laptop, label: () => "Change the design in the image editor", use: () => { location.hash = `#/film/${films.id}`; } });

    const printer = new THREE.Group();
    printer.add(box(0.36, 0.15, 0.44, mats.white, 0, 0.075, 0));
    printer.add(box(0.3, 0.02, 0.38, mats.black, 0.02, 0.152, 0, false));
    printer.add(box(0.02, 0.03, 0.34, mats.black, 0.181, 0.06, 0, false));
    printer.add(box(0.2, 0.008, 0.36, std("#d8d6ce", 0.6), 0.27, 0.035, 0));
    printer.position.set(x + 0.3, top, -0.2);
    Z.add(printer);
    if (opts.hidePrinter) for (const c of printer.children) c.visible = false;
    const out = spot(printer, 0.05, 0.046, 0, -Math.PI / 2);
    const sheetFilm = filmSheet(films, 0.27);
    sheetFilm.visible = false;
    out.add(sheetFilm);
    let state: "idle" | "printing" | "ready" | "taken" = "idle";
    game.add({
      obj: printer, reach: 2.3,
      label: () => (state === "idle" ? "Print the film" : state === "ready" ? "Take the film" : null),
      use: () => {
          if (state === "idle") {
          state = "printing";
          sheetFilm.visible = true;
          sheetFilm.position.set(0, -0.2, 0);
          hiss("printer", 0.05, 900, 3);
          game.tween(2.6, (k) => { sheetFilm.position.y = -0.2 + 0.42 * k; hiss("printer", 0.05, 800 + 500 * Math.abs(Math.sin(k * 40)), 3); }, () => { hiss("printer", 0); sfx.paper(); state = "ready"; game.refreshHint(); });
        } else if (state === "ready") {
          state = "taken";
          sfx.paper();
          game.give(sheetFilm, game.hand, v3(0.05, -0.5, -0.3), new THREE.Euler(-1.2, 0, 0), 0.5, 0.45, () => { sheetFilm.visible = false; pocket.film = true; items(); goal("In the dark corner: coat paper for a cyanotype, or a screen for a screen print", 1); });
        }
      },
    });
  }

  /* ---------- the dark corner: mixing and coating ---------- */
  const Z = zone("coat");
  const Y = TABLE_H + 0.0085, tableAt = v3(-2.2, Y, ROOM.z0 + 0.34);
  const tableSpot = spot(Z, tableAt.x, tableAt.y, tableAt.z);
  const board = box(0.5, 0.006, 0.56, std("#2e3336", 0.9), tableAt.x, TABLE_H + 0.003, tableAt.z, false);
  Z.add(board);
  const tape = new THREE.Group();
  Z.add(tape);
  const newSheet = () => {
    q.sheet = new Sheet(r, films.aspect);
    tableSpot.add(q.sheet.mesh);
    q.where = "table";
    tape.clear();
    const tm = std("#e5d29a", 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const t = box(0.05, 0.001, 0.018, tm, tableAt.x + sx * (q.sheet.w / 2 - 0.004), Y + 0.001, tableAt.z + sz * (q.sheet.h / 2 - 0.004), false);
      t.rotation.y = sx * sz * 0.78;
      tape.add(t);
    }
    tape.visible = true;
  };
  const none = opts.ownPaper ? new Sheet(r, films.aspect) : null; // stands in while there is no paper, so nothing has to ask
  if (none) q.sheet = none; else newSheet();
  /** Paper torn elsewhere arrives in the hand. */
  const take = (sheet: Sheet) => { q.sheet = sheet; q.where = "hand"; };
  const layDown = () => {
    if (q.where !== "hand" || q.sheet.stage !== "blank") return;
    q.where = "table";
    sfx.paper();
    game.give(q.sheet.mesh, tableSpot, v3(0, 0, 0), FLAT, 1, 0.5);
    tape.clear();
    const tm = std("#e5d29a", 0.9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const t = box(0.05, 0.001, 0.018, tm, tableAt.x + sx * (q.sheet.w / 2 - 0.004), Y + 0.001, tableAt.z + sz * (q.sheet.h / 2 - 0.004), false);
      t.rotation.y = sx * sz * 0.78;
      tape.add(t);
    }
    tape.visible = true;
  };

  const bottle = (text: string, x: number, z: number, capColor: string) => {
    const g = new THREE.Group(), glass = std("#5a3414", 0.2, 0, { transparent: true, opacity: 0.92 });
    g.add(cyl(0.032, 0.11, glass, 0, 0.055, 0));
    g.add(cyl(0.032, 0.03, glass, 0, 0.125, 0, 0.012));
    g.add(cyl(0.014, 0.022, std(capColor, 0.6), 0, 0.15, 0));
    const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.0325, 0.0325, 0.06, 16, 1, true, -0.9, 1.8), std(label(128, 128, (c, w, h) => {
      c.fillStyle = "#f4efe0"; c.fillRect(0, 0, w, h);
      c.fillStyle = "#1f2326"; c.font = `800 92px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2 + 6);
    }), 0.8));
    lab.position.y = 0.055;
    g.add(lab);
    g.position.set(x, TABLE_H, z);
    Z.add(g);
    return g;
  };
  const cupAt = v3(tableAt.x + 0.4, TABLE_H, tableAt.z + 0.06);
  const cup = new THREE.Group();
  cup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.07, 20, 1, true), std("#e8f2f2", 0.05, 0, { transparent: true, opacity: 0.28, side: THREE.DoubleSide })));
  cup.children[0].position.y = 0.035;
  const liquidMat = std("#b9c95a", 0.08, 0, { transparent: true, opacity: 0.9 });
  const liquid = cyl(0.033, 1, liquidMat, 0, 0, 0, 0.036);
  liquid.castShadow = false;
  liquid.scale.y = 0.0001;
  cup.add(liquid);
  cup.position.copy(cupAt);
  Z.add(cup);
  const mix = { a: false, b: false, level: 0, busy: false };
  const fill = (to: number) => { liquid.scale.y = Math.max(0.0001, to); liquid.position.y = 0.004 + to / 2; };
  const stream = cyl(0.004, 1, std("#c9d23e", 0.1, 0, { transparent: true, opacity: 0.8 }));
  stream.visible = stream.castShadow = false;
  Z.add(stream);
  const pour = (b: THREE.Group, which: "a" | "b", color: string) => {
    if (mix[which] || mix.busy) return;
    mix.busy = true;
    const home = b.position.clone(), over = v3(cupAt.x - 0.167, TABLE_H + 0.14, cupAt.z), from = mix.level; // tipped over, the mouth comes just inside the rim of the cup
    (stream.material as THREE.MeshStandardMaterial).color.set(color);
    game.tween(0.5, (k) => { b.position.lerpVectors(home, over, k); b.position.y += Math.sin(k * Math.PI) * 0.05; }, () => {
      sfx.pour(1.1);
      game.tween(1.4, (k) => {
        b.rotation.z = -1.75 * Math.min(1, k * 5, (1 - k) * 5);
        const on = k > 0.15 && k < 0.85;
        stream.visible = on;
        if (on) {
          const topY = TABLE_H + 0.11, botY = TABLE_H + 0.006 + mix.level;
          stream.scale.set(1 + Math.sin(k * 60) * 0.2, topY - botY, 1);
          stream.position.set(cupAt.x - 0.008, (topY + botY) / 2, cupAt.z);
          mix.level = from + 0.019 * ((k - 0.15) / 0.7);
          fill(mix.level);
        }
      }, () => {
        mix[which] = true;
        if (mix.a && mix.b) liquidMat.color.set("#c3cf3c"); else liquidMat.color.set(color);
        game.tween(0.45, (k) => b.position.lerpVectors(over, home, k), () => { mix.busy = false; sfx.set(); game.refreshHint(); });
      });
    });
  };
  const bottleA = bottle("A", tableAt.x - 0.42, tableAt.z - 0.12, "#2c2c2c"), bottleB = bottle("B", tableAt.x - 0.42, tableAt.z + 0.04, "#8a2f1c");
  const atCoat = () => game.station === coat;
  game.add({ obj: bottleA, label: () => (atCoat() && !mix.a ? "Pour in A (ferric ammonium citrate)" : null), use: () => pour(bottleA, "a", "#9fb84a") });
  game.add({ obj: bottleB, label: () => (atCoat() && !mix.b ? "Pour in B (potassium ferricyanide)" : null), use: () => pour(bottleB, "b", "#d9a436") });

  // a hake brush: wide, soft, and thirsty
  const brush = new THREE.Group(), lean = new THREE.Group();
  const hair = std(label(64, 64, (c, w, h) => {
    c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(90,70,40,${0.08 + (i % 5) * 0.04})`; c.lineWidth = 0.6; c.beginPath(); c.moveTo((i * 37) % w, 0); c.lineTo((i * 37) % w + ((i % 3) - 1), h); c.stroke(); }
  }), 0.9, 0, { color: "#e9dcc0" });
  const tuft = box(0.07, 0.046, 0.008, hair, 0, 0.023, 0);
  lean.add(tuft);
  lean.add(box(0.076, 0.034, 0.013, mats.wood, 0, 0.062, 0));
  for (const hx of [-0.024, 0, 0.024]) lean.add(box(0.004, 0.004, 0.0135, mats.black, hx, 0.056, 0, false)); // the stitching that holds the hair
  const grip = box(0.03, 0.11, 0.012, mats.wood, 0, 0.134, 0);
  lean.add(grip);
  lean.rotation.x = 0.62;
  brush.add(lean);
  brush.add(box(0.14, 0.1, 0.26, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0.02, -0.08, false)); // easier to touch
  const restAt = v3(tableAt.x + 0.4, TABLE_H + 0.012, tableAt.z - 0.16);
  // Two ways to lay the sensitizer on: the hake leaves the marks of its hair, the foam brush a thin even film.
  const tool = { kind: "hake" as "hake" | "foam" }, foamHome = restAt.clone().add(v3(0.0, 0, 0.1));
  const hakeParts = [...lean.children], foam = foamBrush(), hakeStand = new THREE.Group(), foamStand = foamBrush().group;
  foam.group.visible = false;
  lean.add(foam.group);
  { const copy = lean.clone(true); copy.rotation.x = 1.5; hakeStand.add(copy); hakeStand.add(box(0.14, 0.06, 0.26, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0.02, -0.08, false)); }
  hakeStand.position.copy(restAt); hakeStand.rotation.set(0, 1.2, 0); hakeStand.visible = false;
  foamStand.position.copy(foamHome).setY(TABLE_H + 0.008); foamStand.rotation.set(Math.PI / 2, 0, 1.2 + Math.PI / 2);
  Z.add(hakeStand); Z.add(foamStand);
  game.grips.push({ obj: lean, on: () => br.held, at: [0, 0.14, 0], dir: [0, 1, 0], hold: "light" });
  const choose = (kind: "hake" | "foam") => {
    tool.kind = kind;
    for (const c of hakeParts) c.visible = kind === "hake";
    foam.group.visible = kind === "foam"; hakeStand.visible = kind === "foam"; foamStand.visible = kind === "hake";
  };
  const rest = () => { brush.position.copy(tool.kind === "foam" ? foamHome : restAt); brush.rotation.set(0, 1.2, 0); lean.rotation.x = 1.5; };
  rest();
  Z.add(brush);
  const br = { held: false, down: false, load: 0, last: null as THREE.Vector3 | null, seed: 1, yaw: 0, target: restAt.clone(), wetFor: 0, acc: 0, speed: 0, dipping: false };
  const tint = () => hair.color.set("#e9dcc0").lerp(new THREE.Color("#b5bf3a"), Math.min(1, br.load * 1.2) * 0.8);
  const plane = new THREE.Plane(v3(0, 1, 0), -Y), at = v3(0, 0, 0);
  const dip = () => {
    if (!(mix.a && mix.b)) { game.setHud({ hint: "Pour A and B into the cup first." }); return; }
    br.dipping = true;
    sfx.plop();
    game.tween(0.55, (k) => {
      brush.position.set(cupAt.x, TABLE_H + 0.03 + 0.09 * Math.abs(1 - k * 2), cupAt.z);
      lean.rotation.x = 0.15;
    }, () => { br.dipping = false; br.load = 1; lean.rotation.x = 0.62; tint(); fill(mix.level = Math.max(0.008, mix.level - 0.003)); game.refreshHint(); });
  };
  const actions = () => game.setHud({ actions: [...(atCoat() && br.held ? [{ id: "rest", label: "Put the brush down" }] : []), ...(atCoat() && q.sheet.stage === "coated" && q.where === "table" ? [{ id: "dry", label: say("Carry it to the drawers to dry") }, ...(opts.ownPaper ? [] : [{ id: "fresh", label: "Start over on fresh paper" }])] : [])] });
  const coat: Station = {
    name: "coat", width: 1.12, eye: v3(tableAt.x + 0.06, 1.36, tableAt.z + 0.4), look: v3(tableAt.x + 0.06, TABLE_H, tableAt.z + 0.0),
    hint: () => (q.where !== "table" ? "Fresh paper goes here." : !(mix.a && mix.b) ? "Pour bottle A and bottle B into the cup: equal parts." : !br.held ? "Pick up the brush."
      : br.load < 0.06 ? "Dip the brush in the cup." : "Brush the yellow-green over the paper, edge to edge. Dip again when it streaks."),
    enter: () => { Z.feet(game, tableAt.x, tableAt.z + 0.75, 0); layDown(); actions(); game.refreshHint(); },
    leave: () => { if (br.held) { br.held = br.down = false; rest(); hiss("brush", 0); } },
    pointer: (type, ray) => {
      if (!br.held || br.dipping) return false;
      if (!ray.intersectPlane(plane, at)) return true;
      const overCup = Math.hypot(at.x - cupAt.x, at.z - cupAt.z) < 0.075;
      if (type === "down") {
        if (overCup) dip();
        else { br.down = true; br.last = at.clone(); br.seed = Math.random() * 100; }
      } else if (type === "up") {
        br.down = false;
        br.last = null;
      } else if (br.down && br.last && q.where === "table") {
        const d = at.distanceTo(br.last);
        if (d > 0.004) {
          const a = q.sheet.uvAt(Z.world(br.last)), b = q.sheet.uvAt(Z.world(at));
          if (a && b && br.load > 0.02) {
            const first = q.sheet.stage === "blank";
            if (tool.kind === "foam") q.sheet.stroke(a, b, 0.05, Math.sqrt(br.load) * 0.8, 0.5); else q.sheet.stroke(a, b, 0.07, br.load, br.seed);
            br.load = Math.max(0, br.load - d / 1.7);
            br.wetFor = 5;
            tint();
            if (first) actions();
            if (br.load < 0.06) game.refreshHint();
          }
          const want = Math.atan2(at.x - br.last.x, at.z - br.last.z);
          let turn = want - br.yaw;
          turn = Math.atan2(Math.sin(turn * 2), Math.cos(turn * 2)) / 2; // the brush is the same either way round
          br.yaw += turn * 0.35;
          br.speed = d;
          br.last.copy(at);
        }
      }
      br.target.set(at.x, Y + (br.down ? 0 : overCup ? 0.09 : 0.035), at.z);
      return true;
    },
    action: (id) => {
      if (id === "fresh" && q.where === "table") { const old = q.sheet; old.mesh.removeFromParent(); old.dispose(); sfx.paper(); newSheet(); actions(); return; }
      if (id === "rest") { br.held = br.down = false; rest(); hiss("brush", 0); actions(); game.refreshHint(); return; }
      if (id !== "dry" || q.where !== "table") return;
      br.held = br.down = false;
      rest();
      tape.visible = false;
      sfx.paper();
      q.where = "hand";
      game.carry(q.sheet.mesh);
      game.stepBack();
      goal("Let it dry in the dark: the flat drawers", 2);
    },
  };
  Z.stand(game, board, coat, () => (q.where === "table" ? "Coat the paper" : q.where === "hand" && q.sheet.stage === "blank" ? "Lay the paper down to coat it" : null));
  for (const [obj, kind, name] of [[hakeStand, "hake", "Pick up the hake brush"], [foamStand, "foam", "Pick up the foam brush"]] as const) game.add({ obj, label: () => (atCoat() && !br.held && q.where === "table" && obj.visible ? name : null), use: () => { rest(); choose(kind); rest(); br.held = true; lean.rotation.x = 0.62; sfx.set(); actions(); game.refreshHint(); } });
  game.add({ obj: brush, label: () => (atCoat() && !br.held && q.where === "table" ? "Pick up the brush" : null), use: () => { br.held = true; lean.rotation.x = 0.62; sfx.set(); actions(); game.refreshHint(); } });
  game.ticks.push((dt) => {
    let active = false;
    if (br.held && !br.dipping) {
      brush.position.lerp(br.target, 1 - Math.pow(0.0001, dt));
      brush.rotation.y = br.yaw;
      hiss("brush", br.down ? Math.min(0.16, br.speed * 9) * (0.4 + br.load * 0.6) : 0, 2600 - br.load * 900, 0.6);
      br.speed *= 0.8;
      active = true;
    }
    if (br.wetFor > 0 && q.where === "table") {
      br.wetFor -= dt;
      br.acc += dt;
      if (br.acc > 0.07) { q.sheet.settle(br.acc); br.acc = 0; }
      active = true;
    }
    return active;
  });

  /* ---------- the drawers: flat, dark, and slow ---------- */
  {
    const Z = zone("dry");
    const dr = new THREE.Group(), home = ROOM.x0 + 0.3;
    dr.add(box(0.02, 0.13, 0.89, std("#7c8482", 0.45, 0.4), 0.3, 0, 0, false));
    dr.add(box(0.025, 0.02, 0.22, mats.steel, 0.32, 0, 0, false));
    dr.add(box(0.52, 0.01, 0.85, std("#5b6260", 0.6, 0.3), 0.02, -0.055, 0, false));
    dr.position.set(home, 0.752, ROOM.z0 + 1.1);
    Z.add(dr);
    if (opts.zones?.dry) for (const c of dr.children) if ((c as THREE.Mesh).isMesh) c.visible = false; // a rack is there instead: this is only where the paper goes
    const inside = spot(dr, 0.04, -0.045, 0, -Math.PI / 2);
    const slide = (open: boolean, done?: () => void) => { sfx.drawer(); game.tween(0.5, (k) => { dr.position.x = home + 0.44 * (open ? k : 1 - k); }, done); };
    let busy = false;
    game.add({
      obj: dr, reach: 2.4,
      label: () => (busy ? null : q.where === "hand" && q.sheet.stage === "coated" ? "Leave it in the dark to dry" : null),
      use: () => {
        busy = true;
        slide(true, () => game.give(q.sheet.mesh, inside, v3(0, 0, 0), FLAT, 1, 0.5, () => {
          q.where = "drawer";
          slide(false, () => {
            let was = 0;
            game.later(40, "40 minutes later", (k) => { q.sheet.settle(k - was, 1.1, 0); was = k; }, () => slide(true, () => {
              q.sheet.settle(1, 1, 0);
              q.sheet.stage = "dry";
              q.where = "hand";
              sfx.paper();
              game.carry(q.sheet.mesh, () => slide(false, () => { busy = false; goal("Expose it at the window, under your film", 3); game.refreshHint(); }));
            }));
          });
        }));
      },
    });
  }

  /* ---------- the window: a contact frame and the sun ---------- */
  {
    const Z = zone("frame");
    const fg = new THREE.Group(), at0 = v3(ROOM.x1 - 0.42, TABLE_H, -0.5);
    fg.position.copy(at0);
    fg.rotation.y = -Math.PI / 2;
    const base = box(0.38, 0.022, 0.46, mats.woodDark, 0, 0.011, 0);
    fg.add(base);
    fg.add(box(0.35, 0.003, 0.43, std("#2a2c2e", 1), 0, 0.0235, 0, false));
    Z.add(fg);
    const paperSpot = spot(fg, 0, 0.0262, 0), filmSpot = spot(fg, 0, 0.0282, 0);
    const hinge = new THREE.Group();
    hinge.position.set(0, 0.031, -0.225);
    const glass = box(0.36, 0.004, 0.44, mats.glass, 0, 0, 0.22, false);
    hinge.add(glass);
    for (const sx of [-1, 1]) hinge.add(box(0.014, 0.012, 0.45, mats.wood, sx * 0.183, 0, 0.22, false));
    hinge.add(box(0.38, 0.012, 0.014, mats.wood, 0, 0, 0.443, false));
    hinge.rotation.x = -1.25;
    fg.add(hinge);
    const film = filmSheet(films, 0.27);
    film.visible = false;
    filmSpot.add(film);
    const f = { film: false, closed: false, blind: 0, minutes: 0, acc: 0, moving: false, bird: 3 };
    const DONE = opts.uv ? 5 : 12, lightOn = opts.uv ? "Switch the UV lamp on" : "Raise the blind", lightOff = opts.uv ? "Switch the UV lamp off" : "Lower the blind";
    const cord = new THREE.Group();
    cord.add(cyl(0.003, 0.9, mats.white, 0, 0, 0));
    cord.add(cyl(0.014, 0.04, mats.wood, 0, -0.46, 0));
    cord.add(box(0.07, 0.95, 0.07, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, -0.02, 0, false));
    cord.position.set(ROOM.x1 - 0.06, 1.72, 0.47);
    Z.add(cord);
    if (opts.uv) { cord.position.set(at0.x - 0.34, TABLE_H - 0.066, at0.z + 0.18); cord.children[0].visible = cord.children[1].visible = false; cord.children[2].scale.set(1.6, 0.12, 1.6); } // the unit's own switch
    const blindAction = () => game.setHud({ actions: game.station === frame && q.where === "frame" && (f.closed || f.blind > 0.5) ? [{ id: "blind", label: f.blind > 0.5 ? lightOff : lightOn }] : [] });
    const sunDir = game.world.sun.target.position.clone().sub(game.world.sun.position).normalize();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#fff1cf", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    shaft.geometry.translate(0.5, 0.5, 0.5);
    shaft.matrixAutoUpdate = false;
    shaft.frustumCulled = false;
    Z.add(shaft);
    shaft.visible = !opts.uv;
    const beam = () => {
      const open = 1.23 * f.blind, len = (1.02 + open) / -sunDir.y;
      shaft.matrix.makeBasis(v3(0, 0, 1.7), v3(0, Math.max(0.001, open), 0), sunDir.clone().multiplyScalar(len)).setPosition(ROOM.x1, 1.02, -1.35);
      (shaft.material as THREE.MeshBasicMaterial).opacity = 0.055 * f.blind;
    };
    const setBlind = (up: boolean) => {
      if (f.moving) return;
      f.moving = true;
      (opts.uv ? sfx.clip : sfx.blind)();
      const from = f.blind, to = up ? 1 : 0;
      game.tween(0.9, (k) => {
        f.blind = from + (to - from) * k;
        opts.lamp?.(f.blind);
        game.world.blind.scale.y = 1 - 0.93 * f.blind;
        cord.position.y = 1.72 - 0.12 * Math.sin(k * Math.PI);
        game.world.relight();
        beam();
      }, () => { f.moving = false; game.refreshHint(); blindAction(); });
    };
    game.add({ obj: cord, reach: 2.6, label: () => (f.blind > 0.5 ? lightOff : lightOn), use: () => setBlind(f.blind < 0.5) });
    const frame: Station = {
      name: "frame", width: 0.62, eye: v3(at0.x - 0.5, 1.4, at0.z), look: v3(at0.x - 0.02, TABLE_H, at0.z),
      hint: () => (q.where !== "frame" ? "The contact frame: paper, film, glass." : f.minutes === 0 && !f.film ? "Lay your film on the paper."
        : f.minutes === 0 && !f.closed ? "Close the glass to press them together." : f.blind < 0.5 && f.minutes === 0 ? (opts.uv ? "Switch on the UV lamp." : "Raise the blind to let the sun in.")
        : f.blind > 0.5 ? (opts.uv ? "Watch the border: yellow-green goes green, then slate blue. Switch the lamp off when it turns bronze-gray, about 5 minutes." : "Watch the border: yellow-green goes green, then slate blue. Lower the blind when it turns bronze-gray, about 12 minutes.")
        : f.closed ? "Open the frame." : "Take the print to the sink."),
      action: (id) => { if (id === "blind") setBlind(f.blind < 0.5); },
      enter: () => {
        Z.feet(game, at0.x - 0.8, at0.z, -Math.PI / 2);
        blindAction();
        if (q.where === "hand" && q.sheet.stage === "dry") {
          q.where = "frame";
          f.minutes = 0;
          sfx.paper();
          game.give(q.sheet.mesh, paperSpot, v3(0, 0, 0), FLAT, 1, 0.5);
        }
      },
    };
    Z.stand(game, base, frame, () => (q.where === "hand" && q.sheet.stage === "dry" ? "Put the paper in the contact frame" : q.where === "frame" ? "Go to the contact frame" : null));
    const stepLabel = () => {
      if (game.station !== frame || q.where !== "frame" || f.moving) return null;
      if (f.minutes === 0 && !f.film) return pocket.film ? "Lay the film on the paper" : "You need your film: print it at the desk";
      if (!f.closed && f.minutes === 0) return "Close the glass";
      if (f.closed && f.blind < 0.5 && f.minutes > 0) return "Open the frame";
      if (!f.closed && f.minutes > 0) return "Take the print";
      return null;
    };
    game.add({
      obj: hinge, label: stepLabel,
      use: () => {
        const what = stepLabel();
        if (what === "Lay the film on the paper") {
          f.film = true; pocket.film = false; items();
          film.visible = true;
          film.position.set(0, -0.5, 0.3);
          sfx.paper();
          game.give(film, filmSpot, v3(0, 0, 0), FLAT, 1, 0.5, () => game.refreshHint());
        } else if (what === "Close the glass" || what === "Open the frame") {
          const shut = what === "Close the glass";
          f.moving = true;
          game.tween(0.5, (k) => { hinge.rotation.x = -1.25 * (shut ? 1 - k : k); }, () => {
            f.closed = shut; f.moving = false; sfx.glass(); blindAction();
            if (!shut && f.film) { f.film = false; film.visible = false; pocket.film = true; items(); }
            game.refreshHint();
          });
        } else if (what === "Take the print") {
          q.sheet.stage = "exposed";
          q.where = "hand";
          sfx.paper();
          game.carry(q.sheet.mesh);
          game.setHud({ meter: null });
          game.stepBack();
          goal("Wash it in the sink until no yellow runs off", 4);
        }
      },
    });
    // The sun does its work whether you watch or not: one second here is a minute there.
    game.ticks.push((dt) => {
      if (f.blind > 0.5 && !opts.uv) { f.bird -= dt; if (f.bird < 0) { f.bird = 1.5 + Math.random() * 5; sfx.bird(); } }
      if (f.blind < 0.05 || q.where !== "frame") return false;
      const before = f.minutes;
      f.minutes += dt * f.blind;
      if (before < DONE && f.minutes >= DONE) sfx.ding(); // the kitchen timer: about right for this sun
      f.acc += dt * f.blind;
      if (f.acc > 0.25) {
        q.sheet.expose(f.acc * (0.5 / DONE), f.film ? filmTex : null, f.closed ? 0.0025 : 0.014);
        f.acc = 0;
      }
      if (game.station === frame) game.setHud({ meter: { label: opts.uv ? "Under the UV lamp" : "In the sun", value: `${Math.floor(f.minutes)} min` } });
      return true;
    });
  }

  /* ---------- the sink: running water, and optional peroxide ---------- */
  {
    const Z = zone("wash");
    const IN = 0.4, bottomY = TABLE_H - (opts.sinkDepth ?? 0.255), waterY = bottomY + 0.045, cx = 0.74, cz = ROOM.z0 + 0.35;
    const tray = (x: number, z: number, size: number, m: THREE.Material) => {
      const g = new THREE.Group(), wall = 0.012, hh = 0.06;
      g.add(box(size + wall * 2, 0.008, size + wall * 2, m, 0, 0.004, 0));
      for (const s of [-1, 1]) {
        g.add(box(size + wall * 2, hh, wall, m, 0, hh / 2, s * (size / 2 + wall / 2)));
        g.add(box(wall, hh, size, m, s * (size / 2 + wall / 2), hh / 2, 0));
      }
      g.position.set(x, bottomY, z);
      Z.add(g);
      return g;
    };
    const trayA = tray(cx, cz, IN, mats.enamel), trayB = tray(cx + 0.62, cz, IN, std("#c7d7e6", 0.3));
    const inTray = spot(Z, cx, bottomY + 0.012, cz), inB = spot(Z, cx + 0.62, bottomY + 0.014, cz);
    const heldSpot = new THREE.Group();
    heldSpot.position.set(cx + 0.3, 1.06, cz + 0.2);
    Z.add(heldSpot);
    // peroxide: a brown bottle and a still tray
    const perox = new THREE.Mesh(new THREE.PlaneGeometry(IN, IN), std("#e9f3f6", 0.03, 0, { transparent: true, opacity: 0.32 }));
    perox.rotation.x = -Math.PI / 2;
    perox.position.set(cx + 0.62, waterY - 0.004, cz);
    Z.add(perox);
    const h2o2 = new THREE.Group();
    h2o2.add(cyl(0.035, 0.14, std("#5a3414", 0.25), 0, 0.07, 0));
    h2o2.add(cyl(0.016, 0.03, mats.white, 0, 0.155, 0));
    h2o2.position.set(cx + 0.31, bottomY, cz - 0.2);
    Z.add(h2o2);
    // the tap
    const tap = new THREE.Group();
    tap.add(cyl(0.012, 0.16, mats.steel, 0, 0.08, 0));
    const arm = cyl(0.011, 0.18, mats.steel, 0, 0.16, 0.085);
    arm.rotation.x = Math.PI / 2;
    tap.add(arm);
    tap.add(cyl(0.012, 0.035, mats.steel, 0, 0.145, 0.17));
    tap.position.set(cx, TABLE_H + 0.0, ROOM.z0 + 0.06);
    Z.add(tap);
    const lever = new THREE.Group();
    lever.add(cyl(0.018, 0.03, mats.steel, 0, 0.015, 0));
    const stick = box(0.012, 0.012, 0.09, std("#c92a42", 0.4), 0, 0.03, 0.04, false);
    lever.add(stick);
    lever.add(box(0.07, 0.09, 0.13, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 0.03, 0.03, false));
    lever.position.set(cx + 0.13, TABLE_H, ROOM.z0 + 0.06);
    Z.add(lever);
    const spoutZ = ROOM.z0 + 0.23, pourUv = new THREE.Vector2(0.5, 0.5 + (cz - spoutZ) / IN);
    const run = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.008, 1, 8, 6, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: { value: 0 } },
      vertexShader: "varying vec2 vUv; uniform float time; void main() { vUv = uv; vec3 p = position; p.xz *= 1.0 + 0.25 * sin(uv.y * 30.0 + time * 40.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform float time; ${NOISE} void main() { float n = vnoise(vec2(vUv.x * 12.0, vUv.y * 9.0 + time * 14.0)); float edge = abs(vUv.x * 2.0 - 1.0); gl_FragColor = vec4(vec3(0.82, 0.9, 0.95) + n * 0.25, 0.35 + 0.45 * n + 0.2 * edge); }`,
    }));
    const runTop = TABLE_H + 0.128;
    run.scale.y = runTop - waterY;
    run.position.set(cx, (runTop + waterY) / 2, spoutZ);
    run.visible = false;
    Z.add(run);

    // water you can see through, with the print lying under it
    const waves = canFloat(r) ? new Field(128, 128, THREE.HalfFloatType) : null, wave = wavePass();
    waves?.fill(r, 0, 0, 0, 1);
    const rect = new THREE.Vector4((1 - q.sheet.w / IN) / 2, (1 - q.sheet.h / IN) / 2, q.sheet.w / IN, q.sheet.h / IN);
    const home = new THREE.Vector2(rect.x, rect.y);
    const wu = {
      wave: { value: waves?.tex ?? null }, hasWave: { value: waves ? 1 : 0 }, sheet: { value: null as THREE.Texture | null }, hasSheet: { value: 0 }, rect: { value: rect },
      ox: { value: 0 }, over: { value: 0 }, time: { value: 0 }, running: { value: 0 }, lamp: { value: Z.world(v3(1.2, 2.05, -1.9)) }, pourAt: { value: pourUv },
    };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(IN, IN), new THREE.ShaderMaterial({
      uniforms: wu,
      vertexShader: "varying vec2 vUv; varying vec3 vWorld; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: /* glsl */ `
varying vec2 vUv; varying vec3 vWorld;
uniform sampler2D wave, sheet; uniform vec4 rect; uniform float hasWave, hasSheet, ox, over, time, running; uniform vec3 lamp; uniform vec2 pourAt;
${SHEET_GLSL} ${NOISE}
float height(vec2 p) { return hasWave > 0.5 ? texture2D(wave, p).r : 0.0; }
void main() {
  float e = 1.0 / 128.0, h = height(vUv), hl = height(vUv - vec2(e, 0.0)), hr = height(vUv + vec2(e, 0.0)), hd = height(vUv - vec2(0.0, e)), hu = height(vUv + vec2(0.0, e));
  vec2 slope = vec2(hr - hl, hu - hd) * 30.0;
  slope += (vec2(vnoise(vUv * 14.0 + time * 1.3), vnoise(vUv * 14.0 - time * 1.1 + 5.0)) - 0.5) * (0.04 + 0.1 * running); // never glass-still
  vec3 n = normalize(vec3(-slope.x, 1.0, slope.y));
  vec2 under = vUv + clamp(slope, -0.6, 0.6) * 0.05; // what is below, bent by the surface
  vec3 base = lin(vec3(0.95, 0.95, 0.92));
  float rim = min(min(under.x, 1.0 - under.x), min(under.y, 1.0 - under.y));
  base *= 0.82 + 0.18 * smoothstep(0.0, 0.07, rim); // the tray's walls shade its floor
  vec2 f = (under - rect.xy) / rect.zw;
  if (hasSheet > 0.5 && f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) {
    float lift = smoothstep(0.0, 0.02, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    base = mix(base * 0.8, lin(vec3(0.957, 0.945, 0.902)) * sheetTint(texture2D(sheet, f), ox, over) * 0.9, lift);
  }
  float dye = hasWave > 0.5 ? texture2D(wave, under).b : 0.0;
  base *= mix(vec3(1.0), lin(vec3(0.86, 0.86, 0.22)), min(1.0, dye * 2.4));
  base *= vec3(0.93, 0.97, 0.985);
  base *= 1.0 + clamp(((hl + hr + hu + hd) * 0.25 - h) * 90.0, -0.3, 0.7); // light gathered and spread by the ripples
  vec3 V = normalize(cameraPosition - vWorld), L = normalize(lamp - vWorld);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 col = base * 0.95;
  col = mix(col, vec3(0.75, 0.74, 0.7), fres * 0.6);
  float gl = max(dot(n, normalize(L + V)), 0.0);
  col += vec3(1.0, 0.95, 0.85) * (pow(gl, 300.0) * 3.5 + pow(gl, 40.0) * 0.16);
  // where the stream lands: a ring of froth
  float dp = length(vUv - pourAt);
  col = mix(col, vec3(0.97), running * smoothstep(0.075, 0.0, dp) * (0.35 + 0.65 * vnoise(vUv * 90.0 + time * 9.0)) * 0.85);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, waterY, cz);
    Z.add(water);

    const s = { tap: false, stirring: false, at: new THREE.Vector2(0.5, 0.5), last: null as THREE.Vector2 | null, speed: 0, energy: 0, acc: 0, washAcc: 0, check: 0, stain: 1, flip: 1, dripping: 0, busy: false, swished: 0, drift: new THREE.Vector2(), vel: new THREE.Vector2() };
    const plane = new THREE.Plane(v3(0, 1, 0), -waterY), hitAt = v3(0, 0, 0);
    const setTap = (on: boolean) => {
      s.tap = on;
      run.visible = on;
      stick.rotation.x = on ? -0.7 : 0;
      sfx.set();
      if (on) sfx.splash(0.6);
      wu.running.value = on ? 1 : 0;
      if (q.where === "tray") acts();
      game.refreshHint();
    };
    game.add({ obj: lever, reach: 2.4, label: () => (s.tap ? "Turn the water off" : "Turn the water on"), use: () => setTap(!s.tap) });
    const wide = () => game.lean(sink.eye, sink.look), close = () => Z.lean(game, v3(cx, waterY + 0.5, cz + 0.2), v3(cx, waterY, cz - 0.045));
    const acts = () => game.setHud({
      actions: game.station === sink && q.where === "tray" ? [...(s.tap ? [] : [{ id: "tap", label: "Turn the water on" }]), { id: "lift", label: "Lift the print out" }] : [],
      gesture: game.station === sink && q.where === "tray" && s.tap && s.swished < 1.6 ? "swish" : null,
      meter: game.station === sink && q.where === "tray" ? { label: "Yellow left", value: `${Math.round(Math.max(0, s.stain - 0.03) / 0.97 * 100)}%` } : null,
    });
    const sink: Station = {
      name: "sink", width: 1.2, eye: v3(cx + 0.3, 1.42, cz + 0.62), look: v3(cx + 0.3, bottomY, cz - 0.0),
      hint: () => (q.where === "held" ? "Step back to carry it to the drying rack. Or dip it in the peroxide first: the blue deepens at once."
        : q.where !== "tray" ? "The wash tray." : !s.tap && s.stain > 0.08 ? "Turn the water on."
        : s.stain > 0.08 ? "Press and swish back and forth. The yellow rinses out, and the blue stays." : "The water runs clear. Lift the print out: washing longer only fades it."),
      enter: () => {
        Z.feet(game, cx + 0.3, cz + 0.95, 0);
        if (q.where === "hand" && q.sheet.stage === "exposed") {
          s.busy = true;
          game.give(q.sheet.mesh, inTray, v3(0, 0, 0), FLAT, 1, 0.55, () => {
            q.where = "tray";
            q.sheet.mesh.visible = false; // from here the water draws it
            wu.hasSheet.value = 1;
            s.stain = 1; s.swished = 0; s.busy = false; s.energy = 1.5;
            sfx.plop();
            close();
            acts();
            game.refreshHint();
          });
        } else if (q.where === "tray") { game.wait(0.8, close); acts(); }
      },
      leave: () => {
        s.stirring = false;
        hiss("slosh", 0);
        if (q.where === "held") { q.where = "hand"; game.carry(q.sheet.mesh); goal("Lay it flat on the drying rack", 5); }
      },
      pointer: (type, ray) => {
        if (q.where !== "tray" || !ray.intersectPlane(plane, hitAt)) return false;
        const u = (hitAt.x - cx) / IN + 0.5, v = 0.5 - (hitAt.z - cz) / IN;
        if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) { if (type === "up") s.stirring = false; return false; }
        if (type === "down") { s.stirring = true; s.last = new THREE.Vector2(u, v); sfx.splash(0.5); }
        if (type === "up") s.stirring = false;
        if (s.stirring && s.last) {
          const step = Math.hypot(u - s.last.x, v - s.last.y), before = s.swished;
          s.speed = Math.min(0.2, s.speed + step);
          s.swished += step;
          if (before < 1.6 && s.swished >= 1.6) acts(); // they have the hang of it: the showing hand can go
          s.vel.x += (u - s.last.x) * 1.6; s.vel.y += (v - s.last.y) * 1.6; // the paper is carried along
          s.last.set(u, v);
          s.energy = 2.5;
        }
        s.at.set(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v)));
        return s.stirring;
      },
      action: (id) => {
        if (id === "tap") { setTap(true); return; }
        if (id !== "lift" || q.where !== "tray" || s.busy) return;
        q.sheet.mesh.visible = true;
        wu.hasSheet.value = 0;
        q.sheet.stage = "washed";
        q.where = "held";
        s.dripping = 3;
        sfx.splash(0.8);
        wide();
        game.give(q.sheet.mesh, heldSpot, v3(0, 0, 0), new THREE.Euler(-0.5, 0, 0), 0.8, 0.6);
        acts();
        game.refreshHint();
      },
    };
    Z.stand(game, trayA, sink, () => (q.where === "hand" && q.sheet.stage === "exposed" ? "Put the print in the wash tray" : q.where === "tray" || q.where === "held" ? "Go to the sink" : null));
    game.add({
      obj: trayB, label: () => (game.station === sink && q.where === "held" && !s.busy && q.sheet.look.ox.value < 0.5 ? "Dip it in peroxide" : null),
      use: () => {
        s.busy = true;
        game.give(q.sheet.mesh, inB, v3(0, 0, 0), FLAT, 1, 0.5, () => {
          sfx.plop();
          game.tween(1.9, (k) => { q.sheet.look.ox.value = k; }, () => game.give(q.sheet.mesh, heldSpot, v3(0, 0, 0), new THREE.Euler(-0.5, 0, 0), 0.8, 0.5, () => { s.busy = false; s.dripping = 2; game.refreshHint(); }));
        });
      },
    });
    game.ticks.push((dt) => {
      hiss("tap", s.tap ? 0.085 : 0, 3200, 0.3, "highpass");
      hiss("tapLow", s.tap ? 0.07 : 0, 520, 0.8);
      if (s.dripping > 0) { s.dripping -= dt; if (Math.random() < dt * 5) sfx.drip(); }
      const active = s.tap || s.energy > 0;
      if (!active) { hiss("slosh", 0); return s.dripping > 0; }
      s.energy -= dt;
      s.acc += dt;
      wu.time.value += dt;
      (run.material as THREE.ShaderMaterial).uniforms.time.value += dt;
      hiss("slosh", Math.min(0.2, s.speed * 2.2), 700 + s.speed * 3000, 0.5);
      if (s.acc < 1 / 40) return true;
      const step = s.acc;
      s.acc = 0;
      const stir = s.stirring ? s.speed : 0, inTrayNow = q.where === "tray";
      if (waves) {
        const u = wave.u;
        u.px.value.set(1 / 128, 1 / 128);
        u.at.value.copy(s.at); u.pour.value.copy(pourUv);
        s.flip = -s.flip;
        u.push.value = stir > 0.002 ? Math.min(0.11, stir * 2.2) * s.flip : 0;
        u.pourPush.value = s.tap ? 0.03 : 0;
        u.dye.value = inTrayNow ? Math.min(0.12, stir * 1.1) * s.stain * 3 + (s.tap ? 0.006 : 0.001) * s.stain : 0;
        u.fresh.value = s.tap ? 1 : 0;
        u.time.value = wu.time.value;
        waves.step(r, wave);
        wu.wave.value = waves.tex;
      }
      if (inTrayNow) {
        // loose in the water: it slides with the hand, bumps the sides gently, and settles back
        s.vel.addScaledVector(s.drift, -step * 5).multiplyScalar(Math.max(0, 1 - step * 3.2));
        s.drift.addScaledVector(s.vel, step * 2.2);
        const roomX = home.x - 0.015, roomY = home.y - 0.015;
        s.drift.set(Math.max(-roomX, Math.min(roomX, s.drift.x)), Math.max(-roomY, Math.min(roomY, s.drift.y)));
        rect.x = home.x + s.drift.x; rect.y = home.y + s.drift.y;
        s.washAcc += step;
        if (s.washAcc > 0.1) {
          const sheetUv = new THREE.Vector2((s.at.x - rect.x) / rect.z, (s.at.y - rect.y) / rect.w);
          q.sheet.wash(sheetUv, (s.tap ? 0.04 : 0.006) * s.washAcc, Math.min(0.5, stir * 6) * s.washAcc * 3);
          if (s.stain < 0.04 && (s.tap || stir > 0)) q.sheet.look.over.value = Math.min(1, q.sheet.look.over.value + s.washAcc * (0.012 + stir));
          s.washAcc = 0;
        }
        wu.sheet.value = q.sheet.field.tex;
        wu.ox.value = q.sheet.look.ox.value;
        wu.over.value = q.sheet.look.over.value;
        s.check += step;
        if (s.check > 0.8) {
          s.check = 0;
          const before = s.stain > 0.08;
          s.stain = q.sheet.measure().stain;
          if (game.station === sink) acts();
          if (before !== s.stain > 0.08) { game.refreshHint(); if (!before) return true; sfx.ding(); }
        }
      }
      s.speed *= 0.86;
      return true;
    });
  }

  /* ---------- the rack: flat, so nothing runs, until the next morning ---------- */
  {
    let busy = false;
    game.add({
      obj: rack.obj, reach: 2.6,
      label: () => (busy ? null : q.where === "hand" && q.sheet.stage === "washed" ? "Lay it on the drying rack" : null),
      use: () => {
        busy = true;
        const sheet = q.sheet;
        q.hung.push(sheet);
        if (q.hung.length > 5) { const old = q.hung.shift()!; old.mesh.removeFromParent(); old.dispose(); }
        q.where = "line";
        game.give(sheet.mesh, rack.shelf(), v3(0, 0, 0), FLAT, 1, 0.6, () => {
          sfx.paper();
          for (let i = 0; i < 4; i++) game.wait(0.3 + i * 0.4, () => sfx.drip());
          game.wait(1.8, () => {
            let was = 0;
            const ox0 = sheet.look.ox.value;
            game.later(840, "The next morning", (k) => { sheet.settle(k - was, 1.1, 0); was = k; sheet.look.ox.value = ox0 + (1 - ox0) * k; }, () => {
              sheet.settle(1, 1, 0);
              sheet.stage = "done";
              sfx.ding();
              game.setHud({ finished: sheet.picture() });
              sheet.field.freeze();
              if (none) { q.sheet = none; q.where = "none"; opts.again?.(); } else newSheet();
              busy = false;
              goal("Make another: fresh paper is on the coating table", 6);
            });
          });
        });
      },
    });
  }
  return {
    take,
    /** Paper in the hand that nothing has been done to yet: another process may have it. */
    blank: () => (q.where === "hand" && q.sheet.stage === "blank" ? q.sheet : null),
    release: () => { if (none) { q.sheet = none; q.where = "none"; } },
    state: () => ({ where: q.where, stage: q.sheet.stage }),
  };
}

/** The printed transparency: black ink on clear plastic, with a faint sheen. */
function filmSheet(films: Films, long: number) {
  const w = films.aspect >= 1 ? long : long * films.aspect, h = films.aspect >= 1 ? long / films.aspect : long;
  const tex = new THREE.CanvasTexture(inkOnClear(films.film));
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(tex, 0.12, 0, { transparent: true, side: THREE.DoubleSide }));
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std("#ffffff", 0.05, 0, { transparent: true, opacity: 0.07, side: THREE.DoubleSide }));
  sheen.position.z = -0.0003;
  g.add(sheen);
  return g;
}
