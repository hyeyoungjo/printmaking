// Screen print: coat the mesh with emulsion, dry, expose under the film, wash the image open, pull ink through.
import * as THREE from "three";
import { hiss, sfx } from "./audio";
import { inkOnClear, type Films } from "./film";
import type { Zone } from "./cyano";
import type { Game, Station } from "./game";
import type { Pocket, Rack } from "./main";
import { Print, Screen } from "./screen";
import { ROOM, TABLE_H, box, cyl, std } from "./world";

const FLAT = new THREE.Euler(0, 0, 0);
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ghost = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const INKS: [string, string][] = [["green", "#1F8A4C"], ["red", "#D8432B"], ["yellow", "#F2B51D"], ["blue", "#2459B8"], ["pink", "#E8628F"], ["black", "#1A1A1A"]];
function flat(parent: { add: (o: THREE.Object3D) => unknown }, x: number, y: number, z: number, yaw = 0) {
  const turn = new THREE.Group(), lie = new THREE.Group();
  turn.position.set(x, y, z);
  turn.rotation.y = yaw;
  lie.rotation.x = -Math.PI / 2;
  turn.add(lie);
  parent.add(turn);
  return lie;
}

export interface SilkOptions {
  zones?: Partial<Record<"stand" | "dry" | "unit" | "wash" | "press", Zone>>;
  words?: Record<string, string>;
}

