// Uses the room as a visitor would: aims with the middle of the view, clicks, and times every frame while things move.
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
const at = (x: number, y: number, yaw: number, pitch: number) => p.evaluate(`(() => { const g = __studio; g.pos.set(${x} - 5.6, 0, ${y} - 4.25); g.yaw = ${yaw}; g.pitch = ${pitch}; g.wake(1); g.findAim(); })()`);
const click = async (n: string, ms: number) => {
  await p.waitForTimeout(400); const label = await p.evaluate(`__studio.hud.prompt`);
  await p.evaluate(`(() => { window.__t = []; let last = performance.now(); const f = (x) => { window.__t.push(x - last); last = x; if (window.__t.length < 600) requestAnimationFrame(f); }; requestAnimationFrame(f); __studio.use(); })()`);
  await p.waitForTimeout(ms * 0.45); await p.screenshot({ path: `${O}r-${n}a.png` }); await p.waitForTimeout(ms * 0.55 + 250); await p.screenshot({ path: `${O}r-${n}b.png` });
  const t: number[] = await p.evaluate(`window.__t.slice(2, Math.round(${ms} / 16))`); console.log(n, JSON.stringify(label), 'frames', t.length, 'avg', (t.reduce((a, c) => a + c, 0) / t.length).toFixed(1), 'worst', Math.max(...t).toFixed(1));
};
await at(1.75, 3.0, Math.PI / 2, -0.62); await click('drawer', 500);
await at(2.0, 1.75, 0.35, -0.75); await click('door', 500);
await at(6.25, 4.05, 0, -0.42); await click('felt', 900);
await at(5.3, 4.3, 0, -0.38); await click('wheel', 4400);
await at(6.25, 4.05, 0.3, -0.42); await p.waitForTimeout(500); await p.screenshot({ path: `${O}r-through.png` });
await at(3.0, 6.75, Math.PI, -0.75); await click('rack', 1100);
// walking: frame times along the long aisle and through the curtain
await at(1.4, 7.0, -Math.PI / 2, -0.1); await p.evaluate(`(() => { window.__t = []; let last = performance.now(); const f = (x) => { window.__t.push(x - last); last = x; if (window.__t.length < 400) requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
await p.keyboard.down('w'); await p.waitForTimeout(3000); await p.keyboard.up('w'); const w: number[] = await p.evaluate(`window.__t.slice(2, 170)`); console.log('walk avg', (w.reduce((a, c) => a + c, 0) / w.length).toFixed(1), 'worst', Math.max(...w).toFixed(1));
await b.close();
