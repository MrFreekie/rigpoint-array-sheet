// Expected values come from the owner's sample fly sheet output (report A and report B), where
// Top Height is the array's Position Z and Btm Height is its Bottom elevation, less the ground offset.

import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { rng } from '../testing/random';
import { ratingFlags, ratingLookup } from './markers';
import { arrayWeights, comparePoints, flySheetColumn, loadWithMark, minus, OVER_RATING_MARK, OVER_RATING_SIGN, parseOffset, pickupTableRows, riggingFixations, riggingRows, riggingWeights, splitRatingSign } from './sheet';
import type { ArraySource } from './types';

const a = parseFixture('a').report.sources;
const b = parseFixture('b').report.sources;
const e = parseFixture('e').report.sources;
const named = (list: ArraySource[], name: string) => {
  const s = list.find((x) => x.name === name);
  if (!s) throw new Error(name);
  return s;
};

describe('flySheetColumn, report A', () => {
  it('left main', () => {
    const c = flySheetColumn(named(a, 'KARA II L Main'));
    expect(c).toMatchObject({
      name: 'KARA II L Main', group: 'MAINS', totalWeight: 414.2, groundOffset: 0,
      topHeight: 9.4, bottomHeight: 5.75, topSite: 3.8, bottomSite: -41.2, azimuth: 0,
      bumper: 'M-BUMP+MBAR hole A', motors: 1,
    });
    expect(c.rows).toHaveLength(15);
    expect(c.rows[0]?.angle).toBe(5);
    expect(c.rows[14]?.panflex[0]?.text).toBe('90 On');
  });

  it('left out hang heights and sites', () => {
    expect(flySheetColumn(named(a, 'KARA II L Out'))).toMatchObject({ topHeight: 9.4, bottomHeight: 8.02, topSite: -0.8, bottomSite: -43.3 });
  });

  it('a lip fill has no bumper and its own group', () => {
    expect(flySheetColumn(named(a, 'X8 2'))).toMatchObject({ group: 'LIPFILL', totalWeight: 12, topHeight: 2, bottomHeight: 1.88, bumper: null });
  });

  it('takes the ground offset off both heights', () => {
    expect(flySheetColumn(named(a, 'KARA II L Main'), 0.3)).toMatchObject({ groundOffset: 0.3, topHeight: 9.1, bottomHeight: 5.45 });
  });
});

describe('flySheetColumn, report B', () => {
  it('two-motor array', () => {
    const c = flySheetColumn(named(b, 'FL KARA II L'));
    expect(c).toMatchObject({ group: null, totalWeight: 235.4, frontMotorLoad: 182.7, rearMotorLoad: 52.7, topHeight: 8.5, bottomHeight: 6.58, topSite: 22.3, bottomSite: -30.7 });
    expect(c.pickups.map((p) => p.position)).toEqual([16, 0]);
  });

  it('ground stack keeps the report order and blank angles', () => {
    const c = flySheetColumn(named(b, 'GS KARA II L'));
    expect(c.rows.map((r) => [r.number, r.type, r.angle])).toEqual([
      [6, 'KARA II', 4], [5, 'KARA II', 2], [4, 'KARA II', 10], [3, 'KARA II', 0], [2, 'SB18', null], [1, 'SB18', null],
    ]);
    expect(c.rows[4]?.panflex).toEqual([]);
  });
});

