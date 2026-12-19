// A number typed key by key: a comma is a decimal point, a figure with a thousands separator is refused and never kept as a
// thousandth of the figure meant, and a unit still being typed is judged when the box is left.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { editCard, openPdf, samplePdf, start } from './helpers';

/** The message that stands beside a box. */
const alertOf = (box: Locator) => box.locator('xpath=following-sibling::span[@role="alert"]');

/** Type 1,200 one key at a time into a box that holds `before`, and say what the box and its message do. */
async function thousandsRefused(box: Locator, before: string) {
  const alert = alertOf(box);
  await box.fill(before);
  await box.press('Control+a');
  await box.pressSequentially('1,200');
  await expect(box).toHaveValue(before);
  await expect(alert).toContainText('was not kept');
  // The figure that was kept is never 1.20 or 1.2.
  await box.press('Control+a');
  await box.pressSequentially('1,25');
  await expect(box).toHaveValue('1.25');
  await expect(alert).toHaveCount(0);
}

/** A unit typed key by key: no message while it could still become kg, one when the box is left with it unfinished. */
async function unitKeyByKey(box: Locator) {
  const alert = alertOf(box);
  await box.fill('');
  await box.pressSequentially('12.5k');
  await expect(box).toHaveValue('12.5k');
  await expect(alert).toHaveCount(0);
  await box.pressSequentially('g');
  await expect(box).toHaveValue('12.5');
  await expect(alert).toHaveCount(0);
  await box.press('Control+a');
  await box.pressSequentially('3k');
  await box.blur();
  await expect(alert).toContainText('"3k" was not kept');
}

const card = (page: Page, name: string) => page.locator('.card', { has: page.getByRole('heading', { name, exact: true }) });

test('the additional weight of a pickup, typed key by key', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Additional weight (kg)');
    await thousandsRefused(box, '7');
    await unitKeyByKey(box);
  });
});

test('the weight of an auto cable pick and of a custom point, typed key by key', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-picks-button').click();
  const picks = page.getByRole('dialog', { name: 'Auto cable picks' });
  await picks.getByTestId('add-cable-pick').click();
  await thousandsRefused(picks.getByLabel('Weight (kg)'), '150');
  await unitKeyByKey(picks.getByLabel('Weight (kg)'));
  await picks.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('custom-points-button').click();
  const points = page.getByRole('dialog', { name: 'Custom points' });
  await points.getByTestId('add-custom-point').click();
  await thousandsRefused(points.getByLabel('Weight (kg), point 1'), '20');
  await unitKeyByKey(points.getByLabel('Weight (kg), point 1'));
});

test('the weight of a cable bridge and of a bridge pickup, typed key by key', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  const weight = bridge.getByLabel('Bridge and cable run weight (kg)');
  await thousandsRefused(weight, '300');
  await unitKeyByKey(weight);
  const pickup = bridge.getByLabel('Additional weight (kg), pickup 1');
  await thousandsRefused(pickup, '10');
  await unitKeyByKey(pickup);
});

test('a ground offset that is only a unit is refused and never read as 0', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Ground offset for every array (m)').fill('0.3');
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    await d.getByLabel('Ground offset (m)').fill('m');
    await expect(d.getByLabel('Ground offset (m)')).toHaveAttribute('aria-invalid', 'true');
    await d.getByLabel('Ground offset (m)').fill('1,5 m');
    await expect(d.getByLabel('Ground offset (m)')).not.toHaveAttribute('aria-invalid', 'true');
  });
});
