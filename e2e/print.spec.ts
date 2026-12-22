// The printed sheet: long pages first (tall arrays, two to a page), then pages of four pocket cards
// (an A4 page folded in half twice gives A6 panels), then a rigging summary page with the QR code. PDF output is a Chromium feature in Playwright,
// so these run in Chromium only.

import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { readPdfItems } from '../src/files/pdf-items';
import { openMenu, changedPdf, editCard, inSettings, openPdf, plotControls, samplePdf, save, start } from './helpers';

test.skip(({ browserName }) => browserName !== 'chromium', 'PDF printing is Chromium-only in Playwright');

/** Count pages in a PDF by its page objects. */
const pdfPages = (pdf: Buffer): number => (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;

async function printToPdf(page: Page, name: string): Promise<Buffer> {
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  writeFileSync(test.info().outputPath(name), pdf); // kept in test-results/ for a visual check
  await test.info().attach(name, { body: pdf, contentType: 'application/pdf' });
  return pdf;
}

/**
 * The page box clips anything taller than A4, so a page count alone does not prove that nothing was cut
 * off. Check every card is inside its panel, every footer is inside its page, and the rigging
 * table is clear of the footer.
 */
async function expectNothingClipped(page: Page) {
  await page.emulateMedia({ media: 'print' });
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const pages = [...document.querySelectorAll<HTMLElement>('[data-testid=print-page]')];
    pages.forEach((p, n) => {
      const pr = p.getBoundingClientRect();
      const pageFooter = p.querySelector('.as-footer')?.getBoundingClientRect();
      if (pageFooter && pageFooter.bottom > pr.bottom + 0.5) out.push(`page ${n + 1}: footer outside the page`);
      for (const panel of p.querySelectorAll<HTMLElement>('.as-cell, .as-full')) {
        const r = panel.getBoundingClientRect();
        const fit = panel.querySelector('.as-fit')!.getBoundingClientRect();
        // A pocket panel keeps its content between its own header and footer.
        const body = panel.querySelector('.as-cell-body')?.getBoundingClientRect();
        const limit = body ? body.bottom : r.bottom;
        if (fit.bottom > limit + 0.5) out.push(`page ${n + 1}: content runs below its panel by ${(fit.bottom - limit).toFixed(1)}px`);
        if (fit.right > r.right + 0.5) out.push(`page ${n + 1}: content runs past its panel`);
        if (pageFooter && fit.bottom > pageFooter.top + 0.5) out.push(`page ${n + 1}: content overlaps the footer`);
        const panelFooter = panel.querySelector('.as-panel-footer')?.getBoundingClientRect();
        if (panelFooter && panelFooter.bottom > r.bottom + 0.5) out.push(`page ${n + 1}: a panel footer runs out of its panel`);
        if (panelFooter && fit.bottom > panelFooter.top + 0.5) out.push(`page ${n + 1}: content overlaps a panel footer`);
      }
    });
    return out;
  });
  expect(problems).toEqual([]);
}

const pages = (page: Page) => page.getByTestId('print-page');
const cardsOnPaper = (page: Page) => page.getByTestId('print-card');

test('page counting works (sanity check for the tests below)', async ({ page }) => {
  await page.setContent('<style>@page{size:A4;margin:10mm} div{break-after:page}</style><div>1</div><div>2</div><p>3</p>');
  expect(pdfPages(await page.pdf({ preferCSSPageSize: true }))).toBe(3);
});

test('report A: nine arrays print four to a page, then the plot and the rigging page', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.locator('.card')).toHaveCount(9);

  const pdf = await printToPdf(page, 'report-a.pdf');
  // 9 arrays = 4 + 4 + 1, then the rigging plot, then the rigging summary.
  expect(pdfPages(pdf)).toBe(5);
  await expect(pages(page)).toHaveCount(5);
  await expect(cardsOnPaper(page)).toHaveCount(9);
  await expectNothingClipped(page);

  // Only the sheet prints, not the editing screen.
  await expect(page.locator('.app')).toBeHidden();

  const first = pages(page).first();
  await expect(first.getByTestId('print-card')).toHaveCount(4);
  await expect(first).toContainText('KARA II L Main');
  await expect(first).toContainText('414.2 kg');
  await expect(first).toContainText('Array weight414.2 kg');
  await expect(first).not.toContainText('additional');
  await expect(first.locator('.pc-key').first()).toContainText('build level offset');
  await expect(first).not.toContainText('A dash means');
  // The printed card has no mirror line: that is on the screen card only.
  await expect(first).not.toContainText('mirrored');
  await expect(first).toContainText('90 On');
  // Soundvision's warnings are printed with their words.
  await expect(first).toContainText('WARNING');
  await expect(first).toContainText('Tipping hazard');

  // A draft is marked on every pocket panel (nine of them), so each folded card carries it, and once on the rigging page. The
  // plot page draws its mark with the plot, as one of its own steps. The grid pages carry no page-wide word that the folds would cut.
  await expect(page.locator('.as-cell .as-watermark')).toHaveCount(9);
  await expect(page.locator('.as-watermark')).toHaveCount(10);
  await expect(page.locator('[data-testid=print-page] > .as-watermark')).toHaveCount(1);
  await expect(page.getByTestId('print-plot').first().locator('text', { hasText: /^DRAFT$/ })).toHaveCount(2);
  await expect(pages(page).nth(2).locator('.as-panel-footer')).toHaveText(
    /^Printed \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} · Page 3 of 5Created with RigPoint Array Sheet\. Find it at https:\/\/arraysheet\.freekieaudio\.uk\/$/,
  );
  // Every pocket panel says whose it is, so a folded card still has an identity. The footer says only when it was printed: no app name, Soundvision version, file name or saved status.
  await expect(page.locator('.as-cell .as-panel-head')).toHaveCount(9);
  await expect(page.locator('.as-cell .as-panel-footer')).toHaveCount(9);
  await expect(first.locator('.as-panel-head').first()).not.toContainText('RigPoint Array Sheet');
  // A Draft card carries no Draft word in its header (the large mark says it), and no status at all while no revision is typed.
  await expect(first.locator('.as-panel-head').first()).not.toContainText(/draft/i);
  await expect(first.locator('.as-panel-head').first().locator('.as-panel-status')).toHaveCount(0);
  await expect(first.locator('.as-panel-head').first()).toContainText('Example Arena - Example Show');

  // The last page: the rigging summary and the QR code.
  const last = pages(page).last();
  await expect(last).toContainText('Rigging summary');
  // The rigging page keeps the file name in its footer.
  await expect(last.locator('.as-footer')).toContainText('.arraysheet.json (not saved)');
  await expect(page.locator('.as-cell .as-panel-footer').filter({ hasText: /\.arraysheet\.json|Soundvision|Not saved|Unsaved|RigPoint Array Sheet \d/ })).toHaveCount(0);
  await expect(last).toContainText('KARA II R Out');
  await expect(last.getByTestId('print-qr').locator('svg path')).toHaveAttribute('d', /^M\d+ \d+h\d+v1h-\d+z/);
  await expect(last.getByTestId('print-qr')).toContainText('https://arraysheet.freekieaudio.uk/');
  await expect(last.getByTestId('print-small-print')).toContainText('provided as it is, without warranty');
  await expect(last.getByTestId('print-small-print')).toContainText('Soundvision and L-Acoustics are trademarks of their owners.');
});

