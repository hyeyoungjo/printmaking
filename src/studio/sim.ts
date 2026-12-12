// What brush, sun and water do to a sheet, worked out on the graphics card in small maps.
import * as THREE from "three";

const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.3 + 7.1) * 0.3 + vnoise(p * 5.1 + 3.7) * 0.1; }
`;

/** One full-surface drawing step from textures to a texture. */
export class Pass {
  mat: THREE.ShaderMaterial;
  constructor(frag: string, uniforms: Record<string, THREE.IUniform>) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  }
  get u() { return this.mat.uniforms; }
  run(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) {
    const before = r.getRenderTarget();
    quad.material = this.mat;
    r.setRenderTarget(target);
    r.render(quad, cam);
    r.setRenderTarget(before);
  }
}

/** A map that is read and rewritten each step: two textures taking turns. */
export class Field {
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number, type: THREE.TextureDataType = THREE.UnsignedByteType, wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping) {
    this.w = w;
    this.h = h;
    const make = () => new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap, depthBuffer: false, generateMipmaps: false });
    this.a = make();
    this.b = make();
  }
  get tex() { return this.a.texture; }
  /** Runs a pass that reads this map (as `prev`) and becomes its new contents. */
  step(r: THREE.WebGLRenderer, p: Pass) {
    p.u.prev.value = this.a.texture;
    p.run(r, this.b);
    [this.a, this.b] = [this.b, this.a];
  }
  fill(r: THREE.WebGLRenderer, x: number, y: number, z: number, w: number) {
    const before = r.getRenderTarget(), c = new THREE.Color(), al = r.getClearAlpha();
    r.getClearColor(c);
    r.setClearColor(new THREE.Color(x, y, z), w);
    for (const t of [this.a, this.b]) { r.setRenderTarget(t); r.clear(true, false, false); }
    r.setClearColor(c, al);
    r.setRenderTarget(before);
  }
  /** The average of each channel, 0..1. Read back from a tiny copy, so only for now and then. */
  average(r: THREE.WebGLRenderer) {
    small ??= new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false });
    shrink.u.prev.value = this.a.texture;
    shrink.run(r, small);
    const px = new Uint8Array(8 * 8 * 4), sum = [0, 0, 0, 0];
    r.readRenderTargetPixels(small, 0, 0, 8, 8, px);
    for (let i = 0; i < px.length; i++) sum[i % 4] += px[i];
    return sum.map((s) => s / (64 * 255));
  }
  /** Nothing more will happen to this map: keep one texture, give the other back. */
  freeze() { this.b.dispose(); }
  dispose() { this.a.dispose(); this.b.dispose(); }
}
let small: THREE.WebGLRenderTarget | null = null;
const shrink = new Pass(/* glsl */ `varying vec2 vUv; uniform sampler2D prev;
  void main() { vec4 s = vec4(0.0); for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) s += texture2D(prev, (floor(vUv * 8.0) + (vec2(x, y) + 0.5) / 6.0) / 8.0); gl_FragColor = s / 36.0; }`, { prev: { value: null } });

export function canFloat(r: THREE.WebGLRenderer) {
  return r.capabilities.isWebGL2 && (r.extensions.has("EXT_color_buffer_float") || r.extensions.has("EXT_color_buffer_half_float"));
}

/* ---------- a sheet of cyanotype paper ----------
   r: sensitizer on the paper, g: how wet it is, b: light it has had (half of the channel is a full exposure),
   a: sensitizer not yet washed out. */

/** A flat brush drawn from `a` to `b`. Its bristles hold uneven amounts, and it runs dry. */
export const brushPass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec2 a, b, size; uniform float width, load, seed, amount, rough;
${NOISE}
void main() {
  vec4 s = texture2D(prev, vUv);
  vec2 p = vUv * size, pa = a * size, d = b * size - pa;
  float len = length(d);
  vec2 dir = len > 1e-5 ? d / len : vec2(0.0, 1.0), nrm = vec2(-dir.y, dir.x);
  float along = dot(p - pa, dir), u = dot(p - pa, nrm) / width + 0.5;
  float inside = step(0.0, along) * step(along, len) * smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.95, 1.0, u)); // pieces of one stroke meet without overlapping
  float bundle = vnoise(vec2(u * 46.0, seed * 9.1 + along * 14.0)) * 0.5 + vnoise(vec2(u * 13.0, seed * 3.3 + along * 5.0)) * 0.5; // tufts of hair, shifting as it drags
  float tooth = vnoise(p * 1400.0);
  float hold = load * 2.4 + 0.12 - (bundle * 0.85 + tooth * 0.45 * (1.0 - load)) * rough; // even while it is full, streaky as it empties
  float dep = smoothstep(0.0, 0.22, hold) * inside * (0.6 + 0.4 * load);
  dep *= 1.0 - 0.2 * rough * vnoise(vec2(u * 120.0, along * 40.0 + seed)); // every hair leaves its own faint line
  dep *= 1.0 + load * 0.3 * smoothstep(0.75, 1.0, abs(u - 0.5) * 2.0); // a loaded brush leaves a ridge at its edges
  float coat = s.r + dep * amount * (1.0 - s.r * 0.9);
  gl_FragColor = vec4(min(coat, 1.0), max(s.g, step(0.03, dep)), s.b, s.a);
}`, { prev: { value: null }, a: { value: new THREE.Vector2() }, b: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) }, width: { value: 0.07 }, load: { value: 1 }, seed: { value: 0 }, amount: { value: 0.86 }, rough: { value: 1 } });

