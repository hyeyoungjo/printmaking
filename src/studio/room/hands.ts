// Your right hand on the tool you are using: a gloved hand built joint by joint (glove.ts) on a sleeved arm that
// reaches from where your shoulder is, bending at the elbow. Hand and sleeve are made here rather than cut from the
// body's model: its fingers are one lump, and a sleeve cut from it tears open when the arm reaches far.
import * as THREE from "three";
import type { Game } from "../game";
import { buildGlove, type Hold } from "./glove";

export interface Grip { obj: THREE.Object3D | (() => THREE.Object3D | null); on: () => boolean; at: [number, number, number]; dir: [number, number, number]; turn?: number; /** How it is held: a handle closed in the fist, a light tool between fingers and thumb, a sheet by its edge. */ hold?: Hold; /** held in the left hand */ left?: boolean }

/** A sleeve from one joint to the next: a tapered tube, laid between two points each frame. */
export function sleeve(from: number, to: number, cloth: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(to, from, 1, 20, 1, true), cloth);
  m.frustumCulled = false;
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  return { mesh: m, lay: (a: THREE.Vector3, b: THREE.Vector3) => { d.copy(b).sub(a); const len = d.length(); m.scale.set(1, len, 1); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); } };
}
export const CLOTH = () => new THREE.MeshStandardMaterial({ color: "#f2efe9", roughness: 0.96, side: THREE.DoubleSide });

export async function loadHand(game: Game, grips: Grip[]) { arm(game, grips, false); arm(game, grips, true); }

function arm(game: Game, grips: Grip[], left: boolean) {
  const side = left ? -1 : 1;
  const L1 = 0.27, L2 = 0.235; // shoulder to elbow, elbow to wrist, of someone 1.65 m tall
  const arm = new THREE.Group(), glove = buildGlove(left), cloth = CLOTH(), seat = new THREE.Vector3();
  const upper = sleeve(0.058, 0.05, cloth), fore = sleeve(0.049, 0.036, cloth), elbow = new THREE.Mesh(new THREE.SphereGeometry(0.0495, 18, 12), cloth);
  const cuff = sleeve(0.037, 0.034, new THREE.MeshStandardMaterial({ color: "#e9e5dd", roughness: 1, side: THREE.DoubleSide })); // the ribbed end of the sleeve
  elbow.frustumCulled = false;
  arm.add(upper.mesh, fore.mesh, elbow, cuff.mesh, glove.group);
  arm.visible = false;
  game.scene.add(arm);
  let held: Hold | null = null;
  const take = (h: Hold) => { if (held !== h) { held = h; seat.copy(glove.hold(h)); } };
  take("fist");

  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Zv = new THREE.Vector3(), p = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), far = new THREE.Vector3(), c = new THREE.Vector3();
  const T = new THREE.Matrix4(), q = new THREE.Quaternion(), tw = new THREE.Quaternion(), axisX = new THREE.Vector3(1, 0, 0);
  const palmSide = Number(new URLSearchParams(location.search).get("palm") ?? 1);
  // The shoulder belongs to the body, not to the eyes: below them, to the right, and behind, whichever way they look.
  // (Hung from the view itself it swings out in front as soon as you look down at the table.)
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const shoulder = () => {
    game.camera.getWorldDirection(fwd); fwd.y = 0;
    if (fwd.lengthSq() < 0.01) fwd.set(0, 1, 0).applyQuaternion(game.camera.quaternion).setY(0); // looking straight down: the top of the view is ahead
    fwd.normalize(); right.crossVectors(fwd, up);
    S.copy(game.camera.position).addScaledVector(right, 0.19 * side).addScaledVector(up, -0.21).addScaledVector(fwd, -0.2);
  };
  const hide = () => { if (arm.visible) { arm.visible = false; return true; } return false; };
  game.ticks.push(() => {
    const g = grips.find((x) => !!x.left === left && x.on()), obj = g ? (typeof g.obj === "function" ? g.obj() : g.obj) : null;
    if (!g || !obj) return hide();
    take(g.hold ?? "fist");
    obj.updateWorldMatrix(true, false);
    p.set(...g.at).applyMatrix4(obj.matrixWorld);
    X.set(...g.dir).transformDirection(obj.matrixWorld);
    shoulder();
    // The handle lies across the palm, and the fingers point on from the forearm as far as the handle allows. The
    // forearm is not known until the arm is solved, so: guess, solve, and once more with what came out.
    Y.copy(p).sub(S).normalize();
    const most = (L1 + L2) * 0.985;
    let out = false;
    for (let pass = 0; pass < 3; pass++) {
      if (Math.abs(X.dot(Y)) > 0.92) Y.copy(right).multiplyScalar(-0.5 * side).addScaledVector(up, -0.3).addScaledVector(fwd, 0.8); // a handle that points along the arm is held from the side
      Y.addScaledVector(X, -X.dot(Y)).normalize();
      Zv.crossVectors(X, Y);
      if (pass === 0 && Zv.y * palmSide > 0) { X.negate(); Zv.negate(); } // of the two ways round a handle, the hand comes over it, not under
      q.setFromRotationMatrix(T.makeBasis(X, Y, Zv)).multiply(tw.setFromAxisAngle(axisX, g.turn ?? 0)); // the glove's axes: the handle, the fingers, out of the palm
      W.copy(seat).applyQuaternion(q).negate().add(p); // the wrist, with the handle seated in the hand
      shoulder();
      let reach = W.distanceTo(S);
      if (reach > most + 0.32) out = true; // farther than leaning will bring it: no hand rather than a rubber one
      if (reach > most) { S.sub(W).setLength(most).add(W); reach = most; } // the shoulder leans in rather than the arm stretching
      d.copy(W).sub(S).normalize();
      const along = (L1 * L1 - L2 * L2 + reach * reach) / (2 * reach), bend = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      n.copy(right).multiplyScalar(0.75 * side).addScaledVector(up, -0.65); // elbows hang down and out
      n.addScaledVector(d, -n.dot(d)).normalize();
      E.copy(S).addScaledVector(d, along).addScaledVector(n, bend);
      Y.copy(W).sub(E).normalize();
    }
    if (out) return hide();
    glove.group.position.copy(W); glove.group.quaternion.copy(q);
    far.copy(S).addScaledVector(d.copy(S).sub(E).normalize(), 0.3); // the upper sleeve runs on past the shoulder, out of sight
    upper.lay(far, E); fore.lay(E, c.copy(W).addScaledVector(d.copy(E).sub(W).normalize(), 0.012)); elbow.position.copy(E);
    cuff.lay(c.copy(W).addScaledVector(d, 0.04), far.copy(W).addScaledVector(d, 0.004));
    arm.visible = true;
    return false;
  });
}
