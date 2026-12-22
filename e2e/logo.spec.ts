import { expect, test } from '@playwright/test';
import { makePng } from '../src/testing/make-png';
import { openPdf, openSettings, samplePdf } from './helpers';

const picture = { name: 'logo.png', mimeType: 'image/png', buffer: makePng(900, 300) };

test('a logo chosen in Settings is shown on the plot and the printed cards', async ({ page }) => {
  await page.goto('./');
  await openPdf(page, samplePdf('a'));
  const dialog = await openSettings(page);
  await dialog.getByTestId('logo-file').setInputFiles(picture);
  await expect(dialog.getByAltText('The logo of this show')).toBeVisible();
  // A page open in a browser tab keeps no history.
  await expect(dialog.getByRole('list', { name: 'Logos used before' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('svg image').first()).toBeAttached();
  await expect(page.locator('.as-panel-logo').first()).toBeAttached();
});

test('the installed app offers the logos used before', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => (query === '(display-mode: standalone)' ? ({ ...real(query), matches: true } as MediaQueryList) : real(query));
  });
  await page.goto('./');
  await openPdf(page, samplePdf('a'));
  let dialog = await openSettings(page);
  await dialog.getByTestId('logo-file').setInputFiles(picture);
  await expect(dialog.getByRole('button', { name: 'Use logo 1' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Remove logo' }).click();
  await page.reload();
  await openPdf(page, samplePdf('a'));
  dialog = await openSettings(page);
  await dialog.getByRole('button', { name: 'Use logo 1' }).click();
  await expect(dialog.getByAltText('The logo of this show')).toBeVisible();
  await dialog.getByRole('button', { name: 'Forget logo 1' }).click();
  await expect(dialog.getByRole('button', { name: 'Use logo 1' })).toHaveCount(0);
});

test('a square logo stays inside the printed panel header, clear of the status', async ({ page }) => {
  await page.goto('./');
  await openPdf(page, samplePdf('a'));
  // A Draft with no revision prints no status, so type one to have something beside the logo.
  await page.getByRole('textbox', { name: 'Revision', exact: true }).fill('Rev B');
  const dialog = await openSettings(page);
  await dialog.getByTestId('logo-file').setInputFiles({ ...picture, buffer: makePng(200, 200) });
  await expect(dialog.getByAltText('The logo of this show')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.emulateMedia({ media: 'print' });
  const head = page.locator('.as-panel-head').first();
  const box = (await head.boundingBox())!;
  const logo = (await head.locator('.as-panel-logo').boundingBox())!;
  const status = (await head.locator('.as-panel-status').boundingBox())!;
  expect(logo.y + logo.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
  expect(logo.x + logo.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
  expect(status.x + status.width).toBeLessThanOrEqual(logo.x);
});
