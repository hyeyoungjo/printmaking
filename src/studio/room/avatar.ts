// You. One skeleton, two bodies on it: without a head for your own eyes, whole for the mirror. The movements are
// recorded ones (walking, standing), blended by how fast you go.
import * as THREE from "three";
import { buildGlove } from "./glove";
import { loadModel } from "./models";

export const MIRROR_ONLY = 1, OWN_EYES = 2; // layers: the mirror draws the first, the player's camera the second
export const HEIGHT = 1.65, EYES = 1.54; // the user's own height, and where the eyes are at that height

export interface Move { forward: number; side: number; speed: number; pitch: number }
export interface Avatar { group: THREE.Group; update: (dt: number, m: Move) => void }

export async function loadAvatar(): Promise<Avatar | null> {
  const [gltf, walkFile, idleFile] = await Promise.all(["me-rigged", "me-walk", "me-idle"].map(loadModel));
  if (!gltf || !walkFile || !idleFile) return null;
  const group = new THREE.Group(), g = gltf.scene;
  let whole: THREE.SkinnedMesh | null = null;
  g.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) whole = o as THREE.SkinnedMesh; });
  if (!whole) return null;
  const body = whole as THREE.SkinnedMesh;
  const cloth = body.material as THREE.MeshStandardMaterial;
  cloth.metalness = 0; cloth.metalnessMap = null; cloth.roughness = 1;
  cloth.normalMap = null; // it embossed what is only printed: the whale on the hoodie stood out like a quilt // cloth has no metal in it; what was there glittered
  if (cloth.map) cloth.map = bareFace(cloth.map);
  g.updateMatrixWorld(true);
  const bone = (n: string) => body.skeleton.bones.find((b) => b.name.replace(/^mixamorig:?/, "") === n)!;

  // Face -z, like the camera: found from the skeleton (left arm to right arm must run along +x), not assumed.
  const p = (n: string) => bone(n).getWorldPosition(new THREE.Vector3());
  const across = p("RightArm").sub(p("LeftArm"));
  g.rotation.y += Math.atan2(across.z, across.x);
  group.add(g);
  group.updateMatrixWorld(true);
  body.computeBoundingBox();
  const box = body.boundingBox!.clone().applyMatrix4(body.matrixWorld), k = HEIGHT / (box.max.y - box.min.y);
  g.scale.multiplyScalar(k);
  g.position.y -= box.min.y * k;
  group.updateMatrixWorld(true);
  const neck = p("Neck");
  g.position.x -= neck.x;
  g.position.z -= neck.z;
  group.updateMatrixWorld(true);

  const own = new THREE.SkinnedMesh(headless(body), cloth);
  own.bind(body.skeleton, body.bindMatrix);
  own.position.copy(body.position); own.quaternion.copy(body.quaternion); own.scale.copy(body.scale);
  body.parent!.add(own);
  body.layers.set(MIRROR_ONLY);
  own.layers.set(OWN_EYES);
  // The model's hands are lumps with the fingers run together. They come off at the wrist, and a jointed gloved hand
  // (glove.ts) goes on each hand bone in their place, hanging loose: seen in the mirror and when you look down.
  for (const mesh of [body, own]) {
    const geo = mesh.geometry === body.geometry && mesh !== body ? mesh.geometry : (mesh.geometry = mesh.geometry.clone()), si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index!, keep: number[] = [];
    const hands = new Set(body.skeleton.bones.map((b, i) => (/(Left|Right)Hand/.test(b.name) ? i : -1)).filter((i) => i >= 0));
    const onHand = (v: number) => { let w = 0; for (let j = 0; j < 4; j++) if (hands.has(si.getComponent(v, j))) w += sw.getComponent(v, j); return w > 0.5; };
    for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (!t.every(onHand)) keep.push(...t); }
    geo.setIndex(keep);
  }
  group.updateMatrixWorld(true);
  for (const left of [false, true]) {
    const side = left ? "Left" : "Right", hb = bone(`${side}Hand`);
    if (!hb || !bone(`${side}HandMiddle1`)) continue;
    const at = p(`${side}Hand`), y = p(`${side}HandMiddle1`).sub(at).normalize(), x = left ? p(`${side}HandPinky1`).sub(p(`${side}HandIndex1`)) : p(`${side}HandIndex1`).sub(p(`${side}HandPinky1`));
    x.addScaledVector(y, -x.dot(y)).normalize();
    const holder = new THREE.Group(), glove = buildGlove(left);
    holder.matrixAutoUpdate = false;
    holder.matrix.copy(hb.matrixWorld).invert().multiply(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)).setPosition(at));
    glove.hold("fist"); glove.close(0);
    holder.add(glove.group); hb.add(holder);
    void glove.ready.then(() => glove.group.traverse((o) => { o.layers.set(MIRROR_ONLY); o.layers.enable(OWN_EYES); }));
  }
  // The model has no clothes under the hair. Where the hair was, the hoodie goes on: a soft white form just inside it.
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshStandardMaterial({ color: "#efedeb", roughness: 1 }));
  chest.scale.set(0.185, 0.15, 0.105);
  chest.position.set(0, p("Neck").y - 0.135, 0.005);
  group.add(chest);
  group.updateMatrixWorld(true);
  bone("Spine2").attach(chest);
  chest.layers.set(OWN_EYES);
  for (const m of [body, own, chest]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; }

  /* movement */
  const mixer = new THREE.AnimationMixer(g), walkClip = walkFile.animations[0];
  // The recording walks away; here the walker moves and the legs stay under them.
  const hips = walkClip.tracks.find((t) => /Hips\.position$/.test(t.name))!, n = hips.times.length, far = hips.values[(n - 1) * 3] - hips.values[0];
  for (let i = 0; i < n; i++) hips.values[i * 3] -= far * (hips.times[i] / hips.times[n - 1]);
  const natural = (far * k) / walkClip.duration; // meters per second at the recorded tempo
  const walk = mixer.clipAction(walkClip).play();
  const idle = mixer.clipAction(THREE.AnimationUtils.subclip(idleFile.animations[0], "stand", 0, 165, 30)).setLoop(THREE.LoopPingPong, Infinity).play();
  // On top of the recording: hips toward where you walk with the chest kept forward, and a head that looks where you look.
  const extra = ["Hips", "Spine", "Neck", "Head", "LeftFoot", "RightFoot"].map((name) => ({ name, b: bone(name), q: new THREE.Quaternion() }));
  const frame = new THREE.Quaternion(), pw = new THREE.Quaternion(), r = new THREE.Quaternion(), e = new THREE.Euler();
  const turn = (b: THREE.Bone, x: number, y: number, z = 0) => {
    b.parent!.getWorldQuaternion(pw).premultiply(frame); // the parent, seen from the body
    r.setFromEuler(e.set(x, y, z));
    b.quaternion.premultiply(pw).premultiply(r).premultiply(pw.invert());
    b.updateWorldMatrix(false, false);
  };
  // How far each joint is taken back toward the pose the body was made in. The chest: so the bib does not crease.
  // The shoulders and arms: the body was made with its arms held out, and pressing them flat to the sides crushes the shoulders and the ribs.
  const calm: [string, number][] = [["Spine", 0.65], ["Spine1", 0.65], ["Spine2", 0.65], ["LeftShoulder", 0.6], ["RightShoulder", 0.6], ["LeftArm", 0.34], ["RightArm", 0.34]];
  const spine = calm.map(([n, k]) => ({ b: bone(n), k })).filter((x) => x.b).map((x) => ({ ...x, rest: x.b.quaternion.clone() }));
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let amount = 0, twist = 0, posed = false;
  const update = (dt: number, m: Move) => {
    if (posed) for (const x of extra) x.b.quaternion.copy(x.q); // back to the recording before it moves on
    const to = Math.min(1, m.speed / (natural * 0.8)), ease = 1 - Math.exp(-dt * 9);
    amount += (to - amount) * ease;
    const back = m.forward < -0.1, aim = m.speed < 0.05 ? 0 : Math.atan2(-m.side * (back ? -1 : 1), Math.abs(m.forward));
    twist += (THREE.MathUtils.clamp(aim, -1.1, 1.1) - twist) * ease;
    walk.setEffectiveWeight(amount); idle.setEffectiveWeight(1 - amount);
    if (m.speed > 0.05) walk.setEffectiveTimeScale((back ? -1 : 1) * m.speed / natural);
    mixer.update(dt);
    // The recording sways the chest more than a person in a stiff apron does, and the bib creased with it.
    for (const x of spine) x.b.quaternion.slerp(x.rest, x.k);
    for (const x of extra) x.q.copy(x.b.quaternion);
    posed = true;
    group.updateWorldMatrix(true, true);
    group.getWorldQuaternion(frame).invert();
    const by = Object.fromEntries(extra.map((x) => [x.name, x.b]));
    turn(by.Hips, 0, twist); by.Hips.updateWorldMatrix(false, true);
    turn(by.Spine, 0, -twist); by.Spine.updateWorldMatrix(false, true);
    // The recording walks with the toes turned out. Each foot is turned at the ankle until it points where it is going; the knees are left as recorded.
    for (const side of ["Left", "Right"]) {
      const toe = bone(side + "ToeBase").getWorldPosition(v1).sub(bone(side + "Foot").getWorldPosition(v2)).applyQuaternion(frame);
      turn(by[side + "Foot"], 0, Math.atan2(toe.x, -toe.z) * 0.8);
    }
    turn(by.Neck, m.pitch * 0.35, 0); turn(by.Head, m.pitch * 0.4, 0);
  };
  update(0, { forward: 0, side: 0, speed: 0, pitch: 0 });
  return { group, update };
}

