// A printing screen (mesh in a frame) and the paper it prints on: their state maps and how they look.
import * as THREE from "three";
import { Field, brushPass, exposePass, inkPicturePass, printPass, settlePass, sprayPass } from "./sim";
import { tooth } from "./textures";
import { box } from "./world";

const SIZE = 1024; // fine enough to hold halftone dots
type P<T extends () => unknown> = ReturnType<T>;
let passes: { coat: P<typeof brushPass>; settle: P<typeof settlePass>; expose: P<typeof exposePass>; spray: P<typeof sprayPass>; print: P<typeof printPass>; picture: P<typeof inkPicturePass> } | null = null;
const ready = () => (passes ??= { coat: brushPass(), settle: settlePass(), expose: exposePass(), spray: sprayPass(), print: printPass(), picture: inkPicturePass() });
const PAPER = new THREE.Color("#f4f1e6");
const LIN = "vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }";

export class Screen {
  static W = 0.32; // the mesh inside the frame
  static H = 0.42;
  field: Field;
  group = new THREE.Group(); // lies in its own XY plane, top at +y
  stage: "bare" | "coated" | "dry" | "exposed" | "washed" | "ready" | "used" = "bare"; // used: printed with, to be washed clean
  filmRect: THREE.Vector4;
  /** Ink lying on the mesh between two heights (0..1), and how strongly. */
  ink = { color: { value: new THREE.Color("#1f8a4c") }, range: { value: new THREE.Vector3(0, 0, 0) } };
  private tick = 0;
  private r: THREE.WebGLRenderer;

  constructor(r: THREE.WebGLRenderer, aspect: number, frame: THREE.Material) {
    this.r = r;
    const long = 0.27, fw = aspect >= 1 ? long : long * aspect, fh = aspect >= 1 ? long / aspect : long, { W, H } = Screen;
    this.filmRect = new THREE.Vector4((1 - fw / W) / 2, (1 - fh / H) / 2, fw / W, fh / H);
    this.field = new Field(SIZE, SIZE);
    this.field.fill(r, 0, 0, 0, 0);
    ready();
    const mat = new THREE.MeshStandardMaterial({ map: this.field.tex, roughness: 0.8, transparent: true, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uInk = this.ink.color;
      s.uniforms.uRange = this.ink.range;
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform vec3 uInk, uRange; float gGloss = 0.0;\n${LIN}`)
        .replace("#include <map_fragment>", /* glsl */ `
          vec4 st = texture2D(map, vMapUv);
          float em = smoothstep(0.06, 0.3, st.r) * (1.0 - smoothstep(0.35, 0.75, st.a));
          float D = 1.0 - exp(-6.4 * st.b);
          vec2 th = abs(fract(vMapUv * vec2(150.0, 197.0)) - 0.5);
          float weave = 0.9 + 0.1 * smoothstep(0.15, 0.4, max(th.x, th.y));
          vec3 c = lin(vec3(0.94, 0.88, 0.5)) * weave; // yellow mesh
          vec3 emc = mix(lin(vec3(0.33, 0.69, 0.63)), lin(vec3(0.18, 0.44, 0.5)), D) * mix(1.0, 0.78, st.g); // emulsion: teal, darker once the light has set it
          c = mix(c, emc, em * min(1.0, 0.45 + st.r * 0.8));
          float a = mix(0.42, 0.97, em);
          float inked = step(uRange.x, vMapUv.y) * step(vMapUv.y, uRange.y) * uRange.z;
          c = mix(c, lin(uInk), inked * mix(0.9, 0.75, em));
          a = max(a, inked * 0.93);
          gGloss = max(st.g * em, inked);
          diffuseColor = vec4(c, a);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.2, gGloss * 0.85);");
    };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
    mesh.onBeforeRender = () => { mat.map = this.field.tex; };
    mesh.renderOrder = 2;
    this.group.add(mesh);
    const bar = 0.03, th = 0.028;
    for (const s of [-1, 1]) {
      this.group.add(box(W + bar * 2, bar, th, frame, 0, s * (H / 2 + bar / 2), th / 2 - 0.002));
      this.group.add(box(bar, H, th, frame, s * (W / 2 + bar / 2), 0, th / 2 - 0.002));
    }
  }
  uvAt(world: THREE.Vector3) {
    const p = this.group.worldToLocal(world.clone());
    return new THREE.Vector2(p.x / Screen.W + 0.5, p.y / Screen.H + 0.5);
  }
  /** The scoop coater drawn from one height to another: a full-width film of emulsion. */
  coat(v0: number, v1: number, amount: number, seed: number) {
    const u = passes!.coat.u;
    u.a.value.set(0.5, v0); u.b.value.set(0.5, v1); u.size.value.set(Screen.W, Screen.H);
    u.width.value = Screen.W * 1.02; u.load.value = 1; u.seed.value = seed; u.amount.value = amount; u.rough.value = 0.12;
    this.field.step(this.r, passes!.coat);
    u.amount.value = 0.86; u.rough.value = 1;
    if (this.stage === "bare") this.stage = "coated";
  }
  settle(dt: number, dry: number) {
    const u = passes!.settle.u;
    u.px.value.set(1 / SIZE, 1 / SIZE); u.dt.value = dt; u.dry.value = dry; u.bleed.value = 0; u.tick.value = this.tick++ * 0.137;
    this.field.step(this.r, passes!.settle);
  }
  expose(dose: number, film: THREE.Texture | null) {
    const u = passes!.expose.u;
    u.film.value = film; u.hasFilm.value = film ? 1 : 0; u.rect.value.copy(this.filmRect); u.dose.value = dose; u.soft.value = 0.0015; u.tick.value = this.tick++ * 0.137;
    this.field.step(this.r, passes!.expose);
  }
  spray(at: THREE.Vector2, power: number) {
    const u = passes!.spray.u;
    u.at.value.copy(at); u.size.value.set(Screen.W, Screen.H); u.power.value = power; u.tick.value = this.tick++ * 0.137;
    this.field.step(this.r, passes!.spray);
  }
  /** Washed back to bare mesh, for the next stencil. */
  reclaim() { this.field.fill(this.r, 0, 0, 0, 0); this.ink.range.value.set(0, 0, 0); this.stage = "bare"; }
  measure() { const [emulsion, wet, dose, open] = this.field.average(this.r); return { emulsion, wet, dose, open }; }
}