test('a printed card puts the show, venue and date first in bold, drops the subtitle, lays the facts in halves with rows as tall as a table row', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  const first = pages(page).first();
  const head = first.locator('.as-panel-head').first();
  // The identity is the top of the header: bold, the show, the venue and the date, and it takes three rows, one for each.
  const identity = head.locator('.as-panel-identity');
  await expect(identity).toContainText('Example Arena - Example Show');
  await expect(identity).toContainText('Venue not typed');
  await expect(identity).toContainText('Date not typed');
  expect(await identity.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
  expect(await identity.locator('.as-panel-line').count()).toBeLessThanOrEqual(3);
  const box = await head.boundingBox();
  const idBox = await identity.boundingBox();
  expect(idBox!.y - box!.y).toBeLessThan(6);
  // No subtitle under the title, and no group.
  await expect(first.locator('.pc-sub')).toHaveCount(0);
  await expect(first).not.toContainText('Vertical');
  // The facts: whole groups in two halves side by side, the long rows full width under them, and the Panflex note under the key.
  const card = first.locator('.as-cell').first();
  const halves = card.locator('.pc-facts-halves > .pc-facts');
  await expect(halves).toHaveCount(2);
  const [left, right] = [await halves.nth(0).boundingBox(), await halves.nth(1).boundingBox()];
  expect(right!.x).toBeGreaterThan(left!.x + left!.width);
  expect(Math.abs(right!.y - left!.y)).toBeLessThan(1);
  await expect(halves.nth(0)).toContainText('Array weight');
  const full = card.locator('.pc-facts-block > .pc-facts');
  await expect(full).toContainText('Carts');
  await expect(card.locator('.pc-key').last()).toHaveText('Panflex: On = On Stage, Off = Off Stage.');
  // A row of facts is the height of a table row. (Ink is centred as in the tables: measured once, 3.05 px above and 2.81 px below in 14.06 px.)
  const rows = await card.locator('.pc-facts > div').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height * 100) / 100));
  expect(new Set(rows)).toEqual(new Set([14.06]));
});

test('notes for the show print on the rigging page only, in the print view and in Download PDF', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.getByTestId('print-show-notes')).toHaveCount(0);
  await expect(pages(page)).toHaveCount(5);
  const before = pdfPages(await printToPdf(page, 'no-notes.pdf'));

  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('region', { name: 'Notes', exact: true }).getByRole('textbox', { name: 'Notes for the show' }).fill('Load in at 08:00.\nCall Sam first.');
  await page.emulateMedia({ media: 'print' });
  const last = pages(page).last();
  await expect(last.getByTestId('print-show-notes')).toContainText('Load in at 08:00.');
  await expect(last.getByTestId('print-show-notes')).toContainText('Call Sam first.');
  // The heading and the text come after the tables and before the small print, as the last of the content.
  const lastBox = await last.getByText('Load in at 08:00.').boundingBox();
  const smallBox = await last.getByTestId('print-small-print').boundingBox();
  const tableBox = await last.getByTestId('print-pickups').boundingBox();
  expect(lastBox!.y).toBeGreaterThan(tableBox!.y + tableBox!.height - 1);
  expect(lastBox!.y + lastBox!.height).toBeLessThan(smallBox!.y + 1);
  await expect(pages(page).getByTestId('print-show-notes')).toHaveCount(1); // the rigging page only; another copy is the hidden one used to measure it
  // The two lines stay two lines in the print view.
  expect(await last.getByTestId('print-show-notes').evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('pre-line');
  await expectNothingClipped(page);
  expect(pdfPages(await printToPdf(page, 'notes.pdf'))).toBe(before);

  await page.emulateMedia({ media: 'screen' });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const count = Math.max(...items.map((i) => i.page));
  expect(count).toBe(before);
  const on = (p: number) => items.filter((i) => i.page === p).map((i) => i.text).join(' ');
  expect(on(count)).toContain('Load in at 08:00.');
  expect(on(count)).toContain('Call Sam first.');
  expect(on(1)).not.toContain('Call Sam first.');
});

test('report B: eight arrays make two pages of cards and the rigging page', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('b'));
  await expect(page.locator('.card')).toHaveCount(8);
  expect(pdfPages(await printToPdf(page, 'report-b.pdf'))).toBe(4);
  await expect(cardsOnPaper(page)).toHaveCount(8);
  await expectNothingClipped(page);
  await expect(pages(page).last()).toContainText('Front');
  await expect(pages(page).last()).toContainText('Rear');
  await expect(pages(page).last()).toContainText('52.7');
});

test('showing the mirrored arrays prints them too', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByRole('button', { name: 'Show them' }).click();
  await expect(page.locator('.card')).toHaveCount(18);
  // 18 = 4 + 4 + 4 + 4 + 2, then the plot, then the rigging page.
  expect(pdfPages(await printToPdf(page, 'report-a-all.pdf'))).toBe(7);
  await expectNothingClipped(page);
});

test('issued: no watermark; the build level offset shows in the printed heights', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(page.locator('.card').first(), (d) => d.getByLabel('Build level offset (m)').fill('0.4'));
  await page.getByLabel('Status').selectOption('issued');
  await page.getByLabel('Show', { exact: true }).fill('Main stage');
  await page.getByLabel('Venue').fill('Grand Hall');
  await page.getByLabel('Soundvision Z zero').fill('Arena floor');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.as-watermark')).toHaveCount(0);
  const first = pages(page).first();
  // The identity now sits in each panel's header.
  const head = first.locator('.as-panel-head').first();
  await expect(head).toContainText('Issued');
  // An Issued sheet with no revision and no approver prints the gap, so it is never read as complete.
  await expect(head).toContainText('Issued No revision');
  await expect(head).toContainText('Approver not stated');
  await expect(head).toContainText('Main stage');
  await expect(head).toContainText('Venue: Grand Hall');
  // The Soundvision Z zero is a line of the card, never the cut end of the header.
  await expect(head).not.toContainText('Soundvision Z zero');
  await expect(first.locator('.pc').first().locator('.pc-mirror', { hasText: 'Soundvision Z zero: Arena floor' })).toHaveCount(1);
  await expect(page.getByTestId('z-axis-zero-note').first()).toHaveText('Soundvision Z zero: Arena floor');
  await expect(first).toContainText('Build level offset0.4 m');
  await expect(first).toContainText('Top height9 m'); // 9.4 - 0.4
  await expect(first).toContainText('Bottom height5.35 m'); // 5.75 - 0.4
  expect(pdfPages(await printToPdf(page, 'issued.pdf'))).toBe(5);
});

/** The kind of each printed page, in order. */
const pageKinds = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid=print-page]')].map((p) => (p.classList.contains('as-plot-page') ? 'plot' : p.querySelector('.as-grid') ? 'grid' : p.querySelector('.as-long') ? 'long' : 'rigging')),
  );

