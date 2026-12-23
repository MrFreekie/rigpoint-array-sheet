// L Series enclosures take a feeder and no way (owner's ruling, 2026-12-23), so an array of them has no Way column. The arrays here are invented.

import { describe, expect, it } from 'vitest';
import { newDoc } from '../files/doc';
import { cardContent, cardContext } from '../print/card-content';
import { renderReport, type RenderedSource } from '../testing/render-report';
import { sheetModel } from '../ui/sheet-model';
import { parseSoundvision } from './parse';
import { hasNoWay } from './patch';
import type { ReportDocument } from './types';

const DOCUMENT: ReportDocument = { version: '2026.3.1', author: 'Example Author', date: '2026/10/21', fileName: 'Example Show.xmlp', distanceUnit: 'm', weightUnit: 'kg' };

function hang(types: readonly string[]): RenderedSource {
  return {
    number: 1,
    name: 'Hang A',
    groups: [],
    configuration: 'vertical, flown array',
    orientation: 'vertical',
    mounting: 'flown',
    bumper: 'BAR',
    motors: 1,
    pickups: [{ which: 'front', position: 1, at: { x: 6, y: 0, z: 10.25 } }],
    position: { x: 6, y: 0, z: 10 },
    site: 0,
    azimuth: 0,
    dimensions: { x: 1.5, y: 1.3, z: 2.45 },
    bottomElevation: 7.5,
    topSite: 0,
    bottomSite: 0,
    weights: { total: 651, enclosures: 506, frontMotorLoad: 651, rearMotorLoad: null },
    cabinets: types.map((type, i) => ({ number: i + 1, type, angle: null, site: 0, topZ: 10 - i, bottomZ: 9 - i, panflex: null })),
    warnings: [],
  };
}

const card = (types: readonly string[]) => {
  const parsed = parseSoundvision(renderReport(DOCUMENT, [hang(types)]));
  const doc = { ...newDoc(parsed, 'x.pdf'), patches: { 0: types.map(() => ({ feeder: '4', way: '7', ip: '', output: '' as const })) } };
  return cardContent(sheetModel(doc, false).entries[0]!, cardContext(doc));
};

describe('Way on L Series arrays', () => {
  it('knows the types that take no way', () => {
    for (const types of [['L2'], ['L2D'], ['L1'], ['L1D'], ['L2', 'L2D'], ['L1', 'L1D']]) expect(hasNoWay(types)).toBe(true);
    for (const types of [['K2'], ['KARA II'], ['L2', 'KARA II'], []]) expect(hasNoWay(types)).toBe(false);
  });

  it.each([['L2'], ['L2D'], ['L1'], ['L1D']])('prints a Feeder and no Way for %s, keeping the typed feeder', (type) => {
    const c = card([type, type]);
    expect(c.columns).toContain('Feeder');
    expect(c.columns).not.toContain('Way');
    expect(c.rows[0]).toHaveLength(c.columns.length);
    expect(c.rows[0]![c.columns.indexOf('Feeder')]).toBe('4');
    expect(c.rows[0]).not.toContain('7');
  });

  it('keeps the Way column for other enclosures', () => {
    const c = card(['K2', 'K2']);
    expect(c.rows[0]![c.columns.indexOf('Way')]).toBe('7');
  });
});
