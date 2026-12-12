import { resolve } from 'node:path';
import { FIXED_RANDOM, drawMotif, ui } from './compose.ts';
import { record } from './lib.ts';

const PHOTO = resolve(import.meta.dirname, '../public/samples/haru-and-me.jpg');
const T = '/demos/teaser/';

await record('00-overview', async (d) => {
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

  // Teaser: what it is, what goes in, what comes out
  await d.card('An image editor for printmakers');
  await d.caption('This is Printmaking, an image editor for printmakers.', 0);
  await d.waitLine();
  await d.caption('Turn a photo into a design on clear film.', 0);
  await d.scene(`${T}scene-photo.jpg`, 'Photo to film');
  await d.waitLine();
  await d.hold(500);
  await d.caption('Then use the film to make a cyanotype or a screen print.', 0);
  await d.scene(`${T}scene-cyanotype.jpg`, 'Film to cyanotype');
  await d.hold(2900);
  await d.scene(`${T}scene-screen.jpg`, 'Film to screen print');
  await d.waitLine();
  await d.hold(1700);

  // The editor
  await openArtwork();
  await d.title('Printmaking');
  await d.scene(null);
  await d.caption('Design your image here, and preview the film as you go.', 500);
  await d.point(u.sheet, 'Your image');
  await d.hold(1300);
  await d.focus([page.locator('.stage-head').first(), u.filmView, u.printHead, u.printView], 1.5);
  await d.point(page.locator('.film-sheet'), 'The film', 'below');
  await d.waitLine();
  await d.hold(500);

  // Photo
  await d.title('Photo');
  await d.focus(null);
  await d.click(u.fresh, 500);
  await page.evaluate(FIXED_RANDOM);
  await d.caption('Start with a photo and cut out the subject in one click.', 0);
  await d.moveTo(u.choose);
  await u.file.setInputFiles(PHOTO);
  await d.hold(1100);
  await d.focus([u.cut, u.sheet], 1.5);
  await d.point(u.cut, 'Cut out the subject');
  await d.click(u.cut, 300);
  await d.cutStart();
  await u.working.waitFor({ state: 'detached', timeout: 90000 });
  await d.expect(page.locator('.lname', { hasText: 'Cutout' }), 'the photo cut out');
  await d.hold(1200);
  d.cutEnd();
  await d.point(null);
  await d.hold(1500);

  // Pattern, drawn in one stroke
  await d.title('Pattern');
  await d.focus(null);
  await d.caption('Add a pattern, or draw your own.', 0);
  await d.click(u.addPattern, 700);
  await d.focus([u.tools], 1.7);
  await d.point(page.locator('.swatches'), 'Eight to start from', 'below');
  await d.hold(900);
  await d.point(null);
  await d.click(u.own, 300);
  await d.click(u.leaves, 150);
  await d.click(u.eight, 150);
  await d.focus([u.pad, u.eight], 2.6);
  await d.caption('One stroke can become a whole ornament.', 0);
  await drawMotif(page, 46);
  await d.hold(700);
  await d.point(u.pad, 'One stroke', 'below');
  await d.waitLine();
  await d.focus(null);
  await d.hold(1100);

  // The same sheet, as the rest of the artwork lands on it
  await d.cutStart();
  await openArtwork();
  for (const n of ['Halo', 'Garden', 'Lace']) await eye(n);
  await u.layer('Haru and me').locator('.layer-main').dispatchEvent('click');
  await page.getByRole('radio', { name: 'Positive' }).dispatchEvent('click');
  await d.hold(1600);
  d.cutEnd();
  await d.focus([u.sheet], 1.25);
  for (const n of ['Halo', 'Garden', 'Lace']) { await eye(n); await d.hold(750); }
  await d.point(u.sheet, '');
  await d.point(null);
  await d.hold(700);

  // Cyanotype
  await d.title('Cyanotype');
  await d.focus(null);
  await d.caption('For cyanotype, switch your photo to negative.', 0);
  await d.focus([u.sheet, u.printHead, u.printView], 1.3);
  await d.click(u.negative, 1300);
  await d.waitLine();
  await d.caption('And preview how your print will look.', 0);
  await d.focus([u.printHead, u.printView], 1.9);
  await d.point(u.printView, '');
  await d.hold(500);
  await d.point(null);
  await d.waitLine();
  await d.hold(900);

  // Screen print: stay close, and take time over the pull
  await d.title('Screen print');
  await d.caption('For screen printing, pick an ink color and pull the squeegee.', 0);
  await d.click(u.screen, 500);
  await d.click(u.positive, 300);
  await d.click(u.halftone, 600);
  await d.focus([u.printHead, u.printView], 1.9);
  await d.click(u.red, 1500);
  await d.point(page.locator('.ink-pots'), '');
  await d.point(null);
  await d.hold(1900);
  await d.waitLine();
  await d.hold(700);

  // Export
  await d.title('Export');
  await d.focus(null);
  await d.caption('Export your film at full size, ready to print.', 0);
  await d.click(u.exportButton, 800);
  await d.point(page.locator('.export-thumb'), 'Exactly what you see', 'below');
  await d.waitLine();
  await d.point(null);
  await page.keyboard.press('Escape');

  await d.title('');
  await d.caption("Your images stay in your browser. Nothing is uploaded.", 0);
  await d.scene(`${T}scene-screen.jpg`, 'Finished prints');
  await d.waitLine();
  await d.card('printmaking.hyeyoungjo.com', 'Your images stay in your browser.');
  await d.hold(2300);
}, { narrate: true, captions: false, titleBand: true });
