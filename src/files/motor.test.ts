import { describe, expect, it } from 'vitest';
import { bridgeTable, newCableBridge } from '../engine/cable-bridges';
import { newCablePick, newCustomPoint, POINT_TABLE_MOTOR_WIDTHS_MM } from '../engine/extra-points';
import { RIGGING_PICKUP_MOTOR_WIDTHS_MM } from '../print/pdf-layout';
import { motorTable, trackMotors, type MotorRef } from '../engine/motor-patch';
import { parseFixture } from '../testing/fixtures';
import { sheetModel } from '../ui/sheet-model';
import { serialiseDoc, openFileText } from './array-file-io';
import { editKey, newDoc, withCableBridges, withCablePicks, withCustomPoints, type Doc } from './doc';
import { copyToMirror } from './mirror-copy';
import { motorOf, withMotor } from './motor';

const NOW = new Date(2026, 9, 23, 9, 0);

/** Report a with one of each kind of point, the cable pick and the bridge mirrored. */
function doc(): Doc {
  let d = newDoc(parseFixture('a'), 'a.pdf');
  d = withCablePicks(d, [{ ...newCablePick(), mirror: true }]);
  d = withCustomPoints(d, [newCustomPoint()]);
  return withCableBridges(d, [{ ...newCableBridge(), mirror: true }]);
}

function pair(d: Doc) {
  const [from, to] = [...sheetModel(d, false).mirrors].find(([i]) => d.result.report.sources[i]!.pickups.length > 0)!;
  return { from, to, side: d.result.report.sources[from]!.pickups[0]!.which };
}

const every = (d: Doc): MotorRef[] => [
  { kind: 'array', index: pair(d).from, side: pair(d).side },
  { kind: 'pick', i: 0, twin: false },
  { kind: 'pick', i: 0, twin: true },
  { kind: 'custom', i: 0 },
  { kind: 'bridge', i: 0, pickup: 1, twin: false },
  { kind: 'bridge', i: 0, pickup: 1, twin: true },
];

describe('the motor patch', () => {
  it('keeps each point its own feeder and way, mirror twins included, through save and open', () => {
    let d = doc();
    every(d).forEach((ref, n) => {
      d = withMotor(withMotor(d, ref, 'feeder', `F${n} `), ref, 'way', String(n));
    });
    const open = openFileText(serialiseDoc(d, '0.1.0', NOW), null).doc;
    every(d).forEach((ref, n) => expect(motorOf(open, ref)).toEqual({ feeder: `F${n}`, way: String(n) }));
  });

  it('counts as a change, and an emptied box is the same as one never typed', () => {
    const d = doc();
    for (const ref of every(d)) {
      const typed = withMotor(d, ref, 'way', '3');
      expect(editKey(typed)).not.toBe(editKey(d));
      expect(editKey(withMotor(typed, ref, 'way', ''))).toBe(editKey(d));
    }
  });

  it('cannot change a read-only file', () => {
    const locked = { ...doc(), locked: true };
    for (const ref of every(locked)) expect(withMotor(locked, ref, 'way', '3')).toBe(locked);
  });

  it('goes to the mirror as it is typed only with the tick on, and never with Copy to mirror', () => {
    const d = doc();
    const { from, to, side } = pair(d);
    const ref: MotorRef = { kind: 'array', index: from, side };
    const off = withMotor(d, ref, 'feeder', 'A');
    expect(off.motors[to]).toBeUndefined();
    expect(copyToMirror(off, from).doc.motors[to]).toBeUndefined();
    const auto = { ...d, job: { ...d.job, mirrorAuto: true } };
    const on = withMotor(auto, ref, 'feeder', 'A');
    expect(Object.values(on.motors[to] ?? {})).toEqual([{ feeder: 'A', way: '' }]);
    expect(withMotor(on, ref, 'feeder', '').motors[to]).toBeUndefined();
    for (const other of every(auto).slice(1)) expect(withMotor(auto, other, 'feeder', 'A').motors).toEqual({});
  });

  it('follows an array through Update from PDF, and lists a pickup that is gone', () => {
    const d = doc();
    const { from, side } = pair(d);
    const typed = withMotor(d, { kind: 'array', index: from, side }, 'way', '4');
    const report = typed.result.report;
    expect(trackMotors(report, report, typed.motors)).toEqual({ kept: typed.motors, reset: [] });
    const without = { ...report, sources: report.sources.map((s, i) => (i === from ? { ...s, pickups: [] } : s)) };
    const gone = trackMotors(report, without, typed.motors);
    expect(gone.kept).toEqual({});
    expect(gone.reset).toHaveLength(1);
  });

  it('adds Feeder and Way at the end of a table, inside the same 192 mm', () => {
    for (const widths of [RIGGING_PICKUP_MOTOR_WIDTHS_MM, POINT_TABLE_MOTOR_WIDTHS_MM, bridgeTable([], doc().symbolValues).motorWidthsMm!]) {
      expect(motorTable([], widths, [], []).widthsMm.reduce((a, b) => a + b, 0)).toBe(192);
    }
    const t = motorTable(['Point'], [153], [['PA1'], ['PA2']], [{ feeder: ' A ', way: '2' }]);
    expect(t.columns).toEqual(['Point', 'Ch', 'Feeder', 'Way']);
    expect(t.rows).toEqual([['PA1', '', 'A', '2'], ['PA2', '', '', '']]);
  });
});

