// Cable picks and custom points on the rigging plot, in the DXF, on the rigging summary and in the plot controls.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { newCablePick, newCustomPoint, POINT_TABLE_TITLE, pointTableRows, type CablePick, type CustomPoint } from '../engine/extra-points';
import { parseFixture } from '../testing/fixtures';
import { NOT_STATED } from '../ui/format';
import { newDoc, withCablePicks, withCustomPoints, type Doc } from '../ui/document';
import { CablePicksDialog } from '../ui/PointsDialogs';
import { RiggingPlotPreview } from '../ui/RiggingPlotPreview';
import { RiggingSummary } from '../ui/RiggingSummary';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, type DrawOp } from './array-image';
import { layoutRiggingPage } from './pdf-layout';
import { plotDxf } from './plot-dxf';
import { extraPointsOf, plotContent } from './plot-input';
import { CABLE_PICK_ROW_TEXT, layoutPlotPages, plotPageCount, plotRowCount, tableNameLines, type PlotOp } from './plot-layout';
import { qrMatrix } from './qr';

const plotTexts = (ops: PlotOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
const drawTexts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

/** Fixture E with one mirrored cable pick between the right hang and the centre, one that cannot be placed, and two custom points. */
function typedDoc(): Doc {
  const doc = newDoc(parseFixture('e'), 'e.pdf');
  const index = (name: string) => doc.result.report.sources.findIndex((s) => s.name === name);
  const picks: CablePick[] = [
    { ...newCablePick(), a: { array: index('YZ Sym of YZ Sym of Left'), pickup: 'pair' }, b: { array: index('Copy of YZ Sym of Left'), pickup: 'pair' }, weight: '150', mirror: true, notes: 'Multicore' },
    newCablePick(),
  ];
  const points: CustomPoint[] = [
    { ...newCustomPoint(), name: 'FOH', x: '0', y: '-14', weight: '80', notes: 'Delay feed' },
    { ...newCustomPoint(), x: '3', y: '2' },
  ];
  return withCustomPoints(withCablePicks(doc, picks), points);
}

const plotOf = (doc: Doc) => {
  const content = plotContent(doc, sheetModel(doc, false))!;
  return { content, pages: layoutPlotPages({ ...content, footer: () => '' }, estimateWidth) };
};

describe('the rigging plot with cable picks and custom points', () => {
  it('labels each placed point with its weight, leaves the one not placed off, and adds them to the table after the pickups', () => {
    const { content, pages } = plotOf(typedDoc());
    const t = plotTexts(pages[0]!.ops);
    expect(t).toContain('CP1  150* kg');
    expect(t).toContain('CP2  150* kg');
    expect(t).toContain('FOH  80* kg');
    expect(t).toContain('C1');
    expect(t.some((x) => x.startsWith('CP3'))).toBe(false);
    // The Array column holds the name on one or two lines, so it is read as one piece however it is wrapped, and never cut. The sentence
    // above the first table moves its last row on to the next page, so the table is read over every page.
    const all = pages.flatMap((p) => plotTexts(p.ops));
    const kind = tableNameLines(CABLE_PICK_ROW_TEXT, estimateWidth);
    expect(kind).toEqual(['Cable pick']);
    expect(all).not.toContain('Auto cable pick');
    for (const line of kind) expect(all).toContain(line);
    const custom = tableNameLines('Custom point', estimateWidth);
    expect(custom.join(' ')).toBe('Custom point');
    for (const line of custom) expect(all).toContain(line);
    expect(all).toContain('-14.00*');
    expect(plotRowCount(content)).toBe(content.points.length + 4);
    // The pickup loads and array totals are untouched: the weight is shown only.
    const plain = plotOf(newDoc(parseFixture('e'), 'e.pdf')).content;
    expect(content.points).toEqual(plain.points);
    expect(content.arrays).toEqual(plain.arrays);
  });

  it('draws the lines a cable pick is found from, faint and dashed, and names them in the key', () => {
    const { pages } = plotOf(typedDoc());
    const dashed = pages[0]!.ops.filter((o) => o.op === 'line' && o.color === 'grey' && o.dash !== undefined && o.width === 0.12);
    // Four lines to CP1, four to its mirror, and one in the key.
    expect(dashed.length).toBe(9);
    expect(plotTexts(pages[0]!.ops).join(' ')).toContain('Lines an auto cable pick is found from');
    expect(plotTexts(plotOf(withCablePicks(typedDoc(), [])).pages[0]!.ops).join(' ')).not.toContain('Lines an auto cable pick is found from');
  });

  it('counts the points in the pages the table needs', () => {
    const doc = newDoc(parseFixture('e'), 'e.pdf');
    const many = withCustomPoints(doc, Array.from({ length: 20 }, (_, i) => ({ ...newCustomPoint(), x: String(i), y: '1' })));
    const { content, pages } = plotOf(many);
    expect(plotRowCount(content)).toBe(32);
    expect(pages).toHaveLength(plotPageCount(32));
    expect(pages).toHaveLength(2);
    expect(plotTexts(pages[1]!.ops)).toContain('C20');
  });
});

describe('a point far from the arrays', () => {
  it('stays in the table and the page count, and sets the scale like any other point', () => {
    const doc = newDoc(parseFixture('e'), 'e.pdf');
    const plain = plotOf(doc).pages[0]!.plan!;
    const far = withCustomPoints(doc, [{ ...newCustomPoint(), name: 'FAR', x: '5000', y: '0' }]);
    const { content, pages } = plotOf(far);
    expect(pages).toHaveLength(plotPageCount(plotRowCount(content)));
    expect(plotTexts(pages[0]!.ops)).toContain('FAR');
    expect(pages[0]!.plan!.mmPerM).toBeLessThan(plain.mmPerM);
  });

  it('keeps the lines of a cable pick inside the frame when the plot cannot fit and its pickups are left off', () => {
    const doc = withCustomPoints(newDoc(parseFixture('e'), 'e.pdf'), [
      { ...newCustomPoint(), x: '-1000', y: '0' },
      { ...newCustomPoint(), x: '2000', y: '0' },
    ]);
    const content = plotContent(doc, sheetModel(doc, false))!;
    const pick = { ref: { kind: 'pick' as const, i: 0, twin: false }, label: 'CP1', kind: 'cable' as const, at: { x: 500, y: 0 }, shape: 'half' as const, weight: null, notes: '', madeFrom: 'PA1/PA2', guides: [[{ x: 0, y: 10.62 }, { x: 500, y: 0 }]] as [{ x: number; y: number }, { x: number; y: number }][] };
    const page = layoutPlotPages({ ...content, extras: [...(content.extras ?? []), pick], footer: () => '' }, estimateWidth)[0]!;
    // The plot does not fit, so the arrays are left off, but the pick is in the frame.
    expect(page.plan!.keptArrays).toEqual([]);
    expect(plotTexts(page.ops)).toContain('CP1');
    const { ox, oy, mmPerM, frame } = page.plan!;
    const atPick = (x: number, y: number) => Math.abs(x - (ox + 500 * mmPerM)) < 0.01 && Math.abs(y - oy) < 0.01;
    const guides = page.ops.filter((o) => o.op === 'line' && o.color === 'grey' && o.dash !== undefined && (atPick(o.x1, o.y1) || atPick(o.x2, o.y2)));
    expect(guides.length).toBe(1);
    const g = guides[0]!;
    if (g.op !== 'line') throw new Error('not a line');
    // It runs from the left edge of the frame, where the line from PA1 comes in, to the pick.
    expect(g.x1).toBeCloseTo(frame.x0, 6);
    expect(g.y1).toBeGreaterThan(frame.y0);
    expect(g.y1).toBeLessThan(frame.y1);
    expect(atPick(g.x2, g.y2)).toBe(true);
  });
});

describe('the DXF with cable picks and custom points', () => {
  it('puts the symbols, the lines they are found from and the custom points on layers of their own, at full size', () => {
    const { content } = plotOf(typedDoc());
    const text = plotDxf({ ...content, footer: () => '' }, estimateWidth)!;
    for (const layer of ['CABLE_PICKS', 'CUSTOM_POINTS', 'CABLE_PICK_LINES']) expect(text).toContain(`\r\n8\r\n${layer}\r\n`);
    // A line from a pickup of the right hang to CP1 at 0, 4990 mm.
    expect(text).toMatch(/8\r\nCABLE_PICK_LINES\r\n10\r\n7840\r\n20\r\n7090\r\n30\r\n0\r\n11\r\n0\r\n21\r\n4990\r\n/);
    expect(text).toContain('CP1  150* kg');
  });

  it('says that a custom point with a Z typed carries height, and says nothing when none does', () => {
    const noted = (doc: Doc) => {
      const text = plotDxf({ ...plotOf(doc).content, footer: () => '' }, estimateWidth)!;
      return [...text.matchAll(/\r\n1\r\n([^\r]*)/g)].map((m) => m[1]).join(' ');
    };
    expect(noted(typedDoc())).not.toContain('carry height');
    const withZ = withCustomPoints(typedDoc(), [{ ...newCustomPoint(), name: 'FOH', x: '0', y: '-14', z: '4.2' }]);
    expect(noted(withZ)).toContain('Only the custom points with a Z typed carry height, in millimetres from the Soundvision zero as typed, with no build level offset taken off. Everything else is at height 0.');
  });
});

describe('the rigging summary with cable picks and custom points', () => {
  const doc = typedDoc();
  const rows = pointTableRows(extraPointsOf(doc, sheetModel(doc, false)), doc.symbolValues, NOT_STATED);

  it('lists every point, the one not placed with the reason', () => {
    expect(rows.map((r) => r[0])).toEqual(['CP1', 'CP2', 'CP3', 'FOH', 'C1']);
    expect(rows[0]).toEqual(['CP1', 'PA3/PA4 with PA1/PA2', '0.5 t', '150*', '0.00*', '4.99*', NOT_STATED, 'Multicore']);
    expect(rows[1]?.[1]).toBe('Mirror of CP1');
    expect(rows[2]).toEqual(['CP3', NOT_STATED, '0.5 t', NOT_STATED, NOT_STATED, NOT_STATED, NOT_STATED, 'Not placed: choose both lines']);
  });

  it('shows the table on screen and in the PDF, and leaves it out when there are none', () => {
    const html = renderToStaticMarkup(<RiggingSummary rows={[]} points={rows} />);
    expect(html).toContain(POINT_TABLE_TITLE);
    expect(html).toContain('Delay feed');
    expect(renderToStaticMarkup(<RiggingSummary rows={[]} />)).not.toContain(POINT_TABLE_TITLE);
    const page = layoutRiggingPage({ rows: [], fixations: [], points: rows, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth);
    const t = drawTexts(page.ops);
    expect(t).toContain(POINT_TABLE_TITLE);
    expect(t).toContain('Made from');
    expect(t).toContain('FOH');
    expect(drawTexts(layoutRiggingPage({ rows: [], fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops)).not.toContain(POINT_TABLE_TITLE);
  });
});

describe('the plot controls', () => {
  const preview = (d: Doc) =>
    renderToStaticMarkup(
      <RiggingPlotPreview doc={d} model={sheetModel(d, false)} locked={false} onJob={() => {}} onPlotPrinted={() => {}} onPlotShow={() => {}} onUnderlay={() => {}} onLayer={() => {}} onCablePicks={() => {}} onCustomPoints={() => {}} onCableBridges={() => {}} plotExport={{ footer: () => '', checks: 0, confirm: () => true }} onPrintPlot={null} onDownloadPlotPdf={null} />,
    );

  it('have an Auto cable picks and a Custom points button beside Venue, with how many each holds', () => {
    const plain = preview(newDoc(parseFixture('e'), 'e.pdf'));
    expect(plain).toContain('>Auto cable picks</button>');
    expect(plain).toContain('>Custom points</button>');
    const typed = preview(typedDoc());
    expect(typed).toContain('>Auto cable picks: 3</button>');
    expect(typed).toContain('>Custom points: 2</button>');
  });

  it('number the cable picks as the summary does when no array is on the plot', () => {
    const doc = typedDoc();
    const model = { ...sheetModel(doc, false), plottedSources: new Set<number>() };
    expect(plotContent(doc, model)).toBeNull();
    const html = renderToStaticMarkup(
      <CablePicksDialog picks={doc.cablePicks} points={[]} placed={[]} symbolValues={doc.symbolValues} locked={false} onChange={() => {}} onClose={() => {}} />,
    );
    const legends = [...html.matchAll(/<legend>([^<]*)<\/legend>/g)].map((m) => m[1]);
    expect(legends).toEqual(['CP1', 'CP3']);
    expect(extraPointsOf(doc, model).map((p) => p.label)).toEqual(['CP1', 'CP2', 'CP3', 'FOH', 'C1']);
    expect(html).toContain('Remove CP3');
  });
});
