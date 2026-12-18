// Cable bridges on the rigging plot, in the DXF, on the rigging summary in all three outputs and in the plot controls.

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cableBridgeChanges, withBridgeChanges, BRIDGE_TABLE_TITLE, BRIDGE_WEIGHTS_NOTE, BRIDGE_WEIGHTS_TITLE, bridgeTable, bridgeWeightTable, cableBridges, newBridgePickup, newCableBridge, type CableBridge } from '../engine/cable-bridges';
import { newCustomPoint } from '../engine/extra-points';
import { parseFixture } from '../testing/fixtures';
import { CableBridgesDialog } from '../ui/CableBridgesDialog';
import { NOT_STATED } from '../ui/format';
import { newDoc, withCableBridges, withCustomPoints, type Doc } from '../ui/document';
import { RiggingPlotPreview } from '../ui/RiggingPlotPreview';
import { RiggingSummary } from '../ui/RiggingSummary';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, type DrawOp } from './array-image';
import { clipRiggingCell, layoutRiggingPage, riggingFootnotes, typedValuesOnSummary } from './pdf-layout';
import { PrintSheet } from './PrintSheet';
import { plotDxf } from './plot-dxf';
import { plotContent } from './plot-input';
import { bridgesOffPage, layoutPlotPages, placedBridgesOf, plotPageCount, plotRowCount, type PlotOp } from './plot-layout';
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