/** The body as its owner sees it: no head, no hair on the shoulders, no loose scraps of either. */
function headless(body: THREE.SkinnedMesh) {
  const geo = body.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index!;
  const headBones = new Set(body.skeleton.bones.map((b, i) => (/Head|Neck/.test(b.name) ? i : -1)).filter((i) => i >= 0));
  const onHead = (v: number) => { let w = 0; for (let j = 0; j < 4; j++) if (headBones.has(si.getComponent(v, j))) w += sw.getComponent(v, j); return w > 0.1; };
  const notCloth = hairOrSkin(body), keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (!t.some(onHead) && !t.some(notCloth)) keep.push(...t); }
  // Pieces that are no longer joined to anything big go too. Corners at the same point count as joined.
  const at = new Map<string, number>(), same = new Int32Array(pos.count), up = new Int32Array(pos.count).map((_, i) => i);
  const root = (a: number) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < pos.count; i++) { const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 5000)).join(); if (!at.has(key)) at.set(key, i); same[i] = at.get(key)!; }
  for (let i = 0; i < keep.length; i += 3) { const a = root(same[keep[i]]); up[root(same[keep[i + 1]])] = a; up[root(same[keep[i + 2]])] = a; }
  const size = new Map<number, number>();
  for (let i = 0; i < keep.length; i += 3) { const a = root(same[keep[i]]); size.set(a, (size.get(a) ?? 0) + 1); }
  const cut = geo.clone();
  cut.setIndex(keep.filter((_, i) => size.get(root(same[keep[i - (i % 3)]]))! > 500));
  return cut;
}

