// A mirror: the room drawn a second time from behind the glass, only while it is in view and near.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { MIRROR_ONLY } from "./avatar";

export function mirror(w: number, h: number) {
  const m = new Reflector(new THREE.PlaneGeometry(w, h), { textureWidth: 640, textureHeight: Math.round(640 * h / w), clipBias: 0.002, multisample: 4, color: 0xb9bbb9 });
  const behind = new THREE.PerspectiveCamera();
  behind.layers.enable(MIRROR_ONLY); // it sees the whole you; your own eyes' layer stays off
  m.getReflectionCamera = () => behind;
  const draw = m.onBeforeRender, at = new THREE.Vector3(), eye = new THREE.Vector3();
  m.onBeforeRender = function (this: Reflector, ...a) {
    m.getWorldPosition(at);
    if (eye.setFromMatrixPosition(a[2].matrixWorld).distanceTo(at) < 6.5) draw.apply(this, a);
  } as typeof draw;
  return m;
}
