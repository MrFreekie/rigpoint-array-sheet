// The rigging summary of the print view against the PDF's: a name is cut at the same size in both.

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { riggingRows } from '../engine/sheet';
import { withSymbolValue, withTitle } from '../files/doc';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { ratingOfFor, sheetModel } from '../ui/sheet-model';
import { estimateWidth } from './array-image';
import { clipRiggingCell, layoutRiggingPage, OVER_RATING_COLOUR, RIGGING_PICKUP_ARRAY_COLUMN, RIGGING_PICKUP_WIDTHS_MM } from './pdf-layout';
import { unreadableRatingSentence } from './small-print';
import { PrintSheet } from './PrintSheet';
import { qrMatrix } from './qr';

afterEach(() => vi.unstubAllGlobals());

describe('the heading of the print view', () => {
  it('has the status, show, venue and date on a row, the Soundvision Z zero on the next, then the system engineer and company, as the PDF does', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const doc = newDoc(parseFixture('e'), 'e.pdf');
    doc.job = { ...doc.job, show: 'Main stage', venue: 'Grand Hall', showDate: '2026-10-23', zAxisZero: 'Arena Floor', engineer: 'Sam', company: 'Acme Audio' };
    doc.revision = 'Rev B';
    const html = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    const head = /<div class="as-rigging-head">[\s\S]*?<\/div>/.exec(html)?.[0] ?? '';
    expect([...head.matchAll(/<p class="as-rigging-sub">([^<]*)<\/p>/g)].map((m) => m[1])).toEqual([
      'Draft Rev B · Main stage · Venue: Grand Hall · 23/10/2026',
      'Soundvision Z zero: Arena Floor',
      'System engineer: Sam · Acme Audio',
    ]);
    doc.job = { ...doc.job, engineer: '', company: '', zAxisZero: '' };
    const bare = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    const bareHead = /<div class="as-rigging-head">[\s\S]*?<\/div>/.exec(bare)?.[0] ?? '';
    expect([...bareHead.matchAll(/<p class="as-rigging-sub">/g)]).toHaveLength(1);
  });
});

describe('the pickup table of the print view', () => {
  it('cuts an array name at the 7 pt the table prints at, as the PDF does', () => {
    // With no canvas the print view measures text by the same estimate the PDF test uses.
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const base = newDoc(parseFixture('e'), 'e.pdf');
    const index = base.result.report.sources.findIndex((s) => s.pickups.length > 0);
    const columnMm = RIGGING_PICKUP_WIDTHS_MM[RIGGING_PICKUP_ARRAY_COLUMN]!;
    // The longest name that fits the Array column at 7 pt.
    let name = 'Left main hang over the stage, upper row';
    while (clipRiggingCell(name, columnMm, false, estimateWidth, 7) !== name) name = name.slice(0, -1).trimEnd();
    // A name that fits the Array column at 7 pt but not at 8 pt.
    expect(clipRiggingCell(name, columnMm, false, estimateWidth, 7)).toBe(name);
    expect(clipRiggingCell(name, columnMm, false, estimateWidth, 8)).not.toBe(name);

    const doc = withTitle(base, index, name);
    const model = sheetModel(doc, false);
    const html = renderToStaticMarkup(<PrintSheet doc={doc} model={model} footer="" checks={0} />);
    const table = /<table class="as-table" data-testid="print-pickups">[\s\S]*?<\/table>/.exec(html)?.[0] ?? '';
    expect(table).toContain(`<td>${name}</td>`);

    const page = layoutRiggingPage({ rows: riggingRows(model.sources, model.printedSources), fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth);
    expect(page.ops.some((o) => o.op === 'text' && o.text === name)).toBe(true);
  });
});

describe('the rating in the pickup table of the print view', () => {
  const printed = (doc: ReturnType<typeof newDoc>) => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const model = sheetModel(doc, false);
    const html = renderToStaticMarkup(<PrintSheet doc={doc} model={model} footer="" checks={0} />);
    const table = /<table class="as-table" data-testid="print-pickups">[\s\S]*?<\/table>/.exec(html)?.[0] ?? '';
    const foot = /<div class="as-rigging-foot" data-testid="print-footnotes">[\s\S]*?<\/div>/.exec(html)?.[0] ?? '';
    return { model, table, foot };
  };

  it('has the Rating column, a red warning sign in the rating of a pickup over it, the load as it is, and no sentence about the sign, as the PDF has', () => {
    const doc = newDoc(parseFixture('c'), 'c.pdf');
    const { model, table, foot } = printed(doc);
    const rows = riggingRows(model.sources, model.printedSources, undefined, undefined, undefined, ratingOfFor(doc, model));
    const over = rows.filter((r) => r.over);
    expect(over.length).toBeGreaterThan(0);
    expect(table).toContain('>Rating (symbol, Settings)</th>');
    expect(table.match(/1 t<\/(td|span)>/g)).toHaveLength(rows.length);
    // The sign is the red span with its drawn triangle, one for each pickup over its rating, and the loads carry no word.
    expect(table.match(/<span class="rating-over"[^>]*><svg class="rating-sign"/g)).toHaveLength(over.length);
    expect(table).not.toContain('OVER');
    expect(table).not.toContain('(array');
    for (const r of rows) expect(table).toContain(`<td class="n">${r.load}</td>`);
    for (const gone of ['OVER beside', 'No flag does not mean', 'default after a rating means', 'Typed weights are not counted']) expect(foot).not.toContain(gone);
    const page = layoutRiggingPage({ rows, fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth);
    expect(page.ops.filter((o) => o.op === 'line' && o.color === OVER_RATING_COLOUR)).toHaveLength(over.length * 4);
  });

  it('says that a symbol it cannot read gives no flag', () => {
    const doc = withSymbolValue(newDoc(parseFixture('c'), 'c.pdf'), 'one', 'SWL');
    const { table, foot } = printed(doc);
    expect(table).not.toContain('rating-over');
    expect(table).toContain('<td class="n">SWL</td>');
    expect(foot).toContain(unreadableRatingSentence(['SWL']).replace(/"/g, '&quot;'));
  });
});
