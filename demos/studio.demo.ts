// The studio in a minute: walk in, a cyanotype from torn paper to print, then ink on glass, the press, and a screen.
// Usage: DEMO_GPU=1 npx tsx demos/studio.demo.ts   (dev server on 5179)
import { ui } from './compose.ts';
import { record } from './lib.ts';

type P3 = [number, number, number];
await record('studio', async (d) => {
  const { page: p } = d, wait = (ms: number) => p.waitForTimeout(ms);
  const act = async (re: string, i = 0) => { const r = await p.evaluate(`(() => { const g = __studio, h = g.hots.filter((h) => new RegExp(${JSON.stringify(re)}).test(h.label() ?? ''))[${i}]; if (!h) return 'NO ' + ${JSON.stringify(re)} + ' (' + g.hud.station + '): ' + g.hots.map((h) => h.label()).filter((l) => l && !/^(Open|Close|Lift|Lower)$/.test(l)).join(' | '); h.use(); g.refreshHint(); return ''; })()`); if (r) console.log(r); return !r; };
  const action = async (id: string) => { const r = await p.evaluate(`(() => { const g = __studio; if (!g.station) return 'no station for ' + ${JSON.stringify(id)} + ', hud ' + JSON.stringify(g.hud.actions); g.station.action(${JSON.stringify(id)}); return ''; })()`); if (r) console.log(r); };
  const at = (x: number, y: number, yaw: number, pitch: number) => p.evaluate(`(() => { const g = __studio; g.pos.set(${x} - 5.6, 0, ${y} - 4.25); g.yaw = ${yaw}; g.pitch = ${pitch}; g.wake(1); })()`);
  const px = (q: P3) => p.evaluate(`(() => { const g = __studio, v = g.camera.position.clone().set(${q[0]}, ${q[1]}, ${q[2]}).project(g.camera), r = g.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; })()`) as Promise<[number, number]>;
  const W = (zone: string, x: number, y: number, z: number) => p.evaluate(`(() => { const g = __studio, m = g.scene.userData.zones[${JSON.stringify(zone)}], v = g.camera.position.clone().set(${x}, ${y}, ${z}); v.applyMatrix4(g.camera.matrix.clone().fromArray(m)); return [v.x, v.y, v.z]; })()`) as Promise<P3>;
  const on = (kind: string, where: 'P' | 'S', x: number, z: number) => p.evaluate(`(() => { const d = __studio.scene.userData[${JSON.stringify(kind)}], v = d[${JSON.stringify(where)}].clone(); v.x += ${x}; v.y += d.thick + 0.002; v.z += ${z}; d.G.localToWorld(v); return [v.x, v.y, v.z]; })()`) as Promise<P3>;
  /** A drag with the real mouse through points of the room, at a hand's pace. */
  const drag = async (pts: P3[], ms = 420) => {
    const s: [number, number][] = []; for (const q of pts) s.push(await px(q));
    await p.mouse.move(s[0][0], s[0][1], { steps: 6 }); await p.mouse.down();
    for (let i = 1; i < s.length; i++) await p.mouse.move(s[i][0], s[i][1], { steps: Math.max(4, Math.round(ms / 16 / (s.length - 1))) });
    await p.mouse.up();
  };

  // the app's own banner, for the cards
  await ui(p).about.click();
  const banner: string = await p.evaluate(`document.querySelector('.about h1').innerHTML`);
  await p.keyboard.press('Escape');
  const withBanner = () => p.evaluate(`window.__demoBanner = ${JSON.stringify(banner)}`);
  await withBanner();
  await d.card('A virtual print studio');
  await d.caption('This is a virtual print studio.', 0);
  await d.waitLine();

  await d.cutStart();
  await p.goto('http://localhost:5179/?room#/studio');
  await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 90000 });
  await p.evaluate(`const s = document.createElement('style'); s.textContent = '.st-note, .st-top { display: none !important }'; document.head.appendChild(s);`);
  await at(1.0, 9.9, -0.2, -0.08); await wait(600);
  await d.scene(null);
  d.cutEnd();

  // walking in
  await d.caption('Walk in, and make a print by hand.', 0);
  await p.keyboard.down('KeyW'); await wait(1500); await p.evaluate(`__studio.yaw = -0.75`); await wait(1500); await p.keyboard.up('KeyW');
  await d.waitLine();

  /* cyanotype */
  await d.cutStart();
  await act('Print the film'); await wait(3300); await act('Take the film'); await wait(900);
  await at(1.9, 3.4, Math.PI / 2, -0.55); await wait(300); await act('Take a sheet of paper'); await wait(3400);
  await d.title('Cyanotype');
  d.cutEnd();
  const G = { x: 0.375 - 5.6, z: 3.4 - 4.25, y: 0.901 }, FW = 0.76, FD = 0.56, dims: { w: number; h: number } = await p.evaluate(`__studio.scene.userData.paper`);
  const L = (lx: number, lz: number): P3 => [G.x + lz, G.y, G.z - lx], z0 = FD / 2 - dims.h, x0 = -FW / 2 + dims.w;
  await d.caption('Tear your paper against a ruler.', 0);
  await drag([L(-FW / 2 + 0.02, z0), L(FW / 2 + 0.03, z0)], 1700);
  await d.waitLine();
  await d.cutStart();
  await wait(1900); await drag([L(x0, FD / 2), L(x0, z0 - 0.02)], 500); await wait(1300); await action('take'); await wait(1400);
  await act('Lay the paper down'); await wait(1400); await act('Pour in A'); await wait(2800); await act('Pour in B'); await wait(2800); await act('Pick up the brush'); await wait(400);
  const Y = 0.904, tx = -2.2, tz = -2.41, dip = async () => { const c = await px(await W('coat', tx + 0.4, Y, tz + 0.06)); await p.mouse.move(c[0], c[1], { steps: 8 }); await p.mouse.down(); await p.mouse.up(); await wait(850); };
  const stroke = async (a: [number, number], b: [number, number], ms = 650) => drag([await W('coat', tx + a[0], Y, tz + a[1]), await W('coat', tx + b[0], Y, tz + b[1])], ms);
  await dip();
  d.cutEnd();
  await d.caption('In the darkroom, brush on the sensitizer.', 0);
  await stroke([-0.11, -0.17], [-0.1, 0.17]); await stroke([-0.045, 0.17], [-0.04, -0.17]); await stroke([0.02, -0.17], [0.025, 0.17]);
  await d.waitLine();
  await d.cutStart();
  await dip(); await stroke([0.085, 0.17], [0.09, -0.17], 300); await stroke([0.12, -0.16], [-0.12, -0.15], 300); await dip(); await stroke([-0.12, 0.15], [0.12, 0.16], 300); await stroke([-0.12, 0.02], [0.12, 0], 300);
  await wait(500); await action('dry'); await wait(1300); await act('dark to dry'); await wait(9500);
  await act('contact frame'); await wait(1400); await act('Lay the film'); await wait(900); await act('Close the glass'); await wait(900);
  d.cutEnd();
  await d.caption('Expose it under your film.', 0);
  await d.on('Expose'); await act('Switch the UV'); 
  await d.waitLine(); await d.hold(1400);
  await d.cutStart();
  await wait(4200); await act('UV lamp off'); await wait(1200); await act('Open the frame'); await wait(900); await act('Take the print'); await wait(1300);
  await act('wash tray'); await wait(1600); await act('water on'); await wait(1500);
  d.cutEnd();
  const wy = 0.845, cx = 0.74, cz = -2.4, swish = async (n: number) => { for (let k = 0; k < n; k++) await drag([await W('wash', cx - 0.13, wy, cz + 0.12), await W('wash', cx + 0.13, wy, cz - 0.1), await W('wash', cx + 0.13, wy, cz + 0.1), await W('wash', cx - 0.13, wy, cz - 0.12)], 900); };
  await d.caption('Then wash it, until the yellow is gone.', 0);
  await swish(3);
  await d.waitLine();
  await d.cutStart();
  await swish(3); await wait(3500); await action('lift'); await wait(1200); await p.evaluate(`__studio.stepBack()`); await wait(1200);
  await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(11500);
  d.cutEnd();
  await d.caption('And there is your print.', 0);
  await d.waitLine(); await d.hold(1200);

  /* monotype */
  await d.cutStart();
  await p.evaluate(`__studio.setHud({ finished: null })`);
  await act('Ink the plexiglass plate'); await wait(1500);
  await act('on the slab', 6); await act('on the slab', 1); await wait(500);
  await d.title('Monotype');
  d.cutEnd();
  const rollOut = async (rows: number[], ms: number) => { for (const z of rows) await drag([await on('plexi', 'S', -0.15, z), await on('plexi', 'S', 0.15, z), await on('plexi', 'S', -0.15, z)], ms); };
  await d.caption('Roll ink out on glass, and watch the colours mix.', 0);
  await rollOut([-0.08, 0.0, 0.08, -0.04], 1000);
  await d.waitLine();
  await d.cutStart();
  await rollOut([0.04, -0.08, 0.0, 0.08, -0.04, 0.04], 300);
  const sizes: { pw: number; ph: number } = await p.evaluate(`(({ pw, ph }) => ({ pw, ph }))(__studio.scene.userData.plexi)`);
  const coatPlate = async () => { for (let r = 0; r < 4; r++) { const z = -sizes.ph * 0.4 + sizes.ph * 0.8 * r / 3; await drag([await on('plexi', 'P', -sizes.pw / 2, z), await on('plexi', 'P', sizes.pw / 2, z)], 260); } };
  await coatPlate(); await rollOut([0, 0.06, -0.06], 260); await coatPlate();
  d.cutEnd();
  await d.caption('Lay leaves on the plate, and run it through the press.', 0);
  await d.on('leaves'); await act('Lay the fern'); await wait(500); await act('Lay the ginkgo');
  await d.waitLine();
  await d.cutStart();
  await p.evaluate(`(() => { const g = __studio; g.stepBack(); })()`); await wait(900);
  await at(1.9, 3.4, Math.PI / 2, -0.55); await wait(300); await act('Take a sheet of paper'); await wait(3400);
  await drag([L(-FW / 2 + 0.02, z0), L(FW / 2 + 0.03, z0)], 400); await wait(1900); await drag([L(x0, FD / 2), L(x0, z0 - 0.02)], 400); await wait(1300); await action('take'); await wait(1400);
  await act('by the plexiglass plate'); await wait(1400); await action('mist'); await wait(1700); await action('blot'); await wait(1500);
  await action('press'); await wait(5400);
  d.cutEnd();
  await act('Turn the wheel'); await d.hold(2400);
  await d.cutStart(); await wait(6200); d.cutEnd();
  await d.caption('Lift the paper. It prints once.', 0);
  await action('peel');
  await d.waitLine(); await d.hold(900);

  /* screen print */
  await d.cutStart();
  await p.evaluate(`__studio.stepBack()`); await wait(900);
  await act('Coat the screen'); await wait(1200); await act('scoop coater'); await wait(300);
  const sx = -1.535, sz = -1.72;
  for (let k = 0; k < 2; k++) await drag([await W('stand', sx, 0.98, sz), await W('stand', sx, 1.47, sz)], 1300);
  await wait(300); await action('dry'); await wait(1300); await act('screen in the dark'); await wait(9800);
  await act('light table'); await wait(1300); await act('Lay the film'); await wait(900); await act('Close the lid'); await wait(900); await act('Switch on'); await wait(5300); await act('light off'); await wait(300); await act('Open the lid'); await wait(900); await act('Take the screen'); await wait(1300);
  await act('screen in the sink'); await wait(1500);
  for (let k = 0; k < 3; k++) for (let row = 0; row < 8; row++) { const y = 1.12 - row * 0.055; await drag([await W('washout', 1.76, y, -2.63), await W('washout', 2.1, y, -2.63)], 200); }
  await wait(300); await action('dry'); await wait(6500);
  await act('Clamp the screen'); await wait(1500); await act('red ink'); await wait(300); await act('Lower the screen'); await wait(900); await act('squeegee'); await wait(600);
  await d.title('Screen print');
  d.cutEnd();
  await d.caption('Or pull ink through a screen.', 0);
  await drag([await W('press', 1.56, 0.914, 0.95 - 0.205), await W('press', 1.56, 0.914, 0.95 + 0.2)], 1500);
  await d.waitLine();
  await act('Lift the screen'); await d.hold(1800);

  // sign-off, from the room itself
  await d.cutStart();
  await p.evaluate(`__studio.stepBack()`); await wait(900); await at(1.6, 6.9, -0.75, -0.2); await wait(800);
  await p.evaluate(`const q = document.createElement('style'); q.textContent = '.st-prompt, .st-marks { display: none !important }'; document.head.appendChild(q);`);
  await d.title('');
  d.cutEnd();
  await d.caption('Four ways to print, and more to come.', 0);
  await d.waitLine();
  await d.cutStart();
  await p.goto('http://localhost:5179/'); await p.waitForLoadState('networkidle'); await wait(400); await withBanner(); // the cards are drawn over the editor's page, with the app's own banner
  await d.card('printmaking.hyeyoungjo.com', '', 'Happy printmaking!');
  d.cutEnd();
  await d.hold(700);
  await d.caption('Happy printmaking!', 0);
  await d.waitLine();
  await d.hold(1500);
}, { narrate: true, captions: false, titleBand: true });
