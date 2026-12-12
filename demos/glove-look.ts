// The gloved hand by itself, in each hold, from four sides, with a rod where the handle sits. OUT=dir npx tsx demos/glove-look.ts
import { chromium } from 'playwright';
const OUT = process.env.OUT ?? '/tmp';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 200)));
await p.goto('http://localhost:5179/?room#/studio'); await p.waitForFunction('window.__studio && !document.querySelector(".st-later")', undefined, { timeout: 60000 });
await p.evaluate(`(async () => {
  const { buildGlove } = await import('/src/studio/room/glove.ts');
  const g = __studio, cam = g.camera, V = cam.position.constructor, holds = ['fist', 'light', 'flat'];
  const views = [[0, 0, 0], [-1.57, 0, 0], [0, 1.57, 0], [1.57, 0, 0], [0, 3.14, 0], [0, -1.57, 0]]; // back of hand, from the fingertips... 
  const rig = new g.scene.constructor(); window.__rig = rig;
  holds.forEach((h, r) => views.forEach((v, c) => {
    const glove = buildGlove(), seat = glove.hold(h), pivot = new glove.group.constructor();
    const rod = glove.group.children[0].clone(); rod.geometry = new rod.geometry.constructor(); 
    pivot.add(glove.group); glove.group.position.set(0, -0.06, 0);
    const mark = glove.group.children[3].clone(); mark.material = mark.material.clone(); mark.material.color.set('#c9a36a'); mark.scale.set(h === 'fist' ? 0.5 : 0.16, 2.2, h === 'fist' ? 0.5 : 0.16); mark.rotation.z = Math.PI / 2; mark.position.copy(seat); glove.group.add(mark);
    pivot.rotation.set(v[0], v[1], v[2]);
    pivot.position.set((c - 2.5) * 0.2, (1 - r) * 0.22, -0.75);
    rig.add(pivot);
  }));
  cam.add(rig); g.scene.add(cam);
  const back = new rig.children[0].children[0].children[0].constructor(new rig.children[0].children[0].children[0].geometry.constructor(3, 2, 0.01), new rig.children[0].children[0].children[0].material.constructor({ color: '#cfd6dc', roughness: 1 }));
  back.position.set(0, 0, -1.1); rig.add(back);
  g.wake(1); g.renderer.render(g.scene, cam);
})()`);
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/glove.png` });
await b.close();
