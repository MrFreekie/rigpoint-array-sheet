// Cable bridges: the pop-out beside Custom points, the plot, the rigging summary and the saved file.

import { expect, test, type Page } from '@playwright/test';
import { changedPdf, inSettings, openJson, openPdf, samplePdf, save, start } from './helpers';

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
  await bridge.getByLabel('Bridge and cable run weight (kg)').fill('300');
  // A 3 m bridge takes four pickups and no more: the fifth would be under a metre from the next.
  const add = bridge.getByTestId('add-bridge-pickup');
  await add.click();
  await add.click();
  await expect(add).toBeDisabled();
  await expect(bridge.getByTestId('cable-bridge-where')).toContainText('plan 3.00 m, spacing 1.00 m');
  await expect(bridge.getByTestId('bridge-load')).toHaveText(['40*', '110*', '110*', '40*']);
  await expect(bridge.getByTestId('bridge-share')).toHaveText(['13.3%*', '36.7%*', '36.7%*', '13.3%*']);
  await expect(dialog.getByTestId('cable-bridge-hint')).toContainText('This is a design aid. Check every figure before use.');
  await bridge.getByTestId('bridge-mirror').check();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('cable-bridges-button')).toHaveText('Cable bridges: 2');
  for (const label of ['CB1  40* kg', 'CB2  110* kg', 'CB3  110* kg', 'CB4  40* kg', 'CB5  40* kg', 'CB8  40* kg', 'Bridge A', 'Bridge B', 'Cable bridge outline']) {
    await expect(preview(page)).toContainText(label);
  }
  // The plot does not print the weight of a bridge: the rigging summary has it, under Array weights.
  await expect(preview(page)).not.toContainText('Weight 300');
  const table = page.getByTestId('rigging-cable-bridges');
  await expect(table).toContainText('Bridge B, mirror of Bridge A');
  await expect(table).toContainText('CB8');
  const weights = page.getByTestId('rigging-bridge-weights');
  await expect(weights).toContainText('Bridge weights');
  await expect(weights).toContainText('Bridge A');
  await expect(weights).toContainText('Bridge B');
  await expect(weights).toContainText('300');
  await expect(weights).not.toContainText('never added to an array weight');
  await expect(weights.getByRole('columnheader')).toHaveText(['Bridge', 'Pickups', 'Length (m)', 'Bridge and cable run (kg)']);
  const saved = await save(page);
  expect(saved.json['format']).toBe('arraysheet/32');
  const [saved1] = saved.json['cable_bridges'] as { weight: string; mirror: boolean; x: string; pickups: unknown[] }[];
  expect(saved1).toMatchObject({ x: '-10', weight: '300', mirror: true });
  expect(saved1?.pickups).toHaveLength(4);
});

test('the prefix of the bridge labels is set in Settings, and an additional weight is added to that pickup alone', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await bridge.getByLabel('Bridge and cable run weight (kg)').fill('300');
  await bridge.getByTestId('add-bridge-pickup').click();
  // The prefix is not a box of the bridge any more.
  await expect(bridge.getByLabel('Label prefix')).toHaveCount(0);
  await bridge.getByLabel('Additional weight (kg), pickup 1').fill('10');
  // Only a weight can be typed: anything else stays in the box, red, and counts as blank.
  await bridge.getByLabel('Additional weight (kg), pickup 1').pressSequentially('x');
  await expect(bridge.getByLabel('Additional weight (kg), pickup 1')).toHaveValue('10x');
  await expect(bridge.getByLabel('Additional weight (kg), pickup 1')).toHaveAttribute('aria-invalid', 'true');
  await bridge.getByLabel('Additional weight (kg), pickup 1').fill('10');
  await expect(bridge.getByLabel('Additional weight (kg), pickup 1')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(bridge.getByTestId('bridge-label')).toHaveText(['CB1', 'CB2', 'CB3']);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await inSettings(page, async (settings) => {
    await settings.getByLabel('Cable bridges', { exact: true }).fill('Stag');
  });
  await expect(preview(page)).toContainText('Stag1  66* kg');
  await expect(preview(page)).toContainText('Stag2  188* kg');
  await expect(preview(page)).toContainText('Stag3  56* kg');
  const table = page.getByTestId('rigging-cable-bridges');
  await expect(table.getByRole('columnheader')).toHaveText(['Point', 'Bridge', 'X (m*)', 'Y (m*)', 'Z (m*)', 'Load (kg*)', 'Rating (symbol, Settings)']);
  await expect(table.getByRole('row', { name: /Stag1/ })).toContainText('66*');
  await expect(table).toContainText('Stag3');
  const saved = await save(page);
  expect((saved.json['job'] as { prefix_cb: string }).prefix_cb).toBe('Stag');
});

