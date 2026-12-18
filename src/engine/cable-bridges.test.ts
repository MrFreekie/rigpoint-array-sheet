import { describe, expect, it } from 'vitest';
import {
  BRIDGE_PICKUPS_MAX,
  bridgeNotPlacedText,
  bridgeShares,
  bridgeTable,
  cableBridges,
  canonicalAzimuth,
  canonicalLength,
  canonicalWidth,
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
  savedAzimuth,
  savedCoord,
  savedLength,
  savedWidth,
  withPickupAdded,
  withPickupRemoved,
  type CableBridge,
} from './cable-bridges';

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
    expect(parseAzimuth('45,5')).toBe(45.5);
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
    const b = bridge({ pickups: [{ name: 'A', extra: '1' }, { name: 'B', extra: '2' }, { name: 'C', extra: '3' }] });
    const more = withPickupAdded(b);
    expect(more.pickups.map((p) => p.name)).toEqual(['A', 'B', '', 'C']);
    expect(withPickupRemoved(more).pickups.map((p) => p.name)).toEqual(['A', 'B', 'C']);
    expect(withPickupRemoved(withPickupRemoved(more)).pickups.map((p) => p.name)).toEqual(['A', 'C']);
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
    b.pickups[1] = { name: '', extra: '25.5' };
    const [plot] = cableBridges([b]);
    expect(plot?.pickups.map((p) => p.load)).toEqual([40, 135.5, 110, 40]);
    expect(plot?.weight).toBe(300);
    const [bare] = cableBridges([withPickups(3)]);
    expect(bare?.pickups.map((p) => p.load)).toEqual([null, null, null]);
  });

  it('numbers the pickups TP1, TP2 ... across the whole show, a name keeping its place, and the twin after its bridge', () => {
    const first = withPickups(3, { mirror: true });
    first.pickups[1] = { name: 'Stage', extra: '5' };
    const second = withPickups(2, { x: '10' });
    const plots = cableBridges([first, second]);
    expect(plots.map((p) => p.label)).toEqual(['Bridge A', 'Bridge B', 'Bridge C']);
    expect(plots[0]?.pickups.map((p) => p.label)).toEqual(['TP1', 'Stage', 'TP3']);
    // The twin takes its own numbers, never the typed name, and keeps the additional weight.
    expect(plots[1]?.twin).toBe(true);
    expect(plots[1]?.pickups.map((p) => p.label)).toEqual(['TP4', 'TP5', 'TP6']);
    expect(plots[1]?.pickups.map((p) => p.extra)).toEqual([null, 5, null]);
    expect(plots[2]?.pickups.map((p) => p.label)).toEqual(['TP7', 'TP8']);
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
    expect(cableBridges([newCableBridge(), bridge()])[1]?.pickups.map((p) => p.label)).toEqual(['TP3', 'TP4']);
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

  it('is saved as typed when it is not a number, so it reopens as wrong and not as the default', () => {
    expect(savedAzimuth(' 400 ')).toBe('400');
    expect(savedAzimuth('90.0')).toBe('90');
    expect(savedLength('.5')).toBe('.5');
    expect(savedWidth('')).toBe('');
    expect(savedCoord('1.50')).toBe('1.5');
    expect(savedCoord('x')).toBe('x');
  });

  it('names the labels that more than one point on the plot carries', () => {
    const plots = cableBridges([withPickups(2, { pickups: [{ name: 'TP4', extra: '' }, { name: '', extra: '' }] })]);
    expect([...repeatedLabels(plots)]).toEqual([]);
    expect([...repeatedLabels(plots, ['TP4', 'PA1'])]).toEqual(['TP4']);
    const twice = cableBridges([withPickups(2, { pickups: [{ name: 'S', extra: '' }, { name: 'S', extra: '' }] })]);
    expect([...repeatedLabels(twice)]).toEqual(['S']);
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

  it('has a row for each pickup with a star on the loads and the positions, and no Additional column when none is typed', () => {
    const t = bridgeTable(plots(), '-');
    expect(t.columns).toEqual(['Point', 'Bridge', 'Share', 'Load (kg)', 'X (m)', 'Y (m)', 'Z (m)']);
    expect(t.widthsMm.reduce((a, b) => a + b, 0)).toBe(192);
    expect(t.rows[0]).toEqual(['TP1', 'Bridge A, 3.06* m, tilt 11.3* degrees', '13.3%*', '40*', '0.00*', '10.00*', '0.00*']);
    expect(t.rows[1]).toEqual(['TP2', 'Bridge A, 3.06* m, tilt 11.3* degrees', '36.7%*', '110*', '1.00*', '10.00*', '0.20*']);
  });

  it('adds the Additional column when one is typed, and says why a bridge is not placed', () => {
    const b = bridge({ weight: '100', length: '', pickups: [{ name: '', extra: '12' }, newBridgePickup()] });
    const t = bridgeTable(cableBridges([b]), '-');
    expect(t.columns).toContain('Additional (kg)');
    expect(t.widthsMm.reduce((a, c) => a + c, 0)).toBe(192);
    expect(t.rows[0]).toEqual(['TP1', 'Bridge A, not placed: type the length', '50.0%*', '12*', '62*', '-', '-', '-']);
    expect(t.rows[1]?.[3]).toBe('-');
  });

  it('says the length of a level bridge plainly', () => {
    expect(bridgeTable(cableBridges([withPickups(2)]), '-').rows[0]?.[1]).toBe('Bridge A, 3.00* m');
  });
});
