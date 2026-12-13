// Pictures of the new room from several places. Usage: OUT=<folder> [ONLY=a,b] npx tsx room-look.ts   (dev server on 5179)
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', only = process.env.ONLY?.split(',');
const b = await chromium.launch({ channel: 'chrome', args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('LOG', m.text().slice(0, 500)));
const t0 = Date.now(); await p.goto('http://localhost:5179/?room' + (process.env.Q ?? '') + '#/studio');
await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 180000 }); console.log('opened in ms', Date.now() - t0);
// plan x, plan y, yaw (0 = toward the back wall, + = left), pitch
const V: Record<string, [number, number, number, number]> = {
  enter: [1.05, 8.9, -0.45, -0.12], tools: [3.75, 2.3, 0, -0.02], cornerTop: [1.3, 1.6, 0.9, -0.5], boardv: [9.0, 5.75, -1.5708, 0.0], middle: [1.6, 6.9, -0.75, -0.2], back: [9.9, 7.2, 0.8, -0.18], sinks: [3.4, 1.9, -0.6, -0.35], inks: [1.6, 1.8, 0.1, -0.45], press: [5.3, 4.0, 0, -0.3], window: [8.6, 3.4, -1.3, -0.25],
  mirror: [1.2, 7.17, 1.5708, -0.05], mirrorfar: [2.0, 7.17, 1.5708, -0.05], hooks: [1.9, 5.5, 1.5708, -0.1], plexi: [5.3, 4.05, Math.PI, -0.6], uv: [7.7, 6.9, Math.PI, -0.4], down: [3.2, 3.6, 0, -1.15], down2: [3.2, 3.6, 0, -1.35],
  curtain: [6.1, 7.0, Math.PI, -0.1], curtainopen: [6.1, 7.6, Math.PI, -0.1], dark: [4.9, 9.1, -2.3, -0.2], dark2: [7.1, 9.2, 2.2, -0.25], wallL: [2.4, 2.4, 1.5708, -0.02], door: [1.0, 9.0, Math.PI, -0.05], pressside: [6.4, 3.9, 0.5, -0.3], view: [9.3, 2.3, -1.5708, 0.02], haru: [10.2, 2.0, -1.5708, -0.5], viewdown: [10.25, 2.2, -1.5708, -0.75], viewside: [10.2, 0.9, -0.5, -0.1], viewup: [10.2, 2.2, -1.5708, 0.5], viewfar: [6.5, 3.6, -1.35, 0.0],
};
for (const [n, v] of Object.entries(V)) {
  if (only && !only.includes(n)) continue;
  await p.evaluate(`(() => { const g = window.__studio; g.pos.set(${v[0]} - 5.6, 0, ${v[1]} - 4.25); g.yaw = ${v[2]}; g.pitch = ${v[3]}; g.wake(2); })()`);
  await p.waitForTimeout(1400); await p.screenshot({ path: `${O}r-${n}.png` });
}
const use = (re: string) => p.evaluate(`(() => { const g = __studio; const h = g.hots.filter((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? '')); return h.length; })()`);
console.log('drawers and doors', await use('^Open$'), 'press', await use('wheel|felts'));
console.log(await p.evaluate(`(() => { const g = window.__studio, i = g.renderer.info; return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles, ms: +g.stats.ms.toFixed(1), ratio: g.ratio, textures: i.memory.textures }); })()`));
await b.close();