test('shortening the length takes pickups off the end to fit and says so', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await bridge.getByLabel('Bridge and cable run weight (kg)').fill('300');
  const add = bridge.getByTestId('add-bridge-pickup');
  await add.click();
  await add.click();
  await expect(bridge.getByTestId('bridge-load')).toHaveCount(4);
  await expect(add).toBeDisabled();
  // Nothing is changed while the length is being typed, and the bridge is fitted when the box is left.
  await bridge.getByLabel('Length (m)').fill('2');
  await bridge.getByLabel('Length (m)').blur();
  await expect(bridge.getByTestId('bridge-load')).toHaveCount(3);
  await expect(bridge.getByTestId('bridge-trim-note')).toContainText('1');
  await expect(bridge.getByTestId('cable-bridge-where')).not.toContainText('Not placed');
  await expect(add).toBeDisabled();
  await expect(bridge.getByTestId('bridge-most')).toContainText('3');
  // The note goes with the next change.
  await bridge.getByLabel('Azimuth (degrees)').fill('45');
  await expect(bridge.getByTestId('bridge-trim-note')).toHaveCount(0);
});

test('shortening the length asks before it takes a pickup that has a weight, and Escape still fits one that has none', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  const add = bridge.getByTestId('add-bridge-pickup');
  await add.click();
  await add.click();
  await bridge.getByLabel('Additional weight (kg), pickup 3').fill('15');
  const asked: string[] = [];
  // (start accepts every confirm, so its handler goes while the answer is no.)
  page.removeAllListeners('dialog');
  page.once('dialog', (d) => {
    asked.push(d.message());
    void d.dismiss();
  });
  await bridge.getByLabel('Length (m)').fill('2');
  await bridge.getByLabel('Length (m)').blur();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toContain('The additional weight typed for one of them will go with it.');
  // The answer was no: nothing was taken, and the box says the bridge is not placed.
  await expect(bridge.getByTestId('bridge-load')).toHaveCount(4);
  await expect(bridge.getByTestId('cable-bridge-where')).toContainText('Not placed: pickups under 1 m apart');
  // Yes takes it.
  page.once('dialog', (d) => void d.accept());
  await bridge.getByLabel('Length (m)').focus();
  await bridge.getByLabel('Length (m)').blur();
  await expect(bridge.getByTestId('bridge-load')).toHaveCount(3);
  await expect(bridge.getByTestId('bridge-trim-note')).toContainText('went with it');
  // A bridge with no weight is fitted even when the box is left by Escape, without a blur.
  await bridge.getByLabel('Length (m)').fill('1');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByTestId('cable-bridges-button').click();
  await expect(page.getByRole('dialog', { name: 'Cable bridges' }).getByTestId('cable-bridge').first().getByTestId('bridge-load')).toHaveCount(2);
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
  // The wrong figure is saved as typed, so the file opens with the bridge still not placed and the box still red.
  await bridge.getByLabel('Azimuth (degrees)').fill('400');
  await dialog.getByRole('button', { name: 'Close' }).click();
  const saved = await save(page);
  expect((saved.json['cable_bridges'] as { azimuth: string }[])[0]?.azimuth).toBe('400');
  await openJson(page, 'bridge.arraysheet.json', saved.text);
  await page.getByTestId('cable-bridges-button').click();
  const reopenedDialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await expect(reopenedDialog.getByTestId('cable-bridge-where')).toContainText('Not placed: check the azimuth');
  await expect(reopenedDialog.getByLabel('Azimuth (degrees)')).toHaveAttribute('aria-invalid', 'true');
  // Remove pickup takes the last one that is not an end one, and Remove bridge takes the bridge.
  const reopened = page.getByRole('dialog', { name: 'Cable bridges' });
  const first = reopened.getByTestId('cable-bridge').first();
  await first.getByTestId('add-bridge-pickup').click();
  await expect(first.getByTestId('bridge-load')).toHaveCount(3);
  await first.getByTestId('remove-bridge-pickup').click();
  await expect(first.getByTestId('bridge-load')).toHaveCount(2);
  await expect(first.getByTestId('remove-bridge-pickup')).toBeDisabled();
  // Removing a bridge asks first, and the bridge stays when the answer is no.
  // (start accepts every confirm, so its handler goes while the answer is no.)
  page.removeAllListeners('dialog');
  page.once('dialog', (d) => void d.dismiss());
  await first.getByTestId('remove-cable-bridge').click();
  await expect(reopened.getByTestId('cable-bridge')).toHaveCount(1);
  page.once('dialog', (d) => void d.accept());
  await first.getByTestId('remove-cable-bridge').click();
  await expect(reopened.getByTestId('cable-bridge')).toHaveCount(0);
});

