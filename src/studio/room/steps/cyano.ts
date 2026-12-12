// The cyanotype in this room. The steps themselves are the ones written for the first studio; here each is given its
// place: the desk, the darkroom counter, the dark rack, the UV lamp, the paper bath, the drying rack.
import * as THREE from "three";
import { setupCyanotype, type Zone } from "../../cyano";
import { setupScreenPrint } from "../../silk";
import type { Films } from "../../film";
import type { Game } from "../../game";
import type { Pocket, Rack } from "../../main";
import { RACK, TOP } from "../furniture";
import { wz } from "../plan";
import type { Room } from "../room";
import { setupPaper } from "./paper";
import { setupMonotype, type PaperSource } from "./mono";

/** A group that carries one station from where it was written to where it stands here. */
function zone(game: Game, M: THREE.Matrix4, turn: number): Zone {
  const g = new THREE.Group(), inv = M.clone().invert();
  g.matrixAutoUpdate = false;
  g.matrix.copy(M);
  game.scene.add(g);
  g.updateMatrixWorld(true);
  return {
    add: (o) => { g.add(o); },
    stand: (gm, obj, s, label) => {
      s.eye.applyMatrix4(M); s.look.applyMatrix4(M);
      const p = s.pointer;
      if (p) s.pointer = (type, ray, e) => p(type, ray.clone().applyMatrix4(inv), e);
      gm.stand(obj, s, label);
    },
    feet: (gm, x, z, yaw) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(M); gm.feet(v.x, v.z, yaw + turn); },
    world: (v) => v.clone().applyMatrix4(M),
    ray: (ray) => ray.clone().applyMatrix4(M),
    lean: (gm, eye, look) => gm.lean(eye.clone().applyMatrix4(M), look.clone().applyMatrix4(M)),
  };
}
const move = (x: number, y: number, z: number, turn = 0, fromX = 0, fromZ = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(-fromX, 0, -fromZ));

export function setupRoomCyanotype(game: Game, room: Room, films: Films) {
  const pocket: Pocket = { film: false, show: () => game.setHud({ items: [...(pocket.film ? ["Film"] : [])] }) };
  // the drying rack: prints lie on its upper trays, two to a tray
  const at = room.spot("rack"), proxy = new THREE.Mesh(new THREE.BoxGeometry(at.w, RACK.gap * RACK.n, at.d), new THREE.MeshBasicMaterial());
  proxy.visible = false;
  proxy.position.set(at.x, RACK.base + RACK.gap * RACK.n / 2, at.z);
  proxy.rotation.y = at.ry;
  game.scene.add(proxy);
  let used = 0;
  const rack: Rack = { obj: proxy, shelf: () => {
    const turn = new THREE.Group(), lie = new THREE.Group(), i = RACK.n - 1 - (Math.floor(used / 2) % (RACK.n - 4));
    turn.position.set(at.x, RACK.base + i * RACK.gap + 0.006, at.z);
    turn.rotation.y = at.ry;
    lie.rotation.x = -Math.PI / 2;
    lie.position.x = ((used++ % 2) - 0.5) * 0.5;
    turn.add(lie);
    game.scene.add(turn);
    return lie;
  } };
  // Where each station was written (the first studio: 7 x 5.5 m, origin in the middle) and where it stands now.
  const desk = room.spot("desk"), coat = room.spot("coat"), dry = room.spot("darkRack"), film = room.spot("align"), bath = room.spot("soak");
  const zones = {
    desk: zone(game, move(desk.x - 0.02 + 3.2, TOP - 0.76, desk.z - 0.15), 0),
    coat: zone(game, move(coat.x, 0, coat.z, Math.PI, -2.2, -2.41), Math.PI),
    dry: zone(game, move(dry.x + 3.2, 0.05, dry.z + 1.65), 0),
    frame: zone(game, move(film.x, 0, film.z, -Math.PI / 2, 3.08, -0.5), -Math.PI / 2),
    wash: zone(game, move(bath.x - 0.31 - 0.74, 0, wz(0) + 2.75), 0),
  };
  game.scene.userData.zones = Object.fromEntries(Object.entries({ desk: [desk.x - 0.02 + 3.2, TOP - 0.76, desk.z - 0.15, 0, 0, 0], coat: [coat.x, 0, coat.z, Math.PI, -2.2, -2.41], frame: [film.x, 0, film.z, -Math.PI / 2, 3.08, -0.5], wash: [bath.x - 0.31 - 0.74, 0, wz(0) + 2.75, 0, 0, 0] }).map(([k, a]) => [k, move(a[0], a[1], a[2], a[3], a[4], a[5]).elements])); // for the test that plays it
  const paper = setupPaper(game, room, films, (sheet) => cy.take(sheet));
  const cy = setupCyanotype(game, films, pocket, rack, {
    zones, uv: true, lamp: room.uvLamp, sinkDepth: 0.1, ownPaper: true, hidePrinter: true,
    again: () => paper.again(),
    words: {
      "In the dark corner: coat paper for a cyanotype, or a screen for a screen print": "Tear a sheet of paper to size, then coat it in the darkroom",
      "Carry it to the drawers to dry": "Carry it to the dark rack to dry",
      "Let it dry in the dark: the flat drawers": "Let it dry on the rack in the darkroom",
      "Expose it at the window, under your film": "Expose it under the UV lamp, with your film",
      "Make another: fresh paper is on the coating table": "Make another: tear a new sheet of paper",
    },
  });
  /* screen print: coat in the darkroom, dry on the dark rack, expose on the UV unit, wash out at the sink, print on its own table */
  const em = room.spot("emulsion"), uv = room.spot("uv"), sink = room.spot("sink"), table = room.spot("silk");
  const silkZones = {
    stand: zone(game, move(em.x, 0, em.z, -Math.PI / 2, -1.5, -1.72), -Math.PI / 2),
    dry: zone(game, move(dry.x + 3.2, 0, dry.z + 1.65), 0),
    unit: zone(game, move(uv.x, 0, uv.z, Math.PI, 0.76, 1.05), Math.PI),
    wash: zone(game, move(sink.x + sink.w / 4 - 1.93, 0, wz(0) + 2.75), 0),
    press: zone(game, move(table.x - 1.2, 0, table.z - 1.05), 0),
  };
  Object.assign(game.scene.userData.zones, { stand: move(em.x, 0, em.z, -Math.PI / 2, -1.5, -1.72).elements, unit: move(uv.x, 0, uv.z, Math.PI, 0.76, 1.05).elements, washout: move(sink.x + sink.w / 4 - 1.93, 0, wz(0) + 2.75).elements, press: move(table.x - 1.2, 0, table.z - 1.05).elements });
  setupScreenPrint(game, films, pocket, rack, { zones: silkZones, words: {
    "Carry the screen to the drawers to dry": "Carry the screen to the dark rack to dry", "Dry the screen flat, in the dark drawers": "Dry the screen flat on the rack in the darkroom", "Expose the screen on the light table, over your film": "Expose the screen on the UV unit, over your film",
  } });
  /* the two monotypes take the same torn paper */
  const source: PaperSource = {
    has: () => !!cy.blank(),
    take: () => { const sheet = cy.blank(); if (!sheet) return null; const size = { w: sheet.w, h: sheet.h }; cy.release(); sheet.mesh.removeFromParent(); sheet.dispose(); paper.again(); return size; },
  };
  setupMonotype(game, room, "plexi", films.aspect, source, rack);
  setupMonotype(game, room, "gel", films.aspect, source, rack);
  game.setHud({ objective: "Print your film at the desk" });
  return cy;
}
