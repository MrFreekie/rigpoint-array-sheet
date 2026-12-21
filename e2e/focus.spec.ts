// Where the keyboard focus goes when a pop-out or the phone menu closes, so a person using the keyboard or a screen reader is not dropped at the top of the page.

import { expect, test } from '@playwright/test';
import { openMenu, openPdf, samplePdf, start } from './helpers';

test('closing the Edit pop-out of a card puts the focus back on its pencil button', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'KARA II L Main', exact: true }) });
  const pencil = card.getByRole('button', { name: /^Edit / });
  await pencil.focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('article.card dialog[open]');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(pencil).toBeFocused();
});

test('Escape closes the Edit pop-out and the focus goes back to the pencil', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'KARA II L Main', exact: true }) });
  const pencil = card.getByRole('button', { name: /^Edit / });
  await pencil.click();
  await expect(page.locator('article.card dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('article.card dialog[open]')).toHaveCount(0);
  await expect(pencil).toBeFocused();
});

test('the phone menu closes when you touch outside it, and Escape puts the focus back on the Menu button', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await start(page);
  await openPdf(page, samplePdf('a'));
  await openMenu(page);
  const download = page.getByRole('button', { name: 'Download PDF' });
  await expect(download).toBeVisible();
  await page.mouse.click(10, 400);
  await expect(download).toBeHidden();
  await openMenu(page);
  await expect(download).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(download).toBeHidden();
  await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused();
});
