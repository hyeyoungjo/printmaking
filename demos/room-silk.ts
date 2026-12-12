// Plays the whole screen print in the new room and saves a picture at each step. Usage: OUT=<folder> npx tsx room-silk.ts
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 300)));
await p.goto(`http://localhost:5179/?room${process.env.TWO ? '&two' : ''}#/studio`); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
let n = 0; const shot = async (name: string) => { await p.waitForTimeout(150); await p.screenshot({ path: `${O}k${String(n++).padStart(2, '0')}-${name}.png` }); if (name === process.env.UNTIL) { await b.close(); process.exit(0); } };
const wait = (ms: number) => p.waitForTimeout(ms);
const hud = () => p.evaluate(`JSON.stringify((({ objective, hint, actions, items, mode, meter }) => ({ objective, hint, actions, items, mode, meter }))(__studio.hud))`);
const at = (x: number, y: number, yaw: number, pitch: number) => p.evaluate(`(() => { const g = __studio; g.pos.set(${x} - 5.6, 0, ${y} - 4.25); g.yaw = ${yaw}; g.pitch = ${pitch}; g.wake(1); g.findAim(); })()`);
const act = async (re: string) => { const r = await p.evaluate(`(() => { const g = __studio, h = g.hots.find((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? '')); if (!h) return 'NO ' + ${JSON.stringify(re)} + ' among: ' + g.hots.map((h) => h.label()).filter((l) => l && !/^(Open|Close|Lift|Lower)$/.test(l)).join(' | '); h.use(); g.refreshHint(); return 'ok'; })()`); if (r !== 'ok') console.log(r); };
const action = (id: string) => p.evaluate(`__studio.station.action(${JSON.stringify(id)})`);
/** A point given where the station was first written, as a point of this room. */
const W = (zone: string, x: number, y: number, z: number) => p.evaluate(`(() => { const g = __studio, m = g.scene.userData.zones[${JSON.stringify(zone)}], v = g.camera.position.clone().set(${x}, ${y}, ${z}); v.applyMatrix4(g.camera.matrix.clone().fromArray(m)); return [v.x, v.y, v.z]; })()`) as Promise<[number, number, number]>;
const ptr = (type: string, q: [number, number, number]) => p.evaluate(`(() => { const g = __studio, R = g.ray.ray.constructor, c = g.camera.position; const d = c.clone().set(${q[0]}, ${q[1]}, ${q[2]}).sub(c).normalize(); return g.station.pointer(${JSON.stringify(type)}, new R(c.clone(), d), {}); })()`);
type P3 = [number, number, number];
const drag = async (zone: string, pts: P3[], ms = 16) => { const w: P3[] = []; for (const q of pts) w.push(await W(zone, ...q)); await ptr('down', w[0]); for (const q of w) { await ptr('move', q); await wait(ms); } await ptr('up', w[w.length - 1]); };
const line = (a: P3, c: P3, k = 24) => Array.from({ length: k + 1 }, (_, i) => a.map((v, j) => v + (c[j] - v) * (i / k)) as P3);
const px = (x: number, y: number, z: number) => p.evaluate(`(() => { const g = __studio, v = g.camera.position.clone().set(${x}, ${y}, ${z}).project(g.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`) as Promise<[number, number]>;
const mouse = async (a: P3, c: P3) => { const [x0, y0] = await px(...a), [x1, y1] = await px(...c); await p.mouse.move(x0, y0); await p.mouse.down(); for (let i = 1; i <= 30; i++) { await p.mouse.move(x0 + (x1 - x0) * i / 30, y0 + (y1 - y0) * i / 30); await wait(16); } await p.mouse.up(); };

await at(1.7, 1.25, Math.PI / 2, -0.5); await wait(500);
await act('Print the film'); await wait(3300); await act('Take the film'); await wait(900);
const sx = -1.535, sz = -1.72, ox = 1.93, oz = -2.63, qx = 1.56, cz2 = 0.95, my = 0.914;
const colour = async (first: boolean, ink: string) => {
await act(first ? 'Coat the screen' : 'on the coating stand'); await wait(1300); await shot('stand'); console.log(await hud());
await act('scoop coater'); await wait(300);
await drag('stand', line([sx, 0.98, sz], [sx, 1.47, sz], 40), 30); await shot('coat1');
await drag('stand', line([sx, 0.98, sz], [sx, 1.47, sz], 40), 30); await wait(300); await shot('coat2'); console.log(await hud());
await action('dry'); await wait(1300);
await act('screen in the dark'); await wait(1500); await shot('on-dark-rack'); await wait(8000); console.log(await hud());
await act('light table'); await wait(1300); await shot('unit');
await act('Lay the film'); await wait(900); await act('Close the lid'); await wait(900);
await act('Switch on'); await wait(2500); await shot('uv'); await wait(2700); await act('light off'); await wait(300);
await act('Open the lid'); await wait(900); await shot('exposed'); await act('Take the screen'); await wait(1300); console.log(await hud());
await act('screen in the sink'); await wait(1500); await shot('washout');
for (let k = 0; k < 3; k++) for (let row = 0; row < 8; row++) { const y = 1.12 - row * 0.055; await drag('washout', line([ox - 0.17, y, oz], [ox + 0.17, y, oz], 12), 22); if (k === 0 && row === 3) await shot('spraying'); }
await wait(300); await shot('washed'); console.log(await hud());
await action('dry'); await wait(6500);
await act('Clamp the screen'); await wait(1500); await shot('press'); console.log(await hud());
await act(ink); await wait(300); await act('Lower the screen'); await wait(900); await act('squeegee'); await wait(500); await shot('inked');
await drag('press', line([qx, my, cz2 - 0.205], [qx, my, cz2 + 0.2], 30), 36); await wait(300); await shot('pulled');
await act('Lift the screen'); await wait(900); await shot('reveal'); console.log(await hud());
await act('Take the print'); await wait(1400);
await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(1800); await shot(first ? 'racked' : 'finished'); console.log(await hud());
};
await colour(true, process.env.TWO ? 'yellow ink' : 'red ink');
if (process.env.TWO) {
  await act('Take the screen out'); await wait(1500); await act('Wash the screen clean'); await wait(1200); await shot('reclaiming'); await wait(3600); console.log(await hud());
  await colour(false, 'blue ink');
}
const pic = await p.evaluate(`__studio.hud.finished`);
if (pic) (await import('node:fs')).writeFileSync(O + 'print.jpg', Buffer.from(String(pic).split(',')[1], 'base64')); else console.log('NO PRINT');
console.log(await p.evaluate(`JSON.stringify(__studio.stats)`));
await b.close();
