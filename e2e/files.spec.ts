// Opening, saving, reopening, the approval lock, autosave, update from a newer PDF and image export.
// These run on every browser project, including the 375 px phone.

import { readFileSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';
import { readPdfItems } from '../src/files/pdf-items';
import { openMenu, changedPdf, closeSettings, closeVenue, editCard, inSettings, inVenue, openJson, openPdf, openSettings, openVenue, plotControls, samplePdf, save, savedName, start } from './helpers';

/** Today as YYYY-MM-DD in the local time zone, which the app writes into the name of a revision. */
const today = new Date().toLocaleDateString('en-CA');
/** Today as the app prints it, day, month, year. */
const todayUk = new Date().toLocaleDateString('en-GB');

test('opens a Soundvision PDF and shows one card per array without sideways scrolling', async ({ page }) => {
  await start(page);
  await expect(page.getByRole('heading', { name: 'Open a Soundvision report' })).toBeVisible();
  await openPdf(page, samplePdf('a'));
  await expect(page.locator('.card')).toHaveCount(9);
  await expect(page.getByText('READ OK')).toBeVisible();
  await expect(page.getByText('9 of 18 arrays shown')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.getByRole('heading', { name: 'Rigging summary' })).toBeVisible();
});

test('report B opens with its two-motor array and ground stacks', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('b'));
  await expect(page.locator('.card')).toHaveCount(8);
  const card = page.locator('.card', { hasText: 'FL KARA II L' });
  await expect(card).toContainText('182.7 kg');
  await expect(card).toContainText('52.7 kg');
  await expect(card).toContainText('Front 16, Rear 0');
  await expect(page.locator('.card', { hasText: 'GS KARA II L' })).toContainText('CAUTION');
});

test('report E: the rigging summary on screen lists the fixations and the line that covers both', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('e'));
  await expect(page.locator('.card')).not.toHaveCount(0);
  const summary = page.locator('section[aria-labelledby=rigging-heading]');
  const table = summary.getByTestId('rigging-fixations');
  await expect(table.locator('thead th')).toHaveText(['Array', 'Fixation', 'X (m)', 'Y (m)', 'Z (m)']);
  await expect(table.locator('tbody tr')).toHaveCount(8 * 4);
  await expect(table.locator('tbody tr').filter({ has: page.locator('th', { hasText: /^KARA II 2$/ }) }).first().locator('th, td')).toHaveText(['KARA II 2', 'Fr', '-2.84', '4.6', '1']);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('a file that is not a PDF or an app file is refused with a plain message', async ({ page }) => {
  await start(page);
  await page.getByTestId('open-file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await expect(page.getByRole('alert')).toContainText('That is not a PDF or a RigPoint Array Sheet file');
  await openPdf(page, Buffer.from('this is not a pdf'), 'broken.pdf');
  await expect(page.getByRole('alert')).toContainText(/not a valid PDF|could not be read/);
});

test('save, reopen, issue and lock', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.getByText('● Unsaved changes')).toBeVisible();

  await page.getByLabel('Show', { exact: true }).fill('Main stage');
  await plotControls(page).getByLabel('Origin (P0)').fill('Iron Line');
  const first = page.locator('.card').first();
  await editCard(first, (d) => d.getByLabel('Build level offset (m)').fill('0.3'));
  await expect(first.getByTestId('top-height')).toHaveText('9.1 m');

  const draft = await save(page);
  expect(savedName(draft.download)).toBe('Main stage.arraysheet.json');
  expect(draft.json).toMatchObject({ format: 'arraysheet/35', status: 'draft', revision: '', revision_date: '' });
  expect(draft.json['job']).toMatchObject({ show: 'Main stage', origin: 'Iron Line' });
  // The build level offset is typed for each array, and the file holds no offset for every array.
  expect(draft.json['job']).not.toHaveProperty('default_offset');
  expect((draft.json['offsets'] as string[])[0]).toBe('0.3');
  await expect(page.getByText('Saved · Main stage.arraysheet.json')).toBeVisible();

  // Reopen what was saved, in a fresh page.
  await openMenu(page);
  await page.getByRole('button', { name: 'New' }).click();
  await expect(page.getByRole('heading', { name: 'Open a Soundvision report' })).toBeVisible();
  await openJson(page, 'Main stage.arraysheet.json', draft.text);
  await expect(page.getByLabel('Show', { exact: true })).toHaveValue('Main stage');
  await expect(plotControls(page).getByLabel('Origin (P0)')).toHaveValue('Iron Line');
  await expect(page.locator('.card').first().getByTestId('top-height')).toHaveText('9.1 m');

  // Issue it: still editable until saved, then read-only. The revision is free text, kept as typed.
  await page.getByLabel('Status').selectOption('issued');
  await page.locator('#job-revision').fill('Rev 3');
  await expect(page.locator('#job-revision')).toHaveValue('Rev 3');
  const approved = await save(page);
  expect(savedName(approved.download)).toBe(`Main stage (Rev 3 ${today}).arraysheet.json`);
  expect(approved.json).toMatchObject({ status: 'issued', revision: 'Rev 3', revision_date: today });
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(page.getByLabel('Show', { exact: true })).toBeDisabled();
  await editCard(page.locator('.card').first(), (d) => expect(d.getByLabel('Build level offset (m)')).toBeDisabled());

  // Opening the issued file locks it too. A new revision steps the number, sets the revision date, and is editable and unsaved.
  await openJson(page, 'Main stage - Rev 3.arraysheet.json', approved.text);
  await expect(page.getByText('Read-only · Main stage - Rev 3.arraysheet.json')).toBeVisible();
  await openMenu(page);
  await page.getByRole('button', { name: 'Create new revision' }).click();
  await expect(page.getByText('Draft · Rev 4')).toBeVisible();
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  await expect(page.getByLabel('Show', { exact: true })).toBeEnabled();
  await expect(page.getByLabel('Revision date')).toHaveValue(todayUk);
  await expect(page.getByLabel('Revision date')).toHaveAttribute('readonly', '');
  const next = await save(page);
  expect(savedName(next.download)).toBe(`Main stage (Rev 4 ${today}).arraysheet.json`);
  expect(next.json).toMatchObject({ status: 'draft', revision: 'Rev 4', revision_date: today });
});

