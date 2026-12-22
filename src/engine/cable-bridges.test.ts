import { describe, expect, it } from 'vitest';
import { defaultSymbolValues } from '../engine/markers';
import {
  BRIDGE_PICKUPS_MAX,
  bridgeWeightTable,
  bridgeNotPlacedText,
  bridgeOffPlotText,
  bridgeSizeText,
  splitBridgeNote,
  bridgeShares,
  bridgeTable,
  cableBridges,
  canonicalAzimuth,
  canonicalLength,
  canonicalWidth,
  savedAzimuth,
  savedCoord,
  savedLength,
  savedWidth,
  isTypingAzimuth,
  isTypingLength,
  isTypingWidth,
  maxPickups,
  newBridgePickup,
  newCableBridge,
  parseAzimuth,
  parseLength,
  parseWidth,
  repeatedLabels,
  withPickupAdded,
  withPickupRemoved,
  withPickupsFitted,
  type CableBridge,
} from './cable-bridges';
import { canonicalCoord } from './extra-points';

const bridge = (patch: Partial<CableBridge> = {}): CableBridge => ({ ...newCableBridge(), x: '0', y: '10', ...patch });
const withPickups = (n: number, patch: Partial<CableBridge> = {}): CableBridge => bridge({ pickups: Array.from({ length: n }, newBridgePickup), ...patch });