/** A sheet of paper that takes ink from a screen. */
export class Print {
  field: Field;
  mesh: THREE.Mesh;
  readonly w: number;
  readonly h: number;
  color = { value: new THREE.Color("#1f8a4c") };
  color2 = { value: new THREE.Color("#d8432b") }; // a second colour, printed over the first
  inked = false;
  /** This paper's place under the mesh, in the mesh's own 0..1. */
  rect: THREE.Vector4;
  private r: THREE.WebGLRenderer;
  private static bump: THREE.Texture | null = null;

  constructor(r: THREE.WebGLRenderer, aspect: number) {
    this.r = r;
    const long = 0.27, fw = aspect >= 1 ? long : long * aspect, fh = aspect >= 1 ? long / aspect : long, m = 0.022;
    this.w = fw + m * 2;
    this.h = fh + m * 2;
    this.rect = new THREE.Vector4((1 - this.w / Screen.W) / 2, (1 - this.h / Screen.H) / 2, this.w / Screen.W, this.h / Screen.H);
    this.field = new Field(SIZE, SIZE);
    this.field.fill(r, 0, 0, 0, 1);
    ready();
    Print.bump ??= tooth();
    const mat = new THREE.MeshStandardMaterial({ map: this.field.tex, roughness: 0.93, bumpMap: Print.bump, bumpScale: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.25 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uInk = this.color;
      s.uniforms.uInk2 = this.color2;
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform vec3 uInk, uInk2; float gInk = 0.0;\n${LIN}`)
        .replace("#include <map_fragment>", "vec4 inks = gl_FrontFacing ? texture2D(map, vMapUv) : vec4(0.0); gInk = max(inks.r, inks.g); diffuseColor.rgb = mix(lin(vec3(0.957, 0.945, 0.902)), lin(uInk), inks.r); diffuseColor.rgb = mix(diffuseColor.rgb, lin(uInk2) * mix(vec3(1.0), diffuseColor.rgb, 0.35), inks.g);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, gInk);");
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.w, this.h), mat);
    this.mesh.receiveShadow = true;
    this.mesh.onBeforeRender = () => { mat.map = this.field.tex; };
  }
  /** The blade crossed the mesh from one height to another with ink in front of it. */
  pull(screen: Screen, lo: number, hi: number, transfer: number, patchy: number, second = false) {
    const u = passes!.print.u;
    u.mesh.value = screen.field.tex; u.rect.value.copy(this.rect); u.lo.value = lo; u.hi.value = hi; u.transfer.value = transfer; u.patchy.value = patchy; u.seed.value = Math.random() * 50; u.second.value = second ? 1 : 0;
    this.field.step(this.r, passes!.print);
    this.inked = true;
  }
  picture(width = 900) {
    const h = Math.round((width * this.h) / this.w), rt = new THREE.WebGLRenderTarget(width, h, { depthBuffer: false }), u = passes!.picture.u;
    u.prev.value = this.field.tex; u.paper.value = PAPER; u.ink.value = this.color.value; u.ink2.value = this.color2.value;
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
