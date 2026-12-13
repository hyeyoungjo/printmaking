// The new room on its own: walk around in it before the processes move in.
import * as THREE from "three";
import { loadFilms } from "../film";
import { Game } from "../game";
import { setupRoomCyanotype } from "./steps/cyano";
import { keepPrints } from "./steps/keep";
import { EYES, OWN_EYES, loadAvatar } from "./avatar";
import { loadHand } from "./hands";
import { ITEMS, wx, wz } from "./plan";
import { shade } from "./post";
import { buildRoom, type Room } from "./room";

export function startRoom(canvas: HTMLCanvasElement, projectId?: string) {
  const game = new Game(canvas, buildRoom), room = game.world as Room;
  game.pos.set(wx(1.05), 0, wz(9.6));
  game.yaw = -0.35;
  game.eye = EYES;
  game.pace = 1.6;
  game.carryAt.set(0.04, -0.25, -0.44); // in the right hand, where the arm can reach it
  game.skin.color.set("#2a2b2d"); // black gloves
  game.skin.roughness = 0.45;
  game.camera.far = 80; // the view from the windows is far away
  game.camera.updateProjectionMatrix();
  game.camera.layers.enable(OWN_EYES);
  for (const c of game.hand.children.filter((c) => c.userData.hand)) c.removeFromParent(); // the stand-in thumbs: the real hand holds things now
  // whatever is carried is held by its lower edge
  game.grips.push({ obj: () => game.hand.children.find((c) => c.visible) ?? null, on: () => game.hud.mode === "walk" && game.hand.children.some((c) => c.visible), at: [0.07, -0.13, 0.004], dir: [1, 0, 0] });
  game.ticks.push((dt) => room.tick(dt, game.pos));
  shade(game);
  room.use(game);
  keepPrints(game, room);
  const process = loadFilms(projectId).then((films) => setupRoomCyanotype(game, room, films));
  // No names floating over things: the room should say what it is by how it looks.
  const ready = Promise.all([room.ready, process, loadHand(game, game.grips), loadAvatar().then((me) => {
    if (!me) return;
    me.group.position.z = 0.17; // the eyes are in front of the neck
    game.body.add(me.group);
    // A soft shadow under the feet: without it the figure in the mirror floats.
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g2 = c.getContext("2d")!, grad = g2.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(30,25,20,.85)"); grad.addColorStop(0.6, "rgba(30,25,20,.45)"); grad.addColorStop(1, "rgba(40,34,28,0)");
    g2.fillStyle = grad; g2.fillRect(0, 0, 128, 128);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.62), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    shade.rotation.x = -Math.PI / 2; shade.position.set(0, 0.006, 0.17);
    game.body.add(shade);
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