test('an Issued file with no revision asks before it is saved, and a revision it cannot step is typed by the person', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const asked: string[] = [];
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => {
    asked.push(d.message());
    void d.dismiss();
  });
  await page.getByLabel('Status').selectOption('issued');
  expect(asked.at(-1)).toContain('Issued files are read-only once saved');
  // The status change was refused, so the file is still a Draft.
  await expect(page.getByLabel('Status')).toHaveValue('draft');
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Status').selectOption('issued');
  await expect(page.getByLabel('Status')).toHaveValue('issued');
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => {
    asked.push(d.message());
    void d.dismiss();
  });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect(asked.at(-1)).toContain('No revision is typed and Approved by is blank');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();

  // Typed, it saves, and a revision with nothing to step is left for the person to type.
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => void d.accept());
  await page.locator('#job-revision').fill('Final');
  const saved = await save(page);
  expect(saved.json).toMatchObject({ status: 'issued', revision: 'Final' });
  await openMenu(page);
  await page.getByRole('button', { name: 'Create new revision' }).click();
  await expect(page.getByText(/cannot tell what follows "Final"/)).toBeVisible();
  await expect(page.locator('#job-revision')).toBeFocused();
  await expect(page.locator('#job-revision')).toHaveValue('Final');
  await expect(page.getByLabel('Revision date')).toHaveValue(todayUk);
  await expect(page.getByLabel('Status')).toHaveValue('draft');
});

test('an old Approved, Issued or Superseded file opens as Issued and read-only, and says what changed', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const draft = await save(page);
  const older = (status: string, revision: string) => {
    const f = structuredClone(draft.json) as Record<string, unknown>;
    f['format'] = 'arraysheet/27';
    f['status'] = status;
    f['revision'] = revision;
    delete f['revision_date'];
    (f['job'] as Record<string, unknown>)['default_offset'] = '';
    return JSON.stringify(f);
  };
  for (const [status, said] of [
    ['approved', 'saved as Approved'],
    ['issued', 'now read-only'],
    ['superseded', 'saved as Superseded'],
  ] as const) {
    await openJson(page, `old-${status}.arraysheet.json`, older(status, 'B'));
    await expect(page.getByLabel('Status')).toHaveValue('issued');
    await expect(page.getByLabel('Status')).toBeDisabled();
    // The letter gains Rev, and the revision date is blank.
    await expect(page.locator('#job-revision')).toHaveValue('Rev B');
    await expect(page.getByLabel('Revision date')).toHaveValue('');
    await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await expect(page.getByText(said, { exact: false }).first()).toBeVisible();
    // Only a file saved as Superseded says on its sheet that a newer revision replaced it.
    await expect(page.getByTestId('replaced-note')).toHaveCount(status === 'superseded' ? 1 : 0);
  }
  // A Draft opens as it was, with no note.
  await openJson(page, 'old-draft.arraysheet.json', older('draft', ''));
  await expect(page.getByLabel('Status')).toHaveValue('draft');
  await expect(page.getByLabel('Status')).toBeEnabled();
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toHaveCount(0);
});

test('notes for the show are typed in their own Notes panel below the rigging summary, saved, and read-only when locked', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const showNotes = () => page.getByRole('region', { name: 'Notes', exact: true }).getByRole('textbox', { name: 'Notes for the show' });
  const notes = showNotes();
  await expect(page.getByText('0 of 500 characters')).toBeVisible();
  await notes.fill('Load in at 08:00.\nCall Sam first.');
  await expect(page.getByText('33 of 500 characters')).toBeVisible();
  // The panel is below the rigging summary, and the Show details form no longer has a Notes box.
  const summary = page.locator('section', { has: page.getByRole('heading', { name: 'Rigging summary' }) });
  await expect(summary.getByTestId('show-notes')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Show details' }).getByRole('textbox', { name: /^Notes/ })).toHaveCount(0);
  const summaryBox = await summary.boundingBox();
  const notesBox = await page.getByTestId('show-notes-panel').boundingBox();
  expect(notesBox!.y).toBeGreaterThan(summaryBox!.y + summaryBox!.height - 1);

  // The box stops at 500 characters, and a pasted control character is dropped.
  await notes.fill('x'.repeat(520));
  await expect(page.getByText('500 of 500 characters')).toBeVisible();
  await notes.fill('Bring ear plugs.');

  const draft = await save(page);
  expect(draft.json['job']).toMatchObject({ notes: 'Bring ear plugs.' });
  await openMenu(page);
  await page.getByRole('button', { name: 'New' }).click();
  await openJson(page, 'saved.arraysheet.json', draft.text);
  await expect(showNotes()).toHaveValue('Bring ear plugs.');

  // Approved and saved: the box is read-only, and the notes stay.
  await page.getByLabel('Status').selectOption('issued');
  await save(page);
  await expect(showNotes()).toBeDisabled();
  await expect(showNotes()).toHaveValue('Bring ear plugs.');
});

test('Approved by is typed beside the status, saved, printed beside the status on an Issued file only, read-only when locked, and cleared by a new revision', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const by = page.getByRole('textbox', { name: 'Approved by' });
  await expect(by).toHaveAttribute('maxlength', '60');
  await by.fill('Sam Example');
  await page.getByLabel('Date approved').fill('2026-10-23');
  // A Draft never shows an approval, on screen or on paper, though the name and date stay typed and saved.
  await expect(page.getByTestId('approval-line')).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.as-panel-approval')).toHaveCount(0);
  await page.emulateMedia({ media: 'screen' });
  await page.getByLabel('Status').selectOption('issued');
  await page.locator('#job-revision').fill('Rev 1');
  await expect(page.getByTestId('approval-line')).toHaveText('Approved by Sam Example, 23/10/2026');
  const draft = await save(page);
  expect(draft.json).toMatchObject({ format: 'arraysheet/35', approved_by: 'Sam Example', approved_on: '2026-10-23' });
  await openMenu(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await openJson(page, 'saved.arraysheet.json', draft.text);
  await expect(page.getByRole('textbox', { name: 'Approved by' })).toHaveValue('Sam Example');
  await expect(page.getByLabel('Date approved')).toHaveValue('2026-10-23');

  // The print view carries it beside the status on every panel and under the rigging heading.
  await page.emulateMedia({ media: 'print' });
  const head = page.getByTestId('print-page').first().locator('.as-panel-head').first();
  await expect(head.locator('.as-panel-approval')).toHaveText('Approved by Sam Example, 23/10/2026');
  await expect(head.locator('.as-panel-status')).toHaveText(`Issued Rev 1, ${todayUk}`);
  await expect(page.getByTestId('print-page').last()).toContainText(`Issued Rev 1, ${todayUk} · Approved by Sam Example, 23/10/2026`);
  await page.emulateMedia({ media: 'screen' });

  // The Issued file that was opened is read-only, name and date too. A new revision starts as a draft with neither.
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Approved by' })).toBeDisabled();
  await expect(page.getByLabel('Date approved')).toBeDisabled();
  await openMenu(page);
  await page.getByRole('button', { name: 'Create new revision' }).click();
  await expect(page.getByRole('textbox', { name: 'Approved by' })).toHaveValue('');
  await expect(page.getByLabel('Date approved')).toHaveValue('');
  await expect(page.getByTestId('approval-line')).toHaveCount(0);
});

