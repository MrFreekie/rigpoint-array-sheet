// The Share buttons, with the device's share sheet stood in for, and the venue Y offset.

import { expect, test, type Page } from '@playwright/test';
import { openJson, openMenu, openPdf, openVenue, samplePdf, save, start } from './helpers';

/** Record what would go to the share sheet. `refusals` shares are turned down first, as when the tap is too old. */
async function standIn(page: Page, refusals = 0) {
  await page.addInitScript((n) => {
    let left = n;
    const sent: string[] = [];
    Object.assign(window, { sent });
    Object.assign(navigator, {
      canShare: () => true,
      share: ({ files }: { files: File[] }) => {
        if (left-- > 0) return Promise.reject(new DOMException('too late', 'NotAllowedError'));
        sent.push(...files.map((f) => `${f.type} ${f.name} ${f.size > 1000}`));
        return Promise.resolve();
      },
    });
  }, refusals);
}

const sent = (page: Page) => page.evaluate(() => (window as unknown as { sent: string[] }).sent);

test('Share sends the PDF, or one card as an image', async ({ page }) => {
  await standIn(page);
  await start(page);
  await openPdf(page, samplePdf('a'));
  await openMenu(page);
  await page.getByRole('button', { name: 'Share PDF' }).click();
  await expect.poll(() => sent(page)).toHaveLength(1);
  expect((await sent(page))[0]).toMatch(/^application\/pdf .*\.pdf true$/);
  await page.getByRole('button', { name: /^Share .* as an image$/ }).first().click();
  await expect.poll(() => sent(page)).toHaveLength(2);
  expect((await sent(page))[1]).toMatch(/^image\/png .*\.png true$/);
});

test('when the browser wants another tap, the file waits behind a Share button', async ({ page }) => {
  await standIn(page, 1);
  await start(page);
  await openPdf(page, samplePdf('a'));
  await openMenu(page);
  await page.getByRole('button', { name: 'Share PDF' }).click();
  await expect(page.getByText(/is ready to share\.$/)).toBeVisible();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect.poll(() => sent(page)).toHaveLength(1);
  await expect(page.getByText(/is ready to share\.$/)).toHaveCount(0);
});

test('there is no Share button where the browser cannot share files', async ({ page }) => {
  await page.addInitScript(() => Object.assign(navigator, { canShare: () => false }));
  await start(page);
  await openPdf(page, samplePdf('a'));
  await expect(page.getByTestId('plot-preview')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Share/ })).toHaveCount(0);
});

test('the venue can be moved along Y, and the figure is saved', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const dialog = await openVenue(page);
  const venue = ['"; LengthUnit","m"', '"Label","Walls 01"', '-5,2,0', '5,2,0', '";"'].join('\n');
  await dialog.getByTestId('venue-file').setInputFiles({ name: 'venue.txt', mimeType: 'text/plain', buffer: Buffer.from(venue) });
  const line = page.getByTestId('plot-svg').first().locator('path').first();
  const at = async () => (await line.boundingBox())!;
  const before = await at();
  await dialog.getByLabel('Move venue along Y (m)').fill('3');
  const after = await at();
  // Towards the audience is up the plot. The preview lies on its side on the sheet, so check that it moved at all.
  expect(Math.abs(after.x - before.x) + Math.abs(after.y - before.y)).toBeGreaterThan(1);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  const saved = await save(page);
  expect((saved.json['underlay'] as { offset_y: string }).offset_y).toBe('3');
  await openJson(page, 'venue.arraysheet.json', saved.text);
  await expect((await openVenue(page)).getByLabel('Move venue along Y (m)')).toHaveValue('3');
});