export function setupScreenPrint(game: Game, films: Films, pocket: Pocket, rack: Rack, opts: SilkOptions = {}) {
  const here: Zone = { add: (o) => game.world.scene.add(o), stand: (g, obj, st, label) => g.stand(obj, st, label), feet: (g, x, z, yaw) => g.feet(x, z, yaw), lean: (g, eye, look) => g.lean(eye, look), world: (v) => v, ray: (ray) => ray };
  const zone = (name: keyof NonNullable<SilkOptions["zones"]>) => opts.zones?.[name] ?? here;
  const say = (text: string) => opts.words?.[text] ?? text;
  let unitGlow: (on: number) => void = () => {}, printInHand: () => boolean = () => false;
  const { mats } = game.world, r = game.renderer, { W, H } = Screen;
  // One film for each colour. `plate` is the colour being worked on: 0, then 1 when there is a second.
  const filmTexes = films.plates.map((c) => new THREE.CanvasTexture(c)), clearTexes = films.plates.map((c) => { const t = new THREE.CanvasTexture(inkOnClear(c)); t.colorSpace = THREE.SRGBColorSpace; return t; });
  let plate = 0, waiting: Print | null = null, reclaiming = false; // waiting: the first colour, dry on the rack, to be printed on again
  const two = films.plates.length > 1;
  const screen = new Screen(r, films.aspect, mats.steel);
  const q = { where: "stand" as "stand" | "hand" | "drawer" | "unit" | "sink" | "press" };
  const goal = (objective: string, step: number) => game.setHud({ objective: say(objective), progress: { ...game.hud.progress, silk: step } });
  const inHand = (stage: Screen["stage"]) => q.where === "hand" && screen.stage === stage;
  const carry = (done?: () => void) => { q.where = "hand"; game.give(screen.group, game.hand, v3(0.27, -0.27, -0.62), new THREE.Euler(-1.1, -0.3, 0.1), 0.5, 0.55, done); };

  /* ---------- the coating stand, in the dark corner ---------- */
  {
    const Z = zone("stand");
    const at = v3(-1.5, TABLE_H + 0.06, ROOM.z0 + 1.03);
    Z.add(box(0.09, 0.02, 0.5, mats.woodDark, at.x - 0.02, at.y - 0.01, at.z, false));
    Z.add(box(0.05, 0.02, 0.5, mats.woodDark, at.x - 0.0, at.y - 0.12, at.z, false));
    const turn = new THREE.Group(), lean = new THREE.Group();
    turn.position.set(at.x - 0.035, at.y + H / 2 + 0.03, at.z);
    turn.rotation.y = -Math.PI / 2;
    lean.rotation.x = -0.1;
    turn.add(lean);
    Z.add(turn);
    lean.add(screen.group);
    // the scoop coater: a trough with a sharp lip, full of emulsion
    const coater = new THREE.Group();
    coater.add(box(W + 0.02, 0.045, 0.035, mats.steel, 0, -0.022, 0.018));
    const lip = box(W + 0.012, 0.012, 0.03, std("#3fb0a2", 0.2), 0, -0.004, 0.018, false);
    coater.add(lip);
    const restY = -H / 2 - 0.115;
    coater.position.set(0, restY, 0.03);
    lean.add(coater);
    const c = { held: false, down: false, y: restY, last: 0, time: 0, seed: 1, speed: 0 };
    game.grips.push({ obj: coater, on: () => c.held, at: [0.1, 0.02, 0.04], dir: [1, 0, 0] });
    const plane = new THREE.Plane(), hit = v3(0, 0, 0);
    const actions = () => game.setHud({ actions: game.station === stand && screen.stage === "coated" && q.where === "stand" ? [{ id: "dry", label: say("Carry the screen to the drawers to dry") }] : [] });
    const stand: Station = {
      name: "emulsion", width: 0.56, eye: v3(at.x - 0.78, 1.34, at.z), look: v3(at.x, 1.19, at.z),
      hint: () => (q.where !== "stand" ? "The coating stand." : !c.held ? "Pick up the scoop coater: it is full of photo emulsion." : "Press the coater to the bottom of the mesh and pull it up slowly, all the way to the top. Twice makes a stronger stencil."),
      enter: () => { Z.feet(game, at.x - 0.9, at.z, -Math.PI / 2); if (inHand("bare")) { q.where = "stand"; game.give(screen.group, lean, v3(0, 0, 0), FLAT, 1, 0.55, () => { sfx.set(); game.refreshHint(); }); } actions(); },
      leave: () => { c.held = c.down = false; coater.position.set(0, restY, 0.03); coater.rotation.x = 0; hiss("coater", 0); },
      pointer: (type, ray) => {
        if (!c.held) return false;
        ray = Z.ray(ray);
        plane.setFromNormalAndCoplanarPoint(v3(0, 0, 1).transformDirection(lean.matrixWorld), lean.getWorldPosition(v3(0, 0, 0)));
        if (!ray.intersectPlane(plane, hit)) return true;
        const y = Math.max(-H / 2 - 0.02, Math.min(H / 2 + 0.02, lean.worldToLocal(hit.clone()).y)), now = performance.now();
        if (type === "down") { c.down = true; c.last = y; c.time = now; c.seed = Math.random() * 50; }
        if (type === "up") c.down = false;
        if (type === "move" && c.down && y > c.last + 0.004 && q.where === "stand") {
          const speed = (y - c.last) / Math.max(0.008, (now - c.time) / 1000);
          c.speed = speed;
          const first = screen.stage === "bare";
          screen.coat(c.last / H + 0.5, y / H + 0.5, speed < 0.25 ? 0.62 : speed > 0.9 ? 0.26 : 0.62 - (speed - 0.25) * 0.55, c.seed);
          c.last = y;
          c.time = now;
          if (first) actions();
        }
        c.y = y;
        return true;
      },
      action: (id) => {
        if (id !== "dry" || q.where !== "stand") return;
        c.held = c.down = false;
        coater.position.set(0, restY, 0.03);
        coater.rotation.x = 0;
        carry();
        game.stepBack();
        goal("Dry the screen flat, in the dark drawers", 2);
      },
    };
    Z.stand(game, screen.group, stand, () => (q.where === "stand" && (screen.stage === "bare" || screen.stage === "coated") ? "Coat the screen with emulsion" : inHand("bare") ? "Put the screen on the coating stand" : null));
    game.add({ obj: coater, label: () => (game.station === stand && !c.held && q.where === "stand" ? "Pick up the scoop coater" : null), use: () => { c.held = true; sfx.set(); game.refreshHint(); } });
    game.ticks.push((dt) => {
      if (!c.held) return false;
      coater.position.y += (c.y - 0.012 - coater.position.y) * (1 - Math.pow(0.0001, dt));
      coater.rotation.x = c.down ? -0.5 : -0.15;
      hiss("coater", c.down ? Math.min(0.1, c.speed * 0.25) : 0, 900, 1.2);
      c.speed *= 0.85;
      return true;
    });
  }

  /* ---------- the second drawer: screens dry flat and in the dark ---------- */
  {
    const Z = zone("dry");
    const dr = new THREE.Group(), home = ROOM.x0 + 0.3;
    dr.add(box(0.02, 0.13, 0.89, std("#7c8482", 0.45, 0.4), 0.3, 0, 0, false));
    dr.add(box(0.025, 0.02, 0.22, mats.steel, 0.32, 0, 0, false));
    dr.add(box(0.52, 0.01, 0.85, std("#5b6260", 0.6, 0.3), 0.02, -0.055, 0, false));
    dr.position.set(home, 0.594, ROOM.z0 + 1.1);
    Z.add(dr);
    if (opts.zones?.dry) for (const c of dr.children) if ((c as THREE.Mesh).isMesh) c.visible = false; // a rack is there instead
    const inside = flat(dr, 0.04, -0.045, 0, -Math.PI / 2);
    const slide = (open: boolean, done?: () => void) => { sfx.drawer(); game.tween(0.5, (k) => { dr.position.x = home + 0.5 * (open ? k : 1 - k); }, done); };
    let busy = false;
    game.add({
      obj: dr, reach: 2.4,
      label: () => (busy ? null : inHand("coated") ? "Leave the screen in the dark to dry" : null),
      use: () => {
        busy = true;
        slide(true, () => game.give(screen.group, inside, v3(0, 0, 0), FLAT, 1, 0.5, () => {
          q.where = "drawer";
          slide(false, () => {
            let was = 0;
            game.later(60, "An hour later", (k) => { screen.settle(k - was, 1.1); was = k; }, () => slide(true, () => {
              screen.settle(1, 1);
              screen.stage = "dry";
              carry(() => slide(false, () => { busy = false; goal("Expose the screen on the light table, over your film", 3); }));
            }));
          });
        }));
      },
    });
  }

  // the big table in the middle: the light table on the left, the press on the right
  game.world.table(0.3, 0.55, 2.1, 1.55, std("#d9d4c6", 0.6));

  /* ---------- the exposure unit ---------- */
  {
    const Z = zone("unit");
    const at = v3(0.76, TABLE_H, 1.05), unit = new THREE.Group();
    const body = box(0.56, 0.12, 0.66, std("#3b4044", 0.6, 0.2), 0, 0.06, 0);
    unit.add(body);
    const glow = new THREE.MeshBasicMaterial({ color: "#1a1a22" });
    unit.add(box(0.5, 0.004, 0.6, glow, 0, 0.121, 0, false));
    const rim = box(0.565, 0.006, 0.665, new THREE.MeshBasicMaterial({ color: "#8f6bff" }), 0, 0.126, 0, false);
    rim.visible = false;
    unit.add(rim);
    unitGlow = (on) => { glow.color.set("#1a1a22").lerp(new THREE.Color(1.3, 0.9, 2.6), on); rim.visible = on > 0.5; }; // for whatever else is exposed on this unit
    const hinge = new THREE.Group();
    hinge.position.set(0, 0.155, -0.33);
    hinge.add(box(0.56, 0.03, 0.66, std("#26292c", 0.7), 0, 0.015, 0.33));
    hinge.add(box(0.2, 0.02, 0.03, mats.steel, 0, 0.02, 0.675, false));
    hinge.rotation.x = -1.3;
    unit.add(hinge);
    const knob = new THREE.Group();
    knob.add(box(0.1, 0.05, 0.02, std("#b9bfc2", 0.4, 0.6), 0, 0, 0, false));
    const led = box(0.02, 0.02, 0.006, new THREE.MeshBasicMaterial({ color: "#40201c" }), 0.03, 0, 0.012, false);
    knob.add(led);
    knob.add(box(0.14, 0.09, 0.06, ghost(), 0, 0, 0.01, false));
    knob.position.set(0.18, 0.06, 0.34);
    unit.add(knob);
    unit.position.copy(at);
    Z.add(unit);
    const lamp = new THREE.PointLight("#8f6bff", 0, 2.5, 1.5);
    lamp.position.set(at.x, at.y + 0.2, at.z);
    Z.add(lamp);
    const filmSpot = flat(unit, 0, 0.1235, 0), screenSpot = flat(unit, 0, 0.127, 0);
    const film = new THREE.Mesh(new THREE.PlaneGeometry(W * screen.filmRect.z, H * screen.filmRect.w), std(new THREE.CanvasTexture(inkOnClear(films.film)), 0.12, 0, { transparent: true, side: THREE.DoubleSide }));
    (film.material as THREE.MeshStandardMaterial).map!.colorSpace = THREE.SRGBColorSpace;
    film.visible = false;
    filmSpot.add(film);
    const u = { film: false, closed: false, on: false, minutes: 0, acc: 0, moving: false };
    const light: Station = {
      name: "light table", width: 0.72, eye: v3(at.x, 1.52, at.z + 0.62), look: v3(at.x, TABLE_H + 0.1, at.z - 0.03),
      hint: () => (q.where !== "unit" ? "The exposure unit: ultraviolet tubes under glass." : u.minutes === 0 && !u.film ? "Lay your film on the glass. For a screen print it should be a positive: black where the ink will go."
        : u.minutes === 0 && !u.closed ? "Close the lid: its weight presses mesh and film together." : !u.on && u.minutes === 0 ? "Switch on the light."
        : u.on ? "About 5 minutes hardens the emulsion wherever the film is clear. Too short and the stencil washes away; too long and fine dots fill in." : u.closed ? "Open the lid." : "Take the screen to the sink."),
      enter: () => {
        Z.feet(game, at.x, at.z + 0.9, 0);
        if (inHand("dry")) { q.where = "unit"; u.minutes = 0; game.give(screen.group, screenSpot, v3(0, 0, 0.1), FLAT, 1, 0.5); }
      },
    };
    Z.stand(game, body, light, () => (inHand("dry") ? "Put the screen on the light table" : q.where === "unit" ? "Go to the light table" : null));
    const step = () => {
      if (game.station !== light || q.where !== "unit" || u.moving) return null;
      if (u.minutes === 0 && !u.film) return pocket.film ? "Lay the film on the glass" : "You need your film: print it at the desk";
      if (u.minutes === 0 && !u.closed) return "Close the lid";
      if (u.closed && !u.on && u.minutes > 0) return "Open the lid";
      if (!u.closed && u.minutes > 0) return "Take the screen";
      return null;
    };
    game.add({
      obj: hinge, label: step,
      use: () => {
        const what = step();
        if (what === "Lay the film on the glass") {
          u.film = true; pocket.film = false; pocket.show();
          (film.material as THREE.MeshStandardMaterial).map = clearTexes[plate];
          film.visible = true;
          sfx.paper();
          // the film goes under the mesh: lift the screen, slide it in, set the screen down on it
          game.give(screen.group, screenSpot, v3(0, 0, 0), FLAT, 1, 0.5, () => { sfx.set(); game.refreshHint(); });
        } else if (what === "Close the lid" || what === "Open the lid") {
          const shut = what === "Close the lid";
          u.moving = true;
          game.tween(0.55, (k) => { hinge.rotation.x = -1.3 * (shut ? 1 - k : k); }, () => {
            u.closed = shut; u.moving = false; sfx.set();
            if (!shut && u.film) { u.film = false; film.visible = false; pocket.film = true; pocket.show(); }
            game.refreshHint();
          });
        } else if (what === "Take the screen") {
          screen.stage = "exposed";
          carry();
          game.setHud({ meter: null });
          game.stepBack();
          goal("Wash the image open at the sink, with the spray", 4);
        }
      },
    });
    game.add({
      obj: knob, label: () => (q.where === "unit" && u.closed ? (u.on ? "Switch the light off" : "Switch on the light") : null),
      use: () => {
          u.on = !u.on;
        sfx.set();
        rim.visible = u.on;
        lamp.intensity = u.on ? 2.2 : 0;
        (led.material as THREE.MeshBasicMaterial).color.set(u.on ? "#ff5a3c" : "#40201c");
        if (!u.on) sfx.ding();
        game.refreshHint();
      },
    });
    game.ticks.push((dt) => {
      hiss("uv", u.on ? 0.05 : 0, 120, 4);
      if (!u.on) return false;
      if (u.minutes < 5 && u.minutes + dt >= 5) sfx.ding(); // the unit's timer
      u.minutes += dt;
      u.acc += dt;
      if (u.acc > 0.25) { screen.expose(u.acc * 0.1, u.film ? filmTexes[plate] : null); u.acc = 0; }
      if (game.station === light) game.setHud({ meter: { label: "Under the light", value: `${Math.floor(u.minutes)} min` } });
      return true;
    });
  }

  /* ---------- washing out, at the end of the sink ---------- */
  {
    const Z = zone("wash");
    const bottomY = TABLE_H - 0.255, at = v3(1.93, bottomY, ROOM.z0 + 0.1);
    const back = box(0.52, 0.66, 0.012, std("#2f4a45", 0.5), at.x, bottomY + 0.33, ROOM.z0 + 0.04, false);
    Z.add(back);
    const turn = new THREE.Group(), lean = new THREE.Group();
    turn.position.set(at.x, bottomY + H / 2 + 0.04, at.z + 0.02);
    lean.rotation.x = -0.16;
    turn.add(lean);
    Z.add(turn);
    // the hose, hanging by the sink until it is in your hand
    const hose = new THREE.Group();
    hose.add(cyl(0.012, 0.11, mats.black, 0, 0, 0));
    hose.add(cyl(0.008, 0.05, mats.steel, 0, 0.075, 0, 0.014));
    hose.position.set(at.x + 0.36, TABLE_H + 0.16, ROOM.z0 + 0.06);
    Z.add(hose);
    const N = 150, pos = new Float32Array(N * 3), seeds = Array.from({ length: N }, () => [Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const drops = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#eaf4f8", size: 0.011, transparent: true, opacity: 0.7, depthWrite: false }));
    drops.frustumCulled = false;
    drops.visible = false;
    Z.add(drops);
    const w = { spraying: false, at: new THREE.Vector2(0.5, 0.5), hit: v3(0, 0, 0), acc: 0, time: 0, check: 0, open: 0 };
    const plane = new THREE.Plane(), hit = v3(0, 0, 0);
    const actions = () => game.setHud({ actions: game.station === sink && q.where === "sink" ? [{ id: "dry", label: "Stand it to dry" }] : [] });
    const sink: Station = {
      name: "washout", width: 0.62, eye: v3(at.x, 1.36, at.z + 0.86), look: v3(at.x, bottomY + 0.27, at.z),
      hint: () => (q.where !== "sink" ? "The washout corner." : w.open < 0.02 ? "Press and sweep the spray over the mesh. Emulsion the light never reached turns soft and lets go."
        : "Keep spraying until you can see clear through the picture. Then stand the screen to dry."),
      enter: () => {
        Z.feet(game, at.x, at.z + 1.1, 0);
        if (inHand("exposed")) { q.where = "sink"; game.give(screen.group, lean, v3(0, 0, 0), FLAT, 1, 0.55, () => { sfx.set(); actions(); game.refreshHint(); }); }
        if (inHand("used")) { // ink and stencil both come off: the mesh is bare again
          q.where = "sink"; reclaiming = true;
          game.give(screen.group, lean, v3(0, 0, 0), FLAT, 1, 0.55, () => {
            hiss("spray", 0.13, 5200, 0.4, "highpass"); hiss("sprayLow", 0.06, 800, 0.7);
            game.later(10, "Ten minutes of scrubbing later", () => {}, () => {
              hiss("spray", 0); hiss("sprayLow", 0);
              screen.reclaim(); reclaiming = false;
              carry(); game.stepBack();
              goal(say("Coat the clean screen again, for the second colour"), 1);
            });
          });
        }
      },
      leave: () => { w.spraying = false; drops.visible = false; hiss("spray", 0); hiss("sprayLow", 0); },
      pointer: (type, ray) => {
        if (q.where !== "sink" || reclaiming) return false;
        ray = Z.ray(ray);
        plane.setFromNormalAndCoplanarPoint(v3(0, 0, 1).transformDirection(lean.matrixWorld), lean.getWorldPosition(v3(0, 0, 0)));
        if (!ray.intersectPlane(plane, hit)) return false;
        if (type === "down") w.spraying = true;
        if (type === "up") w.spraying = false;
        w.at.copy(screen.uvAt(hit));
        w.hit.copy(hit);
        return w.spraying;
      },
      action: (id) => {
        if (id !== "dry" || q.where !== "sink") return;
        w.spraying = false;
        game.setHud({ actions: [] });
        let was = 0;
        game.later(30, "Half an hour later", (k) => { screen.settle(k - was, 1.1); was = k; }, () => {
          screen.settle(1, 1);
          screen.stage = "ready";
          carry();
          game.stepBack();
          goal("Clamp the screen in the press and pull a print", 5);
        });
      },
    };
    Z.stand(game, back, sink, () => (inHand("exposed") ? "Stand the screen in the sink" : inHand("used") ? "Wash the screen clean" : q.where === "sink" ? "Go to the washout" : null));
    game.ticks.push((dt) => {
      drops.visible = w.spraying;
      hiss("spray", w.spraying ? 0.13 : 0, 5200, 0.4, "highpass");
      hiss("sprayLow", w.spraying ? 0.06 : 0, 800, 0.7);
      if (!w.spraying) return false;
      w.time += dt;
      const from = game.camera.localToWorld(v3(0.16, -0.2, -0.32));
      for (let i = 0; i < N; i++) {
        const [phase, sx, sy] = seeds[i], k = (phase + w.time * 3.2) % 1;
        pos[i * 3] = from.x + (w.hit.x - from.x) * k + sx * 0.035 * k;
        pos[i * 3 + 1] = from.y + (w.hit.y - from.y) * k + sy * 0.035 * k - 0.03 * k * k;
        pos[i * 3 + 2] = from.z + (w.hit.z - from.z) * k;
      }
      geo.attributes.position.needsUpdate = true;
      w.acc += dt;
      if (w.acc > 0.045) { screen.spray(w.at, w.acc * 4.2); w.acc = 0; }
      w.check += dt;
      if (w.check > 1) { w.check = 0; const was = w.open; w.open = screen.measure().open; if (was < 0.02 !== w.open < 0.02) game.refreshHint(); }
      return true;
    });
  }

  /* ---------- the press: clamps, ink, squeegee ---------- */
  {
    const Z = zone("press");
    const at = v3(1.56, TABLE_H, 0.7), meshY = TABLE_H + 0.014, centerZ = at.z + H / 2 + 0.04;
    const bar = box(0.5, 0.05, 0.06, mats.woodDark, at.x, TABLE_H + 0.025, at.z - 0.03);
    Z.add(bar);
    for (const sx of [-1, 1]) Z.add(box(0.07, 0.03, 0.09, mats.steel, at.x + sx * 0.13, TABLE_H + 0.062, at.z - 0.01));
    const arm = new THREE.Group();
    arm.position.set(at.x, meshY, at.z);
    arm.rotation.x = -0.5;
    Z.add(arm);
    const armFlat = new THREE.Group();
    armFlat.position.set(0, 0, H / 2 + 0.04);
    armFlat.rotation.x = -Math.PI / 2;
    arm.add(armFlat);
    const paperSpot = flat(Z, at.x, TABLE_H + 0.002, centerZ);
    Z.add(box(0.3, 0.02, 0.36, mats.white, at.x - 0.46, TABLE_H + 0.01, centerZ + 0.02)); // the stack of paper
    let print = new Print(r, films.aspect);
    paperSpot.add(print.mesh);
    const squeegee = new THREE.Group(), tilt = new THREE.Group();
    tilt.add(box(W - 0.01, 0.055, 0.008, std("#d98a2b", 0.5), 0, 0.0275, 0));
    tilt.add(box(W + 0.01, 0.05, 0.03, mats.wood, 0, 0.078, 0));
    squeegee.add(tilt);
    const restAt = v3(at.x - 0.46, TABLE_H + 0.04, centerZ + 0.02);
    const rest = () => { squeegee.position.copy(restAt); squeegee.rotation.set(0, Math.PI / 2, 0); tilt.rotation.x = 1.45; };
    rest();
    Z.add(squeegee);
    const beadMat = std("#1f8a4c", 0.25);
    const bead = cyl(0.011, 0.26, beadMat, 0, 0, 0);
    bead.rotation.z = Math.PI / 2;
    bead.castShadow = false;
    bead.visible = false;
    Z.add(bead);
    const p = { down: false, held: false, pressing: false, v: 0.5, lastV: 0.5, time: 0, ink: 0, inkV: 0.93, lowest: 0.93, flooded: false, moving: false, busy: false, speed: 0 };
    printInHand = () => p.busy && print.mesh.parent === game.hand;
    game.grips.push({ obj: squeegee, on: () => p.held, at: [0.08, 0.1, 0], dir: [1, 0, 0] });
    const zOf = (v: number) => centerZ + (0.5 - v) * H;
    const showBead = () => {
      bead.visible = p.ink > 0.02;
      const lift = p.down ? 0 : Math.sin(0.5) * (zOf(p.inkV) - at.z);
      bead.position.set(at.x, meshY + 0.012 + lift, p.down ? zOf(p.inkV) : at.z + Math.cos(0.5) * (zOf(p.inkV) - at.z));
      bead.scale.set(0.5 + p.ink * 0.6, 1, 0.5 + p.ink * 0.6);
      screen.ink.range.value.set(p.lowest, 0.95, p.lowest < 0.92 ? 1 : 0);
    };
    const swing = (down: boolean) => {
      p.moving = true;
      game.tween(0.5, (k) => { arm.rotation.x = -0.5 * (down ? 1 - k : k); p.down = down ? k > 0.9 : k < 0.1; showBead(); }, () => { p.down = down; p.moving = false; sfx.set(); showBead(); game.refreshHint(); });
    };
    const plane = new THREE.Plane(v3(0, 1, 0), -meshY), hit = v3(0, 0, 0);
    const actions = () => game.setHud({ actions: game.station === press && p.held ? [{ id: "rest", label: "Put the squeegee down" }] : [] });
    const press: Station = {
      name: "press", width: 1.3, eye: v3(at.x + 0.04, 1.44, centerZ + 0.5), look: v3(at.x + 0.04, TABLE_H, centerZ - 0.04),
      hint: () => (q.where !== "press" ? "The press: hinge clamps hold the screen over the paper." : p.ink < 0.02 && !print.inked ? "Choose an ink: a line of it goes along the top of the mesh."
        : !p.down && !print.inked && p.ink > 0.02 && !p.flooded ? "A flood stroke first: with the screen up, set the blade at the near edge and push the ink back to the top." : !p.down && !print.inked ? "Lower the screen onto the paper." : !p.held && !print.inked ? "Pick up the squeegee."
        : p.down && !print.inked ? "Set the blade behind the ink and pull it toward you in one firm, steady stroke."
        : p.down ? "Lift the screen and look." : print.inked ? "Take the print to the rack." : p.ink > 0.02 && !p.flooded ? "A flood stroke: with the screen up, push the ink from the near edge back to the top." : "Lower the screen."),
      enter: () => {
        Z.feet(game, at.x, centerZ + 0.9, 0);
        if (inHand("ready")) {
          q.where = "press"; game.give(screen.group, armFlat, v3(0, 0, 0), FLAT, 1, 0.55, () => { sfx.clip(); game.refreshHint(); });
          p.ink = 0; p.flooded = false;
          if (waiting) { // the first colour, dry now, goes back where it lay: the same corners, so the colours meet
            print.mesh.removeFromParent(); print.dispose();
            print = waiting; waiting = null; print.inked = false;
            game.give(print.mesh, paperSpot, v3(0, 0, 0), FLAT, 1, 0.8, () => sfx.paper());
          }
        }
      },
      leave: () => { if (p.held) { p.held = p.pressing = false; rest(); } hiss("squeegee", 0); },
      pointer: (type, ray) => {
        if (!p.held || q.where !== "press") return false;
        if (!ray.intersectPlane(plane, hit)) return true;
        const v = Math.max(0.02, Math.min(0.98, 0.5 - (hit.z - centerZ) / H)), now = performance.now();
        if (type === "down") { p.pressing = true; p.lastV = v; p.time = now; }
        if (type === "up") p.pressing = false;
        if (type === "move" && p.pressing && Math.abs(v - p.lastV) > 0.004) {
          const dv = v - p.lastV, speed = (Math.abs(dv) * H) / Math.max(0.008, (now - p.time) / 1000);
          p.speed = speed;
          // the blade takes the ink with it when it comes from behind the bead
          const pushes = p.ink > 0.02 && ((dv < 0 && p.lastV >= p.inkV - 0.05 && v < p.inkV + 0.03) || (dv > 0 && p.lastV <= p.inkV + 0.05 && v > p.inkV - 0.03));
          if (pushes) {
            if (p.down && dv < 0) {
              const hi = Math.min(p.lastV, p.inkV + 0.03), patchy = Math.min(1, Math.max(0, (speed - 0.55) / 0.7)) + (p.ink < 0.25 ? 0.5 : 0);
              (plate === 1 ? print.color2 : print.color).value.copy(beadMat.color);
              print.pull(screen, v, hi, (p.flooded ? 1 : 0.9) * (speed < 0.06 ? 1.15 : 1), Math.min(1, patchy), plate === 1);
              p.ink = Math.max(0, p.ink - Math.abs(dv) * 0.22);
              p.lowest = Math.min(p.lowest, v);
              if (v < 0.12) { p.flooded = false; game.refreshHint(); }
            } else if (!p.down && dv > 0) { p.lowest = Math.max(p.lowest, 0); if (v > 0.85) { p.flooded = true; game.refreshHint(); } }
            p.inkV = Math.max(0.05, Math.min(0.95, v + (dv < 0 ? -0.025 : 0.025)));
            showBead();
          }
          p.lastV = v;
          p.time = now;
        }
        p.v = v;
        return true;
      },
      action: (id) => { if (id === "rest") { p.held = p.pressing = false; rest(); actions(); game.refreshHint(); } },
    };
    Z.stand(game, bar, press, () => (inHand("ready") ? "Clamp the screen in the press" : q.where === "press" ? "Go to the press" : null));
    game.add({ obj: screen.group, reach: 2.4, label: () => (two && plate === 1 && waiting && q.where === "press" && !p.held && !p.busy ? "Take the screen out to wash it" : null), use: () => {
      screen.stage = "used"; screen.ink.range.value.set(0, 0, 0); p.ink = 0; bead.visible = false;
      sfx.clip(); carry();
      if (game.station === press) game.stepBack();
    } });
    game.add({
      obj: screen.group, label: () => (game.station === press && q.where === "press" && !p.moving && !p.pressing ? (p.down ? "Lift the screen" : "Lower the screen") : null),
      use: () => swing(!p.down),
    });
    INKS.forEach(([name, color], i) => {
      const jar = new THREE.Group();
      jar.add(cyl(0.04, 0.07, mats.white, 0, 0.035, 0));
      jar.add(cyl(0.036, 0.006, std(color, 0.25), 0, 0.071, 0));
      jar.position.set(at.x + 0.36 + (i % 2) * 0.1, TABLE_H, at.z + 0.08 + Math.floor(i / 2) * 0.12);
      Z.add(jar);
      game.add({
        obj: jar, label: () => (game.station === press && q.where === "press" && !print.inked ? `Use the ${name} ink` : null),
        use: () => {
          beadMat.color.set(color);
          screen.ink.color.value.set(color);
          p.ink = 1; p.inkV = 0.93; p.lowest = 0.93; p.flooded = true;
          sfx.plop();
          showBead();
          game.refreshHint();
        },
      });
    });
    game.add({ obj: squeegee, label: () => (game.station === press && !p.held && q.where === "press" ? "Pick up the squeegee" : null), use: () => { p.held = true; tilt.rotation.x = 0.35; sfx.set(); actions(); game.refreshHint(); } });
    const take = {
      obj: paperSpot as THREE.Object3D,
      label: () => (game.station === press && print.inked && !p.down && !p.moving && !p.busy ? "Take the print to the rack" : null),
      use: () => {
        p.busy = true;
        if (p.held) { p.held = false; rest(); }
        sfx.paper();
        game.carry(print.mesh);
        game.stepBack();
        goal("Lay the print on the drying rack", 6);
      },
    };
    game.add(take);
    game.ticks.push((dt) => {
      if (!p.held) return false;
      const y = meshY + (p.pressing ? 0.001 : 0.03) + (p.down ? 0 : 0.06 + Math.sin(0.5) * Math.max(0, zOf(p.v) - at.z));
      squeegee.position.lerp(v3(at.x, y, zOf(p.v)), 1 - Math.pow(0.0001, dt));
      squeegee.rotation.set(0, 0, 0);
      hiss("squeegee", p.pressing ? Math.min(0.14, p.speed * 0.3) : 0, 420, 1.5);
      p.speed *= 0.85;
      return true;
    });

    const kept: Print[] = [];
    game.add({
      obj: rack.obj, reach: 2.6,
      label: () => (p.busy && print.mesh.parent === game.hand ? "Lay the print on the drying rack" : null),
      use: () => {
        const done = print;
        kept.push(done);
        if (kept.length > 5) { const old = kept.shift()!; old.mesh.removeFromParent(); old.dispose(); }
        game.give(done.mesh, rack.shelf(), v3(0, 0, 0), FLAT, 1, 0.6, () => {
          sfx.paper();
          print = new Print(r, films.aspect);
          paperSpot.add(print.mesh);
          p.busy = false;
          if (two && plate === 0) { // one colour down: it dries while the screen is made again for the other
            kept.pop(); waiting = done; plate = 1; print.mesh.visible = false;
            goal(say("Second colour: take the screen out of the press and wash it clean at the sink"), 7);
            game.wake(1);
            return;
          }
          plate = 0;
          game.setHud({ finished: done.picture() });
          done.field.freeze();
          goal(two ? "Two colours, one print. For another, wash the screen and start again" : "Pull another: flood the ink back, lower the screen, pull", 7);
          game.wake(1);
        });
      },
    });
  }
  return { glow: (on: number) => unitGlow(on), state: () => ({ where: q.where, stage: screen.stage, print: printInHand(), second: plate === 1 && !!waiting }) };
}