/** Time passing on a sheet: fresh liquid creeps outward for a moment, wetness leaves at `dry` per second. */
export const settlePass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec2 px; uniform float dt, dry, bleed, tick;
float dith(vec2 p, float t) { p = fract(p * vec2(443.897, 441.423) + t); p += dot(p, p.yx + 19.19); return (fract((p.x + p.y) * p.x) - 0.5) / 255.0; }
void main() {
  vec4 s = texture2D(prev, vUv);
  vec4 n = (texture2D(prev, vUv + vec2(px.x, 0.0)) + texture2D(prev, vUv - vec2(px.x, 0.0)) + texture2D(prev, vUv + vec2(0.0, px.y)) + texture2D(prev, vUv - vec2(0.0, px.y))) * 0.25;
  float fresh = smoothstep(0.62, 1.0, max(s.g, n.g)) * bleed;
  s.r = mix(s.r, n.r, fresh * 0.5);
  s.g = mix(s.g, max(s.g, n.g * 0.98), fresh);
  s.g = max(0.0, s.g - (s.g > 0.6 ? 0.14 : 0.0) * dt * bleed - dry * dt + dith(vUv, tick)); // on the table it stays damp; it only dries when left to
  gl_FragColor = s;
}`, { prev: { value: null }, px: { value: new THREE.Vector2() }, dt: { value: 0 }, dry: { value: 0 }, bleed: { value: 1 }, tick: { value: 0 } });

/** Light through the film. Where the film is clear the paper gets all of it. */
export const exposePass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev, film; uniform vec4 rect; uniform float dose, hasFilm, soft, tick;
float dith(vec2 p, float t) { p = fract(p * vec2(443.897, 441.423) + t); p += dot(p, p.yx + 19.19); return (fract((p.x + p.y) * p.x) - 0.5) / 255.0; }
void main() {
  vec4 s = texture2D(prev, vUv);
  vec2 f = (vUv - rect.xy) / rect.zw;
  float t = 1.0;
  if (hasFilm > 0.5 && f.x > 0.0 && f.x < 1.0 && f.y > 0.0 && f.y < 1.0) {
    t = (texture2D(film, f).g * 2.0 + texture2D(film, f + vec2(soft, 0.0)).g + texture2D(film, f - vec2(soft, 0.0)).g + texture2D(film, f + vec2(0.0, soft)).g + texture2D(film, f - vec2(0.0, soft)).g) / 6.0;
    t = 0.015 + 0.9 * t * t; // printed black still leaks a little; clear film takes a little away
  }
  s.b = clamp(s.b + dose * t + dith(vUv, tick), 0.0, 1.0);
  gl_FragColor = s;
}`, { prev: { value: null }, film: { value: null }, rect: { value: new THREE.Vector4(0, 0, 1, 1) }, dose: { value: 0 }, hasFilm: { value: 0 }, soft: { value: 0.002 }, tick: { value: 0 } });

