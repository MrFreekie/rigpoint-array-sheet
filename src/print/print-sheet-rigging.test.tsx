// The rigging summary of the print view against the PDF's: a name is cut at the same size in both.

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { riggingRows } from '../engine/sheet';
import { withSymbolValue, withTitle } from '../files/doc';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { ratingOfFor, sheetModel } from '../ui/sheet-model';
import { estimateWidth } from './array-image';
import { clipRiggingCell, layoutRiggingPage, RIGGING_PICKUP_ARRAY_COLUMN, RIGGING_PICKUP_WIDTHS_MM } from './pdf-layout';
import { RATING_STANDING_SENTENCE, SUMMARY_RATING_SENTENCE, unreadableRatingSentence } from './small-print';
import { PrintSheet } from './PrintSheet';
import { qrMatrix } from './qr';

afterEach(() => vi.unstubAllGlobals());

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

  it('has the Rating column, OVER after the load of a pickup over its rating, and the sentence under the tables, as the PDF has', () => {
    const doc = newDoc(parseFixture('c'), 'c.pdf');
    const { model, table, foot } = printed(doc);
    const rows = riggingRows(model.sources, model.printedSources, undefined, undefined, undefined, ratingOfFor(doc, model));
    const over = rows.filter((r) => r.over);
    expect(over.length).toBeGreaterThan(0);
    expect(table).toContain('>Rating (symbol, Settings)</th>');
    expect(table.match(/<td class="n">1 t default<\/td>/g)).toHaveLength(rows.length);
    for (const r of over) expect(table).toContain(`<td class="n">${r.load} OVER (array ${r.arrayKg})</td>`);
    expect(table.match(/ OVER \(array [\d.]+\)<\/td>/g)).toHaveLength(over.length);
    expect(foot).toContain(SUMMARY_RATING_SENTENCE.replace(/'/g, '&#x27;'));
    expect(foot).toContain(RATING_STANDING_SENTENCE);
    const page = layoutRiggingPage({ rows, fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth);
    for (const r of over) expect(page.ops.some((o) => o.op === 'text' && o.text === `${r.load} OVER (array ${r.arrayKg})`)).toBe(true);
  });

  it('says that a symbol it cannot read gives no flag', () => {
    const doc = withSymbolValue(newDoc(parseFixture('c'), 'c.pdf'), 'one', 'SWL');
    const { table, foot } = printed(doc);
    expect(table).not.toMatch(/ OVER /);
    expect(table).toContain('<td class="n">SWL</td>');
    expect(foot).toContain(unreadableRatingSentence(['SWL']).replace(/"/g, '&quot;'));
    expect(foot).not.toContain('OVER beside a load');
  });
});