describe('a mirrored cable pick', () => {
  const picked = (mirrorAuto: boolean, mirror = true): Doc => {
    const d = withCablePicks(newDoc(parseFixture('a'), 'a.pdf'), [{ ...newCablePick(), mirror }]);
    return { ...d, job: { ...d.job, motorShow: true, mirrorAuto } };
  };
  const at = (twin: boolean): MotorRef => ({ kind: 'pick', i: 0, twin });

  it('copies feeder and way to the other side as typed, both ways, but not the channel', () => {
    let d = withMotor(picked(true), at(false), 'feeder', 'MC1');
    d = withMotor(d, at(true), 'way', '4');
    d = withMotor(d, at(false), 'channel', '7');
    expect(motorOf(d, at(true))).toEqual({ feeder: 'MC1', way: '4' });
    expect(motorOf(d, at(false))).toEqual({ feeder: 'MC1', way: '4', channel: '7' });
    expect(motorOf(withMotor(d, at(false), 'feeder', ''), at(true)).feeder).toBe('');
  });

  it('copies nothing with the tick off, or when the pick is not mirrored', () => {
    for (const d of [picked(false), picked(true, false)]) {
      expect(motorOf(withMotor(d, at(false), 'feeder', 'MC1'), at(true)).feeder).toBe('');
    }
  });
});

describe('a mirrored cable bridge', () => {
  const bridged = (mirrorAuto: boolean, mirror = true): Doc => {
    const d = withCableBridges(newDoc(parseFixture('a'), 'a.pdf'), [{ ...newCableBridge(), x: '-5', y: '8', length: '10', mirror }]);
    return { ...d, job: { ...d.job, motorShow: true, mirrorAuto } };
  };
  const at = (twin: boolean): MotorRef => ({ kind: 'bridge', i: 0, pickup: 1, twin });

  it('copies feeder and way to the matching pickup of the other side as typed, both ways, but not the channel', () => {
    let d = withMotor(bridged(true), at(false), 'feeder', 'MC1');
    d = withMotor(d, at(true), 'way', '4');
    d = withMotor(d, at(false), 'channel', '7');
    expect(motorOf(d, at(true))).toEqual({ feeder: 'MC1', way: '4' });
    expect(motorOf(d, at(false))).toEqual({ feeder: 'MC1', way: '4', channel: '7' });
    expect(motorOf(withMotor(d, at(false), 'feeder', ''), at(true)).feeder).toBe('');
  });

  it('copies nothing with the tick off, or when the bridge is not mirrored', () => {
    for (const d of [bridged(false), bridged(true, false)]) {
      expect(motorOf(withMotor(d, at(false), 'feeder', 'MC1'), at(true)).feeder).toBe('');
    }
  });
});
