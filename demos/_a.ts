import { chromium } from 'playwright';
const O = process.env.OUT + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 700, height: 900 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
let n = 0; for (const [key, x, y] of [['w', 2.2, 7.17], ['s', 1.1, 7.17], ['d', 1.5, 7.5], ['a', 1.5, 6.9]] as const) {
  await p.evaluate(`(() => { const g = __studio; g.pos.set(${x} - 5.6, 0, ${y} - 4.25); g.yaw = Math.PI / 2; g.pitch = -0.08; g.wake(3); })()`); await p.waitForTimeout(500); await p.keyboard.down(key); await p.waitForTimeout(150);
  for (let j = 0; j < (key === 'w' ? 5 : 2); j++) { await p.screenshot({ path: O + `r-k${n++}.png` }); await p.waitForTimeout(40); } await p.keyboard.up(key); }
console.log(n); await b.close();
