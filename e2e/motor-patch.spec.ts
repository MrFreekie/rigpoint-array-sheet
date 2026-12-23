import { expect, test } from '@playwright/test';
import { inSettings, openPdf, samplePdf, save, start } from './helpers';

test('the motor patch is off until ticked, then each pickup of the summary takes a feeder and way that is saved and printed', async ({ page }) => {
  await start(page);
  await openPdf(page, samplePdf('a'));
  const table = page.getByTestId('rigging-pickups');
  await expect(table.getByRole('columnheader', { name: 'Feeder' })).toHaveCount(0);
  await inSettings(page, async (s) => {
    await s.getByRole('checkbox', { name: 'Motor patching in the rigging summary' }).check();
  });
  await expect(table.getByRole('columnheader', { name: 'Feeder' })).toBeVisible();
  const feeder = table.getByRole('textbox', { name: /^Motor feeder,/ }).first();
  await feeder.fill('MC1');
  await table.getByRole('textbox', { name: /^Motor way,/ }).first().fill('3');
  await expect(feeder).toHaveValue('MC1');
  // The motor patch card lists the points by control channel, and saves as an image.
  await table.getByRole('textbox', { name: /^Motor channel,/ }).nth(1).fill('2');
  const card = page.getByTestId('motor-card').first();
  await expect(card.getByRole('row').nth(1)).toContainText('PA2');
  const image = page.waitForEvent('download');
  await card.getByRole('button', { name: /as an image$/ }).first().click();
  expect((await image).suggestedFilename()).toContain('Motor');
  const printed = page.getByTestId('print-pickups').first();
  await expect(printed.getByRole('columnheader', { name: 'Feeder', includeHidden: true })).toHaveCount(1);
  await expect(printed).toContainText('MC1');
  // The page stays as wide as the screen: a wide table scrolls inside its own box.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const saved = await save(page);
  expect(saved.json).toMatchObject({ format: 'arraysheet/35', job: { motor_show: true } });
  expect(JSON.stringify(saved.json['motor_patch'])).toContain('"feeder":"MC1","way":"3"');
});
