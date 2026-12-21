// One rule for every number box: plain digits and a point, and the unit is the box's own. What cannot be used turns the box red,
// stays in it as typed, and counts as blank on the sheet. The message stays until a figure that can be used is typed.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { editCard, inSettings, openJson, openMenu, openPdf, samplePdf, save, start } from './helpers';

/** The message that stands beside a box. */
const alertOf = (box: Locator) => box.locator('xpath=following-sibling::span[@role="alert"]');

/** Text a weight box must refuse, each shown as typed. */
const REFUSED_WEIGHTS = ['12,5', '12.5 kg', '1,250', '1.250', '1e3', '-5', 'kg'];

/** How the message begins for text that is refused: a figure with too many decimals and one not finished have their own words. */
const refusedStart = (text: string) => (/^-?\d*\.\d{3,}$/.test(text) ? `"${text}" has too many decimals` : /^-?\d*\.$|^-$/.test(text) ? `"${text}" is not finished` : `"${text}" cannot be used`);

/** A red box: it keeps what was typed, says so, and the message is still there after the person leaves the box. */
async function redAndKept(box: Locator, text: string, outside = false) {
  await box.fill(text);
  await expect(box).toHaveValue(text);
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect(alertOf(box)).toContainText(outside ? `"${text}" is outside the limit` : refusedStart(text));
  await box.blur();
  await expect(box).toHaveValue(text);
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect(alertOf(box)).toContainText(`"${text}"`);
}

/** A box that holds a figure that can be used: no red and no message. */
async function fine(box: Locator, text: string) {
  await box.fill(text);
  await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  await expect(alertOf(box)).toHaveCount(0);
}

const card = (page: Page, name: string) => page.locator('.card', { has: page.getByRole('heading', { name, exact: true }) });

test('the additional weight of a pickup: refused text is red, kept as typed, and counts as blank on the card', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const facts = card(page, 'KARA II L Main').locator('dl.facts');
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Additional weight (kg)');
    await fine(box, '12.5');
    for (const text of REFUSED_WEIGHTS) await redAndKept(box, text);
    // Typed key by key the message waits for nothing that is already wrong, and goes when a figure can be used.
    await box.fill('');
    await box.pressSequentially('12,5');
    await expect(alertOf(box)).toContainText('"12,5" cannot be used');
    await box.fill('12.5');
    await expect(alertOf(box)).toHaveCount(0);
    // A figure over the limit stays in the box with a message at once, and is not used.
    await redAndKept(box, '100001', true);
    await fine(box, '100000');
    await redAndKept(box, '1000000', true);
  });
  // The dialog is closed with a red box in it: the sheet counts it as blank.
  await expect(facts).toContainText('Array weight414.2 kg');
  await expect(page.getByTestId('rigging-extra-weights')).toHaveCount(0);
  // The red box and its message are still there when the pop-out is opened again.
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Additional weight (kg)');
    await expect(box).toHaveValue('1000000');
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(alertOf(box)).toContainText('"1000000" is outside the limit');
  });
});

test('a start that may become a figure is judged when the box is left, and the text is kept', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Additional weight (kg)');
    await box.fill('');
    await box.pressSequentially('12.');
    await expect(alertOf(box)).toHaveCount(0);
    await box.pressSequentially('5');
    await expect(box).toHaveValue('12.5');
    await expect(alertOf(box)).toHaveCount(0);
    await box.fill('12.');
    await expect(box).not.toHaveAttribute('aria-invalid', 'true');
    await box.blur();
    await expect(box).toHaveValue('12.');
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await expect(alertOf(box)).toContainText('"12." is not finished. Finish the number, for example 12.5.');
  });
});

test('a red box is saved blank and the save says which box', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    await d.getByLabel('Additional weight (kg)').fill('12,5');
    await d.getByLabel('Pickup to max depth (m)').fill('150');
  });
  const saved = await save(page);
  const files = JSON.stringify(saved.json);
  expect(files).not.toContain('12,5');
  expect(saved.json['extra_weight']).not.toContainEqual(expect.objectContaining({ front: '12,5' }));
  expect((saved.json['max_depth_m'] as string[]).every((t) => t === '')).toBe(true);
  const note = page.getByRole('status').filter({ hasText: 'saved blank' });
  await expect(note).toContainText('These boxes were red, so they were saved blank:');
  await expect(note).toContainText('KARA II L Main: additional weight');
  await expect(note).toContainText('KARA II L Main: pickup to max depth');
});

