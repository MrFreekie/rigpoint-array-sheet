// Additional weight: typed for a pickup on the card, added to the load and total on the rigging plot, and listed as its own
// item on the rigging summary. The screen tests run on every browser project; the print view and Download PDF are Chromium only.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { readPdfItems } from '../src/files/pdf-items';
import { openMenu, editCard, openPdf, samplePdf, save, start } from './helpers';

const card = (page: Page, name: string) => page.locator('.card', { has: page.getByRole('heading', { name, exact: true }) });
const WEIGHT = 'Additional weight (kg)';
/** Types a weight in the pop-out of one card. */
const type = (page: Page, name: string, value: string) => editCard(card(page, name), (d) => d.getByLabel(WEIGHT).fill(value));
const preview = (page: Page) => page.getByTestId('plot-preview');
const MAIN = 'KARA II L Main';
const OUT = 'KARA II L Out';

async function downloadedText(page: Page): Promise<string[]> {
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  return (await readPdfItems(new Uint8Array(readFileSync(await download.path())))).map((i) => i.text);
}

test('a weight typed on a card is added on the plot and listed on its own on the rigging summary', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.getByTestId('rigging-array-weights')).toContainText('Soundvision Array Weight (kg)');
  await expect(page.getByTestId('rigging-extra-weights')).toHaveCount(0);
  await type(page, MAIN, '10');
  await type(page, OUT, '0.35');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  await expect(preview(page)).toContainText('Total 424.2* kg');
  await expect(preview(page)).toContainText('184.65* kg');
  await expect(preview(page)).toContainText(/which is a value typed or\s*changed in the app\./);
  const extra = page.getByTestId('rigging-extra-weights');
  await expect(extra).toContainText('Rigging Point Static Loads');
  await expect(extra.locator('tbody tr', { hasText: MAIN })).toContainText('424.2');
  const weights = page.getByTestId('rigging-array-weights');
  await expect(weights.locator('tbody tr', { hasText: OUT })).toContainText('184.3');
  await expect(weights.locator('tbody tr', { hasText: OUT })).toContainText('184.65');
  // The pickup table keeps the report's own load.
  await expect(page.getByTestId('rigging-pickups').locator('tbody tr', { hasText: MAIN })).toContainText('414.2');
});

test('only a weight can be typed: letters, signs and a third decimal are not accepted', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, MAIN), async (d) => {
    const box = d.getByLabel(WEIGHT);
    await box.pressSequentially('1a2-3.456');
    await expect(box).toHaveValue('123.45');
    await box.fill('');
    await expect(box).toHaveValue('');
  });
});

test('a comma is a decimal point, a unit is ignored, and what cannot be read is refused with a message', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, MAIN), async (d) => {
    const box = d.getByLabel(WEIGHT);
    // Typed key by key, a comma is a decimal point: 12,5 is 12.5 and never 125.
    await box.pressSequentially('12,5');
    await expect(box).toHaveValue('12.5');
    // Pasted whole, the unit is taken off.
    await box.fill('7,25kg');
    await expect(box).toHaveValue('7.25');
    await expect(d.getByRole('alert')).toHaveCount(0);
    // A figure that cannot be read as kilograms is not kept, and the box says what was refused.
    await box.fill('1,250');
    await expect(box).toHaveValue('7.25');
    await expect(d.getByRole('alert')).toContainText('"1,250" was not kept');
    await box.fill('12 m');
    await expect(box).toHaveValue('7.25');
    await expect(d.getByRole('alert')).toContainText('"12 m" was not kept');
    await box.fill('3,5 kg');
    await expect(d.getByRole('alert')).toHaveCount(0);
  });
  await expect(page.getByTestId('rigging-extra-weights').locator('tbody tr', { hasText: MAIN })).toContainText('3.5');
});

