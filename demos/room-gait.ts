// The walk seen from outside: side and front by turns, with a second camera. Usage: OUT=<folder> npx tsx room-gait.ts
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 500, height: 700 }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
await p.evaluate(`(() => { const g = __studio; g.pos.set(1.4 - 5.6, 0, 3.3 - 4.25); g.yaw = -Math.PI / 2; g.pitch = 0; g.wake(2); })()`); await p.waitForTimeout(500); await p.keyboard.down('w');
for (let j = 0; j < 6; j++) { await p.waitForTimeout(140);
  const u: string = await p.evaluate(`(() => { const g = __studio, c = g.camera.clone(); c.layers.set(0); c.layers.enable(1); c.fov = 26; c.aspect = 500 / 700; c.updateProjectionMatrix(); const side = ${j % 2}; c.position.set(g.pos.x + (side ? 3.6 : 0.3), 0.9, g.pos.z + (side ? 0 : 3.6)); c.lookAt(g.pos.x + 0.3, 0.8, g.pos.z); g.renderer.render(g.scene, c); return g.renderer.domElement.toDataURL('image/jpeg', 0.9); })()`);
  (await import('node:fs')).writeFileSync(O + `r-k${j}.jpg`, Buffer.from(u.split(',')[1], 'base64')); }
await p.keyboard.up('w'); await b.close();
