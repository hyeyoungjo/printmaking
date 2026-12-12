import { resolve } from 'node:path';
import { FIXED_RANDOM, drawMotif, ui } from './compose.ts';
import { record } from './lib.ts';

const PHOTO = resolve(import.meta.dirname, '../public/samples/haru-and-me.jpg');
const T = '/demos/teaser/';

await record('image-editor', async (d) => {
  const { page } = d, u = ui(page);
  const eye = (name: string) => u.layer(name).locator('.layer-tools button').first().dispatchEvent('click');
  // The finished artwork, taken back to color with only its first layers showing
  const openArtwork = async () => {
    await page.evaluate(`document.querySelector('.file-menu a').click()`);
    await u.example.waitFor();
    await u.example.dispatchEvent('click');
    await u.layer('Garden').waitFor();
    await d.hold(1800);
  };
  await page.evaluate(FIXED_RANDOM);
  await u.about.click();
  await page.evaluate(`window.__demoBanner = document.querySelector('.about h1').innerHTML`); // the app's own banner, for the cards
  await page.keyboard.press('Escape');

  // Decoded ahead, so a picture never shows up late
  await page.evaluate(`Promise.all(['photo','cyanotype','screen'].map((n) => { const i = new Image(); i.src = '${T}scene-' + n + '.jpg'; return i.decode(); }))`);

  // Teaser: what it is, what goes in, what comes out
  await d.card('An image editor for printmakers');
  await d.caption('This is an image editor for printmakers.', 0);
  await d.waitLine();
  await d.caption('Turn a photo into a design on clear film.', 0);
  await d.on('photo', 330);
  await d.scene(`${T}scene-photo.jpg`, 'Photo to film', ['Photo to film']);
  await d.waitLine();
  // Each print arrives with its name, a third of a second early so it is there when the word is
  await d.caption('Then use it to make a cyanotype, a blue print made with sunlight.', 0);
  await d.on('cyanotype', 330);
  await d.scene(`${T}scene-cyanotype.jpg`, 'Film to cyanotype', ['Cyanotype', 'a blue print made with sunlight']);
  await d.waitLine();
  await d.hold(900);
  await d.caption('Or a screen print, made by pushing ink through a mesh.', 0);
  await d.on('screen', 330);
  await d.scene(`${T}scene-screen.jpg`, 'Film to screen print', ['Screen print', 'ink pushed through a mesh']);
  await d.waitLine();
  await d.hold(1300);

  // The editor
  await d.cutStart();
  await openArtwork();
  await d.title('Printmaking');
  await d.scene(null);
  d.cutEnd();
  await d.caption('Design your image here, and preview the film as you go.', 0);
  await d.on('image');
  await d.point(u.sheet, 'Your image');
  await d.on('preview');
  await d.point(page.locator('.film-sheet'), 'The film', 'below');
  await d.waitLine();

  // Photo
  await d.title('Photo');
  await page.evaluate(`document.querySelector('.file-menu a').click()`);
  await d.hold(500);
  await page.evaluate(FIXED_RANDOM);
  await d.caption('Start with a photo and cut out the subject in one click.', 0);
  await d.point(u.choose, '');
  await d.moveTo(u.choose);
  await d.on('photo');
  await u.file.setInputFiles(PHOTO);
  await d.hold(500);
  await d.press(u.cut, 'click', 'Cut out the subject');
  await d.cutStart();
  await u.working.waitFor({ state: 'detached', timeout: 90000 });
  await d.expect(page.locator('.lname', { hasText: 'Cutout' }), 'the photo cut out');
  await d.hold(1000);
  d.cutEnd();
  await d.hold(1300);

  // Pattern, drawn in one stroke
  await d.title('Pattern');
  await d.caption('Add a pattern, or draw your own.', 0);
  await d.press(u.addPattern, 'pattern');
  await d.press(u.own, 'own', 'Make your own', 'below');
  await d.waitLine();
  await d.click(u.leaves, 150);
  await d.click(u.eight, 250);
  await d.point(u.pad, 'One stroke', 'below');
  await d.caption('One stroke can become a whole ornament.', 0);
  await d.on('stroke');
  await drawMotif(page, 34);
  await d.waitLine();
  await d.hold(900);
  await d.point(null);

  // The same sheet, as the rest of the artwork lands on it
  await d.cutStart();
  await openArtwork();
  for (const n of ['Halo', 'Garden', 'Lace']) await eye(n);
  await u.layer('Haru and me').locator('.layer-main').dispatchEvent('click');
  await u.positive.dispatchEvent('click');
  await u.cutout.dispatchEvent('click'); // folded, so the next tool has room
  await u.saturation.dispatchEvent('click');
  await u.saturationBar.fill('100');
  await d.hold(1600);
  d.cutEnd();
  await d.caption('Keep adding layers until it feels right.', 250);
  for (const n of ['Halo', 'Garden', 'Lace']) { await eye(n); await d.hold(650); }
  await d.waitLine();

  // Cyanotype
  await d.title('Cyanotype');
  await d.caption('For cyanotype, make your photo black and white, then switch it to negative.', 0);
  await d.point(u.saturationBar, 'Saturation', 'below');
  const sat = (await u.saturationBar.boundingBox())!, satY = sat.y + sat.height / 2;
  await page.mouse.move(sat.x + sat.width - 8, satY, { steps: 14 });
  await d.on('black', 100);
  await page.mouse.down();
  await page.mouse.move(sat.x + 2, satY, { steps: 16 });
  await page.mouse.up();
  await d.hold(250);
  await d.press(u.negative, 'negative', 'Negative', 'below');
  await d.waitLine();
  await d.caption('And preview how your print will look.', 0);
  await d.on('preview');
  await d.point(u.printView, 'The cyanotype', 'above');
  await d.waitLine();
  await d.hold(700);

  // Screen print
  await d.title('Screen print');
  await d.caption('For screen printing, switch back to positive.', 0);
  await d.press(u.screen, 'printing', 'Screen print', 'above');
  await d.press(u.positive, 'positive', 'Positive', 'below');
  await d.waitLine();
  await u.saturation.dispatchEvent('click'); // folded, so the next tool has room
  await d.caption('Then turn the grays into lines or dots, and adjust their size.', 0);
  await d.click(u.halftone, 100);
  await d.press(u.lines, 'lines', 'Lines', 'below');
  await d.press(u.dots, 'dots', 'Dots', 'below');
  await d.point(u.dotSize, 'Size', 'below');
  const bar = (await u.dotSize.boundingBox())!, knob = (v: number) => bar.x + 8 + (bar.width - 16) * ((v - 5) / 60);
  await page.mouse.move(knob(18), bar.y + bar.height / 2, { steps: 10 });
  await d.on('size', 150);
  await page.mouse.down();
  await page.mouse.move(knob(8), bar.y + bar.height / 2, { steps: 14 });
  await page.mouse.up();
  await d.waitLine();
  await d.point(u.sheet, '');
  await d.hold(1300);
  await d.point(null);
  await d.caption('Then pick an ink color, and pull the squeegee.', 0);
  await d.press(u.red, 'color', 'Ink', 'above');
  await d.waitLine();
  await d.hold(1500);

  // Export, with nothing selected: the work is done
  await u.layer('Paper').locator('.layer-main').dispatchEvent('click');
  await d.title('Export');
  await d.caption('Export your image at full size, ready to print on film.', 0);
  await d.press(u.exportButton, 'image', 'Export image', 'below');
  await d.waitLine();
  await d.hold(300);
  await page.keyboard.press('Escape');

  // Sign off from the tool itself
  await d.title('');
  await d.caption('Your images stay in your browser. Nothing is uploaded.', 0);
  await d.waitLine();
  await d.card('printmaking.hyeyoungjo.com', '', 'Happy printmaking!');
  await d.hold(900);
  await d.caption('Happy printmaking!', 0);
  await d.waitLine();
  await d.hold(1600);
}, { narrate: true, captions: false, titleBand: true });
