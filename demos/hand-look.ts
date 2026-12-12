// Close pictures of the hand on each tool at the inking table. OUT=dir npx tsx demos/hand-look.ts
import { chromium } from 'playwright';
const OUT = process.env.OUT ?? '/tmp';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio' ); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
const wait = (ms: number) => p.waitForTimeout(ms);
const act = (re: string, i = 0) => p.evaluate(`(() => { const g = __studio, h = g.hots.filter((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? ''))[${i}]; if (!h) return false; h.use(); return true; })()`);
type P3 = [number, number, number];
const px = (q: P3) => p.evaluate(`(() => { const g = __studio, v = g.camera.position.clone().set(${q[0]}, ${q[1]}, ${q[2]}).project(g.camera), r = g.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; })()`) as Promise<[number, number]>;
const on = (where: 'P' | 'S', x: number, z: number) => p.evaluate(`(() => { const d = __studio.scene.userData.plexi, v = d[${JSON.stringify(where)}].clone(); v.x += ${x}; v.y += d.thick + 0.002; v.z += ${z}; d.G.localToWorld(v); return [v.x, v.y, v.z]; })()`) as Promise<P3>;
await act('Ink the plexiglass plate'); await wait(1600);
await act('on the slab', 6);
for (const [n, t] of [['knife-a', 500], ['knife-b', 450], ['knife-c', 300]] as const) { await wait(t); await p.screenshot({ path: `${OUT}/${n}.png` }); }
await wait(2000);
const a = await px(await on('S', -0.05, 0)), c = await px(await on('S', 0.08, 0.03));
await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move(c[0], c[1], { steps: 12 }); await wait(300);
await p.screenshot({ path: `${OUT}/roller.png` });
await p.mouse.up();
await b.close();
