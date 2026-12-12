// Plays the whole cyanotype in the new room and saves a picture at each step. Usage: OUT=<folder> npx tsx room-cyano.ts
// Tearing the paper is done with the real mouse; the rest uses each thing by its label and drags by points of the room.
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 300)));
await p.goto(`http://localhost:5179/?room${process.env.Q ? '&' + process.env.Q : ''}#/studio`); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
let n = 0; const shot = async (name: string) => { await p.waitForTimeout(150); await p.screenshot({ path: `${O}c${String(n++).padStart(2, '0')}-${name}.png` }); if (name === process.env.UNTIL) { await b.close(); process.exit(0); } };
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

/* the film */
await at(1.7, 1.25, Math.PI / 2, -0.5); await wait(500); await shot('desk');
await act('Print the film'); await wait(3300); await shot('film-printed'); await act('Take the film'); await wait(900); console.log(await hud());
/* the paper, torn by hand */
await at(1.9, 3.4, Math.PI / 2, -0.55); await wait(400); await p.evaluate(`__studio.use()`); await wait(3200); await shot('ruler');
const G = { x: 0.375 - 5.6, z: 3.4 - 4.25, y: 0.901 }, FW = 0.76, FD = 0.56, dims: { w: number; h: number } = await p.evaluate(`__studio.scene.userData.paper`);
const L = (lx: number, lz: number): P3 => [G.x + lz, G.y, G.z - lx], z0 = FD / 2 - dims.h, x0 = -FW / 2 + dims.w;
await mouse(L(-FW / 2 + 0.02, z0), L(FW / 2 + 0.03, z0)); await wait(1900); await mouse(L(x0, FD / 2), L(x0, z0 - 0.02)); await wait(1300); await shot('torn');
await p.locator('.st-actions button', { hasText: 'Take the paper' }).click(); await wait(1500); console.log(await hud());
/* the darkroom: mix and coat */
await at(4.6, 9.6, Math.PI, -0.3); await wait(900); await shot('darkroom');
await act('Lay the paper down'); await wait(1300); await shot('coat-start'); console.log(await hud());
await act('Pour in A'); await wait(1100); await shot('pouring'); await wait(1600); await act('Pour in B'); await wait(2700); await shot('mixed'); await act(process.env.FOAM ? 'foam brush' : 'Pick up the brush'); await wait(300); await shot('brush-up');
const Y = 0.904, tx = -2.2, tz = -2.41;
const dip = async () => { const q = await W('coat', tx + 0.4, Y, tz + 0.06); await ptr('move', q); await ptr('down', q); await ptr('up', q); await wait(800); };
await dip();
await drag('coat', line([tx - 0.11, Y, tz - 0.17], [tx - 0.1, Y, tz + 0.17])); await shot('stroke1');
await drag('coat', line([tx - 0.045, Y, tz + 0.17], [tx - 0.04, Y, tz - 0.17])); await drag('coat', line([tx + 0.02, Y, tz - 0.17], [tx + 0.025, Y, tz + 0.17]));
await dip(); await drag('coat', line([tx + 0.085, Y, tz + 0.17], [tx + 0.09, Y, tz - 0.17])); await drag('coat', line([tx + 0.12, Y, tz - 0.16], [tx - 0.12, Y, tz - 0.15]));
await dip(); await drag('coat', line([tx - 0.12, Y, tz + 0.15], [tx + 0.12, Y, tz + 0.16])); await drag('coat', line([tx - 0.12, Y, tz + 0.02], [tx + 0.12, Y, tz]));
await wait(600); await shot('coated'); console.log(await hud());
await action('dry'); await wait(1300); await shot('carrying');
await at(5.35, 9.2, Math.PI / 2, -0.38); await wait(400); await act('dark to dry'); await wait(900); await shot('into-dark-rack'); await wait(900); await shot('on-dark-rack'); await wait(7500); await shot('dried'); console.log(await hud());
/* film and paper together, under the UV lamp */
await act('contact frame'); await wait(1300); await shot('frame');
await act('Lay the film'); await wait(800); await act('Close the glass'); await wait(800); await shot('glass');
await act('UV lamp on|Switch the UV'); await wait(2600); await shot('uv-2min'); await wait(3200); await shot('uv-5min'); console.log(await hud());
await act('UV lamp off'); await wait(1200); await act('Open the frame'); await wait(800); await shot('exposed'); await act('Take the print'); await wait(1300);
/* the paper bath */
await act('wash tray'); await wait(1500); await shot('in-tray'); console.log(await hud());
await act('water on'); await wait(1500); await shot('tap');
const wy = 0.845, cx = 0.74, cz = -2.4;
for (let k = 0; k < 5; k++) { await drag('wash', [...line([cx - 0.13, wy, cz + 0.12], [cx + 0.13, wy, cz - 0.1], 14), ...line([cx + 0.13, wy, cz + 0.1], [cx - 0.13, wy, cz - 0.12], 14)], 28); if (k === 1) await shot('washing'); }
await wait(4000); await shot('washed'); console.log(await hud());
await action('lift'); await wait(1200); await act('peroxide'); await wait(1500); await wait(2200); await shot('deepened');
await p.evaluate(`__studio.stepBack()`); await wait(1200);
/* the drying rack */
await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(2500); await shot('on-rack'); await wait(8500); await shot('finished'); console.log(await hud());
const pic = await p.evaluate(`__studio.hud.finished`);
if (pic) (await import('node:fs')).writeFileSync(O + 'print.jpg', Buffer.from(String(pic).split(',')[1], 'base64')); else console.log('NO PRINT');
console.log(await p.evaluate(`JSON.stringify(__studio.stats)`));
await b.close();