const PT_PER_MM = 72 / 25.4;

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
    // The twin says so, a tilt says which way it runs, and the ends are numbered. The weight is in the table and the box, not on the plot.
    expect(t).toContain('Bridge B (mirror)');
    expect(t.filter((x) => x === 'Tilt 11.3* deg, up towards 2')).toHaveLength(2);
    expect(t.filter((x) => x === '1' || x === '2')).toHaveLength(4);
    expect(t.some((x) => x.includes('Weight'))).toBe(false);
    expect(t.some((x) => x.startsWith('CB9') || x.startsWith('Bridge C'))).toBe(false);
  });

  it('keeps the end numbers inside the frame and clear of every other label', () => {
    // A bridge that runs close to the left edge of the frame, so its number 1 has to be pulled in, and one in the middle.
    const doc = withCableBridges(bridgeDoc(), [
      { ...newCableBridge(), x: '-60', y: '-8', azimuth: '90', length: '3' },
      { ...newCableBridge(), x: '2', y: '6', azimuth: '0', length: '4' },
    ]);
    const page = plotOf(doc).pages[0]!;
    const plan = page.plan!;
    const size = 5.5;
    const boxOf = (t: { text: string; x: number; y: number; bold: boolean }) => ({ x0: t.x, y0: t.y, x1: t.x + estimateWidth(t.text, size, t.bold) / PT_PER_MM, y1: t.y + 2.4 });
    const numbers = plan.texts.filter((t) => t.kind === 'bridge' && (t.text === '1' || t.text === '2'));
    expect(numbers.length).toBeGreaterThanOrEqual(4);
    for (const n of numbers) {
      expect(n.x).toBeGreaterThanOrEqual(plan.frame.x0);
      expect(n.x).toBeLessThanOrEqual(plan.frame.x1);
      expect(n.y).toBeGreaterThanOrEqual(plan.frame.y0);
      expect(n.y).toBeLessThanOrEqual(plan.frame.y1);
      const mine = boxOf(n);
      for (const other of plan.texts.filter((t) => t !== n && (t.kind === 'pickup' || t.kind === 'array' || t.kind === 'bridge'))) {
        const o = boxOf(other);
        const overlaps = mine.x0 < o.x1 && o.x0 < mine.x1 && mine.y0 < o.y1 && o.y0 < mine.y1;
        expect(overlaps, `${n.text} ${JSON.stringify(mine)} against ${other.text} ${JSON.stringify(o)}`).toBe(false);
      }
    }
  });

  it('shows the spacing of a bridge on its first row only, as an array does, with the star', () => {
    const t = plotTexts(plotOf(bridgeDoc()).pages[0]!.ops);
    // Bridge A and its mirror each space their four pickups 1.00 m apart: two rows say so, the other six leave it blank.
    expect(t.filter((x) => x === '1.00*')).toHaveLength(2);
  });

  it('draws a dark outline of four 0.3 mm solid lines for each placed bridge, darker than the grey lines, and names it in the key', () => {
    const grey = (doc: Doc) => plotOf(doc).pages[0]!.ops.filter((o) => o.op === 'line' && o.color === 'ink' && o.width === 0.3 && o.dash === undefined).length;
    const { pages } = plotOf(bridgeDoc());
    // Four more for each of the two bridges, and four in the key.
    expect(grey(bridgeDoc()) - grey(withCableBridges(bridgeDoc(), []))).toBe(12);
    expect(plotTexts(pages[0]!.ops)).toContain('Cable bridge outline');
    expect(plotTexts(plotOf(withCableBridges(bridgeDoc(), [])).pages[0]!.ops)).not.toContain('Cable bridge outline');
  });

  it('adds a row for each pickup to the plot table after the pickups, and the pages follow', () => {
    const doc = bridgeDoc();
    const { content, pages } = plotOf(doc);
    expect(plotRowCount(content)).toBe(content.points.length + 8);
    expect(pages).toHaveLength(plotPageCount(plotRowCount(content)));
    const t = plotTexts(pages[0]!.ops);
    expect(t).toContain('Bridge A');
    expect(t).toContain('-6.00*');
    expect(t).toContain('1.00*');
    const many = withCableBridges(doc, Array.from({ length: 4 }, () => ({ ...bridgeDoc().cableBridges[0]!, mirror: false })));
    const big = plotOf(many);
    expect(plotRowCount(big.content)).toBe(big.content.points.length + 16);
    expect(big.pages).toHaveLength(plotPageCount(plotRowCount(big.content)));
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
    expect(pages).toHaveLength(plotPageCount(plotRowCount(content)));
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

  it('puts the outline and the pickup symbols on layers of their own', () => {
    const text = dxf();
    for (const layer of ['CABLE_BRIDGES', 'CABLE_BRIDGE_PICKUPS']) expect(text).toContain(`\r\n8\r\n${layer}\r\n`);
    // The notes are wrapped into lines of 110 characters, each its own text, so the lines are read as one.
    const lines = [...text.matchAll(/\r\n1\r\n([^\r]*)/g)].map((m) => m[1]);
    expect(lines.join(' ')).toContain(BRIDGE_GUIDE_SENTENCE);
    expect(lines.join(' ')).toContain('Only the cable bridge layers carry height, in millimetres from the Soundvision zero as typed, with no ground offset taken off.');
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
  const table = bridgeTable(cableBridges(bridgeDoc().cableBridges), NOT_STATED);
  const cells = table.rows.flat().filter((c) => c !== NOT_STATED);

  it('lists every pickup of every bridge, the one not placed with the reason, and the Additional column when one is typed', () => {
    expect(table.columns).toEqual(['Point', 'Bridge', 'Share', 'Additional (kg)', 'Guide load (kg*)', 'X (m)', 'Y (m)', 'Z (m)']);
    expect(table.rows.map((r) => r[0])).toEqual(['CB1', 'CB2', 'CB3', 'CB4', 'CB5', 'CB6', 'CB7', 'CB8', 'CB9', 'CB10']);
    expect(table.rows[0]).toEqual(['CB1', 'Bridge A, plan 3.00* m, along 3.06* m, tilt 11.3*°', '13.3%*', '10*', '50*', '-6.00*', '-8.00*', '9.00*']);
    expect(table.rows[4]?.[1]).toBe('Bridge B, mirror of Bridge A');
    expect(table.rows[4]?.slice(5)).toEqual(['6.00*', '-8.00*', '9.00*']);
    expect(table.rows[8]).toEqual(['CB9', 'Bridge C, NOT ON PLOT: type X and Y', '50.0%*', NOT_STATED, 'not typed', NOT_STATED, NOT_STATED, NOT_STATED]);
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
    for (const c of cells) {
      expect(screen).toContain(`>${c}</`);
      expect(printed).toContain(`>${c}</td>`);
      expect(pdf).toContain(c);
    }
  });

  it('shows the same Bridge weights table under the Array weights on screen, in the print view and in the PDF, only when a bridge is listed', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const doc = bridgeDoc();
    const weights = bridgeWeightTable(cableBridges(doc.cableBridges), NOT_STATED);
    expect(weights.rows.map((r) => r[0])).toEqual(['Bridge A', 'Bridge B, mirror of Bridge A', 'Bridge C, NOT ON PLOT']);
    expect(weights.rows[0]).toEqual(['Bridge A', '4', '300*', '10*', '310*']);
    const screen = renderToStaticMarkup(<RiggingSummary rows={[]} bridges={table} bridgeWeights={weights} />);
    const print = renderToStaticMarkup(<PrintSheet doc={doc} model={sheetModel(doc, false)} footer="" checks={0} />);
    const printed = /<table class="as-table as-table-second" data-testid="print-bridge-weights">[\s\S]*?<\/table>/.exec(print)?.[0] ?? '';
    const pdf = drawTexts(layoutRiggingPage({ rows: [], fixations: [], bridges: table, bridgeWeights: weights, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(screen).toContain(BRIDGE_WEIGHTS_NOTE);
    expect(print).toContain(BRIDGE_WEIGHTS_NOTE);
    expect(pdf.join(' ')).toContain(BRIDGE_WEIGHTS_NOTE);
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

  it('fits every cell and heading in its column, with the Additional column and without, when cut by the same clip as the print view and the PDF', () => {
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
        const t = bridgeTable(cableBridges(typed, 'Stg'), NOT_STATED);
        expect(t.columns.includes('Additional (kg)')).toBe(extra);
        for (const [k, h] of t.columns.entries()) expect(clipRiggingCell(h, t.widthsMm[k]!, true, estimateWidth, 7)).toBe(h);
        for (const r of t.rows) for (const [k, c] of r.entries()) expect(clipRiggingCell(c, t.widthsMm[k]!, false, estimateWidth, 7)).toBe(c);
      }
    }
  });

  it('leaves the table out when there are none, and has no Additional column when none is typed', () => {
    expect(renderToStaticMarkup(<RiggingSummary rows={[]} />)).not.toContain(BRIDGE_TABLE_TITLE);
    const none = drawTexts(layoutRiggingPage({ rows: [], fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(none).not.toContain(BRIDGE_TABLE_TITLE);
    expect(bridgeTable(cableBridges(bridgeDoc(false).cableBridges), NOT_STATED).columns).not.toContain('Additional (kg)');
  });

  it('says in the footnotes that the loads are a guide, only when a bridge is listed, and counts its stars as typed values', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    expect(riggingFootnotes(true, true)).toContain(BRIDGE_GUIDE_SENTENCE);
    expect(riggingFootnotes(true)).not.toContain(BRIDGE_GUIDE_SENTENCE);
    expect(riggingFootnotes(false)).toEqual(['X, Y and Z are as the report prints them, with no ground offset taken off.']);
    expect(riggingFootnotes(false, true).slice(0, 2)).toEqual([
      'X, Y and Z in the Soundvision tables are as the report prints them, with no ground offset taken off.',
      'X, Y and Z in the cable bridge table are typed, or worked out from what is typed. Z is the typed height, with no ground offset taken off.',
    ]);
    expect(riggingFootnotes(false, true)).toContain(BRIDGE_WEIGHTS_NOTE);
    expect(riggingFootnotes(false)).not.toContain(BRIDGE_WEIGHTS_NOTE);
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
    const table = bridgeTable(cableBridges(bridgeDoc().cableBridges), NOT_STATED);
    expect(pdf(table)).toContain('Cable bridge pickup loads use simple maths');
    expect(pdf(undefined)).not.toContain('Cable bridge pickup loads use simple maths');
  });
});

describe('the cable bridges box', () => {
  const preview = (d: Doc) =>
    renderToStaticMarkup(
      <RiggingPlotPreview doc={d} model={sheetModel(d, false)} locked={false} onJob={() => {}} onPlotPrinted={() => {}} onPlotShow={() => {}} onUnderlay={() => {}} onLayer={() => {}} onCablePicks={() => {}} onCustomPoints={() => {}} onCableBridges={() => {}} onPrintPlot={null} onDownloadPlotPdf={null} />,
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
    expect(html).toContain('with no ground offset taken off');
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
