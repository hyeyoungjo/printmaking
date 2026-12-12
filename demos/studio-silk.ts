// Walks the whole screen print process in the studio and saves a picture at each step.
// Usage: OUT=<folder> npx tsx studio-silk.ts   (dev server on 5179)
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/';
const b = await chromium.launch({ channel: 'chrome', args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--use-angle=metal'] });
const context = await b.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: Number(process.env.SCALE ?? 1), ...(process.env.VIDEO ? { recordVideo: { dir: process.env.VIDEO, size: { width: 1280, height: 760 } } } : {}) });
const p = await context.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('LOG', m.text().slice(0, 400)));
await p.goto('http://localhost:5179/#/studio');
await p.getByRole('button', { name: 'Walk in' }).click({ timeout: 20000 });
let n = 0;
const shot = async (name: string) => { await p.waitForTimeout(120); await p.screenshot({ path: `${O}${String(n++).padStart(2, '0')}-${name}.png` }); if (name === process.env.UNTIL) { await b.close(); process.exit(0); } };
const wait = (ms: number) => p.waitForTimeout(ms);
const act = async (re: string) => { const r = await p.evaluate(`(() => { const g = window.__studio, h = g.hots.find((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? '')); if (!h) return 'NO ' + ${JSON.stringify(re)} + ' among: ' + g.hots.map((h) => h.label()).filter(Boolean).join(' | '); h.use(); g.refreshHint(); return 'ok'; })()`); if (r !== 'ok') console.log(r); };
const ptr = (type: string, x: number, y: number, z: number) => p.evaluate(`(() => { const g = window.__studio, R = g.ray.ray.constructor, c = g.camera.position; const d = c.clone().set(${x}, ${y}, ${z}).sub(c).normalize(); return g.station.pointer(${JSON.stringify(type)}, new R(c.clone(), d), {}); })()`);
const drag = async (pts: [number, number, number][], ms = 16) => { await ptr('down', ...pts[0]); for (const q of pts) { await ptr('move', ...q); await wait(ms); } await ptr('up', ...pts[pts.length - 1]); };
const line = (a: [number, number, number], c: [number, number, number], k = 24) => Array.from({ length: k + 1 }, (_, i) => a.map((v, j) => v + (c[j] - v) * (i / k)) as [number, number, number]);
const hud = () => p.evaluate(`JSON.stringify((({ objective, hint, prompt, actions, meter, items }) => ({ objective, hint, actions, meter, items }))(window.__studio.hud))`);
const action = (id: string) => p.evaluate(`window.__studio.station.action(${JSON.stringify(id)})`);

await act('apron'); await wait(1200); await act('gloves'); await wait(500);
await act('Print the film'); await wait(3200); await act('Take the film'); await wait(900); console.log(await hud());
await act('Coat the screen'); await wait(1100); await shot('stand');
await act('scoop coater'); await wait(300);
const sx = -1.535, sz = -1.72;
await drag(line([sx, 0.98, sz], [sx, 1.47, sz], 40), 30); await shot('coat1');
await drag(line([sx, 0.98, sz], [sx, 1.47, sz], 40), 30); await wait(300); await shot('coat2'); console.log(await hud());
await action('dry'); await wait(1300); await shot('carry');
await act('screen in the dark'); await wait(9500); await shot('dried'); console.log(await hud());
await act('light table'); await wait(1300); await shot('unit');
await act('Lay the film'); await wait(900); await shot('film-under'); await act('Close the lid'); await wait(900);
await act('Switch on'); await wait(2500); await shot('uv'); await wait(2700); await act('light off'); await wait(300); console.log(await hud());
await act('Open the lid'); await wait(900); await shot('exposed'); await act('Take the screen'); await wait(1300);
await act('screen in the sink'); await wait(1500); await shot('washout');
const wx = 1.93, wz = -2.63;
for (let k = 0; k < 3; k++) for (let row = 0; row < 8; row++) {
  const y = 1.12 - row * 0.055;
  await drag(line([wx - 0.17, y, wz], [wx + 0.17, y, wz], 12), 22);
  if (k === 0 && row === 3) await shot('spraying');
}
await wait(300); await shot('washed'); console.log(await hud());
await action('dry'); await wait(6500); await shot('ready'); console.log(await hud());
await act('Clamp the screen'); await wait(1500); await shot('press');
await act('red ink'); await wait(300); await act('Lower the screen'); await wait(900); await act('squeegee'); await wait(500); await shot('inked');
const px = 1.56, cz2 = 0.95, my = 0.914;
await drag(line([px, my, cz2 - 0.205], [px, my, cz2 + 0.2], 30), 36); await wait(300); await shot('pulled');
await act('Lift the screen'); await wait(900); await shot('reveal'); console.log(await hud());
await act('Take the print'); await wait(1400);
await p.evaluate(`(() => { const g = window.__studio; g.pos.set(2.5, 0, 1.1); g.yaw = -Math.PI / 2; g.pitch = -0.3; g.wake(1); })()`); await wait(500);
await act('into the rack'); await wait(1500); await shot('finished'); console.log(await hud());
const pic = await p.evaluate(`window.__studio.hud.finished`);
// a second print: flood the ink back with the screen up, lower, pull
await p.evaluate(`window.__studio.setHud({ finished: null })`);
await act('Go to the press'); await wait(1300); console.log(await hud());
await act('squeegee'); await wait(400);
await drag(line([px, my, cz2 + 0.2], [px, my, cz2 - 0.2], 30), 30); await wait(300); await shot('flooded'); console.log(await hud());
await act('Lower the screen'); await wait(900);
await drag(line([px, my, cz2 - 0.205], [px, my, cz2 + 0.2], 30), 20); await wait(300);
await act('Lift the screen'); await wait(900); await shot('second'); console.log(await hud());
if (pic) (await import('node:fs')).writeFileSync(O + 'print.jpg', Buffer.from(String(pic).split(',')[1], 'base64'));
console.log(await p.evaluate(`JSON.stringify({ ms: window.__studio.stats.ms, calls: window.__studio.renderer.info.render.calls, tris: window.__studio.renderer.info.render.triangles, tex: window.__studio.renderer.info.memory.textures })`));
await context.close();
await b.close();
