// The Amp IP and Output notes of the cable patch: typed on the card, saved in the file, printed on the pocket cards when something is typed,
// with the prefix of Settings in small type before the Amp IP. A tick in Settings shows the two columns, off for a new sheet.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { inSettings, openMenu, openJson, openPdf, samplePdf, save, start } from './helpers';

const card = (page: Page, name: string) => page.locator('.card', { has: page.getByRole('heading', { name, exact: true }) });
const ip = (c: Locator, n: number) => c.getByLabel(new RegExp(`^Amp IP, enclosure ${n} of `));
const output = (c: Locator, n: number) => c.getByLabel(new RegExp(`^Output, enclosure ${n} of `));

type Patch = { feeder: string; way: string; ip: string; output: string }[][];
type Saved = { patch: Patch; job: { amp_ip_prefix_show: boolean; amp_ip_prefix: string }; report: { sources: { name: string }[] } };

/** Tick Show Amp IP and Output in Settings. */
const showAmp = (page: Page) => inSettings(page, async (dialog) => dialog.getByLabel('Show Amp IP and Output on the cards').check());

/** The cells of the table of one printed card, as the print view holds them. */
const printed = (page: Page, title: string) =>
  page.evaluate((t) => {
    const fit = [...document.querySelectorAll<HTMLElement>('.as-fit')].find((f) => f.querySelector('.pc-title')?.textContent === t);
    if (!fit) return null;
    const heads = [...fit.querySelectorAll('.pc-table thead th')].map((th) => th.textContent ?? '');
    const rows = [...fit.querySelectorAll('.pc-table tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent ?? ''));
    const prefixes = [...fit.querySelectorAll('.pc-prefix')].map((p) => p.textContent ?? '');
    const boxes = [...fit.querySelectorAll('.pc-table tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.querySelector('.pc-chip') !== null));
    return { heads, rows, prefixes, boxes };
  }, title);

test('an Amp IP and an Output are typed for each enclosure, saved, reopened, and shown on the printed cards', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const c = card(page, 'KARA II L Out');
  // Off for a new sheet: neither column is on the card until Settings ticks it.
  await expect(c.getByRole('columnheader', { name: 'Way' })).toBeVisible();
  await expect(c.getByRole('columnheader', { name: 'Amp IP' })).toHaveCount(0);
  await expect(c.getByRole('columnheader', { name: 'Output' })).toHaveCount(0);
  await showAmp(page);
  await expect(c.getByRole('columnheader', { name: 'Amp IP' })).toBeVisible();
  await expect(c.getByRole('columnheader', { name: 'Output' })).toBeVisible();
  await expect(ip(c, 1)).toHaveAttribute('maxlength', '15');
  // Nothing typed: the printed cards have no Amp IP or Output column, as before.
  expect((await printed(page, 'KARA II L Out'))?.heads).not.toContain('Amp IP');

  await ip(c, 1).fill('1.12');
  await output(c, 1).selectOption('AB');
  await ip(c, 2).fill('007');
  await output(c, 2).selectOption('ABCD');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  // The list holds blank, A to D, AB, CD, ABC, BCD and ABCD, in that order.
  const options = await output(c, 3).locator('option').evaluateAll((os) => os.map((o) => [(o as HTMLOptionElement).value, o.textContent]));
  expect(options).toEqual([['', ''], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D'], ['AB', 'AB'], ['CD', 'CD'], ['ABC', 'ABC'], ['BCD', 'BCD'], ['ABCD', 'ABCD']]);

  // The print view carries both columns on every card, and the cells hold what was typed.
  const view = await printed(page, 'KARA II L Out');
  expect(view?.heads.slice(-2)).toEqual(['Amp IP', 'Output']);
  expect(view?.rows[0]?.slice(-2)).toEqual(['1.12', 'AB']);
  expect(view?.rows[1]?.slice(-2)).toEqual(['007', 'ABCD']);
  expect(view?.rows[2]?.slice(-2)).toEqual(['', '']);
  // No pencil box or chip in the new cells: they sit after the Feeder and Way boxes.
  expect(view?.boxes[2]?.slice(-2)).toEqual([false, false]);
  expect((await printed(page, 'SB28 L Front'))?.heads.slice(-2)).toEqual(['Amp IP', 'Output']);

  const saved = await save(page);
  const json = saved.json as unknown as Saved & { format: string };
  expect(json.format).toBe('arraysheet/31');
  const at = json.report.sources.findIndex((s) => s.name === 'KARA II L Out');
  expect(json.patch[at]?.[0]).toEqual({ feeder: '', way: '', ip: '1.12', output: 'AB' });
  expect(json.patch[at]?.[1]).toEqual({ feeder: '', way: '', ip: '007', output: 'ABCD' });
  expect(json.job).toMatchObject({ amp_ip_prefix_show: false, amp_ip_prefix: '192.168.' });

  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'x.arraysheet.json', saved.text);
  const again = card(page, 'KARA II L Out');
  await expect(ip(again, 1)).toHaveValue('1.12');
  await expect(output(again, 1)).toHaveValue('AB');
  await expect(ip(again, 2)).toHaveValue('007');
  await expect(output(again, 2)).toHaveValue('ABCD');
  await expect(page.getByText('● Unsaved changes')).toHaveCount(0);
  expect((await printed(page, 'KARA II L Out'))?.rows[0]?.slice(-2)).toEqual(['1.12', 'AB']);
});

test('an Amp IP that cannot be used turns red, says so under the table, prints blank, and is saved blank', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await showAmp(page);
  const c = card(page, 'KARA II L Out');
  await output(c, 1).selectOption('A');
  await ip(c, 1).fill('300');
  await expect(ip(c, 1)).toHaveAttribute('aria-invalid', 'true');
  await expect(ip(c, 1)).toHaveValue('300');
  const errors = c.getByTestId('amp-ip-errors');
  await expect(errors).toContainText('Amp IP, enclosure 1: "300" cannot be used. Type a number from 1 to 254, or two joined by a point, such as 12 or 1.12. This box counts as blank.');
  // The message stays after the box is left, until a figure that can be used is typed.
  await ip(c, 2).focus();
  await expect(errors).toBeVisible();
  expect((await printed(page, 'KARA II L Out'))?.rows[0]?.slice(-2)).toEqual(['', 'A']);

  // A start such as 12. is not judged while the person is typing, and turns red when the box is left.
  await ip(c, 2).fill('12.');
  await expect(ip(c, 2)).not.toHaveAttribute('aria-invalid', 'true');
  await ip(c, 3).focus();
  await expect(ip(c, 2)).toHaveAttribute('aria-invalid', 'true');
  for (const bad of ['0', '255', '192.168.1.12', '1,2', 'a', '-1']) {
    await ip(c, 3).fill(bad);
    await expect(ip(c, 3), bad).toHaveAttribute('aria-invalid', 'true');
  }
  await ip(c, 3).fill('254.254');
  await expect(ip(c, 3)).not.toHaveAttribute('aria-invalid', 'true');

  const saved = await save(page);
  const note = page.getByRole('status').filter({ hasText: 'saved blank' });
  await expect(note).toContainText('KARA II L Out: Amp IP, enclosure 1');
  await expect(note).toContainText('KARA II L Out: Amp IP, enclosure 2');
  const json = saved.json as unknown as Saved;
  const at = json.report.sources.findIndex((s) => s.name === 'KARA II L Out');
  expect(json.patch[at]?.[0]).toMatchObject({ ip: '', output: 'A' });
  expect(json.patch[at]?.[1]).toMatchObject({ ip: '' });
  expect(json.patch[at]?.[2]).toMatchObject({ ip: '254.254' });

  await ip(c, 1).fill('12');
  await expect(ip(c, 1)).not.toHaveAttribute('aria-invalid', 'true');
  await ip(c, 2).fill('');
  await expect(errors).toHaveCount(0);
});

test('the Amp IP prefix is ticked in Settings, saved in the file, and shown in small type before the Amp IP on the printed card', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await showAmp(page);
  const c = card(page, 'SB28 L Front');
  await ip(c, 1).fill('1.12');
  expect((await printed(page, 'SB28 L Front'))?.prefixes).toEqual([]);

  await inSettings(page, async (dialog) => {
    const tick = dialog.getByLabel('Show the Amp IP prefix on the cards');
    const text = dialog.getByRole('textbox', { name: 'Amp IP prefix' });
    await expect(tick).not.toBeChecked();
    await expect(text).toHaveValue('192.168.');
    await tick.check();
    // A key that is not allowed is not taken, so the box is never red; a subnet is fine.
    await text.fill('192.168.1.');
    await expect(text).toHaveValue('192.168.1.');
    await text.pressSequentially('x /,');
    await expect(text).toHaveValue('192.168.1.x');
    await expect(text).not.toHaveAttribute('aria-invalid', 'true');
    await text.fill('192.168.1.');
  });
  await expect(c.getByTestId('amp-ip-prefix-note')).toContainText('192.168.1.');
  expect((await printed(page, 'SB28 L Front'))?.prefixes).toEqual(['192.168.1.']);
  // A card with nothing typed has no prefix to print.
  expect((await printed(page, 'KARA II L Out'))?.prefixes).toEqual([]);

  const saved = await save(page);
  expect((saved.json as unknown as Saved).job).toMatchObject({ amp_ip_prefix_show: true, amp_ip_prefix: '192.168.1.' });
  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'x.arraysheet.json', saved.text);
  // The file opens a moment after it is chosen, so wait for the card.
  await expect.poll(async () => (await printed(page, 'SB28 L Front'))?.prefixes).toEqual(['192.168.1.']);
  await inSettings(page, async (dialog) => {
    await expect(dialog.getByLabel('Show the Amp IP prefix on the cards')).toBeChecked();
    await expect(dialog.getByRole('textbox', { name: 'Amp IP prefix' })).toHaveValue('192.168.1.');
    await dialog.getByLabel('Show the Amp IP prefix on the cards').uncheck();
  });
  expect((await printed(page, 'SB28 L Front'))?.prefixes).toEqual([]);
});

test('every card shows its whole table at 1280 px, and a phone never scrolls sideways', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await showAmp(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const cards = page.locator('.card');
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  expect(count).toBeGreaterThan(5);
  for (let i = 0; i < count; i++) {
    const wrap = cards.nth(i).locator('.table-wrap').first();
    if ((await wrap.count()) === 0) continue;
    const m = await wrap.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
    const name = await cards.nth(i).getByRole('heading').first().textContent();
    expect(m.scroll, `${name} table at 1280 px`).toBeLessThanOrEqual(m.client);
  }
  const widest = card(page, 'KARA II L Main');
  await expect(ip(widest, 1)).toBeVisible();
  await expect(output(widest, 1)).toBeVisible();

  await page.setViewportSize({ width: 320, height: 640 });
  const page320 = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(page320.scroll).toBeLessThanOrEqual(page320.client);
  // The table scrolls inside its own box, so every cell is still reachable.
  const inner = await widest.locator('.table-wrap').first().evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
  expect(inner.scroll).toBeGreaterThan(inner.client);
  await output(widest, 1).scrollIntoViewIfNeeded();
  await expect(output(widest, 1)).toBeInViewport();
});

test('an Issued file keeps its Amp IP and Output, and the boxes and the prefix are switched off', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await showAmp(page);
  const c = card(page, 'KARA II L Out');
  await ip(c, 1).fill('5');
  await output(c, 1).selectOption('D');
  const draft = await save(page);
  const issued = JSON.stringify({ ...(draft.json as object), status: 'issued', revision: 'Rev 1', approved_by: 'Sam Example', approved_on: '2026-10-23' });
  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'issued.arraysheet.json', issued);
  const locked = card(page, 'KARA II L Out');
  await expect(ip(locked, 1)).toHaveValue('5');
  await expect(output(locked, 1)).toHaveValue('D');
  await expect(ip(locked, 1)).toBeDisabled();
  await expect(output(locked, 1)).toBeDisabled();
  await inSettings(page, async (dialog) => {
    await expect(dialog.getByLabel('Show Amp IP and Output on the cards')).toBeDisabled();
    await expect(dialog.getByLabel('Show the Amp IP prefix on the cards')).toBeDisabled();
    await expect(dialog.getByRole('textbox', { name: 'Amp IP prefix' })).toBeDisabled();
  });
});