test('the pickup depth: a depth outside the limit is red with the limit named', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Pickup to max depth (m)');
    await fine(box, '1.25');
    await redAndKept(box, '1,25');
    await redAndKept(box, '0', true);
    await redAndKept(box, '21', true);
    await expect(alertOf(box)).toContainText('above 0 and up to 20 m');
    await redAndKept(box, '1.255');
  });
});

test('the weight of an auto cable pick and of a custom point follow the same rule', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-picks-button').click();
  const picks = page.getByRole('dialog', { name: 'Auto cable picks' });
  await picks.getByTestId('add-cable-pick').click();
  const pick = picks.getByLabel('Weight (kg)');
  await fine(pick, '150');
  for (const text of REFUSED_WEIGHTS) await redAndKept(pick, text);
  await redAndKept(pick, '100001', true);
  await fine(pick, '150.5');
  await picks.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('custom-points-button').click();
  const points = page.getByRole('dialog', { name: 'Custom points' });
  await points.getByTestId('add-custom-point').click();
  const weight = points.getByLabel('Weight (kg), point 1');
  await fine(weight, '20');
  for (const text of REFUSED_WEIGHTS) await redAndKept(weight, text);
  const x = points.getByLabel('X (m), point 1');
  await fine(x, '-12.5');
  await redAndKept(x, '12,5');
  await redAndKept(x, '10000', true);
});

test('the weights and figures of a cable bridge follow the same rule', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  const weight = bridge.getByLabel('Bridge and cable run weight (kg)');
  await fine(weight, '300');
  for (const text of REFUSED_WEIGHTS) await redAndKept(weight, text);
  const pickup = bridge.getByLabel('Additional weight (kg), pickup 1');
  await fine(pickup, '10');
  for (const text of REFUSED_WEIGHTS) await redAndKept(pickup, text);
  const length = bridge.getByLabel('Length (m)');
  await redAndKept(length, '2,5');
  await redAndKept(length, '101', true);
  await expect(alertOf(length)).toContainText('The bridge is not placed until it is fixed.');
  await fine(length, '2.5');
  await redAndKept(bridge.getByLabel('Azimuth (degrees)'), '90 degrees');
  await redAndKept(bridge.getByLabel('Width (m)'), '0.1', true);
});

test('a build level offset: blank is no offset and no warning, and one that cannot be read keeps the heights hidden', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(card(page, 'KARA II L Main').getByText('heights are hidden')).toHaveCount(0);
  await expect(page.getByLabel('Ground offset for every array (m)')).toHaveCount(0);
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Build level offset (m)');
    await fine(box, '');
    await fine(box, '0.3');
    for (const text of ['m', '1,5 m', '0.125', '1,5', '1e1']) {
      await redAndKept(box, text);
      await expect(alertOf(box)).toContainText('The heights are hidden until it is fixed.');
    }
  });
  await expect(card(page, 'KARA II L Main')).toContainText('The build level offset cannot be used, so the heights are hidden.');
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    await fine(d.getByLabel('Build level offset (m)'), '-0.25');
  });
  await expect(card(page, 'KARA II L Main')).not.toContainText('so the heights are hidden');
  // Another array, with no offset typed, is not held to it.
  await expect(card(page, 'KARA II L Out')).not.toContainText('so the heights are hidden');
});

test('a file saved under the earlier release opens with its offsets read as plain figures, rounded to two decimals when it had more', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const saved = (await save(page)).json as { format: string; offsets: string[]; revision_date?: string; job: Record<string, string> };
  saved.format = 'arraysheet/27';
  delete saved.revision_date;
  saved.offsets[0] = '1,5 m';
  // The offset for every array of the earlier release: three decimals, which the rule of two decimals would refuse.
  saved.job['default_offset'] = '0.125';
  await openJson(page, 'old.arraysheet.json', JSON.stringify(saved));
  const main = card(page, 'KARA II L Main');
  await expect(main).toBeVisible();
  await expect(page.getByRole('status').or(page.getByRole('alert')).filter({ hasText: 'has been copied to the' }).first()).toBeVisible();
  // The comma and the unit were read by the earlier reader and are written as a plain figure: the heights do not change.
  await expect(main).not.toContainText('so the heights are hidden');
  await editCard(main, async (d) => {
    const box = d.getByLabel('Build level offset (m)');
    await expect(box).toHaveValue('1.5');
    await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  });
  // The offset for every array was copied to each array that had none and rounded to two decimals, so no height is hidden and the notice says so.
  await expect(page.getByRole('status').or(page.getByRole('alert')).filter({ hasText: 'more than two decimals' }).first()).toBeVisible();
  const other = card(page, 'KARA II L Out');
  await expect(other).not.toContainText('so the heights are hidden');
  await editCard(other, async (d) => {
    const box = d.getByLabel('Build level offset (m)');
    await expect(box).toHaveValue('0.13');
    await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  });
});

