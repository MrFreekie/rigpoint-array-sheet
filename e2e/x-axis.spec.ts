// The optional X axis of the plot: its box under the plot, and the Y boxes and tables when it is the origin.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { openPdf, samplePdf, save, start } from './helpers';

async function inXAxis(page: Page, fn: (box: Locator) => Promise<void>): Promise<void> {
  await page.getByTestId('x-axis-button').click();
  const box = page.getByRole('dialog', { name: 'X axis' });
  await fn(box);
  await box.getByRole('button', { name: 'Close' }).click();
}

test('an X axis used as the origin moves the printed Y and the Y boxes, and saves Soundvision figures', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const preview = page.getByTestId('plot-svg').first();
  await inXAxis(page, async (settings) => {
    const y = settings.getByLabel('Y from the Soundvision origin (m)');
    await expect(y).toBeDisabled();
    await settings.getByLabel('Show an X axis').check();
    await y.fill('4.5');
    await settings.getByLabel('X axis label').fill('DSE');
    await settings.getByLabel('Use it as the origin for X and Y').check();
  });
  await expect(page.getByTestId('x-axis-button')).toHaveText('X axis: origin');
  await expect(preview).toContainText('X/Y are measured from DSE.');
  await expect(page.getByTestId('rigging-origin-note')).toContainText('measured from DSE.');

  await page.getByTestId('custom-points-button').click();
  const dialog = page.getByRole('dialog', { name: 'Custom points' });
  await expect(dialog).toContainText('in metres from DSE');
  await dialog.getByTestId('add-custom-point').click();
  await dialog.getByLabel('X (m), point 1').fill('1');
  const box = dialog.getByLabel('Y (m), point 1');
  // Typed one key at a time, so a figure on the way to another is not tidied.
  await box.pressSequentially('-1.05');
  await expect(box).toHaveValue('-1.05');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('rigging-extra-points')).toContainText('-1.05');

  const saved = await save(page);
  expect(saved.json['custom_points']).toEqual([expect.objectContaining({ x: '1', y: '3.45' })]);
  expect(saved.json['job']).toMatchObject({ x_axis_show: true, x_axis_y: '4.5', x_axis_label: 'DSE', x_axis_origin: true });

  // Switching it off moves nothing that was stored.
  await inXAxis(page, async (settings) => {
    await settings.getByLabel('Use it as the origin for X and Y').uncheck();
  });
  await page.getByTestId('custom-points-button').click();
  await expect(page.getByRole('dialog', { name: 'Custom points' }).getByLabel('Y (m), point 1')).toHaveValue('3.45');
});