test('an array too tall for a pocket card goes in a long column, on a page before the grid pages', async ({ page }) => {
  await start(page);
  const pdf = changedPdf((sources) => {
    const first = sources[0]!;
    const base = first.cabinets[0]!;
    first.cabinets = Array.from({ length: 48 }, (_, i) => ({ ...base, number: i + 1, angle: 0, site: 3.8, topZ: 9.4 - i * 0.25, bottomZ: 9.15 - i * 0.25 }));
    return sources.slice(0, 5);
  });
  await openPdf(page, pdf);
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  // The cards are measured just after the page loads, so wait for the plan to settle.
  await expect.poll(() => pageKinds(page)).toEqual(['long', 'grid', 'plot', 'rigging']);
  const kinds = await pageKinds(page);
  const pdfFile = await printToPdf(page, 'tall.pdf');
  expect(pdfPages(pdfFile)).toBe(kinds.length);
  await expectNothingClipped(page);
});

test('two tall arrays share one long page: two columns, a dashed centre line, a mark and footer on each', async ({ page }) => {
  await start(page);
  // Two different tall arrays (the second at another angle, so it is not a mirror of the first).
  const pdf = changedPdf((sources) => {
    const base = sources[0]!.cabinets[0]!;
    [0, 1].forEach((k) => {
      sources[k]!.cabinets = Array.from({ length: 24 }, (_, i) => ({ ...base, number: i + 1, angle: k, site: 3.8, topZ: 9.4 - i * 0.25, bottomZ: 9.15 - i * 0.25 }));
    });
    return sources.slice(0, 5);
  });
  await openPdf(page, pdf);
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect.poll(() => pageKinds(page)).toEqual(['long', 'grid', 'plot', 'rigging']);

  const long = pages(page).first();
  await expect(long.locator('.as-cell')).toHaveCount(2);
  await expect(page.locator('.as-fold-tick')).toHaveCount(0);
  await expect(long.locator('.as-cell .as-watermark')).toHaveCount(2);
  await expect(long.locator('.as-cell .as-panel-head')).toHaveCount(2);
  await expect(long.locator('.as-cell .as-panel-footer')).toHaveCount(2);
  await expect(long.locator('.as-panel-footer').first()).toContainText('Page 1 of 4');
  const borders = await long.locator('.as-cell').evaluateAll((cells) =>
    cells.map((c) => {
      const st = getComputedStyle(c);
      return [st.borderRightStyle, st.borderBottomStyle, st.borderLeftStyle, st.borderTopStyle];
    }),
  );
  expect(borders).toEqual([
    ['none', 'none', 'none', 'none'],
    ['none', 'none', 'none', 'none'],
  ]);
  // One dashed line down the centre, between the two 99 mm columns, the full height of the page.
  const fold = await long.locator('.as-long').evaluate((el) => {
    const st = getComputedStyle(el, '::after');
    const px = (mm: number) => (mm * 96) / 25.4;
    return { style: st.borderLeftStyle, colour: st.borderLeftColor, width: parseFloat(st.borderLeftWidth), height: parseFloat(st.height), pageHeight: el.getBoundingClientRect().height, x: parseFloat(st.left) + parseFloat(st.borderLeftWidth) / 2, centre: px(99) };
  });
  expect(fold.style).toBe('dashed');
  expect(fold.colour).toBe('rgb(119, 119, 119)');
  expect(Math.abs(fold.height - fold.pageHeight)).toBeLessThan(1);
  expect(Math.abs(fold.x - fold.centre)).toBeLessThan(0.5);

  expect(pdfPages(await printToPdf(page, 'two-long.pdf'))).toBe(4);
  await expectNothingClipped(page);
});

test('the sheet is not printable while the report has an error', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(page.locator('.card').first(), (d) => d.getByLabel('Build level offset (m)').fill('x'));
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeDisabled();
});

test('only the arrays that are chosen print, and only their pickups are listed', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.locator('.card')).toHaveCount(9);
  await expect(page.getByTestId('print-count')).toHaveText('All 9 arrays shown are chosen for printing and as images.');

  // Leave out the left main (and so the right main it stands for) and four of the small fills.
  const cards = page.locator('.card');
  for (const i of [0, 4, 5, 6, 7]) await cards.nth(i).getByLabel('Print this array').uncheck();
  await expect(page.getByTestId('print-count')).toHaveText('4 of 9 arrays shown are chosen for printing and as images.');

  await page.emulateMedia({ media: 'print' });
  await expect(cards.nth(0).getByLabel('Print this array')).not.toBeChecked();
  await expect(cards).toHaveCount(9); // the screen still shows every array
  expect(pdfPages(await printToPdf(page, 'chosen.pdf'))).toBe(3); // one page of four cards, then the plot, then the rigging page
  await expect(cardsOnPaper(page)).toHaveCount(4);
  await expectNothingClipped(page);
  const printed = await page.getByTestId('print-card').allInnerTexts();
  expect(printed.join(' ')).not.toContain('KARA II L Main');
  expect(printed.join(' ')).toContain('KARA II L Out');

  const last = pages(page).last();
  await expect(last).toContainText('KARA II L Out');
  await expect(last).not.toContainText('KARA II L Main');
  await expect(last).not.toContainText('KARA II R Main');
});

test('with no array chosen there is nothing to print', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('b'));
  const cards = page.locator('.card');
  for (let i = 0; i < 8; i++) await cards.nth(i).getByLabel('Print this array').uncheck();
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeDisabled();
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toHaveAttribute('title', 'Choose at least one array to print');
  await openMenu(page);
  await expect(page.getByRole('button', { name: /Download Images/ })).toBeDisabled();
  await cards.nth(0).getByLabel('Print this array').check();
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Print / PDF' })).toBeEnabled();
});

/** A report A array with this many enclosure rows, first in the report. */
const withRows = (rows: number) =>
  changedPdf((sources) => {
    const first = sources[0]!;
    const base = first.cabinets[0]!;
    first.cabinets = Array.from({ length: rows }, (_, i) => ({ ...base, number: i + 1, angle: 0, site: 3.8, topZ: 9.4 - i * 0.25, bottomZ: 9.15 - i * 0.25 }));
    return sources.slice(0, 5);
  });

/** Both mains of report A with this many rows, so the pair is still mirrored and the card keeps its mirror note and motor fact. */
const withMirroredRows = (rows: number) =>
  changedPdf((sources) => {
    for (const s of sources.filter((x) => x.name === 'KARA II L Main' || x.name === 'KARA II R Main')) {
      const base = s.cabinets[0]!;
      s.cabinets = Array.from({ length: rows }, (_, i) => ({ ...base, number: i + 1, angle: 0, site: 3.8, topZ: 9.4 - i * 0.25, bottomZ: 9.15 - i * 0.25 }));
    }
    return sources.slice(0, 5);
  });

/** The scale a card was printed at (1 when it was not shrunk), and whether it sits in a pocket panel. */
const firstCard = (page: Page) =>
  page.evaluate(() => {
    const p = document.querySelector('[data-testid=print-page]');
    const fit = p?.querySelector('.as-fit') as HTMLElement | null | undefined;
    if (!p || !fit) return { panel: false, scale: -1 }; // not on the page yet
    const m = /scale\(([\d.]+)\)/.exec(fit.style.transform);
    return { panel: p.querySelector('.as-grid') !== null, scale: m ? Number(m[1]) : 1 };
  });

for (const rows of [12, 20]) {
  test(`a ${rows}-row array prints at full size in its pocket panel`, async ({ page }) => {
    await start(page);
    await openPdf(page, withMirroredRows(rows));
    await expect.poll(() => firstCard(page)).toEqual({ panel: true, scale: 1 });
    await page.emulateMedia({ media: 'print' });
    await expectNothingClipped(page);
  });
}

