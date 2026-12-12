// Ink as a material. A surface does not hold colours: each texel holds how much ink lies there and what that ink
// absorbs and scatters, summed over whatever inks were mixed into it. Colour is worked out only when it is looked at,
// by Kubelka and Munk's two-flux model of a pigmented film: so blue and yellow rolled together turn green, a thin film
// lets the glass show through, and a thick one is deep and opaque, all from the same numbers.
//
// The model follows Baxter, Wendt and Lin, "IMPaSTo: A Realistic, Interactive Model for Paint" (NPAR 2004): amounts
// are moved, never colours averaged; reflectance of a film of thickness d over a ground comes from K and S per band.
// Six bands of the spectrum stand in for the whole of it.
import * as THREE from "three";

export const BANDS = 6, N = 8; // per texel: K summed over the ink for each band, then S summed, then the amount itself
// Each band as a blend of the red, green and blue a screen shows: violet-blue, cyan, green, yellow, orange-red, red.
const UP = [[0, 0, 1], [0, 0.3, 0.7], [0, 1, 0], [0.5, 0.5, 0], [1, 0, 0], [1, 0, 0]];
// and the way back, the least-squares inverse of the above, so that a colour taken apart and put together is itself
const DOWN = (() => {
  const a = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const u of UP) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a[i][j] += u[i] * u[j];
  const [[p, q, r], [s, t, u], [v, w, x]] = a, det = p * (t * x - u * w) - q * (s * x - u * v) + r * (s * w - t * v);
  const inv = [[(t * x - u * w) / det, (r * w - q * x) / det, (q * u - r * t) / det], [(u * v - s * x) / det, (p * x - r * v) / det, (r * s - p * u) / det], [(s * w - t * v) / det, (q * v - p * w) / det, (p * t - q * s) / det]];
  return UP.map((band) => inv.map((row) => row[0] * band[0] + row[1] * band[1] + row[2] * band[2])); // [band][rgb]
})();

/** One unit of an ink: what it absorbs in each band, how much it scatters, and its amount (1). */
export function inkOf(hex: string, body = 1): Float32Array {
  const c = new THREE.Color(hex), rgb = [c.r, c.g, c.b], v = new Float32Array(N); // THREE.Color holds linear light
  for (let b = 0; b < BANDS; b++) {
    const R = Math.min(0.96, Math.max(0.015, UP[b][0] * rgb[0] + UP[b][1] * rgb[1] + UP[b][2] * rgb[2]));
    v[b] = ((1 - R) * (1 - R)) / (2 * R) * body; // K, from the reflectance of the ink laid on thick
  }
  v[BANDS] = body; v[BANDS + 1] = 1;
  return v;
}

const lin2srgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
/** What a film looks like on its own: its colour (linear light, premultiplied by cover) and how much it covers. */
export function look(d: Float32Array, i: number, out: number[]) {
  const h = d[i + BANDS + 1];
  if (h < 1e-4) { out[0] = out[1] = out[2] = out[3] = 0; return out; }
  const S = Math.max(1e-4, d[i + BANDS] / h), x = S * h;
  let r = 0, g = 0, bl = 0, through = 0;
  for (let b = 0; b < BANDS; b++) {
    const a = 1 + d[i + b] / h / S, bb = Math.sqrt(Math.max(1e-8, a * a - 1)), z = Math.min(12, bb * x), e = Math.exp(z), sh = (e - 1 / e) / 2, ch = (e + 1 / e) / 2;
    const R0 = sh / (a * sh + bb * ch), T = bb / (a * sh + bb * ch); // of the film alone: sent back, let through
    r += DOWN[b][0] * R0; g += DOWN[b][1] * R0; bl += DOWN[b][2] * R0; through += T * T / BANDS;
  }
  out[0] = Math.max(0, r); out[1] = Math.max(0, g); out[2] = Math.max(0, bl); out[3] = 1 - through;
  return out;
}