describe('riggingRows', () => {
  it('matches the sample rigging sheet for report B', () => {
    expect(riggingRows(b).filter((r) => r.source.startsWith('FL'))).toMatchObject([
      { point: '', source: 'FL KARA II L', location: 'Front', pickupPosition: 16, x: 7.5, y: 3.91, z: 8.71, load: 182.7, extra: null, arrayHasExtra: false, extraFrom: null, symbol: '', ratingKg: null, over: false, arrayKg: null, ratingDefault: false },
      { point: '', source: 'FL KARA II L', location: 'Rear', pickupPosition: 0, x: 7.5, y: 3.08, z: 8.37, load: 52.7, extra: null, arrayHasExtra: false, extraFrom: null, symbol: '', ratingKg: null, over: false, arrayKg: null, ratingDefault: false },
      { point: '', source: 'FL KARA II R', location: 'Front', pickupPosition: 16, x: -7.5, y: 3.91, z: 8.71, load: 182.7, extra: null, arrayHasExtra: false, extraFrom: null, symbol: '', ratingKg: null, over: false, arrayKg: null, ratingDefault: false },
      { point: '', source: 'FL KARA II R', location: 'Rear', pickupPosition: 0, x: -7.5, y: 3.08, z: 8.37, load: 52.7, extra: null, arrayHasExtra: false, extraFrom: null, symbol: '', ratingKg: null, over: false, arrayKg: null, ratingDefault: false },
    ]);
  });

  it('matches the sample rigging sheet for report A: one row per flown main and out hang', () => {
    const rows = riggingRows(a);
    expect(rows.map((r) => [r.source, r.x, r.y, r.z, r.load])).toEqual([
      ['KARA II L Main', 10, 12.68, 9.51, 414.2],
      ['KARA II R Main', -10, 12.68, 9.51, 414.2],
      ['KARA II L Out', 17.36, 11.64, 9.53, 184.3],
      ['KARA II R Out', -17.36, 11.64, 9.53, 184.3],
    ]);
  });
});

describe('riggingRows locations', () => {
  const src = (over: Partial<ArraySource>): ArraySource => ({ ...(b[0] as ArraySource), mounting: 'flown', pickups: [], ...over });
  const front = { which: 'front' as const, position: 1, at: { x: 0, y: 10.3, z: 9 } };
  const rear = { which: 'rear' as const, position: 2, at: { x: 0, y: 8.5, z: 9 } };

  it('says Single for an array with one pickup, whichever side the report calls it, and keeps Front and Rear for a pair', () => {
    expect(riggingRows([src({ pickups: [rear] })])[0]?.location).toBe('Single');
    expect(riggingRows([src({ pickups: [front] })])[0]?.location).toBe('Single');
    expect(riggingRows([src({ pickups: [front, rear] })]).map((r) => r.location)).toEqual(['Front', 'Rear']);
  });

  it('draws nothing from the size or the turn of the array: a row is the report pickup and its load', () => {
    const [f] = riggingRows([src({ pickups: [front], dimensions: null, azimuth: null, position: null })]);
    expect(f).not.toHaveProperty('edge');
    expect(f).toMatchObject({ x: 0, y: 10.3, z: 9 });
  });
});

describe('riggingRows for some arrays only', () => {
  it('lists only the pickups of the arrays given', () => {
    expect(riggingRows(a, new Set([0, 3])).map((r) => r.source)).toEqual(['KARA II L Main', 'KARA II R Out']);
  });

  it('lists nothing when no array is given, and everything when none is asked for', () => {
    expect(riggingRows(a, new Set())).toEqual([]);
    expect(riggingRows(a)).toHaveLength(4);
  });

  it('ignores arrays with no pickups', () => {
    expect(riggingRows(a, new Set([4, 8]))).toEqual([]);
  });
});

describe('minus', () => {
  it('keeps the report precision, with no floating point tails', () => {
    expect(minus(8.5, 0.3)).toBe(8.2);
    expect(minus(9.4, 0.1)).toBe(9.3);
    expect(minus(null, 1)).toBeNull();
  });

  it('property: adding the offset back gives the original, and a zero offset changes nothing', () => {
    const r = rng(5);
    for (let i = 0; i < 500; i++) {
      const value = r.int(0, 3000) / 100;
      const offset = r.int(-500, 500) / 100;
      const lowered = minus(value, offset) as number;
      expect(minus(lowered, -offset)).toBe(value);
      expect(minus(value, 0)).toBe(value);
    }
  });
});

