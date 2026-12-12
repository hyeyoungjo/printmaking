// Pictures of yourself in the mirror: front while walking in, back while walking away (seen over the shoulder is not possible, so a second camera looks from behind).
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
const at = (x: number, yaw: number, pitch: number, fov = 30) => p.evaluate(`(() => { const g = __studio; g.camera.fov = ${fov}; g.camera.updateProjectionMatrix(); g.pos.set(${x} - 5.6, 0, 7.17 - 4.25); g.yaw = ${yaw}; g.pitch = ${pitch}; g.wake(3); })()`);
await at(2.7, Math.PI / 2, -0.18); await p.waitForTimeout(900); await p.screenshot({ path: O + 'r-me0.png' });
await p.keyboard.down('w'); for (let j = 1; j < 4; j++) { await p.waitForTimeout(170); await p.screenshot({ path: O + `r-me${j}.png` }); } await p.keyboard.up('w');
// the back: turn the body layer on for the player's camera and look at it from behind, through a second scene render
await p.evaluate(`(() => { const g = __studio; g.pos.set(4 - 5.6, 0, 7.17 - 4.25); g.yaw = Math.PI / 2; g.pitch = 0; g.wake(2); })()`); await p.waitForTimeout(600);
await p.evaluate(`(() => { const g = __studio, c = g.camera.clone(); c.layers.set(0); c.layers.enable(1); c.fov = 30; c.updateProjectionMatrix(); c.position.set(g.pos.x + 4.2, 1.0, g.pos.z); c.lookAt(g.pos.x, 0.85, g.pos.z); g.renderer.render(g.scene, c); window.__back = g.renderer.domElement.toDataURL('image/jpeg', 0.9); })()`);
const back: string = await p.evaluate('window.__back'); (await import('node:fs')).writeFileSync(O + 'r-meback.jpg', Buffer.from(back.split(',')[1], 'base64'));
await at(3.2, 0, -1.2, 64); await p.waitForTimeout(700); await p.screenshot({ path: O + 'r-medown.png' }); await b.close();
