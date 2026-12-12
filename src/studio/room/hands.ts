// Your right hand on the tool you are using: the forearm and hand of your own body, closed in a grip, put where the
// handle is. One grip serves every handle; the arm reaches it from where your shoulder is, bending at the elbow.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Game } from "../game";
import { HEIGHT } from "./avatar";
import { loadModel } from "./models";

export interface Grip { obj: THREE.Object3D | (() => THREE.Object3D | null); on: () => boolean; at: [number, number, number]; dir: [number, number, number]; turn?: number }

export async function loadHand(game: Game, grips: Grip[]) {
  const gltf = await loadModel("me-rigged");
  if (!gltf) return;
  const scene = clone(gltf.scene) as THREE.Group, holder = new THREE.Group();
  let body: THREE.SkinnedMesh | null = null;
  scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh; });
  if (!body) return;
  const mesh = body as THREE.SkinnedMesh, bones = mesh.skeleton.bones, bone = (n: string) => bones.find((b) => b.name.replace(/^mixamorig:?/, "") === n)!;
  mesh.computeBoundingBox();
  scene.updateMatrixWorld(true);
  const box = mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
  scene.scale.multiplyScalar(HEIGHT / (box.max.y - box.min.y));
  holder.add(scene);
  // only the forearm and the hand
  const mine = new Set(bones.map((b, i) => (/Right(Arm|ForeArm|Hand)/.test(b.name) ? i : -1)).filter((i) => i >= 0));
  const geo = mesh.geometry.clone(), si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index!, keep: number[] = [];
  const own = (v: number) => { let w = 0; for (let j = 0; j < 4; j++) if (mine.has(si.getComponent(v, j))) w += sw.getComponent(v, j); return w > 0.5; };
  for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every(own)) keep.push(...t); }
  geo.setIndex(keep);
  mesh.geometry = geo;
  const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
  mat.metalness = 0; mat.metalnessMap = null; mat.roughness = 0.9; mat.normalMap = null;
  mesh.material = mat;
  mesh.frustumCulled = false; mesh.castShadow = false;

  // close the fingers: each joint turns about the line across the knuckles
  holder.updateMatrixWorld(true);
  const pos = (n: string) => bone(n).getWorldPosition(new THREE.Vector3()), hand = bone("RightHand");
  const across = pos("RightHandPinky1").sub(pos("RightHandIndex1")).normalize(), along = pos("RightHandMiddle1").sub(pos("RightHand")).normalize();
  const palm = new THREE.Vector3().crossVectors(along, across).normalize(); // out of the palm or out of the back: settled by `curl`'s sign
  const pw = new THREE.Quaternion(), r = new THREE.Quaternion();
  const turn = (b: THREE.Bone, axis: THREE.Vector3, a: number) => { b.parent!.getWorldQuaternion(pw); r.setFromAxisAngle(axis, a); b.quaternion.premultiply(pw).premultiply(r).premultiply(pw.invert()); b.updateWorldMatrix(false, true); };
  const curl = Number(new URLSearchParams(location.search).get("curl") ?? -1);
  for (const f of ["Index", "Middle", "Ring", "Pinky"]) [1.0, 1.25, 0.9].forEach((a, j) => { const b = bone(`RightHand${f}${j + 1}`); if (b) turn(b, across, a * curl); });
  for (const [j, a] of [0.5, 0.5, 0.6].entries()) { const b = bone(`RightHandThumb${j + 1}`); if (b) turn(b, along, -a * curl); }
  holder.updateMatrixWorld(true);
  // the hand's own frame, in axes that mean something: across the palm, along the fingers, out of the palm
  const H0 = hand.matrixWorld.clone(), inv = H0.clone().invert(), s0 = new THREE.Vector3().setFromMatrixScale(H0);
  const frame0 = new THREE.Matrix4().makeBasis(across, along, palm), q0 = new THREE.Quaternion().setFromRotationMatrix(frame0).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(H0));
  const centre = pos("RightHandMiddle1").lerp(pos("RightHand"), 0.25).addScaledVector(palm, 0.02 * curl); // where a handle sits in the closed hand
  const off = centre.applyMatrix4(inv); // in the hand bone's own space
  holder.visible = false;
  game.scene.add(holder);
  const arm = bone("RightArm"), fore = bone("RightForeArm");
  const restQ = [arm, fore, hand].map((b) => b.quaternion.clone());
  const A0 = arm.getWorldPosition(new THREE.Vector3()), L1 = fore.getWorldPosition(new THREE.Vector3()).distanceTo(A0), L2 = hand.getWorldPosition(new THREE.Vector3()).distanceTo(fore.getWorldPosition(new THREE.Vector3()));
  void inv;

  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Zv = new THREE.Vector3(), p = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), a = new THREE.Vector3(), b2 = new THREE.Vector3();
  const T = new THREE.Matrix4(), q = new THREE.Quaternion(), tw = new THREE.Quaternion(), rot = new THREE.Quaternion();
  const tune = (new URLSearchParams(location.search).get("hand") ?? "0,0,0").split(",").map(Number), fix = new THREE.Quaternion().setFromEuler(new THREE.Euler(tune[0], tune[1], tune[2]));
  const palmSide = Number(new URLSearchParams(location.search).get("palm") ?? 1);
  /** Turns a bone so that the next joint lies toward `to`. */
  const aim = (b: THREE.Bone, next: THREE.Bone, to: THREE.Vector3) => {
    b.getWorldPosition(a); next.getWorldPosition(b2);
    rot.setFromUnitVectors(b2.sub(a).normalize(), d.copy(to).sub(a).normalize());
    b.parent!.getWorldQuaternion(pw);
    b.quaternion.premultiply(pw).premultiply(rot).premultiply(pw.invert());
    b.updateWorldMatrix(false, true);
  };
  game.ticks.push(() => {
    const g = grips.find((x) => x.on()), obj = g ? (typeof g.obj === "function" ? g.obj() : g.obj) : null;
    if (!g || !obj) { if (holder.visible) { holder.visible = false; return true; } return false; }
    obj.updateWorldMatrix(true, false);
    p.set(...g.at).applyMatrix4(obj.matrixWorld);
    X.set(...g.dir).transformDirection(obj.matrixWorld);
    // the shoulder: below and to the right of the eyes, a little behind them
    S.set(0.2, -0.24, 0.1).applyQuaternion(game.camera.quaternion).add(game.camera.position);
    // The handle lies across the palm, and the fingers point on from the forearm as far as the handle allows. The
    // forearm is not known until the arm is solved, so: guess, solve, and once more with what came out.
    Y.copy(p).sub(S).normalize();
    let reach = 0, far = false;
    const most = (L1 + L2) * 0.985;
    for (let pass = 0; pass < 3; pass++) {
      if (Math.abs(X.dot(Y)) > 0.92) Y.set(-0.5, -0.3, -0.8).applyQuaternion(game.camera.quaternion); // a handle that points along the arm is held from the side
      Y.addScaledVector(X, -X.dot(Y)).normalize();
      Zv.crossVectors(X, Y);
      if (pass === 0 && Zv.y * palmSide > 0) { X.negate(); Zv.negate(); } // of the two ways round a handle, the hand comes over it, not under
      q.setFromRotationMatrix(T.makeBasis(X, Y, Zv)).multiply(tw.setFromAxisAngle(new THREE.Vector3(1, 0, 0), g.turn ?? 0)).multiply(q0).multiply(fix);
      W.copy(off).multiply(s0).applyQuaternion(q).negate().add(p); // the wrist, with the hollow of the hand on the handle
      S.set(0.2, -0.24, 0.1).applyQuaternion(game.camera.quaternion).add(game.camera.position);
      reach = W.distanceTo(S);
      far = reach > most * 1.3;
      if (reach > most) { S.sub(W).setLength(most).add(W); reach = most; } // the shoulder leans in rather than the arm stretching
      d.copy(W).sub(S).normalize();
      const along1 = (L1 * L1 - L2 * L2 + reach * reach) / (2 * reach), out = Math.sqrt(Math.max(0, L1 * L1 - along1 * along1));
      n.set(0.75, -0.65, 0).applyQuaternion(game.camera.quaternion); // elbows hang down and out
      n.addScaledVector(d, -n.dot(d)).normalize();
      E.copy(S).addScaledVector(d, along1).addScaledVector(n, out);
      Y.copy(W).sub(E).normalize();
    }
    if (far) { if (holder.visible) { holder.visible = false; return true; } return false; } // out of arm's reach: better no hand than a rubber one
    [arm, fore, hand].forEach((x, i) => x.quaternion.copy(restQ[i]));
    holder.position.set(0, 0, 0); holder.updateMatrixWorld(true);
    holder.position.copy(S).sub(A0); holder.updateMatrixWorld(true);
    aim(arm, fore, E); aim(fore, hand, W);
    // the forearm turns with the hand, so the wrist does not have to
    hand.parent!.getWorldQuaternion(pw);
    rot.copy(q).multiply(tw.copy(pw).multiply(restQ[2]).invert()); // from how the hand would hang to how it must be
    d.copy(W).sub(E).normalize();
    const along2 = rot.x * d.x + rot.y * d.y + rot.z * d.z;
    rot.set(d.x * along2, d.y * along2, d.z * along2, rot.w).normalize(); // only the part of it that is a turn about the forearm
    tw.identity().slerp(rot, 0.75);
    fore.parent!.getWorldQuaternion(pw);
    fore.quaternion.premultiply(pw).premultiply(tw).premultiply(pw.invert());
    fore.updateWorldMatrix(false, true);
    hand.parent!.getWorldQuaternion(pw);
    hand.quaternion.copy(pw.invert()).multiply(q);
    hand.updateWorldMatrix(false, true);
    holder.visible = true;
    return false;
  });
}