describe('parseOffset', () => {
  it.each([
    ['', 0], ['  ', 0], ['0', 0], ['0.3', 0.3], ['-1.25', -1.25], ['−1', -1], [' 2 ', 2], ['12.5', 12.5], ['-0', 0],
  ])('reads %j as %j', (text, expected) => expect(parseOffset(text)).toBe(expected));

  it.each(['abc', '0,3', '-1,25', '0.3m', '1 m', '2,5 metres', '1,250.5', '1,2,3', '1.', '.5', '1e3', '--1', '1 kg', '1 mm', 'm', 'metres', ' M ', '-m', '1.234', '12345'])('rejects %j', (text) =>
    expect(parseOffset(text)).toBeNull(),
  );

  // A file saved before offsets were held to two decimals, or with a comma or a unit, can hold an offset that reads now as nothing.
  // It opens red and the heights stay hidden until it is fixed: a figure is never changed to another.
  it('refuses what an earlier version of the app read, so an older file opens red and not with other heights', () => {
    expect(parseOffset('1,5')).toBeNull();
    expect(parseOffset('0.3m')).toBeNull();
    expect(parseOffset('1 m')).toBeNull();
    expect(parseOffset('0.125')).toBeNull();
  });
});

describe('riggingFixations, report E', () => {
  const index = (name: string) => e.findIndex((s) => s.name === name);

  it('lists the four positions of every stack, as printed and in report order', () => {
    const rows = riggingFixations(e);
    const stacks = e.filter((s) => (s.fixations?.length ?? 0) > 0);
    expect(rows).toHaveLength(stacks.length * 4);
    expect(rows.slice(0, 4).map((r) => [r.source, r.name, r.x, r.y, r.z])).toEqual(
      (stacks[0]?.fixations ?? []).map((f) => [stacks[0]?.name, f.name, f.at.x, f.at.y, f.at.z]),
    );
    expect(rows.filter((r) => r.source === 'KARA II 2')).toEqual([
      { source: 'KARA II 2', name: 'Fr', x: -2.84, y: 4.6, z: 1 },
      { source: 'KARA II 2', name: 'Fl', x: -2.16, y: 4.6, z: 1 },
      { source: 'KARA II 2', name: 'Rr', x: -2.84, y: 3.9, z: 1 },
      { source: 'KARA II 2', name: 'Rl', x: -2.16, y: 3.9, z: 1 },
    ]);
  });

  it('includes the stack that collapses into a mirror, with its own four positions', () => {
    const rows = riggingFixations(e).filter((r) => r.source === 'KARA II 1');
    expect(rows.map((r) => r.name)).toEqual(['Fr', 'Fl', 'Rr', 'Rl']);
    expect(rows.map((r) => r.x)).toEqual((named(e, 'KARA II 1').fixations ?? []).map((f) => f.at.x));
  });

  it('lists only the arrays chosen, and nothing for an array without fixations', () => {
    expect(new Set(riggingFixations(e, new Set([index('KARA II 2')])).map((r) => r.source))).toEqual(new Set(['KARA II 2']));
    expect(riggingFixations(e, new Set([index('KS28 4')]))).toEqual([]);
    expect(riggingFixations(e, new Set())).toEqual([]);
    expect(riggingFixations(a)).toEqual([]);
  });
});


describe('flySheetColumn fixations, report E', () => {
  it('copies the fixations as printed, and does not take the ground offset off their Z', () => {
    const c = flySheetColumn(named(e, 'KARA II 2'), 0.3);
    expect(c.fixations).toEqual([
      { name: 'Fr', at: { x: -2.84, y: 4.6, z: 1 } },
      { name: 'Fl', at: { x: -2.16, y: 4.6, z: 1 } },
      { name: 'Rr', at: { x: -2.84, y: 3.9, z: 1 } },
      { name: 'Rl', at: { x: -2.16, y: 3.9, z: 1 } },
    ]);
    expect(c.topHeight).toBe(0.7);
  });

  it('has none for an array that states none', () => {
    expect(flySheetColumn(named(e, 'KS28 4')).fixations).toEqual([]);
    expect(flySheetColumn(named(a, 'X8 2')).fixations).toEqual([]);
  });
});