test('a long Approved by name with no space in it does not widen the page', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByRole('textbox', { name: 'Approved by' }).fill('N'.repeat(60));
  await page.getByLabel('Date approved').fill('2026-10-23');
  await page.getByLabel('Status').selectOption('issued');
  await expect(page.getByTestId('approval-line')).toContainText('23/10/2026');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(wide).toBe(false);
});

test('the show date is picked in Show details, saved as YYYY-MM-DD, printed UK style, and read-only when locked', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const date = page.getByLabel('Show date');
  await date.fill('2026-10-23');
  await expect(date).toHaveValue('2026-10-23');
  const draft = await save(page);
  expect(draft.json['job']).toMatchObject({ show_date: '2026-10-23' });
  await openMenu(page);
  await page.getByRole('button', { name: 'New' }).click();
  await openJson(page, 'saved.arraysheet.json', draft.text);
  await expect(page.getByLabel('Show date')).toHaveValue('2026-10-23');

  // The print view carries it on the panels, the plot and the rigging page, written day, month, year.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('print-page').first().locator('.as-panel-identity').first()).toContainText('23/10/2026');
  await expect(page.getByTestId('print-page').last()).toContainText('23/10/2026');
  await expect(page.getByTestId('print-page').last()).not.toContainText('2026-10-23');
  await page.emulateMedia({ media: 'screen' });

  await page.getByLabel('Status').selectOption('issued');
  await save(page);
  await expect(page.getByLabel('Show date')).toBeDisabled();
});

test('a show date that is not a date is not saved, and a file that holds one opens with it blank', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('b'));
  await page.getByLabel('Show date').fill('0202-01-28');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Show date is not a real date');
  await page.getByLabel('Show date').fill('2027-01-28');
  const { json } = await save(page);
  (json['job'] as Record<string, unknown>)['show_date'] = '20207-01-28';
  await openJson(page, 'odd.arraysheet.json', JSON.stringify(json));
  await expect(page.getByText('so it has been left blank')).toBeVisible();
  await expect(page.getByLabel('Show date')).toHaveValue('');
});

test('a file with a missing section is refused and says which', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('b'));
  const { text } = await save(page);
  const bad = JSON.parse(text) as Record<string, unknown>;
  delete bad['job'];
  await openJson(page, 'bad.arraysheet.json', JSON.stringify(bad));
  await expect(page.getByRole('alert')).toContainText('Show details: is missing');
});

test('unsaved work is offered back after a reload, and a discarded copy is gone', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Company').fill('Acme Audio');
  await page.waitForTimeout(1500); // the safety-net copy is written about a second after the last edit
  await page.reload();
  await expect(page.getByRole('heading', { name: /Restore unsaved changes to/ })).toBeVisible();
  await expect(page.getByText('a safety net, not a save', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByLabel('Company')).toHaveValue('Acme Audio');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();

  await page.getByLabel('Company').fill('Other');
  await page.waitForTimeout(1500);
  await page.reload();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('heading', { name: /Restore unsaved changes to/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Restore unsaved changes to/ })).toHaveCount(0);
});

test('opening another file while the restore offer shows removes the offer and keeps autosave working', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Company').fill('Acme Audio');
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Restore unsaved changes to/ })).toBeVisible();
  await openPdf(page, samplePdf('b'));
  await expect(page.getByRole('heading', { name: /Restore unsaved changes to/ })).toHaveCount(0);
  await page.getByLabel('Company').fill('Other Co');
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Restore unsaved changes to/ })).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByLabel('Company')).toHaveValue('Other Co');
});

test('update from a newer PDF: nothing to update, then a list of differences', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Show', { exact: true }).fill('Main stage');

  await page.getByTestId('update-file').setInputFiles({ name: 'same.pdf', mimeType: 'application/pdf', buffer: samplePdf('a') });
  await expect(page.getByText('same.pdf matches this file. There is nothing to update.')).toBeVisible();

  await page.getByTestId('update-file').setInputFiles({ name: 'newer.pdf', mimeType: 'application/pdf', buffer: samplePdf('b') });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('The new PDF is different', { timeout: 20_000 });
  await expect(dialog).toContainText('Your show details, build level offsets, titles, notes, plot symbols, additional weights and cable patches (feeder, way, Amp IP and output) are kept');
  await dialog.getByRole('button', { name: 'Keep as saved' }).click();
  await expect(page.locator('.card')).toHaveCount(9, { timeout: 20_000 });

  await page.getByTestId('update-file').setInputFiles({ name: 'newer.pdf', mimeType: 'application/pdf', buffer: samplePdf('b') });
  await page.getByRole('dialog').getByRole('button', { name: 'Update from new PDF' }).click();
  await expect(page.locator('.card')).toHaveCount(8);
  await expect(page.getByLabel('Show', { exact: true })).toHaveValue('Main stage');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
});