test('a 21-row array no longer fits a pocket panel: it prints at full size in a long column', async ({ page }) => {
  await start(page);
  await openPdf(page, withMirroredRows(21));
  await expect.poll(() => firstCard(page)).toEqual({ panel: false, scale: 1 });
  await page.emulateMedia({ media: 'print' });
  await expectNothingClipped(page);
});

test('a 24-row array prints at full size in a long column', async ({ page }) => {
  await start(page);
  await openPdf(page, withRows(24));
  await expect.poll(() => firstCard(page)).toEqual({ panel: false, scale: 1 });
  await page.emulateMedia({ media: 'print' });
  await expect.poll(() => pageKinds(page)).toEqual(['long', 'grid', 'plot', 'rigging']);
  await expectNothingClipped(page);
  expect(pdfPages(await printToPdf(page, 'rows-24.pdf'))).toBe(4); // the long page, one page of cards, the plot, then the rigging page
});

// Near the 115.5 mm line (CELL_H_MM) the print view and the downloaded PDF must put the array on the same page.
for (const rows of [18, 20, 21, 24]) {
  test(`${rows} rows: the print view and Download PDF agree on the page count and the page of the array`, async ({ page }) => {
    await start(page);
    await openPdf(page, withMirroredRows(rows));
    await expect(page.locator('.card')).not.toHaveCount(0);

    // The page of the array in the downloaded PDF.
    await openMenu(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
    const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
    const count = Math.max(...items.map((i) => i.page));
    const arrayPage = items.filter((i) => i.page < count && i.text === 'KARA II L Main').map((i) => i.page)[0];

    // The print view plans from the same calculated height, so it settles on the same answer.
    const preview = () =>
      page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('[data-testid=print-page]')];
        const has = (p: HTMLElement) => [...p.querySelectorAll<HTMLElement>('.as-cell .pc-title')].some((t) => t.textContent === 'KARA II L Main');
        const at = all.findIndex(has);
        return { count: all.length, page: at + 1 };
      });
    await expect.poll(preview).toEqual({ count, page: arrayPage });
    const long = await page.evaluate(() => document.querySelector('.as-long .pc-title')?.textContent === 'KARA II L Main');
    // A pocket panel holds 20 rows of this array, with its motor fact and carts row; anything taller is in a long column, and long pages come first.
    expect(long, String(rows)).toBe(rows >= 21);
    const note = await page.evaluate(() => [...document.querySelectorAll('.pc-mirror')].map((n) => n.textContent).filter((t) => /mirrored|Soundvision name/.test(t ?? '')));
    expect(note).toEqual([]);
    if (long) expect(arrayPage).toBe(1);
  });
}

test('an array of about 140 rows is too tall even for a long column, and the banner says so', async ({ page }) => {
  await start(page);
  await openPdf(page, withRows(140));
  await expect(page.getByRole('status').filter({ hasText: 'even in a long column' })).toBeVisible();
});

// The PDF layout assumes a table row is 14.0625 CSS pixels, and that a card is as tall as layoutPocketCard says.
// Both are facts about the browser's layout, so they are checked in the browser.
test('a card table row is 14.0625 px high, and a rendered card is as tall as the height the page was planned from', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  await expect.poll(() => page.locator('.as-fit[data-planned-height]').count()).toBeGreaterThan(0);
  const measured = await page.evaluate(() => ({
    rows: [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height] .pc-table tr')].map((tr) => tr.getBoundingClientRect().height),
    cards: [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height]')].map((fit) => ({
      title: fit.querySelector('.pc-title')?.textContent ?? '',
      rendered: (fit.querySelector('.pc') as HTMLElement).offsetHeight,
      planned: Number(fit.dataset['plannedHeight']),
    })),
  }));
  expect(measured.rows.length).toBeGreaterThan(20);
  for (const h of measured.rows) expect(h).toBeCloseTo(14.0625, 2);
  expect(measured.cards.length).toBeGreaterThan(5);
  // 0.5 mm is 1.89 CSS pixels.
  for (const c of measured.cards) expect(Math.abs(c.rendered - c.planned), c.title).toBeLessThan(0.5 * (96 / 25.4));
});

// The text of every cell of the tables of a printed card, headings too, is vertically in the middle of its row.
test('the cells of the tables on a printed card are aligned to the middle', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  const found = await page.evaluate(() => {
    const cells = [...document.querySelectorAll<HTMLElement>('.as-cell .pc-table th, .as-cell .pc-table td, .as-cell .pc-fix th, .as-cell .pc-fix td')];
    return { count: cells.length, fix: document.querySelectorAll('.as-cell .pc-fix').length, off: cells.filter((c) => getComputedStyle(c).verticalAlign !== 'middle').map((c) => c.textContent) };
  });
  expect(found.count).toBeGreaterThan(20);
  expect(found.fix).toBeGreaterThan(0);
  expect(found.off).toEqual([]);
});

// A title and a note change a card's height. The plan counts the lines the way the browser wraps them, so the print view and the PDF
// must put the same card on the same page, and nothing may be cut off.
test('a card with a title and a long note is as tall as the plan says, and the PDF carries both', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'KARA II L Out', exact: true }) });
  await editCard(card, (d) => d.getByLabel('Card title').fill('Left outfill'));
  await expect(page.getByRole('heading', { name: 'Left outfill', exact: true })).toBeVisible();
  await expect(page.locator('.card', { hasText: 'Soundvision name: KARA II L Out' })).toHaveCount(1);
  const note = 'Hang from the front bar hole.\n\nCheck the chain twice before the load in. ' + 'x'.repeat(60);
  await editCard(page.locator('.card', { hasText: 'Left outfill' }), async (d) => {
    await d.getByLabel('Notes for the crew').fill(note);
    await expect(d.getByText(`${note.length} of 300 characters`)).toBeVisible();
  });

  await expect.poll(() => page.locator('.as-fit[data-planned-height]').count()).toBeGreaterThan(0);
  const measured = await page.evaluate(() => ({
    cards: [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height]')].map((fit) => ({
      title: fit.querySelector('.pc-title')?.textContent ?? '',
      rendered: (fit.querySelector('.pc') as HTMLElement).offsetHeight,
      planned: Number(fit.dataset['plannedHeight']),
      note: fit.querySelector('.pc-note')?.textContent ?? null,
    })),
  }));
  for (const c of measured.cards) expect(Math.abs(c.rendered - c.planned), c.title).toBeLessThan(0.5 * (96 / 25.4));
  const titled = measured.cards.find((c) => c.title === 'Left outfill');
  expect(titled?.note).toBe(`Note: ${note}`);
  expect(measured.cards.filter((c) => c.note !== null)).toHaveLength(1);
  await expectNothingClipped(page);

  await page.emulateMedia({ media: 'screen' });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const text = items.map((i) => i.text).join(' ');
  expect(text).toContain('Left outfill');
  expect(text).not.toContain('Soundvision name');
  expect(text).toContain('Note:');
  expect(text).toContain('Hang from the front bar hole.');
  expect(text).toContain('Check the chain twice before the load in.');
});

