// An enclosure that prints two or four Panflex pairs takes that many lines of the card table, one figure on each.

import { describe, expect, it } from 'vitest';
import { parseSoundvision } from '../engine/parse';
import type { ReportDocument } from '../engine/types';
import { newDoc } from '../files/doc';
import { renderReport, type RenderedSource } from '../testing/render-report';
import { sheetModel } from '../ui/sheet-model';
import { cardContent, cardContext, PANFLEX_NOTE } from './card-content';
import { layoutPocketCard } from './pdf-layout';

const DOCUMENT: ReportDocument = { version: '2026.3.1', author: 'Example Author', date: '2026/10/21', fileName: 'Example Show.xmlp', distanceUnit: 'm', weightUnit: 'kg' };

function card(...panflex: string[]) {
  const source: RenderedSource = {
    number: 1,
    name: 'Array 1',
    groups: [],
    configuration: 'vertical, flown array',
    orientation: 'vertical',
    mounting: 'flown',
    bumper: 'BAR',
    motors: 1,
    pickups: [{ which: 'front', position: 1, at: { x: 1, y: 0, z: 10.25 } }],
    position: { x: 1, y: 0, z: 10 },
    site: 0,
    azimuth: 0,
    dimensions: { x: 1.5, y: 1.3, z: 2.45 },
    bottomElevation: 7.83,
    topSite: 0,
    bottomSite: 0,
    weights: { total: 651, enclosures: 506, frontMotorLoad: 651, rearMotorLoad: null },
    cabinets: panflex.map((p, i) => ({ number: i + 1, type: 'BOX', angle: null, site: 0, topZ: 10 - i, bottomZ: 9 - i, panflex: p })),
    warnings: [],
  };
  const doc = newDoc(parseSoundvision(renderReport(DOCUMENT, [source])), 'x.pdf');
  return cardContent(sheetModel(doc, false).entries[0]!, cardContext(doc));
}

const panflexCells = (c: ReturnType<typeof card>) => c.rows.map((r) => r[c.columns.indexOf('Panflex')]);
const measure = (text: string, size: number) => text.length * size * 0.5;

describe('the Panflex cell of an enclosure with more than one pair', () => {
  it('holds one figure for each pair, in the order printed, also when they match', () => {
    expect(panflexCells(card('45/45 | 45/45', '55/55 | 55/55 | 60/60 | 70/70'))).toEqual(['90\n90', '110\n110\n120\n140']);
  });

  it('says On or Off for each uneven pair and explains it', () => {
    const c = card('35/55 | 35/55 | 60/60 | 70/70');
    expect(panflexCells(c)).toEqual(['90 Off\n90 Off\n120\n140']);
    expect(c.panflexNote).toBe(PANFLEX_NOTE);
  });

  it('keeps one line for a single pair', () => {
    expect(panflexCells(card('55/55'))).toEqual(['110']);
  });

  it('makes the row one line taller for each extra pair and draws each figure', () => {
    const one = layoutPocketCard(card('55/55'), measure);
    const four = layoutPocketCard(card('55/55 | 55/55 | 60/60 | 70/70'), measure);
    expect(four.height - one.height).toBeCloseTo(3 * 10.546875, 3);
    const texts = four.ops.flatMap((o) => (o.op === 'text' ? [o] : []));
    const figures = texts.filter((o) => ['110', '120', '140'].includes(o.text));
    expect(figures.map((o) => o.text)).toEqual(['110', '110', '120', '140']);
    // The type sits in the middle of the four lines.
    const no = texts.find((o) => o.text === 'BOX')!;
    expect(no.y).toBeCloseTo((figures[0]!.y + figures[3]!.y) / 2, 3);
  });
});
