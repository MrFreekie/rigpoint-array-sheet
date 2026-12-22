// Auto cable picks and custom points: the two pop-outs beside Venue, the plot, the rigging summary and the saved file.

import { expect, test, type Page } from '@playwright/test';
import { inSettings, openPdf, samplePdf, save, start } from './helpers';

const preview = (page: Page) => page.getByTestId('plot-svg').first();

test('an auto cable pick from two single pickups lands on the plot and in the rigging summary, and is saved', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-picks-button').click();
  const dialog = page.getByRole('dialog', { name: 'Auto cable picks' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('add-cable-pick').click();
  await dialog.getByLabel('First line').selectOption({ label: 'PA1, KARA II L Main (azimuth)' });
  await dialog.getByLabel('Second line').selectOption({ label: 'PA3, KARA II L Out (azimuth)' });
  await dialog.getByLabel('Weight (kg)').fill('150');
  await dialog.getByLabel(/Mirror/).check();
  await expect(dialog.getByTestId('cable-pick-where')).toContainText('X 10.00 m, Y -4.14 m. CP2: X -10.00 m, Y -4.14 m');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('cable-picks-button')).toHaveText('Auto cable picks: 2');
  await expect(preview(page)).toContainText('CP1  150* kg');
  await expect(preview(page)).toContainText('CP2  150* kg');
  const table = page.getByTestId('rigging-extra-points');
  await expect(table).toContainText('PA1 azimuth with PA3 azimuth');
  await expect(table).toContainText('Mirror of CP1');
  await expect(table).toContainText('Auto cable picks and custom points');
  const saved = await save(page);
  expect(saved.json['format']).toBe('arraysheet/34');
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
  // Only a coordinate can be typed: anything else stays in the box, red.
  await dialog.getByLabel('Y (m), point 2').pressSequentially('x');
  await expect(dialog.getByLabel('Y (m), point 2')).toHaveValue('3x');
  await expect(dialog.getByLabel('Y (m), point 2')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Y (m), point 2').fill('3');
  await expect(dialog.getByLabel('Y (m), point 2')).not.toHaveAttribute('aria-invalid', 'true');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(preview(page)).toContainText('FOH');
  await expect(preview(page)).toContainText('C1');
  const table = page.getByTestId('rigging-extra-points');
  await expect(table).toContainText('Delay feed');
  await expect(table).toContainText('Custom point');
  const saved = await save(page);
  expect(saved.json['custom_points']).toEqual([expect.objectContaining({ name: 'FOH', x: '0', y: '-20' }), expect.objectContaining({ name: '', x: '2', y: '3' })]);
});

test('a custom point can have a Z height, and a name that is another label on the plot is warned about', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('custom-points-button').click();
  const dialog = page.getByRole('dialog', { name: 'Custom points' });
  await dialog.getByTestId('add-custom-point').click();
  await dialog.getByLabel('Name, point 1').fill('Delay');
  await dialog.getByLabel('X (m), point 1').fill('4');
  await dialog.getByLabel('Y (m), point 1').fill('-6');
  await dialog.getByLabel('Z height (m), point 1').fill('4.2');
  // Only a height can be typed: anything else stays in the box, red.
  await dialog.getByLabel('Z height (m), point 1').pressSequentially('x');
  await expect(dialog.getByLabel('Z height (m), point 1')).toHaveValue('4.2x');
  await expect(dialog.getByLabel('Z height (m), point 1')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Z height (m), point 1').fill('4.2');
  await expect(dialog.getByTestId('custom-name-warning')).toHaveCount(0);
  // PA1 is the label of an array pickup in this report.
  await dialog.getByLabel('Name, point 1').fill('PA1');
  await expect(dialog.getByTestId('custom-name-warning')).toContainText('The label PA1 is used for more than one point on the plot');
  await dialog.getByLabel('Name, point 1').fill('Delay');
  await expect(dialog.getByTestId('custom-name-warning')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(preview(page)).toContainText(/Custom point\s*Z\s*4\.20\*\s*m/);
  await expect(page.getByTestId('rigging-extra-points')).toContainText('4.20*');
  const saved = await save(page);
  expect(saved.json['custom_points']).toEqual([expect.objectContaining({ name: 'Delay', z: '4.2' })]);
});

test('the prefixes in Settings rename the labels of the plot, the tables and the saved file', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('custom-points-button').click();
  const dialog = page.getByRole('dialog', { name: 'Custom points' });
  await dialog.getByTestId('add-custom-point').click();
  await dialog.getByLabel('X (m), point 1').fill('2');
  await dialog.getByLabel('Y (m), point 1').fill('3');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(preview(page)).toContainText('PA1');
  await expect(preview(page)).toContainText('C1');
  await inSettings(page, async (settings) => {
    await settings.getByLabel('Array pickups', { exact: true }).fill('AP');
    await settings.getByLabel('Custom points', { exact: true }).fill('K');
    // A prefix is letters or digits, and a blank one is not taken: the old one comes back when the box is left.
    await settings.getByLabel('Custom points', { exact: true }).fill('');
    await settings.getByLabel('Custom points', { exact: true }).blur();
    await expect(settings.getByLabel('Custom points', { exact: true })).toHaveValue('K');
    await settings.getByLabel('Auto cable picks', { exact: true }).fill('AP');
    await expect(settings.getByTestId('prefix-warning')).toContainText('Array pickups and Auto cable picks use the same prefix');
    await settings.getByLabel('Auto cable picks', { exact: true }).fill('CP');
  });
  await expect(preview(page)).toContainText('AP1');
  await expect(preview(page)).not.toContainText('PA1');
  await expect(preview(page)).toContainText('K1');
  await expect(page.getByTestId('rigging-pickups')).toContainText('AP1');
  await expect(page.getByTestId('rigging-extra-points')).toContainText('K1');
  const saved = await save(page);
  expect(saved.json['job']).toEqual(expect.objectContaining({ prefix_pa: 'AP', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'K' }));
});
