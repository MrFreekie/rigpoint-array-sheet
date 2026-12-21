// Cable picks and custom points: where they land, how they are named and how they follow an update.

import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../files/doc';
import { sheetModel } from '../ui/sheet-model';
import { plotContent } from '../print/plot-input';
import {
  cablePickChanges,
  canonicalCoord,
  cleanPointText,
  crossing,
  extraPoints,
  isTypingCoord,
  isValidCoord,
  lineChoices,
  newCablePick,
  newCustomPoint,
  notPlacedText,
  parseCoord,
  parseRefKey,
  pointTableRows,
  refKey,
  trackCablePicks,
  type CablePick,
  type LineRef,
} from './extra-points';
import { defaultSymbolValues } from './markers';

const setup = (name: 'a' | 'e') => {
  const doc = newDoc(parseFixture(name), `${name}.pdf`);
  const content = plotContent(doc, sheetModel(doc, false))!;
  const index = (array: string) => doc.result.report.sources.findIndex((s) => s.name === array);
  return { doc, points: content.points, sources: doc.result.report.sources, index };
};

const pick = (a: LineRef | null, b: LineRef | null, more: Partial<CablePick> = {}): CablePick => ({ ...newCablePick(), a, b, ...more });

describe('where two lines cross', () => {
  it('finds the crossing of two lines and refuses parallel ones', () => {
    expect(crossing({ at: { x: 0, y: 0 }, dir: { x: 1, y: 0 } }, { at: { x: 2, y: 5 }, dir: { x: 0, y: 1 } })).toEqual({ x: 2, y: 0 });
    expect(crossing({ at: { x: 0, y: 0 }, dir: { x: 1, y: 1 } }, { at: { x: 0, y: 1 }, dir: { x: 2, y: 2 } })).toBeNull();
    expect(crossing({ at: { x: 0, y: 0 }, dir: { x: 0, y: 0 } }, { at: { x: 0, y: 1 }, dir: { x: 1, y: 0 } })).toBeNull();
  });
});

describe('the lines a cable pick can be made from', () => {
  it('lists every pair of pickups first, then every single pickup, in the plot numbering', () => {
    const { points } = setup('e');
    const choices = lineChoices(points);
    expect(choices[0]?.label).toBe('PA1 and PA2, Copy of YZ Sym of Left');
    expect(choices.filter((c) => c.ref.pickup === 'pair')).toHaveLength(6);
    expect(choices.filter((c) => c.ref.pickup !== 'pair')).toHaveLength(12);
    expect(choices.at(-1)?.label).toBe('PA12, XZ Sym of Copy of YZ Sym of Left (azimuth)');
  });

  it('puts the pairs in the order of the plot numbers, whatever digits the array names end in', () => {
    const { points } = setup('e');
    // The first array on the plot has the highest number at the end of its name, so a sort on the label's last digits would put it last.
    const renamed = points.map((p) => ({ ...p, source: `Hang ${100 - p.arrayIndex}` }));
    const pairs = lineChoices(renamed).filter((c) => c.ref.pickup === 'pair');
    expect(pairs.map((c) => c.label.split(',')[0])).toEqual(lineChoices(points).filter((c) => c.ref.pickup === 'pair').map((c) => c.label.split(',')[0]));
    expect(pairs[0]?.label).toBe('PA1 and PA2, Hang 100');
  });

  it('offers no pair for an array with one pickup', () => {
    const { points } = setup('a');
    expect(lineChoices(points).every((c) => c.ref.pickup !== 'pair')).toBe(true);
  });

  it('keeps a choice in a drop-down value and reads it back', () => {
    const ref: LineRef = { array: 3, pickup: 'pair' };
    expect(parseRefKey(refKey(ref))).toEqual(ref);
    expect(parseRefKey('3:side')).toBeNull();
    expect(parseRefKey('')).toBeNull();
  });
});