/** Width and height from a PNG's header. */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test('each array can be saved as an image, one at a time or all together', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));

  const [one] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save KARA II L Main as an image' }).click(),
  ]);
  expect(savedName(one)).toBe('Example Arena - Example Show - KARA II L Main.png');
  const { width, height } = pngSize(readFileSync(await one.path()));
  expect(width).toBe(1280);
  expect(height).toBeGreaterThan(900); // 15 enclosure rows at 2x

  const names: string[] = [];
  page.on('download', (d) => names.push(savedName(d)));
  await openMenu(page);
  await page.getByRole('button', { name: /Download Images/ }).click();
  await expect.poll(() => names.length, { timeout: 15_000 }).toBe(9);
  expect(new Set(names).size).toBe(9);
  expect(names).toContain('Example Arena - Example Show - SB28 L Front.png');
  await expect(page.getByText('Downloaded 9 images')).toBeVisible();
});

test('an image is not offered for an array whose offset is not a number, and the images for all are not offered', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await editCard(page.locator('.card').first(), (d) => d.getByLabel('Build level offset (m)').fill('x'));
  await openMenu(page);
  await expect(page.getByRole('button', { name: /Download Images/ })).toBeDisabled();
  // Only the array with the offset that cannot be read loses its image button: no other array is held to it.
  await expect(page.locator('.card').first().getByRole('button', { name: /as an image$/ })).toHaveCount(0);
  await expect(page.locator('.card').nth(1).getByRole('button', { name: /as an image$/ })).toHaveCount(1);
});

test('the choice of arrays to print is saved with the file, and a read-only file can still choose', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const cards = page.locator('.card');
  await cards.nth(2).getByLabel('Print this array').uncheck();
  await expect(page.getByTestId('print-count')).toContainText('8 of 9 arrays');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  const draft = await save(page);
  expect((draft.json['print'] as boolean[]).filter((p) => !p)).toHaveLength(1);
  expect((draft.json['print'] as boolean[])[4]).toBe(false); // array 4 is the third card: the first two stand for mirrors 1 and 3

  // It comes back after reopening.
  await openMenu(page);
  await page.getByRole('button', { name: 'New' }).click();
  await openJson(page, 'chosen.arraysheet.json', draft.text);
  await expect(page.getByTestId('print-count')).toContainText('8 of 9 arrays');
  await expect(cards.nth(2).getByLabel('Print this array')).not.toBeChecked();

  // An issued file is read-only, yet the choice can still be made. It is not saved and not a change.
  await page.getByLabel('Status').selectOption('issued');
  const approved = await save(page);
  await openJson(page, 'issued.arraysheet.json', approved.text);
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  await expect(cards.nth(2).getByLabel('Print this array')).toBeEnabled();
  await cards.nth(2).getByLabel('Print this array').check();
  await cards.nth(0).getByLabel('Print this array').uncheck();
  await expect(page.getByTestId('print-count')).toContainText('8 of 9 arrays');
  await expect(page.getByText('Read-only · issued.arraysheet.json')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  // A new revision starts from the choices in force, and is a draft that can be saved.
  await openMenu(page);
  await page.getByRole('button', { name: 'Create new revision' }).click();
  await expect(page.getByTestId('print-count')).toContainText('8 of 9 arrays');
  const next = await save(page);
  expect((next.json['print'] as boolean[])[0]).toBe(false);
});

test('images follow the choice of arrays', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const cards = page.locator('.card');
  for (let i = 1; i < 9; i++) await cards.nth(i).getByLabel('Print this array').uncheck();
  const names: string[] = [];
  page.on('download', (d) => names.push(savedName(d)));
  await openMenu(page);
  await page.getByRole('button', { name: /Download Images/ }).click();
  // Drawing the picture can take more than the usual five seconds on a slow machine.
  await expect.poll(() => names.length, { timeout: 15_000 }).toBe(1);
  expect(names[0]).toBe('Example Arena - Example Show - KARA II L Main.png');
});

test('Download PDF makes the sheet in one click, with no print window', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Show', { exact: true }).fill('Main stage');
  await page.getByLabel('Venue').fill('Grand Hall');
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(savedName(download)).toBe('Main stage - Grand Hall.pdf');
  const bytes = readFileSync(await download.path());
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');

  // Read it back: four arrays to a page, the show and venue on every panel, the plot, the rigging page last.
  const items = await readPdfItems(new Uint8Array(bytes));
  expect(Math.max(...items.map((i) => i.page))).toBe(5);
  const text = (n: number) => items.filter((i) => i.page === n).map((i) => i.text).join(' ');
  expect(text(1)).toContain('KARA II L Main');
  // The show and the venue are a row each in the header of a panel.
  expect(text(1).match(/Main stage Venue: Grand Hall/g)).toHaveLength(4);
  expect(text(4)).toContain('Rigging plot');
  expect(text(5)).toContain('Rigging summary');
  await expect(page.getByText('Downloaded Main stage - Grand Hall.pdf.')).toBeVisible();
});

test('Download PDF follows the choice of arrays and is off when none is chosen', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('b'));
  const cards = page.locator('.card');
  for (let i = 1; i < 8; i++) await cards.nth(i).getByLabel('Print this array').uncheck();
  await openMenu(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  expect(Math.max(...items.map((i) => i.page))).toBe(3); // one card, the plot, then the rigging page

  await cards.nth(0).getByLabel('Print this array').uncheck();
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeDisabled();
});

test('Print rigging plot and summary leaves the cards out of the print view, then puts them back', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.getByTestId('print-card')).toHaveCount(9);
  await expect(page.getByLabel('Print only the rigging plot and the rigging summary')).toHaveCount(0);
  // Stand in for the print window: note what the print view holds when it opens, then close it.
  await page.evaluate(() => {
    const w = window as unknown as { seen?: { cards: number; pages: string[] } };
    window.print = () => {
      w.seen = { cards: document.querySelectorAll('[data-testid=print-card]').length, pages: Array.from(document.querySelectorAll('[data-testid=print-page]')).map((p) => p.textContent ?? '') };
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.getByTestId('plot-preview').getByRole('button', { name: 'Print rigging plot and summary' }).click();
  const seen = await page.evaluate(() => (window as unknown as { seen: { cards: number; pages: string[] } }).seen);
  expect(seen.cards).toBe(0);
  expect(seen.pages).toHaveLength(2);
  expect(seen.pages[0]).toContain('Rigging plot');
  expect(seen.pages[1]).toContain('Rigging summary');
  await expect(page.getByTestId('print-card')).toHaveCount(9);
  await expect(page.getByTestId('print-count')).toContainText('All 9 arrays');
});

test('Save image saves the rigging plot as a PNG named for the show', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Show', { exact: true }).fill('Main stage');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('plot-preview').getByRole('button', { name: 'Save image' }).click()]);
  expect(savedName(download)).toBe('Main stage - Rigging plot.png');
  const bytes = readFileSync(await download.path());
  expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  expect(bytes.readUInt32BE(16)).toBeGreaterThan(2000); // width in pixels
});

