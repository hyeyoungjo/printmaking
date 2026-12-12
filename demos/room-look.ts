// Pictures of the new room from several places. Usage: OUT=<folder> [ONLY=a,b] npx tsx room-look.ts   (dev server on 5179)
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', only = process.env.ONLY?.split(',');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('LOG', m.text().slice(0, 500)));
await p.goto('http://localhost:5179/?room#/studio');
await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
// plan x, plan y, yaw (0 = toward the back wall, + = left), pitch
const V: Record<string, [number, number, number, number]> = {
  enter: [0.95, 7.6, -0.5, -0.12], middle: [1.5, 5.9, -0.75, -0.2], back: [9.3, 5.9, 0.85, -0.18], sinks: [4.4, 3.1, -0.5, -0.35], inks: [1.6, 1.7, 0.1, -0.45],
  press: [4.4, 3.2, 0.1, -0.35], mirror: [1.0, 6.35, 1.5708, -0.05], mirrorfar: [1.75, 6.3, 1.5708, -0.05], down: [1.9, 3, 0, -1.15], hooks: [1.7, 5.1, 1.5708, -0.1], plexi: [5.2, 3.25, Math.PI, -0.6], uv: [7.2, 5.75, Math.PI, -0.4], feet: [1.9, 3, 0, -0.8], curtain: [5.7, 5.9, Math.PI, -0.1], dark: [4.5, 7.75, -2.3, -0.2], dark2: [6.5, 7.8, 2.2, -0.25],
};
for (const [n, v] of Object.entries(V)) {
  if (only && !only.includes(n)) continue;
  await p.evaluate(`(() => { const g = window.__studio; g.pos.set(${v[0]} - 5, 0, ${v[1]} - 3.6); g.yaw = ${v[2]}; g.pitch = ${v[3]}; g.wake(2); })()`);
  await p.waitForTimeout(1400); await p.screenshot({ path: `${O}r-${n}.png` });
}
console.log(await p.evaluate(`(() => { const g = window.__studio, i = g.renderer.info; return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles, ms: +g.stats.ms.toFixed(1), ratio: g.ratio, textures: i.memory.textures }); })()`));
await b.close();