/** A surface with ink on it: plate, slab. Row 0 is the far edge. */
export class Film {
  readonly w: number; readonly h: number;
  /** K for bands 0 to 3; then K for bands 4 and 5, S, amount. Two arrays because that is how they go to the card. */
  readonly a: Float32Array; readonly b: Float32Array;
  /** How strongly the last roller left the ink pulled up into points, 0 to 255. */
  readonly skin: Uint8Array;
  private texA: THREE.DataTexture; private texB: THREE.DataTexture; private texS: THREE.DataTexture;
  private tmp = new Float32Array(N); private c = [0, 0, 0, 0];
  constructor(w: number, h: number) {
    this.w = w; this.h = h;
    this.a = new Float32Array(w * h * 4); this.b = new Float32Array(w * h * 4); this.skin = new Uint8Array(w * h);
    const tex = (d: Float32Array) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.texA = tex(this.a); this.texB = tex(this.b);
    this.texS = new THREE.DataTexture(this.skin, w, h, THREE.RedFormat, THREE.UnsignedByteType); this.texS.magFilter = this.texS.minFilter = THREE.NearestFilter; this.texS.needsUpdate = true;
  }
  amount(i: number) { return this.b[i * 4 + 3]; }
  /** Reads a texel into v. */
  get(i: number, v: Float32Array) { const a = this.a, b = this.b, j = i * 4; v[0] = a[j]; v[1] = a[j + 1]; v[2] = a[j + 2]; v[3] = a[j + 3]; v[4] = b[j]; v[5] = b[j + 1]; v[6] = b[j + 2]; v[7] = b[j + 3]; return v; }
  set(i: number, v: Float32Array) { const a = this.a, b = this.b, j = i * 4; a[j] = v[0]; a[j + 1] = v[1]; a[j + 2] = v[2]; a[j + 3] = v[3]; b[j] = v[4]; b[j + 1] = v[5]; b[j + 2] = v[6]; b[j + 3] = v[7]; }
  /** Adds so much of an ink to a texel. */
  add(i: number, ink: Float32Array, much: number) { const a = this.a, b = this.b, j = i * 4; a[j] += ink[0] * much; a[j + 1] += ink[1] * much; a[j + 2] += ink[2] * much; a[j + 3] += ink[3] * much; b[j] += ink[4] * much; b[j + 1] += ink[5] * much; b[j + 2] += ink[6] * much; b[j + 3] += ink[7] * much; }
  /** Keeps a share of what is there, everywhere. */
  thin(keep: number) { for (let i = 0; i < this.a.length; i++) { this.a[i] *= keep; this.b[i] *= keep; } if (keep === 0) this.skin.fill(0); this.changed(); }
  /** How much of the surface has ink on it. */
  cover() { let n = 0; for (let i = 3; i < this.b.length; i += 64) if (this.b[i] > 0.12) n++; return n / (this.b.length / 64); }
  changed() { this.texA.needsUpdate = this.texB.needsUpdate = this.texS.needsUpdate = true; }
  /** Paints the ink as a picture, for what the paper takes from it. */
  paint(ctx: CanvasRenderingContext2D) {
    const img = ctx.createImageData(this.w, this.h), d = img.data, v = this.tmp, c = this.c;
    for (let i = 0; i < this.w * this.h; i++) {
      look(this.get(i, v), 0, c);
      const k = c[3] > 1e-3 ? 1 / c[3] : 0;
      d[i * 4] = 255 * lin2srgb(Math.min(1, c[0] * k)); d[i * 4 + 1] = 255 * lin2srgb(Math.min(1, c[1] * k)); d[i * 4 + 2] = 255 * lin2srgb(Math.min(1, c[2] * k)); d[i * 4 + 3] = 255 * c[3];
    }
    ctx.putImageData(img, 0, 0);
  }
  /** The material that shows it: colour and cover from the ink itself, the way it catches light from its thickness. */
  material(mirror: THREE.Texture, gloss: number) {
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
    const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true;
    const m = new THREE.MeshPhysicalMaterial({ map: white, normalMap: flat, transparent: true, roughness: gloss, envMap: mirror, envMapIntensity: 1, depthWrite: false });
    const u = { inkA: { value: this.texA }, inkB: { value: this.texB }, inkS: { value: this.texS }, inkSize: { value: new THREE.Vector2(this.w, this.h) }, inkDown: { value: DOWN.flat() }, inkGloss: { value: gloss } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>
uniform sampler2D inkA, inkB, inkS; uniform vec2 inkSize; uniform float inkDown[18]; uniform float inkGloss;
vec3 inkN = vec3(0.0, 0.0, 1.0); float inkRough = 0.3;
ivec2 inkAt(vec2 p) { return clamp(ivec2(p), ivec2(0), ivec2(inkSize) - 1); }
// between four texels, so that neither colour nor thickness shows the grid
void inkRead(vec2 p, out vec4 a, out vec4 b) {
  vec2 q = p - 0.5, f = fract(q); ivec2 i = ivec2(floor(q));
  ivec2 i00 = inkAt(vec2(i)), i11 = inkAt(vec2(i) + 1.0); ivec2 i10 = ivec2(i11.x, i00.y), i01 = ivec2(i00.x, i11.y);
  a = mix(mix(texelFetch(inkA, i00, 0), texelFetch(inkA, i10, 0), f.x), mix(texelFetch(inkA, i01, 0), texelFetch(inkA, i11, 0), f.x), f.y);
  b = mix(mix(texelFetch(inkB, i00, 0), texelFetch(inkB, i10, 0), f.x), mix(texelFetch(inkB, i01, 0), texelFetch(inkB, i11, 0), f.x), f.y);
}
float inkHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float inkNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(inkHash(i), inkHash(i + vec2(1, 0)), f.x), mix(inkHash(i + vec2(0, 1)), inkHash(i + vec2(1, 1)), f.x), f.y); }
// how high the ink stands: its thickness, squeezed so that a film and a heap both show, and the points a roller pulled up
float inkHigh(vec2 p) {
  vec2 q = p - 0.5, f = fract(q); ivec2 i = ivec2(floor(q));
  ivec2 i00 = inkAt(vec2(i)), i11 = inkAt(vec2(i) + 1.0); ivec2 i10 = ivec2(i11.x, i00.y), i01 = ivec2(i00.x, i11.y);
  float h = mix(mix(texelFetch(inkB, i00, 0).a, texelFetch(inkB, i10, 0).a, f.x), mix(texelFetch(inkB, i01, 0).a, texelFetch(inkB, i11, 0).a, f.x), f.y);
  float s = mix(mix(texelFetch(inkS, i00, 0).r, texelFetch(inkS, i10, 0).r, f.x), mix(texelFetch(inkS, i01, 0).r, texelFetch(inkS, i11, 0).r, f.x), f.y);
  float pebble = inkNoise(p * 0.62) * 0.65 + inkNoise(p * 1.37 + 7.3) * 0.35 - 0.5;
  return 1.15 * log(1.0 + h / 2.5) + s * pebble * 0.5 * min(1.0, h * 3.0);
}`)
        .replace("#include <map_fragment>", `{
  vec2 p = vec2(vMapUv.x, 1.0 - vMapUv.y) * inkSize; vec4 a, b; inkRead(p, a, b);
  float h = b.a;
  if (h < 0.0005) discard;
  float S = max(1e-4, b.b / h), x = S * h; float K[6] = float[6](a.r, a.g, a.b, a.a, b.r, b.g);
  vec3 back = vec3(0.0); float through = 0.0;
  for (int k = 0; k < 6; k++) {
    float aa = 1.0 + K[k] / h / S, bb = sqrt(max(1e-8, aa * aa - 1.0)), z = min(12.0, bb * x), e = exp(z), sh = 0.5 * (e - 1.0 / e), ch = 0.5 * (e + 1.0 / e);
    float R0 = sh / (aa * sh + bb * ch), T = bb / (aa * sh + bb * ch);
    back += vec3(inkDown[k * 3], inkDown[k * 3 + 1], inkDown[k * 3 + 2]) * R0; through += T * T / 6.0;
  }
  float cover = clamp(1.0 - through, 0.0, 1.0);
  diffuseColor.rgb = max(back, 0.0) / max(cover, 1e-3); diffuseColor.a = cover * smoothstep(0.0005, 0.02, h);
  float e1 = 0.75; // slopes, from heights a little way off on each side
  float hx = inkHigh(p + vec2(e1, 0.0)) - inkHigh(p - vec2(e1, 0.0)), hy = inkHigh(p + vec2(0.0, e1)) - inkHigh(p - vec2(0.0, e1));
  inkN = normalize(vec3(-hx * 1.7, hy * 1.7, 1.0));
  float pulled = texelFetch(inkS, inkAt(p), 0).r;
  inkRough = mix(inkGloss, inkGloss + 0.16, pulled) ; // a heap from the knife is glassy, rolled ink is satin
}`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = inkRough;")
        .replace("#include <normal_fragment_maps>", "normal = normalize(tbn * inkN);");
    };
    return m;
  }
}
