// Your hands on the tools you use: a gloved hand (glove.ts) and the forearm of your sleeve.
//
// How first-person games do this, and what is taken from them here:
//  - The arm is a model made to be a first-person arm (arms.ts): skinned to an upper-arm bone, a forearm bone, a hand
//    and jointed fingers, so it bends where an arm bends and keeps its length. When the hand must go farther the
//    shoulder leans after it, a hand's breadth or two and no more; what is still out of reach is not reached for.
//    Tried before this and thrown out: a tube from a fixed point (it stretched), a tube on two bones (it bent like
//    a hose), the body model's own sleeve (machine-rigged; its cut end showed in tatters).
//  - The shoulder hangs below the eyes, and the eyes stay with the body: looking closely is a narrowing of the view
//    (Game.view), so the arm keeps its true size.
//  - A handle is not held square across the hand but slanting through it, and the hand turns about the handle until
//    the wrist is as straight as it can be. Tools turn toward the arm that holds them (see the roller).
//  - A reach starts slowly and ends slowly (the minimum-jerk path of Flash and Hogan), rises a little on the way, and
//    the fingers close only as it arrives, the index first.
import * as THREE from "three";
import type { Game } from "../game";
import { buildArm, FORE, UPPER } from "./arms";
import type { Hold } from "./glove";

export interface Grip { obj: THREE.Object3D | (() => THREE.Object3D | null); on: () => boolean; at: [number, number, number]; dir: [number, number, number]; turn?: number; /** How it is held: a handle closed in the fist, a light tool between fingers and thumb, a sheet by its edge. */ hold?: Hold; /** held in the left hand */ left?: boolean }

/** A sleeve from one joint to the next: a tapered tube, laid between two points. */
export function sleeve(from: number, to: number, cloth: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(to, from, 1, 20, 1, true), cloth);
  m.frustumCulled = false;
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  return { mesh: m, lay: (a: THREE.Vector3, b: THREE.Vector3) => { d.copy(b).sub(a); const len = d.length(); m.scale.set(1, len, 1); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); } };
}
export const CLOTH = () => new THREE.MeshStandardMaterial({ color: "#efe8da", roughness: 1, side: THREE.DoubleSide });

/** Where an arm comes from when its hand is at `w`: a point below the lower edge of what is in view just now (so it
 *  follows a narrowed view too), to the arm's own side, nearer the eye than the hand is. This is how first-person
 *  games hang their arms: from the picture, so that the shoulder end is never in it. Tools turn toward this. */
export const armFrom = (game: Game, left: boolean, w: THREE.Vector3, to = new THREE.Vector3()) => {
  const cam = game.camera, deep = Math.max(0.3, -to.copy(w).applyMatrix4(cam.matrixWorldInverse).z - 0.2), tall = deep * Math.tan((cam.fov * Math.PI) / 360) * game.zoom; // below the picture as it is unzoomed: looking closer does not move the shoulder, and the sleeve now runs all the way to it
  return cam.localToWorld(to.set((left ? -0.6 : 0.6) * tall * cam.aspect, -tall - 0.12, -deep));
};

export async function loadHand(game: Game, grips: Grip[]) { arm(game, grips, false); arm(game, grips, true); }

