// Cable bridges on the rigging plot, in the DXF, on the rigging summary in all three outputs and in the plot controls.

import { defaultSymbolValues } from '../engine/markers';
import { PDFArray, PDFDocument, StandardFonts, decodePDFRawStream, type PDFRawStream } from 'pdf-lib';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cableBridgeChanges, withBridgeChanges, BRIDGE_TABLE_TITLE, BRIDGE_WEIGHTS_TITLE, bridgeTable, bridgeWeightTable, cableBridges, splitBridgeNote, newBridgePickup, newCableBridge, type CableBridge } from '../engine/cable-bridges';
import { newCustomPoint } from '../engine/extra-points';
import { parseFixture } from '../testing/fixtures';
import { CableBridgesDialog } from '../ui/CableBridgesDialog';
import { newDoc, withCableBridges, withCustomPoints, type Doc } from '../ui/document';
import { RiggingPlotPreview } from '../ui/RiggingPlotPreview';
import { RiggingSummary } from '../ui/RiggingSummary';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, type DrawOp } from './array-image';
import { clipRiggingCell, layoutRiggingPage, riggingFootnotes, typedValuesOnSummary } from './pdf-layout';
import { PrintSheet } from './PrintSheet';
import { plotDxf } from './plot-dxf';
import { plotPageSvg } from './plot-image';
import { drawPlotOps } from './plot-pdf';
import { plotContent } from './plot-input';
import { BRIDGE_DOTS, bridgesOffPage, firstPageRows, layoutPlotPages, placedBridgesOf, plotPageCount, plotRowCount, PRINT_PALETTE, type PlotOp } from './plot-layout';
import { qrMatrix } from './qr';
import { BRIDGE_GUIDE_SENTENCE, PLOT_SMALL_PRINT, plotSmallPrint, SMALL_PRINT, smallPrintFor, TYPED_VALUES_SENTENCE } from './small-print';

afterEach(() => vi.unstubAllGlobals());

