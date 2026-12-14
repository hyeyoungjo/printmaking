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

// ---- The sleeve of a baggy hoodie, made as cloth is cut: a ribbed cuff that holds the wrist, the body gathered into
// it and puffing over the seam, the slack of a sleeve too long stacked in soft rolls above the cuff, long folds
// draped down the forearm, a bunch inside the elbow, and the whole hanging below the arm it is on.
// Its own axes: +y from the elbow (0) to the wrist, the upper arm along -y, +z the side that is up.
const CUFF = 0.052, WRIST = FORE + 0.004, TOP = UPPER + 0.05, LIP = 0.006, LONG = WRIST + TOP;
const sm = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const crease = (x: number) => 0.5 - Math.pow(Math.abs(Math.sin(x / 2)), 0.8); // round on top, sharp in the valley, as a fold is
/** A point of the sleeve: `phi` round it, `v` metres from the cuff's edge toward the shoulder (below 0, the edge turned in). Gives how deep in a fold it is. */
function cut(phi: number, v: number, out: THREE.Vector3) {
  const lip = v < 0 ? -v / LIP : 0, s = v < 0 ? lip * 0.004 : v, sn = Math.sin(phi);
  const k = sm(CUFF - 0.002, CUFF + 0.016, s);
  const cuffR = 0.0345 + 0.0025 * sm(0.03, CUFF, s) + 0.001 * Math.exp(-s / 0.003) - 0.0045 * Math.sqrt(lip);
  const bodyR = 0.066 + 0.008 * sm(CUFF, 0.3, s) + 0.005 * sm(0.3, 0.5, s) + 0.009 * Math.exp(-(((s - 0.09) / 0.035) ** 2));
  const full = 1 + k * (0.12 * Math.pow(Math.max(0, -sn), 1.5) - 0.05 * Math.max(0, sn)); // fuller below, lying on the arm above
  const stack = crease(s * 150 + 2.6 * Math.sin(phi + 0.8) + 1.3 * Math.sin(2 * phi + 2.1) + 0.6 * Math.sin(3 * phi + s * 40)) * 0.0075 * Math.exp(-Math.max(0, s - 0.07) / 0.05) * (0.55 + 0.45 * Math.sin(phi + 1));
  const drape = 0.0055 * Math.sin(2 * phi + s * 19 + 0.5) * sm(0.09, 0.18, s) + 0.0032 * Math.sin(3 * phi - s * 37 + 1.3) * sm(0.1, 0.22, s) + 0.002 * crease(4 * phi + s * 55) * sm(0.1, 0.2, s);
  const d = s - WRIST, elbow = crease(d * 210 + 0.9 * Math.sin(phi)) * 0.008 * Math.exp(-((d / 0.06) ** 2)) * (0.5 + 0.5 * sn);
  const fold = k * (stack + drape + elbow), r = (cuffR + (bodyR - cuffR) * k) * full + fold;
  out.set(Math.cos(phi) * r, WRIST - s, sn * r - 0.02 * sm(CUFF, 0.14, s));
  return fold;
}
let shape: THREE.BufferGeometry | null = null;
function sleeveShape() {
  if (shape) return shape;
  const A = 160, R = 300, n = (A + 1) * (R + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), far = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), index: number[] = [];
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const phi = (i / A) * Math.PI * 2, v = -LIP + (j / R) * (LONG + LIP), o = j * (A + 1) + i, fold = cut(phi, v, p), s = Math.max(0, v);
    pos.set([p.x, p.y, p.z], o * 3);
    cut(phi + 0.004, v, a); cut(phi - 0.004, v, c); a.sub(c); cut(phi, v + 0.0006, b); cut(phi, v - 0.0006, c); b.sub(c); // v never crosses 0 by this step's choice of rows
    c.crossVectors(b, a).normalize(); nor.set([c.x, c.y, c.z], o * 3);
    const shade = (1 - 0.34 * sm(0, 0.005, -fold)) * (1 - 0.3 * Math.exp(-(((s - CUFF - 0.004) / 0.004) ** 2))) * (v < 0 ? 0.55 : 1);
    col.set([shade, shade, shade], o * 3); uv.set([i / A, s / LONG], o * 2); far[o] = s;
    const fore = sm(-0.05, 0.05, p.y); si.set([0, 1, 0, 0], o * 4); sw.set([1 - fore, fore, 0, 0], o * 4);
    if (i < A && j < R) index.push(o, o + 1, o + A + 1, o + 1, o + A + 2, o + A + 1);
  }
  // which way is out is settled once, in the middle of the forearm, and holds for the whole cloth
  const mid = (Math.round(R * 0.3)) * (A + 1), out = nor[mid * 3] * pos[mid * 3] + nor[mid * 3 + 2] * pos[mid * 3 + 2];
  if (out < 0) for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  { // and the triangles wound to face the same way
    const t = (o: number) => new THREE.Vector3(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]), o = mid, face = t(o + 1).sub(t(o)).cross(t(o + A + 1).sub(t(o)));
    if (face.x * pos[o * 3] + face.z * pos[o * 3 + 2] < 0) for (let i = 0; i < index.length; i += 3) { const x = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = x; }
  }
  shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.BufferAttribute(pos, 3)); shape.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); shape.setAttribute("color", new THREE.BufferAttribute(col, 3)); shape.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); shape.setAttribute("along", new THREE.BufferAttribute(far, 1));
  shape.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); shape.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4)); shape.setIndex(index);
  return shape;
}
// The cloth's fine relief, as a normal map over the whole sleeve: the cuff's ribs, the seam's stitches, and on the
// body the grain of knitted fleece with the small creases worn cloth keeps.
let relief: THREE.DataTexture | null = null;
function weave() {
  if (relief) return relief;
  const N = 1024, h = new Float32Array(N * N), rnd = (x: number, y: number) => { const t = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return t - Math.floor(t); };
  const noise = (x: number, y: number, wrap: number) => { // value noise that closes on itself round the sleeve
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), w = (i: number) => ((i % wrap) + wrap) % wrap;
    const a = rnd(w(x0), y0), b = rnd(w(x0 + 1), y0), c = rnd(w(x0), y0 + 1), d = rnd(w(x0 + 1), y0 + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const s = (y / N) * LONG, rib = Math.pow(0.5 + 0.5 * Math.cos((x / N) * Math.PI * 2 * 52), 0.6) * 1.1;
    const body = 0.5 * noise(x / 64, y / 40, 16) + 0.28 * noise(x / 16, y / 12, 64) + 0.2 * noise(x / 2, y / 3, 512) + 0.06 * Math.cos(x * Math.PI / 2);
    const k = sm(CUFF - 0.003, CUFF + 0.003, s), stitch = 0.5 * Math.exp(-(((s - CUFF) / 0.0012) ** 2)) * (0.6 + 0.4 * Math.cos(x * Math.PI / 5));
    h[y * N + x] = rib * (1 - k) + body * k - stitch;
  }
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 2.2, dy = (h[Math.min(N - 1, y + 1) * N + x] - h[Math.max(0, y - 1) * N + x]) * 2.2, l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
    px[o] = (-dx / l * 0.5 + 0.5) * 255; px[o + 1] = (-dy / l * 0.5 + 0.5) * 255; px[o + 2] = (1 / l * 0.5 + 0.5) * 255; px[o + 3] = 255;
  }
  relief = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); relief.wrapS = THREE.RepeatWrapping; relief.generateMipmaps = true; relief.minFilter = THREE.LinearMipmapLinearFilter; relief.magFilter = THREE.LinearFilter; relief.anisotropy = 8; relief.needsUpdate = true;
  return relief;
}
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
    holder.updateMatrixWorld(true);
    const wrist0 = bone(`forearm${S}_end`).getWorldPosition(new THREE.Vector3()), toElbow = bone(`forearm${S}`).getWorldPosition(new THREE.Vector3()).sub(wrist0).normalize(), vp = new THREE.Vector3();
    const upArm = (v: number) => mesh.getVertexPosition(v, vp).applyMatrix4(mesh.matrixWorld).sub(wrist0).dot(toElbow); // metres from the wrist toward the elbow
    for (let i = 0; i < idx.count; i += 3) {
      const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      if (t.some((v) => share(v, mine) < 0.5)) continue;
      if (t.reduce((n, v) => n + share(v, ofHand), 0) / 3 > 0.5) hand.push(...t);
      else if (t.every((v) => share(v, (b) => ofHand(b) || /^forearm/.test(b.name)) > 0.55 && upArm(v) < 0.075)) arm.push(...t); // and the wrist, gloved: it is what shows up the cuff. The rest of the arm is inside the sleeve and not drawn
    }
    geo.setIndex([...hand, ...arm]);
    geo.clearGroups();
    const glove = new THREE.MeshPhysicalMaterial({ color: "#222326", roughness: 0.58, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color("#6a6c72") });
    // The sleeve is its own mesh (sleeveShape below), hung on two bones of its own that meet at the elbow. They do
    // not turn with the hand, as cloth does not, and each keeps its underside toward the floor, where cloth hangs.
    const sleeve = new THREE.MeshPhysicalMaterial({ color: "#e6dcc8", roughness: 0.95, sheen: 1, sheenRoughness: 0.7, sheenColor: new THREE.Color("#fff1da"), normalMap: weave(), normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, side: THREE.DoubleSide, transparent: true, alphaTest: 0.02 });
    // Its open end is at the shoulder, which is hung below the picture's edge (hands.ts); should it ever show, it thins away
    // there, measured along the cloth itself.
    sleeve.customProgramCacheKey = () => `arm-${S}`;
    sleeve.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float along; varying float vAlong;").replace("#include <project_vertex>", "#include <project_vertex>\n  vAlong = along;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAlong;").replace("#include <alphatest_fragment>", `diffuseColor.a *= 1.0 - smoothstep(${(WRIST + UPPER - 0.03).toFixed(3)}, ${(WRIST + UPPER + 0.04).toFixed(3)}, vAlong);\n#include <alphatest_fragment>`);
    };
    const bU = new THREE.Bone(), bF = new THREE.Bone(), cloth = new THREE.SkinnedMesh(sleeveShape(), sleeve);
    group.add(bU, bF, cloth); cloth.bind(new THREE.Skeleton([bU, bF], [new THREE.Matrix4(), new THREE.Matrix4()]), new THREE.Matrix4());
    cloth.frustumCulled = false; cloth.castShadow = false;
    const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), bm = new THREE.Matrix4();
    const hang = (b: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, at: THREE.Vector3) => {
      by.copy(to).sub(from).normalize(); bz.set(0, 1, 0).addScaledVector(by, -by.y);
      if (bz.lengthSq() < 0.02) bz.set(0, 0, -1).addScaledVector(by, by.z);
      bz.normalize(); bx.crossVectors(by, bz);
      b.quaternion.setFromRotationMatrix(bm.makeBasis(bx, by, bz)); b.position.copy(at);
    };
    mesh.geometry = geo; mesh.material = glove; mesh.frustumCulled = false; mesh.castShadow = false;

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
      hang(bU, s, e, e); hang(bF, e, w, e);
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