describe('arrayWeights', () => {
  it('is the array weight with 0 additional and no star when nothing is typed', () => {
    expect(arrayWeights(414.2, [null])).toEqual({ array: 414.2, additional: 0, typed: false, total: 414.2 });
    expect(arrayWeights(414.2, [])).toEqual({ array: 414.2, additional: 0, typed: false, total: 414.2 });
  });

  it('keeps the report figure as stated when nothing is typed, even with more than two decimals, as the plot and the summary print it', () => {
    expect(arrayWeights(414.236, [null]).total).toBe(414.236);
    expect(arrayWeights(414.236, [10]).total).toBe(424.24);
  });

  it('adds what is typed for every pickup to the report total, in whole hundredths', () => {
    expect(arrayWeights(235.4, [10.1, 0.2])).toEqual({ array: 235.4, additional: 10.3, typed: true, total: 245.7 });
    expect(arrayWeights(414.2, [10, null])).toEqual({ array: 414.2, additional: 10, typed: true, total: 424.2 });
  });

  it('counts a typed 0 as typed', () => {
    expect(arrayWeights(100, [0])).toEqual({ array: 100, additional: 0, typed: true, total: 100 });
  });

  it('has no total when the report states no array weight, however much is typed', () => {
    expect(arrayWeights(null, [12.5])).toEqual({ array: null, additional: 12.5, typed: true, total: null });
    expect(arrayWeights(null, [])).toEqual({ array: null, additional: 0, typed: false, total: null });
  });

  it('never reads the motor loads, which need not add up to the report total', () => {
    const source = { ...named(b, 'FL KARA II L'), weights: { ...named(b, 'FL KARA II L').weights, total: 300, frontMotorLoad: 100, rearMotorLoad: 50 } };
    const [w] = riggingWeights([source], undefined, (_, side) => (side === 'front' ? 10 : 5));
    expect(w).toMatchObject({ array: 300, additional: 15, typed: true, total: 315 });
    // The old sum of the motor loads and the additional weight was 165.
    expect(w?.total).not.toBe(165);
  });
});

