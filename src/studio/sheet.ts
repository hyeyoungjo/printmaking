// One sheet of cyanotype paper: its state map, how it looks, and what can be done to it.
import * as THREE from "three";
import { Field, SHEET_GLSL, brushPass, exposePass, picturePass, settlePass, washPass } from "./sim";
import { tooth } from "./textures";

const SIZE = 512;
let passes: { brush: ReturnType<typeof brushPass>; settle: ReturnType<typeof settlePass>; expose: ReturnType<typeof exposePass>; wash: ReturnType<typeof washPass>; picture: ReturnType<typeof picturePass> } | null = null;
let bump: THREE.Texture | null = null;
const PAPER = new THREE.Color("#f4f1e6");

/** Distance in from a torn edge, in meters; below zero is where the fibers have come away. */
export const DECKLE_GLSL = /* glsl */ `
float deckle(vec2 uv, vec2 size) {
  vec2 p = uv * size;
  float d = min(min(p.x, size.x - p.x), min(p.y, size.y - p.y));
  float fine = fract(sin(dot(floor(p * 900.0), vec2(12.9898, 78.233))) * 43758.5453);
  float slow = sin(p.x * 170.0 + sin(p.y * 61.0) * 2.0) * sin(p.y * 210.0 + sin(p.x * 47.0) * 2.0) * 0.5 + 0.5;
  return d - (0.0006 + 0.0024 * slow + 0.0012 * fine);
}`;

export type Stage = "blank" | "coated" | "dry" | "exposed" | "washed" | "done";

export class Sheet {
  field: Field;
  mesh: THREE.Mesh;
  stage: Stage = "blank";
  readonly w: number;
  readonly h: number;
  /** Where the film lies on the paper, in the paper's own 0..1: x, y, width, height. */
  readonly filmRect: THREE.Vector4;
  look = { ox: { value: 0 }, over: { value: 0 } };
  private tick = 0;
  private r: THREE.WebGLRenderer;

  /** `deckle`: the soft uneven edge of paper that was torn, not cut. */
  constructor(r: THREE.WebGLRenderer, aspect: number, deckle = false) {
    this.r = r;
    const long = 0.27, fw = aspect >= 1 ? long : long * aspect, fh = aspect >= 1 ? long / aspect : long, m = 0.028;
    this.w = fw + m * 2;
    this.h = fh + m * 2;
    this.filmRect = new THREE.Vector4(m / this.w, m / this.h, fw / this.w, fh / this.h);
    this.field = new Field(SIZE, SIZE);
    this.field.fill(r, 0, 0, 0, 1);
    passes ??= { brush: brushPass(), settle: settlePass(), expose: exposePass(), wash: washPass(), picture: picturePass() };
    bump ??= tooth();
    const mat = new THREE.MeshStandardMaterial({ map: this.field.tex, color: PAPER, roughness: 0.93, bumpMap: bump, bumpScale: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.25 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uOx = this.look.ox;
      s.uniforms.uOver = this.look.over;
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform float uOx, uOver; float gWet = 0.0;\n${SHEET_GLSL}\n${DECKLE_GLSL}`)
        .replace("#include <map_fragment>", (deckle ? `if (deckle(vMapUv, vec2(${this.w.toFixed(4)}, ${this.h.toFixed(4)})) < 0.0) discard;\n` : "") + "vec4 st = texture2D(map, vMapUv); if (gl_FrontFacing) { gWet = st.g; diffuseColor.rgb *= sheetTint(st, uOx, uOver) * (1.0 - 0.12 * gWet); }")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, gWet * 0.7);");
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.w, this.h), mat);
    this.mesh.receiveShadow = true;
    this.mesh.onBeforeRender = () => { mat.map = this.field.tex; }; // the two textures take turns
  }

  /** A point of the world, as a place on the paper (0..1), or null when it is off the sheet. */
  uvAt(world: THREE.Vector3, slack = 0.25) {
    const p = this.mesh.worldToLocal(world.clone()), u = p.x / this.w + 0.5, v = p.y / this.h + 0.5;
    return u < -slack || u > 1 + slack || v < -slack || v > 1 + slack ? null : new THREE.Vector2(u, v);
  }

  stroke(a: THREE.Vector2, b: THREE.Vector2, width: number, load: number, seed: number) {
    const u = passes!.brush.u;
    u.a.value.copy(a); u.b.value.copy(b); u.size.value.set(this.w, this.h);
    u.width.value = width; u.load.value = load; u.seed.value = seed;
    this.field.step(this.r, passes!.brush);
    if (this.stage === "blank") this.stage = "coated";
  }
  /** Time passing: `dry` is how much wetness leaves per second. */
  settle(dt: number, dry = 0, bleed = 1) {
    const u = passes!.settle.u;
    u.px.value.set(1 / SIZE, 1 / SIZE); u.dt.value = dt; u.dry.value = dry; u.bleed.value = bleed; u.tick.value = this.tick++ * 0.137;
    this.field.step(this.r, passes!.settle);
  }
  expose(dose: number, film: THREE.Texture | null, soft: number) {
    const u = passes!.expose.u;
    u.film.value = film; u.hasFilm.value = film ? 1 : 0; u.rect.value.copy(this.filmRect); u.dose.value = dose; u.soft.value = soft; u.tick.value = this.tick++ * 0.137;
    this.field.step(this.r, passes!.expose);
  }
  wash(at: THREE.Vector2, still: number, stir: number) {
    const u = passes!.wash.u;
    u.at.value.copy(at); u.size.value.set(this.w, this.h); u.still.value = still; u.stir.value = stir; u.tick.value = this.tick++ * 0.137;
    this.field.step(this.r, passes!.wash);
  }
  /** Average sensitizer, wetness, exposure and unwashed stain over the whole sheet. */
  measure() { const [coat, wet, dose, stain] = this.field.average(this.r); return { coat, wet, dose, stain }; }

  /** The print as a picture file. */
  picture(width = 900) {
    const h = Math.round((width * this.h) / this.w), rt = new THREE.WebGLRenderTarget(width, h, { depthBuffer: false });
    const u = passes!.picture.u;
    u.prev.value = this.field.tex; u.ox.value = this.look.ox.value; u.over.value = this.look.over.value; u.paper.value = PAPER;
    passes!.picture.run(this.r, rt);
    const px = new Uint8Array(width * h * 4);
    this.r.readRenderTargetPixels(rt, 0, 0, width, h, px);
    rt.dispose();
    const c = document.createElement("canvas");
    c.width = width;
    c.height = h;
    const ctx = c.getContext("2d")!, img = ctx.createImageData(width, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * width * 4, (h - y) * width * 4), y * width * 4);
    ctx.putImageData(img, 0, 0);
    return c.toDataURL("image/jpeg", 0.92);
  }
  dispose() { this.field.dispose(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
