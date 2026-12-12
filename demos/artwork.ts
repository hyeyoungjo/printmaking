// Builds the artwork on the home page as a real project, with the app's own layers, and prints it four ways.
// Usage: npx tsx artwork.ts   (dev server on 5179)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://localhost:5179/');
const out: Record<string, string> = await page.evaluate(`(async () => {
  const store = await import('/src/projects/store.ts'), { artBlob } = await import('/src/art/art.ts');
  const { renderSheet } = await import('/src/film/render.ts'), { DEFAULT_LOOK } = await import('/src/film/types.ts'), { makePrintFilter } = await import('/src/film/processing.ts');
  const W = 612, H = 792, get = async (u) => store.urlFor(await (await fetch(u)).blob());
  const photo = await get('/samples/haru-and-me.jpg'), mask = await get('/demos/teaser/mask.png');
  const layer = (o) => ({ id: Math.random().toString(36).slice(2), maskSrc: null, x: 0, y: 0, width: W, height: H, rotation: 0, flipX: false, negative: false, visible: true, look: DEFAULT_LOOK, ...o });
  const art = (name, a, o = {}) => layer({ name, art: a, src: store.urlFor(artBlob(a)), width: a.w, height: a.h, ...o });
  const pattern = (name, kind, w, h, size, weight, seed, o) => art(name, { type: 'pattern', w, h, fill: false, spec: { kind, size, weight, seed } }, o);
  const st = (brush, size, symmetry, points, color = '#000') => ({ brush, size, symmetry, points, color });
  const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  // Sprigs that grow out of the bottom corners and close over the lower edge of the portrait
  const sprig = (x, y, len, ang, bend) => curve(26, (t) => { const a = ang + bend * t; return [x + Math.cos(a) * len * t, y + Math.sin(a) * len * t]; });
  const garden = [];
  for (const [x, y, len, ang, bend, z] of [[306,800,170,-1.75,.5,15],[250,800,215,-2.0,-.35,17],[180,805,235,-1.95,-.5,18],[110,805,255,-1.75,-.35,17],[45,800,250,-1.5,-.12,15],[0,700,150,-1.2,.5,13],[306,805,95,-2.6,.3,15],[215,806,120,-2.75,.4,15]])
    garden.push(st('leaves', z, 'vertical', sprig(x, y, len, ang, bend)));
  for (const [x, y, r] of [[150,668,30],[66,735,24],[232,742,27]]) for (let i = 0; i < 9; i++) { // daisies
    const a = (i / 9) * Math.PI * 2; garden.push(st('pen', r * .42, 'vertical', [[x + Math.cos(a) * r * .42, y + Math.sin(a) * r * .42], [x + Math.cos(a) * r, y + Math.sin(a) * r]]));
  }
  const frame = [st('lace', 9, 'vertical', [[306, 17], [17, 17], [17, 775]]), st('pen', 2.2, 'vertical', [[306, 8], [8, 8], [8, 784], [306, 784]].flatMap((p, i, a) => i ? curve(12, (t) => [a[i-1][0] + (p[0]-a[i-1][0]) * t, a[i-1][1] + (p[1]-a[i-1][1]) * t]) : [p]))];
  const look = (o) => ({ ...DEFAULT_LOOK, levels: { black: 12, mid: .42, white: 226 }, localContrast: .35, mix: { r: .25, g: 0, b: -.1 }, cutout: { on: true, edge: 0, soft: 1, strokes: [] }, ...o });
  const head = { x: 22, y: 92, width: 570, height: 760 };
  const make = (negative, tones) => [
    // the ornament drawn in the video with a single stroke
    art('Pattern', { type: 'pattern', w: W, h: H, fill: true, spec: { kind: 'custom', size: .4, weight: .4, seed: 1, tile: { layout: 'grid',
      strokes: [{ brush: 'leaves', color: '#000', size: 5, symmetry: '8', points: [[53,44],[55.5,39],[58,34],[62.5,30],[67,26],[68.5,20],[70,14],[66,10.5],[62,7],[57.5,8],[53,9]] }] } } }),
    pattern('Halo', 'mandala', 590, 590, 1, .42, 8, { x: 11, y: 22 }),
    layer({ name: 'Haru and me', src: photo, maskSrc: mask, negative, look: look({ ...(tones && { tones }), ...(negative && { saturation: 0 }) }), ...head }),
    art('Garden', { type: 'drawing', w: W, h: H, fill: false, strokes: garden }),
    art('Lace', { type: 'drawing', w: W, h: H, fill: false, strokes: frame }),
  ];
  const extras = { mirror: false, strip: false, marks: false };
  const shot = async (layers, background, print) => {
    const c = await renderSheet({ layers, background, sheetW: W, sheetH: H, extras }, 130);
    if (print) { const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height); makePrintFilter(print)(d); x.putImageData(d, 0, 0); }
    return c.toDataURL('image/jpeg', .88);
  };
  const dots = { tone: 'halftone', threshold: 128, halftone: { lpi: 26, angle: 22.5, shape: 'dot' } }, paperColor = '#F6F5F0';
  const cyan = make(true), red = make(false, dots);
  const settings = { process: 'cyanotype', paper: 'letter', background: 'white', mirror: false, inkColor: '#1F8A4C', paperColor };
  const file = await store.toFile({ id: 'example', name: 'Haru in the garden', updated: 0, thumb: null, settings, sheet: { id: 's', orientation: 'portrait', auto: false, layers: cyan } });
  const b64 = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  return { collage: await shot(make(false), '#fff'), film: await shot(cyan, '#fff'), positive: await shot(red, '#fff'), cyanotype: await shot(cyan, '#fff', { process: 'cyanotype', inkColor: '#123E6B', paperColor }),
    screen: await shot(red, '#fff', { process: 'screen', inkColor: '#D8432B', paperColor }), file: await b64(file) };
})()`);
for (const [k, v] of Object.entries(out)) writeFileSync(k === 'file' ? 'teaser/example.printmaking' : `teaser/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'));
await browser.close();
