// The Amp IP and Output columns on the printed cards: content, widths, the PDF drawing steps, the print view, the PNG and the PDF text.
// They are notes only, so the rigging plot, the rigging summary, the DXF and the tuning sheet must not change.

import { PDFDocument, StandardFonts } from 'pdf-lib';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMP_COLUMNS, AMP_OUTPUTS, isNoteColumn } from '../engine/patch';
import { riggingRows } from '../engine/sheet';
import { readPdfItems } from '../files/pdf-items';
import { parseFixture } from '../testing/fixtures';
import { newDoc, withPatch, type Doc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, layoutCardImage, type DrawOp, type Measure } from './array-image';
import { AMP_PREFIX_PT, ampIpParts, CARD_TABLE_WIDTHS_MM, cardContent, cardTableWidthsMm, patchChip } from './card-content';
import { printFooter } from './footer';
import { CARD_W_MM, planPages } from './layout';
import { renderPdf } from './pdf-export';
import { layoutPocketCard, PT_PER_MM, ptToPx } from './pdf-layout';
import { PrintSheet } from './PrintSheet';
import { plotDxf } from './plot-dxf';
import { plotContent } from './plot-input';

afterEach(() => vi.unstubAllGlobals());

const ctx = { show: 'Main stage', venue: 'Grand Hall', status: 'issued' as const, revision: 'Rev B', zAxisZero: 'Arena floor' };
const FIXTURES = ['a', 'b', 'c', 'd', 'e'] as const;
/** A sheet with Show Amp IP and Output ticked in Settings. */
const docOf = (name: (typeof FIXTURES)[number]): Doc => {
  const doc = newDoc(parseFixture(name), `${name}.pdf`);
  return { ...doc, job: { ...doc.job, ampShow: true } };
};
const mm = (n: number) => n * PT_PER_MM;
const entryOf = (doc: Doc, name: string) => sheetModel(doc, true).entries.find((e) => e.column.name === name)!;
const text = (ops: DrawOp[]) => ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text');
const rects = (ops: DrawOp[]) => ops.filter((o): o is Extract<DrawOp, { op: 'rect' }> => o.op === 'rect');
const withPrefix = (doc: Doc, show = true, prefix = '192.168.'): Doc => ({ ...doc, job: { ...doc.job, ampIpPrefixShow: show, ampIpPrefix: prefix } });

/** Type an Amp IP and an Output on the first enclosure rows of the array at `index`. */
function typed(doc: Doc, index = 0, ip = '1.12', output = 'AB'): Doc {
  return withPatch(withPatch(doc, index, 0, 'ip', ip), index, 0, 'output', output);
}
/** Give every row of every array an Amp IP and an Output, cycling through the list. */
function everyRow(doc: Doc): Doc {
  let out = doc;
  doc.result.report.sources.forEach((s, i) =>
    s.cabinets.forEach((_, r) => {
      out = withPatch(withPatch(out, i, r, 'ip', `${(r % 254) + 1}.${(r % 9) + 20}`), i, r, 'output', AMP_OUTPUTS[r % AMP_OUTPUTS.length] as string);
    }),
  );
  return out;
}

async function helvetica(): Promise<Measure> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return (t, size, isBold) => (isBold ? bold : regular).widthOfTextAtSize(t, size);
}

