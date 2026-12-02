// The rigging summary of the print view against the PDF's: a name is cut at the same size in both.

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { riggingRows } from '../engine/sheet';
import { withTitle } from '../files/doc';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth } from './array-image';
import { clipRiggingCell, layoutRiggingPage, RIGGING_PICKUP_ARRAY_COLUMN, RIGGING_PICKUP_WIDTHS_MM } from './pdf-layout';
import { PrintSheet } from './PrintSheet';
import { qrMatrix } from './qr';

afterEach(() => vi.unstubAllGlobals());

describe('the pickup table of the print view', () => {
  it('cuts an array name at the 7 pt the table prints at, as the PDF does', () => {
    // With no canvas the print view measures text by the same estimate the PDF test uses.
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const base = newDoc(parseFixture('e'), 'e.pdf');
    const index = base.result.report.sources.findIndex((s) => s.pickups.length > 0);
    const name = 'Left main hang over the stage, upper row';
    const columnMm = RIGGING_PICKUP_WIDTHS_MM[RIGGING_PICKUP_ARRAY_COLUMN]!;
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
