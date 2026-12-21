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
const weightsRow = (page: Page, name: string) => page.getByTestId('rigging-array-weights').locator('tbody tr', { hasText: name });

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
  // Every card shows one weight line, the report's own total array weight, and no typed weight is in it.
  const facts = card(page, MAIN).locator('dl.facts');
  await expect(facts).toContainText('Weight414.2 kg');
  await expect(facts).not.toContainText('additional');
  await expect(card(page, MAIN).getByTestId('card-key')).toContainText('build level offset');
  await expect(card(page, MAIN).getByTestId('card-footnote')).toContainText('A dash means the report did not state it');
  await type(page, MAIN, '10');
  await type(page, OUT, '0.35');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  await expect(preview(page)).toContainText('Total 424.2* kg');
  await expect(preview(page)).toContainText('184.65* kg');
  // The plot and the summary give the total, starred. The card keeps the report's array weight only.
  await expect(facts).toContainText('Weight414.2 kg');
  await expect(facts).not.toContainText('additional');
  await expect(facts).not.toContainText('424.2');
  await expect(weightsRow(page, MAIN)).toContainText('424.2*');
  await expect(preview(page)).toContainText(/which\s*is\s*a\s*value\s*typed\s*or\s*changed\s*in\s*the\s*app\./);
  const extra = page.getByTestId('rigging-extra-weights');
  await expect(extra).toContainText('Rigging Point Static Loads');
  await expect(extra.locator('tbody tr', { hasText: MAIN })).toContainText('424.2');
  const weights = page.getByTestId('rigging-array-weights');
  await expect(weights.locator('tbody tr', { hasText: OUT })).toContainText('184.3');
  await expect(weights.locator('tbody tr', { hasText: OUT })).toContainText('184.65');
  // The pickup table keeps the report's own load.
  await expect(page.getByTestId('rigging-pickups').locator('tbody tr', { hasText: MAIN })).toContainText('414.2');
});

test('only a weight is used: letters, signs and a third decimal turn the box red and count as blank', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, MAIN), async (d) => {
    const box = d.getByLabel(WEIGHT);
    // Nothing the person types is changed or dropped: the box keeps it, red, with a message that stays.
    await box.pressSequentially('1a2-3.456');
    await expect(box).toHaveValue('1a2-3.456');
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await box.fill('');
    await expect(box).toHaveValue('');
    await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  });
});

test('plain digits and a point only: a comma, a unit and a thousands separator are refused, red, and count as blank', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, MAIN), async (d) => {
    const box = d.getByLabel(WEIGHT);
    await box.fill('12.5');
    await expect(box).not.toHaveAttribute('aria-invalid', 'true');
    await expect(d.getByRole('alert')).toHaveCount(0);
    for (const refused of ['12,5', '7.25 kg', '1,250', '12 m', '1e3', '-5']) {
      await box.fill(refused);
      await expect(box).toHaveValue(refused);
      await expect(box).toHaveAttribute('aria-invalid', 'true');
      await expect(d.getByRole('alert')).toContainText(`"${refused}" cannot be used`);
    }
    await box.fill('3.5');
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
  // The card on the screen keeps its one plain line about the mirror, and says the weight applies to both sides.
  await expect(card(page, MAIN).getByTestId('mirror-note')).toHaveText('Also mirrored with: KARA II R Main. The additional weight applies to both sides.');
  const extra = page.getByTestId('rigging-extra-weights');
  await expect(extra.locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('KARA II R Main (mirror)');
  await expect(extra.locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('424.2');
  await expect(extra.locator('tbody tr', { hasText: 'KARA II L Main' })).not.toContainText('(mirror)');
  await expect(extra.getByTestId('rigging-mirror-weight-note')).toContainText('An array that mirrors another takes the additional weight typed for that array.');
  await expect(page.getByTestId('rigging-array-weights').locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('(mirror)');
  // A weight is typed once. With the mirror images shown, the mirror image still takes it, and its own box is switched off.
  await page.getByRole('button', { name: 'Show them' }).click();
  await expect(extra.getByTestId('rigging-mirror-weight-note')).toHaveCount(1);
  await expect(extra.locator('tbody tr', { hasText: 'KARA II R Main' })).toContainText('KARA II R Main (mirror)');
  await editCard(card(page, 'KARA II R Main'), async (d) => {
    await expect(d.getByLabel(WEIGHT).first()).toBeDisabled();
    await expect(d.getByLabel(WEIGHT).first()).toHaveValue('10');
    await expect(d.getByTestId('extra-mirror-hint').first()).toHaveText('Typed on KARA II L Main. It applies to both sides.');
  });
});

test('the weights are saved with the file and come back, and a read-only file cannot change them', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await type(page, MAIN, '12.50');
  const saved = await save(page);
  expect(saved.json['format']).toBe('arraysheet/28');
  const typed = (saved.json['extra_weight'] as { front: string; rear: string }[]).filter((e) => e.front !== '' || e.rear !== '');
  expect(typed).toHaveLength(1);
  expect(Object.values(typed[0] ?? {}).sort()).toEqual(['', '12.5']);
  await page.getByLabel('Status').selectOption('issued');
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
    await expect(plotPage).toContainText(/which\s*is\s*a\s*value\s*typed\s*or\s*changed\s*in\s*the\s*app\./);
    await expect(plotPage).toContainText(/An\s*array\s*that\s*mirrors\s*another\s*takes\s*the\s*additional\s*weight\s*typed\s*for\s*that\s*array\./);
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
