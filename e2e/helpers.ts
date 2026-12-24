import { readFileSync } from 'node:fs';
import { expect, type Download, type Locator, type Page } from '@playwright/test';
import { parseSoundvision } from '../src/engine/parse';
import type { ArraySource, TextItem } from '../src/engine/types';
import { makePdf } from '../src/testing/make-pdf';
import { renderReport, type RenderedSource } from '../src/testing/render-report';

const items = (name: 'a' | 'b' | 'c' | 'e'): TextItem[] =>
  JSON.parse(readFileSync(new URL(`../fixtures/soundvision-${name}.items.json`, import.meta.url), 'utf8')) as TextItem[];

function pdfFromItems(all: readonly TextItem[]): Buffer {
  const pages: { x: number; y: number; text: string }[][] = [];
  for (const i of all) (pages[i.page - 1] ??= []).push({ x: i.x, y: i.y, text: i.text });
  return Buffer.from(makePdf(pages.map((p) => p ?? [])));
}

/** A real PDF made from the committed, anonymised text of a sample report. */
export const samplePdf = (name: 'a' | 'b' | 'c' | 'e'): Buffer => pdfFromItems(items(name));

/** A PDF of the report A arrays (or another sample's), changed by `change` before it is drawn. */
export function changedPdf(change: (sources: ArraySource[]) => ArraySource[], from: 'a' | 'b' | 'c' | 'e' = 'a'): Buffer {
  const { report } = parseSoundvision(items(from));
  return pdfFromItems(renderReport(report.document, change(structuredClone(report.sources)) as RenderedSource[]));
}

/**
 * Open the app with a clean slate. Confirmations and leave-page prompts are accepted.
 * By default the File System Access API is hidden, so Chromium uses layer 1 (file input and
 * download) like every other browser; pass fsAccess to keep it.
 */
export async function start(page: Page, opts: { fsAccess?: boolean } = {}) {
  page.on('dialog', (d) => void d.accept());
  if (!opts.fsAccess) {
    await page.addInitScript(() => {
      // Operations on the global object are own properties of window, not of Window.prototype.
      for (const o of [window, Window.prototype] as unknown as Record<string, unknown>[]) {
        delete o['showOpenFilePicker'];
        delete o['showSaveFilePicker'];
      }
    });
  }
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Open', exact: true }).first()).toBeVisible();
  // On a phone the header keeps Open and Save in view and the rest behind a Menu button: open it.
  const menu = page.getByTestId('header-menu-toggle');
  if (await menu.isVisible()) await menu.click();
}

/** Open the Settings dialog and return it. */
/** The row under the rigging plot: the Origin (P0) note, Print rigging plot and Download DXF. */
export const plotControls = (page: Page): Locator => page.getByTestId('plot-controls');

export async function openSettings(page: Page): Promise<Locator> {
  await openMenu(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  // The sections are folded: open them all, so a test can reach any field.
  await dialog.locator('details').evaluateAll((all) => all.forEach((d) => ((d as HTMLDetailsElement).open = true)));
  return dialog;
}

/** Close the Settings dialog with its Close button. */
export async function closeSettings(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Open Settings, run `fn` with the dialog, close it again. */
export async function inSettings<T>(page: Page, fn: (dialog: Locator) => Promise<T>): Promise<T> {
  const dialog = await openSettings(page);
  const result = await fn(dialog);
  await closeSettings(page);
  return result;
}

/** Open the pencil pop-out of one array card, run `fn` with the dialog, close it with Done. */
export async function editCard<T>(card: Locator, fn: (dialog: Locator) => Promise<T>): Promise<T> {
  await card.getByRole('button', { name: /^Edit / }).click();
  // Found on the page, not under the card: a new title changes what finds the card.
  const dialog = card.page().locator('article.card dialog[open]');
  await expect(dialog).toBeVisible();
  const result = await fn(dialog);
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  return result;
}

/** Open the Venue under the plot box from the button under the rigging plot, and return the dialog. */
export async function openVenue(page: Page): Promise<Locator> {
  await page.getByTestId('venue-button').click();
  const dialog = page.getByRole('dialog', { name: 'Venue under the plot' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Close the Venue box with its Close button. */
export async function closeVenue(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Venue under the plot' });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
}

/** Open the Venue box, run `fn` with the dialog, close it again. */
export async function inVenue<T>(page: Page, fn: (dialog: Locator) => Promise<T>): Promise<T> {
  const dialog = await openVenue(page);
  const result = await fn(dialog);
  await closeVenue(page);
  return result;
}

export async function openPdf(page: Page, pdf: Buffer, name = 'report.pdf') {
  await page.getByTestId('open-file').setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf });
}

export async function openJson(page: Page, name: string, text: string) {
  await page.getByTestId('open-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
}

export async function save(page: Page): Promise<{ download: Download; text: string; json: Record<string, unknown> }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save', exact: true }).click()]);
  const text = readFileSync(await download.path(), 'utf8');
  return { download, text, json: JSON.parse(text) as Record<string, unknown> };
}

/** The file name the browser saves under. WebKit on Linux replaces spaces with underscores in download names. */
export const savedName = (download: Download) => download.suggestedFilename().replace(/_/g, ' ');

/** On a phone, open the header Menu when it is shut (a choice in it closes it). Does nothing on a wider screen. */
export async function openMenu(page: Page): Promise<void> {
  const menu = page.getByTestId('header-menu-toggle');
  if ((await menu.isVisible()) && (await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
}
