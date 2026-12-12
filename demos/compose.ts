import type { Locator, Page } from 'playwright';

/** The sheet every shot is about: the sample photo cut out over an ornament drawn in one stroke. */
export interface Hands { click(t: Locator, hold?: number): Promise<void>; hold(ms: number): Promise<void> }

export const ui = (page: Page) => ({
  choose: page.locator('.empty label.btn'),
  file: page.locator('.empty input[type=file]'),
  example: page.getByRole('button', { name: 'Or open this example' }),
  about: page.getByRole('button', { name: 'About', exact: true }),
  fresh: page.getByRole('link', { name: 'New' }),
  sheet: page.locator('.sheet-wrap'),
  previews: page.locator('.preview-view'),
  cut: page.locator('.switch', { hasText: 'Cut out the subject' }),
  working: page.locator('.progress'),
  addPattern: page.getByRole('button', { name: '+ Pattern' }),
  own: page.getByRole('button', { name: 'Make your own' }),
  leaves: page.getByRole('radio', { name: 'Leaves' }),
  eight: page.getByRole('radio', { name: 'Mirrored and repeated 8 times' }),
  pad: page.locator('.tile-pad'),
  photoLayer: page.locator('.layer-main', { hasText: 'haru-and-me' }),
  filmRow: page.locator('.panel.right .tool-row', { hasText: 'Film' }),
  negative: page.locator('.panel.right').getByRole('radio', { name: 'Negative' }),
  screen: page.getByRole('radio', { name: 'Screen print' }),
  halftone: page.locator('.section-head', { hasText: 'Halftone' }),
  cutout: page.locator('.section-head', { hasText: 'Cutout' }),
  saturation: page.locator('.section-head', { hasText: 'Saturation' }),
  saturationBar: page.locator('.panel.right .slider', { hasText: 'Saturation' }).locator('input'),
  lines: page.getByRole('radio', { name: 'Lines' }),
  dots: page.getByRole('radio', { name: 'Dots' }),
  dotSize: page.locator('.slider', { hasText: 'per inch' }).locator('input'),
  positive: page.locator('.panel.right').getByRole('radio', { name: 'Positive' }),
  red: page.getByRole('button', { name: 'Red ink' }),
  printHead: page.locator('.print-head'),
  printView: page.locator('.preview-view').last(),
  filmView: page.locator('.preview-view').first(),
  tools: page.locator('.panel.right .section').first(),
  layer: (name: string) => page.locator('.layer-list li', { hasText: name }),
  exportButton: page.getByRole('button', { name: 'Export image' }),
});

/** One stroke on the tile, in tile units (0..100). */
export async function drawMotif(page: Page, pace = 26) {
  const b = (await ui(page).pad.boundingBox())!, k = b.width / 152;
  const at = (x: number, y: number) => [b.x + (x + 26) * k, b.y + (y + 26) * k] as const;
  const pts: [number, number][] = [[53, 44], [58, 34], [67, 26], [70, 14], [62, 7], [53, 9]];
  await page.mouse.move(...at(...pts[0]), { steps: 12 });
  await page.mouse.down();
  for (let i = 1; i < pts.length; i++) {
    for (let s = 1; s <= 8; s++) {
      const [a, c] = [pts[i - 1], pts[i]];
      await page.mouse.move(...at(a[0] + ((c[0] - a[0]) * s) / 8, a[1] + ((c[1] - a[1]) * s) / 8));
      await page.waitForTimeout(pace);
    }
  }
  await page.mouse.up();
}

/** Same ornament and same shuffle on every take. */
export const FIXED_RANDOM = `(() => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })()`;
