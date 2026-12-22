// Copy to mirror: the button on a card with an exact mirror image, and the Settings tick that writes each change to the mirror.

import { expect, test, type Page } from '@playwright/test';
import { editCard, inSettings, openPdf, samplePdf, start } from './helpers';

const card = (page: Page, name: string) => page.getByRole('article', { name, exact: true });

/** The name of the first card with a mirror image, and the name of that image. */
async function pair(page: Page): Promise<[string, string]> {
  const first = page.getByRole('article').filter({ has: page.getByRole('button', { name: /to its mirror/ }) }).first();
  const label = await first.getByRole('button', { name: /to its mirror/ }).getAttribute('aria-label');
  const m = /^Copy (.+) to its mirror, (.+)$/.exec(label ?? '');
  return [m![1]!, m![2]!];
}

const showMirrors = (page: Page) => page.getByRole('button', { name: 'Show them' }).click();

test('Copy to mirror writes the feeder and the depth to the other array and says so', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const [from, to] = await pair(page);
  await card(page, from).getByLabel(/^Feeder, enclosure/).first().fill('F7');
  await editCard(card(page, from), async (dialog) => {
    await dialog.getByLabel(/max depth/).fill('0.6');
  });
  await card(page, from).getByRole('button', { name: /to its mirror/ }).click();
  await expect(page.getByText(`Copied ${from} to ${to}.`)).toBeVisible();
  await showMirrors(page);
  await expect(card(page, to).getByLabel(/^Feeder, enclosure/).first()).toHaveValue('F7');
  await editCard(card(page, to), async (dialog) => {
    await expect(dialog.getByLabel(/max depth/)).toHaveValue('0.6');
  });
});

test('with the Settings tick on, what is typed on a card is typed on its mirror too', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const [from, to] = await pair(page);
  await inSettings(page, async (s) => {
    await s.getByLabel('Copy changes to the mirror as I type').check();
  });
  await card(page, from).getByLabel(/^Way, enclosure/).first().fill('12');
  await showMirrors(page);
  await expect(card(page, to).getByLabel(/^Way, enclosure/).first()).toHaveValue('12');
  // It works from either side, and a cleared box clears the other.
  await card(page, to).getByLabel(/^Way, enclosure/).first().fill('');
  await expect(card(page, from).getByLabel(/^Way, enclosure/).first()).toHaveValue('');
});
