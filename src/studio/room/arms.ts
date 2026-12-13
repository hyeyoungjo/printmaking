// A first-person arm, as games have them: a model made for the purpose (public/studio/arms, CC0), one mesh skinned
// to an upper-arm bone, a forearm bone, a hand and jointed fingers. It bends at the elbow, the wrist and the knuckles
// and nowhere else. The hand wears the black glove and the arm the cream sleeve by colouring the one mesh in two.
// The hand's own axes are those of glove.ts: +y from the wrist along the fingers, +z out of the palm, +x the thumb's
// side of a right hand (for the left everything is mirrored, so +x is the little finger's side).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Hold } from "./glove";

const SIZE = 0.87; // the model is a large man's arm; this is a small woman's
export const UPPER = 0.2255, FORE = 0.235; // shoulder to elbow, elbow to wrist, at that size
const RAD = Math.PI / 180;
// How much more each joint bends than in the loose hand the model comes in: per finger (index to little), knuckle out.
const BEND: Record<Hold, { fingers: number[][]; thumb: number[]; seat: [number, number, number] | "pads"; along: [number, number, number] }> = {
  fist: { fingers: [[38, 58, 34], [44, 60, 36], [48, 60, 38], [50, 58, 40]], thumb: [14, 26, 34], seat: [0.004, 0.078, 0.036], along: [1, 0.36, 0] },
  light: { fingers: [[26, 34, 14], [30, 40, 20], [40, 48, 28], [44, 50, 30]], thumb: [10, 14, 18], seat: "pads", along: [1, 0.18, 0] },
  flat: { fingers: [[2, 0, 0], [4, 0, 0], [8, 2, 0], [12, 4, 0]], thumb: [6, 8, 10], seat: "pads", along: [1, 0, 0] },
};
let model: Promise<THREE.Group | null> | null = null;