const plotTexts = (ops: PlotOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
const drawTexts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

/** A mirrored bridge of four pickups 3 m long, 300 kg, tilted 0.6 m, with an additional weight; and one with no place. */
function bridgeDoc(extra = true): Doc {
  const doc = newDoc(parseFixture('e'), 'e.pdf');
  const a: CableBridge = {
    ...newCableBridge(),
    x: '-6',
    y: '-8',
    z1: '9',
    z2: '0.6',
    weight: '300',
    mirror: true,
    pickups: [{ extra: extra ? '10' : '' }, newBridgePickup(), newBridgePickup(), newBridgePickup()],
  };
  return withCableBridges(doc, extra ? [a, newCableBridge()] : [a]);
}

const plotOf = (doc: Doc) => {
  const content = plotContent(doc, sheetModel(doc, false))!;
  return { content, pages: layoutPlotPages({ ...content, footer: () => '' }, estimateWidth) };
};

describe('the rigging plot with cable bridges', () => {
  it('labels each pickup with its load in whole kilograms and the bridge with its letter, no weight, and leaves the one not placed off', () => {
    const { pages } = plotOf(bridgeDoc());
    const t = plotTexts(pages[0]!.ops);
    // 300 kg over four supports is 40, 110, 110, 40, and the 10 kg typed for the first goes on top.
    for (const label of ['CB1  50* kg', 'CB2  110* kg', 'CB3  110* kg', 'CB4  40* kg', 'CB5  50* kg', 'CB8  40* kg']) expect(t).toContain(label);
    expect(t).toContain('Bridge A');
    // The twin is named by its letter alone, a tilt says which way it runs, and the ends carry no numbers. The weight is in the table and the box, not on the plot.
    expect(t).toContain('Bridge B');
    expect(t.some((x) => x.includes('(mirror)'))).toBe(false);
    expect(t.filter((x) => x.startsWith('Tilt 11.3* deg, up towards CB'))).toHaveLength(2);
    expect(t.filter((x) => x === '1' || x === '2')).toHaveLength(0);
    expect(t.some((x) => x.includes('Weight'))).toBe(false);
    expect(t.some((x) => x.startsWith('CB9') || x.startsWith('Bridge C'))).toBe(false);
  });

  it('shows the spacing of a bridge on its first row only, as an array does, with the star', () => {
    // The table can run on to a second page, so every page is read.
    const t = plotOf(bridgeDoc()).pages.flatMap((p) => plotTexts(p.ops));
    // Bridge A and its mirror each space their four pickups 1.00 m apart: two rows say so, the other six leave it blank.
    expect(t.filter((x) => x === '1.00*')).toHaveLength(2);
  });

  it('draws a dark outline of four 0.3 mm dotted lines for each placed bridge, darker than the grey lines, and names it in the key', () => {
    const outline = (doc: Doc) => plotOf(doc).pages[0]!.ops.filter((o) => o.op === 'line' && o.color === 'ink' && o.width === 0.3 && o.dash !== undefined && o.dash[0] === 0);
    const { pages } = plotOf(bridgeDoc());
    // Four more for each of the two bridges, and four in the key, every one of them round dots: a dash of no length with a round cap.
    expect(outline(bridgeDoc()).length - outline(withCableBridges(bridgeDoc(), [])).length).toBe(12);
    for (const o of outline(bridgeDoc())) expect(o).toMatchObject({ dash: BRIDGE_DOTS, cap: 'round' });
    expect(BRIDGE_DOTS[0]).toBe(0);
    // Nothing else of the bridge is dotted: the pickup marks, the centre of the plot and the labels carry no dash or cap. The grid is dotted too, in its own grey.
    const dotted = plotOf(bridgeDoc()).pages[0]!.ops.filter((o) => o.op === 'line' && o.cap === 'round' && o.color !== 'grid');
    expect(dotted).toHaveLength(12);
    expect(plotOf(bridgeDoc()).pages[0]!.ops.filter((o) => o.op !== 'line' && 'cap' in o)).toEqual([]);
    expect(plotTexts(pages[0]!.ops)).toContain('Cable bridge outline');
    expect(plotTexts(plotOf(withCableBridges(bridgeDoc(), [])).pages[0]!.ops)).not.toContain('Cable bridge outline');
  });

  it('is dotted on the screen, in the print view and in the image (one SVG), and in the PDF, as round dots', async () => {
    const page = plotOf(bridgeDoc()).pages[0]!;
    const svg = plotPageSvg({ ...page, ops: page.ops.filter((o) => !(o.op === 'line' && o.color === 'grid')) });
    expect(svg.match(/stroke-linecap="round"/g)).toHaveLength(12);
    expect(svg.match(/stroke-dasharray="0 0\.9"/g)).toHaveLength(12);
    const pdf = await PDFDocument.create();
    const sheet = pdf.addPage([595, 842]);
    const fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
    drawPlotOps(sheet, fonts, (t) => t, page.ops.filter((o) => o.op === 'line' && o.cap === 'round' && o.color !== 'grid').slice(0, 1), PRINT_PALETTE);
    const reloaded = await PDFDocument.load(await pdf.save());
    const contents = reloaded.getPages()[0]!.node.Contents();
    const parts = (contents instanceof PDFArray ? contents.asArray().map((r) => reloaded.context.lookup(r)) : [contents]) as PDFRawStream[];
    const stream = parts.map((st) => new TextDecoder('latin1').decode(decodePDFRawStream(st).decode())).join('\n');
    expect(stream).toMatch(/\n1 J\n/);
    expect(stream).toMatch(/\[0 2\.55\d*\] 0 d/);
  });

  it('adds a row for each pickup to the plot table after the pickups, and the pages follow', () => {
    const doc = bridgeDoc();
    const { content, pages } = plotOf(doc);
    expect(plotRowCount(content)).toBe(content.points.length + 8);
    expect(pages).toHaveLength(plotPageCount(plotRowCount(content), firstPageRows(content, estimateWidth)));
    const t = plotTexts(pages[0]!.ops);
    expect(t).toContain('Bridge A');
    expect(t).toContain('-6.00*');
    expect(t).toContain('1.00*');
    const many = withCableBridges(doc, Array.from({ length: 4 }, () => ({ ...bridgeDoc().cableBridges[0]!, mirror: false })));
    const big = plotOf(many);
    expect(plotRowCount(big.content)).toBe(big.content.points.length + 16);
    expect(big.pages).toHaveLength(plotPageCount(plotRowCount(big.content), firstPageRows(big.content, estimateWidth)));
  });

  it('leaves the pickup loads and the array totals as the report states them, and marks the page as holding typed values', () => {
    const plain = plotContent(newDoc(parseFixture('e'), 'e.pdf'), sheetModel(newDoc(parseFixture('e'), 'e.pdf'), false))!;
    const { content } = plotOf(bridgeDoc());
    expect(content.points).toEqual(plain.points);
    expect(content.arrays).toEqual(plain.arrays);
    expect(plain.typedValues).toBe(false);
    expect(content.typedValues).toBe(true);
  });

  it('draws no plot for bridges alone', () => {
    const doc = withCableBridges(newDoc(parseFixture('e'), 'e.pdf'), bridgeDoc().cableBridges);
    const model = { ...sheetModel(doc, false), plottedSources: new Set<number>() };
    expect(plotContent(doc, model)).toBeNull();
  });

  it('prints the guide sentence in the small print only when a bridge is on the page', () => {
    expect(plotTexts(plotOf(bridgeDoc()).pages[0]!.ops).join(' ')).toContain('a design aid: check every figure before use');
    const unplaced = withCableBridges(bridgeDoc(), [newCableBridge()]);
    expect(plotTexts(plotOf(unplaced).pages[0]!.ops).join(' ')).not.toContain('a design aid: check every figure before use');
    expect(plotSmallPrint(false)).toBe(PLOT_SMALL_PRINT);
    expect(plotSmallPrint(true)).toBe(`${PLOT_SMALL_PRINT} ${TYPED_VALUES_SENTENCE}`);
    expect(plotSmallPrint(true, true)).toBe(`${PLOT_SMALL_PRINT} ${TYPED_VALUES_SENTENCE} ${BRIDGE_GUIDE_SENTENCE}`);
    expect(BRIDGE_GUIDE_SENTENCE).toBe(
      'On a cable bridge, a * also marks a figure worked out in the app from what you type: its positions, heights, length, tilt, shares and guide loads. The guide loads are not a rating or a working load limit. They come from simple maths that shares an even bridge weight as a continuous beam over equal spans on rigid supports, and tilt never changes a share. This is a design aid: check every figure before use.',
    );
  });
});

describe('the rigging plot with cable bridges, when it does not fit', () => {
  // A bridge 900 m out and its mirror 900 m the other way cannot be drawn, at any scale the plot has, beside one at the middle.
  const far = (nearToo = true): Doc => {
    const a: CableBridge = { ...newCableBridge(), x: '-900', y: '0', weight: '300', mirror: true };
    const b: CableBridge = { ...newCableBridge(), x: '-10', y: '-8', weight: '100' };
    return withCableBridges(newDoc(parseFixture('e'), 'e.pdf'), nearToo ? [a, b] : [a]);
  };

  it('names the bridges it leaves off as it names the arrays, and lists and counts only the ones it draws', () => {
    const doc = far();
    const { content, pages } = plotOf(doc);
    expect(pages[0]?.overflow).toBe(true);
    // Bridge A and its mirror B are 900 m out; Bridge C is at the middle.
    expect(bridgesOffPage(content)).toEqual(['Bridge A', 'Bridge B']);
    expect(placedBridgesOf(content).map((b) => b.label)).toEqual(['Bridge C']);
    // The line of what was left off is shown whole when there is no list of arrays without an outline before it.
    const quiet = plotTexts(layoutPlotPages({ ...content, showOutlines: false, footer: () => '' }, estimateWidth)[0]!.ops);
    expect(quiet.some((x) => x.includes('Off the page at this scale: Bridge A, Bridge B'))).toBe(true);
    const t = plotTexts(pages[0]!.ops);
    expect(t).toContain('Bridge C');
    expect(t).not.toContain('Bridge A');
    // Only the drawn bridge has rows, and the page count follows.
    expect(plotRowCount(content)).toBe(content.points.length + 2);
    expect(pages).toHaveLength(plotPageCount(plotRowCount(content), firstPageRows(content, estimateWidth)));
    expect(t).toContain('Cable bridge outline');
    expect(plotTexts(pages[0]!.ops).join(' ')).toContain('a design aid: check every figure before use');
  });

  it('has no key entry, no guide sentence and no rows when every bridge is left off, and the DXF follows', () => {
    const { content, pages } = plotOf(far(false));
    expect(placedBridgesOf(content)).toEqual([]);
    expect(bridgesOffPage(content)).toEqual(['Bridge A', 'Bridge B']);
    const t = plotTexts(pages[0]!.ops);
    expect(t).not.toContain('Cable bridge outline');
    expect(t.join(' ')).not.toContain('a design aid: check every figure before use');
    expect(plotRowCount(content)).toBe(content.points.length);
    const text = plotDxf({ ...content, footer: () => '' }, estimateWidth)!;
    expect(text).not.toContain('\r\n8\r\nCABLE_BRIDGES\r\n10');
    expect(text).toContain('Cable bridges left off, off the plot page at its smallest scale: Bridge A, Bridge B');
  });
});

describe('the DXF with cable bridges', () => {
  const dxf = () => plotDxf({ ...plotOf(bridgeDoc()).content, footer: () => '' }, estimateWidth)!;

  it('draws the outline in a dotted line type, and the pickup symbols continuous', () => {
    const text = dxf();
    // The table of line types defines DOTTED as a dot and a gap, and the layer of the outline uses it.
    expect(text).toMatch(/\r\n2\r\nDOTTED\r\n70\r\n0\r\n3\r\nDotted\r\n72\r\n65\r\n73\r\n2\r\n40\r\n250(\.0+)?\r\n49\r\n0(\.0+)?\r\n49\r\n-250(\.0+)?\r\n/);
    expect(text).toMatch(/\r\n2\r\nCABLE_BRIDGES\r\n70\r\n0\r\n62\r\n8\r\n6\r\nDOTTED\r\n/);
    expect(text).toMatch(/\r\n2\r\nCABLE_BRIDGE_PICKUPS\r\n70\r\n0\r\n62\r\n7\r\n6\r\nCONTINUOUS\r\n/);
  });

  it('puts the outline and the pickup symbols on layers of their own', () => {
    const text = dxf();
    for (const layer of ['CABLE_BRIDGES', 'CABLE_BRIDGE_PICKUPS']) expect(text).toContain(`\r\n8\r\n${layer}\r\n`);
    // The notes are wrapped into lines of 110 characters, each its own text, so the lines are read as one.
    const lines = [...text.matchAll(/\r\n1\r\n([^\r]*)/g)].map((m) => m[1]);
    expect(lines.join(' ')).toContain(BRIDGE_GUIDE_SENTENCE);
    expect(lines.join(' ')).toContain('Only the cable bridge layers carry height, in millimetres from the Soundvision zero as typed, with no build level offset taken off.');
  });

  it('names the custom points with a Z typed beside the bridge layers', () => {
    const doc = withCustomPoints(bridgeDoc(), [{ ...newCustomPoint(), x: '4', y: '-6', z: '4.2' }]);
    const text = plotDxf({ ...plotOf(doc).content, footer: () => '' }, estimateWidth)!;
    const lines = [...text.matchAll(/\r\n1\r\n([^\r]*)/g)].map((m) => m[1]).join(' ');
    expect(lines).toContain('Only the cable bridge layers and the custom points with a Z typed carry height, in millimetres');
  });

  it('writes the real height in millimetres: the first end at its Z and the second end that plus the offset', () => {
    const text = dxf();
    // The long side of the outline rises from 9000 to 9600 mm, and the end of the bridge stays level.
    expect(text).toMatch(/8\r\nCABLE_BRIDGES\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n9000\r\n11\r\n[-\d.]+\r\n21\r\n[-\d.]+\r\n31\r\n9600\r\n/);
    expect(text).toMatch(/8\r\nCABLE_BRIDGES\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n9600\r\n11\r\n[-\d.]+\r\n21\r\n[-\d.]+\r\n31\r\n9600\r\n/);
    // The third pickup stands at 9 + 2/3 of 0.6 = 9.4 m.
    expect(text).toMatch(/8\r\nCABLE_BRIDGE_PICKUPS\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n9400\r\n/);
    // The labels stay at 0, and the file reaches 9600 in Z.
    expect(text).toMatch(/8\r\nLABELS\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n0\r\n/);
    expect(text).toMatch(/\$EXTMAX\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n9600\r\n/);
  });

  it('leaves a file with no bridge at height 0 throughout', () => {
    const plain = newDoc(parseFixture('e'), 'e.pdf');
    const text = plotDxf({ ...plotOf(plain).content, footer: () => '' }, estimateWidth)!;
    expect(text).not.toContain('\r\n8\r\nCABLE_BRIDGE');
    expect(text).not.toMatch(/\r\n3[01]\r\n(?!0\r\n)/);
  });
});

describe('Update from PDF with cable bridges', () => {
  it('says the bridges are kept as typed and to check them, only when there are some', () => {
    expect(cableBridgeChanges([])).toEqual([]);
    expect(cableBridgeChanges(bridgeDoc().cableBridges)).toEqual([
      { kind: 'changed', array: null, what: 'Cable bridges', saved: '3', now: '3 cable bridges kept as typed, check them against the new report' },
    ]);
    expect(cableBridgeChanges([newCableBridge()])[0]?.now).toBe('1 cable bridge kept as typed, check it against the new report');
  });

  it('adds that note to a list of differences, and leaves an empty list empty so the report still matches', () => {
    const bridges = bridgeDoc().cableBridges;
    const diff = { kind: 'changed' as const, array: 'KARA II R Main', what: 'Site', saved: '1', now: '2' };
    expect(withBridgeChanges([], bridges)).toEqual([]);
    expect(withBridgeChanges([diff], bridges)).toEqual([diff, ...cableBridgeChanges(bridges)]);
    expect(withBridgeChanges([diff], [])).toEqual([diff]);
  });
});

describe('the rigging summary with cable bridges', () => {
  const table = bridgeTable(cableBridges(bridgeDoc().cableBridges), defaultSymbolValues());

  it('lists every pickup of every bridge with its bridge and its load, the one not placed with the reason', () => {
    expect(table.columns).toEqual(['Point', 'Bridge', 'X (m*)', 'Y (m*)', 'Z (m*)', 'Load (kg*)', 'Rating (symbol, Settings)']);
    expect(table.rows.map((r) => r[0])).toEqual(['CB1', 'CB2', 'CB3', 'CB4', 'CB5', 'CB6', 'CB7', 'CB8', 'CB9', 'CB10']);
    const at = expect.stringMatching(/^-?\d+\.\d\d\*$/);
    expect(table.rows[0]).toEqual(['CB1', 'Bridge A, along 3.06* m, tilt 11.3*°', at, at, at, '50*', '0.5 t']);
    expect(table.rows[4]).toEqual(['CB5', 'Bridge B, mirror of Bridge A', at, at, at, expect.stringMatching(/^\d+\*$/), '0.5 t']);
    expect(table.rows[8]).toEqual(['CB9', 'Bridge C, NOT ON PLOT: type X and Y', '–', '–', '–', 'not typed', '0.5 t']);
    for (const gone of ['Share', 'Additional (kg)', 'Guide load (kg*)']) expect(table.columns).not.toContain(gone);
  });

  it('shows the same table on screen, in the print view and in the PDF', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const screen = renderToStaticMarkup(<RiggingSummary rows={[]} bridges={table} />);
    expect(screen).toContain(BRIDGE_TABLE_TITLE);
    const doc = bridgeDoc();
    const print = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    const printed = /<table class="as-table as-table-second" data-testid="print-cable-bridges">[\s\S]*?<\/table>/.exec(print)?.[0] ?? '';
    const pdf = drawTexts(layoutRiggingPage({ rows: [], fixations: [], bridges: table, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(pdf).toContain(BRIDGE_TABLE_TITLE);
    for (const h of table.columns) {
      expect(screen).toContain(`>${h}<`);
      expect(printed).toContain(`>${h}</th>`);
      expect(pdf).toContain(h);
    }
    table.rows.forEach((r, i) => {
      const note = table.notes?.[i];
      for (const c of r) {
        // A mirror's note is a run of its own, smaller and grey: the cell is its name and then the note.
        const { main, note: tail } = splitBridgeNote(c, c === r[1] ? note : '');
        if (!tail) {
          expect(screen).toContain(`>${c}</`);
          expect(printed).toContain(`>${c}</td>`);
          expect(pdf).toContain(c);
          continue;
        }
        expect(screen).toContain(`>${main}<span class="bridge-note">${tail}</span></td>`);
        expect(printed).toContain(`>${main}<span class="bridge-note">${tail}</span></td>`);
        expect(pdf).toContain(main);
        expect(pdf).toContain(tail);
      }
    });
  });

  it('draws the words of a mirror in the PDF smaller and in grey, on the same row as the bridge name, and the name as usual', () => {
    const ops = layoutRiggingPage({ rows: [], fixations: [], bridges: table, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops;
    const texts = ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text');
    const notes = texts.filter((o) => o.text === 'mirror of Bridge A');
    expect(notes).toHaveLength(4);
    expect(notes.every((o) => o.size === 6 && o.color === '#555555' && !o.bold)).toBe(true);
    const names = texts.filter((o) => o.text === 'Bridge B, ');
    expect(names).toHaveLength(4);
    expect(names.every((o) => o.size === 7 && o.color === '#000')).toBe(true);
    // Each note begins where its name ends, so the two read as one cell, and the note's baseline sits on the name's.
    names.forEach((n, i) => {
      expect(notes[i]!.x).toBeCloseTo(n.x + estimateWidth(n.text, 7, false), 5);
      expect(notes[i]!.y + notes[i]!.size).toBeCloseTo(n.y + n.size, 0);
    });
  });

  it('shows the same Bridge weights table under the Array weights on screen, in the print view and in the PDF, only when a bridge is listed', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const doc = bridgeDoc();
    const weights = bridgeWeightTable(cableBridges(doc.cableBridges));
    expect(weights.rows.map((r) => r[0])).toEqual(['Bridge A', 'Bridge B, mirror of Bridge A', 'Bridge C, NOT ON PLOT']);
    expect(weights.columns).toEqual(['Bridge', 'Pickups', 'Length (m)', 'Bridge and cable run (kg)']);
    expect(weights.rows[0]).toEqual(['Bridge A', '4', '3.00*', '300*']);
    expect(weights.rows[2]?.[2]).toBe('–');
    const screen = renderToStaticMarkup(<RiggingSummary rows={[]} bridges={table} bridgeWeights={weights} />);
    const print = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    const printed = /<table class="as-table as-table-second" data-testid="print-bridge-weights">[\s\S]*?<\/table>/.exec(print)?.[0] ?? '';
    const pdf = drawTexts(layoutRiggingPage({ rows: [], fixations: [], bridges: table, bridgeWeights: weights, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(pdf.join(' ')).not.toContain('never added to an array weight');
    expect(print).not.toContain('never added to an array weight');
    expect(print).toContain(BRIDGE_WEIGHTS_TITLE);
    expect(pdf).toContain(BRIDGE_WEIGHTS_TITLE);
    for (const h of weights.columns) {
      expect(screen).toContain(`>${h}<`);
      expect(printed).toContain(`>${h}</th>`);
      expect(pdf).toContain(h);
    }
    for (const c of weights.rows.flat().slice(1)) {
      expect(screen).toContain(`>${c}</`);
      expect(printed).toContain(`>${c}</td>`);
      expect(pdf).toContain(c);
    }
    // Under the Array weights table, never the other way round.
    expect(screen.indexOf(BRIDGE_WEIGHTS_TITLE)).toBeGreaterThan(-1);
    const plain = newDoc(parseFixture('e'), 'e.pdf');
    expect(renderToStaticMarkup(<PrintSheet doc={plain} model={sheetModel(plain, false)} footer="" checks={0} />)).not.toContain(BRIDGE_WEIGHTS_TITLE);
    expect(drawTexts(layoutRiggingPage({ rows: [], fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops)).not.toContain(BRIDGE_WEIGHTS_TITLE);
  });

  it('fits every cell and heading in its column, with an additional weight typed and without, when cut by the same clip as the print view and the PDF', () => {
    // The widest things a bridge can say: far positions, a long level run, a 30 m run with a tilt, a three-figure pickup number, a long prefix, and every reason.
    // Eight bridges with their mirrors take the letters A to P, so the letters stay one wide.
    const far: Partial<CableBridge> = { x: '-99.99', y: '-99.99', z1: '-99.99', z2: '', length: '99.99', azimuth: '-359.9', width: '5', weight: '99999.99' };
    const reasons: Partial<CableBridge>[] = [
      { length: '30', z2: '4' },
      { length: '' },
      { length: '.5' },
      { x: '' },
      { x: '--' },
      { azimuth: '400' },
      { width: '0.1' },
      { z1: 'q' },
      { z2: 'q' },
      { length: '3', pickups: Array.from({ length: 5 }, newBridgePickup) },
    ];
    const many = [
      ...Array.from({ length: 8 }, (_, i) => ({ ...newCableBridge(), ...far, mirror: true, pickups: Array.from({ length: i === 0 ? 50 : 2 }, newBridgePickup) })),
    ];
    const lists = [many, reasons.map((r) => ({ ...newCableBridge(), x: '1', y: '1', weight: '1', ...r }))];
    for (const extra of [false, true]) {
      for (const list of lists) {
        const typed = list.map((b) => ({ ...b, pickups: b.pickups.map((p, k) => (extra && k === 0 ? { ...p, extra: '99999.99' } : p)) }));
        const t = bridgeTable(cableBridges(typed, 'Stg'), defaultSymbolValues());
        for (const [k, h] of t.columns.entries()) expect(clipRiggingCell(h, t.widthsMm[k]!, true, estimateWidth, 7)).toBe(h);
        for (const r of t.rows) for (const [k, c] of r.entries()) expect(clipRiggingCell(c, t.widthsMm[k]!, false, estimateWidth, 7)).toBe(c);
      }
    }
  });

  it('leaves the table out when there are none', () => {
    expect(renderToStaticMarkup(<RiggingSummary rows={[]} />)).not.toContain(BRIDGE_TABLE_TITLE);
    const none = drawTexts(layoutRiggingPage({ rows: [], fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(none).not.toContain(BRIDGE_TABLE_TITLE);
  });

  it('says in the footnotes that the loads are a guide, only when a bridge is listed, and counts its stars as typed values', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    expect(riggingFootnotes(true, true)).toContain(BRIDGE_GUIDE_SENTENCE);
    expect(riggingFootnotes(true)).not.toContain(BRIDGE_GUIDE_SENTENCE);
    const origin = 'X, Y and Z are measured from the Soundvision origin, as the report prints them, with no build level offset taken off. In the pickup table Z is the pickup Z.';
    expect(riggingFootnotes(false)).toEqual([origin]);
    // The bridge table has no X, Y or Z, so the origin sentence is the same with a bridge listed, and only the guide sentence is added.
    expect(riggingFootnotes(false, true)).toEqual([origin, BRIDGE_GUIDE_SENTENCE]);
    expect(typedValuesOnSummary([], [], table.rows)).toBe(true);
    expect(typedValuesOnSummary([], [], [])).toBe(false);
    const withBridge = drawTexts(layoutRiggingPage({ rows: [], fixations: [], bridges: table, typedValues: true, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(withBridge.join(' ')).toContain(BRIDGE_GUIDE_SENTENCE);
    const doc = bridgeDoc();
    const print = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    expect(print).toContain(BRIDGE_GUIDE_SENTENCE);
    const plain = newDoc(parseFixture('e'), 'e.pdf');
    expect(renderToStaticMarkup(<PrintSheet doc={plain} model={sheetModel(plain, false)} footer="" checks={0} />)).not.toContain(BRIDGE_GUIDE_SENTENCE);
  });
});

describe('the small print of the rigging summary', () => {
  it('has the Cable bridges paragraph only when a bridge is listed, and DISCLAIMER.md keeps it', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    expect(smallPrintFor(true)).toEqual(SMALL_PRINT);
    expect(smallPrintFor(false).map((p) => p.label)).not.toContain('Cable bridges.');
    expect(smallPrintFor(false)).toHaveLength(SMALL_PRINT.length - 1);
    const bridge = SMALL_PRINT.find((p) => p.label === 'Cable bridges.')!;
    const doc = bridgeDoc();
    const withBridge = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    const plain = newDoc(parseFixture('e'), 'e.pdf');
    const without = renderToStaticMarkup(<PrintSheet doc={plain} model={sheetModel(plain, false)} footer="" checks={0} />);
    expect(withBridge).toContain('Cable bridge pickup loads use simple maths');
    expect(without).not.toContain('Cable bridge pickup loads use simple maths');
    expect(bridge.text).toContain('as a continuous beam over equal spans on rigid supports');
    const pdf = (bridges: typeof table | undefined) => drawTexts(layoutRiggingPage({ rows: [], fixations: [], ...(bridges ? { bridges } : {}), subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops).join(' ');
    const table = bridgeTable(cableBridges(bridgeDoc().cableBridges), defaultSymbolValues());
    expect(pdf(table)).toContain('Cable bridge pickup loads use simple maths');
    expect(pdf(undefined)).not.toContain('Cable bridge pickup loads use simple maths');
  });
});

describe('the cable bridges box', () => {
  const preview = (d: Doc) =>
    renderToStaticMarkup(
      <RiggingPlotPreview doc={d} model={sheetModel(d, false)} locked={false} onJob={() => {}} onPlotPrinted={() => {}} onPlotShow={() => {}} onUnderlay={() => {}} onLayer={() => {}} onCablePicks={() => {}} onCustomPoints={() => {}} onCableBridges={() => {}} plotExport={{ footer: () => '', checks: 0, confirm: () => true }} onPrintPlot={null} onDownloadPlotPdf={null} />,
    );
  const box = (d: Doc, locked = false) =>
    renderToStaticMarkup(<CableBridgesDialog bridges={d.cableBridges} placed={cableBridges(d.cableBridges)} symbolValues={d.symbolValues} locked={locked} onChange={() => {}} onClose={() => {}} />);

  it('has a button beside Custom points, with how many bridges it holds', () => {
    expect(preview(newDoc(parseFixture('e'), 'e.pdf'))).toContain('>Cable bridges</button>');
    // Bridge A, its mirror Bridge B and Bridge C, which is not placed: the count is the one the plot and the table use.
    expect(preview(bridgeDoc())).toContain('>Cable bridges: 3</button>');
    expect(preview(bridgeDoc(false))).toContain('>Cable bridges: 2</button>');
    expect(preview(withCableBridges(bridgeDoc(), [{ ...newCableBridge(), x: '1', y: '1' }]))).toContain('>Cable bridges: 1</button>');
  });

  it('shows each bridge with its numbers, its length and spacing, its shares and loads, and the guide wording', () => {
    const html = box(bridgeDoc());
    const legends = [...html.matchAll(/<legend>([^<]*)<\/legend>/g)].map((m) => m[1]);
    expect(legends).toEqual(['Bridge A', 'Bridge C']);
    expect(html).toContain('Length: plan 3.00 m, along bridge 3.06 m, tilt 11.3 degrees from horizontal, up towards point 2, spacing 1.00 m. Point 1 height 9.00 m, point 2 height 9.60 m. Bridge B is its mirror');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-describedby=');
    expect(html).toContain('Not placed: type X and Y');
    expect(html).toContain('(blank means 90)');
    expect(html).toContain('(blank means 0.3)');
    expect(html).toContain('Point 2 rise above point 1 (m)');
    expect(html).toContain('Most for this length: 4');
    expect(html).toContain('Remove pickup CB3');
    expect(html).toContain('Bridges are lettered A, B, C in the order of this list, and a mirror takes the next letter.');
    expect(html).toContain('with no build level offset taken off');
    expect(html).not.toContain('Label prefix');
    expect([...html.matchAll(/data-testid="bridge-label">([^<]*)</g)].map((m) => m[1])).toEqual(['CB1', 'CB2', 'CB3', 'CB4', 'CB9', 'CB10']);
    expect(html).toContain('Bridge and cable run weight (kg)');
    expect(html).toContain('Additional weight is only what hangs at that pickup, such as cable drops and hung items, so no cable is counted twice.');
    expect(html).toContain('Pickup loads are a guide, not a rating or a working load limit.');
    expect(html).toContain('as a continuous beam over equal spans on rigid supports, and tilt never changes a share');
    expect(html).toContain('This is a design aid. Check every figure before use.');
    expect(html).toContain('>13.3%*<');
    expect(html).toContain('>110*<');
  });

  it('turns every control off in a read-only file except Close', () => {
    const locked = box(bridgeDoc(), true);
    const tags = (name: string) => [...locked.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => m[0]);
    expect(tags('input').length).toBeGreaterThan(20);
    for (const tag of [...tags('input'), ...tags('select'), ...tags('textarea')]) expect(tag).toContain('disabled');
    const buttons = [...locked.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => ({ tag: m[0], name: m[1] }));
    expect(buttons.map((b) => b.name)).toEqual(expect.arrayContaining(['Add pickup', 'Remove pickup CB3', 'Add cable bridge', 'Close']));
    for (const b of buttons.filter((x) => x.name !== 'Close')) expect(b.tag).toContain('disabled');
    expect(buttons.find((b) => b.name === 'Close')?.tag).not.toContain('disabled');
    for (const id of ['add-bridge-pickup', 'remove-bridge-pickup', 'bridge-mirror', 'remove-cable-bridge', 'add-cable-bridge']) {
      const found = [...locked.matchAll(new RegExp(`<[^>]*data-testid="${id}"[^>]*>`, 'g'))].map((m) => m[0]);
      expect(found.length).toBeGreaterThan(0);
      for (const tag of found) expect(tag).toContain('disabled');
    }
  });

  it('says which figure to check, and does not take a blank or wrong length for room for more pickups', () => {
    const doc = withCableBridges(bridgeDoc(), [
      { ...newCableBridge(), x: '0', y: '0', azimuth: '400' },
      { ...newCableBridge(), x: '0', y: '0', width: '0.1' },
      { ...newCableBridge(), x: '0', y: '0', length: '.5' },
      { ...newCableBridge(), x: '0', y: '0', length: '' },
    ]);
    const html = box(doc);
    for (const w of ['Not placed: check the azimuth', 'Not placed: check the width', 'Not placed: check the length', 'Not placed: type the length']) expect(html).toContain(w);
    const adds = [...html.matchAll(/<button[^>]*>Add pickup<\/button>/g)].map((m) => m[0]);
    // The two with a usable length have room (azimuth and width are not about the length); the two without have none.
    expect(adds.map((a) => a.includes('disabled'))).toEqual([false, false, true, true]);
  });

  it('warns, without blocking, when a pickup label is used for more than one point on the plot', () => {
    // A prefix of PA gives PA1 and PA2, and PA1 is the label of an array pickup.
    const doc = withCableBridges(newDoc(parseFixture('e'), 'e.pdf'), [{ ...newCableBridge(), x: '0', y: '0' }]);
    const warn = (others: string[]) =>
      renderToStaticMarkup(<CableBridgesDialog bridges={doc.cableBridges} placed={cableBridges(doc.cableBridges, 'PA')} symbolValues={doc.symbolValues} otherLabels={others} locked={false} onChange={() => {}} onClose={() => {}} />);
    expect(warn([])).not.toContain('bridge-label-warning');
    const html = warn(['PA1']);
    expect(html).toContain('data-testid="bridge-label-warning"');
    expect(html).toContain('The label PA1 is used for more than one point on the plot.');
    expect(html).not.toContain('The label PA2');
    expect(html).not.toContain('Label prefix');
    expect(html).toContain('Change the prefixes in Settings');
  });

  it('turns Add pickup off at four pickups on 3 m, and Remove pickup off at two, and all of it off in a read-only file', () => {
    const html = box(bridgeDoc());
    const buttons = (h: string, name: string) => [...h.matchAll(new RegExp(`<button[^>]*>${name}( CB\\d+)?</button>`, 'g'))].map((m) => m[0]);
    expect(buttons(html, 'Add pickup')[0]).toContain('disabled');
    expect(buttons(html, 'Remove pickup')[0]).not.toContain('disabled');
    expect(buttons(html, 'Add pickup')[1]).not.toContain('disabled');
    expect(buttons(html, 'Remove pickup')[1]).toContain('disabled');
    const locked = box(bridgeDoc(), true);
    expect(buttons(locked, 'Add pickup').every((b) => b.includes('disabled'))).toBe(true);
    expect(buttons(locked, 'Remove pickup').every((b) => b.includes('disabled'))).toBe(true);
    expect(locked).toContain('disabled=""');
  });
});
