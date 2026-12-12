// Plays the cyanotype in the new room, step by step, as a visitor would: real aiming, real drags. Usage: OUT=<folder> npx tsx room-cyano.ts
import { chromium } from 'playwright';
const O = (process.env.OUT ?? '.') + '/', b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 300)));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
let n = 0; const shot = async (name: string) => { await p.waitForTimeout(150); await p.screenshot({ path: `${O}c${String(n++).padStart(2, '0')}-${name}.png` }); };
const hud = () => p.evaluate(`JSON.stringify((({ objective, hint, prompt, actions, items, mode }) => ({ objective, hint, prompt, actions, items, mode }))(__studio.hud))`);
const at = (x: number, y: number, yaw: number, pitch: number) => p.evaluate(`(() => { const g = __studio; g.pos.set(${x} - 5.6, 0, ${y} - 4.25); g.yaw = ${yaw}; g.pitch = ${pitch}; g.wake(1); g.findAim(); })()`);
/** Where a point of the room is on the screen. */
const px = (x: number, y: number, z: number) => p.evaluate(`(() => { const g = __studio, v = g.camera.position.clone().set(${x}, ${y}, ${z}).project(g.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`) as Promise<[number, number]>;
const drag = async (a: [number, number, number], c: [number, number, number], mid?: string) => { const [x0, y0] = await px(...a), [x1, y1] = await px(...c); await p.mouse.move(x0, y0); await p.mouse.down(); for (let i = 1; i <= 30; i++) { await p.mouse.move(x0 + (x1 - x0) * i / 30, y0 + (y1 - y0) * i / 30); await p.waitForTimeout(16); if (mid && i === 17) await shot(mid); } await p.mouse.up(); };

await at(1.9, 3.4, Math.PI / 2, -0.55); await p.waitForTimeout(400); console.log(await hud()); await shot('paper-aim');
await p.evaluate(`__studio.use()`); await p.waitForTimeout(900); await shot('sheet-coming'); await p.waitForTimeout(2200); await shot('ruler'); console.log(await hud());
const G = { x: 0.375 - 5.6, z: 3.4 - 4.25, y: 0.901 }, W = 0.76, D = 0.56;
const dims: { w: number; h: number } = await p.evaluate(`__studio.scene.userData.paper`);
const L = (lx: number, lz: number): [number, number, number] => [G.x + lz, G.y, G.z - lx]; // counter frame (x right, z toward you) to room
const z0 = D / 2 - dims.h, x0 = -W / 2 + dims.w;
await drag(L(-W / 2 + 0.02, z0), L(W / 2 + 0.03, z0), 'tearing'); await p.waitForTimeout(1900); await shot('second'); console.log(await hud());
await drag(L(x0, D / 2), L(x0, z0 - 0.02), 'tearing2'); await p.waitForTimeout(1300); await shot('piece'); console.log(await hud());
await p.locator('.st-actions button', { hasText: 'Take the paper' }).click(); await p.waitForTimeout(1500); await shot('carry'); console.log(await hud());
await b.close();