test('the grid size in Settings: refused text is red and the grid is 10 m until it is fixed', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await inSettings(page, async (dialog) => {
    const grid = dialog.getByLabel('Grid size (m)');
    await fine(grid, '12.5');
    for (const text of ['12,5', '12.5 m', '1e1', '2.505']) await redAndKept(grid, text);
    await redAndKept(grid, '101', true);
    await redAndKept(grid, '0.5', true);
    await expect(alertOf(grid)).toContainText('1 to 100 m');
    await fine(grid, '5');
  });
});

/** The message that asks for a check beside a box holding a figure over its soft limit. It is not an alert. */
const checkOf = (box: Locator) => box.locator('xpath=following-sibling::span[@data-testid="check-this-figure"]');

const SOFT_WEIGHT = 'That is more than 2000 kg. Check it is right. It is used.';

/** A figure over the soft limit: no red, the check message beside the box, tied to it, and still there after the person leaves the box. */
async function softAndKept(box: Locator, text: string, message: string) {
  await box.fill(text);
  await expect(box).toHaveValue(text);
  await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  await expect(alertOf(box)).toHaveCount(0);
  await expect(checkOf(box)).toHaveText(message);
  const id = await checkOf(box).getAttribute('id');
  expect(await box.getAttribute('aria-describedby')).toContain(id);
  await box.blur();
  await expect(box).toHaveValue(text);
  await expect(checkOf(box)).toHaveText(message);
}

test('a weight over the soft limit is used, and a message beside the box stays and blocks nothing', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const main = card(page, 'KARA II L Main');
  await editCard(main, async (d) => {
    const box = d.getByLabel('Additional weight (kg)');
    await fine(box, '2000');
    await expect(checkOf(box)).toHaveCount(0);
    await softAndKept(box, '2500', SOFT_WEIGHT);
    // Back inside the soft limit the message goes.
    await fine(box, '1999.99');
    await expect(checkOf(box)).toHaveCount(0);
    await softAndKept(box, '2000.01', SOFT_WEIGHT);
    // Over the hard limit it is red, not soft, and the sheet does not use it.
    await redAndKept(box, '100001', true);
    await expect(checkOf(box)).toHaveCount(0);
    await softAndKept(box, '100000', SOFT_WEIGHT);
    await box.fill('2500');
  });
  // The figure is used: the summary adds it, the card keeps the report's weight, and nothing on the card, the summary or the plot is marked as checked.
  await expect(page.getByTestId('rigging-array-weights').locator('tbody tr', { hasText: 'KARA II L Main' })).toContainText('2914.2*');
  await expect(main.locator('dl.facts')).toContainText('Array weight414.2 kg');
  await expect(page.getByText('Check it is right')).toHaveCount(0);
  // The message is still there when the pop-out is opened again.
  await editCard(main, async (d) => {
    await expect(checkOf(d.getByLabel('Additional weight (kg)'))).toHaveText(SOFT_WEIGHT);
  });
  // It blocks neither printing nor saving, and the saved file holds the figure as typed.
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeEnabled();
  await page.keyboard.press('Escape'); // closes the phone menu, which covers the cards
  const saved = await save(page);
  expect(saved.json['extra_weight']).toContainEqual(expect.objectContaining({ front: '2500' }));
  await expect(page.getByRole('status').filter({ hasText: 'saved blank' })).toHaveCount(0);
});

test('the build level offset: over 20 m is used with a message, over 1000 m is red and hides the heights', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const main = card(page, 'KARA II L Main');
  await editCard(main, async (d) => {
    const box = d.getByLabel('Build level offset (m)');
    await fine(box, '20');
    await expect(checkOf(box)).toHaveCount(0);
    await softAndKept(box, '-25', 'That is more than 20 m either way. Check it is right. It is used.');
    await softAndKept(box, '1000', 'That is more than 20 m either way. Check it is right. It is used.');
  });
  await expect(main).not.toContainText('so the heights are hidden');
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeEnabled();
  await page.keyboard.press('Escape'); // closes the phone menu, which covers the cards
  await editCard(main, async (d) => {
    const box = d.getByLabel('Build level offset (m)');
    await redAndKept(box, '1000.01', true);
    await expect(alertOf(box)).toContainText('-1000 to 1000 m');
    await expect(alertOf(box)).toContainText('The heights are hidden until it is fixed.');
    await expect(checkOf(box)).toHaveCount(0);
  });
  await expect(main).toContainText('The build level offset cannot be used, so the heights are hidden.');
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeDisabled();
  await page.keyboard.press('Escape'); // closes the phone menu, which covers the cards
  // Only the cards are blocked: the plot carries no heights, so its print and PDF stay open.
  const plot = page.getByTestId('plot-preview');
  await expect(plot.getByRole('button', { name: 'Print rigging plot and summary' })).toBeEnabled();
  await expect(plot.getByRole('button', { name: 'Download rigging plot PDF' })).toBeEnabled();
  await expect(main.getByRole('button', { name: /as an image/i })).toHaveCount(0);
});

