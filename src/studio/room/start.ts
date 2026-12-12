// The new room on its own: walk around in it before the processes move in.
import * as THREE from "three";
import { Game } from "../game";
import { OWN_EYES, loadAvatar } from "./avatar";
import { ITEMS, wx, wz } from "./plan";
import { buildRoom, type Room } from "./room";

export function startRoom(canvas: HTMLCanvasElement) {
  const game = new Game(canvas, buildRoom), room = game.world as Room;
  game.pos.set(wx(0.95), 0, wz(8.3));
  game.yaw = -0.35;
  game.camera.layers.enable(OWN_EYES);
  game.ticks.push((dt) => room.tick(dt, game.pos));
  for (const it of Object.values(ITEMS)) if (it.name) game.place(it.name, wx(it.x + it.w / 2), it.kind === "rack" ? 1.7 : 1.35, wz(it.y + it.d / 2));
  const ready = Promise.all([room.ready, loadAvatar().then((me) => {
    if (!me) return;
    const back = new THREE.Vector3(0, 0, 0.17); // the eyes are in front of the neck
    me.group.position.copy(back);
    game.body.add(me.group);
    let amount = 0;
    game.ticks.push((dt) => {
      const to = Math.min(1, game.stride / 1.9), next = Math.abs(to - amount) < 0.01 ? to : amount + (to - amount) * Math.min(1, dt * 9);
      const moving = next !== amount || next > 0;
      amount = next;
      if (moving) me.walk(game.bob, amount);
      return moving;
    });
  })]).then(() => { room.relight(); game.wake(1); });
  return { game, ready };
}