// Report E has stacked arrays with fixation positions. The block under the facts must be a table row high per position
// in the browser, and the card must still be as tall as the plan says, or the PDF and the print view would disagree.
test('report E: a stacked card shows its fixations, and is as tall as the plan says', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'KARA II 2', exact: true }) });
  await expect(card.getByRole('table', { name: /Fixation positions of KARA II 2/ })).toBeVisible();
  await expect(card.locator('.fixations tbody tr')).toHaveCount(4);
  await expect(card.locator('.fixations tbody tr').first()).toHaveText('Fr-2.844.61');
  await expect(page.locator('.card', { has: page.getByRole('heading', { name: 'KS28 4', exact: true }) }).locator('.fixations')).toHaveCount(0);

  await expect.poll(() => page.locator('.as-fit[data-planned-height]').count()).toBeGreaterThan(0);
  const measured = await page.evaluate(() => ({
    rows: [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height] .pc-fix tr')].map((tr) => tr.getBoundingClientRect().height),
    cards: [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height]')].map((fit) => ({
      title: fit.querySelector('.pc-title')?.textContent ?? '',
      fixations: fit.querySelectorAll('.pc-fix').length,
      rendered: (fit.querySelector('.pc') as HTMLElement).offsetHeight,
      planned: Number(fit.dataset['plannedHeight']),
    })),
  }));
  expect(measured.rows).toHaveLength(5 * 4); // the heading row and four positions on each of the four stacks printed, three more pairs now collapse
  for (const h of measured.rows) expect(h).toBeCloseTo(14.0625, 2);
  expect(measured.cards.filter((c) => c.fixations > 0)).toHaveLength(4);
  for (const c of measured.cards) expect(Math.abs(c.rendered - c.planned), c.title).toBeLessThan(0.5 * (96 / 25.4));
  await expectNothingClipped(page);
});

// The rigging page lists the fixations of every printed array under the pickups. The print view measures it and the PDF
// calculates it, so they must agree on the page count, and the page must still sit inside A4.
test('report E: the rigging page lists the fixations, and the print view and Download PDF agree on the pages', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });

  const last = pages(page).last();
  const table = last.getByTestId('print-fixations');
  await expect(table.locator('thead th')).toHaveText(['Array', 'Fixation', 'X (m)', 'Y (m)', 'Z (m)']);
  await expect(table.locator('tbody tr')).toHaveCount(8 * 4); // eight stacks, the one that collapses into a mirror included
  await expect(table.locator('tbody tr').filter({ has: page.locator('td:first-child', { hasText: /^KARA II 2$/ }) }).first().locator('td')).toHaveText(['KARA II 2', 'Fr', '-2.84', '4.6', '1']);
  await expect(last.getByTestId('print-pickups')).toBeVisible();
  await expect(last.getByTestId('print-qr')).toBeVisible();
  await expect(last.getByTestId('print-small-print')).toBeVisible();
  await expect(last).not.toHaveClass(/as-page-overflow/);
  await expectNothingClipped(page);

  // The fixation rows are a pocket card's height, and the page shrinks about as little as the PDF's plan says (about 0.95).
  const rigging = await page.evaluate(() => {
    const root = document.querySelectorAll('[data-testid=print-page]');
    const lastPage = root[root.length - 1] as HTMLElement;
    const fit = lastPage.querySelector('.as-fit') as HTMLElement;
    return {
      scale: new DOMMatrix(getComputedStyle(fit).transform).a,
      fixationRows: [...lastPage.querySelectorAll<HTMLElement>('[data-testid=print-fixations] tr')].map((r) => r.offsetHeight),
      pickupRow: (lastPage.querySelector('[data-testid=print-pickups] tbody tr') as HTMLElement).offsetHeight,
    };
  });
  // Every array name of the report fits the wider Array column, in the print view and the PDF.
  const names = await last.locator('[data-testid=print-fixations] tbody td:first-child').allInnerTexts();
  expect(names).toHaveLength(8 * 4);
  expect(names.filter((t) => t.includes('…'))).toEqual([]);
  expect(rigging.fixationRows).toHaveLength(8 * 4 + 1);
  for (const h of rigging.fixationRows) expect(h).toBeCloseTo(14.0625, 0);
  expect(rigging.pickupRow).toBeCloseTo(14.0625, 0); // every rigging table has the same rows
  expect(rigging.scale).toBeGreaterThan(0.78); // the QR code stands under the small print, the array weights table lists the total weight of every array as its own item, so about 0.80 for this report
  expect(rigging.scale).toBeLessThan(1);

  const printPages = pdfPages(await printToPdf(page, 'fixations.pdf'));
  await page.emulateMedia({ media: 'screen' });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  expect(Math.max(...items.map((i) => i.page))).toBe(printPages);
  const lastText = items.filter((i) => i.page === printPages).map((i) => i.text);
  expect(lastText).toContain('Fixation');
  expect(lastText.filter((t) => t === 'Fr')).toHaveLength(8);
  expect(lastText.filter((t) => t.includes('…'))).toEqual([]);
});

test('a report without fixations has no fixation table on the rigging page', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(pages(page).last().getByTestId('print-fixations')).toHaveCount(0);
});

test('a long array name is cut in the middle, keeping its end, in both rigging tables, in the print view and the PDF', async ({ page }) => {
  const long = 'Delay hang left of the upstage truss with the long name and a long run of extra words before the end 2';
  await start(page);
  await openPdf(
    page,
    changedPdf((sources) => {
      sources.find((s) => s.name === 'KARA II 2')!.name = long;
      return sources;
    }, 'e'),
  );
  await expect(page.locator('.card')).not.toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  const last = pages(page).last();
  const cells = await last.locator('.as-table td:first-child').allInnerTexts();
  const cut = cells.filter((t) => t.startsWith('Delay hang') && t.includes('…') && t.endsWith('the end 2'));
  expect(cut.length).toBe(4);
  expect(cells).not.toContain(long);
  // No cell's text runs past its column.
  const overflowing = await last.locator('.as-table td').evaluateAll((tds) => tds.filter((td) => td.scrollWidth > td.clientWidth + 1).length);
  expect(overflowing).toBe(0);

  await page.emulateMedia({ media: 'screen' });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const final = Math.max(...items.map((i) => i.page));
  const pdfCut = items.filter((i) => i.page === final && i.text.startsWith('Delay hang') && i.text.includes('…') && i.text.endsWith('the end 2'));
  expect(pdfCut).toHaveLength(4);
});

// A long fact value wraps in the sheet, so the plan has to count the extra lines or the card would be taller than planned.
test('a long Frame value wraps, and the rendered card is as tall as the plan says', async ({ page }) => {
  await start(page);
  const longFrame = 'M-BUMP+MBAR hole A with the extension bar and a second bumper on the rear truss';
  await openPdf(
    page,
    changedPdf((sources) => {
      sources[0]!.bumper = longFrame;
      return sources.slice(0, 5);
    }),
  );
  await expect(page.locator('.card')).not.toHaveCount(0);
  await expect.poll(() => page.locator('.as-fit[data-planned-height]').count()).toBeGreaterThan(0);
  const card = await page.evaluate((frame) => {
    const fit = [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height]')].find((f) => [...f.querySelectorAll('dd')].some((d) => d.textContent?.startsWith(frame)));
    const dd = [...(fit?.querySelectorAll<HTMLElement>('dd') ?? [])].find((d) => d.textContent?.startsWith(frame));
    return fit && dd
      ? { rendered: (fit.querySelector('.pc') as HTMLElement).offsetHeight, planned: Number(fit.dataset['plannedHeight']), lineHeight: parseFloat(getComputedStyle(dd).lineHeight), valueHeight: dd.offsetHeight }
      : null;
  }, longFrame);
  expect(card).not.toBeNull();
  expect(card!.valueHeight).toBeGreaterThan(card!.lineHeight * 1.5); // it did wrap
  expect(Math.abs(card!.rendered - card!.planned)).toBeLessThan(0.5 * (96 / 25.4));
});

