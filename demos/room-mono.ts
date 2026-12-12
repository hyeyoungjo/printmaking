// Plays both monotypes in the new room and saves a picture at each step. Usage: OUT=<folder> npx tsx room-mono.ts
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 300)));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
let n = 0; const shot = async (name: string) => { await p.waitForTimeout(150); await p.screenshot({ path: `${O}m${String(n++).padStart(2, '0')}-${name}.png` }); if (name === process.env.UNTIL) { await b.close(); process.exit(0); } };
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

const nth = async (re: string, i: number) => { const r = await p.evaluate(`(() => { const g = __studio, h = g.hots.filter((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? ''))[${i}]; if (!h) return 'NO ' + ${JSON.stringify(re)}; h.use(); return 'ok'; })()`); if (r !== 'ok') console.log(r); };
const tear = async () => {
  await at(1.9, 3.4, Math.PI / 2, -0.55); await wait(400); await p.evaluate(`__studio.use()`); await wait(3200);
  const G = { x: 0.375 - 5.6, z: 3.4 - 4.25, y: 0.901 }, FW = 0.76, FD = 0.56, dims: { w: number; h: number } = await p.evaluate(`__studio.scene.userData.paper`);
  const L = (lx: number, lz: number): P3 => [G.x + lz, G.y, G.z - lx], z0 = FD / 2 - dims.h, x0 = -FW / 2 + dims.w;
  await mouse(L(-FW / 2 + 0.02, z0), L(FW / 2 + 0.03, z0)); await wait(1900); await mouse(L(x0, FD / 2), L(x0, z0 - 0.02)); await wait(1300);
  await p.locator('.st-actions button', { hasText: 'Take the paper' }).click(); await wait(1500);
};
/** A point of the plate (x right, z toward you, from its middle), as a point of the room. */
const on = (kind: string, x: number, z: number) => p.evaluate(`(() => { const d = __studio.scene.userData[${JSON.stringify(kind)}], v = d.P.clone(); v.x += ${x}; v.y += d.thick + 0.002; v.z += ${z}; d.G.localToWorld(v); return [v.x, v.y, v.z]; })()`) as Promise<P3>;
const onSlab = (kind: string, x: number, z: number) => p.evaluate(`(() => { const d = __studio.scene.userData[${JSON.stringify(kind)}], v = d.S.clone(); v.x += ${x}; v.y += d.thick + 0.002; v.z += ${z}; d.G.localToWorld(v); return [v.x, v.y, v.z]; })()`) as Promise<P3>;
/** Rolls the ink out on the slab: back and forth across it, several times over. */
const rollOut = async (kind: string, times = 3) => { for (let t = 0; t < times; t++) for (let r = 0; r < 4; r++) { const z = -0.1 + 0.2 * r / 3, a = await onSlab(kind, -0.15, z), c = await onSlab(kind, 0.15, z); await ptr('down', a); for (const q of [...line(a, c, 12), ...line(c, a, 12)]) { await ptr('move', q); await wait(10); } await ptr('up', a); } };
const sweep = async (kind: string, rows: number, wide: number, deep: number) => { for (let r = 0; r < rows; r++) { const z = -deep / 2 + deep * r / (rows - 1), a = await on(kind, -wide / 2, z), c = await on(kind, wide / 2, z); await ptr('down', a); for (const q of line(a, c, 14)) { await ptr('move', q); await wait(14); } await ptr('up', c); } };
const dims = async (kind: string) => p.evaluate(`(({ pw, ph }) => ({ pw, ph }))(__studio.scene.userData[${JSON.stringify(kind)}])`) as Promise<{ pw: number; ph: number }>;

/* plexiglass, through the press */
await tear();
await at(5.3, 3.5, Math.PI, -0.5); await wait(600); await shot('plexi-table');
await act('by the plexiglass plate'); await wait(1300); await shot('plexi-start'); console.log(await hud());
let d = await dims('plexi');
await nth('on the slab', 6); await nth('on the slab', 6); await nth('on the slab', 1); await wait(4200); await shot('dabs'); await rollOut('plexi', 1); await shot('rolling-out'); await rollOut('plexi', 3); await shot('rolled-out'); console.log(await hud());
await sweep('plexi', 4, d.pw, d.ph * 0.8); await rollOut('plexi', 1); await sweep('plexi', 4, d.pw, d.ph * 0.8); await shot('plexi-rolled'); console.log(await hud());
await act('Lay the fern'); await act('Lay the ginkgo'); await act('Lay the lace'); await wait(500); await shot('plexi-things');
await action('mist'); await wait(900); await shot('misting'); await wait(700); await action('blot'); await wait(1400); console.log(await hud());
await action('press'); await wait(5200); await shot('on-the-bed'); console.log(await hud());
await act('Turn the wheel'); await wait(3600); await shot('through'); await wait(5200); await shot('felts-back'); console.log(await hud());
await action('peel'); await wait(3400); await shot('plexi-print'); console.log(await hud());
await shot('ghost'); await action('wipe'); await wait(500); await shot('wiping'); await wait(700);
await action('take'); await wait(1500); await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(1500); await shot('plexi-finished');
let pic = await p.evaluate(`__studio.hud.finished`); if (pic) (await import('node:fs')).writeFileSync(O + 'plexi.jpg', Buffer.from(String(pic).split(',')[1], 'base64')); else console.log('NO PLEXI PRINT');
await p.evaluate(`__studio.setHud({ finished: null })`);

/* gel plate, by hand */
await tear();
await at(7.1, 7.1, 0, -0.5); await wait(600); await shot('gel-table');
await act('by the gel plate'); await wait(1300); console.log(await hud());
d = await dims('gel');
await nth('on the slab', 3); await nth('on the slab', 3); await rollOut('gel', 3); await sweep('gel', 4, d.pw, d.ph * 0.8); await rollOut('gel', 1); await sweep('gel', 4, d.pw, d.ph * 0.8);
await nth('on the slab', 0); await nth('on the slab', 0); await rollOut('gel', 2); await sweep('gel', 2, d.pw * 0.6, d.ph * 0.4); await shot('gel-rolled');
await act('Lay the magazine page'); await act('Lay the maple'); await wait(500); await shot('gel-things'); console.log(await hud());
await action('paper'); await wait(1300); await shot('gel-paper-on');
await sweep('gel', 7, d.pw, d.ph * 0.95); await shot('gel-rubbed'); console.log(await hud());
await action('peel'); await wait(2400); await shot('gel-print');
await action('take'); await wait(1500); await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(1500); await shot('gel-finished');
pic = await p.evaluate(`__studio.hud.finished`); if (pic) (await import('node:fs')).writeFileSync(O + 'gel.jpg', Buffer.from(String(pic).split(',')[1], 'base64')); else console.log('NO GEL PRINT');
console.log(await p.evaluate(`JSON.stringify(__studio.stats)`));
await b.close();
