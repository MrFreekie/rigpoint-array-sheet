// The label prefixes of Settings in every output, and the height of a custom point.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { cableBridges, newBridgePickup, newCableBridge } from '../engine/cable-bridges';
import { newCablePick, newCustomPoint, type CablePick, type CustomPoint } from '../engine/extra-points';
import { riggingRows } from '../engine/sheet';
import { parseFixture } from '../testing/fixtures';
import { helveticaMeasure } from '../testing/helvetica';
import { NOT_STATED } from '../ui/format';
import { CustomPointsDialog } from '../ui/PointsDialogs';
import { newDoc, withCableBridges, withCablePicks, withCustomPoints, type Doc } from '../ui/document';
import { RiggingSummary } from '../ui/RiggingSummary';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, type DrawOp } from './array-image';
import { layoutRiggingPage } from './pdf-layout';
import { PrintSheet } from './PrintSheet';
import { plotDxf } from './plot-dxf';
import { plotContent, pointLabelOf, pointRowsOf } from './plot-input';
import { layoutPlotPages, type PlotOp } from './plot-layout';
import { qrMatrix } from './qr';

const plotTexts = (ops: PlotOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
const drawTexts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

/** Fixture E with one cable pick, one cable bridge of 300 kg and two custom points, one with a height; every prefix changed. */
function doc(prefixes = { prefixPa: 'RA', prefixCp: 'Q', prefixCb: 'BR2', prefixCustom: 'X' }): Doc {
  const base = newDoc(parseFixture('e'), 'e.pdf');
  const index = (name: string) => base.result.report.sources.findIndex((s) => s.name === name);
  const picks: CablePick[] = [{ ...newCablePick(), a: { array: index('YZ Sym of YZ Sym of Left'), pickup: 'pair' }, b: { array: index('Copy of YZ Sym of Left'), pickup: 'pair' }, weight: '150' }];
  const points: CustomPoint[] = [{ ...newCustomPoint(), name: 'FOH', x: '0', y: '-14', z: '4.2' }, { ...newCustomPoint(), x: '3', y: '2' }];
  const bridge = { ...newCableBridge(), x: '-6', y: '-8', weight: '300', pickups: [newBridgePickup(), newBridgePickup(), newBridgePickup()] };
  const out = withCableBridges(withCustomPoints(withCablePicks(base, picks), points), [bridge]);
  return { ...out, job: { ...out.job, ...prefixes } };
}

describe('the label prefixes in the outputs', () => {
  const d = doc();
  const model = sheetModel(d, false);
  const content = plotContent(d, model)!;

  it('rename the pickups, cable picks, bridge pickups and unnamed custom points on the plot, from the one source', async () => {
    // Measured in Helvetica, as the PDF is: the estimate is wider than the font, and would cut the height from the Array column.
    const pages = layoutPlotPages({ ...content, footer: () => '' }, await helveticaMeasure());
    const t = pages.flatMap((p) => plotTexts(p.ops));
    expect(content.points.map((p) => p.label).slice(0, 2)).toEqual(['RA1', 'RA2']);
    expect(t).toContain('RA1');
    expect(t).toContain('Q1  150* kg');
    expect(t.some((x) => /^BR2[123] {2}/.test(x))).toBe(true);
    expect(t).toContain('X1');
    expect(t).toContain('FOH');
    expect(t.some((x) => /^(PA|CP|CB)\d/.test(x))).toBe(false);
    // The Array column of the table says which custom point has a height, over more than one line.
    expect(t.some((x) => x.includes('4.20*'))).toBe(true);
  });

  it('rename them in the DXF, with the custom point at its typed height', () => {
    const text = plotDxf({ ...content, footer: () => '' }, estimateWidth)!;
    const lines = [...text.matchAll(/\r\n1\r\n([^\r]*)/g)].map((m) => m[1]);
    expect(lines.some((l) => l?.startsWith('RA1 '))).toBe(true);
    expect(lines.some((l) => l?.startsWith('Q1 '))).toBe(true);
    expect(lines.some((l) => /^BR2\d/.test(l ?? ''))).toBe(true);
    expect(lines.some((l) => l?.startsWith('X1'))).toBe(true);
    expect(lines.some((l) => /^(PA|CP|CB)\d/.test(l ?? ''))).toBe(false);
    // The symbol of FOH stands at 4200 mm, and the point with no height at 0.
    expect(text).toMatch(/8\r\nCUSTOM_POINTS\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n4200\r\n/);
    expect(text).toMatch(/8\r\nCUSTOM_POINTS\r\n10\r\n[-\d.]+\r\n20\r\n[-\d.]+\r\n30\r\n0\r\n/);
  });

  it('rename them in the summary tables on screen, in the print view and in the PDF, and show the height with a star', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const rows = riggingRows(model.sources, model.live, () => null, pointLabelOf(model, d.job.prefixPa));
    expect(rows.some((r) => r.point.startsWith('RA'))).toBe(true);
    const points = pointRowsOf(d, model);
    expect(points.map((r) => r[0])).toEqual(['Q1', 'FOH', 'X1']);
    expect(points[1]?.[6]).toBe('4.20*');
    expect(points[2]?.[6]).toBe(NOT_STATED);
    expect(points[0]?.[6]).toBe(NOT_STATED);
    const bridges = cableBridges(d.cableBridges, d.job.prefixCb);
    expect(bridges[0]?.pickups.map((p) => p.label)).toEqual(['BR21', 'BR22', 'BR23']);
    const screen = renderToStaticMarkup(<RiggingSummary rows={rows} points={points} />);
    expect(screen).toContain('>Q1<');
    expect(screen).toContain('>4.20*<');
    expect(screen).toContain('>Z (m)<');
    const print = renderToStaticMarkup(<PrintSheet doc={d} model={model} footer="" checks={0} />);
    expect(print).toContain('>Q1<');
    expect(print).toContain('>BR21<');
    expect(print).not.toContain('>PA1<');
    const pdf = drawTexts(layoutRiggingPage({ rows, fixations: [], points, subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops);
    expect(pdf).toContain('Q1');
    expect(pdf).toContain('4.20*');
  });

  it('flag a label that two points share, in the summary and in the custom points box, without blocking', () => {
    // A custom point named q1 is the cable pick Q1 in another case.
    const clash = withCustomPoints(d, [{ ...newCustomPoint(), name: 'q1', x: '3', y: '2' }]);
    const rows = pointRowsOf(clash, sheetModel(clash, false));
    expect(rows.map((r) => r[7])).toEqual(['Label also used for another point', 'Label also used for another point']);
    expect(pointRowsOf(d, model).some((r) => r.join(' ').includes('Label also used'))).toBe(false);
    const placed = plotContent(clash, sheetModel(clash, false))!.extras!;
    const box = (labels: string[], pts = clash.customPoints) => renderToStaticMarkup(<CustomPointsDialog points={pts} placed={placed} otherLabels={labels} symbolValues={clash.symbolValues} locked={false} onChange={() => {}} onClose={() => {}} />);
    const html = box([]);
    expect(html).toContain('data-testid="custom-name-warning"');
    expect(html).toContain('role="status"');
    expect(html).toContain('The label q1 is used for more than one point on the plot.');
    // A name that is an array pickup's label is flagged too, ignoring case.
    const pa = withCustomPoints(d, [{ ...newCustomPoint(), name: 'ra1', x: '3', y: '2' }]);
    const paPlaced = plotContent(pa, sheetModel(pa, false))!.extras!;
    const paBox = renderToStaticMarkup(<CustomPointsDialog points={pa.customPoints} placed={paPlaced} otherLabels={['RA1']} symbolValues={pa.symbolValues} locked={false} onChange={() => {}} onClose={() => {}} />);
    expect(paBox).toContain('The label ra1 is used for more than one point');
    const own = renderToStaticMarkup(<CustomPointsDialog points={d.customPoints} placed={content.extras!} otherLabels={[]} symbolValues={d.symbolValues} locked={false} onChange={() => {}} onClose={() => {}} />);
    expect(own).not.toContain('custom-name-warning');
  });
});
