// Run in the page (served by Vite): the glove alone, in each hold, from six sides, with a rod where the handle sits.
import * as THREE from "three";
import { buildGlove, type Hold } from "../src/studio/room/glove";
export async function show(game: { camera: THREE.Camera; scene: THREE.Scene; renderer: THREE.WebGLRenderer; wake: (n: number) => void }) {
  const rig = new THREE.Group(), views = [[0, 0, 0], [-1.57, 0, 0], [0, 1.57, 0], [1.57, 0, 0], [0, 3.14, 0], [0, -1.57, 0]];
  const holds: Hold[] = ["fist", "light", "flat"];
  for (const [r, h] of holds.entries()) for (const [c, v] of views.entries()) {
    const glove = buildGlove(); await glove.ready;
    const seat = glove.hold(h), pivot = new THREE.Group(), rod = new THREE.Mesh(new THREE.CylinderGeometry(h === "fist" ? 0.014 : 0.004, h === "fist" ? 0.014 : 0.004, 0.2, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#c9a36a" }));
    rod.position.copy(seat); glove.group.add(rod); glove.group.position.set(0, -0.06, 0);
    pivot.add(glove.group); pivot.rotation.set(v[0], v[1], v[2]); pivot.position.set((c - 2.5) * 0.2, (1 - r) * 0.22, -0.75);
    rig.add(pivot);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), new THREE.MeshStandardMaterial({ color: "#cfd6dc", roughness: 1 })); back.position.z = -1.1; rig.add(back);
  game.camera.add(rig); game.scene.add(game.camera); game.wake(1);
}