/** Water carrying the unexposed sensitizer away: a little everywhere, much more where it moves. */
export const washPass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec2 at, size; uniform float still, stir, radius, tick;
${NOISE}
float dith(vec2 p, float t) { p = fract(p * vec2(443.897, 441.423) + t); p += dot(p, p.yx + 19.19); return (fract((p.x + p.y) * p.x) - 0.5) / 255.0; }
void main() {
  vec4 s = texture2D(prev, vUv);
  float d = length((vUv - at) * size);
  float flow = still + stir * exp(-d * d / (radius * radius));
  s.a = clamp(s.a - flow * (0.6 + 0.8 * vnoise(vUv * 9.0)) + dith(vUv, tick), 0.0, 1.0);
  s.g = 1.0;
  gl_FragColor = s;
}`, { prev: { value: null }, at: { value: new THREE.Vector2(0.5, 0.5) }, size: { value: new THREE.Vector2(1, 1) }, still: { value: 0 }, stir: { value: 0 }, radius: { value: 0.07 }, tick: { value: 0 } });

/** Shared by the paper on the table, the paper under water and the saved picture, so they never disagree. */
export const SHEET_GLSL = /* glsl */ `
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 sheetTint(vec4 s, float ox, float over) {
  float coat = s.r, D = 1.0 - exp(-6.4 * s.b), stain = s.a;
  // before the wash: yellow-green, then green, slate blue, and a bronzed gray when it has had too much
  vec3 pre = mix(lin(vec3(0.79, 0.81, 0.16)), lin(vec3(0.47, 0.63, 0.43)), smoothstep(0.0, 0.3, D));
  pre = mix(pre, lin(vec3(0.30, 0.43, 0.55)), smoothstep(0.25, 0.75, D));
  pre = mix(pre, lin(vec3(0.46, 0.49, 0.50)), smoothstep(0.86, 1.0, D) * 0.65);
  // after: Prussian blue, paler and grayer until the air has deepened it
  float d = coat * D * (1.0 - 0.3 * over) * (0.7 + 0.3 * ox);
  vec3 blue = mix(vec3(1.0), lin(vec3(0.62, 0.76, 0.86)), smoothstep(0.0, 0.22, d));
  blue = mix(blue, lin(vec3(0.17, 0.44, 0.65)), smoothstep(0.12, 0.6, d));
  blue = mix(blue, mix(lin(vec3(0.09, 0.30, 0.52)), lin(vec3(0.045, 0.17, 0.36)), ox), smoothstep(0.5, 1.0, d));
  return mix(blue, mix(vec3(1.0), pre, min(1.0, coat * 1.2)), stain);
}`;

/** The sheet as a flat picture, for saving. */
export const picturePass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec3 paper; uniform float ox, over;
${SHEET_GLSL} ${NOISE}
void main() {
  vec3 c = lin(paper) * sheetTint(texture2D(prev, vUv), ox, over) * (0.97 + 0.06 * vnoise(vUv * 700.0));
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`, { prev: { value: null }, paper: { value: new THREE.Color("#f4f1e6") }, ox: { value: 1 }, over: { value: 0 } });

/* ---------- water in a tray ---------- r: height, g: speed, b: dye in the water */