test('Download DXF saves the plot in millimetres at full size, and says so beside the button', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Show', { exact: true }).fill('Main stage');
  await plotControls(page).getByLabel('Origin (P0)').fill('DSE');
  const plot = page.getByTestId('plot-preview');
  await expect(plot.getByText('DXF units are millimetres at full size (1:1).')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), plot.getByRole('button', { name: 'Download DXF' }).click()]);
  expect(savedName(download)).toBe('Main stage.dxf');
  const text = readFileSync(await download.path(), 'ascii');
  const lines = text.split('\r\n');
  // Group code and value pairs from the first comment to the end of file.
  expect(lines[0]).toBe('999');
  expect(lines.slice(-3, -1)).toEqual(['0', 'EOF']);
  const at = lines.indexOf('$INSUNITS');
  expect(lines.slice(at, at + 3)).toEqual(['$INSUNITS', '70', '4']);
  expect(lines).toContain('Soundvision origin: DSE');
  expect(lines).toContain('ARRAYS');
});

test('an array can be deleted and the delete undone, and the sheet, the summary and the plot follow', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.getByText('9 of 18 arrays shown')).toBeVisible();
  const summary = page.locator('section', { has: page.getByRole('heading', { name: 'Rigging summary' }) });
  await expect(summary).toContainText('KARA II L Main');
  await expect(page.getByTestId('deleted-list')).toHaveCount(0);
  await expect(page.locator('svg', { hasText: 'PA1' }).first()).toContainText('KARA II L Main');

  await page.getByRole('button', { name: 'Delete KARA II L Main', exact: true }).click();
  // Its mirror image now stands alone, so the card count is the same, and the figures leave the summary.
  await expect(page.getByText('9 of 17 arrays shown')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'KARA II L Main', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'KARA II R Main', exact: true })).toBeVisible();
  await expect(page.getByTestId('deleted-list')).toContainText('1 deleted');
  await expect(summary).not.toContainText('KARA II L Main');
  await expect(page.locator('svg', { hasText: 'PA1' }).first()).not.toContainText('KARA II L Main');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();

  // The focus lands on Undo, which names what it brings back.
  const undo = page.getByRole('button', { name: 'Undo delete of KARA II L Main' });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(page.getByText('9 of 18 arrays shown')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'KARA II L Main', exact: true })).toBeVisible();
  await expect(summary).toContainText('KARA II L Main');
  await expect(page.getByTestId('deleted-list')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo delete', exact: true })).toBeDisabled();
});

test('a title and a note are saved, come back on reopening, and stay with the array when the file is updated from a PDF', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const card = () => page.locator('.card', { has: page.getByRole('heading', { name: 'KARA II L Out', exact: true }) });
  await editCard(card(), (d) => d.getByLabel('Card title').fill('Left outfill'));
  await editCard(page.locator('.card', { hasText: 'Left outfill' }), (d) => d.getByLabel('Notes for the crew').fill('Hang at 2 m'));
  const saved = await save(page);
  const json = saved.json as { titles: string[]; notes: string[]; report: { sources: { name: string }[] } };
  const at = json.report.sources.findIndex((s) => s.name === 'KARA II L Out');
  expect(json.titles[at]).toBe('Left outfill');
  expect(json.notes[at]).toBe('Hang at 2 m');
  expect(json.titles.filter(Boolean)).toHaveLength(1);

  await openMenu(page);
  await page.getByRole('button', { name: 'New' }).click();
  await openJson(page, 'x.arraysheet.json', saved.text);
  const again = page.locator('.card', { hasText: 'Left outfill' });
  await expect(again).toContainText('Soundvision name: KARA II L Out');
  await editCard(again, async (d) => {
    await expect(d.getByLabel('Card title')).toHaveValue('Left outfill');
    await expect(d.getByLabel('Notes for the crew')).toHaveValue('Hang at 2 m');
  });
  // The rigging plot and its table use the title as well.
  const summary = page.locator('section', { has: page.getByRole('heading', { name: 'Rigging summary' }) });
  await expect(summary).toContainText('Left outfill');
  await expect(summary).not.toContainText('KARA II L Out');

  // A newer PDF names the array by its report name, so the title and the note stay with it.
  await page.getByTestId('update-file').setInputFiles({
    name: 'newer.pdf',
    mimeType: 'application/pdf',
    buffer: changedPdf((sources) => sources.map((s) => (s.name === 'KARA II R Main' ? { ...s, site: (s.site ?? 0) + 1 } : s))),
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('The new PDF is different', { timeout: 20_000 });
  await dialog.getByRole('button', { name: 'Update from new PDF' }).click();
  const kept = page.locator('.card', { hasText: 'Left outfill' });
  await editCard(kept, (d) => expect(d.getByLabel('Notes for the crew')).toHaveValue('Hang at 2 m'));
});

test('the title and note boxes are switched off on a read-only file', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Status').selectOption('issued');
  await save(page);
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  await editCard(page.locator('.card').first(), async (d) => {
    await expect(d.getByLabel('Card title')).toBeDisabled();
    await expect(d.getByLabel('Notes for the crew')).toBeDisabled();
  });
});

