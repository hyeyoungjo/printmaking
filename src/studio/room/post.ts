// Shade where things meet. Light that has bounced round a room reaches less into corners, under rims and where
// one thing stands on another; without that everything looks as if it floated a little above everything else. This
// draws the frame, works that shade out from how deep and which way each point lies, and lays it over.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import type { Game } from "../game";

export function shade(game: Game) {
  const r = game.renderer, gl = r.getContext(), info = gl.getExtension("WEBGL_debug_renderer_info"), name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  if (/swiftshader|llvmpipe|software/i.test(name)) return; // without a graphics card this would cost more than it gives
  const size = r.getSize(new THREE.Vector2()), target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(r, target), ao = new GTAOPass(game.scene, game.camera, size.x, size.y);
  ao.updateGtaoMaterial({ radius: 0.22, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1.5, rings: 2, samples: 12 });
  // Things laid over other things without depth of their own (baked shade, ink films, soft shadows, sheets of glass)
  // are not part of the room's shape: they stay out of the picture the shade is worked out from.
  const shape = ao as unknown as { _overrideVisibility: () => void; _restoreVisibility: () => void }, hide = shape._overrideVisibility.bind(ao), show = shape._restoreVisibility.bind(ao), laid: THREE.Object3D[] = [];
  shape._overrideVisibility = () => { hide(); game.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (o.visible && m && !Array.isArray(m) && m.depthWrite === false) { o.visible = false; laid.push(o); } }); };
  shape._restoreVisibility = () => { show(); for (const o of laid) o.visible = true; laid.length = 0; };
  ao.blendIntensity = 0.9;
  const dbg = /aodbg=(\d)/.exec(location.search); if (dbg) ao.output = Number(dbg[1]);
  composer.addPass(new RenderPass(game.scene, game.camera)); if (!/ao=0/.test(location.search)) composer.addPass(ao); composer.addPass(new OutputPass());
  game.post = { render: () => composer.render(), size: (w, h, ratio) => { composer.setPixelRatio(ratio); composer.setSize(w, h); } };
  const el = r.domElement.parentElement!;
  game.post.size(el.clientWidth || 1, el.clientHeight || 1, r.getPixelRatio());
}
