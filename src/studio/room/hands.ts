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
  const arm = new THREE.Group(), glove = buildGlove(left), seat = new THREE.Vector3();
  // The sleeve: one tube from past the shoulder, round the elbow, to the wrist, where it turns to meet the hand.
  const RINGS = 26, AROUND = 14, tube = new THREE.BufferGeometry(), tubeAt = new Float32Array(RINGS * AROUND * 3), index: number[] = [];
  for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < AROUND; j++) { const a = i * AROUND + j, b = i * AROUND + (j + 1) % AROUND, c = a + AROUND, e = b + AROUND; index.push(a, c, b, b, c, e); }
  tube.setAttribute("position", new THREE.BufferAttribute(tubeAt, 3)); tube.setIndex(index);
  { const uv = new Float32Array(RINGS * AROUND * 2); for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) { uv[(i * AROUND + j) * 2] = j / AROUND; uv[(i * AROUND + j) * 2 + 1] = i / (RINGS - 1); } tube.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); }
  // knitted cotton: fine ribs running round the arm, closer and deeper at the cuff
  const knit = (() => { const c = document.createElement("canvas"); c.width = 8; c.height = 512; const x = c.getContext("2d")!; for (let y = 0; y < 512; y++) { const cuff = y > 476, v = 128 + (cuff ? 70 : 22) * Math.sin(y * (cuff ? 1.6 : 2.4)); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, y, 8, 1); } const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; })();
  const cloth2 = new THREE.MeshStandardMaterial({ color: "#efe8da", roughness: 1, side: THREE.DoubleSide, bumpMap: knit, bumpScale: 1.4 });
  const sleeveMesh = new THREE.Mesh(tube, cloth2); sleeveMesh.frustumCulled = false;
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 0), new THREE.Vector3(3, 0, 0), new THREE.Vector3(4, 0, 0)], false, "centripetal");
  const girth = (t: number) => (t < 0.5 ? 0.058 - 0.014 * (t / 0.5) : t < 0.93 ? 0.044 - 0.009 * ((t - 0.5) / 0.43) : 0.035 + 0.002 * Math.sin((t - 0.93) / 0.07 * Math.PI)) * (1 + 0.035 * Math.sin(t * 61) * (t > 0.3 && t < 0.92 ? 1 : 0)); // a little bunched along the forearm
  const cp = new THREE.Vector3(), ct = new THREE.Vector3(), cn = new THREE.Vector3(1, 0, 0), cb = new THREE.Vector3();
  const drape = (far: THREE.Vector3, sh: THREE.Vector3, el: THREE.Vector3, pre: THREE.Vector3, wr: THREE.Vector3) => {
    curve.points[0].copy(far); curve.points[1].copy(sh); curve.points[2].copy(el); curve.points[3].copy(pre); curve.points[4].copy(wr);
    curve.getTangent(0, ct); cn.set(0, 1, 0).addScaledVector(ct, -ct.y).normalize();
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1); curve.getPoint(t, cp); curve.getTangent(t, ct);
      cn.addScaledVector(ct, -cn.dot(ct)).normalize(); cb.crossVectors(ct, cn); // carried along the tube, so that it does not twist
      const rad = girth(t);
      for (let j = 0; j < AROUND; j++) { const a = j / AROUND * Math.PI * 2, k = (i * AROUND + j) * 3, c = Math.cos(a) * rad, d2 = Math.sin(a) * rad; tubeAt[k] = cp.x + cn.x * c + cb.x * d2; tubeAt[k + 1] = cp.y + cn.y * c + cb.y * d2; tubeAt[k + 2] = cp.z + cn.z * c + cb.z * d2; }
    }
    tube.attributes.position.needsUpdate = true; tube.computeVertexNormals();
  };
  arm.add(sleeveMesh, glove.group);
  arm.visible = false;
  game.scene.add(arm);
  let held: Hold | null = null;
  const take = (h: Hold) => { if (held !== h) { held = h; seat.copy(glove.hold(h)); } };
  take("fist");

  const X = new THREE.Vector3(), Y = new THREE.Vector3(), p = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), far = new THREE.Vector3(), c = new THREE.Vector3();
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
  const F = new THREE.Vector3(), hx = new THREE.Vector3(), hy = new THREE.Vector3(), hz = new THREE.Vector3(), gx = new THREE.Vector3(), gy = new THREE.Vector3(), E2 = new THREE.Vector3(), SLANT = 0.8;
  let swing = 0.75;
  const most = (L1 + L2) * 0.985;
  const hide = () => { if (arm.visible) { arm.visible = false; return true; } return false; };
  /** Where the elbow is for a given swing of it (0 hangs straight down, a quarter turn sticks straight out). */
  const elbowAt = (swing: number, to: THREE.Vector3) => {
    d.copy(W).sub(S); const span = Math.min(most, d.length()); d.normalize();
    const along = (L1 * L1 - L2 * L2 + span * span) / (2 * span), bend = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    n.copy(up).multiplyScalar(-Math.cos(swing)).addScaledVector(right, Math.sin(swing) * side);
    n.addScaledVector(d, -n.dot(d)).normalize();
    return to.copy(S).addScaledVector(d, along).addScaledVector(n, bend);
  };
  // The hand does not jump to a tool: it comes up from where it hangs, closes as it arrives, and goes back the same way.
  let reach = 0;
  const heldW = new THREE.Vector3(), heldQ = new THREE.Quaternion(), restW = new THREE.Vector3(), restQ = new THREE.Quaternion(), nowQ = new THREE.Quaternion(), ease = (k: number) => k * k * (3 - 2 * k);
  game.ticks.push((dt) => {
    const g = grips.find((x) => !!x.left === left && x.on()), obj = g ? (typeof g.obj === "function" ? g.obj() : g.obj) : null;
    let out = false;
    if (g && obj) solve(g, obj); else out = true;
    function solve(g: Grip, obj: THREE.Object3D) {
    take(g.hold ?? "fist");
    obj.updateWorldMatrix(true, false);
    p.set(...g.at).applyMatrix4(obj.matrixWorld);
    X.set(...g.dir).transformDirection(obj.matrixWorld);
    shoulder();
    Y.copy(p).sub(S).normalize();
    /** The hand on the handle for a forearm coming from `from`: across the palm if it can be, slanted across it when
     *  handle and forearm run the same way, as a hammer is held. Gives how far the wrist is then bent. */
    const grasp = (from: THREE.Vector3, write: boolean) => {
      F.copy(p).sub(from).normalize();
      hx.copy(X); if (hx.dot(F) < 0 && !write) hx.negate();
      hy.copy(F).addScaledVector(hx, -hx.dot(F));
      if (hy.lengthSq() < 0.006) hy.copy(right).multiplyScalar(-0.5 * side).addScaledVector(up, -0.3).addScaledVector(fwd, 0.8).addScaledVector(hx, -hx.dot(hy)); // handle and forearm in one line: held from the side
      hy.normalize(); hz.crossVectors(hx, hy);
      const slant = Math.max(-SLANT, Math.min(SLANT, Math.PI / 2 - Math.acos(Math.max(-1, Math.min(1, hx.dot(F))))));
      gx.copy(hx).multiplyScalar(Math.cos(slant)).addScaledVector(hy, -Math.sin(slant)); gy.copy(hx).multiplyScalar(Math.sin(slant)).addScaledVector(hy, Math.cos(slant));
      if (write) q.setFromRotationMatrix(T.makeBasis(gx, gy, hz)).multiply(tw.setFromAxisAngle(axisX, g.turn ?? 0));
      return Math.acos(Math.max(-1, Math.min(1, gy.dot(F))));
    };
    for (let pass = 0; pass < 4; pass++) {
      shoulder();
      if (pass === 0) { // of the two ways round a handle, the hand comes over it, not under
        E.copy(S); grasp(E, false);
        if (hz.y * palmSide > 0) X.negate();
      }
      grasp(pass === 0 ? S : E, true);
      W.copy(seat).applyQuaternion(q).negate().add(p); // the wrist, with the handle seated in the hand
      const reach = W.distanceTo(S);
      if (reach > most + 0.6) out = true; // farther than leaning will bring it: no hand rather than a rubber one
      if (reach > most) S.sub(W).setLength(most).add(W); // the shoulder leans in rather than the arm stretching
      // the elbow goes where the wrist is bent least, without flapping far from where it hangs
      let best = swing, least = Infinity;
      for (const s of [swing - 0.35, swing, swing + 0.35]) { if (s < 0.2 || s > 1.75) continue; const cost = grasp(elbowAt(s, E2), false) + 0.3 * Math.abs(s - 0.75); if (cost < least) { least = cost; best = s; } }
      swing += (best - swing) * (arm.visible ? 0.12 : 1) / 4;
      elbowAt(swing, E);
    }
    grasp(E, true); W.copy(seat).applyQuaternion(q).negate().add(p);
    heldW.copy(W); heldQ.copy(q);
    }
    const want = out ? 0 : 1;
    if (out && reach < 0.01) { reach = 0; return hide(); }
    if (!arm.visible && !out) reach = Math.max(reach, 0.02);
    reach += (want - reach) * (1 - Math.exp(-dt * (want ? 11 : 8)));
    if (Math.abs(want - reach) < 0.004) reach = want;
    // where the hand hangs when it holds nothing: low at the side, just out of sight, fingers forward and down
    shoulder();
    restW.copy(S).addScaledVector(up, -0.32).addScaledVector(fwd, 0.3).addScaledVector(right, 0.03 * side);
    gy.copy(fwd).multiplyScalar(0.8).addScaledVector(up, -0.6).normalize(); gx.copy(right).multiplyScalar(-side); hz.crossVectors(gx, gy).normalize(); gx.crossVectors(gy, hz);
    restQ.setFromRotationMatrix(T.makeBasis(gx, gy, hz));
    const k = ease(reach);
    W.copy(restW).lerp(heldW, k); nowQ.copy(restQ).slerp(heldQ, k); q.copy(nowQ);
    if (W.distanceTo(S) > most) S.sub(W).setLength(most).add(W);
    elbowAt(swing, E);
    glove.close(Math.max(0, (reach - 0.45) / 0.55)); // the fingers close over the last part of the way
    glove.group.position.copy(W); glove.group.quaternion.copy(q);
    d.copy(S).sub(E).normalize(); far.copy(S).addScaledVector(d, 0.3); // the sleeve runs on past the shoulder, out of sight
    gy.set(0, 1, 0).applyQuaternion(q); F.copy(W).sub(E).normalize();
    c.copy(W).addScaledVector(F.multiplyScalar(0.6).addScaledVector(gy, 0.4).normalize(), -0.07); // the cuff turns to meet the hand
    drape(far, S, E, c, W);
    arm.visible = true;
    return reach !== want;
  });
}
