// Makes the cyanotype preview behave like a real print. Drawn after photographs of handmade ones: the coating is
// brushed on and dries with a cloudy edge, the blue washes faintly into the whites, contact is never perfectly
// sharp, and the water leaves marks. Only the preview: the film itself stays exact.

export const PAPER_MARGIN = 30; // points of paper around the film, where the brushed edge shows

const STOPS = [[0.12, "#d3dfe3"], [0.28, "#9dbfd3"], [0.44, "#5c97bd"], [0.6, "#2a6da0"], [0.75, "#134f86"], [0.9, "#0f3f73"], [1, "#0c3161"]] as const;
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Smooth random hills, 0..1, about `cell` points across. */
function hills(w: number, h: number, cellX: number, cellY: number, seed: number) {
  const gw = Math.ceil(w / cellX) + 3, gh = Math.ceil(h / cellY) + 3, g = new Float32Array(gw * gh);
  let s = seed * 7919 + 1;
  for (let i = 0; i < g.length; i++) g[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = y / cellY, j = Math.floor(v), b = ease(v - j);
    for (let x = 0; x < w; x++) {
      const u = x / cellX, i = Math.floor(u), a = ease(u - i), k = j * gw + i;
      out[y * w + x] = (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + gw] * (1 - a) + g[k + gw + 1] * a) * b;
    }
  }
  return out;
}

/** Box blur, twice: close enough to a soft one, and quick. */
function soften(src: Float32Array, w: number, h: number, r: number) {
  const a = src.slice(), line = new Float32Array(Math.max(w, h));
  const run = (from: number, step: number, n: number) => {
    const at = (i: number) => line[i < 0 ? 0 : i >= n ? n - 1 : i];
    let sum = 0;
    for (let i = 0; i < n; i++) line[i] = a[from + i * step];
    for (let i = -r; i <= r; i++) sum += at(i);
    for (let i = 0; i < n; i++) {
      a[from + i * step] = sum / (2 * r + 1);
      sum += at(i + r + 1) - at(i - r);
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) run(y * w, 1, w);
    for (let x = 0; x < w; x++) run(x, w, h);
  }
  return a;
}

/** What the paper and the hand add, the same for every image: worked out once per size. */
function paperSheet(w: number, h: number, k: number) {
  const m = PAPER_MARGIN * k, n = w * h, H = (cx: number, cy: number, s: number) => hills(w, h, cx * k, cy * k, s);
  const wx = H(44, 44, 2), wy = H(44, 44, 3), lump = H(24, 24, 4), hair = H(110, 4, 5), miss = H(17, 17, 6), pool = H(130, 130, 7), streak = H(220, 4, 8), tide = H(150, 150, 9), lift = H(160, 160, 10), fine = H(1.6, 1.6, 11);
  const coat = new Float32Array(n), add = new Float32Array(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = (wx[i] - 0.5) * 0.75 * m, dy = (wy[i] - 0.5) * 0.75 * m;
    let near = Math.min(y + dy, h - 1 - y + dy, x + dx, w - 1 - x + dx) - m * 0.42 - Math.max(0, lump[i] - 0.55) * m * 0.9 - hair[i] * m * 0.16;
    if (miss[i] > 0.84) near -= m * 0.34; // spots the brush missed
    const c = Math.min(1, Math.max(0, near / (3.2 * k) + 0.5));
    coat[i] = c * (0.85 + 0.15 * pool[i] + 0.06 * (streak[i] - 0.5));
    add[i] = c * 0.15 * Math.exp(-(((near - 3.5 * k) / (3 * k)) ** 2)) // it pools along the edge and dries darker
      + 0.055 * Math.exp(-(((tide[i] - 0.56) / 0.012) ** 2)) * (near > -m * 0.3 ? 1 : 0) // tide marks from the wash
      + (fine[i] - 0.5) * 0.06;
    lift[i] = Math.min(1, Math.max(0, lift[i] * 1.5 - 0.55)); // where the film stood off the paper and light crept under
  }
  return { coat, add, lift };
}
let kept: { key: string; sheet: ReturnType<typeof paperSheet> } | null = null;

/** Expects the film with its clear margin, as black (0) to clear (255). `widthPt` is that whole width. */
export function makeCyanotypeFilter(widthPt: number, paperColor: string, quick: boolean) {
  const table = new Uint8ClampedArray(256 * 3), stops = [[0, hex(paperColor)], ...STOPS.map(([t, c]) => [t, hex(c)])] as [number, number[]][];
  for (let i = 0; i < 256; i++) {
    const t = i / 255, j = Math.max(1, stops.findIndex(([s]) => s >= t)), [t0, a] = stops[j - 1], [t1, b] = stops[j], f = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) table[i * 3 + c] = a[c] + (b[c] - a[c]) * f;
  }
  return function cyanotype(this: unknown, image: ImageData) {
    const { width: w, height: h, data: d } = image, n = w * h, k = w / widthPt, key = `${w}x${h}`;
    if (kept?.key !== key) kept = { key, sheet: paperSheet(w, h, k) };
    const { coat, add, lift } = kept.sheet, px = (pt: number) => Math.max(1, Math.round(pt * k));
    const film = new Float32Array(n);
    for (let i = 0; i < n; i++) film[i] = d[i * 4] / 255;
    // While something is changing, leave out the blurs: they take most of the time
    const loose = quick ? film : soften(film, w, h, px(1.5)), blue = new Float32Array(n);
    for (let i = 0; i < n; i++) blue[i] = (film[i] * (1 - lift[i]) + loose[i] * lift[i]) * coat[i] + add[i];
    const close = quick ? blue : soften(blue, w, h, px(3)), far = quick ? blue : soften(blue, w, h, px(14)); // blue let go in the wash, settled in the whites
    for (let i = 0; i < n; i++) {
      const v = Math.min(255, Math.max(0, Math.round((blue[i] + close[i] * 0.06 + far[i] * 0.09) * 255))) * 3;
      d[i * 4] = table[v];
      d[i * 4 + 1] = table[v + 1];
      d[i * 4 + 2] = table[v + 2];
      d[i * 4 + 3] = 255;
    }
  };
}
