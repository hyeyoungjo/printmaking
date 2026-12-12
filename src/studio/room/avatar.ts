// You. One skeleton, two bodies on it: without a head for your own eyes, whole for the mirror.
import * as THREE from "three";
import { loadModel } from "./models";

export const MIRROR_ONLY = 1, OWN_EYES = 2; // layers: the mirror draws the first, the player's camera the second
const HEIGHT = 1.71; // so the eyes come at the walker's eye height

export interface Avatar { group: THREE.Group; walk: (phase: number, amount: number) => void }

export async function loadAvatar(): Promise<Avatar | null> {
  const gltf = await loadModel("me-rigged");
  if (!gltf) return null;
  const group = new THREE.Group(), g = gltf.scene;
  let whole: THREE.SkinnedMesh | null = null;
  g.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) whole = o as THREE.SkinnedMesh; });
  if (!whole) return null;
  const body = whole as THREE.SkinnedMesh;
  g.updateMatrixWorld(true);
  const bone = (n: string) => body.skeleton.bones.find((b) => b.name.replace(/^mixamorig:?/, "") === n)!;

  // Face -z, like the camera: found from the skeleton (left shoulder, right shoulder, up), not assumed.
  const p = (n: string) => bone(n).getWorldPosition(new THREE.Vector3());
  const across = p("RightArm").sub(p("LeftArm")); // must end up along +x
  g.rotation.y += Math.atan2(across.z, across.x);
  group.add(g);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  body.computeBoundingBox();
  box.copy(body.boundingBox!).applyMatrix4(body.matrixWorld);
  const k = HEIGHT / (box.max.y - box.min.y);
  g.scale.multiplyScalar(k);
  g.position.y -= box.min.y * k;
  group.updateMatrixWorld(true);
  const neck = p("Neck");
  g.position.x -= neck.x;
  g.position.z -= neck.z;
  group.updateMatrixWorld(true);

  // The headless copy: leave out every triangle that hangs on the head.
  const headBones = new Set(body.skeleton.bones.map((b, i) => (/Head|Neck/.test(b.name) ? i : -1)).filter((i) => i >= 0));
  const geo = body.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index!;
  const onHead = (v: number) => { let w = 0; for (let j = 0; j < 4; j++) if (headBones.has(si.getComponent(v, j))) w += sw.getComponent(v, j); return w > 0.1; };
  const hair = hairTest(body);
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2); if (!onHead(a) && !onHead(b) && !onHead(c) && !hair(a)) keep.push(a, b, c); }
  const cut = geo.clone();
  cut.setIndex(keep);
  const own = new THREE.SkinnedMesh(cut, body.material);
  own.bind(body.skeleton, body.bindMatrix);
  own.position.copy(body.position); own.quaternion.copy(body.quaternion); own.scale.copy(body.scale);
  body.parent!.add(own);
  body.layers.set(MIRROR_ONLY);
  own.layers.set(OWN_EYES);
  for (const m of [body, own]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; }

  // Turning a joint about an axis of the body, whatever way the bone itself is laid out.
  const rest = new Map<THREE.Bone, { local: THREE.Quaternion; parent: THREE.Quaternion }>();
  const frame = group.getWorldQuaternion(new THREE.Quaternion()).invert();
  for (const b of body.skeleton.bones) rest.set(b, { local: b.quaternion.clone(), parent: frame.clone().multiply(b.parent!.getWorldQuaternion(new THREE.Quaternion())) });
  const e = new THREE.Euler(), q = new THREE.Quaternion(), inv = new THREE.Quaternion();
  const turn = (n: string, x: number, y = 0, z = 0) => {
    const b = bone(n), r = rest.get(b)!;
    q.setFromEuler(e.set(x, y, z));
    b.quaternion.copy(inv.copy(r.parent).invert()).multiply(q).multiply(r.parent).multiply(r.local);
  };
  const walk = (phase: number, amount: number) => {
    const s = Math.sin(phase) * amount;
    turn("LeftUpLeg", s * 0.42); turn("RightUpLeg", -s * 0.42);
    turn("LeftLeg", -Math.max(0, -Math.cos(phase)) * 0.6 * amount); turn("RightLeg", -Math.max(0, Math.cos(phase)) * 0.6 * amount);
    // arms hang from the A-pose down to the sides, a little bent, and swing against the legs
    turn("LeftArm", -s * 0.3 + 0.08, 0, 0.42); turn("RightArm", s * 0.3 + 0.08, 0, -0.42);
    turn("LeftForeArm", 0.28); turn("RightForeArm", 0.28);
  };
  walk(0, 0);
  return { group, walk };
}

/** Hair that falls on the shoulders hangs on the shoulder bones, so it is found by what it is: dark, and high up. */
function hairTest(body: THREE.SkinnedMesh) {
  const map = (body.material as THREE.MeshStandardMaterial).map, pos = body.geometry.attributes.position, uv = body.geometry.attributes.uv;
  if (!map?.image) return () => false;
  const c = document.createElement("canvas"), n = (c.width = c.height = 512), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(map.image as CanvasImageSource, 0, 0, n, n);
  const px = g.getImageData(0, 0, n, n).data, b = body.geometry.boundingBox ?? (body.geometry.computeBoundingBox(), body.geometry.boundingBox!);
  const size = b.getSize(new THREE.Vector3()), up = size.y >= size.x && size.y >= size.z ? "y" : size.z >= size.x ? "z" : "x", get = { x: (i: number) => pos.getX(i), y: (i: number) => pos.getY(i), z: (i: number) => pos.getZ(i) }[up];
  return (i: number) => {
    if ((get(i) - b.min[up]) / size[up] < 0.765) return false;
    const at = (Math.min(n - 1, Math.max(0, Math.floor(uv.getY(i) * n))) * n + Math.min(n - 1, Math.max(0, Math.floor(uv.getX(i) * n)))) * 4;
    return px[at] + px[at + 1] + px[at + 2] < 260;
  };
}
