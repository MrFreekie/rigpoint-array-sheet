// Expected values below were read by hand from the two sample Soundvision reports
// (fixtures/soundvision-a and -b, anonymised copies of the PDFs the owner supplied).
// The PDF is the source of truth: never edit an expected value to make a test pass. Raise it.

import { describe, expect, it } from 'vitest';
import { loadItems, parseFixture } from '../testing/fixtures';
import { renderReport } from '../testing/render-report';
import { parseSoundvision } from './parse';
import { flySheetColumn } from './sheet';
import { enclosureLabel, type ArraySource, type TextItem } from './types';

const a = parseFixture('a');
const b = parseFixture('b');
const c = parseFixture('c');
const d = parseFixture('d');
const e = parseFixture('e');

function find(result: typeof a, name: string): ArraySource {
  const s = result.report.sources.find((x) => x.name === name);
  if (!s) throw new Error(`No source called ${name}`);
  return s;
}

describe('report A (L and R mains, out hangs, subs, fills)', () => {
  it('reads cleanly with nothing to check', () => {
    expect(a.problems).toEqual([]);
    expect(a.ok).toBe(true);
  });

  it('reads the document heading', () => {
    expect(a.report.document).toEqual({
      version: '2026.3.1',
      author: 'Example Author',
      date: '2026/10/21',
      fileName: 'Example Arena - Example Show.xmlp',
      distanceUnit: 'm',
      weightUnit: 'kg',
    });
  });

  it('finds all 18 sources, in order', () => {
    expect(a.report.sources.map((s) => s.name)).toEqual([
      'KARA II L Main', 'KARA II R Main', 'KARA II L Out', 'KARA II R Out',
      'SB28 L Front', 'SB28 R Front', 'SB28 L Rear', 'SB28 R Rear',
      'X8 2', 'X8 3', 'X8 4', 'X8 5', 'X8 6', 'X8 7',
      'X12 A L', 'X12 B L', 'X12 B R', 'X12 A R',
    ]);
  });

  it('follows the group numbering', () => {
    expect(find(a, 'KARA II L Main').groups).toEqual(['ALL', 'MAINS & SUBS', 'MAINS']);
    expect(find(a, 'KARA II L Out').groups).toEqual(['ALL', 'MAINS & SUBS', 'OUT HANGS']);
    expect(find(a, 'SB28 R Rear').groups).toEqual(['ALL', 'MAINS & SUBS', 'SUBS']);
    expect(find(a, 'X8 2').groups).toEqual(['ALL', 'LIPFILL']);
    expect(find(a, 'X12 A R').groups).toEqual(['ALL', 'X12']);
  });

  it('reads the left main array', () => {
    const s = find(a, 'KARA II L Main');
    expect(s.configuration).toBe('vertical, flown array');
    expect(s.orientation).toBe('vertical');
    expect(s.mounting).toBe('flown');
    expect(s.bumper).toBe('M-BUMP+MBAR hole A');
    expect(s.motors).toBe(1);
    expect(s.pickups).toEqual([{ which: 'front', position: 6, at: { x: 10, y: 12.68, z: 9.51 } }]);
    expect(s.position).toEqual({ x: 10, y: 13.01, z: 9.4 });
    expect(s.site).toBe(3.8);
    expect(s.azimuth).toBe(0);
    expect(s.dimensions).toEqual({ x: 0.75, y: 1.09, z: 3.81 });
    expect(s.bottomElevation).toBe(5.75);
    expect(s.topSite).toBe(3.8);
    expect(s.bottomSite).toBe(-41.2);
    expect(s.weights).toEqual({ total: 414.2, enclosures: 383.2, frontMotorLoad: 414.2, rearMotorLoad: null });
    expect(s.warnings).toEqual([]);
  });

  it('reads the left main enclosure table', () => {
    const s = find(a, 'KARA II L Main');
    expect(s.cabinets).toHaveLength(15);
    expect(s.cabinets[0]).toEqual({ number: 1, type: 'KARA II', angle: 5, site: 3.8, topZ: 9.4, bottomZ: 9.15, panflex: '35/35' });
    expect(s.cabinets[1]).toEqual({ number: 2, type: 'KARA II', angle: 2, site: 1.8, topZ: 9.15, bottomZ: 8.9, panflex: '35/35' });
    expect(s.cabinets[2]).toEqual({ number: 3, type: 'KARA II', angle: 2, site: -0.2, topZ: 8.89, bottomZ: 8.64, panflex: '35/35' });
    expect(s.cabinets[6]).toEqual({ number: 7, type: 'KARA II', angle: 1, site: -7.2, topZ: 7.88, bottomZ: 7.63, panflex: '35/35' });
    expect(s.cabinets[14]).toEqual({ number: 15, type: 'KARA II', angle: 10, site: -41.2, topZ: 5.94, bottomZ: 5.75, panflex: '55/35' });
  });

  it('reads an out hang whose table runs onto the next page', () => {
    const s = find(a, 'KARA II L Out');
    expect(s.azimuth).toBe(25);
    expect(s.site).toBe(-0.8);
    expect(s.weights).toEqual({ total: 184.3, enclosures: 153.3, frontMotorLoad: 184.3, rearMotorLoad: null });
    expect(s.cabinets.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(s.cabinets[2]).toEqual({ number: 3, type: 'KARA II', angle: 7.5, site: -13.3, topZ: 8.89, bottomZ: 8.65, panflex: '35/55' });
    expect(s.cabinets[5]).toEqual({ number: 6, type: 'KARA II', angle: 10, site: -43.3, topZ: 8.2, bottomZ: 8.02, panflex: '35/55' });
  });

  it('keeps the sign of the right out hang azimuth and pickup', () => {
    const s = find(a, 'KARA II R Out');
    expect(s.azimuth).toBe(-25);
    expect(s.pickups[0]?.at).toEqual({ x: -17.36, y: 11.64, z: 9.53 });
  });

  it('reads a stacked sub with its Soundvision warnings', () => {
    const s = find(a, 'SB28 L Front');
    expect(s.configuration).toBe('horizontal, stacked array');
    expect(s.mounting).toBe('stacked');
    expect(s.bumper).toBeNull();
    expect(s.motors).toBeNull();
    expect(s.pickups).toEqual([]);
    expect(s.weights).toEqual({ total: 93, enclosures: null, frontMotorLoad: null, rearMotorLoad: null });
    expect(s.cabinets).toEqual([{ number: 1, type: 'SB28', angle: null, site: 0, topZ: 1.3, bottomZ: 0, panflex: null }]);
    expect(s.warnings).toEqual([
      { severity: 'WARNING', title: 'Tipping hazard', message: 'Change the site angle, rigging option, or number of enclosures.' },
      { severity: 'CAUTION', title: 'Tipping hazard', message: 'L-Acoustics recommends securing the array to the ground.' },
    ]);
  });

  it('reads the single-enclosure fills', () => {
    const x8 = find(a, 'X8 2');
    expect(x8.mounting).toBe('flown');
    expect(x8.weights.total).toBe(12);
    expect(x8.cabinets).toEqual([{ number: 1, type: 'X8', angle: null, site: 0, topZ: 2.13, bottomZ: 1.88, panflex: null }]);
    expect(find(a, 'X12 A L').weights.total).toBe(20);
  });

  it('does not take the acoustic settings for array information', () => {
    expect(JSON.stringify(a.report)).not.toMatch(/FIR|Air compensation|Zoom/);
  });
});

describe('report B (flown with two motors, ground stacks, no groups)', () => {
  it('reads cleanly with nothing to check', () => {
    expect(b.problems).toEqual([]);
    expect(b.ok).toBe(true);
  });

  it('finds 16 sources and no groups, numbered from 8', () => {
    expect(b.report.sources).toHaveLength(16);
    expect(b.report.sources[0]?.number).toBe(8);
    expect(b.report.sources.every((s) => s.groups.length === 0)).toBe(true);
  });

  it('reads a two-motor array', () => {
    const s = find(b, 'FL KARA II L');
    expect(s.bumper).toBe('M-BUMP+MBAR inv Hole A');
    expect(s.motors).toBe(2);
    expect(s.pickups).toEqual([
      { which: 'front', position: 16, at: { x: 7.5, y: 3.91, z: 8.71 } },
      { which: 'rear', position: 0, at: { x: 7.5, y: 3.08, z: 8.37 } },
    ]);
    expect(s.weights).toEqual({ total: 235.4, enclosures: 204.4, frontMotorLoad: 182.7, rearMotorLoad: 52.7 });
    expect(s.cabinets).toHaveLength(8);
    expect(s.cabinets[3]).toEqual({ number: 4, type: 'KARA II', angle: 10, site: 9.3, topZ: 7.79, bottomZ: 7.54, panflex: '55/55' });
    expect(s.cabinets[7]).toEqual({ number: 8, type: 'KARA II', angle: 10, site: -30.7, topZ: 6.79, bottomZ: 6.58, panflex: '55/55' });
  });

  it('reads a mixed ground stack listed top first, with blank angles on the subs', () => {
    const s = find(b, 'GS KARA II L');
    expect(s.mounting).toBe('stacked');
    expect(s.cabinets.map((c) => c.number)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(s.cabinets[0]).toEqual({ number: 6, type: 'KARA II', angle: 4, site: 1, topZ: 2.17, bottomZ: 1.92, panflex: '55/55' });
    expect(s.cabinets[4]).toEqual({ number: 2, type: 'SB18', angle: null, site: 0, topZ: 1.09, bottomZ: 0.54, panflex: null });
    expect(s.cabinets[5]).toEqual({ number: 1, type: 'SB18', angle: null, site: 0, topZ: 0.54, bottomZ: 0, panflex: null });
    expect(s.weights.total).toBe(233.2);
    expect(s.warnings).toEqual([
      { severity: 'CAUTION', title: 'Tipping hazard', message: 'L-Acoustics recommends securing the array to the ground.' },
    ]);
  });
});

describe('report C (K1, K2 and A15 arrays, nested groups, an HF stack)', () => {
  it('reads cleanly with nothing to check', () => {
    expect(c.problems).toEqual([]);
    expect(c.ok).toBe(true);
    expect(c.report.sources).toHaveLength(20);
  });

  it('follows deeper group nesting', () => {
    expect(find(c, 'K1 1 Left').groups).toEqual(['ALL', 'MAIN', 'K1']);
    expect(find(c, 'K2 Left').groups).toEqual(['ALL', 'MAIN', 'DELAY']);
    expect(find(c, 'KARA II 2').groups).toEqual(['ALL', 'MAIN', 'Fills', 'Sub Fill']);
    expect(find(c, 'K2 SR').groups).toEqual(['ALL', 'MAIN', 'Fills', 'VIP']);
  });

  it('reads a two-motor K1 array with large splays and a blank first angle', () => {
    const s = find(c, 'K1 1 Left');
    expect(s.bumper).toBe('K2-BUMP + 1xK2-BAR hole A');
    expect(s.motors).toBe(2);
    expect(s.pickups).toEqual([
      { which: 'front', position: 4, at: { x: 11.4, y: 2.16, z: 11.68 } },
      { which: 'rear', position: 21, at: { x: 11.4, y: 1.15, z: 11.78 } },
    ]);
    expect(s.position).toEqual({ x: 11.4, y: 2.2, z: 11.5 });
    expect(s.bottomElevation).toBe(6.35);
    expect(s.weights).toEqual({ total: 1332.6, enclosures: 1272, frontMotorLoad: 379.4, rearMotorLoad: 953.2 });
    expect(s.cabinets).toHaveLength(12);
    expect(s.cabinets[0]).toEqual({ number: 1, type: 'K1', angle: null, site: -6.5, topZ: 11.5, bottomZ: 11.07, panflex: null });
    expect(s.cabinets[1]).toEqual({ number: 2, type: 'K1', angle: 0.5, site: -7, topZ: 11.06, bottomZ: 10.63, panflex: null });
    expect(s.cabinets[11]).toEqual({ number: 12, type: 'K1', angle: 5, site: -41.5, topZ: 6.68, bottomZ: 6.35, panflex: null });
  });

  it('does not call the gaps between splayed K1 enclosures a reading problem', () => {
    expect(c.problems.some((p) => p.message.includes('top height'))).toBe(false);
  });

  it('reads a single-motor flown array and an HF stack with its warnings', () => {
    expect(find(c, 'K2 SR').motors).toBe(1);
    expect(find(c, 'K2 SR').weights.total).toBe(396.6);
    const hf = find(c, 'A15 WIDE Out SR');
    expect(hf.configuration).toBe('vertical, stacked array with HF right');
    expect(hf.mounting).toBe('stacked');
    expect(hf.warnings.map((w) => `${w.severity}: ${w.title}`)).toEqual([
      'WARNING: L-Acoustics does not allow this configuration.',
      'WARNING: Tipping hazard',
      'CAUTION: Tipping hazard',
    ]);
  });
});

describe('report D (flown arrays and ground-stacked subs laid out in columns)', () => {
  it('reads cleanly with nothing to check', () => {
    expect(d.problems).toEqual([]);
    expect(d.ok).toBe(true);
  });

  it('finds 8 sources and their mounting', () => {
    expect(d.report.sources.map((s) => s.name)).toEqual([
      '12 KARA II L',
      '12 KARA II R',
      '9 KARA II',
      '9 KARA II RIGHT',
      'SB28 L',
      'SB28 R',
      'X12 L',
      'X12 R',
    ]);
    expect(d.report.sources.map((s) => s.mounting)).toEqual(['flown', 'flown', 'flown', 'flown', 'stacked', 'stacked', 'flown', 'flown']);
  });

  it('reads a stacked sub array laid out in columns, keeping the column of each row', () => {
    const s = find(d, 'SB28 L');
    expect(s.groups).toEqual(['ALL', 'MAIN', 'SUB']);
    expect(s.orientation).toBe('horizontal');
    expect(s.weights.total).toBe(186);
    expect(s.cabinets).toEqual([
      { number: 1, column: 1, type: 'SB28', angle: null, site: 0, topZ: 1.3, bottomZ: 0, panflex: null },
      { number: 1, column: 2, type: 'SB28', angle: null, site: 0, topZ: 1.3, bottomZ: 0, panflex: null },
    ]);
    expect(find(d, 'SB28 R').cabinets.map((c) => c.column)).toEqual([1, 2]);
  });

  it('keeps the tipping hazard warning on the stacked subs', () => {
    for (const name of ['SB28 L', 'SB28 R']) {
      expect(find(d, name).warnings).toEqual([
        { severity: 'CAUTION', title: 'Tipping hazard', message: 'L-Acoustics recommends securing the array to the ground.' },
      ]);
    }
  });

  it('leaves flown rows without a column', () => {
    expect(d.report.sources.filter((s) => s.mounting === 'flown').every((s) => s.cabinets.every((x) => x.column === undefined))).toBe(true);
  });
});

describe('numbering of a stack laid out in columns', () => {
  const row = (y: number, label: string) => [
    { page: 1, x: 73, y, text: label },
    { page: 1, x: 135, y, text: 'SB28' },
    { page: 1, x: 250, y, text: '0' },
    { page: 1, x: 322, y, text: '1.3' },
    { page: 1, x: 432, y, text: '0' },
  ];
  const head = (y: number, text: string) => ({ page: 1, x: 71, y, text });
  const report = (labels: string[], without?: number) =>
    parseSoundvision([
      head(700, 'Distance unit: m'),
      head(690, 'Weight unit: kg'),
      head(680, '1. Source: SB'),
      head(670, '1. 1. Physical configuration'),
      head(660, 'Configuration: horizontal, stacked array'),
      head(650, 'Position (X; Y; Z, m): 1; 0; 0'),
      head(640, 'Site: 0 °'),
      head(630, 'Total weight (Enclosures + Frames): 186 kg'),
      { page: 1, x: 98, y: 600, text: '#' },
      { page: 1, x: 149, y: 600, text: 'Type' },
      { page: 1, x: 207, y: 600, text: 'Site (°)' },
      { page: 1, x: 273, y: 600, text: 'Top Z (m)' },
      { page: 1, x: 356, y: 600, text: 'Bottom Z (m)' },
      ...labels.flatMap((l, i) => row(580 - i * 18, l).filter((c) => c.x !== without)),
    ]);

  it('accepts #1 once in each column', () => {
    expect(report(['C1 #1', 'C2 #1']).problems).toEqual([]);
  });

  it('accepts several rows in each column', () => {
    expect(report(['C1 #1', 'C1 #2', 'C2 #1', 'C2 #2']).problems).toEqual([]);
  });

  it('still catches a missing row within a column', () => {
    const p = report(['C1 #1', 'C2 #2']).problems;
    expect(p).toHaveLength(1);
    expect(p[0]?.message).toMatch(/not numbered in order/);
  });

  it('accepts columns numbered 1 to n', () => {
    expect(report(['C1 #1', 'C2 #1', 'C3 #1']).problems).toEqual([]);
  });

  it('catches a column that is missing', () => {
    const p = report(['C1 #1', 'C3 #1']).problems;
    expect(p).toHaveLength(1);
    expect(p[0]?.message).toMatch(/columns of the stack are not numbered.*found C1, C3/);
  });

  it('catches columns that do not start at C1', () => {
    const p = report(['C2 #1', 'C3 #1']).problems;
    expect(p).toHaveLength(1);
    expect(p[0]?.message).toMatch(/found C2, C3/);
  });

  it('catches a table that mixes plain and column rows', () => {
    const p = report(['#1', 'C1 #1']).problems;
    expect(p).toHaveLength(1);
    expect(p[0]?.message).toMatch(/some do not/);
  });

  it('names the column when a cell is missing', () => {
    const p = report(['C1 #1', 'C2 #1'], 250).problems;
    expect(p.map((x) => x.message)).toEqual([
      expect.stringContaining('Enclosure C1 #1, site angle: nothing was found'),
      expect.stringContaining('Enclosure C2 #1, site angle: nothing was found'),
    ]);
  });

  it('does not take column 0 as a column', () => {
    const r = report(['C0 #1']);
    expect(r.report.sources[0]?.cabinets).toEqual([]);
    expect(r.problems.some((x) => /not understood/.test(x.message))).toBe(true);
  });
});

describe('report E (flown hangs, subs, and stacked fills with fixations)', () => {
  const fills = e.report.sources.filter((s) => s.name.includes('KARA II ') && s.mounting === 'stacked');

  it('reads cleanly with nothing to check', () => {
    expect(e.problems).toEqual([]);
    expect(e.ok).toBe(true);
  });

  it('finds 18 sources: 6 flown with 19 or 20 rows, and 12 stacked', () => {
    const flown = e.report.sources.filter((s) => s.mounting === 'flown');
    expect(e.report.sources).toHaveLength(18);
    expect(flown).toHaveLength(6);
    expect(flown.map((s) => s.cabinets.length).sort()).toEqual([19, 19, 20, 20, 20, 20]);
    expect(e.report.sources.filter((s) => s.mounting === 'stacked')).toHaveLength(12);
  });

  it('reads the count and the four positions of a stacked fill, as printed', () => {
    const s = find(e, 'KARA II 2');
    expect(s.fixationCount).toBe(4);
    expect(s.fixations).toEqual([
      { name: 'Fr', at: { x: -2.84, y: 4.6, z: 1 } },
      { name: 'Fl', at: { x: -2.16, y: 4.6, z: 1 } },
      { name: 'Rr', at: { x: -2.84, y: 3.9, z: 1 } },
      { name: 'Rl', at: { x: -2.16, y: 3.9, z: 1 } },
    ]);
  });

  it('reads negative Y positions', () => {
    expect(find(e, 'XZ Sym of KARA II 2').fixations?.map((f) => f.at.y)).toEqual([-4.6, -4.6, -3.9, -3.9]);
  });

  it('gives the 8 KARA II stacks four fixations each, and no other array any', () => {
    expect(fills).toHaveLength(8);
    for (const s of fills) expect(s.fixations).toHaveLength(4);
    for (const s of e.report.sources.filter((x) => !fills.includes(x))) {
      expect(s.fixationCount).toBeUndefined();
      expect(s.fixations).toBeUndefined();
    }
  });

  it('leaves the arrays of the earlier reports without fixations', () => {
    for (const r of [a, b, c, d]) for (const s of r.report.sources) expect('fixations' in s || 'fixationCount' in s).toBe(false);
  });
});

describe('fixation lines', () => {
  const items = loadItems('e');
  const parse = (change: (all: TextItem[]) => TextItem[]) => parseSoundvision(change(structuredClone(items)));
  const firstFixationLine = (all: TextItem[]) => all.findIndex((i) => i.text.startsWith('Rear left fixation position'));

  it('says so when the count is more than the positions found', () => {
    const r = parse((all) => all.filter((_, i) => i !== firstFixationLine(all)));
    expect(r.problems).toEqual([
      {
        level: 'check',
        source: 'KARA II 2',
        message: 'The report says 4 fixations but 3 fixation positions were found. Check this against the PDF.',
      },
    ]);
  });

  it('says so when the count is less than the positions found', () => {
    const r = parse((all) => all.map((i, n) => (n === firstFixationLine(all) - 4 && i.text === '# fixations: 4' ? { ...i, text: '# fixations: 1' } : i)));
    expect(r.problems.map((p) => p.message)).toEqual(['The report says 1 fixation but 4 fixation positions were found. Check this against the PDF.']);
  });

  it('does not understand a fixation-shaped line it does not know', () => {
    const r = parse((all) => all.map((i, n) => (n === firstFixationLine(all) ? { ...i, text: 'Middle fixation position (X; Y; Z, m): M (1; 2; 3)' } : i)));
    const messages = r.problems.map((p) => p.message);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain('A line was not understood and is not shown: "Middle fixation position (X; Y; Z, m): M (1; 2; 3)"');
    expect(messages[1]).toContain('The report says 4 fixations but 3 fixation positions were found');
  });

  it('says so when an array lists the fixation count twice, and keeps the positions', () => {
    const r = parse((all) => {
      const at = all.findIndex((i) => i.text === '# fixations: 4');
      return [...all.slice(0, at + 1), { ...all[at]!, y: all[at]!.y - 8, text: '# fixations: 4' }, ...all.slice(at + 1)];
    });
    expect(r.problems).toEqual([
      {
        level: 'check',
        source: 'KARA II 2',
        message: 'The report lists the fixation count more than once for one array, so only the last count is used. Check this against the PDF.',
      },
    ]);
    expect(r.report.sources.find((s) => s.name === 'KARA II 2')?.fixations).toHaveLength(4);
  });

  it('says so when a fixation name appears twice, and keeps both positions', () => {
    const r = parse((all) => all.map((i, n) => (n === firstFixationLine(all) ? { ...i, text: 'Rear left fixation position (X; Y; Z, m): Fr (7; 8; 9)' } : i)));
    expect(r.problems).toEqual([
      {
        level: 'check',
        source: 'KARA II 2',
        message: 'The same fixation name appears twice: "Fr". Both positions are kept. Check this against the PDF.',
      },
    ]);
    const kept = r.report.sources.find((s) => s.name === 'KARA II 2')?.fixations;
    expect(kept?.map((f) => f.name)).toEqual(['Fr', 'Fl', 'Rr', 'Fr']);
    expect(kept?.[3]?.at).toEqual({ x: 7, y: 8, z: 9 });
  });

  it('reads fixation lines on a flown array too, and shows them', () => {
    const r = parse((all) => {
      const at = firstFixationLine(all);
      const config = all.map((i, n) => (n < at && i.text.startsWith('Configuration:') ? n : -1)).filter((n) => n >= 0).pop()!;
      return all.map((i, n) => (n === config ? { ...i, text: 'Configuration: vertical, flown array' } : i));
    });
    const s = r.report.sources.find((x) => x.name === 'KARA II 2')!;
    expect(s.mounting).toBe('flown');
    expect(s.fixations).toHaveLength(4);
    expect(flySheetColumn(s).fixations.map((f) => f.name)).toEqual(['Fr', 'Fl', 'Rr', 'Rl']);
  });

  it('does not understand a position with a figure missing', () => {
    const r = parse((all) => all.map((i, n) => (n === firstFixationLine(all) ? { ...i, text: 'Rear left fixation position (X; Y; Z, m): Rl (-2.16; 3.9)' } : i)));
    expect(r.problems.some((p) => p.message.includes('was not understood'))).toBe(true);
  });
});

describe('a stack laid out in rows', () => {
  const row = (y: number, label: string) => [
    { page: 1, x: 73, y, text: label },
    { page: 1, x: 135, y, text: 'SB28' },
    { page: 1, x: 250, y, text: '0' },
    { page: 1, x: 322, y, text: '-0.2' },
    { page: 1, x: 432, y, text: '-0.75' },
  ];
  const head = (y: number, text: string) => ({ page: 1, x: 71, y, text });
  const report = (labels: string[], without?: number) =>
    parseSoundvision([
      head(700, 'Distance unit: m'),
      head(690, 'Weight unit: kg'),
      head(680, '1. Source: SB'),
      head(670, '1. 1. Physical configuration'),
      head(660, 'Configuration: vertical, stacked array'),
      head(650, 'Position (X; Y; Z, m): 1; 0; 0'),
      head(640, 'Site: 0 °'),
      head(630, 'Total weight (Enclosures + Frames): 186 kg'),
      { page: 1, x: 98, y: 600, text: '#' },
      { page: 1, x: 149, y: 600, text: 'Type' },
      { page: 1, x: 207, y: 600, text: 'Site (°)' },
      { page: 1, x: 273, y: 600, text: 'Top Z (m)' },
      { page: 1, x: 356, y: 600, text: 'Bottom Z (m)' },
      ...labels.flatMap((l, i) => row(580 - i * 18, l).filter((c) => c.x !== without)),
    ]);

  it('keeps the row of each enclosure as printed, with no column', () => {
    const r = report(['R2 #1', 'R1 #1']);
    expect(r.problems).toEqual([]);
    const cabinets = r.report.sources[0]?.cabinets ?? [];
    expect(cabinets.map((c) => [c.row, c.number, c.column])).toEqual([[2, 1, undefined], [1, 1, undefined]]);
    expect(cabinets.map((c) => enclosureLabel(c))).toEqual(['R2 #1', 'R1 #1']);
  });

  it('accepts several enclosures side by side in a row', () => {
    expect(report(['R1 #1', 'R1 #2', 'R2 #1', 'R2 #2']).problems).toEqual([]);
    expect(report(['R2 #2', 'R2 #1', 'R1 #2', 'R1 #1']).problems).toEqual([]);
  });

  it('still catches a missing enclosure within a row', () => {
    const p = report(['R1 #1', 'R2 #2']).problems;
    expect(p).toHaveLength(1);
    expect(p[0]?.message).toMatch(/not numbered in order/);
  });

  it('catches a row of the stack that is missing', () => {
    const p = report(['R1 #1', 'R3 #1']).problems;
    expect(p).toHaveLength(1);
    expect(p[0]?.message).toMatch(/rows of the stack are not numbered.*found R1, R3/);
  });

  it('catches a table that mixes plain and row labels, or rows and columns', () => {
    expect(report(['#1', 'R1 #1']).problems[0]?.message).toMatch(/some do not/);
    expect(report(['R1 #1', 'C1 #1']).problems[0]?.message).toMatch(/mix columns and rows/);
  });

  it('names the row when a cell is missing', () => {
    expect(report(['R2 #1', 'R1 #1'], 250).problems.map((x) => x.message)).toEqual([
      expect.stringContaining('Enclosure R2 #1, site angle: nothing was found'),
      expect.stringContaining('Enclosure R1 #1, site angle: nothing was found'),
    ]);
  });

  it('does not take row 0 as a row', () => {
    expect(report(['R0 #1']).problems.length).toBeGreaterThan(0);
  });
});

describe('tuning read from the acoustic configuration and the group settings', () => {
  const tuning = (result: typeof a, name: string) => find(result, name).tuning;
  const blank = { autofilter: null, lfContourFrequency: null, lfContourGain: null, zoom: null, delay: null, gain: null, groups: [] };
  const autofilter = 'Autofilter active - Default';

  it('gives every source a tuning object, and raises no problem for it', () => {
    for (const r of [a, b, c, d, e]) {
      expect(r.problems).toEqual([]);
      expect(r.report.sources.every((s) => s.tuning !== undefined)).toBe(true);
    }
  });

  it('report A: the Autofilter, LF Contour and zoom of the hangs, as printed', () => {
    expect(tuning(a, 'KARA II L Main')).toEqual({ ...blank, autofilter, lfContourFrequency: '180', lfContourGain: '2', zoom: '1.1' });
    expect(tuning(a, 'KARA II R Main')?.zoom).toBe('1.1');
    expect(tuning(a, 'KARA II L Out')?.zoom).toBe('1.4');
    expect(tuning(a, 'KARA II R Out')?.zoom).toBe('1.4');
  });

  it('report A: the SUBS group states a gain and a delay, and a rear sub adds a delay of its own', () => {
    const subs = { group: 'SUBS', delay: '4', gain: '-2' };
    expect(tuning(a, 'SB28 L Front')).toEqual({ ...blank, groups: [subs] });
    expect(tuning(a, 'SB28 R Rear')).toEqual({ ...blank, delay: '4.17', groups: [subs] });
    expect(tuning(a, 'SB28 L Rear')?.delay).toBe('4.17');
  });

  it('report A: a group that states only a delay, and one that states only a gain', () => {
    expect(tuning(a, 'X8 2')?.groups).toEqual([{ group: 'LIPFILL', delay: '14', gain: null }]);
    expect(tuning(a, 'X12 B R')?.groups).toEqual([{ group: 'X12', delay: null, gain: '-3' }]);
  });

  it('report B: a source with nothing stated is all blank, and one states its own gain', () => {
    expect(tuning(b, 'FL KARA II L')).toEqual(blank);
    expect(tuning(b, 'SB28 L')).toEqual(blank);
    expect(tuning(b, 'GS KARA II L')).toEqual({ ...blank, autofilter, lfContourFrequency: '180', lfContourGain: '6', zoom: '1.2', gain: '-3' });
  });

  it('report C: a group delay on a nested chain, a group with a gain and a delay, and delays of sources', () => {
    expect(tuning(c, 'K1 1 Left')).toEqual({ ...blank, autofilter, lfContourFrequency: '60', lfContourGain: '-6', groups: [{ group: 'K1', delay: '3', gain: null }] });
    expect(find(c, 'K1 1 Left').groups).toEqual(['ALL', 'MAIN', 'K1']);
    expect(tuning(c, 'K2 Left')?.groups).toEqual([{ group: 'DELAY', delay: '120', gain: '-6' }]);
    expect(tuning(c, 'KS28 1')?.delay).toBe('2.77');
    expect(tuning(c, 'KS28 2')?.delay).toBe('0.92');
    expect(tuning(c, 'KS28 3')).toEqual(blank);
    expect(tuning(c, 'K2 SL')).toEqual({ ...blank, autofilter, lfContourFrequency: '60', lfContourGain: '-5', gain: '-2' });
  });

  it('report D: a source with its own gain and delay inside a group, and a group gain on the hangs', () => {
    expect(tuning(d, 'SB28 L')).toEqual({ ...blank, gain: '4', delay: '9' });
    expect(tuning(d, '12 KARA II L')).toEqual({ ...blank, autofilter, zoom: '1.2', groups: [{ group: 'KARA', delay: null, gain: '-4' }] });
    expect(tuning(d, '9 KARA II')?.lfContourGain).toBe('1');
    expect(tuning(d, 'X12 R')?.groups).toEqual([{ group: 'OUT FILL', delay: '6', gain: null }]);
  });

  it('report E: the whole Autofilter line is kept, and the FIR and air lines are not read', () => {
    expect(tuning(e, 'YZ Sym of Left')).toEqual({ ...blank, autofilter: 'Autofilter active - Reduced latency (Disabled LF filters)', delay: '5' });
    expect(tuning(e, 'KARA II 2')?.delay).toBeNull();
  });
});

describe('group numbers that skip', () => {
  const document = e.report.document;
  const base = e.report.sources[0]!;
  const read = (groupLines: string[]) => {
    const names = groupLines.map((l) => /^\d+\. Group: (.+)$/.exec(l)![1]!);
    const source = { ...base, groups: names, groupLines };
    const result = parseSoundvision(renderReport(document, [source]));
    return { problems: result.problems.map((p) => p.message), groups: result.report.sources[0]?.groups };
  };

  it('follows a number that jumps ahead, because the report leaves out groups that hold no array', () => {
    expect(read(['1. Group: K2', '2. Group: SIDE', '3. Group: FILLS', '4. Group: SUBS', '9. Group: ALL', '1. Group: MAIN', '1. Group: KARA'])).toEqual({ problems: [], groups: ['ALL', 'MAIN', 'KARA'] });
    expect(read(['1. Group: ALL', '2. Group: MAINS', '5. Group: SUBS'])).toEqual({ problems: [], groups: ['SUBS'] });
  });

  it('still says when a number cannot be followed: nothing lower before it, or a number that goes back', () => {
    const check = 'The group numbering at "2. Group: MAIN" could not be followed, so group names may be wrong. Check this against the PDF.';
    expect(read(['2. Group: MAIN']).problems).toEqual([check]);
    expect(read(['1. Group: X', '3. Group: A', '2. Group: MAIN']).problems).toEqual([check]);
  });
});
