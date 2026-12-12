// The shaped things (press, UV unit, fan...) are model files. While they are being tried out they live outside the
// repository, so a missing one is skipped and the room still works.
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const at = `${import.meta.env.BASE_URL}studio-props/glb/`;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadModel = (name: string): Promise<GLTF | null> => loader.loadAsync(`${at}${name}.glb`).catch(() => null);

/** Loads a model, stands it on its spot at its real size, front toward +z. */
export async function stand(scene: THREE.Object3D, name: string, size: { w?: number; h?: number; d?: number }, x: number, y: number, z: number, ry = 0, square = false) {
  const gltf = await loadModel(name);
  if (!gltf) return null;
  const turn = new THREE.Group(), g = gltf.scene;
  g.rotation.y = -Math.PI / 2; // the files face +x
  turn.add(g);
  if (square) g.rotation.y += straighten(g);
  turn.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(turn), s = b.getSize(new THREE.Vector3());
  const k = size.h ? size.h / s.y : size.w ? size.w / s.x : size.d! / s.z;
  g.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  turn.scale.setScalar(k);
  turn.position.set(x, y, z);
  turn.rotation.y = ry;
  turn.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; } });
  scene.add(turn);
  return turn;
}

/** A model made from a picture taken at an angle comes out turned a little. The turn that gives it the smallest footprint sets it straight. */
function straighten(g: THREE.Object3D) {
  g.updateMatrixWorld(true);
  const pts: [number, number][] = [], v = new THREE.Vector3();
  g.traverse((o) => {
    const p = (o as THREE.Mesh).geometry?.attributes.position;
    if (p) for (let i = 0, step = Math.max(1, Math.floor(p.count / 6000)); i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push([v.x, v.z]); }
  });
  let best = 0, area = Infinity;
  for (let d = -44; d <= 44; d += 0.5) {
    const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    let x0 = 9e9, x1 = -9e9, z0 = 9e9, z1 = -9e9;
    for (const [x, z] of pts) { const X = x * c + z * s, Z = z * c - x * s; x0 = Math.min(x0, X); x1 = Math.max(x1, X); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); }
    if ((x1 - x0) * (z1 - z0) < area) { area = (x1 - x0) * (z1 - z0); best = a; }
  }
  return best;
}