export function buildArm(left: boolean) {
  const S = left ? "L" : "R", group = new THREE.Group(), seat = new THREE.Vector3(0, 0.078, 0.036), fade = { elbow: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3(0, 1, 0) } };
  let asked: Hold = "fist", shut = 1, apply: ((h: Hold, amount: number) => void) | null = null, put: ((s: THREE.Vector3, e: THREE.Vector3, w: THREE.Vector3, q: THREE.Quaternion) => void) | null = null, measure: ((h: Hold) => void) | null = null;
  model ??= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}studio/arms/arms.glb`).then((f) => f.scene, () => null);
  const ready = model.then((scene) => {
    if (!scene) return false;
    const root = clone(scene) as THREE.Group, holder = new THREE.Group();
    root.scale.setScalar(SIZE); holder.add(root); group.add(holder);
    let found: THREE.SkinnedMesh | null = null;
    root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) found = o as THREE.SkinnedMesh; });
    const mesh = found as unknown as THREE.SkinnedMesh, all = mesh.skeleton.bones, bone = (n: string) => all.find((b) => b.name === n)!;
    // one side only, the hand's triangles first (glove) and then the arm's (sleeve)
    const mine = (b: THREE.Bone) => new RegExp(`${S}(_end|control)?$`).test(b.name), ofHand = (b: THREE.Bone) => /^(hand|palm|f_|thumb)/.test(b.name);
    const geo = mesh.geometry.clone(), si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index!, hand: number[] = [], arm: number[] = [];
    const share = (v: number, test: (b: THREE.Bone) => boolean) => { let w = 0; for (let j = 0; j < 4; j++) if (test(all[si.getComponent(v, j)])) w += sw.getComponent(v, j); return w; };
    for (let i = 0; i < idx.count; i += 3) {
      const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      if (t.some((v) => share(v, mine) < 0.5)) continue;
      if (t.reduce((n, v) => n + share(v, ofHand), 0) / 3 > 0.5) hand.push(...t);
      else if (t.every((v) => share(v, (b) => ofHand(b) || /^(forearm|upper_arm)/.test(b.name)) > 0.55)) arm.push(...t); // forearm and upper arm; what hangs on the shoulder's bones is left out
    }
    // A baggy hoodie sleeve over the bare arm the model comes with: the skin of the arm is pushed outward to the
    // width of loose cloth, held in at the wrist by a ribbed cuff, bunched above the cuff where the slack gathers,
    // and creased in folds that run round it. Done once, on the model as it stands; the bones carry it from there.
    {
      holder.updateMatrixWorld(true);
      const wristAt = bone(`forearm${S}_end`).getWorldPosition(new THREE.Vector3()), elbowAt = bone(`forearm${S}`).getWorldPosition(new THREE.Vector3());
      const axis = elbowAt.clone().sub(wristAt), len = axis.length(); axis.normalize();
      const u = new THREE.Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize(), v = new THREE.Vector3().crossVectors(axis, u);
      // A skinned vertex is placed by its bones, not by the mesh's own place: where it stands now is asked of the
      // mesh, and a push in the room is turned back into the model's own measure through the matrix it was bound with.
      const pos = geo.attributes.position, nor = geo.attributes.normal, bound = new THREE.Matrix3().setFromMatrix4(mesh.bindMatrix), unbound = bound.clone().invert(), w0 = new THREE.Vector3(), push = new THREE.Vector3();
      const p = new THREE.Vector3(), n = new THREE.Vector3(), seenV = new Set(hand), smooth = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      for (const i of new Set(arm)) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld); n.fromBufferAttribute(nor, i).applyMatrix3(bound).normalize(); w0.fromBufferAttribute(pos, i);
        const t = p.clone().sub(wristAt).dot(axis) / len, around = Math.atan2(p.clone().sub(wristAt).dot(v), p.clone().sub(wristAt).dot(u));
        const cuff = 0.004 + 0.0012 * Math.sin(around * 26); // ribbing
        const loose = 0.019 + 0.011 * Math.exp(-Math.pow((t - 0.24) / 0.1, 2)) // the slack gathered above the cuff
          + 0.0055 * Math.sin(t * 34 + 2.2 * Math.sin(around * 2 + 1)) + 0.003 * Math.sin(t * 71 + around * 3) // folds round the arm, never quite rings
          + 0.006 * Math.max(0, -n.y) * smooth(0.2, 0.6, t); // and it hangs a little where it faces down
        let out = cuff + (loose - cuff) * smooth(0.1, 0.17, t);
        if (seenV.has(i)) out *= 0.3; // where sleeve meets glove it lies close
        push.copy(n).multiplyScalar(out / SIZE).applyMatrix3(unbound); w0.add(push);
        pos.setXYZ(i, w0.x, w0.y, w0.z);
      }
      pos.needsUpdate = true;
    }
    geo.setIndex([...hand, ...arm]); geo.computeVertexNormals();
    { // corners that stand in the same place (the model is split along its seams) share one normal, or cloth shows facets
      const pos = geo.attributes.position, nor = geo.attributes.normal, sum = new Map<string, number[]>(), key = (i: number) => `${Math.round(pos.getX(i) * 2e3)},${Math.round(pos.getY(i) * 2e3)},${Math.round(pos.getZ(i) * 2e3)}`;
      for (let i = 0; i < pos.count; i++) { const k = key(i), a = sum.get(k) ?? sum.set(k, [0, 0, 0]).get(k)!; a[0] += nor.getX(i); a[1] += nor.getY(i); a[2] += nor.getZ(i); }
      for (let i = 0; i < pos.count; i++) { const a = sum.get(key(i))!, l = Math.hypot(a[0], a[1], a[2]) || 1; nor.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
    }
    geo.clearGroups(); geo.addGroup(0, hand.length, 0); geo.addGroup(hand.length, arm.length, 1);
    const glove = new THREE.MeshPhysicalMaterial({ color: "#222326", roughness: 0.58, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color("#6a6c72") });
    const sleeve = new THREE.MeshStandardMaterial({ color: "#efe8da", roughness: 1, transparent: true, alphaTest: 0.02 });
    // The model ends in the middle of the upper arm, and a cut end is not a thing to show: a hand's breadth above the
    // elbow the sleeve thins away to nothing. The arm is hung so that this is below the picture's edge (hands.ts).
    sleeve.customProgramCacheKey = () => `arm-${S}`;
    sleeve.onBeforeCompile = (sh) => {
      sh.uniforms.armElbow = fade.elbow; sh.uniforms.armUp = fade.up;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vArmW;").replace("#include <project_vertex>", "#include <project_vertex>\n  vArmW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vArmW; uniform vec3 armElbow; uniform vec3 armUp;").replace("#include <alphatest_fragment>", "diffuseColor.a *= 1.0 - smoothstep(0.05, 0.13, dot(vArmW - armElbow, armUp));\n#include <alphatest_fragment>");
    };
    mesh.geometry = geo; mesh.material = [glove, sleeve]; mesh.frustumCulled = false; mesh.castShadow = false;

    holder.updateMatrixWorld(true);
    const at = (n: string) => bone(n).getWorldPosition(new THREE.Vector3()), quat = (b: THREE.Object3D) => b.getWorldQuaternion(new THREE.Quaternion());
    const upper = bone(`upper_arm${S}`), fore = bone(`forearm${S}`), foreEnd = bone(`forearm${S}_end`), ctrl = bone(`hand${S}control`), palm = bone(`hand${S}`);
    const names = ["index", "middle", "ring", "pinky"].map((f) => [1, 2, 3].map((j) => bone(`f_${f}0${j}${S}`))), thumb = [1, 2, 3].map((j) => bone(`thumb0${j}${S}`));
    const rest = new Map<THREE.Bone, THREE.Quaternion>([upper, fore, ctrl, ...names.flat(), ...thumb].map((b) => [b, b.quaternion.clone()]));
    const ctrlRest = { p: ctrl.position.clone(), q: ctrl.quaternion.clone(), s: ctrl.scale.clone() };
    const shoulder0 = at(`upper_arm${S}`);
    // the hand's own axes, as it comes
    const o = at(`hand${S}`), y = at(`f_middle01${S}`).sub(o).normalize(), x = left ? at(`f_pinky01${S}`).sub(at(`f_index01${S}`)) : at(`f_index01${S}`).sub(at(`f_pinky01${S}`));
    x.addScaledVector(y, -x.dot(y)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y), frame0 = new THREE.Matrix4().makeBasis(x, y, z), Qf0 = new THREE.Quaternion().setFromRotationMatrix(frame0), Qb0 = quat(palm);
    const toFrame = new THREE.Matrix4().copy(frame0).setPosition(o).invert();
    const handOnFore = quat(bone(`forearm${S}`)).invert().multiply(Qb0); // how the hand sits on the forearm when nothing is turned
    // each finger joint bends about the line across the knuckles, toward the palm; the thumb toward the first finger
    const local = (b: THREE.Bone, axis: THREE.Vector3) => axis.clone().applyQuaternion(quat(b).invert()).normalize();
    const fingerAxes = names.map((f) => f.map((b, j) => local(b, new THREE.Vector3().crossVectors((j < 2 ? f[j + 1].getWorldPosition(new THREE.Vector3()) : at(b.name + "_end")).sub(b.getWorldPosition(new THREE.Vector3())).normalize(), z).normalize())));
    const toIndex = at(`f_index01${S}`).sub(at(`thumb02${S}`)).normalize();
    const thumbAxes = thumb.map((b, j) => local(b, new THREE.Vector3().crossVectors((j < 2 ? thumb[j + 1].getWorldPosition(new THREE.Vector3()) : at(b.name + "_end")).sub(b.getWorldPosition(new THREE.Vector3())).normalize(), toIndex).normalize()));
    const turn = new THREE.Quaternion();
    apply = (h, amount) => {
      const p = BEND[h];
      names.forEach((f, k) => f.forEach((b, j) => { const part = Math.max(-0.3, Math.min(1, amount * 1.25 - k * 0.08)); b.quaternion.copy(rest.get(b)!).multiply(turn.setFromAxisAngle(fingerAxes[k][j], p.fingers[k][j] * part * RAD)); })); // the index closes first
      thumb.forEach((b, j) => b.quaternion.copy(rest.get(b)!).multiply(turn.setFromAxisAngle(thumbAxes[j], p.thumb[j] * Math.max(-0.2, amount) * RAD)));
    };
    measure = (h) => { // where the handle sits in this hold, in the hand's axes
      const p = BEND[h];
      if (p.seat !== "pads") { seat.set(...p.seat); if (left) seat.x *= -1; return; }
      holder.position.set(0, 0, 0); upper.quaternion.copy(rest.get(upper)!); fore.quaternion.copy(rest.get(fore)!);
      ctrl.position.copy(ctrlRest.p); ctrl.quaternion.copy(ctrlRest.q); ctrl.scale.copy(ctrlRest.s);
      apply!(h, 1); holder.updateMatrixWorld(true);
      const pads = at(`f_index03${S}_end`).lerp(at(`f_middle03${S}_end`), 0.5), tip = at(`thumb03${S}_end`);
      seat.copy(pads.lerp(tip, 0.45).applyMatrix4(toFrame));
    };
    const pw = new THREE.Quaternion(), r = new THREE.Quaternion(), qHand = new THREE.Quaternion(), a = new THREE.Vector3(), b2 = new THREE.Vector3(), d = new THREE.Vector3(), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), ws = new THREE.Vector3();
    const aim = (b: THREE.Bone, next: THREE.Bone, to: THREE.Vector3) => {
      b.getWorldPosition(a); next.getWorldPosition(b2);
      r.setFromUnitVectors(b2.sub(a).normalize(), d.copy(to).sub(a).normalize());
      b.parent!.getWorldQuaternion(pw);
      b.quaternion.premultiply(pw).premultiply(r).premultiply(pw.invert());
      b.updateWorldMatrix(false, true);
    };
    put = (s, e, w, q) => {
      upper.quaternion.copy(rest.get(upper)!); fore.quaternion.copy(rest.get(fore)!);
      holder.position.set(0, 0, 0); holder.updateMatrixWorld(true);
      holder.position.copy(s).sub(shoulder0); holder.updateMatrixWorld(true);
      aim(upper, fore, e); aim(fore, foreEnd, w);
      // the hand bone where the wrist is, turned so that the hand's own axes are the ones asked for
      palm.getWorldScale(ws);
      qHand.copy(q).multiply(turn.copy(Qf0).invert()).multiply(Qb0);
      // A forearm turns with its hand (the two bones in it cross over). Without that the skin between them is wrung
      // flat like a sweet wrapper: so the forearm bone takes the hand's turn about its own length.
      fore.getWorldQuaternion(r).multiply(handOnFore); r.invert().premultiply(qHand); // from where the hand would be to where it is
      d.copy(w).sub(e).normalize(); const along = r.x * d.x + r.y * d.y + r.z * d.z;
      turn.set(d.x * along, d.y * along, d.z * along, r.w).normalize();
      fore.parent!.getWorldQuaternion(pw);
      fore.quaternion.premultiply(pw).premultiply(turn).premultiply(pw.invert()); fore.updateWorldMatrix(false, true);
      M.compose(w, qHand, ws).multiply(d.set(0, 0, 0) && new THREE.Matrix4().copy(palm.matrix).invert());
      M.premultiply(new THREE.Matrix4().copy(ctrl.parent!.matrixWorld).invert()).decompose(ctrl.position, ctrl.quaternion, ctrl.scale);
      void one;
      holder.updateMatrixWorld(true);
      fade.elbow.value.copy(e); fade.up.value.copy(s).sub(e).normalize();
    };
    measure(asked); apply(asked, shut);
    return true;
  });
  return {
    group, ready,
    /** Closes the hand in one of its holds; gives where the handle then sits, in the hand's own axes. */
    hold: (h: Hold) => { asked = h; measure?.(h); apply?.(h, shut); return seat.clone(); },
    /** How far the hand has closed on what it holds: 0 is loose, 1 the full hold, below 0 opened wider. */
    close: (amount: number) => { const v = Math.round(amount * 60) / 60; if (v !== shut) { shut = v; apply?.(asked, v); } },
    /** The way a handle runs through the hand in this hold. */
    along: (h: Hold) => new THREE.Vector3(...BEND[h].along).multiply(new THREE.Vector3(left ? -1 : 1, 1, 1)).normalize(),
    /** Puts the arm: shoulder, elbow, wrist, and which way the hand is turned. */
    pose: (s: THREE.Vector3, e: THREE.Vector3, w: THREE.Vector3, q: THREE.Quaternion) => put?.(s, e, w, q),
  };
}
