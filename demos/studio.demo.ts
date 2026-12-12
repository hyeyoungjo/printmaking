// The studio in a minute and a half: what it is, how the map sends you to a table, then a cyanotype from torn paper to
// print, a monotype with found leaves, and a pull of a screen print.
// Usage (dev server on 5179):
//   STORYBOARD=1 DEMO_GPU=1 npx tsx demos/studio.demo.ts   one picture per line, and docs/demos/storyboard/studio/storyboard.pdf
//   DEMO_GPU=1 npx tsx demos/studio.demo.ts                 the video
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ui } from './compose.ts';
import { OUT, record } from './lib.ts';

type P3 = [number, number, number];
const BOARD = process.env.STORYBOARD === '1', DIR = join(OUT, 'storyboard', 'studio');
// every line spoken below, for the narrator to prepare before recording
const LINES = [...readFileSync(import.meta.filename, 'utf8').matchAll(/await say\('((?:\\'|[^'])+)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
const frames: { img: string; part: string; line: string; shows: string }[] = [];

await record('studio', async (d) => {
  const { page: p } = d, wait = (ms: number) => p.waitForTimeout(ms);
  let part = 'Opening';
  /** One line of narration and what happens on screen while it is spoken. */
  const say = async (line: string, shows: string, during?: () => Promise<void>, after = 0) => {
    if (line) await d.caption(line, 0);
    if (during) await during();
    if (BOARD) { await wait(500); const img = `s${String(frames.length + 1).padStart(2, '0')}.jpg`; await p.screenshot({ path: join(DIR, img), type: 'jpeg', quality: 82 }); frames.push({ img, part, line, shows }); return; }
    await d.waitLine(); if (after) await d.hold(after);
  };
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
  await d.card('A virtual printmaking studio');
  await say('This is a virtual printmaking studio I built, and it runs in your browser.', 'Title card with the app\'s banner.');

  await d.cutStart();
  await p.goto('http://localhost:5179/?room#/studio');
  await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 90000 });
  await p.evaluate(`const s = document.createElement('style'); s.textContent = '.st-note, .st-prompt { display: none !important }'; document.head.appendChild(s);`);
  await at(1.0, 9.9, -0.2, -0.08); await wait(600);
  await d.scene(null);
  d.cutEnd();

  await say('You can try a cyanotype, a monotype, or a screen print here, step by step.', 'Walking in through the door: worktops, the press, prints on the wall, mountains in the windows. Then the Steps button opens the list of processes.', async () => {
    await p.keyboard.down('KeyW'); await wait(1500); await p.evaluate(`__studio.yaw = -0.75`); await wait(1700); await p.keyboard.up('KeyW');
    await d.press(p.getByRole('button', { name: 'Steps', exact: true }), 'step');
  }, 300);
  await say('Pick one, and the map shows you where to go.', 'Cyanotype is picked; the map appears with the next table marked.', async () => {
    await d.press(p.locator('.st-pick', { hasText: 'Cyanotype' }), 'Pick');
    await wait(500); await d.point(p.locator('.st-map'), '');
  }, 500);

  /* cyanotype */
  part = 'Cyanotype';
  await say('Let\'s make a cyanotype today.', 'A click on the marked table in the map goes straight there: the paper table.', async () => {
    await d.press(p.locator('.st-map .item.next').first(), 'cyanotype');
  });
  await d.cutStart(); await wait(2600); await d.title('Cyanotype'); d.cutEnd();
  const G = { x: 0.375 - 5.6, z: 3.4 - 4.25, y: 0.901 }, FW = 0.76, FD = 0.56, dims: { w: number; h: number } = await p.evaluate(`__studio.scene.userData.paper`);
  const L = (lx: number, lz: number): P3 => [G.x + lz, G.y, G.z - lx], z0 = FD / 2 - dims.h, x0 = -FW / 2 + dims.w;
  await say('A cyanotype uses UV light to make a blue print.', 'The paper table, a full sheet lying ready.', undefined, 200);
  await say('First, tear your paper to size.', 'The sheet tears along the ruler as the mouse drags.', () => drag([L(-FW / 2 + 0.02, z0), L(FW / 2 + 0.03, z0)], 1900));
  await d.cutStart();
  await wait(1900); await drag([L(x0, FD / 2), L(x0, z0 - 0.02)], 500); await wait(1300); await action('take'); await wait(1400);
  await act('Lay the paper down'); await wait(1400); await act('Pour in A'); await wait(2800); await act('Pour in B'); await wait(2800); await act('Pick up the brush'); await wait(400);
  const Y = 0.904, tx = -2.2, tz = -2.41, dip = async () => { const c = await px(await W('coat', tx + 0.4, Y, tz + 0.06)); await p.mouse.move(c[0], c[1], { steps: 8 }); await p.mouse.down(); await p.mouse.up(); await wait(850); };
  const stroke = async (a: [number, number], b: [number, number], ms = 650) => drag([await W('coat', tx + a[0], Y, tz + a[1]), await W('coat', tx + b[0], Y, tz + b[1])], ms);
  await dip();
  d.cutEnd();
  await say('In the darkroom, brush on a light-sensitive solution.', 'Under the safelight: brush strokes leave yellow-green sensitizer on the paper.', async () => {
    await stroke([-0.11, -0.17], [-0.1, 0.17]); await stroke([-0.045, 0.17], [-0.04, -0.17]); await stroke([0.02, -0.17], [0.025, 0.17]);
  });
  await d.cutStart();
  await dip(); await stroke([0.085, 0.17], [0.09, -0.17], 300); await stroke([0.12, -0.16], [-0.12, -0.15], 300); await dip(); await stroke([-0.12, 0.15], [0.12, 0.16], 300); await stroke([-0.12, 0.02], [0.12, 0], 300);
  await wait(500); await action('dry'); await wait(1300); await act('dark to dry'); await wait(9500);
  await p.evaluate(`__studio.stepBack?.(); __studio.nav.go('desk')`); await wait(1800);
  d.cutEnd();
  await say('Print your image on film.', 'At the desk: the printer feeds out the film negative, and it is taken in hand.', async () => { await wait(3000); await act('Take the film'); }, 700); // going to the desk has already started the printer
  await d.cutStart();
  await act('contact frame'); await wait(1400); await act('Lay the film'); await wait(900); await act('Close the glass'); await wait(900);
  d.cutEnd();
  await say('Lay it on the dry paper, and turn on the UV light.', 'The contact frame on the UV unit; the lamp comes on and the border starts to turn.', async () => { await d.on('turn'); await act('Switch the UV'); }, 1400);
  await d.cutStart();
  await wait(4200); await act('UV lamp off'); await wait(1200); await act('Open the frame'); await wait(900); await act('Take the print'); await wait(1300);
  await act('wash tray'); await wait(1600); await act('water on'); await wait(1500);
  d.cutEnd();
  const wy = 0.845, cx = 0.74, cz = -2.4, swish = async (n: number) => { for (let k = 0; k < n; k++) await drag([await W('wash', cx - 0.13, wy, cz + 0.12), await W('wash', cx + 0.13, wy, cz - 0.1), await W('wash', cx + 0.13, wy, cz + 0.1), await W('wash', cx - 0.13, wy, cz - 0.12)], 900); };
  await say('Rinse it in water, and the blue appears.', 'The print swished in the tray: yellow rinses out, blue stays.', () => swish(3));
  await d.cutStart();
  await swish(3); await wait(3500); await action('lift'); await wait(1200); await p.evaluate(`__studio.stepBack()`); await wait(1200);
  await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(11500);
  d.cutEnd();
  if (BOARD) await say('', 'No words: the finished cyanotype, shown large.'); else await d.hold(1800);

  /* monotype */
  part = 'Monotype';
  await d.cutStart();
  await p.evaluate(`__studio.setHud({ finished: null })`);
  await act('Ink the plexiglass plate'); await wait(1700);
  await d.title('Monotype');
  d.cutEnd();
  await say('Now, let\'s make a monotype with found objects.', 'The inking table: jars of ink, a glass slab, the plexiglass plate, boxes of leaves and lace.', undefined, 200);
  const rnd = (() => { let q = 7; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
  const rollOut = async (n: number, ms: number) => { for (let k = 0; k < n; k++) { const z = -0.08 + rnd() * 0.16, x = -0.1 + rnd() * 0.2, tall = k % 3 === 2; await drag(tall ? [await on('plexi', 'S', x, -0.1), await on('plexi', 'S', x + 0.03, 0.1), await on('plexi', 'S', x, -0.1)] : [await on('plexi', 'S', -0.14, z), await on('plexi', 'S', 0.14, z + 0.02), await on('plexi', 'S', -0.14, z)], ms); } };
  await say('A monotype is a one-of-a-kind print, made by pressing ink from a plate onto paper.', 'A palette knife takes ink from a jar and wipes it onto the glass slab.', async () => { await act('on the slab', 6); await wait(1700); await act('on the slab', 1); await wait(2400); });
  await action('knife'); await wait(800);
  const kr = (() => { let q = 3; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
  const knifing = async (n: number, ms: number) => { for (let i = 0; i < n; i++) { const x = -0.06 + kr() * 0.12, z = -0.05 + kr() * 0.1; await drag(i % 2 ? [await on('plexi', 'S', x + 0.07, z), await on('plexi', 'S', x - 0.06, z + 0.03)] : [await on('plexi', 'S', x - 0.07, z + 0.02), await on('plexi', 'S', x + 0.06, z - 0.02)], ms); } };
  await say('Mix them together with a knife.', 'The palette knife in hand scrapes the blue and the yellow into each other in streaks.', () => knifing(4, 650));
  await d.cutStart(); await knifing(3, 300); await action('knife'); await wait(600); d.cutEnd();
  await say('Roll out your ink on glass.', 'Close over the slab: the roller picks the ink up and lays it down again in a pebbled skin. Then a few seconds with no words while blue and yellow streak, marble and turn green.', () => rollOut(4, 800));
  if (!BOARD) await rollOut(4, 600);
  await d.cutStart();
  await rollOut(16, 320);
  const sizes: { pw: number; ph: number } = await p.evaluate(`(({ pw, ph }) => ({ pw, ph }))(__studio.scene.userData.plexi)`);
  const pass = async (r: number, ms: number) => { const x = -sizes.pw * 0.32 + sizes.pw * 0.32 * r; await drag([await on('plexi', 'P', x, -sizes.ph / 2), await on('plexi', 'P', x, sizes.ph / 2), await on('plexi', 'P', x, -sizes.ph / 2)], ms); await wait(850); };
  d.cutEnd();
  await say('Roll the ink onto the plate, and arrange some leaves.', 'Ink goes onto the plate; a fern and a ginkgo leaf are laid in it.', async () => {
    await pass(0, 550); await pass(1, 550);
    await d.on('leaves'); await act('Lay the fern'); await wait(500); await act('Lay the ginkgo');
  }, 400);
  await d.cutStart();
  await rollOut(3, 300); for (let r = 0; r < 3; r++) await pass(r, 300);
  await p.evaluate(`__studio.stepBack()`); await wait(900);
  await at(1.9, 3.4, Math.PI / 2, -0.55); await wait(300); await act('Take a sheet of paper'); await wait(3400);
  await drag([L(-FW / 2 + 0.02, z0), L(FW / 2 + 0.03, z0)], 400); await wait(1900); await drag([L(x0, FD / 2), L(x0, z0 - 0.02)], 400); await wait(1300); await action('take'); await wait(1400);
  await act('by the plexiglass plate'); await wait(1400); await action('mist'); await wait(1700); await action('blot'); await wait(1500);
  await action('press'); await wait(5400);
  d.cutEnd();
  await say('Cover the plate with paper, and run it through the press.', 'At the press: the wheel turns and the bed runs under the roller and its felts.', async () => { await d.on('run'); await act('Turn the wheel'); }, 600);
  await d.cutStart(); await wait(5600); d.cutEnd();
  await action('peel');
  if (BOARD) { await wait(3000); await say('', 'No words: the paper lifts off the plate.'); } else await d.hold(2200);
  await d.cutStart();
  await action('take'); await wait(1500); await at(3.0, 6.6, Math.PI, -0.45); await wait(500); await act('drying rack'); await wait(1800);
  d.cutEnd();
  if (BOARD) await say('', 'No words: the finished monotype, shown large like the cyanotype.'); else await d.hold(1800);

  /* screen print */
  part = 'Screen print';
  await d.cutStart();
  await p.evaluate(`__studio.setHud({ finished: null })`); await wait(300);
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
  await say('In screen printing, you push ink through a mesh stencil onto paper.', 'The squeegee drags red ink down the screen.', async () => { await drag([await W('press', 1.56, 0.914, 0.95 - 0.205), await W('press', 1.56, 0.914, 0.95 + 0.2)], 1700); });
  await act('Lift the screen');
  if (BOARD) { await wait(1500); await say('', 'No words: the screen lifts and the print is there.'); } else await d.hold(1800);

  // sign-off, from the room itself
  part = 'Closing';
  await d.cutStart();
  await p.evaluate(`__studio.stepBack()`); await wait(900); await at(1.6, 6.9, -0.75, -0.2); await wait(800);
  await p.getByRole('button', { name: 'Steps', exact: true }).click(); await wait(300); await p.locator('.st-pick.on').click(); await wait(300); // nothing left chosen: the map goes
  await p.evaluate(`const q = document.createElement('style'); q.textContent = '.st-marks { display: none !important }'; document.head.appendChild(q);`);
  await d.title('');
  d.cutEnd();
  await say('I\'ll add more processes as I learn them.', 'Back in the room, nothing selected.');
  await p.evaluate(`document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:#fff;z-index:2147483646"></div>')`); await wait(350); // to white, as the card is, so the cut does not flash
  await d.cutStart();
  await p.goto('http://localhost:5179/'); await p.waitForLoadState('networkidle'); await wait(400); await withBanner(); // the cards are drawn over the editor's page, with the app's own banner
  await d.card('printmaking.hyeyoungjo.com', '', 'Happy printmaking!');
  d.cutEnd();
  if (!BOARD) await d.hold(700);
  await say('Happy printmaking!', 'Closing card with the address.', undefined, 1500);

  if (BOARD) { // the script and its pictures as one page, and that page as a PDF
    const words = frames.reduce((n, f) => n + (f.line ? f.line.split(/\s+/).length : 0), 0), esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const html = `<!doctype html><meta charset="utf-8"><title>Printmaking studio demo: script and storyboard</title><style>
      @page { size: A4; margin: 14mm } body { font: 11pt/1.45 system-ui, sans-serif; color: #18181b; margin: 0 } h1 { font-size: 20pt; margin: 0 0 4pt } .lead { color: #52525b; margin: 0 0 12pt }
      h2 { font-size: 13pt; margin: 14pt 0 6pt; break-after: avoid } .f { display: grid; grid-template-columns: 62mm 1fr; gap: 6mm; margin: 0 0 6mm; break-inside: avoid } img { width: 62mm; border: 0.5pt solid #d4d4d8 }
      .n { color: #71717a; font-size: 9pt } .l { font-size: 12.5pt; font-weight: 600; margin: 1pt 0 3pt } .s { color: #3f3f46; margin: 0 }</style>
      <h1>Printmaking studio: demo video script and storyboard</h1>
      <p class="lead">A narrated screen recording of a first-person virtual print studio in the browser (printmaking.hyeyoungjo.com). ${frames.length} spoken lines, ${words} words, about ${Math.round(words / 2 + frames.length * 0.5)} seconds at the narrator's pace. Each row is one spoken line (bold) and what is on screen while it is spoken. Waiting (drying, exposure, loading) is cut. The voice is the maker's own; she is a printmaking student showing a tool she built.</p>
      ${frames.map((f, i) => `${i === 0 || frames[i - 1].part !== f.part ? `<h2>${esc(f.part)}</h2>` : ''}<div class="f"><img src="${f.img}"><div><div class="n">${i + 1}</div><p class="l">${esc(f.line || '(no words)')}</p><p class="s">${esc(f.shows)}</p></div></div>`).join('\n')}`;
    writeFileSync(join(DIR, 'storyboard.html'), html);
    const page = await p.context().newPage(); await page.goto(`file://${join(DIR, 'storyboard.html')}`); await page.waitForLoadState('networkidle');
    await page.pdf({ path: join(DIR, 'storyboard.pdf'), format: 'A4', printBackground: true }); await page.close();
    console.log(`storyboard pdf: ${join(DIR, 'storyboard.pdf')} (${frames.length} lines, ${words} words)`);
  }
}, { narrate: true, captions: false, titleBand: true, lines: LINES });