test('the rigging plot is previewed on screen with its note, and typing the origin changes the plot', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  const preview = page.getByTestId('plot-preview');
  await expect(preview).toBeVisible();
  await expect(preview).toContainText('The rigging plot is under development and may include errors. Check it against the Soundvision report.');
  await expect(preview.getByTestId('plot-svg')).toBeVisible();
  await expect(preview).toContainText('Origin location not typed');
  await plotControls(page).getByLabel('Origin (P0)').fill('Iron Line');
  await expect(preview).toContainText('Soundvision origin: Iron Line');
});

test('unticking the side labels takes the four side names off the plot in the preview and in Download PDF', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  const preview = page.getByTestId('plot-preview');
  await expect(preview).toContainText('House left');
  await inSettings(page, (d) => d.getByLabel('Show side labels on the rigging plot').uncheck());
  for (const side of ['House left', 'House right', 'Stage', 'Audience']) await expect(preview).not.toContainText(side);
  await expect(preview).toContainText('Origin location not typed');
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const text = items.map((i) => i.text);
  expect(text).toContain('Rigging plot');
  for (const side of ['House left', 'House right', 'Stage', 'Audience']) expect(text).not.toContain(side);
});

test('the CL on the Soundvision Y axis is on to start with and in the key, and unticking it in Settings takes it off the preview and Download PDF', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  const preview = page.getByTestId('plot-preview');
  await expect(preview.getByText('CL', { exact: true })).toHaveCount(2);
  await expect(preview).toContainText(/CL: the Soundvision Y axis ?\(X = 0\)/);
  // The sentence above the table names what the X and Y values are measured from.
  await plotControls(page).getByLabel('Origin (P0)').fill('Iron Line');
  await expect(preview).toContainText('The X/Y values are measured from Soundvision origin: Iron Line');
  await inSettings(page, (d) => d.getByLabel('Show CL on the plot').uncheck());
  await expect(preview.getByText('CL', { exact: true })).toHaveCount(0);
  await expect(preview).not.toContainText('CL: the Soundvision Y axis');
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const text = (await readPdfItems(new Uint8Array(readFileSync(await download.path())))).map((i) => i.text);
  expect(text).toContain('Rigging plot');
  expect(text).not.toContain('CL');
  expect(text.join(' ')).not.toContain('CL: the Soundvision Y axis');
  const saved = await save(page);
  expect((saved.json['job'] as { show_cl: boolean }).show_cl).toBe(false);
});

for (const name of ['a', 'c', 'e'] as const) {
  test(`report ${name}: the plot sits before the rigging page, with a 100 mm check bar, and Download PDF agrees on its page`, async ({ page }) => {
    await start(page);
    await openPdf(page, samplePdf(name));
    await plotControls(page).getByLabel('Origin (P0)').fill('DSE');
    await page.emulateMedia({ media: 'print' });
    await expect.poll(async () => (await pageKinds(page)).slice(-2)).toEqual(['plot', 'rigging']);
    const kinds = await pageKinds(page);
    const plotAt = kinds.indexOf('plot');
    const sheet = pages(page).nth(plotAt);
    await expect(sheet).toContainText('Rigging plot');
    await expect(sheet).toContainText('Soundvision origin: DSE');
    await expect(sheet).toContainText('PA1');
    await expect(sheet).toContainText('This plot is drawn from the Soundvision report and from what you type in the app.');
    await expect(sheet.locator('.as-footer')).toHaveCount(0);

    // The check bar is 100 mm long on the paper, whichever way the page is turned.
    const barMm = await sheet.evaluate((el) => {
      const lines = [...el.querySelectorAll('line[stroke-width="0.6"]')] as SVGLineElement[];
      return Math.max(...lines.map((l) => (Math.max(l.getBoundingClientRect().width, l.getBoundingClientRect().height) * 25.4) / 96));
    });
    expect(Math.round(barMm * 10) / 10).toBeGreaterThanOrEqual(99.9);
    expect(barMm).toBeLessThanOrEqual(100.4);

    // The portrait box holds the turned page.
    const box = await sheet.locator('svg').first().boundingBox();
    expect(box!.height).toBeGreaterThan(box!.width);

    const printed = await sheet.locator('svg text').allInnerTexts();
    await expectNothingClipped(page);

    await page.emulateMedia({ media: 'screen' });
    await openMenu(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
    const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
    const count = Math.max(...items.map((i) => i.page));
    expect(count).toBe(kinds.length);
    const text = items.filter((i) => i.page === plotAt + 1).map((i) => i.text);
    expect(text).toContain('Rigging plot');
    expect(text).toContain('Soundvision origin: DSE');
    // Every point label in the print view is also on the PDF page.
    for (const label of printed.filter((t) => /^PA\d+ /.test(t))) expect(text).toContain(label);
  });
}

test('the plot preview and the print view carry the credit line', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const credit = 'Created with RigPoint Array Sheet. Find it at https://arraysheet.freekieaudio.uk/';
  await expect(page.getByTestId('plot-preview').getByText(credit)).toBeVisible();
  await expect(page.getByTestId('print-plot').getByText(credit)).toHaveCount(1);
});

test('picking a pickup symbol and writing a value for the 1 t symbol in Settings shows on the plot preview, in the print view, in Download PDF, in the DXF and in the saved file', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  await editCard(page.locator('.card', { has: page.getByRole('heading', { name: 'K1 1 Left', exact: true }) }), (d) =>
    d.getByRole('group', { name: 'Plot symbol, front pickup' }).getByRole('combobox').selectOption('two'),
  );
  await inSettings(page, (d) => d.getByLabel('Symbol, circle with a cross').fill('1.5 t'));
  const preview = page.getByTestId('plot-preview');
  await expect(preview.getByText('1.5 t', { exact: true }).first()).toBeVisible();
  await expect(preview.getByText('2 t', { exact: true }).first()).toBeVisible();
  await expect(preview.getByText('1 t', { exact: true })).toHaveCount(0);

  // The print view draws the same text on the turned plot page.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('print-plot').getByText('1.5 t', { exact: true }).first()).toHaveCount(1);
  await page.emulateMedia({ media: 'screen' });

  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const text = items.map((i) => i.text);
  expect(text).toContain('1.5 t');
  expect(text).toContain('Pickup symbols');
  expect(text).not.toContain('Custom value noted on plot');

  // The DXF names the value in its notes, and has no layer for custom symbols.
  const [dxf] = await Promise.all([page.waitForEvent('download'), preview.getByRole('button', { name: 'Download DXF' }).click()]);
  const dxfText = readFileSync(await dxf.path(), 'ascii');
  expect(dxfText).toContain('Pickup symbols, a guide only: square 2 t, circle 1.5 t, triangle 0.5 t, diamond 0.25 t.');
  expect(dxfText).not.toContain('PICKUPS_CUSTOM');

  // The choices are saved with the file, in the new format: the shapes on the pickups, the values for the job.
  const { json } = await save(page);
  const markers = json['markers'] as { front: { shape: string }; rear: { shape: string } }[];
  expect(json['format']).toBe('arraysheet/31');
  expect(markers.some((m) => m.front.shape === 'two')).toBe(true);
  expect(markers.every((m) => !('text' in m.front) && !('text' in m.rear))).toBe(true);
  expect(json['symbol_values']).toEqual({ two: '2 t', one: '1.5 t', half: '0.5 t', quarter: '0.25 t' });
});

