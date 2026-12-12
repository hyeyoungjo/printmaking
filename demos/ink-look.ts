// Close looks at ink on the slab: a knife-load, a second colour, rolling out, the plate. OUT=dir npx tsx demos/ink-look.ts
import { chromium } from 'playwright';
const OUT = process.env.OUT ?? '/tmp', KIND = process.env.KIND ?? 'plexi';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
const wait = (ms: number) => p.waitForTimeout(ms);
const act = (re: string, i = 0) => p.evaluate(`(() => { const g = __studio, h = g.hots.filter((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? ''))[${i}]; if (!h) return false; h.use(); return true; })()`);
type P3 = [number, number, number];
const px = (q: P3) => p.evaluate(`(() => { const g = __studio, v = g.camera.position.clone().set(${q[0]}, ${q[1]}, ${q[2]}).project(g.camera), r = g.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; })()`) as Promise<[number, number]>;
const on = (where: 'P' | 'S', x: number, z: number) => p.evaluate(`(() => { const d = __studio.scene.userData[${JSON.stringify(KIND)}], v = d[${JSON.stringify(where)}].clone(); v.x += ${x}; v.y += d.thick + 0.002; v.z += ${z}; d.G.localToWorld(v); return [v.x, v.y, v.z]; })()`) as Promise<P3>;
const drag = async (pts: P3[], ms = 420) => { const s: [number, number][] = []; for (const q of pts) s.push(await px(q)); await p.mouse.move(s[0][0], s[0][1], { steps: 6 }); await p.mouse.down(); for (let i = 1; i < s.length; i++) await p.mouse.move(s[i][0], s[i][1], { steps: Math.max(4, Math.round(ms / 16 / (s.length - 1))) }); await p.mouse.up(); };
/** Brings the eye down close to the slab, off to one side, the way one leans in to look. */
const close = (n: string) => p.evaluate(`(() => { const g = __studio, d = g.scene.userData[${JSON.stringify(KIND)}], c = d.S.clone(); c.y = 0; d.G.localToWorld(c); const e = d.S.clone(); e.x += 0.03; e.y = ${Number(process.env.EYE ?? 0.3)}; e.z += ${Number(process.env.EYE ?? 0.3)}; d.G.localToWorld(e); g.camera.position.copy(e); g.camera.lookAt(c); g.renderer.render(g.scene, g.camera); })()`).then(() => p.screenshot({ path: `${OUT}/${n}-close.png` }));
const shot = async (n: string) => { await wait(350); await p.screenshot({ path: `${OUT}/${n}.png` }); if (process.env.CLOSE) await close(n); };
await act(KIND === 'plexi' ? 'Ink the plexiglass plate' : 'Ink the gel plate'); await wait(1600);
await act('on the slab', Number(process.env.A ?? 6)); await wait(700); await shot('1-knife'); await wait(1100);
await act('on the slab', Number(process.env.B ?? 1)); await wait(1800); await shot('2-two');
const action = (id: string) => p.evaluate(`__studio.station.action(${JSON.stringify(id)})`);
if (process.env.KNIFE) { // work the two inks together with the knife first
  await action('knife'); await wait(700);
  const k = (() => { let q = 3; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < Number(process.env.KNIFE); i++) { const x = -0.06 + k() * 0.12, z = -0.05 + k() * 0.1; await drag(i % 2 ? [await on('S', x + 0.07, z), await on('S', x - 0.06, z + 0.03)] : [await on('S', x - 0.07, z + 0.02), await on('S', x + 0.06, z - 0.02)], 500); if (i === 1) await shot('2b-knife'); }
  await shot('2c-knifed'); await action('knife'); await wait(500);
}
const rows = [-0.07, 0.0, 0.07, -0.035, 0.035];
for (const z of rows.slice(0, 2)) await drag([await on('S', -0.14, z), await on('S', 0.14, z), await on('S', -0.14, z)], 700);
await shot('3-first-passes');
const rnd = (() => { let q = 7; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
for (let k = 0; k < Number(process.env.N ?? 26); k++) { const z = -0.08 + rnd() * 0.16, x = -0.1 + rnd() * 0.2, tall = k % 3 === 2; await drag(tall ? [await on('S', x, -0.1), await on('S', x + 0.03, 0.1), await on('S', x, -0.1)] : [await on('S', -0.14, z), await on('S', 0.14, z + 0.02), await on('S', -0.14, z)], 380); }
await shot('4-rolled');
const d: { pw: number; ph: number } = await p.evaluate(`(({ pw, ph }) => ({ pw, ph }))(__studio.scene.userData[${JSON.stringify(KIND)}])`);
for (let r = 0; r < 3; r++) { const x = -d.pw * 0.3 + d.pw * 0.3 * r; await drag([await on('P', x, -d.ph / 2), await on('P', x, d.ph / 2)], 500); }
await shot('5-plate');
await b.close();