describe('a cable pick', () => {
  it('sits where the line through one pair of pickups crosses the line through another', () => {
    const { points, sources, index } = setup('e');
    const right = index('YZ Sym of YZ Sym of Left');
    const centre = index('Copy of YZ Sym of Left');
    const [cp] = extraPoints([pick({ array: right, pickup: 'pair' }, { array: centre, pickup: 'pair' })], [], points, sources);
    expect(cp).toMatchObject({ label: 'CP1', kind: 'cable', at: { x: 0, y: 4.99 }, madeFrom: 'PA3/PA4 with PA1/PA2', shape: 'half' });
    // A dashed line from each of the four pickups to the pick.
    expect(cp?.guides).toHaveLength(4);
    expect(cp?.guides.every(([, to]) => to.x === 0 && to.y === 4.99)).toBe(true);
  });

  it("follows a single pickup's array azimuth, a compass bearing clockwise from +Y", () => {
    const { points, sources, index } = setup('a');
    const main = index('KARA II L Main');
    const out = index('KARA II L Out');
    const [cp] = extraPoints([pick({ array: main, pickup: 'front' }, { array: out, pickup: 'front' })], [], points, sources);
    expect(cp?.at).toEqual({ x: 10, y: -4.14 });
    expect(cp?.madeFrom).toBe('PA1 azimuth with PA3 azimuth');
    expect(cp?.guides).toHaveLength(2);
  });

  it('gives the same place from a single pickup as from its pair, since the pickups lie along the azimuth', () => {
    const { points, sources, index } = setup('e');
    const right = index('YZ Sym of YZ Sym of Left');
    const centre = index('Copy of YZ Sym of Left');
    const [single] = extraPoints([pick({ array: right, pickup: 'front' }, { array: centre, pickup: 'pair' })], [], points, sources);
    expect(single?.at).toEqual({ x: 0, y: 4.99 });
  });

  it('with Mirror ticked adds its twin at minus X as the next number', () => {
    const { points, sources, index } = setup('a');
    const main = index('KARA II L Main');
    const out = index('KARA II L Out');
    const list = extraPoints([pick({ array: main, pickup: 'front' }, { array: out, pickup: 'front' }, { mirror: true, weight: '150', notes: 'Feeder' }), pick(null, null)], [], points, sources);
    expect(list.map((p) => p.label)).toEqual(['CP1', 'CP2', 'CP3']);
    expect(list[1]).toMatchObject({ at: { x: -10, y: -4.14 }, madeFrom: 'Mirror of CP1', weight: 150, notes: 'Feeder' });
    expect(list[1]?.guides[0]?.[0].x).toBe(-10);
  });

  it('is not placed, and says why, when a line is not chosen, its pickups are off the plot or the lines do not cross', () => {
    const { points, sources, index } = setup('a');
    const left = index('KARA II L Main');
    const right = index('KARA II R Main');
    const list = extraPoints(
      [pick({ array: left, pickup: 'front' }, null), pick({ array: left, pickup: 'front' }, { array: 99, pickup: 'front' }), pick({ array: left, pickup: 'front' }, { array: right, pickup: 'front' })],
      [],
      points,
      sources,
    );
    expect(list.map((p) => p.at)).toEqual([null, null, null]);
    expect(list.map(notPlacedText)).toEqual(['Not placed: choose both lines', 'Not placed: a pickup it uses is not on the plot', 'Not placed: the lines do not cross']);
    expect(list.every((p) => p.guides.length === 0)).toBe(true);
  });
});