function arm(game: Game, grips: Grip[], left: boolean) {
  const L1 = UPPER, L2 = FORE;
  const side = left ? -1 : 1, group = new THREE.Group(), glove = buildArm(left), seat = new THREE.Vector3(), handle = new THREE.Vector3(1, 0, 0);
  // The sleeve: a tube from above the elbow to the wrist, knitted, closer ribbed at the cuff.
  const RINGS = 28, AROUND = 14, tube = new THREE.BufferGeometry(), tubeAt = new Float32Array(RINGS * AROUND * 3), index: number[] = [];
  for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < AROUND; j++) { const a = i * AROUND + j, b = i * AROUND + (j + 1) % AROUND, c = a + AROUND, e = b + AROUND; index.push(a, c, b, b, c, e); }
  tube.setAttribute("position", new THREE.BufferAttribute(tubeAt, 3)); tube.setIndex(index);
  { const uv = new Float32Array(RINGS * AROUND * 2); for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) { uv[(i * AROUND + j) * 2] = j / AROUND; uv[(i * AROUND + j) * 2 + 1] = i / (RINGS - 1); } tube.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); }
  const knit = (() => { const c = document.createElement("canvas"); c.width = 8; c.height = 512; const x = c.getContext("2d")!; for (let y = 0; y < 512; y++) { const cuff = y > 200, v = 128 + (cuff ? 70 : 20) * Math.sin(y * (cuff ? 1.6 : 2.4)); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, y, 8, 1); } const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; })();
  const cloth = new THREE.MeshStandardMaterial({ color: "#efe8da", roughness: 1, bumpMap: knit, bumpScale: 1.4, side: THREE.DoubleSide });
  const sleeveMesh = new THREE.Mesh(tube, cloth), cap = new THREE.Mesh(new THREE.CircleGeometry(0.0295, 20), new THREE.MeshStandardMaterial({ color: "#0e0e10", roughness: 1, side: THREE.DoubleSide })); // the dark inside of the glove's open end
  sleeveMesh.frustumCulled = cap.frustumCulled = false;
  const curve = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map((i) => new THREE.Vector3(i, 0, 0)), false, "centripetal");
  // from above the elbow (widest, loose cloth) down the forearm to the cuff, which is narrow and stands a little proud
  const girth = (t: number) => 0.0285 + 0.0015 * Math.sin(t * Math.PI) + (t < 0.12 ? 0.0012 : 0); // a wrist, with the glove's rolled edge at its end
  const cp = new THREE.Vector3(), ct = new THREE.Vector3(), cn = new THREE.Vector3(1, 0, 0), cb = new THREE.Vector3();
  const drape = (pts: THREE.Vector3[]) => {
    pts.forEach((p, i) => curve.points[i].copy(p));
    curve.getTangent(0, ct); cn.set(0, 1, 0).addScaledVector(ct, -ct.y).normalize();
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1); curve.getPoint(t, cp); curve.getTangent(t, ct);
      cn.addScaledVector(ct, -cn.dot(ct)).normalize(); cb.crossVectors(ct, cn); // carried along the tube, so that it does not twist
      const rad = girth(t);
      for (let j = 0; j < AROUND; j++) { const a = j / AROUND * Math.PI * 2, k = (i * AROUND + j) * 3, c = Math.cos(a) * rad, s = Math.sin(a) * rad; tubeAt[k] = cp.x + cn.x * c + cb.x * s; tubeAt[k + 1] = cp.y + cn.y * c + cb.y * s; tubeAt[k + 2] = cp.z + cn.z * c + cb.z * s; }
    }
    tube.attributes.position.needsUpdate = true; tube.computeVertexNormals();
  };
  sleeveMesh.visible = cap.visible = false;
  group.add(sleeveMesh, cap, glove.group);
  group.visible = false;
  game.scene.add(group);
  let held: Hold | null = null;
  const take = (h: Hold) => { if (held !== h) { held = h; seat.copy(glove.hold(h)); handle.copy(glove.along(h)); } };
  take("fist");

  const W = new THREE.Vector3(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), a = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), d = new THREE.Vector3();
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), T = new THREE.Matrix4(), yAxis = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1);
  const S = new THREE.Vector3(), S0 = new THREE.Vector3(), E = new THREE.Vector3(), n = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const most = (L1 + L2) * 0.985, LEAN = 0.4;
  /** Shoulder and elbow for a wrist at `w`. The shoulder leans toward what is far; the elbow hangs below the line
   *  from shoulder to wrist, out to its side and a little back. Says whether the wrist can be reached at all. */
  const bones = (w: THREE.Vector3) => {
    game.camera.updateMatrixWorld(); armFrom(game, left, w, S0);
    d.copy(w).sub(S0); const far = d.length(); d.normalize();
    const lean = Math.min(LEAN, Math.max(0, far - most));
    S.copy(S0).addScaledVector(d, lean);
    const span = Math.min(most, far - lean), along = (L1 * L1 - L2 * L2 + span * span) / (2 * span), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    // the elbow drops toward the lower edge of the picture, out to its own side
    n.set(0.5 * side, -0.75, 0.3).applyQuaternion(game.camera.quaternion);
    void fwd; void right; void up;
    n.addScaledVector(d, -n.dot(d)).normalize();
    E.copy(S).addScaledVector(d, along).addScaledVector(n, out);
    return far - lean <= most + 0.01;
  };
  /** The hand on a handle: the handle runs through it the way this hold has it, and the hand is turned about the handle
   *  until the fingers go on from the forearm as nearly as they can. Of the two ways round, the palm comes down on it. */
  let way = 1;
  const grasp = (from: THREE.Vector3, out: THREE.Quaternion, sign: number) => {
    v1.copy(a).multiplyScalar(sign);
    q0.setFromUnitVectors(handle, v1);
    f.copy(p).sub(from).normalize();
    u.copy(yAxis).applyQuaternion(q0); // where the fingers point before the turn
    v2.copy(u).addScaledVector(v1, -u.dot(v1)); v3.copy(f).addScaledVector(v1, -f.dot(v1));
    const turn = v2.lengthSq() < 1e-5 || v3.lengthSq() < 1e-5 ? 0 : Math.atan2(v1.dot(d.crossVectors(v2, v3)), v2.dot(v3));
    out.setFromAxisAngle(v1, turn).multiply(q0);
    u.copy(yAxis).applyQuaternion(out); v2.copy(zAxis).applyQuaternion(out);
    return u.dot(f) + 0.45 * -v2.y; // a straight wrist, and the palm facing down
  };

  // The reach: how far along it the hand is (0 at rest, 1 on the tool), how long this one takes, and where rest is.
  let s = 0, goal = 0, took = 0.4, shown = false;
  const heldW = new THREE.Vector3(), heldQ = new THREE.Quaternion(), restW = new THREE.Vector3(), restQ = new THREE.Quaternion(), wrist = new THREE.Vector3(), above = new THREE.Vector3(), pre = new THREE.Vector3();
  const jerk = (k: number) => k * k * k * (10 - 15 * k + 6 * k * k); // slow away, slow home
  game.ticks.push((dt) => {
    const g = grips.find((x) => !!x.left === left && x.on()), obj = g ? (typeof g.obj === "function" ? g.obj() : g.obj) : null;
    let within = false;
    if (g && obj) {
      take(g.hold ?? "fist");
      obj.updateWorldMatrix(true, false);
      p.set(...g.at).applyMatrix4(obj.matrixWorld);
      a.set(...g.dir).transformDirection(obj.matrixWorld);
      bones(p);
      for (let pass = 0; pass < 3; pass++) { // the hand turns to suit the forearm, and the forearm comes from where the hand puts the wrist
        const here = grasp(E, q, way), other = grasp(E, q1, -way);
        if (other > here + 0.2) { way = -way; q.copy(q1); } else grasp(E, q, way);
        W.copy(seat).applyQuaternion(q).negate().add(p);
        within = bones(W);
      }
      if (g.turn) q.multiply(q1.setFromAxisAngle(handle, g.turn));
      if (within) { heldW.copy(W); heldQ.copy(q); }
      if (!within) { if (goal !== 0) { goal = 0; took = 0.35; } }
      else if (goal !== 1) { goal = 1; took = Math.min(0.7, Math.max(0.3, 0.25 + 0.9 * restW.distanceTo(heldW))); }
    } else if (goal !== 0) { goal = 0; took = 0.45; }
    // At rest the hand hangs just below the picture, on its own side, fingers forward.
    game.camera.updateMatrixWorld();
    { const cam = game.camera, tall = 0.45 * Math.tan((cam.fov * Math.PI) / 360); cam.localToWorld(restW.set(0.5 * side * tall * cam.aspect, -tall - 0.16, -0.45)); }
    v1.set(0, 0.5, -0.86).applyQuaternion(game.camera.quaternion); v2.set(-side, 0, 0).applyQuaternion(game.camera.quaternion); v3.crossVectors(v2, v1).normalize(); v2.crossVectors(v1, v3);
    restQ.setFromRotationMatrix(T.makeBasis(v2, v1, v3));
    if (goal === 0 && s === 0) { if (shown) { shown = group.visible = false; return true; } return false; }
    const before = s;
    s = goal > s ? Math.min(1, s + dt / took) : Math.max(0, s - dt / took);
    const k = jerk(s);
    wrist.copy(restW).lerp(heldW, k); wrist.y += 0.045 * Math.sin(Math.PI * k) * Math.min(1, restW.distanceTo(heldW) / 0.2); // it rises a little on the way
    q.copy(restQ).slerp(heldQ, k);
    glove.close(s < 0.62 ? -0.25 * Math.sin(Math.PI * s / 0.62) : (s - 0.62) / 0.38); // opening as it goes, closing as it arrives
    bones(wrist);
    glove.pose(S, E, wrist, q);
    // the sleeve: from past the shoulder, round the elbow, to the wrist, where it turns to meet the hand
    bones(wrist);
    // the cuff: a hand's breadth of sleeve behind the wrist, straight, pointing back along the forearm
    u.copy(yAxis).applyQuaternion(q); f.copy(wrist).sub(E).normalize();
    v1.copy(f).multiplyScalar(0.6).addScaledVector(u, 0.4).normalize();
    pre.copy(wrist).addScaledVector(v1, -0.03);
    drape([above.copy(pre).addScaledVector(v1, -0.045), v2.copy(pre).addScaledVector(v1, -0.03), v3.copy(pre).addScaledVector(v1, -0.015), pre, wrist]);
    cap.position.copy(above).addScaledVector(v1, 0.004); cap.quaternion.setFromUnitVectors(zAxis, v1);
    shown = group.visible = true;
    return s !== before;
  });
}
