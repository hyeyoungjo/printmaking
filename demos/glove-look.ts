// The gloved hand by itself, in each hold, from six sides. OUT=dir npx tsx demos/glove-look.ts
import { chromium } from 'playwright';
const OUT = process.env.OUT ?? '/tmp';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 200)));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
await p.evaluate(`import('/demos/glove-view.ts').then((m) => m.show(__studio))`);
await p.waitForTimeout(900);
await p.screenshot({ path: `${OUT}/glove.png` });
await b.close();
