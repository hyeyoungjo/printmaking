// A gloved hand that can close round a handle, hold a light tool between fingers and thumb, or take a sheet by its
// edge. The body's own model has its fingers fused into one lump; this takes its place at the wrist.
// The shape is the generic hand of the WebXR input profiles (public/studio/hand, MIT), which comes as a skin over
// joints that are not chained to each other: each is placed here from the bends asked of the joints before it.
// The glove's own axes: +y runs from the wrist along the fingers, +z comes out of the palm, +x is the thumb's side (of
// a right hand; the left is the same thing mirrored).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export type Hold = "fist" | "light" | "flat";
interface Pose { fingers: [number, number, number][]; /** where the thumb's tip goes, and how much its two outer joints bend */ thumb: { to: "wrap" | "seat"; bend: [number, number] }; /** where the handle sits; "pads" puts it under the tips of the first two fingers */ seat: [number, number, number] | "pads"; /** the way the handle runs through the hand, in the glove's axes */ along: [number, number, number] }
// Angles in degrees: for each finger (index to little) its three joints from the knuckle out. No hold curls the fingers
// alike: they close more from the index to the little finger, as a hand does (the numbers follow the position of
// function and the grasp ranges in the hand-surgery literature; a power grip is on a handle of 25 to 30 mm).
const POSES: Record<Hold, Pose> = {
  // a handle held as a hammer is: slanting across the palm, the fingers wrapped over it, the thumb closing on them
  fist: { fingers: [[60, 80, 40], [68, 85, 45], [75, 88, 50], [80, 90, 55]], thumb: { to: "wrap", bend: [0.45, 0.6] }, seat: [0, 0.066, 0.029], along: [1, 0.36, 0] },
  // a thin handle between the pads of thumb, index and middle finger; the other two tucked under
  light: { fingers: [[50, 55, 20], [55, 65, 30], [65, 75, 40], [70, 80, 45]], thumb: { to: "seat", bend: [0.2, 0.3] }, seat: "pads", along: [1, 0.18, 0] },
  // a sheet held at its edge: fingers nearly straight under it, the thumb pressing down on top
  flat: { fingers: [[22, 18, 8], [26, 20, 9], [30, 24, 10], [36, 28, 12]], thumb: { to: "seat", bend: [0.15, 0.25] }, seat: "pads", along: [1, 0, 0] },
};
const LOOSE = [[30, 30, 10], [40, 35, 12], [50, 40, 15], [60, 45, 18]]; // a hand at rest
const RAD = Math.PI / 180;
const SIZE = 0.93; // the model is a large hand; this is a small one
// from the model's axes (fingers along -y, thumb toward -z, palm facing -x) to the glove's
const TO_GLOVE = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0));
const PALM = new THREE.Vector3(-1, 0, 0), TOGETHER = [Number(new URLSearchParams(typeof location === "undefined" ? "" : location.search).get("tg") ?? 7), 0, -6, -13];
const FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"], CURL = new THREE.Vector3(0, 0, -1);
let model: Promise<THREE.Group> | null = null;

