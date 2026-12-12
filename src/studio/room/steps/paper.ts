// Paper is made, not given: a full sheet comes out of the flat drawer and is torn to size against a steel ruler,
// twice. The torn edges stay on the print.
import * as THREE from "three";
import { hiss, sfx } from "../../audio";
import type { Films } from "../../film";
import type { Game, Station } from "../../game";
import { DECKLE_GLSL, Sheet } from "../../sheet";
import { canvasTexture } from "../../textures";
import { TOP } from "../furniture";
import type { Room } from "../room";

const FULL = { w: 0.76, d: 0.56 }; // 22 x 30 inches, as printmaking paper is sold
const ease = (k: number) => k * k * (3 - 2 * k);

/** Plain paper with torn edges all round. */
function paper(w: number, d: number) {
  const m = new THREE.MeshStandardMaterial({ color: "#f4f1e6", roughness: 0.95, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${DECKLE_GLSL}`)
      .replace("#include <map_fragment>", `if (deckle(vUv, vec2(${w.toFixed(4)}, ${d.toFixed(4)})) < 0.0) discard;`);
  };
  m.defines = { USE_UV: "" };
  m.customProgramCacheKey = () => `paper${w.toFixed(3)}x${d.toFixed(3)}`;
  return m;
}
/** A piece that is being torn off: hinged along its own x axis, lying toward +z, coming up from x = 0 as the tear runs. */
class Flap {
  mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  private w: number;
  private d: number;
  constructor(w: number, d: number) {
    this.w = w; this.d = d;
    const g = new THREE.PlaneGeometry(w, d, 48, 5);
    this.pos = g.attributes.position as THREE.BufferAttribute;
    this.mesh = new THREE.Mesh(g, paper(w, d));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.tear(0);
  }
  tear(t: number) {
    const { w, d } = this, uv = this.mesh.geometry.attributes.uv;
    for (let i = 0; i < this.pos.count; i++) {
      const x = uv.getX(i) * w, z = (1 - uv.getY(i)) * d, k = Math.min(1, Math.max(0, (t * (w + 0.22) - x) / 0.22)), a = ease(k) * 0.62;
      this.pos.setXYZ(i, x, Math.sin(a) * z + 0.0006, Math.cos(a) * z + ease(k) * 0.012);
    }
    this.pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export function setupPaper(game: Game, room: Room, films: Films, onTake: (sheet: Sheet) => void, putBack: { can: () => boolean; do: () => void }) {
  const at = room.spot("paper"), G = new THREE.Group();
  G.position.set(at.x, TOP + 0.001, at.z);
  G.rotation.y = at.ry;
  game.scene.add(G);
  const steel = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.9, map: canvasTexture(1024, 48, (c, w, h) => {
    c.fillStyle = "#e4e6e8"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#33373a";
    for (let i = 0; i <= 80; i++) c.fillRect(Math.round(i * w / 80), 0, i % 10 ? 1 : 2, i % 10 ? (i % 5 ? 9 : 14) : 20);
  }) });
  const ruler = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.003, 0.04), steel);
  ruler.castShadow = true;
  ruler.position.set(0, 0.004, -FULL.d / 2 - 0.07); // waiting at the back of the counter
  G.add(ruler);
  const aim = new THREE.Mesh(new THREE.BoxGeometry(at.w - 0.3, 0.06, at.d), new THREE.MeshBasicMaterial());
  aim.visible = false;
  aim.position.y = 0.03;
  G.add(aim);

  const q = { step: 0 as 0 | 1 | 2 | 3, t: 0, sheet: null as Sheet | null, rest: null as THREE.Mesh | null, flap: null as Flap | null, tearing: false };
  const piece = { w: 0, h: 0 };
  game.scene.userData.paper = piece; // for the test that plays this step
  const done = { sheet: null as Sheet | null }; // what the next step picks up
  const drawerAt = new THREE.Vector3(at.x + 0.36, TOP - 0.1, at.z);
  const say = (hint: string | null, actions: { id: string; label: string }[] = []) => game.setHud({ hint, actions });

  /** Where a tear runs, in the counter's own frame: from `a` to `b`. */
  const line = () => {
    const z0 = FULL.d / 2 - piece.h, x0 = -FULL.w / 2 + piece.w;
    return q.step === 1 ? { a: new THREE.Vector3(-FULL.w / 2, 0, z0), b: new THREE.Vector3(FULL.w / 2, 0, z0) } : { a: new THREE.Vector3(x0, 0, FULL.d / 2 + 0.015), b: new THREE.Vector3(x0, 0, z0 + 0.015) };
  };
  const begin = () => {
    const sheet = new Sheet(game.renderer, films.aspect, true);
    piece.w = sheet.w; piece.h = sheet.h;
    q.sheet = sheet;
    const z0 = FULL.d / 2 - piece.h, drawer = room.movers.nearest("drawer", drawerAt);
    // the full sheet, as two parts that are still one: what stays under the ruler, and the strip that will come away
    const rest = new THREE.Mesh(new THREE.PlaneGeometry(FULL.w, FULL.d - piece.h), paper(FULL.w, FULL.d - piece.h));
    rest.rotation.x = -Math.PI / 2; rest.position.set(0, 0, z0 - (FULL.d - piece.h) / 2); rest.receiveShadow = true;
    const flap = new Flap(FULL.w, piece.h);
    flap.mesh.position.set(-FULL.w / 2, 0, z0);
    const whole = new THREE.Group();
    whole.add(rest, flap.mesh);
    G.add(whole);
    q.rest = rest; q.flap = flap;
    // out of the drawer and up onto the counter
    room.movers.slide(drawer, 1, game);
    sfx.paper();
    game.tween(1.1, (k) => { const e = ease(k); whole.position.set(0, -0.12 * (1 - e) + Math.sin(k * Math.PI) * 0.1, 0.62 * (1 - e)); }, () => {
      room.movers.slide(drawer, 0, game);
      game.tween(0.5, (k) => { ruler.position.set(0, 0.004 + Math.sin(k * Math.PI) * 0.05, THREE.MathUtils.lerp(-FULL.d / 2 - 0.07, z0 - 0.021, ease(k))); }, () => { sfx.set(); q.step = 1; q.t = 0; say("Hold the ruler and tear along it, left to right."); game.setHud({ gesture: "swish" }); });
    });
  };
  const second = () => {
    const z0 = FULL.d / 2 - piece.h, x0 = -FULL.w / 2 + piece.w, sheet = q.sheet!;
    // the strip is now the piece that is kept and the rest of the strip, pulled a finger's width toward you
    G.remove(q.flap!.mesh.parent!.remove(q.flap!.mesh) && q.flap!.mesh);
    const flat = new THREE.Group();
    flat.rotation.x = -Math.PI / 2;
    flat.position.set(x0 - piece.w / 2, 0.0006, z0 + piece.h / 2 + 0.015);
    flat.add(sheet.mesh);
    G.add(flat);
    const flap = new Flap(piece.h, FULL.w - piece.w);
    flap.mesh.rotation.y = Math.PI / 2;
    flap.mesh.position.set(x0, 0, FULL.d / 2 + 0.015);
    G.add(flap.mesh);
    q.flap = flap;
    const rest = q.rest!, from = rest.position.clone();
    game.tween(0.9, (k) => { rest.position.set(from.x, from.y - 0.12 * ease(k) + Math.sin(k * Math.PI) * 0.08, from.z + 0.75 * ease(k)); rest.visible = k < 0.97; }); // the rest goes back in the drawer
    const r0 = ruler.position.clone();
    game.tween(0.7, (k) => { const e = ease(k); ruler.position.set(THREE.MathUtils.lerp(r0.x, x0 - 0.021, e), 0.004 + Math.sin(k * Math.PI) * 0.06, THREE.MathUtils.lerp(r0.z, FULL.d / 2 - 0.33, e)); ruler.rotation.y = e * Math.PI / 2; }, () => { sfx.set(); q.step = 2; q.t = 0; say("Once more, away from you."); });
  };
  const finish = () => {
    const flap = q.flap!.mesh, from = flap.position.clone();
    game.tween(0.8, (k) => { flap.position.set(from.x + 0.3 * ease(k), from.y + Math.sin(k * Math.PI) * 0.06, from.z); flap.visible = k < 0.97; });
    const r0 = ruler.position.clone();
    game.tween(0.6, (k) => { const e = ease(k); ruler.position.set(THREE.MathUtils.lerp(r0.x, 0, e), 0.004 + Math.sin(k * Math.PI) * 0.05, THREE.MathUtils.lerp(r0.z, -FULL.d / 2 - 0.07, e)); ruler.rotation.y = (1 - e) * Math.PI / 2; });
    q.step = 3;
    say("Your paper, with its torn edge.", [{ id: "take", label: "Take the paper" }]);
    game.setHud({ gesture: null });
  };

  const hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + 0.001));
  const station: Station = {
    name: "paper", width: 0.95,
    eye: new THREE.Vector3(0, 0.62, 0.62).applyEuler(G.rotation).add(G.position), look: new THREE.Vector3(0, 0, 0.02).applyEuler(G.rotation).add(G.position),
    enter: () => { game.feet(G.position.x + Math.sin(G.rotation.y) * 0.95, G.position.z + Math.cos(G.rotation.y) * 0.95, G.rotation.y); if (q.step === 0 && !q.sheet) begin(); },
    leave: () => { hiss("tear", 0); q.tearing = false; },
    pointer: (type, ray) => {
      if (q.step !== 1 && q.step !== 2) return;
      if (type === "up") { q.tearing = false; hiss("tear", 0); return; }
      if (!ray.intersectPlane(plane, hit)) return;
      const p = G.worldToLocal(hit.clone()), { a, b } = line(), ab = b.clone().sub(a), len = ab.length(), along = p.clone().sub(a).dot(ab) / len / len, off = p.clone().sub(a).addScaledVector(ab, -along).length();
      if (type === "down") { q.tearing = off < 0.12 && Math.abs(along - q.t) < 0.3; return q.tearing; }
      if (!q.tearing) return;
      if (along > q.t && off < 0.2) {
        hiss("tear", Math.min(0.09, (along - q.t) * 2.5 + 0.02), 3400, 0.6);
        q.t = Math.min(1, along);
        q.flap!.tear(q.t);
        game.setHud({ gesture: null });
        if (q.t > 0.97) { q.tearing = false; hiss("tear", 0); q.flap!.tear(1); sfx.paper(); if (q.step === 1) second(); else finish(); }
      } else hiss("tear", 0);
      game.wake();
    },
    action: (id) => {
      if (id !== "take" || q.step !== 3) return;
      const sheet = q.sheet!;
      q.step = 0; q.sheet = null;
      done.sheet = sheet;
      sfx.paper();
      game.carry(sheet.mesh);
      onTake(sheet);
      game.setHud({ objective: "Take the paper where it is needed: the darkroom, the plexiglass or the gel plate" });
      game.stepBack();
    },
  };
  game.add({ obj: aim, reach: 2.4, label: () => (done.sheet && putBack.can() ? "Put the paper back in the drawer" : null), use: () => { sfx.paper(); putBack.do(); } });
  game.stand(aim, station, () => (done.sheet ? null : q.sheet ? "Go on tearing the paper" : "Take a sheet of paper"));
  return { done, station, again: () => { done.sheet = null; } };
}
