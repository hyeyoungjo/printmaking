// Puts the studio together: the room, the apron by the door, and each process's stations.
import * as THREE from "three";
import { sfx } from "./audio";
import { setupCyanotype } from "./cyano";
import { loadFilms } from "./film";
import { Game } from "./game";
import { setupScreenPrint } from "./silk";
import { FONT, label } from "./textures";
import { ROOM, box, std } from "./world";

/** The films, once printed: in the apron pocket unless one is lying in a frame. */
export interface Pocket { neg: boolean; pos: boolean; show: () => void }

export function startStudio(canvas: HTMLCanvasElement, projectId?: string) {
  const game = new Game(canvas);
  const state = { apron: false, gloves: false };
  const pocket: Pocket = { neg: false, pos: false, show: () => game.setHud({ items: [pocket.neg && "Negative film", pocket.pos && "Positive film"].filter((x): x is string => !!x) }) };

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
  gloves.position.set(ROOM.x0 + 0.075, 1.18, 1.75);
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
  game.setHud({ objective: "Put on an apron" });
  const ready = loadFilms(projectId).then((films) => { setupCyanotype(game, films, () => state.apron && state.gloves, pocket); setupScreenPrint(game, films, () => state.apron && state.gloves, pocket); game.world.relight(); game.wake(1); });
  return { game, ready };
}