export function buildGlove(left = false) {
  const g = new THREE.Group(), skin = new THREE.MeshPhysicalMaterial({ color: "#222326", roughness: 0.58, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color("#6a6c72") });
  const seat = new THREE.Vector3(0, 0.07, 0.03);
  let asked: Hold = "fist", shut = 1, pose: ((h: Hold, amount?: number) => void) | null = null;
  model ??= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}studio/hand/right.glb`).then((f) => f.scene);
  const ready = model.then((scene) => {
    const hand = scene.clone(true) as THREE.Group, bones = new Map<string, THREE.Bone>();
    let mesh: THREE.SkinnedMesh | null = null;
    // a clone shares the skeleton with what it was cloned from: give this hand joints of its own
    hand.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone); if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
    const m = mesh as unknown as THREE.SkinnedMesh, was = m.skeleton;
    m.bind(new THREE.Skeleton(was.bones.map((b) => bones.get(b.name)!), was.boneInverses.map((i) => i.clone())), m.bindMatrix);
    m.material = skin; m.frustumCulled = false; m.castShadow = false;
    const rest = new Map([...bones].map(([n, b]) => [n, b.matrix.clone()])), at = (n: string) => new THREE.Vector3().setFromMatrixPosition(rest.get(n)!);
    const wrist = at("wrist"), inner = new THREE.Group();
    inner.matrixAutoUpdate = false;
    inner.matrix.copy(new THREE.Matrix4().makeScale(SIZE, SIZE, SIZE)).multiply(TO_GLOVE).multiply(new THREE.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z));
    inner.add(hand); g.add(inner);
    const toGlove = (v: THREE.Vector3) => v.clone().applyMatrix4(inner.matrix), toModel = (v: THREE.Vector3) => v.clone().applyMatrix4(inner.matrix.clone().invert());
    /** A turn about a line through a point. */
    const about = (p: THREE.Vector3, q: THREE.Quaternion) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    const put = (n: string, M: THREE.Matrix4) => { const b = bones.get(n)!; b.matrix.multiplyMatrices(M, rest.get(n)!); b.matrix.decompose(b.position, b.quaternion, b.scale); };
    const q = new THREE.Quaternion();
    pose = (name, amount = 1) => {
      const p = POSES[name], tips: THREE.Vector3[] = [], mid: THREE.Vector3[] = [], k0 = Math.max(0, amount);
      FINGERS.forEach((f, k) => {
        // the model's fingers are spread as an open hand's are; a hand at rest or at work brings them together
        const M = about(at(`${f}-phalanx-proximal`), new THREE.Quaternion().setFromAxisAngle(PALM, TOGETHER[k] * RAD));
        ["proximal", "intermediate", "distal"].forEach((part, i) => { const n = `${f}-phalanx-${part}`;
          const part2 = Math.max(-0.35, Math.min(1, amount * 1.25 - k * 0.08)); // the index closes first, the little finger last; below nothing the hand opens wider than it rests
          M.multiply(about(at(n), q.setFromAxisAngle(CURL, (LOOSE[k][i] + (p.fingers[k][i] - LOOSE[k][i]) * part2) * RAD))); put(n, M); if (i === 1) mid.push(at(`${f}-phalanx-distal`).applyMatrix4(M)); });
        put(`${f}-tip`, M); tips.push(at(`${f}-tip`).applyMatrix4(M));
      });
      // under the pads of the first two fingers, on the side the thumb comes from
      const pads = tips[0].clone().lerp(tips[1], 0.5), base = at("thumb-metacarpal");
      const s = p.seat === "pads" ? pads.clone().addScaledVector(base.clone().sub(pads).normalize(), 0.012) : toModel(new THREE.Vector3(...p.seat));
      // the thumb: swung from its root until its tip is on the target, its outer joints bent toward the fingers
      const to = p.thumb.to === "seat" ? s : mid[0].clone().lerp(mid[1], 0.35).add(new THREE.Vector3(-0.012, 0, -0.004)), [b1, b2] = p.thumb.bend; // wrapped: over the middle of the first two fingers, outside them
      const straight = at("thumb-tip").sub(base).normalize(), dir = to.clone().sub(base).normalize();
      const axis = new THREE.Vector3().crossVectors(straight, at("index-finger-phalanx-proximal").sub(at("thumb-phalanx-distal")).normalize()).normalize();
      const swing = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(straight, dir).multiply(new THREE.Quaternion().setFromAxisAngle(axis, -(b1 * 0.6 + b2 * 0.28))), k0); // leaning back by what the bends bring forward; less of all of it while the hand is still closing
      const M = about(base, swing); put("thumb-metacarpal", M);
      M.multiply(about(at("thumb-phalanx-proximal"), q.setFromAxisAngle(axis, b1 * k0))); put("thumb-phalanx-proximal", M);
      M.multiply(about(at("thumb-phalanx-distal"), q.setFromAxisAngle(axis, b2 * k0))); put("thumb-phalanx-distal", M); put("thumb-tip", M);
      if (amount === 1) seat.copy(toGlove(s));
    };
    pose(asked); if (shut < 1) pose(asked, shut);
  });
  /** Closes the hand in one of its holds; gives where the handle then sits, in the glove's own axes. */
  const hold = (name: Hold) => { asked = name; pose?.(name); if (shut < 1) pose?.(name, shut); return seat.clone().multiply(new THREE.Vector3(left ? -1 : 1, 1, 1)); };
  /** How far the hand has closed on what it holds: 0 is loose, 1 is the full hold. */
  const close = (amount: number) => { const a = Math.round(amount * 60) / 60; if (a !== shut) { shut = a; pose?.(asked, a); } };
  if (left) g.scale.x = -1;
  /** The way a handle runs through the hand in this hold, in the glove's axes. */
  const along = (name: Hold) => new THREE.Vector3(...POSES[name].along).multiply(new THREE.Vector3(left ? -1 : 1, 1, 1)).normalize();
  return { group: g, hold, close, along, skin, ready };
}
