// The torso in the mirror, close: standing, then four moments of a walk. FIX env is passed to the page as ?arms=<n> for trying values.
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 600, height: 700 }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
const at = (x: number) => p.evaluate(`(() => { const g = __studio; g.camera.fov = 16; g.camera.updateProjectionMatrix(); g.pos.set(${x} - 5.6, 0, 7.17 - 4.25); g.yaw = Math.PI / 2; g.pitch = -0.13; g.wake(3); })()`);
await at(1.6); await p.waitForTimeout(1500); await p.screenshot({ path: O + 'r-t0.png' });
await at(2.6); await p.waitForTimeout(300); await p.keyboard.down('w'); for (let j = 1; j < 5; j++) { await p.waitForTimeout(150); await p.screenshot({ path: O + `r-t${j}.png` }); } await p.keyboard.up('w'); await b.close();
