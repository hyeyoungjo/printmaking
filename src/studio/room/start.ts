// The new room on its own: walk around in it before the processes move in.
import * as THREE from "three";
import { Game } from "../game";
import { EYES, OWN_EYES, loadAvatar } from "./avatar";
import { ITEMS, wx, wz } from "./plan";
import { buildRoom, type Room } from "./room";

export function startRoom(canvas: HTMLCanvasElement) {
  const game = new Game(canvas, buildRoom), room = game.world as Room;
  game.pos.set(wx(1.05), 0, wz(9.6));
  game.yaw = -0.35;
  game.eye = EYES;
  game.pace = 1.6;
  game.camera.far = 80; // the view from the windows is far away
  game.camera.updateProjectionMatrix();
  game.camera.layers.enable(OWN_EYES);
  game.ticks.push((dt) => room.tick(dt, game.pos));
  room.use(game);
  // No names floating over things: the room should say what it is by how it looks.
  const ready = Promise.all([room.ready, loadAvatar().then((me) => {
    if (!me) return;
    me.group.position.z = 0.17; // the eyes are in front of the neck
    game.body.add(me.group);
    const glass = new THREE.Vector3(wx(ITEMS.mirror.x), 0, wz(ITEMS.mirror.y + ITEMS.mirror.d / 2));
    let still = 0;
    game.ticks.push((dt) => {
      const moving = game.stride > 0;
      still = moving ? 0 : still + dt;
      // Standing still, you breathe. Only worth drawing where it shows: before the mirror, or looking down at yourself.
      const seen = game.hud.mode === "walk" && (game.pos.distanceTo(glass) < 3.5 || game.pitch < -0.6);
      if (!moving && still > 0.6 && !seen) return false;
      me.update(dt, { ...game.heading, speed: game.stride, pitch: game.pitch });
      return true;
    });
  })]).then(() => { room.relight(); game.wake(1); });
  return { game, ready };
}
