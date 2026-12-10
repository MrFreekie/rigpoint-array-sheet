// Cable picks and custom points: the two pop-outs beside Venue, the plot, the rigging summary and the saved file.

import { expect, test, type Page } from '@playwright/test';
import { openPdf, samplePdf, save, start } from './helpers';

const preview = (page: Page) => page.getByTestId('plot-svg').first();

test('a cable pick from two single pickups lands on the plot and in the rigging summary, and is saved', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-picks-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable picks' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('add-cable-pick').click();
  await dialog.getByLabel('First line').selectOption({ label: 'PA1, KARA II L Main (azimuth)' });
  await dialog.getByLabel('Second line').selectOption({ label: 'PA3, KARA II L Out (azimuth)' });
  await dialog.getByLabel('Weight (kg)').fill('150');
  await dialog.getByLabel(/Mirror/).check();
  await expect(dialog.getByTestId('cable-pick-where')).toContainText('X 10.00 m, Y -4.14 m. CP2: X -10.00 m, Y -4.14 m');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('cable-picks-button')).toHaveText('Cable picks: 1');
  await expect(preview(page)).toContainText('CP1  150* kg');
  await expect(preview(page)).toContainText('CP2  150* kg');
  const table = page.getByTestId('rigging-extra-points');
  await expect(table).toContainText('PA1 azimuth with PA3 azimuth');
  await expect(table).toContainText('Mirror of CP1');
  const saved = await save(page);
  expect(saved.json['format']).toBe('arraysheet/24');
  expect(saved.json['cable_picks']).toEqual([expect.objectContaining({ weight: '150', mirror: true, shape: 'half' })]);
});

test('a custom point takes its typed name and place, and C1 when it has no name', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('custom-points-button').click();
  const dialog = page.getByRole('dialog', { name: 'Custom points' });
  await dialog.getByTestId('add-custom-point').click();
  await dialog.getByTestId('add-custom-point').click();
  await dialog.getByLabel('Name, point 1').fill('FOH');
  await dialog.getByLabel('X (m), point 1').fill('0');
  await dialog.getByLabel('Y (m), point 1').fill('-20');
  await dialog.getByLabel('Notes, point 1').fill('Delay feed');
  await dialog.getByLabel('X (m), point 2').fill('2');
  await dialog.getByLabel('Y (m), point 2').fill('3');
  // Only a coordinate can be typed.
  await dialog.getByLabel('Y (m), point 2').pressSequentially('x');
  await expect(dialog.getByLabel('Y (m), point 2')).toHaveValue('3');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(preview(page)).toContainText('FOH');
  await expect(preview(page)).toContainText('C1');
  const table = page.getByTestId('rigging-extra-points');
  await expect(table).toContainText('Delay feed');
  await expect(table).toContainText('Custom point');
  const saved = await save(page);
  expect(saved.json['custom_points']).toEqual([expect.objectContaining({ name: 'FOH', x: '0', y: '-20' }), expect.objectContaining({ name: '', x: '2', y: '3' })]);
});
