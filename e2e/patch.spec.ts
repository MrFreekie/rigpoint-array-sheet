// The cable patch: a Feeder and a Way text box for every enclosure row of every array, notes only.
// These run on every browser project, including the 375 px phone.

import { expect, test, type Locator } from '@playwright/test';
import { openMenu, changedPdf, openJson, openPdf, samplePdf, save, start } from './helpers';

const card = (page: import('@playwright/test').Page, name: string) => page.locator('.card', { has: page.getByRole('heading', { name, exact: true }) });
const feeder = (c: Locator, n: number) => c.getByLabel(new RegExp(`^Feeder, enclosure ${n} of `));
const way = (c: Locator, n: number) => c.getByLabel(new RegExp(`^Way, enclosure ${n} of `));

test('a feeder and a way are typed for each enclosure, saved, and come back on reopening', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const c = card(page, 'KARA II L Out');
  await expect(c.getByRole('columnheader', { name: 'Feeder' })).toBeVisible();
  await expect(c.getByRole('columnheader', { name: 'Way' })).toBeVisible();
  await expect(feeder(c, 1)).toHaveValue('');
  await expect(feeder(c, 1)).toHaveAttribute('maxlength', '6');

  await feeder(c, 1).fill('1');
  await way(c, 1).fill('4');
  await way(c, 2).fill('0');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  // The digit sits on its colour chip.
  expect(await feeder(c, 1).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(63, 29, 8)');
  expect(await way(c, 2).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(0, 0, 0)');

  const saved = await save(page);
  const json = saved.json as { patch: { feeder: string; way: string }[][]; report: { sources: { name: string; cabinets: unknown[] }[] } };
  const at = json.report.sources.findIndex((s) => s.name === 'KARA II L Out');
  expect(json.patch[at]).toHaveLength(json.report.sources[at]?.cabinets.length ?? -1);
  expect(json.patch[at]?.[0]).toEqual({ feeder: '1', way: '4', ip: '', output: '' });
  expect(json.patch[at]?.[1]).toEqual({ feeder: '', way: '0', ip: '', output: '' });

  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'x.arraysheet.json', saved.text);
  const again = card(page, 'KARA II L Out');
  await expect(feeder(again, 1)).toHaveValue('1');
  await expect(way(again, 1)).toHaveValue('4');
  await expect(way(again, 2)).toHaveValue('0');
  await expect(page.getByText('● Unsaved changes')).toHaveCount(0);
});

test('a feeder and a way take short text, are cut at six characters, lose a space at the end, and are never checked', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const c = card(page, 'KARA II L Out');
  await feeder(c, 1).fill('L12-04');
  await way(c, 1).fill('A');
  // The same cable number twice, and a gap, are all fine: nothing is counted, checked or warned about.
  await feeder(c, 2).fill('L12-04');
  await feeder(c, 4).fill('Loom 3 ');
  await feeder(c, 4).blur();
  await expect(feeder(c, 4)).toHaveValue('Loom 3');
  await way(c, 3).pressSequentially('ABCDEFGHIJ');
  await expect(way(c, 3)).toHaveValue('ABCDEF');
  // Only a single digit shows its colour; text stays on the plain box.
  await way(c, 4).fill('3');
  expect(await way(c, 4).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 166, 64)');
  expect(await feeder(c, 1).evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgb(63, 29, 8)');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.card-table .error, .card-table [role="alert"]')).toHaveCount(0);

  const saved = await save(page);
  const json = saved.json as { patch: { feeder: string; way: string }[][]; report: { sources: { name: string }[] } };
  const rows = json.patch[json.report.sources.findIndex((s) => s.name === 'KARA II L Out')];
  expect(rows?.[0]).toEqual({ feeder: 'L12-04', way: 'A', ip: '', output: '' });
  expect(rows?.[1]).toEqual({ feeder: 'L12-04', way: '', ip: '', output: '' });
  expect(rows?.[2]).toEqual({ feeder: '', way: 'ABCDEF', ip: '', output: '' });
  expect(rows?.[3]).toEqual({ feeder: 'Loom 3', way: '3', ip: '', output: '' });

  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'x.arraysheet.json', saved.text);
  await expect(feeder(card(page, 'KARA II L Out'), 1)).toHaveValue('L12-04');
  await expect(feeder(card(page, 'KARA II L Out'), 4)).toHaveValue('Loom 3');
  await expect(way(card(page, 'KARA II L Out'), 3)).toHaveValue('ABCDEF');
  await expect(page.getByText('● Unsaved changes')).toHaveCount(0);
});

