// Your hands on the tools you use: a gloved hand (glove.ts) and the forearm of your sleeve.
//
// How first-person games do this, and what is taken from them here:
//  - The arm is hung from the view, as the arms of every first-person game are: it comes in from a point below the
//    lower edge of the picture, to one side, and runs to the hand. Only the forearm is ever seen; the elbow stays out
//    of the picture, and nobody misses the rest. (Hung from where the body stands, the elbow came into view whenever
//    the eyes were near the table.)
//  - A handle is not held square across the hand but slanting through it, and the hand turns about the handle until
//    the wrist is as straight as it can be. Tools turn toward the arm that holds them (see the roller).
//  - A reach starts slowly and ends slowly (the minimum-jerk path of Flash and Hogan), rises a little on the way, and
//    the fingers close only as it arrives, the index first.
import * as THREE from "three";
import type { Game } from "../game";
import { buildGlove, type Hold } from "./glove";

export interface Grip { obj: THREE.Object3D | (() => THREE.Object3D | null); on: () => boolean; at: [number, number, number]; dir: [number, number, number]; turn?: number; /** How it is held: a handle closed in the fist, a light tool between fingers and thumb, a sheet by its edge. */ hold?: Hold; /** held in the left hand */ left?: boolean }

/** A sleeve from one joint to the next: a tapered tube, laid between two points. */
export function sleeve(from: number, to: number, cloth: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(to, from, 1, 20, 1, true), cloth);
  m.frustumCulled = false;
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  return { mesh: m, lay: (a: THREE.Vector3, b: THREE.Vector3) => { d.copy(b).sub(a); const len = d.length(); m.scale.set(1, len, 1); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()); } };
}
export const CLOTH = () => new THREE.MeshStandardMaterial({ color: "#efe8da", roughness: 1, side: THREE.DoubleSide });

/** Where an arm comes into the picture from: below its lower edge, to its own side. Tools turn toward this. */
export const armFrom = (game: Game, left: boolean, to = new THREE.Vector3()) => game.camera.localToWorld(to.set(left ? -0.26 : 0.26, -0.44, -0.42));

export async function loadHand(game: Game, grips: Grip[]) { arm(game, grips, false); arm(game, grips, true); }

