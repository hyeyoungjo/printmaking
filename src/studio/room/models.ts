// The shaped things (press, UV unit, fan...) are model files. While they are being tried out they live outside the
// repository, so a missing one is skipped and the room still works.
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const at = `${import.meta.env.BASE_URL}studio-props/glb/`;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export const loadModel = (name: string): Promise<GLTF | null> => loader.loadAsync(`${at}${name}.glb`).catch(() => null);

/** Loads a model, stands it on its spot at its real size, front toward +z. */
export async function stand(scene: THREE.Object3D, name: string, size: { w?: number; h?: number; d?: number }, x: number, y: number, z: number, ry = 0) {
  const gltf = await loadModel(name);
  if (!gltf) return null;
  const turn = new THREE.Group(), g = gltf.scene;
  g.rotation.y = -Math.PI / 2; // the files face +x
  turn.add(g);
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