describe('a custom point', () => {
  it('takes its typed name, or C1, C2 ... counting only the blank names, and its typed place', () => {
    const list = extraPoints([], [{ ...newCustomPoint(), name: 'FOH', x: '1.5', y: '-20' }, { ...newCustomPoint(), x: '2', y: '3' }, { ...newCustomPoint(), name: ' ', x: '', y: '1' }], [], []);
    expect(list.map((p) => p.label)).toEqual(['FOH', 'C1', 'C2']);
    expect(list.map((p) => p.at)).toEqual([{ x: 1.5, y: -20 }, { x: 2, y: 3 }, null]);
    expect(list[0]).toMatchObject({ kind: 'custom', shape: 'one', madeFrom: '', guides: [] });
    expect(notPlacedText(list[2]!)).toBe('Not placed: type X and Y');
  });

  it('accepts only metres with at most two decimals, a minus for the other side, within the limit', () => {
    expect(parseCoord('-12.5')).toBe(-12.5);
    expect(parseCoord('3.25')).toBe(3.25);
    expect(parseCoord('3,25')).toBeNull();
    expect(parseCoord('−4')).toBe(-4);
    expect(parseCoord('-0')).toBe(0);
    for (const bad of ['', '1.234', 'abc', '10000', '1e3']) expect(parseCoord(bad)).toBeNull();
    expect(isValidCoord('')).toBe(true);
    expect(isValidCoord('1.234')).toBe(false);
    expect(isTypingCoord('-')).toBe(true);
    expect(isTypingCoord('12.')).toBe(true);
    expect(isTypingCoord('12.345')).toBe(false);
    expect(canonicalCoord(' 7.50 ')).toBe('7.5');
    expect(canonicalCoord('x')).toBe('');
  });

  it('keeps names and notes to one line of plain text', () => {
    expect(cleanPointText('a\nb\tc', 16)).toBe('abc');
    expect(cleanPointText('x'.repeat(20), 16)).toHaveLength(16);
  });
});

describe('the rigging summary table of cable picks and custom points', () => {
  it('lists each point with how it was made, its symbol, the weight as typed and its place, and says why one is not placed', () => {
    const { points, sources, index } = setup('a');
    const list = extraPoints(
      [pick({ array: index('KARA II L Main'), pickup: 'front' }, { array: index('KARA II L Out'), pickup: 'front' }, { weight: '150', notes: 'Feeder' })],
      [{ ...newCustomPoint(), name: 'FOH', notes: 'Delay' }],
      points,
      sources,
    );
    expect(pointTableRows(list, defaultSymbolValues(), '-')).toEqual([
      ['CP1', 'PA1 azimuth with PA3 azimuth', '0.5 t', '150*', '10.00*', '-4.14*', '-', 'Feeder'],
      ['FOH', 'Custom point', '1 t', '-', '-', '-', '-', 'Not placed: type X and Y. Delay'],
    ]);
  });
});

describe('Update from PDF', () => {
  it('keeps the lines of an array that is still in the new report, at its new place in the list', () => {
    const { doc, index } = setup('e');
    const saved = doc.result.report;
    const right = index('YZ Sym of YZ Sym of Left');
    const next = { ...saved, sources: [...saved.sources].reverse() };
    const moved = next.sources.findIndex((s) => s.name === 'YZ Sym of YZ Sym of Left');
    const { kept, reset } = trackCablePicks(saved, next, [pick({ array: right, pickup: 'pair' }, null)]);
    expect(kept[0]?.a).toEqual({ array: moved, pickup: 'pair' });
    expect(reset).toEqual([]);
  });

  it('clears a line whose array is gone, numbering the picks as the plot does, and lists it', () => {
    const { doc, index } = setup('e');
    const saved = doc.result.report;
    const gone = 'Copy of YZ Sym of Left';
    const next = { ...saved, sources: saved.sources.filter((s) => s.name !== gone) };
    const right = index('YZ Sym of YZ Sym of Left');
    const picks = [pick({ array: right, pickup: 'pair' }, null, { mirror: true }), pick({ array: right, pickup: 'front' }, { array: index(gone), pickup: 'pair' })];
    const { kept, reset } = trackCablePicks(saved, next, picks);
    expect(kept[1]?.b).toBeNull();
    expect(kept[1]?.a).not.toBeNull();
    expect(reset).toEqual([{ pick: 'CP3', line: 'both pickups', array: gone }]);
    expect(cablePickChanges(saved, next, picks)).toEqual([expect.objectContaining({ kind: 'changed', array: gone, what: 'Auto cable pick CP3, line from both pickups' })]);
  });
});
