// The map: choose a process, see where it sends you, click to be there. Usage: OUT=<folder> npx tsx room-map.ts
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
await p.screenshot({ path: O + 'r-map0.png' });
await p.getByRole('button', { name: 'Steps' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: O + 'r-map1.png' });
await p.getByRole('button', { name: 'Cyanotype' }).click(); await p.waitForTimeout(500); await p.screenshot({ path: O + 'r-map2.png' });
console.log('target', await p.evaluate(`__studio.nav.target('cyano')`));
await p.locator('.st-map .item.next').click(); await p.waitForTimeout(3600); await p.screenshot({ path: O + 'r-map3.png' }); console.log(await p.evaluate(`JSON.stringify([__studio.hud.mode, __studio.hud.station, __studio.nav.target('cyano')])`));
await p.locator('.st-map [data-id=press]').click(); await p.waitForTimeout(1800); await p.screenshot({ path: O + 'r-map4.png' }); console.log(await p.evaluate(`JSON.stringify([__studio.hud.mode, __studio.hud.station])`));
await b.close();
