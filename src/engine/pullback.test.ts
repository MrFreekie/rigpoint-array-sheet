// A report can give a flown array a front pickup and a pullback pickup, with a "Pullback motor load". The pullback takes the rear
// slot, so its symbol, weight and patch work as the rear ones do, and it is named Pullback everywhere. The arrays here are invented.

import { describe, expect, it } from 'vitest';
import { openFileText, serialiseDoc } from '../files/array-file-io';
import { newDoc, withExtra } from '../files/doc';
import { cardContent, cardContext, factColumns } from '../print/card-content';
import { estimateWidth } from '../print/array-image';
import { plotContent } from '../print/plot-input';
import { layoutPlotPages, tableRow } from '../print/plot-layout';
import { renderReport, type RenderedSource } from '../testing/render-report';
import { extraKgFor, sheetModel } from '../ui/sheet-model';
import { trackExtras } from './extra-weight';
import { parseSoundvision } from './parse';
import { riggingRows } from './sheet';
import { findMirrors, isMirror } from './symmetry';
import type { ReportDocument } from './types';

const DOCUMENT: ReportDocument = { version: '2026.3.1', author: 'Example Author', date: '2026/10/21', fileName: 'Example Show.xmlp', distanceUnit: 'm', weightUnit: 'kg' };

function hang(number: number, name: string, x = 6): RenderedSource {
  return {
    number,
    name,
    groups: [],
    configuration: 'vertical, flown array',
    orientation: 'vertical',
    mounting: 'flown',
    bumper: 'BAR',
    motors: 2,
    pickups: [
      { which: 'front', position: 5, at: { x, y: 2.4, z: 11.5 } },
      { which: 'rear', pullback: true, position: 3, at: { x, y: 1.1, z: 8 } },
    ],
    position: { x, y: 2.5, z: 11.4 },
    site: 0,
    azimuth: 0,
    dimensions: { x: 1, y: 1.6, z: 3 },
    bottomElevation: 8.4,
    topSite: 0,
    bottomSite: 0,
    weights: { total: 400, enclosures: 360, frontMotorLoad: 250, rearMotorLoad: 150 },
    cabinets: [1, 2, 3].map((n) => ({ number: n, type: 'L2', angle: null, site: 0, topZ: 11 - n, bottomZ: 10 - n, panflex: null })),
    warnings: [],
  };
}

const read = (sources: RenderedSource[]) => parseSoundvision(renderReport(DOCUMENT, sources));