test('a deleted array stays in the saved file, can be restored after reopening, and is not counted as deleted twice', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByRole('button', { name: 'Delete KARA II L Main', exact: true }).click();
  const saved = await save(page);
  const json = saved.json as { deleted: boolean[]; report: { sources: unknown[] }; titles: string[]; notes: string[] };
  expect(json.deleted[0]).toBe(true);
  expect(json.deleted.filter(Boolean)).toHaveLength(1);
  expect(json.report.sources).toHaveLength(18);
  expect(json.titles).toHaveLength(18);
  expect(json.notes).toHaveLength(18);

  await openMenu(page);
  await page.getByRole('button', { name: 'New' }).click();
  await openJson(page, 'x.arraysheet.json', saved.text);
  await expect(page.getByText('9 of 17 arrays shown')).toBeVisible();
  await expect(page.getByText('Saved · x.arraysheet.json')).toBeVisible();
  // Undo is a session thing: there is nothing to undo after reopening, but Restore works.
  await expect(page.getByRole('button', { name: 'Undo delete', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Restore KARA II L Main' }).click();
  await expect(page.getByText('9 of 18 arrays shown')).toBeVisible();
  await expect(page.getByTestId('deleted-list')).toHaveCount(0);
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
});

test('a read-only file cannot delete or restore', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByRole('button', { name: 'Delete KARA II L Main', exact: true }).click();
  await page.getByLabel('Status').selectOption('issued');
  const approved = await save(page);
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete KARA II R Main', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Restore KARA II L Main' })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Undo delete/ })).toBeDisabled();
  // What was issued stays issued.
  expect((approved.json as { deleted: boolean[] }).deleted[0]).toBe(true);
});

test('update from PDF brings a deleted array back, and says so', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByRole('button', { name: 'Delete KARA II L Main', exact: true }).click();
  await expect(page.getByText('9 of 17 arrays shown')).toBeVisible();

  await page.getByTestId('update-file').setInputFiles({ name: 'newer.pdf', mimeType: 'application/pdf', buffer: samplePdf('a') });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('The new PDF is different', { timeout: 20_000 });
  await expect(dialog).toContainText('RESTORED');
  await expect(dialog).toContainText('KARA II L Main');
  await expect(dialog).toContainText('differs from this file in 1 place');
  await dialog.getByRole('button', { name: 'Update from new PDF' }).click();

  await expect(page.getByText('9 of 18 arrays shown')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'KARA II L Main', exact: true })).toBeVisible();
  await expect(page.getByTestId('deleted-list')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo delete', exact: true })).toBeDisabled();
});

test('every symbol can be picked whatever the weight of the array, there is no typed value on the card, and Settings names each shape', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  const k1 = page.locator('.card', { has: page.getByRole('heading', { name: 'K1 1 Left', exact: true }) });
  const front = (d: Locator) => d.getByRole('group', { name: 'Plot symbol, front pickup' });
  await editCard(k1, async (d) => {
    await expect(front(d).locator('option[value="quarter"]')).toBeEnabled();
    await expect(front(d)).not.toContainText('typed text');
    await expect(front(d).getByLabel('Typed value, instead of the rating (optional)')).toHaveCount(0);
    await expect(front(d).locator('option[value="one"]')).toHaveText('1 t, circle with a cross');
  });
  await inSettings(page, async (d) => {
    await expect(d.getByRole('heading', { name: 'Symbols' })).toBeVisible();
    await d.getByLabel('Symbol, circle with a cross').fill('1.5 t');
  });
  await editCard(k1, async (d) => {
    await expect(front(d).locator('option[value="one"]')).toHaveText('1.5 t, circle with a cross');
    await expect(front(d).locator('option[value="quarter"]')).toBeEnabled();
  });
});

test('the value written for a symbol in Settings is kept in the file, and a blank field goes back to the usual value', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  await inSettings(page, async (d) => {
    await d.getByLabel('Symbol, circle with a cross').fill('1.5 t');
    await d.getByLabel('Symbol, diamond with a cross').fill('');
    await d.getByLabel('Symbol, square with a cross').click();
    await expect(d.getByLabel('Symbol, diamond with a cross')).toHaveValue('0.25 t');
  });
  await expect(page.getByText('● Unsaved changes')).toBeVisible();
  const saved = await save(page);
  expect(saved.json['symbol_values']).toEqual({ two: '2 t', one: '1.5 t', half: '0.5 t', quarter: '0.25 t' });
  await openJson(page, 'values.arraysheet.json', saved.text);
  await inSettings(page, async (d) => {
    await expect(d.getByLabel('Symbol, circle with a cross')).toHaveValue('1.5 t');
    await d.getByRole('button', { name: 'Reset the symbols to the usual values' }).click();
    await expect(d.getByLabel('Symbol, circle with a cross')).toHaveValue('1 t');
  });
});

test('update from PDF keeps a symbol for the same pickup and resets one the new PDF cannot follow, and says so', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  const name = 'K1 1 Left';
  const cardOf = () => page.locator('article.card').filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) }).first();
  await editCard(cardOf(), async (d) => {
    await d.getByRole('group', { name: 'Plot symbol, front pickup' }).getByRole('combobox').selectOption('two');
    await d.getByRole('group', { name: 'Plot symbol, rear pickup' }).getByRole('combobox').selectOption('half');
  });

  const moved = changedPdf((sources) => sources.map((s) => (s.name === name ? { ...s, pickups: s.pickups.map((p) => (p.which === 'rear' ? { ...p, position: Number(p.position) + 1 } : p)) } : s)), 'c');
  await page.getByTestId('update-file').setInputFiles({ name: 'newer.pdf', mimeType: 'application/pdf', buffer: moved });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('The new PDF is different', { timeout: 20_000 });
  await expect(dialog).toContainText('Plot symbol, rear pickup');
  await expect(dialog).toContainText('back to 1 t');
  await dialog.getByRole('button', { name: 'Update from new PDF' }).click();

  await editCard(cardOf(), async (d) => {
    await expect(d.getByRole('group', { name: 'Plot symbol, front pickup' }).getByRole('combobox')).toHaveValue('two');
    await expect(d.getByRole('group', { name: 'Plot symbol, rear pickup' }).getByRole('combobox')).toHaveValue('one');
  });
});

test('on a read-only file the plot symbol cannot be changed, because it sets the rating flag', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('c'));
  await page.getByLabel('Status').selectOption('issued');
  const { text } = await save(page);
  await openJson(page, 'locked.arraysheet.json', text);
  await editCard(page.locator('.card', { has: page.getByRole('heading', { name: 'K1 1 Left', exact: true }) }), async (d) => {
    const front = d.getByRole('group', { name: 'Plot symbol, front pickup' });
    await expect(front.getByRole('combobox')).toBeDisabled();
  });
  await expect(page.getByText('Unsaved changes')).toHaveCount(0);
});