/** Hair that falls on the shoulders hangs on the shoulder bones, so it is found by what it is: dark, or skin, and high up. */
function hairOrSkin(body: THREE.SkinnedMesh) {
  const map = (body.material as THREE.MeshStandardMaterial).map, pos = body.geometry.attributes.position, uv = body.geometry.attributes.uv;
  if (!map?.image) return () => false;
  const c = document.createElement("canvas"), n = (c.width = c.height = 512), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(map.image as CanvasImageSource, 0, 0, n, n);
  const px = g.getImageData(0, 0, n, n).data;
  if (!body.geometry.boundingBox) body.geometry.computeBoundingBox();
  const b = body.geometry.boundingBox!, s = b.getSize(new THREE.Vector3()), axis = s.y >= s.x && s.y >= s.z ? 1 : s.z >= s.x ? 2 : 0;
  return (i: number) => {
    if ((pos.getComponent(i, axis) - b.min.getComponent(axis)) / s.getComponent(axis) < 0.775) return false;
    const at = (Math.min(n - 1, Math.max(0, Math.floor(uv.getY(i) * n))) * n + Math.min(n - 1, Math.max(0, Math.floor(uv.getX(i) * n)))) * 4;
    return px[at] + px[at + 1] + px[at + 2] < 270 || px[at] - px[at + 2] > 55;
  };
}

/** The picture the body was made from came with lipstick. Nothing else on it is that red, so those pixels are taken back to the colour of bare lips. */
function bareFace(map: THREE.Texture) {
  const img = map.image as HTMLImageElement | ImageBitmap, c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img as CanvasImageSource, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], gr = px[i + 1], b = px[i + 2], k = Math.min(1, Math.max(0, (r - gr - 62) / 34)) * (b < 170 ? 0.8 : 0);
    if (!k) continue;
    const light = (r + gr + b) / 3 / 150; // keep the shading of the lips
    px[i] = r + (Math.min(255, 205 * light) - r) * k; px[i + 1] = gr + (Math.min(255, 142 * light) - gr) * k; px[i + 2] = b + (Math.min(255, 128 * light) - b) * k;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 8;
  t.channel = map.channel;
  return t;
}