describe('bridgeShares', () => {
  it('gives the shares of a continuous beam with equal spans on rigid supports', () => {
    expect(bridgeShares(2)).toEqual([0.5, 0.5]);
    const near = (got: number[], want: number[]) => {
      expect(got).toHaveLength(want.length);
      want.forEach((w, i) => expect(got[i]).toBeCloseTo(w, 12));
    };
    near(bridgeShares(3), [3 / 16, 5 / 8, 3 / 16]);
    near(bridgeShares(4), [2 / 15, 11 / 30, 11 / 30, 2 / 15]);
    near(bridgeShares(5), [11 / 112, 2 / 7, 13 / 56, 2 / 7, 11 / 112]);
  });

  it('adds to 1 and is the same from either end, for 2 to 50 supports', () => {
    for (let n = 2; n <= BRIDGE_PICKUPS_MAX; n++) {
      const s = bridgeShares(n);
      expect(s).toHaveLength(n);
      expect(s.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      s.forEach((v, i) => expect(v).toBeCloseTo(s[n - 1 - i] as number, 12));
    }
  });
});

describe('typed figures', () => {
  it('reads a length, an azimuth and a width in their ranges', () => {
    expect(parseLength('3')).toBe(3);
    expect(parseLength('100')).toBe(100);
    expect(parseLength('100.01')).toBeNull();
    expect(parseLength('0')).toBeNull();
    expect(parseLength('2.555')).toBeNull();
    expect(parseAzimuth('-360')).toBe(-360);
    expect(parseAzimuth('45.5')).toBe(45.5);
    expect(parseAzimuth('45,5')).toBeNull();
    expect(parseAzimuth('361')).toBeNull();
    expect(parseAzimuth('12.25')).toBeNull();
    expect(parseWidth('0.2')).toBe(0.2);
    expect(parseWidth('0.19')).toBeNull();
    expect(parseWidth('5')).toBe(5);
    expect(parseWidth('5.01')).toBeNull();
    expect(canonicalLength('3.50')).toBe('3.5');
    expect(canonicalAzimuth('abc')).toBe('');
    expect(canonicalWidth('0.1')).toBe('');
  });

  it('allows only what a figure can start as while it is typed', () => {
    expect(isTypingLength('12.')).toBe(true);
    expect(isTypingLength('1234')).toBe(false);
    expect(isTypingAzimuth('-')).toBe(true);
    expect(isTypingAzimuth('90.55')).toBe(false);
    expect(isTypingWidth('0.')).toBe(true);
    expect(isTypingWidth('12')).toBe(false);
  });
});

describe('pickups', () => {
  it('allow 4 on 3 m and not 5, and 50 at most', () => {
    expect(maxPickups('3')).toBe(4);
    expect(maxPickups('3.99')).toBe(4);
    expect(maxPickups('4')).toBe(5);
    expect(maxPickups('0.5')).toBe(1);
    expect(maxPickups('100')).toBe(50);
    // With no usable length there is room for the two ends only, so Add pickup is off.
    expect(maxPickups('')).toBe(2);
    expect(maxPickups('.5')).toBe(2);
    expect(maxPickups('abc')).toBe(2);
  });

  it('are added as the last interior one and removed from there, keeping the ends and what was typed', () => {
    const b = bridge({ pickups: [{ extra: '1' }, { extra: '2' }, { extra: '3' }] });
    const more = withPickupAdded(b);
    expect(more.pickups.map((p) => p.extra)).toEqual(['1', '2', '', '3']);
    expect(withPickupRemoved(more).pickups.map((p) => p.extra)).toEqual(['1', '2', '3']);
    expect(withPickupRemoved(withPickupRemoved(more)).pickups.map((p) => p.extra)).toEqual(['1', '3']);
    const two = withPickupRemoved(withPickupRemoved(more));
    expect(withPickupRemoved(two)).toBe(two);
  });

  it('are not added when the next spread would be under 1 m, which is 4 on 3 m', () => {
    let b = newCableBridge();
    expect(b.pickups).toHaveLength(2);
    b = withPickupAdded(withPickupAdded(b));
    expect(b.pickups).toHaveLength(4);
    expect(withPickupAdded(b)).toBe(b);
    const long = bridge({ length: '100', pickups: Array.from({ length: 50 }, newBridgePickup) });
    expect(withPickupAdded(long)).toBe(long);
  });
});

describe('cableBridges', () => {
  it('puts the pickups evenly between the ends, azimuth 90 towards +X and 0 towards +Y, and the outline 0.3 m wide around the line', () => {
    const [east] = cableBridges([withPickups(4, { x: '2', y: '5' })]);
    expect(east?.pickups.map((p) => p.at)).toEqual([
      { x: 2, y: 5 },
      { x: 3, y: 5 },
      { x: 4, y: 5 },
      { x: 5, y: 5 },
    ]);
    expect(east?.corners).toEqual([
      { x: 2, y: 4.85 },
      { x: 2, y: 5.15 },
      { x: 5, y: 5.15 },
      { x: 5, y: 4.85 },
    ]);
    const [north] = cableBridges([withPickups(2, { x: '0', y: '0', azimuth: '0' })]);
    expect(north?.pickups.map((p) => p.at)).toEqual([{ x: 0, y: 0 }, { x: 0, y: 3 }]);
    expect(north?.corners?.map((c) => c.x)).toEqual([0.15, -0.15, -0.15, 0.15]);
    expect(north?.spacing).toBe(3);
  });

  it('shares the typed weight and adds each pickup its own additional weight, shown in whole kilograms', () => {
    const b = withPickups(4, { weight: '300' });
    b.pickups[1] = { extra: '25.5' };
    const [plot] = cableBridges([b]);
    expect(plot?.pickups.map((p) => p.load)).toEqual([40, 135.5, 110, 40]);
    expect(plot?.weight).toBe(300);
    const [bare] = cableBridges([withPickups(3)]);
    expect(bare?.pickups.map((p) => p.load)).toEqual([null, null, null]);
  });

  it('labels the pickups CB1, CB2 ... across the whole show, the twin after its bridge with the same prefix and the next numbers', () => {
    const first = withPickups(3, { mirror: true });
    first.pickups[1] = { extra: '5' };
    const second = withPickups(2, { x: '10' });
    const plots = cableBridges([first, second]);
    expect(plots.map((p) => p.label)).toEqual(['Bridge A', 'Bridge B', 'Bridge C']);
    expect(plots[0]?.pickups.map((p) => p.label)).toEqual(['CB1', 'CB2', 'CB3']);
    // The twin takes the next numbers, and keeps the additional weight.
    expect(plots[1]?.twin).toBe(true);
    expect(plots[1]?.pickups.map((p) => p.label)).toEqual(['CB4', 'CB5', 'CB6']);
    expect(plots[1]?.pickups.map((p) => p.extra)).toEqual([null, 5, null]);
    expect(plots[2]?.pickups.map((p) => p.label)).toEqual(['CB7', 'CB8']);
  });

  it('puts the cable bridge prefix of Settings in front of the number, the twin keeping it, and uses CB when none is given', () => {
    const plots = cableBridges([withPickups(2, { mirror: true }), withPickups(2, { x: '10' })], 'Stage');
    expect(plots.map((p) => p.pickups.map((q) => q.label))).toEqual([['Stage1', 'Stage2'], ['Stage3', 'Stage4'], ['Stage5', 'Stage6']]);
    expect(cableBridges([withPickups(2)])[0]?.pickups.map((q) => q.label)).toEqual(['CB1', 'CB2']);
  });

  it('turns the twin over the Y axis: X and azimuth reversed, the same height, length and loads', () => {
    const b = withPickups(3, { x: '4', y: '2', azimuth: '60', z1: '8', z2: '1', weight: '200', mirror: true });
    const [a, twin] = cableBridges([b]);
    expect(twin?.pickups.map((p) => p.at)).toEqual(a?.pickups.map((p) => ({ x: -(p.at?.x ?? 0) || 0, y: p.at?.y })));
    expect(twin?.pickups.map((p) => p.z)).toEqual(a?.pickups.map((p) => p.z));
    expect(twin?.pickups.map((p) => p.load)).toEqual(a?.pickups.map((p) => p.load));
    expect(twin?.length).toBe(a?.length);
  });

  it('takes height from Z at the first end and the rise to the second, and never lets Z change a load', () => {
    const level = cableBridges([withPickups(3, { weight: '300', z1: '10' })])[0]!;
    const tilted = cableBridges([withPickups(3, { weight: '300', z1: '10', z2: '0.6' })])[0]!;
    expect(level.pickups.map((p) => p.z)).toEqual([10, 10, 10]);
    expect(tilted.pickups.map((p) => p.z)).toEqual([10, 10.3, 10.6]);
    expect(tilted.length).toBe(3);
    expect(tilted.length3d).toBe(3.06);
    expect(tilted.tilt).toBe(11.3);
    expect(tilted.pickups.map((p) => p.load)).toEqual(level.pickups.map((p) => p.load));
    expect(tilted.pickups.map((p) => p.at)).toEqual(level.pickups.map((p) => p.at));
  });

  it('does not place a bridge with no position, no length or pickups under 1 m apart, and says which', () => {
    expect(cableBridges([newCableBridge()])[0]?.notPlaced).toBe('no position');
    expect(cableBridges([bridge({ length: '' })])[0]?.notPlaced).toBe('no length');
    expect(cableBridges([bridge({ length: '.5' })])[0]?.notPlaced).toBe('bad length');
    expect(cableBridges([bridge({ x: '--', y: '2' })])[0]?.notPlaced).toBe('bad position');
    const close = cableBridges([withPickups(5)])[0]!;
    expect(close.notPlaced).toBe('too close');
    expect(close.pickups.map((p) => p.at)).toEqual([null, null, null, null, null]);
    expect(close.corners).toBeNull();
    expect(cableBridges([withPickups(4)])[0]?.notPlaced).toBeUndefined();
    // A bridge that is not placed still has its numbers.
    expect(cableBridges([newCableBridge(), bridge()])[1]?.pickups.map((p) => p.label)).toEqual(['CB3', 'CB4']);
  });

  it('does not draw a figure that is typed and wrong as if it were blank: the bridge is not placed and says which to check', () => {
    const reason = (over: Partial<CableBridge>) => cableBridges([withPickups(2, over)])[0];
    expect(reason({ azimuth: '400' })?.notPlaced).toBe('bad azimuth');
    expect(reason({ azimuth: 'x' })?.notPlaced).toBe('bad azimuth');
    expect(reason({ width: '0.1' })?.notPlaced).toBe('bad width');
    expect(reason({ width: '9' })?.notPlaced).toBe('bad width');
    expect(reason({ z1: 'q' })?.notPlaced).toBe('bad height');
    expect(reason({ z2: 'q' })?.notPlaced).toBe('bad rise');
    expect(reason({ azimuth: '400' })?.corners).toBeNull();
    expect(reason({ azimuth: '400' })?.pickups.map((p) => p.at)).toEqual([null, null]);
    expect(bridgeNotPlacedText('bad azimuth')).toBe('Not placed: check the azimuth');
    expect(bridgeNotPlacedText('bad width')).toBe('Not placed: check the width');
    expect(bridgeNotPlacedText('bad length')).toBe('Not placed: check the length');
    expect(bridgeNotPlacedText('no length')).toBe('Not placed: type the length');
    expect(bridgeNotPlacedText('too close')).toBe('Not placed: pickups under 1 m apart');
  });

  it('is saved as typed when it cannot be used, so it reopens as wrong and not as the default', () => {
    expect(savedAzimuth(' 400 ')).toBe('400');
    expect(savedAzimuth('90.0')).toBe('90');
    expect(savedLength('.5')).toBe('.5');
    expect(savedWidth('')).toBe('');
    expect(savedCoord('1.50')).toBe('1.5');
    expect(savedCoord('1,5')).toBe('1,5');
    expect(savedCoord('x')).toBe('x');
  });

  it('is written blank by the canonical functions when it cannot be used, and plainly when it can', () => {
    expect(canonicalAzimuth(' 400 ')).toBe('');
    expect(canonicalAzimuth('90.25')).toBe('');
    expect(canonicalAzimuth('90.0')).toBe('90');
    expect(canonicalAzimuth('90')).toBe('90');
    expect(canonicalLength('.5')).toBe('');
    expect(canonicalLength('2.50')).toBe('2.5');
    expect(canonicalWidth('')).toBe('');
    expect(canonicalCoord('1.50')).toBe('1.5');
    expect(canonicalCoord('x')).toBe('');
    expect(canonicalCoord('1,5')).toBe('');
  });

  it('names the labels that more than one point on the plot carries', () => {
    const plots = cableBridges([withPickups(2), withPickups(2, { x: '9' })]);
    expect([...repeatedLabels(plots)]).toEqual([]);
    // A prefix of PA gives PA1, which an array pickup of the report may already have.
    expect([...repeatedLabels(plots, ['CB4', 'PA1'])]).toEqual(['CB4']);
    // The same label is the same in any case, so a custom point named c11 repeats the bridge's C11.
    expect([...repeatedLabels(cableBridges([withPickups(2)], 'C1'), ['c11'])]).toEqual(['C11']);
  });

  it('takes a blank azimuth or width as its default', () => {
    const [plot] = cableBridges([withPickups(2, { azimuth: '', width: '' })]);
    expect(plot?.pickups[1]?.at).toEqual({ x: 3, y: 10 });
    expect(plot?.width).toBe(0.3);
  });
});

describe('bridgeTable', () => {
  const plots = () => {
    const b = withPickups(4, { weight: '300', z2: '0.6' });
    return cableBridges([b]);
  };

  it('has a row for each pickup with its bridge and its load, which ends in a star, and its position in stars, with no share or additional weight', () => {
    const t = bridgeTable(plots(), defaultSymbolValues());
    expect(t.columns).toEqual(['Point', 'Bridge', 'X (m*)', 'Y (m*)', 'Z (m*)', 'Load (kg*)', 'Rating (symbol, Settings)']);
    expect(t.widthsMm.reduce((a, b) => a + b, 0)).toBe(192);
    const at = expect.stringMatching(/^-?\d+\.\d\d\*$/);
    expect(t.rows[0]).toEqual(['CB1', 'Bridge A, along 3.06* m, tilt 11.3*°', at, at, at, '40*', '0.5 t']);
    expect(t.rows[1]).toEqual(['CB2', 'Bridge A, along 3.06* m, tilt 11.3*°', at, at, at, '110*', '0.5 t']);
    // Y is counted from the added X axis when that is the origin; X and Z stay.
    const moved = bridgeTable(plots(), defaultSymbolValues(), 2);
    expect(Number(moved.rows[0]?.[3]?.replace('*', ''))).toBeCloseTo(Number(t.rows[0]?.[3]?.replace('*', '')) - 2);
    expect([moved.rows[0]?.[2], moved.rows[0]?.[4]]).toEqual([t.rows[0]?.[2], t.rows[0]?.[4]]);
  });

  it('keeps the same columns when an additional weight is typed, and says why a bridge is not placed', () => {
    const b = bridge({ weight: '100', length: '', pickups: [{ extra: '12' }, newBridgePickup()] });
    const t = bridgeTable(cableBridges([b]), defaultSymbolValues());
    expect(t.columns).toEqual(['Point', 'Bridge', 'X (m*)', 'Y (m*)', 'Z (m*)', 'Load (kg*)', 'Rating (symbol, Settings)']);
    expect(t.rows[0]).toEqual(['CB1', 'Bridge A, NOT ON PLOT: type the length', '–', '–', '–', '62*', '0.5 t']);
  });

  it('says what a mirror is the mirror of, and marks a bridge that is not on the plot in capitals', () => {
    const t = bridgeTable(cableBridges([withPickups(2, { mirror: true }), newCableBridge()]), defaultSymbolValues());
    expect([...new Set(t.rows.map((r) => r[1]))]).toEqual(['Bridge A', 'Bridge B, mirror of Bridge A', 'Bridge C, NOT ON PLOT: type X and Y']);
    // The words of a mirror are the note at the end of the cell, set smaller and in grey; no other row has one.
    expect([...new Set(t.rows.map((r, i) => `${r[1]}|${t.notes?.[i]}`))]).toEqual(['Bridge A|', 'Bridge B, mirror of Bridge A|mirror of Bridge A', 'Bridge C, NOT ON PLOT: type X and Y|']);
    expect(t.notes).toHaveLength(t.rows.length);
    expect(bridgeOffPlotText('bad azimuth')).toBe('NOT ON PLOT: check the azimuth');
    expect(cableBridges([withPickups(2, { mirror: true })])[1]?.mirrorOf).toBe('Bridge A');
    expect(cableBridges([withPickups(2)])[0]?.mirrorOf).toBeNull();
  });

  it('says not typed, and never just a dash, for a load with no bridge weight', () => {
    const none = bridgeTable(cableBridges([withPickups(2, { pickups: [{ extra: '5' }, newBridgePickup()] })]), defaultSymbolValues());
    expect(none.rows[0]?.slice(4)).toEqual(['not typed', 'not typed', '0.5 t']);
    const typed = bridgeTable(cableBridges([withPickups(2, { weight: '100', z1: '8' })]), defaultSymbolValues());
    expect(typed.rows[0]?.slice(4)).toEqual(['8.00*', '50*', '0.5 t']);
    expect(cableBridges([withPickups(2, { z2: '1' })])[0]?.heightTyped).toBe(true);
    expect(cableBridges([withPickups(2)])[0]?.heightTyped).toBe(false);
  });

  it('lists the weight of each bridge, a mirror as its own bridge, with not typed for a missing weight and nothing added to it', () => {
    const t = bridgeWeightTable(
      cableBridges([
        withPickups(3, { weight: '300', mirror: true, pickups: [{ extra: '10' }, newBridgePickup(), { extra: '2.5' }] }),
        withPickups(2, { pickups: [{ extra: '5' }, newBridgePickup()] }),
        withPickups(2),
      ]),
    );
    expect(t.columns).toEqual(['Bridge', 'Pickups', 'Length (m)', 'Bridge and cable run (kg)']);
    expect(t.widthsMm.reduce((a, c) => a + c, 0)).toBe(192);
    expect(t.rows).toEqual([
      ['Bridge A', '3', '3.00*', '300*'],
      ['Bridge B, mirror of Bridge A', '3', '3.00*', '300*'],
      ['Bridge C', '2', '3.00*', 'not typed'],
      ['Bridge D', '2', '3.00*', 'not typed'],
    ]);
  });

  it('says the size in full for the box, with the way the tilt runs, and shortly for a table', () => {
    const [up] = cableBridges([withPickups(2, { z2: '0.6' })]);
    expect(bridgeSizeText(up!, '', true)).toBe('plan 3.00 m, along bridge 3.06 m, tilt 11.3 degrees from horizontal, up towards point 2');
    expect(bridgeSizeText(up!, '*')).toBe('plan 3.00* m, along 3.06* m, tilt 11.3*°');
    const [down] = cableBridges([withPickups(2, { z2: '-0.6' })]);
    expect(bridgeSizeText(down!, '', true)).toContain('down towards point 2');
    expect(bridgeSizeText(down!, '*')).toBe('plan 3.00* m, along 3.06* m, tilt 11.3*°');
  });

  it('takes off the last interior pickups when the length is shortened, keeping the ends, and not while the length is half typed', () => {
    const six = withPickups(6, { length: '5', pickups: ['1', '2', '3', '4', '5', '6'].map((extra) => ({ extra })) });
    const fitted = withPickupsFitted({ ...six, length: '3' });
    expect(fitted.bridge.pickups.map((p) => p.extra)).toEqual(['1', '2', '3', '6']);
    expect(fitted.removed).toBe(2);
    expect(fitted.extras).toBe(2);
    expect(cableBridges([fitted.bridge])[0]?.notPlaced).toBeUndefined();
    expect(withPickupsFitted({ ...six, length: '1' }).bridge.pickups.map((p) => p.extra)).toEqual(['1', '6']);
    expect(withPickupsFitted({ ...six, length: '0.5' }).bridge.pickups).toHaveLength(2);
    for (const half of ['', '.', '.5x', '-3', '0', '101', 'abc']) {
      expect(withPickupsFitted({ ...six, length: half })).toEqual({ bridge: { ...six, length: half }, removed: 0, extras: 0 });
    }
    // Room for them all leaves the bridge as it is, and only blank ones are not counted as weights.
    expect(withPickupsFitted(six).removed).toBe(0);
    const blank = withPickups(5, { length: '5' });
    expect(withPickupsFitted({ ...blank, length: '2' })).toMatchObject({ removed: 2, extras: 0 });
  });

  it('prints the value Settings has for the bridge symbol in the Rating column, as typed, with no default word, sign or comparison', () => {
    const typed = { ...defaultSymbolValues(), half: '250 kg' };
    expect(bridgeTable(plots(), typed).rows.map((r) => r[6])).toEqual(['250 kg', '250 kg', '250 kg', '250 kg']);
    expect(bridgeTable(plots(), defaultSymbolValues()).rows.every((r) => r[6] === '0.5 t')).toBe(true);
  });

  it('leaves the length to the Bridge weights table: a level bridge is its name alone, a tilted one adds only how it tilts', () => {
    expect(bridgeTable(cableBridges([withPickups(2)]), defaultSymbolValues()).rows[0]?.[1]).toBe('Bridge A');
    expect(bridgeTable(cableBridges([withPickups(2, { z2: '1' })]), defaultSymbolValues()).rows[0]?.[1]).not.toContain('plan');
  });

  it('gives the Bridge weights table a Length (m) column, the plan length with its star, and a dash for a bridge with none or not placed', () => {
    const t = bridgeWeightTable(cableBridges([withPickups(2), withPickups(2, { length: '' }), newCableBridge()]));
    expect(t.columns[2]).toBe('Length (m)');
    expect(t.rows.map((r) => r[2])).toEqual(['3.00*', '–', '–']);
    expect(t.widthsMm.reduce((a, c) => a + c, 0)).toBe(192);
  });

  it('cuts the note off the end of a Bridge cell, and leaves a cell without one whole', () => {
    expect(splitBridgeNote('Bridge B, mirror of Bridge A', 'mirror of Bridge A')).toEqual({ main: 'Bridge B, ', note: 'mirror of Bridge A' });
    expect(splitBridgeNote('Bridge A', '')).toEqual({ main: 'Bridge A', note: '' });
    expect(splitBridgeNote('Bridge A', undefined)).toEqual({ main: 'Bridge A', note: '' });
  });
});
