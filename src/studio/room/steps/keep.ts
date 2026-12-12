// Finished prints stay: the last few are kept in this browser and lie on the second drying rack when you come back.
import * as THREE from "three";
import type { Game } from "../../game";
import { RACK } from "../furniture";
import type { Room } from "../room";

const KEY = "printmaking.studio.prints", MOST = 8;
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };

export function keepPrints(game: Game, room: Room) {
  const at = room.spot("rack2"), loader = new THREE.TextureLoader();
  read().forEach((url, i) => {
    loader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const img = tex.image as HTMLImageElement, w = 0.3, h = w * img.height / img.width, turn = new THREE.Group();
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
      sheet.rotation.x = -Math.PI / 2;
      turn.position.set(at.x, RACK.base + (RACK.n - 1 - Math.floor(i / 2)) * RACK.gap + 0.006, at.z);
      turn.rotation.y = at.ry;
      sheet.position.x = ((i % 2) - 0.5) * 0.5;
      turn.add(sheet);
      game.scene.add(turn);
      game.wake(1);
    });
  });
  // every finished print passes through the same place: the picture shown when it is done
  const set = game.setHud.bind(game);
  game.setHud = (patch) => {
    if (patch.finished) { try { localStorage.setItem(KEY, JSON.stringify([patch.finished, ...read()].slice(0, MOST))); } catch { /* full or private: the print is still on the rack for now */ } }
    set(patch);
  };
}
