// The hand coming up to the roller and going away again, frame by frame. OUT=dir npx tsx demos/reach-look.ts
import { chromium } from 'playwright';
const OUT = process.env.OUT ?? '/tmp';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
const wait = (ms: number) => p.waitForTimeout(ms);
const act = (re: string, i = 0) => p.evaluate(`(() => { const g = __studio, h = g.hots.filter((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? ''))[${i}]; if (!h) return false; h.use(); return true; })()`);
await act('Ink the plexiglass plate'); await wait(1600);
await p.evaluate(`__studio.station.action && 0`);
await act('on the slab', 6);
for (let i = 0; i < 8; i++) { await wait(i < 5 ? 110 : 260); await p.screenshot({ path: `${OUT}/reach-${i}.png` }); }
await b.close();