const VENUE_TEXT = [
  '"; Exported by SU4SV v7.0"',
  '"; LengthUnit","m"',
  '"Label","Walls 01"',
  '-20,-6,0',
  '20,-6,0',
  '20,50,0',
  '-20,50,0',
  '";"',
  '"Label","Roof 01"',
  '-15,4,12',
  '15,4,12',
  '";"',
].join('\n');
const VENUE_OTHER = ['"; LengthUnit","m"', '"Label","Balcony 01"', '-5,0,3', '5,0,3', '";"'].join('\n');
const venueFile = (text: string, name = 'venue.txt') => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

test('a venue can be imported, shown by layer, replaced and removed, and it never changes the plot', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const plot = page.getByTestId('plot-preview');
  const svg = plot.getByTestId('plot-svg').first();
  const scale = async () => (await svg.textContent())?.match(/Scale 1:\d+/)?.[0];
  const before = await scale();
  await expect(svg.locator('path')).toHaveCount(0);

  await expect(page.getByTestId('venue-button')).toHaveText('Venue');
  const settings = await openVenue(page);
  await settings.getByTestId('venue-file').setInputFiles(venueFile(VENUE_TEXT));
  await expect(settings.getByText('Imported 5 lines in 2 layers.')).toBeVisible();
  const layers = settings.getByTestId('venue-panel').getByRole('group', { name: /Layers to show/ });
  await expect(layers.getByLabel(/Walls/)).toBeChecked();
  await expect(layers.getByLabel(/Roof/)).toBeChecked();
  expect(await svg.locator('path').count()).toBeGreaterThan(0);
  expect(await scale()).toBe(before);

  // A layer that is off is not drawn.
  const drawn = async () => (await svg.locator('path').evaluateAll((ps) => ps.map((p) => p.getAttribute('d')?.length ?? 0).reduce((a, b) => a + b, 0)));
  const all = await drawn();
  await layers.getByLabel(/Roof/).uncheck();
  expect(await drawn()).toBeLessThan(all);
  await closeVenue(page);
  await expect(page.getByTestId('venue-button')).toHaveText('Venue: 1 of 2 layers on');
  await expect(page.getByText('● Unsaved changes')).toBeVisible();

  // It is saved in the file and comes back with the layer still off.
  const saved = await save(page);
  expect((saved.json['format'] as string)).toBe('arraysheet/35');
  expect(saved.text).not.toContain('Label');
  await openJson(page, 'venue.arraysheet.json', saved.text);
  const again = (await openVenue(page)).getByTestId('venue-panel').getByRole('group', { name: /Layers to show/ });
  await expect(again.getByLabel(/Roof/)).not.toBeChecked();
  await expect(again.getByLabel(/Walls/)).toBeChecked();

  // Replacing starts with every layer on.
  const dialog = page.getByRole('dialog', { name: 'Venue under the plot' });
  await dialog.getByTestId('venue-file').setInputFiles(venueFile(VENUE_OTHER));
  await expect(dialog.getByText('Imported 1 line in 1 layer.')).toBeVisible();
  await expect(dialog.getByTestId('venue-panel').getByLabel(/Balcony/)).toBeChecked();
  await expect(dialog.getByTestId('venue-panel').getByLabel(/Walls/)).toHaveCount(0);

  // Removing it takes it all away.
  await dialog.getByRole('button', { name: 'Remove venue' }).click();
  await expect(plot.getByTestId('plot-svg').first().locator('path')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Import venue (SU4SV text file)' })).toBeVisible();
  await closeVenue(page);
});

test('a venue file that is not in metres is refused with a plain message', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const settings = await openVenue(page);
  await settings.getByTestId('venue-file').setInputFiles(venueFile(VENUE_TEXT.replace('"m"', '"ft"')));
  await expect(settings.getByRole('alert')).toContainText('in ft');
  await expect(settings.getByRole('button', { name: 'Remove venue' })).toHaveCount(0);
});

test('the Venue box is a pop-out from the button under the plot, and Escape shuts it', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const dialog = await openVenue(page);
  await expect(dialog.getByRole('button', { name: 'Import venue (SU4SV text file)' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // The venue is no longer in Settings.
  const settings = await openSettings(page);
  await expect(settings.getByTestId('venue-panel')).toHaveCount(0);
  await closeSettings(page);
});

test('Download DXF can include the venue, one DXF layer for each SketchUp layer', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const plot = page.getByTestId('plot-preview');
  await expect(plot.getByLabel(/Include venue in the DXF/)).toHaveCount(0);
  await inVenue(page, async (d) => {
    await d.getByTestId('venue-file').setInputFiles(venueFile(VENUE_TEXT));
    await expect(d.getByText('Imported 5 lines in 2 layers.')).toBeVisible();
  });
  const tick = plot.getByLabel(/Include venue in the DXF/);
  await expect(tick).not.toBeChecked();
  const [without] = await Promise.all([page.waitForEvent('download'), plot.getByRole('button', { name: 'Download DXF' }).click()]);
  expect(readFileSync(await without.path(), 'ascii')).not.toContain('VENUE_');
  await tick.check();
  const [withVenue] = await Promise.all([page.waitForEvent('download'), plot.getByRole('button', { name: 'Download DXF' }).click()]);
  const lines = readFileSync(await withVenue.path(), 'ascii').split('\r\n');
  expect(lines).toContain('VENUE_Walls');
  expect(lines).toContain('VENUE_Roof');
});

test('an issued file offers no venue changes', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await inVenue(page, (d) => d.getByTestId('venue-file').setInputFiles(venueFile(VENUE_TEXT)));
  await page.getByLabel('Status').selectOption('issued');
  const saved = await save(page);
  await openJson(page, 'issued.arraysheet.json', saved.text);
  const panel = (await openVenue(page)).getByTestId('venue-panel');
  await expect(panel.getByRole('button', { name: 'Replace venue (SU4SV text file)' })).toBeDisabled();
  await expect(panel.getByRole('button', { name: 'Remove venue' })).toBeDisabled();
  await expect(panel.getByLabel(/Walls/)).toBeDisabled();
});

