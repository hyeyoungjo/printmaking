// Puts the studio together: the room, the apron by the door, and each process's stations.
import * as THREE from "three";
import { sfx } from "./audio";
import { setupCyanotype } from "./cyano";
import { loadFilms } from "./film";
import { Game } from "./game";
import { setupScreenPrint } from "./silk";
import { FONT, label } from "./textures";
import { ROOM, box, cyl, std } from "./world";

/** The films, once printed: in the apron pocket unless one is lying in a frame. */
export interface Pocket { film: boolean; show: () => void }
/** Where prints dry: flat on sprung wire shelves. `shelf()` is the next free one. */
export interface Rack { obj: THREE.Object3D; shelf: () => THREE.Object3D }

export function startStudio(canvas: HTMLCanvasElement, projectId?: string) {
  const game = new Game(canvas);
  const state = { apron: false, gloves: false };
  const pocket: Pocket = { film: false, show: () => game.setHud({ items: pocket.film ? ["Film"] : [] }) };

  // Nothing wet is touched before the apron is on.
  const { apron } = game.world;
  game.add({
    obj: apron, reach: 2.4,
    label: () => (state.apron ? null : "Put on the apron"),
    use: () => {
      state.apron = true;
      sfx.cloth();
      const from = apron.position.clone(), q0 = apron.quaternion.clone();
      game.tween(0.7, (k) => {
        const e = k * k * (3 - 2 * k);
        const to = game.camera.localToWorld(new THREE.Vector3(0, -0.28, -0.34));
        apron.position.lerpVectors(from, to, e);
        apron.quaternion.slerpQuaternions(q0, game.camera.quaternion, e);
      }, () => {
        game.body.add(apron); // from now on it is worn: look down to see it
        apron.children[2].visible = false; // the strap is behind your neck now
        apron.position.set(0, 1.3, -0.17);
        apron.rotation.set(-0.3, 0, 0);
        apron.traverse((o) => { o.castShadow = false; });
        game.world.relight();
        game.setHud({ objective: "Pull on gloves: the box is under the pegs" });
      });
    },
  });
  // Gloves: the sensitizer stains skin blue, and emulsion is no kinder.
  const gloves = new THREE.Group(), wm = game.world.mats;
  gloves.add(box(0.14, 0.02, 0.3, wm.wood, 0, -0.01, 0, false));
  gloves.add(box(0.11, 0.07, 0.22, std(label(128, 64, (c, w, h) => {
    c.fillStyle = "#3b6fd1"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#fff"; c.font = `800 26px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GLOVES", w / 2, h / 2 + 2);
  }), 0.7), 0, 0.035, 0, false));
  gloves.position.set(ROOM.x0 + 0.075, 1.18, 1.36);
  game.scene.add(gloves);
  game.add({
    obj: gloves, reach: 2.4,
    label: () => (state.gloves ? null : state.apron ? "Pull on gloves" : "Put on the apron first"),
    use: () => {
      if (!state.apron) return;
      state.gloves = true;
      game.skin.color.set("#3b6fd1");
      game.skin.roughness = 0.35;
      sfx.cloth();
      sfx.clip();
      game.setHud({ objective: "Print your film at the desk" });
    },
  });
  // The drying rack: wide wire shelves on a frame, as in a print shop.
  const rackG = new THREE.Group(), rw = 0.86, rd = 0.66, shelves = 12, gap = 0.092, base = 0.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rackG.add(cyl(0.016, base + shelves * gap + 0.05, wm.steel, sx * rw / 2, (base + shelves * gap + 0.05) / 2, sz * rd / 2));
  for (let i = 0; i < shelves; i++) {
    const y = base + i * gap;
    for (const sz of [-1, 1]) rackG.add(box(rw, 0.008, 0.008, wm.steel, 0, y, sz * rd / 2, false));
    rackG.add(box(0.008, 0.008, rd, wm.steel, rw / 2, y, 0, false));
    for (let k = 0; k < 9; k++) rackG.add(box(0.003, 0.003, rd, wm.steel, -rw / 2 + 0.05 + k * 0.095, y, 0, false));
  }
  rackG.add(box(rw, base + shelves * gap, rd, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, (base + shelves * gap) / 2, 0, false));
  const rackAt = { x: ROOM.x1 - rw / 2 - 0.06, z: 2.05 };
  rackG.position.set(rackAt.x, 0, rackAt.z);
  rackG.traverse((o) => { o.castShadow = false; });
  game.scene.add(rackG);
  game.world.solids.push({ x0: rackAt.x - rw / 2, z0: rackAt.z - rd / 2, x1: rackAt.x + rw / 2, z1: rackAt.z + rd / 2 });
  let used = 0;
  const rack: Rack = {
    obj: rackG,
    shelf: () => {
      const turn = new THREE.Group(), lie = new THREE.Group(), i = shelves - 2 - (used++ % (shelves - 2));
      turn.position.set(((used % 2) - 0.5) * 0.36, base + i * gap + 0.006, 0); // two to a shelf, side by side
      lie.rotation.x = -Math.PI / 2;
      turn.add(lie);
      rackG.add(turn);
      return lie;
    },
  };
  const { x0, x1, z0 } = ROOM;
  for (const [name, x, y, z] of [
    ["Apron and gloves", x0 + 0.08, 2.0, 1.75], ["Desk: your design, and the film printer", x0 + 0.35, 1.3, 0.2], ["Dark corner: coat paper", -2.2, 1.5, z0 + 0.3],
    ["Coat screens", -1.55, 1.68, z0 + 1.03], ["Drawers: dry in the dark", x0 + 0.3, 1.08, z0 + 1.1], ["Window: expose in the sun", x1 - 0.4, 1.4, -0.5],
    ["Sink: wash prints", 0.95, 1.42, z0 + 0.3], ["Washout: spray screens", 1.93, 1.55, z0 + 0.1], ["Light table: expose screens", 0.76, 1.32, 1.05],
    ["Press: pull prints", 1.56, 1.25, 0.9], ["Drying rack: prints dry flat", rackAt.x, 1.5, rackAt.z],
  ] as const) game.place(name, x, y, z);
  game.setHud({ objective: "Put on an apron" });
  const ready = loadFilms(projectId).then((films) => { setupCyanotype(game, films, () => state.apron && state.gloves, pocket, rack); setupScreenPrint(game, films, () => state.apron && state.gloves, pocket, rack); game.world.relight(); game.wake(1); });
  return { game, ready };
}