test('a pickup whose symbol rating is under the report array weight has a red warning sign in its Rating cell on the summary and a ! on the plot, and a symbol it cannot read says so', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  await expect(page.locator('.card')).not.toHaveCount(0);

  // The summary has a Rating column beside the load, with the value written for each symbol. A rating the array weight is over is red,
  // with a warning sign, and the load stays the load. No sentence explains the sign.
  const summary = page.getByTestId('rigging-pickups');
  await expect(summary.locator('thead th').last()).toHaveText('Rating (symbol, Settings)');
  await expect(summary.locator('tbody tr td:last-child').first()).toHaveText('1 t');
  const flagged = summary.locator('tbody tr td .rating-over');
  expect(await flagged.count()).toBeGreaterThan(0);
  await expect(flagged.first().locator('svg.rating-sign')).toBeVisible();
  await expect(flagged.first()).toHaveText('1 t');
  expect(await flagged.first().evaluate((el) => getComputedStyle(el).color)).toBe('rgb(176, 0, 32)');
  await expect(summary).not.toContainText('OVER');
  await expect(summary).not.toContainText('(array');
  await expect(page.getByTestId('rigging-rating-note')).toHaveCount(0);

  // The plot preview marks the same pickups, and says what it means in its small print.
  const preview = page.getByTestId('plot-preview');
  await expect(preview.getByText(/ !$/).first()).toBeVisible();
  // The small print wraps over lines of the plot, so the words are matched with whatever falls between them.
  await expect(preview.getByTestId('plot-svg').first()).toContainText(/A\s*!\s*beside\s*a\s*load\s*means/);

  // The print view carries the same signs, and Download PDF the same ratings.
  await page.emulateMedia({ media: 'print' });
  const last = pages(page).last();
  expect(await last.getByTestId('print-pickups').locator('tbody tr td .rating-over').count()).toBe(await flagged.count());
  await expect(last.getByTestId('print-footnotes')).not.toContainText('OVER beside');
  await expect(page.getByTestId('print-plot').getByText(/ !$/).first()).toHaveCount(1);
  await page.emulateMedia({ media: 'screen' });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const words = items.map((i) => i.text);
  expect(words.filter((t) => t === '1 t').length).toBeGreaterThan(await flagged.count());
  expect(words.some((t) => t.includes('OVER'))).toBe(false);
  // The plot pages of the PDF mark the same pickups with a !.
  expect(words.some((t) => / !$/.test(t))).toBe(true);

  // The DXF lists the flagged points in its notes.
  const [dxf] = await Promise.all([page.waitForEvent('download'), preview.getByRole('button', { name: 'Download DXF' }).click()]);
  expect(readFileSync(await dxf.path(), 'ascii')).toContain('A ! beside a load means');

  // A rating the typed text cannot be read as gives no flag, and the summary says so plainly.
  await inSettings(page, (d) => d.getByLabel('Symbol, circle with a cross').fill('SWL'));
  await expect(summary.locator('tbody tr td .rating-over')).toHaveCount(0);
  await expect(page.getByTestId('rigging-rating-note').filter({ hasText: 'No rating flag for a symbol' })).toHaveText('No rating flag for a symbol written as "SWL": a rating is read only as a number followed by t or kg, such as 1 t or 500 kg.');
  await expect(preview.getByText(/ !$/)).toHaveCount(0);

  // A rating over the array weight gives no flag and no note.
  await inSettings(page, (d) => d.getByLabel('Symbol, circle with a cross').fill('100 t'));
  await expect(summary.locator('tbody tr td .rating-over')).toHaveCount(0);
  await expect(page.getByTestId('rigging-rating-note')).toHaveCount(0);
});

// The cable patch on the pocket cards: the two columns come last, show a colour chip with the digit (or an empty pencil box when
// blank), are centred like every other column except Type, and cost the card no height.
test('the feeder and way columns print with colour chips, centred, and the card is as tall as planned', async ({ page }) => {
  await start(page);
  const twelve = changedPdf((sources) => sources.map((s) => (s.name === 'KARA II L Main' || s.name === 'KARA II R Main' ? { ...s, cabinets: s.cabinets.slice(0, 12) } : s)));
  await openPdf(page, twelve);
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'KARA II L Main', exact: true }) });
  await expect(card).toHaveCount(1);
  // The owner's example: one feeder, the ways 1 to 4 in threes.
  for (let n = 1; n <= 12; n++) {
    await card.getByLabel(new RegExp(`^Feeder, enclosure ${n} of `)).fill(n === 12 ? 'L12-04' : '1');
    await card.getByLabel(new RegExp(`^Way, enclosure ${n} of `)).fill(n === 12 ? 'A' : String(Math.ceil(n / 3)));
  }
  await expect.poll(() => page.locator('.as-fit[data-planned-height]').count()).toBeGreaterThan(0);
  const measured = await page.evaluate(() => {
    const fit = [...document.querySelectorAll<HTMLElement>('.as-fit[data-planned-height]')].find((f) => f.querySelector('.pc-title')?.textContent === 'KARA II L Main')!;
    const heads = [...fit.querySelectorAll<HTMLElement>('.pc-table thead th')].map((th) => th.textContent);
    const rows = [...fit.querySelectorAll<HTMLElement>('.pc-table tbody tr')];
    const cells = (tr: HTMLElement) => [...tr.querySelectorAll<HTMLElement>('td')];
    const chipAt = (tr: HTMLElement, i: number) => {
      const chip = cells(tr)[i]!.querySelector<HTMLElement>('.pc-chip')!;
      const r = chip.getBoundingClientRect();
      const cell = cells(tr)[i]!.getBoundingClientRect();
      return { text: chip.textContent, bg: getComputedStyle(chip).backgroundColor, color: getComputedStyle(chip).color, offCentre: Math.abs(r.left + r.width / 2 - (cell.left + cell.width / 2)), w: r.width };
    };
    const feederAt = heads.indexOf('Feeder');
    return {
      heads,
      rowHeights: rows.map((tr) => tr.getBoundingClientRect().height),
      first: chipAt(rows[0]!, feederAt),
      way: [0, 3, 6, 9].map((r) => chipAt(rows[r]!, feederAt + 1)),
      align: Object.fromEntries(heads.map((h, i) => [h, getComputedStyle(cells(rows[0]!)[i]!).textAlign])),
      rendered: (fit.querySelector('.pc') as HTMLElement).offsetHeight,
      planned: Number(fit.dataset['plannedHeight']),
      clippedType: cells(rows[0]!)[1]!.scrollWidth <= cells(rows[0]!)[1]!.clientWidth,
      // The twelfth row holds text, not a digit: plain, centred, whole in its cell and with no chip.
      text: [feederAt, feederAt + 1].map((i) => {
        const td = cells(rows[11]!)[i]!;
        return { text: td.textContent, chip: td.querySelector('.pc-chip') !== null, align: getComputedStyle(td).textAlign, whole: td.scrollWidth <= td.clientWidth };
      }),
    };
  });
  expect(measured.heads).toEqual(['#', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way']);
  expect(measured.rowHeights).toHaveLength(12);
  for (const h of measured.rowHeights) expect(h).toBeCloseTo(14.0625, 2);
  expect(measured.first).toMatchObject({ text: '1', bg: 'rgb(63, 29, 8)', color: 'rgb(255, 255, 255)', w: expect.closeTo(3.4 * (96 / 25.4), 0) });
  expect(measured.first.offCentre).toBeLessThan(0.6);
  expect(measured.way.map((c) => c.text)).toEqual(['1', '2', '3', '4']);
  expect(measured.way.map((c) => c.bg)).toEqual(['rgb(63, 29, 8)', 'rgb(236, 68, 68)', 'rgb(255, 166, 64)', 'rgb(255, 240, 64)']);
  expect(measured.align).toMatchObject({ '#': 'center', Type: 'left', Panflex: 'center', Angle: 'center', Feeder: 'center', Way: 'center' });
  expect(measured.clippedType).toBe(true);
  expect(measured.text).toEqual([
    { text: 'L12-04', chip: false, align: 'center', whole: true },
    { text: 'A', chip: false, align: 'center', whole: true },
  ]);
  expect(Math.abs(measured.rendered - measured.planned)).toBeLessThan(0.5 * (96 / 25.4));
  // A blank feeder or way is an empty box with a thin black outline, to write in with a pencil.
  const empty = await page.evaluate(() => {
    const box = document.querySelector<HTMLElement>('.pc-table .pc-chip-empty')!;
    const s = getComputedStyle(box);
    return { bg: s.backgroundColor, border: s.borderTopColor, width: s.borderTopWidth, text: box.textContent, w: box.getBoundingClientRect().width };
  });
  expect(empty).toMatchObject({ bg: 'rgb(255, 255, 255)', border: 'rgb(0, 0, 0)', text: '', w: expect.closeTo(3.4 * (96 / 25.4), 0) });
  expect(parseFloat(empty.width)).toBeGreaterThan(0.5);

  // The same card as a PDF page: the digits are in the file's text.
  await page.emulateMedia({ media: 'print' });
  const pdf = await printToPdf(page, 'patch-card.pdf');
  const items = await readPdfItems(new Uint8Array(pdf).slice());
  const words = items.map((i) => i.text);
  expect(words).toContain('Feeder');
  expect(words).toContain('Way');
  expect(words).toContain('L12-04');
  await expectNothingClipped(page);
});