function arm(game: Game, grips: Grip[], left: boolean) {
  const side = left ? -1 : 1, group = new THREE.Group(), glove = buildGlove(left), seat = new THREE.Vector3(), handle = new THREE.Vector3(1, 0, 0);
  // The sleeve: a tube from above the elbow to the wrist, knitted, closer ribbed at the cuff.
  const RINGS = 22, AROUND = 14, tube = new THREE.BufferGeometry(), tubeAt = new Float32Array(RINGS * AROUND * 3), index: number[] = [];
  for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < AROUND; j++) { const a = i * AROUND + j, b = i * AROUND + (j + 1) % AROUND, c = a + AROUND, e = b + AROUND; index.push(a, c, b, b, c, e); }
  tube.setAttribute("position", new THREE.BufferAttribute(tubeAt, 3)); tube.setIndex(index);
  { const uv = new Float32Array(RINGS * AROUND * 2); for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) { uv[(i * AROUND + j) * 2] = j / AROUND; uv[(i * AROUND + j) * 2 + 1] = i / (RINGS - 1); } tube.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); }
  const knit = (() => { const c = document.createElement("canvas"); c.width = 8; c.height = 512; const x = c.getContext("2d")!; for (let y = 0; y < 512; y++) { const cuff = y > 462, v = 128 + (cuff ? 70 : 20) * Math.sin(y * (cuff ? 1.6 : 2.4)); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, y, 8, 1); } const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; })();
  const cloth = new THREE.MeshStandardMaterial({ color: "#efe8da", roughness: 1, side: THREE.DoubleSide, bumpMap: knit, bumpScale: 1.4 });
  const sleeveMesh = new THREE.Mesh(tube, cloth), cap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), cloth);
  sleeveMesh.frustumCulled = cap.frustumCulled = false;
  const curve = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map((i) => new THREE.Vector3(i, 0, 0)), false, "centripetal");
  // from above the elbow (widest, loose cloth) down the forearm to the cuff, which is narrow and stands a little proud
  const girth = (t: number) => (t < 0.45 ? 0.05 : t < 0.9 ? 0.05 - 0.013 * ((t - 0.45) / 0.45) : 0.037 + 0.0025 * Math.sin((t - 0.9) / 0.1 * Math.PI)) * (1 + 0.03 * Math.sin(t * 47) * (t > 0.3 && t < 0.88 ? 1 : 0));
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
  cap.visible = false;
  group.add(sleeveMesh, cap, glove.group);
  group.visible = false;
  game.scene.add(group);
  let held: Hold | null = null;
  const take = (h: Hold) => { if (held !== h) { held = h; seat.copy(glove.hold(h)); handle.copy(glove.along(h)); } };
  take("fist");

  const W = new THREE.Vector3(), q = new THREE.Quaternion();
  const p = new THREE.Vector3(), a = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), d = new THREE.Vector3();
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), T = new THREE.Matrix4(), yAxis = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1);
  const A = new THREE.Vector3(), camDown = new THREE.Vector3();
  const from = () => { armFrom(game, left, A); camDown.set(0, -1, 0).applyQuaternion(game.camera.quaternion); };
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
  const heldW = new THREE.Vector3(), heldQ = new THREE.Quaternion(), restW = new THREE.Vector3(), restQ = new THREE.Quaternion(), wrist = new THREE.Vector3(), mid = new THREE.Vector3(), above = new THREE.Vector3(), pre = new THREE.Vector3();
  const jerk = (k: number) => k * k * k * (10 - 15 * k + 6 * k * k); // slow away, slow home
  game.ticks.push((dt) => {
    const g = grips.find((x) => !!x.left === left && x.on()), obj = g ? (typeof g.obj === "function" ? g.obj() : g.obj) : null;
    from();
    if (g && obj) {
      take(g.hold ?? "fist");
      obj.updateWorldMatrix(true, false);
      p.set(...g.at).applyMatrix4(obj.matrixWorld);
      a.set(...g.dir).transformDirection(obj.matrixWorld);
      const here = grasp(A, q, way), other = grasp(A, q1, -way);
      if (other > here + 0.2) { way = -way; q.copy(q1); } else grasp(A, q, way);
      if (g.turn) q.multiply(q1.setFromAxisAngle(handle, g.turn));
      W.copy(seat).applyQuaternion(q).negate().add(p);
      // What is too far off to be reached without the arm stretching like rubber is not reached for.
      const within = W.distanceTo(A) < 0.98;
      if (within) { heldW.copy(W); heldQ.copy(q); }
      if (!within) { if (goal !== 0) { goal = 0; took = 0.35; } }
      else if (goal !== 1) { goal = 1; took = Math.min(0.7, Math.max(0.3, 0.25 + 0.9 * restW.distanceTo(heldW))); }
    } else if (goal !== 0) { goal = 0; took = 0.45; }
    // At rest the hand hangs just out of the picture, below where its arm comes in, fingers forward.
    game.camera.localToWorld(restW.set(0.3 * side, -0.62, -0.5));
    v1.set(0, 0.55, -0.83).applyQuaternion(game.camera.quaternion); v2.set(-side, 0, 0).applyQuaternion(game.camera.quaternion); v3.crossVectors(v2, v1).normalize(); v2.crossVectors(v1, v3);
    restQ.setFromRotationMatrix(T.makeBasis(v2, v1, v3));
    if (goal === 0 && s === 0) { if (shown) { shown = group.visible = false; return true; } return false; }
    const before = s;
    s = goal > s ? Math.min(1, s + dt / took) : Math.max(0, s - dt / took);
    const k = jerk(s);
    wrist.copy(restW).lerp(heldW, k); wrist.y += 0.045 * Math.sin(Math.PI * k) * Math.min(1, restW.distanceTo(heldW) / 0.2); // it rises a little on the way
    q.copy(restQ).slerp(heldQ, k);
    glove.close(s < 0.62 ? -0.25 * Math.sin(Math.PI * s / 0.62) : (s - 0.62) / 0.38); // opening as it goes, closing as it arrives
    glove.group.position.copy(wrist); glove.group.quaternion.copy(q);
    // the sleeve: from beyond where the arm comes in, sagging a little, to the wrist, where it turns to meet the hand
    f.copy(wrist).sub(A).normalize();
    above.copy(A).addScaledVector(f, -0.3);
    mid.copy(A).lerp(wrist, 0.5).addScaledVector(camDown, 0.012);
    u.copy(yAxis).applyQuaternion(q);
    pre.copy(wrist).addScaledVector(v1.copy(f).multiplyScalar(0.6).addScaledVector(u, 0.4).normalize(), -0.07);
    drape([above, A, mid, pre, wrist]);
    shown = group.visible = true;
    return s !== before;
  });
}