test('a prefix that gives a label the plot already has is warned about in Settings and in the bridge box, and is not blocked', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await expect(dialog.getByTestId('bridge-label-warning')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  // PA1 is the label of an array pickup in this report.
  await inSettings(page, async (settings) => {
    await expect(settings.getByTestId('prefix-warning')).toHaveCount(0);
    await settings.getByLabel('Cable bridges', { exact: true }).fill('PA');
    await expect(settings.getByTestId('prefix-warning')).toContainText('use the same prefix');
    await expect(settings.getByLabel('Cable bridges', { exact: true })).toHaveValue('PA');
  });
  await page.getByTestId('cable-bridges-button').click();
  await expect(bridge.getByTestId('bridge-label-warning')).toContainText('PA1');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await inSettings(page, (settings) => settings.getByLabel('Cable bridges', { exact: true }).fill('ST'));
  await page.getByTestId('cable-bridges-button').click();
  await expect(dialog.getByTestId('bridge-label-warning')).toHaveCount(0);
});

test('a rigging summary with more rows than its page holds says so, and blames the rows and not an array', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const saved = await save(page);
  const pickups = Array.from({ length: 50 }, () => ({ extra: '' }));
  const bridges = Array.from({ length: 4 }, () => ({ x: '-10', y: '-8', z1: '', length: '60', azimuth: '90', width: '0.3', z2: '', weight: '300', shape: 'half', mirror: true, pickups }));
  await openJson(page, 'many.arraysheet.json', JSON.stringify({ ...saved.json, cable_bridges: bridges }));
  await expect(page.getByTestId('cable-bridges-button')).toHaveText('Cable bridges: 8');
  await expect(page.getByRole('status').filter({ hasText: 'too many rows to fit' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('status').filter({ hasText: 'even in a long column' })).toHaveCount(0);
});

test('Update from PDF says the report matches when it is unchanged even with a bridge, and lists the kept bridges when it differs', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  await bridge.getByLabel('Point 1 X (m)').fill('-10');
  await bridge.getByLabel('Point 1 Y (m)').fill('-8');
  await bridge.getByTestId('bridge-mirror').check();
  await dialog.getByRole('button', { name: 'Close' }).click();
  // The same report again: kept bridges are not a difference, so nothing opens.
  await page.getByTestId('update-file').setInputFiles({ name: 'same.pdf', mimeType: 'application/pdf', buffer: samplePdf('a') });
  await expect(page.getByText('same.pdf matches this file. There is nothing to update.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // A report that differs lists them, as kept as typed, after the differences.
  await page.getByTestId('update-file').setInputFiles({
    name: 'newer.pdf',
    mimeType: 'application/pdf',
    buffer: changedPdf((sources) => sources.map((s) => (s.name === 'KARA II R Main' ? { ...s, site: (s.site ?? 0) + 1 } : s))),
  });
  const compare = page.getByRole('dialog');
  await expect(compare).toContainText('The new PDF is different', { timeout: 20_000 });
  await expect(compare).toContainText('2 cable bridges kept as typed, check them against the new report');
});