test('rigging summary tables: Array and Pickup are left aligned and every other column is centred, on screen and in the print view', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  await expect(page.getByTestId('rigging-fixations')).toBeVisible();
  const aligns = await page.evaluate(() => {
    const read = (table: HTMLElement) =>
      [...table.querySelectorAll<HTMLElement>('thead th')].map((th, i) => {
        const row = table.querySelector<HTMLElement>('tbody tr')!;
        const body = [...row.children][i] as HTMLElement;
        return { head: th.textContent, headAlign: getComputedStyle(th).textAlign, bodyAlign: getComputedStyle(body).textAlign };
      });
    const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"] table, table[data-testid="${id}"]`);
    return {
      screenPickups: read(byId('rigging-pickups')!),
      screenFixations: read(byId('rigging-fixations')!),
      printPickups: read(byId('print-pickups')!),
      printFixations: read(byId('print-fixations')!),
    };
  });
  // The Rigging Points table starts with a centred Point column, then Array and Pickup on the left; the fixation table's first two columns are left.
  const lefts = new Map([[aligns.screenPickups, [1, 2]], [aligns.printPickups, [1, 2]], [aligns.screenFixations, [0, 1]], [aligns.printFixations, [0, 1]]]);
  for (const rows of [aligns.screenPickups, aligns.printPickups, aligns.screenFixations, aligns.printFixations]) {
    rows.forEach((c, i) => {
      const want = lefts.get(rows)!.includes(i) ? 'left' : 'center';
      expect(c.headAlign, `${c.head} header`).toBe(want);
      expect(c.bodyAlign, `${c.head} cells`).toBe(want);
    });
  }
});

test('the Rigging Points table starts with the plot numbers, on screen, in the print view and in Download PDF', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  const screen = page.getByTestId('rigging-pickups');
  await expect(screen.locator('caption')).toHaveText('Soundvision Array Pickup Points');
  await expect(screen.locator('thead th').first()).toHaveText('Point');
  const numbers = await screen.locator('tbody tr td:first-child').allInnerTexts();
  expect(numbers.length).toBeGreaterThan(0);
  expect(numbers.every((n) => /^PA\d+$/.test(n))).toBe(true);
  expect(new Set(numbers).size).toBe(numbers.length);

  await page.emulateMedia({ media: 'print' });
  const last = pages(page).last();
  await expect(last.locator('.as-rigging-heading', { hasText: 'Soundvision Array Pickup Points' })).toBeVisible();
  await expect(last.getByTestId('print-pickups').locator('thead th').first()).toHaveText('Point');
  expect(await last.getByTestId('print-pickups').locator('tbody tr td:first-child').allInnerTexts()).toEqual(numbers);
  await expectNothingClipped(page);

  await page.emulateMedia({ media: 'screen' });
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  const lastPage = Math.max(...items.map((i) => i.page));
  const texts = items.filter((i) => i.page === lastPage).map((i) => i.text);
  expect(texts).toContain('Soundvision Array Pickup Points');
  expect(texts).toContain('Point');
  for (const n of numbers) expect(texts).toContain(n);
});

test('a long line under the rigging summary heading wraps at 8 pt with the spacing of the PDF, and nothing is cut', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const zero = 'Arena floor at the front of house, stage deck level at 1.2 m above it, measured on the day, '.repeat(3).trim();
  await page.getByLabel('Soundvision Z zero').fill(zero);
  await page.getByRole('textbox', { name: 'Approved by' }).fill('Sam Example');
  await page.getByLabel('Status').selectOption('issued');
  await page.emulateMedia({ media: 'print' });
  // The Soundvision Z zero is the second row of the heading, on a row of its own.
  const sub = page.getByTestId('print-page').last().locator('.as-rigging-sub').nth(1);
  await expect(sub).toContainText(zero);
  const box = await sub.evaluate((el) => ({ line: getComputedStyle(el).lineHeight, size: getComputedStyle(el).fontSize, height: el.getBoundingClientRect().height }));
  // 8 pt is 10.67 px and 1.25 times that is 13.33 px, the line pitch the PDF draws.
  expect(Math.round(parseFloat(box.size) * 100) / 100).toBe(10.67);
  expect(Math.round(parseFloat(box.line) * 100) / 100).toBe(13.33);
  // The row wraps to whole lines of that pitch: at least two.
  expect(Math.round(box.height / 13.33)).toBeGreaterThanOrEqual(2);
  expect(Math.abs(box.height / 13.33 - Math.round(box.height / 13.33))).toBeLessThan(0.05);
});
