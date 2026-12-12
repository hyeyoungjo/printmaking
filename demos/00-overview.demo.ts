import { resolve } from 'node:path';
import { FIXED_RANDOM, drawMotif, ui } from './compose.ts';
import { record } from './lib.ts';

const PHOTO = resolve(import.meta.dirname, '../public/samples/haru-and-me.jpg');
const T = '/demos/teaser/';

await record('00-overview', async (d) => {
  const { page } = d, u = ui(page);
  await page.evaluate(FIXED_RANDOM);
  // the app's own banner, for the cards
  await u.about.click();
  await page.evaluate(`window.__demoBanner = document.querySelector('.about h1').innerHTML`);
  await page.keyboard.press('Escape');

  // Teaser: what it is, what goes in, what comes out
  await d.caption('This is Printmaking, an image editor for printmakers.', 0);
  await d.card('An image editor for printmakers');
  await d.waitLine();
  await d.caption('Turn a photo into a transparency.', 0);
  await d.scene(`${T}scene-photo.jpg`, 'Photo to film');
  await d.waitLine();
  await d.caption('And use it to make a cyanotype or a screen print.', 0);
  await d.scene(`${T}scene-cyanotype.jpg`, 'Film to cyanotype');
  await d.hold(1900);
  await d.scene(`${T}scene-screen.jpg`, 'Film to screen print');
  await d.waitLine();
  await d.hold(900);

  // Bridge
  await u.example.dispatchEvent('click'); // it is under the picture
  await page.locator('.lname', { hasText: 'Garden' }).waitFor();
  await d.hold(1500);
  await d.title('Printmaking');
  await d.scene(null);
  await d.caption('Design your image here, then print it onto clear film.', 600);
  await d.point(u.sheet, 'Your image');
  await d.hold(1500);
  await d.point(page.locator('.film-sheet'), 'The film', 'below');
  await d.waitLine();

  // Photo
  await d.title('Photo');
  await d.click(u.fresh, 600);
  await page.evaluate(FIXED_RANDOM);
  await d.caption('Start with a photo and cut out the subject.', 0);
  await d.moveTo(u.choose);
  await u.file.setInputFiles(PHOTO);
  await d.hold(1300);
  await d.click(u.cut, 200);
  await d.cutStart();
  await u.working.waitFor({ state: 'detached', timeout: 90000 });
  await d.expect(page.locator('.lname', { hasText: 'Cutout' }), 'the photo cut out');
  await d.hold(1200);
  d.cutEnd();
  await d.point(u.cut, 'Cut out in one click');
  await d.hold(1200);

  // Pattern
  await d.title('Pattern');
  await d.caption('Add a pattern, or draw your own.', 0);
  await d.click(u.addPattern, 900);
  await d.point(page.locator('.swatches'), 'Eight patterns to start from', 'below');
  await d.hold(1300);
  await d.point(null);
  await d.click(u.own, 400);
  await d.click(u.leaves, 200);
  await d.click(u.eight, 200);
  await d.caption('One stroke can become a whole ornament.', 0);
  await drawMotif(page);
  await d.hold(900);
  await d.point(u.pad, 'One stroke, repeated 8 times', 'below');
  await d.waitLine();
  await d.hold(500);

  // Cyanotype
  await d.title('Cyanotype');
  await d.caption('Switch to a negative for cyanotype.', 0);
  await d.click(u.negative, 900);
  await d.point(u.previews.first(), 'The film', 'below');
  await d.waitLine();
  await d.caption("Here's a preview of the cyanotype.", 0);
  await d.point(u.previews.last(), 'The cyanotype it makes', 'above');
  await d.waitLine();

  // Screen print
  await d.title('Screen print');
  await d.caption('For screen printing, pick an ink color and pull the squeegee.', 0);
  await d.click(u.screen, 700);
  await d.click(u.positive, 300);
  await d.click(u.halftone, 900);
  await d.click(u.red, 1200);
  await d.point(u.previews.last(), 'Pull the ink across', 'above');
  await d.hold(1600);
  await d.waitLine();

  // Export
  await d.title('Export');
  await d.caption('Export at full size, ready to print.', 0);
  await d.click(u.exportButton, 900);
  await d.point(page.locator('.export-thumb'), 'Exactly what you see', 'below');
  await d.waitLine();
  await d.point(null);
  await page.keyboard.press('Escape');

  await d.caption("It's free, and your photos never leave your computer.", 0);
  await d.scene(`${T}scene-screen.jpg`, 'Finished prints');
  await d.waitLine();
  await d.card('printmaking.hyeyoungjo.com', 'Free. Runs in your browser.');
  await d.hold(2200);
}, { narrate: true, captions: false, titleBand: true });