export const wavePass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec2 px, at, pour; uniform float push, pourPush, radius, dye, fresh, time;
${NOISE}
void main() {
  vec4 s = texture2D(prev, vUv);
  vec4 l = texture2D(prev, vUv - vec2(px.x, 0.0)), r = texture2D(prev, vUv + vec2(px.x, 0.0)), u = texture2D(prev, vUv + vec2(0.0, px.y)), d = texture2D(prev, vUv - vec2(0.0, px.y));
  float avg = (l.r + r.r + u.r + d.r) * 0.25;
  float v = (s.g + (avg - s.r) * 1.6) * 0.985, h = (s.r + v) * 0.998;
  float da = length(vUv - at), dp = length(vUv - pour);
  h += push * exp(-da * da / (radius * radius));
  h += pourPush * exp(-dp * dp / 0.0012) * (0.5 + vnoise(vec2(time * 31.0, 1.0)));
  // dye spreads, drifts away from where fresh water lands, and thins as the tray overflows
  float c = mix(s.b, (l.b + r.b + u.b + d.b) * 0.25, 0.6);
  vec2 away = normalize(vUv - pour + 1e-4) * fresh * 0.6;
  c = mix(c, texture2D(prev, vUv - away * px * 3.0).b, min(1.0, fresh * 2.0) * 0.5);
  c += dye * exp(-da * da / (radius * radius * 4.0));
  c *= 1.0 - fresh * 0.02;
  gl_FragColor = vec4(h, v, clamp(c, 0.0, 1.0), 1.0);
}`, { prev: { value: null }, px: { value: new THREE.Vector2() }, at: { value: new THREE.Vector2(0.5, 0.5) }, pour: { value: new THREE.Vector2(0.5, 0.8) }, push: { value: 0 }, pourPush: { value: 0 }, radius: { value: 0.06 }, dye: { value: 0 }, fresh: { value: 0 }, time: { value: 0 } });

/* ---------- a printing screen ----------
   r: emulsion in the mesh, g: wet, b: light it has had, a: how much of the emulsion has been washed out. */

/** A jet of water. Emulsion the light never hardened lets go; thin or underexposed emulsion goes with it. */
export const sprayPass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec2 at, size; uniform float power, radius, tick;
${NOISE}
float dith(vec2 p, float t) { p = fract(p * vec2(443.897, 441.423) + t); p += dot(p, p.yx + 19.19); return (fract((p.x + p.y) * p.x) - 0.5) / 255.0; }
void main() {
  vec4 s = texture2D(prev, vUv);
  vec2 d = (vUv - at) * size;
  float hit = exp(-dot(d, d) / (radius * radius)) + 0.25 * exp(-(d.x * d.x) / (radius * radius * 0.6)) * step(d.y, 0.0) * exp(d.y * 6.0); // and what runs down from it
  float hard = smoothstep(0.3, 0.62, 1.0 - exp(-6.4 * s.b)) * smoothstep(0.2, 0.5, s.r);
  s.a = clamp(s.a + power * hit * (1.0 - hard * 0.985) * (0.7 + 0.6 * vnoise(vUv * 60.0)) + dith(vUv, tick), 0.0, 1.0);
  s.g = max(s.g, min(1.0, hit * 3.0));
  gl_FragColor = s;
}`, { prev: { value: null }, at: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) }, power: { value: 0 }, radius: { value: 0.03 }, tick: { value: 0 } });

/** Ink pushed through the open mesh onto the paper below, in the band the blade just crossed. r: ink on the paper. */
export const printPass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev, mesh; uniform vec4 rect; uniform float lo, hi, transfer, patchy, seed, second;
${NOISE}
void main() {
  vec4 s = texture2D(prev, vUv);
  vec2 m = rect.xy + vUv * rect.zw;
  vec4 ms = texture2D(mesh, m);
  float open = max(smoothstep(0.3, 0.6, ms.a), 1.0 - smoothstep(0.08, 0.28, ms.r)) * step(0.0, m.x) * step(m.x, 1.0); // bare mesh prints too
  float band = step(lo, m.y) * (1.0 - step(hi, m.y)); // each piece of the pull ends where the next begins
  float n = vnoise(vec2(m.x * 260.0, m.y * 30.0 + seed)) * 0.6 + vnoise(m * 90.0 + seed) * 0.4;
  float t = transfer * (1.0 - patchy * smoothstep(0.3, 0.7, n)) * (0.93 + 0.07 * vnoise(m * 700.0));
  if (second > 0.5) s.g = min(1.0, s.g + open * band * t * (1.0 - s.g * 0.55)); // g: the second colour, over the first
  else s.r = min(1.0, s.r + open * band * t * (1.0 - s.r * 0.55));
  gl_FragColor = s;
}`, { prev: { value: null }, mesh: { value: null }, rect: { value: new THREE.Vector4(0, 0, 1, 1) }, lo: { value: 0 }, hi: { value: 0 }, transfer: { value: 1 }, patchy: { value: 0 }, seed: { value: 0 }, second: { value: 0 } });

/** A screen print as a flat picture, for saving. */
export const inkPicturePass = () => new Pass(/* glsl */ `
varying vec2 vUv; uniform sampler2D prev; uniform vec3 paper, ink, ink2;
${NOISE}
void main() {
  vec4 st = texture2D(prev, vUv);
  float c = st.r;
  vec3 col = mix(pow(paper, vec3(2.2)), pow(ink, vec3(2.2)) * (0.94 + 0.1 * vnoise(vUv * 500.0)), c);
  col = mix(col, pow(ink2, vec3(2.2)) * mix(vec3(1.0), col, 0.35) * (0.94 + 0.1 * vnoise(vUv * 430.0)), st.g); // ink is a little see-through: the first colour shows in the second
  col *= 0.97 + 0.06 * vnoise(vUv * 700.0);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`, { prev: { value: null }, paper: { value: new THREE.Color("#f4f1e6") }, ink: { value: new THREE.Color("#1f8a4c") }, ink2: { value: new THREE.Color("#d8432b") } });