describe('the rating on the rows of the pickup table', () => {
  const c = parseFixture('c').report.sources;
  const ratingOf = (symbol: string) => ratingLookup(ratingFlags(c, () => symbol));
  const heavy = c.findIndex((s) => s.pickups.length > 0 && (s.weights.total ?? 0) > 1000);

  it('carries the value written for each symbol, what it reads as and whether the array weight is over it', () => {
    const rows = riggingRows(c, undefined, undefined, undefined, undefined, ratingOf('1 t'));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const source = c.find((s) => s.name === r.source)!;
      expect(r).toMatchObject({ symbol: '1 t', ratingKg: 1000, over: (source.weights.total ?? 0) > 1000 });
    }
    expect(heavy).toBeGreaterThanOrEqual(0);
    expect(rows.some((r) => r.over)).toBe(true);
  });

  it('has no flag for a value it cannot read, and still keeps what was written', () => {
    const rows = riggingRows(c, undefined, undefined, undefined, undefined, ratingOf('SWL'));
    expect(rows.every((r) => r.symbol === 'SWL' && r.ratingKg === null && !r.over)).toBe(true);
  });

  it('is blank when no rating was looked up', () => {
    expect(riggingRows(c).every((r) => r.symbol === '' && r.ratingKg === null && !r.over)).toBe(true);
  });

  it('is one shared row: the report figures, the load as it is, and the value written for the symbol with a warning sign when flagged', () => {
    const rows = riggingRows(c, undefined, undefined, undefined, undefined, ratingOf('1 t'));
    const cells = pickupTableRows(rows, '–');
    expect(cells).toHaveLength(rows.length);
    cells.forEach((cell, i) => {
      const r = rows[i]!;
      expect(cell).toEqual([r.point, r.source, r.location, String(r.pickupPosition), String(r.x), String(r.y), String(r.z), String(r.load), r.over ? `${OVER_RATING_SIGN} 1 t` : '1 t']);
    });
    expect(cells.some((c) => c[8]!.startsWith(`${OVER_RATING_SIGN} `))).toBe(true);
    expect(cells.some((c) => c[8] === '1 t')).toBe(true);
    // The load carries no word and no figure: the flag is in the Rating column only.
    for (const c of cells) expect(c[7]).toMatch(/^[\d.]+$/);
  });

  it('prints a dash for a load the report does not state, and for a symbol never looked up', () => {
    const row = { ...riggingRows(c)[0]!, load: null };
    expect(pickupTableRows([row], '–')[0]).toEqual([row.point, row.source, row.location, String(row.pickupPosition), String(row.x), String(row.y), String(row.z), '–', '–']);
    expect(pickupTableRows([{ ...row, over: true, arrayKg: 1014.9, symbol: '1 t' }], '–')[0]!.slice(7)).toEqual(['–', `${OVER_RATING_SIGN} 1 t`]);
    // A rating nobody typed prints as it is, with no word after it, and the sign goes in front of it when it is flagged.
    expect(pickupTableRows([{ ...row, symbol: '1 t', ratingDefault: true }], '–')[0]!.slice(7)).toEqual(['–', '1 t']);
    expect(pickupTableRows([{ ...row, symbol: '1 t', ratingDefault: true, over: true, arrayKg: 1200 }], '–')[0]!.slice(8)).toEqual([`${OVER_RATING_SIGN} 1 t`]);
  });

  it('splits the sign from the rating, and leaves a rating without one alone', () => {
    expect(splitRatingSign(`${OVER_RATING_SIGN} 1 t`)).toEqual({ over: true, text: '1 t' });
    expect(splitRatingSign('1 t')).toEqual({ over: false, text: '1 t' });
    expect(splitRatingSign('–')).toEqual({ over: false, text: '–' });
  });

  it('puts the ! of the plot after the load, and nothing when not over', () => {
    expect(OVER_RATING_MARK).toBe('!');
    expect(loadWithMark('182.7', true, OVER_RATING_MARK)).toBe('182.7 !');
    expect(loadWithMark('182.7', false, OVER_RATING_MARK)).toBe('182.7');
  });
});

describe('the order of the pickups on the summary, the plot table and the PDF', () => {
  it('counts a point number as a number, puts the pickups of an array off the plot last, and keeps ties as they were', () => {
    const order = ['PA10', 'PA2', '', 'PA1', 'PA2', 'CP1'];
    expect([...order].sort(comparePoints)).toEqual(['CP1', 'PA1', 'PA2', 'PA2', 'PA10', '']);
    expect(comparePoints('PA2', 'PA2')).toBe(0);
    expect(comparePoints('', '')).toBe(0);
  });

  it('sorts the rows by point number, and arrays that are not numbered stay in report order after them', () => {
    const c = parseFixture('c').report.sources;
    const numbered = new Map<number, string>([[0, 'PA3'], [1, 'PA1']]);
    const rows = riggingRows(c, undefined, undefined, (i, side) => (numbered.has(i) ? `${numbered.get(i)}${side === 'front' ? '' : 'R'}` : ''));
    const points = rows.map((r) => r.point);
    const first = points.findIndex((p) => p === '');
    expect(points.slice(0, first)).toEqual([...points.slice(0, first)].sort(comparePoints));
    expect(points.slice(first).every((p) => p === '')).toBe(true);
    expect(rows.filter((r) => r.point === '').map((r) => r.source)).toEqual(riggingRows(c).filter((r) => r.source !== c[0]?.name && r.source !== c[1]?.name).map((r) => r.source));
  });
});
