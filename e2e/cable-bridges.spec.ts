// Cable bridges: the pop-out beside Custom points, the plot, the rigging summary and the saved file.

import { expect, test, type Page } from '@playwright/test';
import { openJson, openPdf, samplePdf, save, start } from './helpers';

const preview = (page: Page) => page.getByTestId('plot-svg').first();

test('a cable bridge with four pickups lands on the plot with its loads, mirrors, and is listed and saved', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  // Nothing is placed until the first end is typed.
  await expect(bridge.getByTestId('cable-bridge-where')).toContainText('Not placed: type X and Y');
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await bridge.getByLabel('Bridge and cable weight (kg)').fill('300');
  // A 3 m bridge takes four pickups and no more: the fifth would be under a metre from the next.
  const add = bridge.getByTestId('add-bridge-pickup');
  await add.click();
  await add.click();
  await expect(add).toBeDisabled();
  await expect(bridge.getByTestId('cable-bridge-where')).toContainText('Length 3.00 m, spacing 1.00 m');
  await expect(bridge.getByTestId('bridge-load')).toHaveText(['40*', '110*', '110*', '40*']);
  await expect(bridge.getByTestId('bridge-share')).toHaveText(['13.3%*', '36.7%*', '36.7%*', '13.3%*']);
  await expect(dialog.getByTestId('cable-bridge-hint')).toContainText('This is a design aid. Check every figure before use.');
  await bridge.getByTestId('bridge-mirror').check();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('cable-bridges-button')).toHaveText('Cable bridges: 1');
  for (const label of ['TP1  40* kg', 'TP2  110* kg', 'TP3  110* kg', 'TP4  40* kg', 'TP5  40* kg', 'TP8  40* kg', 'Bridge A', 'Bridge B', 'Weight 300* kg', 'Cable bridge outline']) {
    await expect(preview(page)).toContainText(label);
  }
  const table = page.getByTestId('rigging-cable-bridges');
  await expect(table).toContainText('Bridge B, 3.00* m');
  await expect(table).toContainText('TP8');
  const saved = await save(page);
  expect(saved.json['format']).toBe('arraysheet/25');
  const [saved1] = saved.json['cable_bridges'] as { weight: string; mirror: boolean; x: string; pickups: unknown[] }[];
  expect(saved1).toMatchObject({ x: '-10', weight: '300', mirror: true });
  expect(saved1?.pickups).toHaveLength(4);
});

test('a typed name replaces its number without renumbering, and an additional weight is added to that pickup alone', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await bridge.getByLabel('Bridge and cable weight (kg)').fill('300');
  await bridge.getByTestId('add-bridge-pickup').click();
  await bridge.getByLabel('Name, pickup 1').fill('Stage L');
  await bridge.getByLabel('Additional weight, including cable drop (kg), pickup 1').fill('10');
  // Only a weight can be typed.
  await bridge.getByLabel('Additional weight, including cable drop (kg), pickup 1').pressSequentially('x');
  await expect(bridge.getByLabel('Additional weight, including cable drop (kg), pickup 1')).toHaveValue('10');
  await expect(bridge.getByLabel('Name, pickup 2')).toHaveAttribute('placeholder', 'TP2');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(preview(page)).toContainText('Stage L  66* kg');
  await expect(preview(page)).toContainText('TP2  188* kg');
  await expect(preview(page)).toContainText('TP3  56* kg');
  const table = page.getByTestId('rigging-cable-bridges');
  await expect(table).toContainText('Additional (kg)');
  await expect(table).toContainText('Stage L');
});

test('a figure that is wrong stops the bridge being placed and says which to check, and Remove pickup and Remove bridge work', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  const where = bridge.getByTestId('cable-bridge-where');
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  // A blank length cannot take another pickup, and a length that is not a number is not read as blank.
  await bridge.getByLabel('Length (m)').fill('');
  await expect(where).toContainText('Not placed: type the length');
  await expect(bridge.getByTestId('add-bridge-pickup')).toBeDisabled();
  await bridge.getByLabel('Length (m)').fill('.5');
  await expect(where).toContainText('Not placed: check the length');
  await expect(bridge.getByTestId('add-bridge-pickup')).toBeDisabled();
  await bridge.getByLabel('Length (m)').fill('3');
  await expect(where).not.toContainText('Not placed');
  await expect(bridge.getByTestId('add-bridge-pickup')).toBeEnabled();
  // An azimuth or a width that is typed and wrong is not drawn as the default.
  await bridge.getByLabel('Azimuth (degrees)').fill('400');
  await expect(where).toContainText('Not placed: check the azimuth');
  await bridge.getByLabel('Azimuth (degrees)').fill('');
  await bridge.getByLabel('Width (m)').fill('0.1');
  await expect(where).toContainText('Not placed: check the width');
  await bridge.getByLabel('Width (m)').fill('0.3');
  await expect(where).not.toContainText('Not placed');
  // The wrong figure is saved as typed and the file opens with the bridge still not placed.
  await bridge.getByLabel('Azimuth (degrees)').fill('400');
  await dialog.getByRole('button', { name: 'Close' }).click();
  const saved = await save(page);
  expect((saved.json['cable_bridges'] as { azimuth: string }[])[0]?.azimuth).toBe('400');
  await openJson(page, 'bridge.arraysheet.json', saved.text);
  await page.getByTestId('cable-bridges-button').click();
  await expect(page.getByRole('dialog', { name: 'Cable bridges' }).getByTestId('cable-bridge-where')).toContainText('Not placed: check the azimuth');
  // Remove pickup takes the last one that is not an end one, and Remove bridge takes the bridge.
  const reopened = page.getByRole('dialog', { name: 'Cable bridges' });
  const first = reopened.getByTestId('cable-bridge').first();
  await first.getByTestId('add-bridge-pickup').click();
  await expect(first.getByTestId('bridge-load')).toHaveCount(3);
  await first.getByTestId('remove-bridge-pickup').click();
  await expect(first.getByTestId('bridge-load')).toHaveCount(2);
  await expect(first.getByTestId('remove-bridge-pickup')).toBeDisabled();
  await first.getByTestId('remove-cable-bridge').click();
  await expect(reopened.getByTestId('cable-bridge')).toHaveCount(0);
});

test('two pickups with one label on the plot are warned about in the box and are not blocked', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await expect(dialog.getByTestId('bridge-label-warning')).toHaveCount(0);
  await bridge.getByLabel('Name, pickup 1').fill('S1');
  await bridge.getByLabel('Name, pickup 2').fill('S1');
  await expect(bridge.getByTestId('bridge-label-warning')).toContainText('S1');
  await expect(bridge.getByLabel('Name, pickup 2')).toHaveValue('S1');
  await bridge.getByLabel('Name, pickup 2').fill('S2');
  await expect(dialog.getByTestId('bridge-label-warning')).toHaveCount(0);
});

test('a rigging summary with more rows than its page holds says so, and blames the rows and not an array', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const saved = await save(page);
  const pickups = Array.from({ length: 50 }, () => ({ name: '', extra: '' }));
  const bridges = Array.from({ length: 4 }, () => ({ x: '-10', y: '-8', z1: '', length: '60', azimuth: '90', width: '0.3', z2: '', weight: '300', shape: 'half', mirror: true, pickups }));
  await openJson(page, 'many.arraysheet.json', JSON.stringify({ ...saved.json, cable_bridges: bridges }));
  await expect(page.getByTestId('cable-bridges-button')).toHaveText('Cable bridges: 4');
  await expect(page.getByRole('status').filter({ hasText: 'too many rows to fit' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('status').filter({ hasText: 'even in a long column' })).toHaveCount(0);
});