test('the boxes are switched off on a read-only file, and the patch is kept', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const c = card(page, 'KARA II L Out');
  await way(c, 3).fill('7');
  await page.getByLabel('Status').selectOption('issued');
  const approved = await save(page);
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  await expect(feeder(c, 1)).toBeDisabled();
  await expect(way(c, 3)).toBeDisabled();
  await expect(way(c, 3)).toHaveValue('7');
  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'x.arraysheet.json', approved.text);
  await expect(way(card(page, 'KARA II L Out'), 3)).toHaveValue('7');
  await expect(way(card(page, 'KARA II L Out'), 3)).toBeDisabled();
});

test('a collapsed mirror pair shows the shown array patch with no notice; the checkbox shows each own patch', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const left = card(page, 'KARA II L Main');
  await feeder(left, 1).fill('1');
  await expect(page.getByTestId('patch-differs')).toHaveCount(0);

  await page.getByRole('button', { name: 'Show them' }).click();
  const right = card(page, 'KARA II R Main');
  await expect(feeder(right, 1)).toHaveValue('');
  await feeder(right, 1).fill('2');
  await page.getByRole('button', { name: 'Hide them' }).click();
  await expect(card(page, 'KARA II R Main')).toHaveCount(0);
  await expect(feeder(card(page, 'KARA II L Main'), 1)).toHaveValue('1');
  await expect(page.getByTestId('patch-differs')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show them' }).click();
  await expect(feeder(card(page, 'KARA II R Main'), 1)).toHaveValue('2');
  await expect(feeder(card(page, 'KARA II L Main'), 1)).toHaveValue('1');
});

test('the patch survives delete and restore, and Update from PDF keeps it by array name and row', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await feeder(card(page, 'KARA II L Out'), 2).fill('3');
  await page.getByRole('button', { name: 'Delete KARA II L Out' }).click();
  await expect(card(page, 'KARA II L Out')).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore KARA II L Out' }).click();
  await expect(feeder(card(page, 'KARA II L Out'), 2)).toHaveValue('3');

  await page.getByTestId('update-file').setInputFiles({
    name: 'newer.pdf',
    mimeType: 'application/pdf',
    buffer: changedPdf((sources) => sources.map((s) => (s.name === 'KARA II R Main' ? { ...s, site: (s.site ?? 0) + 1 } : s))),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('The new PDF is different', { timeout: 20_000 });
  await expect(dialog).not.toContainText('Cable patch');
  await dialog.getByRole('button', { name: 'Update from new PDF' }).click();
  await expect(feeder(card(page, 'KARA II L Out'), 2)).toHaveValue('3');
});

test('Update from PDF clears the patch of an array whose enclosure count changed, and lists it', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await feeder(card(page, 'KARA II L Out'), 1).fill('3');
  await feeder(card(page, 'KARA II L Main'), 1).fill('5');
  await page.getByTestId('update-file').setInputFiles({
    name: 'newer.pdf',
    mimeType: 'application/pdf',
    buffer: changedPdf((sources) => sources.map((s) => (s.name === 'KARA II L Out' ? { ...s, cabinets: s.cabinets.slice(0, -1) } : s))),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('The new PDF is different', { timeout: 20_000 });
  await expect(dialog).toContainText('KARA II L Out');
  await expect(dialog).toContainText('Cable patch');
  await expect(dialog).toContainText('cleared, because the new PDF has');
  await expect(dialog).not.toContainText('KARA II L Main: Cable patch');
  await dialog.getByRole('button', { name: 'Update from new PDF' }).click();
  await expect(feeder(card(page, 'KARA II L Out'), 1)).toHaveValue('');
  await expect(feeder(card(page, 'KARA II L Main'), 1)).toHaveValue('5');
});