test('the points and the bridge weight have their own soft limits', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByTestId('custom-points-button').click();
  const points = page.getByRole('dialog', { name: 'Custom points' });
  await points.getByTestId('add-custom-point').click();
  const x = points.getByLabel('X (m), point 1');
  await fine(x, '200');
  await expect(checkOf(x)).toHaveCount(0);
  await softAndKept(x, '-200.01', 'That is more than 200 m either way. Check it is right. It is used.');
  await redAndKept(x, '10000', true);
  // Z has its own, smaller limit.
  const z = points.getByLabel('Z height (m), point 1');
  await fine(z, '50');
  await expect(checkOf(z)).toHaveCount(0);
  await softAndKept(z, '50.01', 'That is more than 50 m either way. Check it is right. It is used.');
  await fine(x, '50.01');
  await expect(checkOf(x)).toHaveCount(0);
  await softAndKept(points.getByLabel('Weight (kg), point 1'), '2001', SOFT_WEIGHT);
  await points.getByRole('button', { name: 'Close' }).click();
  await page.getByTestId('cable-bridges-button').click();
  const dialog = page.getByRole('dialog', { name: 'Cable bridges' });
  await dialog.getByTestId('add-cable-bridge').click();
  const bridge = dialog.getByTestId('cable-bridge').first();
  const weight = bridge.getByLabel('Bridge and cable run weight (kg)');
  await fine(weight, '5000');
  await expect(checkOf(weight)).toHaveCount(0);
  await softAndKept(weight, '5000.01', 'That is more than 5000 kg. Check it is right. It is used.');
  await redAndKept(weight, '100001', true);
  // A pickup's additional weight, which includes the cable drop, keeps the 2000 kg limit.
  const pickup = bridge.getByLabel('Additional weight (kg), pickup 1');
  await fine(pickup, '2000');
  await softAndKept(pickup, '2000.01', SOFT_WEIGHT);
});

test('the pickup depth, the grid and the cart size have a hard limit and no soft one', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    const box = d.getByLabel('Pickup to max depth (m)');
    await fine(box, '20');
    await expect(checkOf(box)).toHaveCount(0);
    await redAndKept(box, '20.01', true);
  });
  await inSettings(page, async (dialog) => {
    const grid = dialog.getByLabel('Grid size (m)');
    await fine(grid, '100');
    await expect(checkOf(grid)).toHaveCount(0);
    await redAndKept(grid, '100.01', true);
    const cart = dialog.getByLabel('KARA II', { exact: true });
    await fine(cart, '24');
    await expect(checkOf(cart)).toHaveCount(0);
    await redAndKept(cart, '25', true);
  });
});

test('a red build level offset blocks the cards and nothing else: the plot and the summary still print', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(card(page, 'KARA II L Main'), async (d) => {
    await redAndKept(d.getByLabel('Build level offset (m)'), '1000.01', true);
  });
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeDisabled();
  await page.keyboard.press('Escape'); // closes the phone menu, which covers the cards
  await page.evaluate(() => {
    const w = window as unknown as { seen?: { cards: number; pages: string[] } };
    window.print = () => {
      w.seen = { cards: document.querySelectorAll('[data-testid=print-card]').length, pages: Array.from(document.querySelectorAll('[data-testid=print-page]')).map((p) => p.textContent ?? '') };
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  const plot = page.getByTestId('plot-preview');
  await plot.getByRole('button', { name: 'Print rigging plot and summary' }).click();
  const seen = await page.evaluate(() => (window as unknown as { seen: { cards: number; pages: string[] } }).seen);
  expect(seen.cards).toBe(0);
  expect(seen.pages).toHaveLength(2);
  expect(seen.pages[0]).toContain('Rigging plot');
  expect(seen.pages[1]).toContain('Rigging summary');
  // The plot's image and DXF and the tuning sheet carry no height from the build level, so they stay open too.
  await expect(plot.getByRole('button', { name: 'Save image' })).toBeEnabled();
  await expect(plot.getByRole('button', { name: 'Download DXF' })).toBeEnabled();
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Tuning', exact: true })).toBeEnabled();
});