describe('a pullback pickup', () => {
  it('is read with its load and raises no check', () => {
    const r = read([hang(1, 'Hang A')]);
    expect(r.problems).toEqual([]);
    const a = r.report.sources[0]!;
    expect(a.pickups[1]).toEqual({ which: 'rear', pullback: true, position: 3, at: { x: 6, y: 1.1, z: 8 } });
    expect('pullback' in a.pickups[0]!).toBe(false);
    expect([a.weights.frontMotorLoad, a.weights.rearMotorLoad]).toEqual([250, 150]);
  });

  it('is named Pullback on the card, the rigging summary and the plot, with no spacing', () => {
    const doc = newDoc(read([hang(1, 'Hang A')]), 'x.pdf');
    const model = sheetModel(doc, false);
    const card = cardContent(model.entries[0]!, cardContext(doc));
    expect(card.facts).toContainEqual(['Pullback motor load', '150 kg']);
    expect(cardContent(model.entries[0]!, cardContext(doc)).facts.map(([name]) => name)).toContain('Front motor load');
    expect(factColumns(card.facts).left.concat(factColumns(card.facts).right).map(([name]) => name).join()).toContain('Front motor load,Pullback motor load');
    expect(card.facts.find(([name]) => name === 'Pickups')?.[1]).toBe('Front 5, Pullback 3');
    expect(riggingRows(model.sources).map((r) => [r.location, r.load])).toEqual([['Front', 250], ['Pullback', 150]]);
    const plot = plotContent(doc, model)!;
    expect(plot.points.map((p) => tableRow(p, plot.symbolValues)[2])).toEqual(['Front', 'Pullback']);
    expect(plot.points.map((p) => p.spacing)).toEqual([null, null]);
    // The plot's narrow table prints the whole word. The estimate is wider than the real fonts, so it errs towards cutting.
    const drawn = layoutPlotPages({ ...plot, footer: () => '' }, estimateWidth).flatMap((page) => page.ops).flatMap((op) => (op.op === 'text' ? [op.text] : []));
    expect(drawn).toContain('Pullback');
  });

  it('is marked beside its point on the plot drawing', () => {
    const doc = newDoc(read([hang(1, 'Hang A')]), 'x.pdf');
    const plot = plotContent(doc, sheetModel(doc, false))!;
    const drawn = layoutPlotPages({ ...plot, footer: () => '' }, estimateWidth).flatMap((page) => page.ops).flatMap((op) => (op.op === 'text' ? [op.text] : []));
    expect(drawn).toContain('PA2  150 kg Pullback');
    expect(drawn).toContain('PA1  250 kg');
  });

  it('pairs with its mirror without swapping the two loads', () => {
    const { report } = read([hang(1, 'Hang A'), hang(2, 'Hang B', -6)]);
    const [a, b] = report.sources;
    expect(isMirror(a!, b!)).toBe(true);
    expect(findMirrors(report.sources).size).toBeGreaterThan(0);
    const doc = withExtra(newDoc(read([hang(1, 'Hang A'), hang(2, 'Hang B', -6)]), 'x.pdf'), 0, 'rear', '10');
    const extra = extraKgFor(doc, sheetModel(doc, false));
    expect([extra(0, 'rear'), extra(1, 'rear'), extra(1, 'front')]).toEqual([10, 10, null]);
  });

  it('does not pair a pullback with a rear pickup', () => {
    const rear = hang(2, 'Hang B', -6);
    const { report } = read([hang(1, 'Hang A'), { ...rear, pickups: [rear.pickups[0]!, { which: 'rear', position: 3, at: { x: -6, y: 1.1, z: 8 } }] }]);
    expect(isMirror(report.sources[0]!, report.sources[1]!)).toBe(false);
  });

  it('is not read beside a rear pickup, which no report has shown, and says so', () => {
    const three = hang(1, 'Hang A');
    three.pickups = [three.pickups[0]!, { which: 'rear', position: 2, at: { x: 6, y: 1.5, z: 11.5 } }, three.pickups[1]!];
    const { problems, report } = read([three]);
    expect(report.sources[0]!.pickups.map((p) => p.pullback)).toEqual([undefined, undefined]);
    expect(problems.some((p) => p.message.includes('Pullback pickup position'))).toBe(true);
    expect(problems.some((p) => p.message.includes('Pullback motor load'))).toBe(true);
  });

  it('loses a typed weight when a new report has a rear pickup in its place', () => {
    const saved = read([hang(1, 'Hang A')]).report;
    const next = hang(1, 'Hang A');
    next.pickups = [next.pickups[0]!, { which: 'rear', position: 3, at: next.pickups[1]!.at }];
    const t = trackExtras(saved, read([next]).report, { 0: { front: '', rear: '12' } });
    expect(t.reset).toEqual([{ array: 'Hang A', side: 'pullback', weight: '12' }]);
  });

  it('is refused in a saved file when the mark is not true', () => {
    const file = JSON.parse(serialiseDoc(newDoc(read([hang(1, 'Hang A')]), 'x.pdf'), '0.1.0', new Date('2026-12-23T10:00:00.000Z')));
    file.report.sources[0].pickups[1].pullback = false;
    expect(() => openFileText(JSON.stringify(file), null)).toThrow(/Pullback mark/);
  });

  it('is saved and comes back, and a version 34 file still opens', () => {
    const doc = newDoc(read([hang(1, 'Hang A')]), 'x.pdf');
    const text = serialiseDoc(doc, '0.1.0', new Date('2026-12-23T10:00:00.000Z'));
    expect(JSON.parse(text).format).toBe('arraysheet/37');
    expect(openFileText(text, null).doc.result.report.sources[0]!.pickups[1]!.pullback).toBe(true);
    const plain = hang(1, 'Hang A');
    plain.pickups = [plain.pickups[0]!];
    const old = serialiseDoc(newDoc(read([{ ...plain, motors: 1 }]), 'x.pdf'), '0.1.0', new Date('2026-12-23T10:00:00.000Z')).replace('arraysheet/37', 'arraysheet/34');
    expect(openFileText(old, null).doc.result.report.sources).toHaveLength(1);
  });
});