describe('the Amp IP and Output columns of the card content', () => {
  it('are not there when Settings does not tick them, whatever is typed', () => {
    const off = typed(docOf('a'));
    const c = cardContent(entryOf({ ...off, job: { ...off.job, ampShow: false, ampIpPrefixShow: true } }, 'KARA II L Main'), ctx);
    expect(c.columns).toEqual(['#', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way']);
    expect(c.ampPrefix).toBe('');
  });

  it('are not there when nothing is typed, so the card is exactly as it was', () => {
    const c = cardContent(entryOf(docOf('a'), 'KARA II L Main'), ctx);
    expect(c.columns).toEqual(['#', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way']);
    expect(c.rows.every((r) => r.length === 6)).toBe(true);
    expect(c.widthsMm).toBe(CARD_TABLE_WIDTHS_MM);
    expect(c.ampPrefix).toBe('');
    expect(withPrefix(docOf('a'), true)).toBeDefined();
    expect(cardContent(entryOf(withPrefix(docOf('a')), 'KARA II L Main'), ctx).ampPrefix).toBe('');
  });

  it('are on every card of the sheet once any array has an Amp IP or an Output, with blank cells left empty', () => {
    for (const doc of [typed(docOf('a'), 0, '1.12', ''), typed(docOf('a'), 0, '', 'ABCD')]) {
      const main = cardContent(entryOf(doc, 'KARA II L Main'), ctx);
      expect(main.columns).toEqual(['#', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way', 'Amp IP', 'Output']);
      const other = cardContent(entryOf(doc, 'SB28 L Front'), ctx);
      expect(other.columns).toEqual(['#', 'Type', 'Feeder', 'Way', 'Amp IP', 'Output']);
      expect(other.rows.every((r) => r[4] === '' && r[5] === '')).toBe(true);
      expect(main.rows.every((r) => r.length === main.columns.length)).toBe(true);
    }
    const doc = typed(docOf('a'), 0, '1.12', 'AB');
    const rows = cardContent(entryOf(doc, 'KARA II L Main'), ctx).rows;
    expect(rows[0]?.slice(6)).toEqual(['1.12', 'AB']);
    expect(rows[1]?.slice(6)).toEqual(['', '']);
  });

  it('count only an Amp IP the sheet can use: a refused one is blank, and alone it adds no columns', () => {
    expect(cardContent(entryOf(withPatch(docOf('a'), 0, 0, 'ip', '300'), 'KARA II L Main'), ctx).columns).not.toContain('Amp IP');
    const mixed = withPatch(typed(docOf('a'), 0, '', 'A'), 0, 1, 'ip', '300');
    expect(cardContent(entryOf(mixed, 'KARA II L Main'), ctx).rows[1]?.slice(6)).toEqual(['', '']);
  });

  it('print what was typed, as typed: 007 stays 007, and 123.100 stays 123.100 (254.254 is the most)', () => {
    const doc = withPatch(withPatch(withPatch(docOf('a'), 0, 0, 'ip', '007'), 0, 1, 'ip', '123.100'), 0, 2, 'ip', '254.254');
    expect(cardContent(entryOf(doc, 'KARA II L Main'), ctx).rows.slice(0, 3).map((r) => r[6])).toEqual(['007', '123.100', '254.254']);
  });

  it('are not counted for an array that is deleted', () => {
    const gone = { ...typed(docOf('a'), 0), deleted: { 0: true } };
    expect(sheetModel(gone, true).entries.every((e) => !e.ampColumns)).toBe(true);
  });

  it('give a mirror card its own array rows only', () => {
    const doc = typed(docOf('a'), 0, '77', 'D');
    const mirrored = sheetModel(doc, false);
    const entry = mirrored.entries.find((e) => e.index === 0);
    expect(entry?.coversMirror).toBeDefined();
    expect(cardContent(entry!, ctx).rows[0]?.slice(6)).toEqual(['77', 'D']);
    // What is typed on the mirror image that no card shows is on no card, and does not switch the columns on.
    const rightHand = typed(docOf('a'), 1, '88', 'C');
    expect(cardContent(sheetModel(rightHand, false).entries.find((e) => e.index === 0)!, ctx).columns).not.toContain('Amp IP');
  });

  it('are note columns with no chip: a blank cell has no pencil box, and a digit has no colour', () => {
    for (const c of AMP_COLUMNS) {
      expect(isNoteColumn(c)).toBe(true);
      expect(patchChip(c, '')).toBeNull();
      expect(patchChip(c, '1')).toBeNull();
      expect(patchChip(c, 'AB')).toBeNull();
    }
    expect(patchChip('Feeder', '')).not.toBeNull();
  });
});

describe('the room for the columns', () => {
  it('leaves Type at least 35 mm in the widest table without them, and at least 16 mm with them', () => {
    const widest = ['Col #', 'Panflex', 'Angle', 'Feeder', 'Way'].reduce((n, c) => n + (CARD_TABLE_WIDTHS_MM[c] ?? 0), 0);
    expect(CARD_W_MM - widest).toBeGreaterThanOrEqual(35);
    expect(CARD_W_MM - widest - (CARD_TABLE_WIDTHS_MM['Amp IP'] ?? 0) - (CARD_TABLE_WIDTHS_MM['Output'] ?? 0)).toBeGreaterThanOrEqual(16);
  });

  it('keeps every heading, 254.254 and ABCD whole in their columns, and every sample type and A15 FOCUS in Type, in Helvetica', async () => {
    const measure = await helvetica();
    for (const title of AMP_COLUMNS) expect(measure(title, 7, true) + 4, title).toBeLessThanOrEqual(mm(CARD_TABLE_WIDTHS_MM[title] ?? 0));
    expect(measure('254.254', 7, false) + 4).toBeLessThanOrEqual(mm(CARD_TABLE_WIDTHS_MM['Amp IP'] ?? 0));
    expect(measure('007.007', 7, false) + 4).toBeLessThanOrEqual(mm(CARD_TABLE_WIDTHS_MM['Amp IP'] ?? 0));
    for (const o of AMP_OUTPUTS) expect(measure(o, 7, false) + 4, o).toBeLessThanOrEqual(mm(CARD_TABLE_WIDTHS_MM['Output'] ?? 0));
    const room = mm(CARD_W_MM - ['Col #', 'Panflex', 'Angle', 'Feeder', 'Way', 'Amp IP', 'Output'].reduce((n, c) => n + (CARD_TABLE_WIDTHS_MM[c] ?? 0), 0)) - 4;
    const types = new Set(FIXTURES.flatMap((f) => parseFixture(f).report.sources.flatMap((s) => s.cabinets.map((c) => c.type))));
    types.add('A15 FOCUS');
    const cut = [...types].filter((t) => measure(t, 7, false) > room);
    expect(cut, `types cut in the widest table: ${cut.join(', ')}`).toEqual([]);
  });

  it('leaves the table as wide as it is: the widths of the columns never pass the 93 mm of the card, with or without a prefix', () => {
    for (const doc of FIXTURES.map((f) => withPrefix(everyRow(docOf(f))))) {
      for (const e of sheetModel(doc, true).entries) {
        const c = cardContent(e, ctx);
        const sum = c.columns.reduce((n, col) => n + (col === 'Type' ? 0 : (c.widthsMm[col] ?? 0)), 0);
        expect(CARD_W_MM - sum, e.column.name).toBeGreaterThanOrEqual(16);
      }
    }
  });
});

describe('the pocket card in the PDF', () => {
  const sample = everyRow(docOf('a'));
  const card = (doc: Doc, name: string, measure: Measure = estimateWidth) => layoutPocketCard(cardContent(entryOf(doc, name), ctx), measure);

  it('draws the Amp IP and Output centred, in the cell after Way, with no chip and no box of their own', () => {
    const laid = card(typed(docOf('a')), 'KARA II L Main');
    const texts = text(laid.ops);
    for (const title of AMP_COLUMNS) expect(texts.find((o) => o.text === title && o.bold)?.align, title).toBe('center');
    const ip = texts.find((o) => o.text === '1.12');
    const out = texts.find((o) => o.text === 'AB');
    expect(ip?.align).toBe('center');
    expect(ip?.size).toBe(7);
    expect(ip?.bold).toBe(false);
    expect(out?.align).toBe('center');
    // Feeder and Way draw their empty pencil boxes only: two for each of the 15 rows, as before.
    const boxes = rects(laid.ops).filter((o) => o.fill !== null && o.fill !== '#e4e4e4' && o.w < mm(5));
    expect(boxes).toHaveLength(30);
    const xs = (t: string) => texts.find((o) => o.text === t && o.bold)?.x ?? 0;
    expect(xs('Way')).toBeLessThan(xs('Amp IP'));
    expect(xs('Amp IP')).toBeLessThan(xs('Output'));
  });

  it('shades the Amp IP and Output cells of a cart with the rest of the row, right across the table', () => {
    const doc = typed(docOf('a'));
    const content = cardContent(entryOf(doc, 'KARA II L Main'), ctx);
    expect(content.cartShade.some(Boolean)).toBe(true);
    const laid = layoutPocketCard(content, estimateWidth);
    const shades = rects(laid.ops).filter((o) => o.fill === '#ebebeb');
    expect(shades.length).toBeGreaterThan(0);
    for (const o of shades) expect(o.x + o.w).toBeCloseTo(mm(CARD_W_MM), 6);
  });

  it('keeps 254.254 and ABCD whole, and Type is cut only past its room', async () => {
    const measure = await helvetica();
    const doc = withPatch(withPatch(docOf('a'), 0, 0, 'ip', '254.254'), 0, 0, 'output', 'ABCD');
    const texts = text(card(doc, 'KARA II L Main', measure).ops);
    expect(texts.filter((o) => o.text === '254.254' || o.text === 'ABCD').map((o) => o.text).sort()).toEqual(['254.254', 'ABCD']);
    expect(texts.filter((o) => o.text.endsWith('…'))).toEqual([]);
    const wide = withPatch(docOf('a'), 0, 0, 'ip', '1');
    const widest = text(card(withPatch(wide, 0, 0, 'output', 'A'), 'KARA II L Main', measure).ops).filter((o) => o.text === 'KARA II' && o.size === 7);
    expect(widest).toHaveLength(15);
  });

  it('is exactly as tall with the columns, with entries or without, so the page plan cannot change: samples A to E', () => {
    const heights = (doc: Doc) => sheetModel(doc, false).entries.map((e) => layoutPocketCard(cardContent(e, ctx), estimateWidth).height);
    for (const f of FIXTURES) {
      const plain = docOf(f);
      expect(heights(everyRow(plain)), f).toEqual(heights(plain));
      expect(heights(withPrefix(everyRow(plain))), f).toEqual(heights(plain));
      const plan = (doc: Doc) =>
        planPages(
          sheetModel(doc, false)
            .entries.filter((e) => e.print)
            .map((e) => ({ item: e.index, heightPx: ptToPx(layoutPocketCard(cardContent(e, ctx), estimateWidth).height) })),
        ).map((p) => ({ kind: p.kind, cards: p.cards.map((c) => [c.item, c.scale]) }));
      expect(plan(everyRow(plain)), f).toEqual(plan(plain));
    }
    expect(sample).toBeDefined();
  });

  it('puts the Amp IP and Output after the Feeder and Way in the PDF text', async () => {
    const FOOTER = printFooter({ appVersion: '0.1.0', soundvisionVersion: '2026.3.1', fileName: null, defaultName: 'x.arraysheet.json', dirty: true, printedAt: new Date(2026, 9, 22, 9, 5), verb: 'Exported' });
    const doc = withPatch(withPatch(withPatch(typed(docOf('a'), 0, '1.12', 'AB'), 0, 0, 'feeder', 'MC1'), 0, 0, 'way', '4'), 0, 1, 'ip', '7');
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer: FOOTER, checks: 0 });
    const items = await readPdfItems(bytes.slice());
    const page1 = items.filter((i) => i.page === 1).map((i) => i.text);
    expect(page1.filter((t) => t === 'Amp IP')).toHaveLength(4);
    expect(page1.filter((t) => t === 'Output')).toHaveLength(4);
    const flat = page1.join('|');
    expect(flat).toMatch(/Feeder\|Way\|Amp IP\|Output/);
    expect(flat).toMatch(/KARA II\|70\|5\|MC1\|4\|1\.12\|AB\|/);
    expect(flat).toMatch(/KARA II\|70\|2\|7\|/);
  });
});

describe('the Amp IP prefix', () => {
  const prefixed = (doc: Doc) => withPrefix(doc, true, '192.168.');
  const narrow = 'SB28 L Front';

  it('is off unless ticked, and blank when the text is blank', () => {
    expect(cardContent(entryOf(typed(docOf('a')), narrow), ctx).ampPrefix).toBe('');
    expect(cardContent(entryOf(withPrefix(typed(docOf('a')), true, ''), narrow), ctx).ampPrefix).toBe('');
    expect(cardContent(entryOf(withPrefix(typed(docOf('a')), false), narrow), ctx).ampPrefix).toBe('');
    expect(cardContent(entryOf(prefixed(typed(docOf('a'))), narrow), ctx).ampPrefix).toBe('192.168.');
  });

  it('is drawn in smaller type before the typed value, on the same line, in every row that has an Amp IP and room', async () => {
    const measure = await helvetica();
    const doc = prefixed(withPatch(withPatch(docOf('a'), 0, 0, 'ip', '1.12'), 0, 1, 'ip', '254.254'));
    const index = sheetModel(doc, true).sources.findIndex((s) => s.name === narrow);
    const two = withPatch(withPatch(doc, index, 0, 'ip', '1.12'), index, 0, 'output', 'A');
    const content = cardContent(entryOf(two, narrow), ctx);
    expect(content.widthsMm['Amp IP']).toBeGreaterThan(CARD_TABLE_WIDTHS_MM['Amp IP'] ?? 0);
    const laid = layoutPocketCard(content, measure);
    const texts = text(laid.ops);
    const small = texts.find((o) => o.text === '192.168.');
    const value = texts.find((o) => o.text === '1.12');
    expect(small?.size).toBe(AMP_PREFIX_PT);
    expect(value?.size).toBe(7);
    expect(small!.x + measure('192.168.', AMP_PREFIX_PT, false)).toBeLessThanOrEqual(value!.x + 0.001);
    // The same baseline: the text of 5 pt starts lower by 0.8 em of the difference.
    expect(small!.y + 0.8 * AMP_PREFIX_PT).toBeCloseTo(value!.y + 0.8 * 7, 6);
    // Only the rows with an Amp IP carry the prefix.
    expect(texts.filter((o) => o.text === '192.168.')).toHaveLength(1);
  });

  it('is dropped before the typed value is cut, and the value stays whole in the widest table', async () => {
    const measure = await helvetica();
    const doc = prefixed(withPatch(docOf('a'), 0, 0, 'ip', '254.254'));
    const content = cardContent(entryOf(doc, 'KARA II L Main'), ctx);
    // Type keeps its 16 mm, so the column takes only what lies above that and the prefix is left off a row it does not fit.
    const type = CARD_W_MM - content.columns.reduce((n, c) => n + (c === 'Type' ? 0 : (content.widthsMm[c] ?? 0)), 0);
    expect(type).toBeGreaterThanOrEqual(16);
    const texts = text(layoutPocketCard(content, measure).ops);
    expect(texts.some((o) => o.text === '192.168.')).toBe(false);
    expect(texts.find((o) => o.text === '254.254')?.size).toBe(7);
    // The parts of a cell too narrow for both: the value alone.
    const parts = ampIpParts('254.254', '192.168.', 40, 7, measure);
    expect(parts.prefix).toBe('');
    expect(parts.value).toBe('254.254');
    expect(ampIpParts('1.12', '192.168.', 80, 7, measure).prefix).toBe('192.168.');
    expect(ampIpParts('', '192.168.', 80, 7, measure).prefix).toBe('');
  });

  it('never takes Type below 16 mm: a table with room widens Amp IP, a full table does not', () => {
    const widest = ['Col #', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way', 'Amp IP', 'Output'];
    expect(cardTableWidthsMm(widest, '192.168.')['Amp IP']).toBe(CARD_TABLE_WIDTHS_MM['Amp IP']);
    const columns = ['#', 'Type', 'Feeder', 'Way', 'Amp IP', 'Output'];
    const wide = cardTableWidthsMm(columns, '192.168.');
    expect(wide['Amp IP']).toBeGreaterThan(CARD_TABLE_WIDTHS_MM['Amp IP'] ?? 0);
    expect(cardTableWidthsMm(columns, '')).toBe(CARD_TABLE_WIDTHS_MM);
    for (const cols of [widest, columns, ['Col #', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way', 'Amp IP', 'Output']]) {
      const w = cardTableWidthsMm(cols, '0123456789abcdef');
      expect(CARD_W_MM - cols.reduce((n, c) => n + (c === 'Type' ? 0 : (w[c] ?? 0)), 0)).toBeGreaterThanOrEqual(16);
    }
  });

  it('is the same on the PNG, with the same baseline, and drawn in no more room than the column', async () => {
    const measure = await helvetica();
    const doc = prefixed(typed(docOf('a'), sheetModel(docOf('a'), true).sources.findIndex((s) => s.name === narrow), '1.12', 'AB'));
    const content = cardContent(entryOf(doc, narrow), ctx);
    const laid = layoutCardImage(content, { footer: '', draft: false }, measure);
    const texts = text(laid.ops);
    const small = texts.find((o) => o.text === '192.168.');
    const value = texts.find((o) => o.text === '1.12');
    expect(small?.size).toBe(AMP_PREFIX_PT * 2);
    expect(value?.size).toBe(14);
    expect(small!.x + measure('192.168.', small!.size, false)).toBeLessThanOrEqual(value!.x + 0.001);
  });

  it('is drawn in the print view before the value, in a smaller span, and only when it fits', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const index = sheetModel(docOf('a'), true).sources.findIndex((s) => s.name === narrow);
    const doc = prefixed(typed(docOf('a'), index, '1.12', 'AB'));
    const html = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    expect(html).toContain('<span class="pc-prefix">192.168.</span>1.12');
    const off = withPrefix(doc, false);
    expect(renderToStaticMarkup(<PrintSheet doc={off} model={sheetModel(off, false)} footer="" checks={0} />)).not.toContain('pc-prefix');
  });
});

describe('the card in the print view and the PNG', () => {
  it('has the two columns in the table head and a cell for each, in column order, with the widths of the PDF', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const doc = typed(docOf('a'));
    const html = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    expect(html).toContain('>Amp IP</th>');
    expect(html).toContain('>Output</th>');
    expect(html.indexOf('>Way</th>')).toBeLessThan(html.indexOf('>Amp IP</th>'));
    expect(html).toContain(`<col style="width:${CARD_TABLE_WIDTHS_MM['Amp IP']}mm"/>`);
    expect(html).toContain('<td class="pc-patch">1.12</td>');
    expect(html).toContain('<td class="pc-patch">AB</td>');
    // A blank cell of the new columns is empty: no chip, no pencil box.
    expect(html).toContain('<td class="pc-patch"></td>');
  });

  it('leaves a sheet with nothing typed as it was', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const doc = docOf('a');
    const html = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    expect(html).not.toContain('Amp IP');
    expect(html).not.toContain('>Output<');
  });

  it('draws the PNG with the columns, no chip in their cells and the same height as without', () => {
    const options = { footer: 'footer', draft: false };
    const plain = layoutCardImage(cardContent(entryOf(docOf('a'), 'KARA II L Main'), ctx), options, estimateWidth);
    const laid = layoutCardImage(cardContent(entryOf(typed(docOf('a')), 'KARA II L Main'), ctx), options, estimateWidth);
    expect(laid.height).toBe(plain.height);
    const texts = text(laid.ops);
    for (const t of ['Amp IP', 'Output', '1.12', 'AB']) expect(texts.some((o) => o.text === t), t).toBe(true);
    const chips = (ops: DrawOp[]) => rects(ops).filter((o) => o.fill !== null && o.fill !== '#e4e4e4' && o.w < 40);
    expect(chips(laid.ops)).toHaveLength(chips(plain.ops).length);
  });
});

describe('what the columns leave alone', () => {
  it('the rigging plot, the rigging summary and the DXF do not change with an Amp IP, an Output or the prefix', () => {
    for (const f of FIXTURES) {
      const plain = docOf(f);
      const set = withPrefix(everyRow(docOf(f)));
      expect(JSON.stringify(plotContent(set, sheetModel(set, false)))).toBe(JSON.stringify(plotContent(plain, sheetModel(plain, false))));
      const dxf = (doc: Doc) => {
        const content = plotContent(doc, sheetModel(doc, false));
        return content ? plotDxf({ ...content, footer: () => '' }, estimateWidth) : null;
      };
      expect(dxf(set)).toBe(dxf(plain));
      const rows = (doc: Doc) => {
        const m = sheetModel(doc, false);
        return JSON.stringify(riggingRows(m.sources, m.printedSources));
      };
      expect(rows(set)).toBe(rows(plain));
    }
  });
});