test('a weight typed on a card says it also applies to the mirrored array, in the pop-out and on the rigging summary', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, MAIN), async (d) => {
    await expect(d.getByTestId('extra-mirror-hint')).toHaveText('Also applies to the mirrored array: KARA II R Main');
    await d.getByLabel(WEIGHT).fill('10');
  });
  // The card face keeps its one line about the mirror and carries nothing more.
  await expect(card(page, MAIN).getByTestId('mirror-note')).toHaveText('Also mirrored with: KARA II R Main');
  const extra = page.getByTestId('rigging-extra-weights');
  await expect(extra.locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('KARA II R Main (mirror)');
  await expect(extra.locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('424.2');
  await expect(extra.locator('tbody tr', { hasText: 'KARA II L Main' })).not.toContainText('(mirror)');
  await expect(extra.getByTestId('rigging-mirror-weight-note')).toContainText('An array that mirrors another takes the additional weight typed for that array.');
  await expect(page.getByTestId('rigging-array-weights').locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('(mirror)');
  // With the mirror images shown each array has its own weight, so nothing is marked and no hint is given.
  await page.getByRole('button', { name: 'Show them' }).click();
  await expect(extra.getByTestId('rigging-mirror-weight-note')).toHaveCount(0);
  await expect(extra).not.toContainText('(mirror)');
});

test('the weights are saved with the file and come back, and a read-only file cannot change them', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await type(page, MAIN, '12.50');
  const saved = await save(page);
  expect(saved.json['format']).toBe('arraysheet/27');
  const typed = (saved.json['extra_weight'] as { front: string; rear: string }[]).filter((e) => e.front !== '' || e.rear !== '');
  expect(typed).toHaveLength(1);
  expect(Object.values(typed[0] ?? {}).sort()).toEqual(['', '12.5']);
  await page.getByLabel('Status').selectOption('approved');
  await save(page);
  await editCard(card(page, MAIN), async (d) => {
    await expect(d.getByLabel(WEIGHT)).toBeDisabled();
    await expect(d.getByLabel(WEIGHT)).toHaveValue('12.50');
  });
});

test.describe('printing', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'PDF printing is Chromium-only in Playwright');

  test('the print view and Download PDF both carry the weights and the plot sentence', async ({ page }) => {
    await start(page);
    await openPdf(page, samplePdf('a'));
    await type(page, MAIN, '10');
    const text = await downloadedText(page);
    for (const t of ['Rigging Point Static Loads', 'Array weights', 'Report load (kg)', 'Pickup total (kg)', '424.2']) expect(text.some((x) => x.includes(t)), t).toBe(true);
    const sheet = page.getByTestId('print-page').last();
    await expect(sheet.getByTestId('print-extra-weights')).toContainText('424.2');
    await expect(sheet.getByTestId('print-array-weights')).toContainText('Soundvision Array Weight (kg)');
    await expect(sheet.getByTestId('print-pickups')).toContainText('414.2');
    const plotPage = page.getByTestId('print-page').filter({ hasText: 'Rigging plot' });
    await expect(plotPage).toContainText(/which is a value typed or\s*changed in the app\./);
    await expect(plotPage).toContainText(/An array that mirrors another takes the additional\s*weight typed for\s*that\s*array\./);
    await expect(sheet.getByTestId('print-extra-weights')).toContainText('KARA II R Main (mirror)');
    await expect(sheet.getByTestId('print-footnotes')).toContainText('An array that mirrors another takes the additional weight typed for that array.');
    expect(text.some((x) => x.includes('KARA II R Main (mirror)'))).toBe(true);
    expect(text.join(' ')).toContain('An array that mirrors another takes the additional weight typed for that array.');
  });

  test('with no weight typed the summary has only the array weights table, and the plot has no sentence', async ({ page }) => {
    await start(page);
    await openPdf(page, samplePdf('a'));
    const text = await downloadedText(page);
    expect(text.some((x) => x.includes('Soundvision Array Weight (kg)'))).toBe(true);
    expect(text.some((x) => x.includes('Rigging Point Static Loads'))).toBe(false);
    expect(text.some((x) => x.includes('marked *'))).toBe(false);
  });
});

test('the box fits the card at phone width', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await editCard(card(page, MAIN), async (d) => {
    await expect(d.getByLabel(WEIGHT)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
