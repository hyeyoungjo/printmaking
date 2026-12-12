// A gloved hand built joint by joint, so that it can close round a handle or hold a light tool between fingers and
// thumb. The body's own model has its fingers fused into one lump; this takes its place at the wrist.
// Its own axes: +y runs from the wrist along the fingers, +z comes out of the palm, +x is the thumb's side (of a right
// hand; the left is the same thing mirrored).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type Hold = "fist" | "light" | "flat";
interface Pose { fingers: [number, number, number][]; spread: number[]; /** where the thumb's tip goes, and how much its two outer joints bend */ thumb: { to: [number, number, number] | "seat"; bend: [number, number] }; /** where the handle sits; "pads" puts it under the tips of the first two fingers */ seat: [number, number, number] | "pads" }
// angles in radians: for each finger its three joints from the knuckle out
const POSES: Record<Hold, Pose> = {
  // a handle across the palm, the fingers wrapped over it and the thumb closing on them from the other side
  fist: { fingers: [[1.15, 1.45, 0.75], [1.2, 1.5, 0.8], [1.25, 1.5, 0.8], [1.3, 1.45, 0.8]], spread: [0.04, 0, -0.04, -0.08], thumb: { to: [0.004, 0.06, 0.056], bend: [0.45, 0.55] }, seat: [0, 0.07, 0.027] },
  // a thin handle held by the pads of thumb, index and middle finger; the other two fingers tucked loosely under
  light: { fingers: [[0.8, 0.9, 0.45], [0.88, 0.92, 0.5], [1.05, 1.1, 0.6], [1.15, 1.15, 0.65]], spread: [0.05, 0, -0.03, -0.07], thumb: { to: "seat", bend: [0.3, 0.4] }, seat: "pads" },
  // a sheet held at its edge: fingers nearly straight under it, the thumb pressing down on top
  flat: { fingers: [[0.3, 0.25, 0.15], [0.32, 0.25, 0.15], [0.36, 0.28, 0.15], [0.4, 0.3, 0.18]], spread: [0.07, 0.01, -0.05, -0.11], thumb: { to: "seat", bend: [0.2, 0.3] }, seat: "pads" },
};

export function buildGlove(left = false) {
  const g = new THREE.Group(), skin = new THREE.MeshPhysicalMaterial({ color: "#1d1e21", roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  const part = (geo: THREE.BufferGeometry, to: THREE.Object3D) => { const m = new THREE.Mesh(geo, skin); m.frustumCulled = false; to.add(m); return m; };
  // the palm, thicker at the heel and by the thumb
  part(new RoundedBoxGeometry(0.078, 0.09, 0.027, 4, 0.012), g).position.set(0, 0.046, 0);
  const heel = part(new THREE.SphereGeometry(0.02, 16, 12), g); heel.scale.set(1.5, 1.2, 0.75); heel.position.set(-0.012, 0.022, 0.006);
  const ball = part(new THREE.SphereGeometry(0.02, 16, 12), g); ball.scale.set(1.0, 1.55, 0.85); ball.position.set(0.024, 0.036, 0.008); // the ball of the thumb
  // the cuff of the glove, running back into the sleeve
  const cuff = part(new THREE.CapsuleGeometry(0.024, 0.03, 6, 18), g); cuff.scale.set(1.12, 1, 0.8); cuff.position.set(0, -0.018, 0);
  /** A chain of joints, each a capsule along +y with a round knuckle at its root. */
  const chain = (at: [number, number, number], lengths: number[], radius: number[]) => {
    const joints: THREE.Group[] = [];
    let parent: THREE.Object3D = g, y = 0;
    lengths.forEach((len, i) => {
      const j = new THREE.Group(); j.position.set(i ? 0 : at[0], i ? y : at[1], i ? 0 : at[2]);
      part(new THREE.SphereGeometry(radius[i] * 1.06, 14, 10), j);
      const seg = part(new THREE.CapsuleGeometry(radius[i], Math.max(0.001, len - radius[i] * 0.6), 5, 14), j); seg.position.y = len / 2;
      parent.add(j); joints.push(j); parent = j; y = len;
    });
    return joints;
  };
  const fingers = [
    chain([0.0275, 0.089, 0], [0.037, 0.023, 0.02], [0.0088, 0.008, 0.0074]),
    chain([0.009, 0.093, 0], [0.041, 0.026, 0.021], [0.009, 0.0082, 0.0076]),
    chain([-0.0095, 0.09, 0], [0.038, 0.024, 0.02], [0.0086, 0.0078, 0.0072]),
    chain([-0.027, 0.083, 0], [0.03, 0.018, 0.017], [0.0078, 0.007, 0.0065]),
  ];
  const thumb = chain([0.034, 0.03, 0.01], [0.036, 0.028, 0.024], [0.0105, 0.0095, 0.0088]);
  const tipOf = (joints: THREE.Group[], len: number) => { g.updateMatrixWorld(true); return g.worldToLocal(joints[2].localToWorld(new THREE.Vector3(0, len, 0))); };
  const Yup = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), axis = new THREE.Vector3(), dir = new THREE.Vector3();
  const hold = (name: Hold) => {
    const p = POSES[name], was = g.scale.x; g.scale.x = 1; // worked out as a right hand
    fingers.forEach((f, k) => f.forEach((j, i) => j.rotation.set(p.fingers[k][i], 0, i === 0 ? -p.spread[k] : 0)));
    // under the pads of the first two fingers: a little back from the tips, on the palm's side of them
    const pads = tipOf(fingers[0], 0.012).lerp(tipOf(fingers[1], 0.012), 0.5);
    const inward = pads.clone().sub(tipOf(fingers[0], 0.02).lerp(tipOf(fingers[1], 0.02), 0.5)).normalize(); // back along the last joint
    const seat = p.seat === "pads" ? pads.clone().addScaledVector(inward, 0.002).add(new THREE.Vector3(0, -0.006, 0.006)) : new THREE.Vector3(...p.seat);
    // the thumb: aimed at its target, bending toward the fingers
    const to = p.thumb.to === "seat" ? seat.clone() : new THREE.Vector3(...p.thumb.to), [b1, b2] = p.thumb.bend;
    dir.copy(to).sub(thumb[0].position).normalize();
    axis.crossVectors(dir, new THREE.Vector3(-0.8, 0.2, 0.55).normalize()).normalize(); // it bends across the palm, toward the fingers
    q.setFromAxisAngle(axis, -(b1 * 0.62 + b2 * 0.3)); // lean back by what the bends will bring forward
    thumb[0].quaternion.setFromUnitVectors(Yup, dir).premultiply(q);
    const local = axis.clone().applyQuaternion(thumb[0].quaternion.clone().invert());
    thumb[1].quaternion.setFromAxisAngle(local, b1); thumb[2].quaternion.setFromAxisAngle(local, b2);
    g.scale.x = was;
    return seat.multiply(new THREE.Vector3(left ? -1 : 1, 1, 1));
  };
  if (left) g.scale.x = -1;
  hold("fist");
  return { group: g, hold, skin };
}
