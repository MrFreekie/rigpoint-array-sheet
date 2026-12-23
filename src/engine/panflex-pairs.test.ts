// Some enclosures print two Panflex pairs, "45/45 | 45/45". The text is wide enough to start left of its
// column heading, and it must still read as Panflex, give one label when the pairs match, and pair up
// with its mirror image.

import { describe, expect, it } from 'vitest';
import { renderReport, type RenderedSource } from '../testing/render-report';
import { panflexLabel } from './panflex';
import { parseSoundvision } from './parse';
import { findMirrors } from './symmetry';
import type { ReportDocument } from './types';

const DOCUMENT: ReportDocument = {
  version: '2026.3.1',
  author: 'Example Author',
  date: '2026/10/21',
  fileName: 'Example Show.xmlp',
  distanceUnit: 'm',
  weightUnit: 'kg',
};

function source(number: number, x: number, panflex: string): RenderedSource {
  return {
    number,
    name: `Array ${number}`,
    groups: [],
    configuration: 'vertical, flown array',
    orientation: 'vertical',
    mounting: 'flown',
    bumper: 'BAR',
    motors: 1,
    pickups: [{ which: 'front', position: 1, at: { x, y: 0, z: 10.25 } }],
    position: { x, y: 0, z: 10 },
    site: 0,
    azimuth: 0,
    dimensions: { x: 1.5, y: 1.3, z: 2.45 },
    bottomElevation: 7.83,
    topSite: 0,
    bottomSite: 0,
    weights: { total: 651, enclosures: 506, frontMotorLoad: 651, rearMotorLoad: null },
    cabinets: [{ number: 1, type: 'L1', angle: null, site: 0, topZ: 10, bottomZ: 8.99, panflex }],
    warnings: [],
  };
}

/** The report's Panflex column is right-aligned, so a wide value starts left of the heading (at x 473 here). */
const wideCells = (sources: RenderedSource[]) =>
  renderReport(DOCUMENT, sources).map((i) => (i.text.includes(' | ') ? { ...i, x: 465 } : i));

describe('two Panflex pairs on one enclosure', () => {
  it('reads them as Panflex and leaves the bottom height alone', () => {
    const r = parseSoundvision(wideCells([source(1, 1, '45/45 | 45/45')]));
    expect(r.problems).toEqual([]);
    expect(r.report.sources[0]?.cabinets[0]).toMatchObject({ bottomZ: 8.99, panflex: '45/45 | 45/45' });
  });

  it('gives one figure when the pairs match', () => {
    expect(panflexLabel('45/45 | 45/45', 1)?.text).toBe('90');
    expect(panflexLabel('35/45 | 35/45', 1)?.text).toBe('80 Off');
    expect(panflexLabel('45/35 | 45/35', 1)?.text).toBe('80 On');
  });

  it('gives no label when the pairs differ, so the card prints what the report states', () => {
    expect(panflexLabel('35/45 | 55/35', 1)).toBeNull();
    expect(panflexLabel('35/45 | wide', 1)).toBeNull();
  });

  it('pairs an array with its mirror image', () => {
    const r = parseSoundvision(wideCells([source(1, -1, '35/45 | 35/45'), source(2, 1, '45/35 | 45/35')]));
    expect([...findMirrors(r.report.sources)]).toEqual([[0, 1]]);
  });

  it('does not pair arrays whose Panflex figures were not swapped', () => {
    const r = parseSoundvision(wideCells([source(1, -1, '35/45 | 35/45'), source(2, 1, '35/45 | 35/45')]));
    expect([...findMirrors(r.report.sources)]).toEqual([]);
  });
});