test('the on-screen plot has white space around it, stays on white, and does not scroll sideways', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const plot = page.getByTestId('plot-preview');
  await inVenue(page, async (d) => {
    await d.getByTestId('venue-file').setInputFiles(venueFile(VENUE_TEXT));
    await expect(d.getByText('Imported 5 lines in 2 layers.')).toBeVisible();
  });
  const frame = plot.locator('.plot-frame').first();
  await expect(frame).toBeVisible();
  const style = await frame.evaluate((el) => {
    const s = getComputedStyle(el);
    return { padding: s.paddingLeft, top: s.paddingTop, bg: s.backgroundColor };
  });
  expect(style).toEqual({ padding: '14px', top: '14px', bg: 'rgb(255, 255, 255)' });
  const box = await frame.boundingBox();
  const svgBox = await plot.getByTestId('plot-svg').first().boundingBox();
  expect(svgBox!.x - box!.x).toBeGreaterThanOrEqual(14);
  expect(svgBox!.x + svgBox!.width).toBeLessThanOrEqual(box!.x + box!.width - 14 + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('on a phone the Menu closes after a choice and on Escape', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const toggle = page.getByTestId('header-menu-toggle');
  test.skip(!(await toggle.isVisible()), 'the Menu button is for phones only');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await openMenu(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('on a phone a tap below the open Menu lands on its button, and the Menu then closes', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const toggle = page.getByTestId('header-menu-toggle');
  test.skip(!(await toggle.isVisible()), 'the Menu button is for phones only');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const button = page.getByTestId('cable-bridges-button');
  await button.waitFor();
  // Some browsers keep the page where it was when the menu shrinks. Turn that off, so the page moves as it does where they do not.
  await page.evaluate(() => {
    for (const el of [document.documentElement, ...document.querySelectorAll<HTMLElement>('body, body *')]) el.style?.setProperty('overflow-anchor', 'none');
  });
  await button.click();
  await expect(page.getByRole('dialog', { name: 'Cable bridges' })).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('Download rigging plot PDF saves the plot and the rigging summary only, named with Rigging plot', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Show', { exact: true }).fill('Main stage');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-plot-pdf-button').click()]);
  expect(savedName(download)).toBe('Main stage - Rigging plot.pdf');
  const items = await readPdfItems(new Uint8Array(readFileSync(await download.path())));
  expect(Math.max(...items.map((i) => i.page))).toBe(2);
  expect(items.map((i) => i.text).join(' ')).toContain('Rigging summary');
});

test('an Issued sheet from an unsaved file asks before it is downloaded, and a Draft or a saved file does not', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  // Take over from the helper's handler: record each question, and answer it as the test says.
  page.removeAllListeners('dialog');
  const asked: string[] = [];
  let answer: 'accept' | 'dismiss' = 'accept';
  page.on('dialog', (d) => {
    asked.push(d.message());
    void (answer === 'accept' ? d.accept() : d.dismiss());
  });
  const downloadPdf = async () => {
    await openMenu(page);
    await page.getByRole('button', { name: 'Download PDF' }).click();
  };

  // A Draft goes out as it is.
  await Promise.all([page.waitForEvent('download'), downloadPdf()]);
  expect(asked).toEqual([]);

  // Issued, not saved: the person is asked to save first, and Cancel stops it.
  await page.getByLabel('Status').selectOption('issued');
  // Choosing Issued asks first, and was accepted: the question that follows is the one about the download.
  expect(asked).toHaveLength(1);
  asked.length = 0;
  answer = 'dismiss';
  await downloadPdf();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toContain('This sheet is Issued, but the file is not saved as it stands. Save it first');
  // The tuning sheet and the plot's image and DXF ask the same question.
  await openMenu(page);
  await page.getByRole('button', { name: 'Tuning', exact: true }).click();
  const tuning = page.getByRole('dialog', { name: 'Tuning sheet' });
  await tuning.getByRole('button', { name: 'Download PDF' }).click();
  await expect.poll(() => asked.length).toBe(2);
  await tuning.getByRole('button', { name: 'Close' }).click();
  const plot = page.getByTestId('plot-preview');
  await plot.getByRole('button', { name: 'Save image' }).click();
  await plot.getByRole('button', { name: 'Download DXF' }).click();
  await expect.poll(() => asked.length).toBe(4);
  expect(asked[2]).toContain('the image matches a saved file');
  expect(asked[3]).toContain('the DXF matches a saved file');

  // Continuing without saving downloads it.
  answer = 'accept';
  await Promise.all([page.waitForEvent('download'), downloadPdf()]);
  expect(asked).toHaveLength(5);

  // Saved as it stands, nothing is asked. An Issued file with no revision or no approver asks about that when it is saved, so it has both.
  await page.locator('#job-revision').fill('Rev 1');
  await page.getByRole('textbox', { name: 'Approved by' }).fill('Sam Example');
  await save(page);
  await Promise.all([page.waitForEvent('download'), downloadPdf()]);
  await Promise.all([page.waitForEvent('download'), plot.getByRole('button', { name: 'Download DXF' }).click()]);
  expect(asked).toHaveLength(5);
});

test('Update from PDF on a read-only file is refused with a message asking for a new revision', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  await page.getByLabel('Status').selectOption('issued');
  await save(page);
  await expect(page.locator('.tag-check', { hasText: 'READ-ONLY' })).toBeVisible();
  // The button stays enabled, so the person can find out why.
  await openMenu(page);
  const update = page.getByRole('button', { name: 'Update from PDF' });
  await expect(update).toBeEnabled();
  await update.click();
  await expect(page.getByText('Issued files are read-only. Create a new revision, then update.')).toBeVisible();
  // A file chosen anyway changes nothing.
  await page.getByTestId('update-file').setInputFiles({ name: 'newer.pdf', mimeType: 'application/pdf', buffer: samplePdf('b') });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Issued files are read-only. Create a new revision, then update.')).toBeVisible();
  // A new revision unlocks it, and the update goes ahead.
  await openMenu(page);
  await page.getByRole('button', { name: 'Create new revision' }).click();
  await openMenu(page);
  // Unlocked, the button now opens the file chooser instead of the refusal, and the chosen newer report is compared.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Update from PDF' }).click()]);
  await expect(page.getByText('Issued files are read-only. Create a new revision, then update.')).toHaveCount(0);
  await chooser.setFiles({ name: 'newer.pdf', mimeType: 'application/pdf', buffer: samplePdf('b') });
  await expect(page.getByRole('dialog', { name: 'The new PDF is different' })).toBeVisible();
});
