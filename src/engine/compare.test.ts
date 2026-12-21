import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { compareReports, matchByName } from './compare';
import { pickupName, type Report } from './types';

const a = () => structuredClone(parseFixture('a').report);
const b = () => structuredClone(parseFixture('b').report);
const e = () => structuredClone(parseFixture('e').report);

describe('compareReports', () => {
  it('finds nothing when the reports are the same', () => {
    expect(compareReports(a(), a())).toEqual([]);
    expect(compareReports(b(), b())).toEqual([]);
  });

  it('names the array, the figure, and the old and new values', () => {
    const next = a();
    next.sources[0]!.weights.total = 420;
    expect(compareReports(a(), next)).toEqual([
      { kind: 'changed', array: 'KARA II L Main', what: 'Total weight', saved: '414.2', now: '420' },
    ]);
  });

  it('reports a changed enclosure row in full', () => {
    const next = a();
    next.sources[0]!.cabinets[2]!.angle = 3;
    const changes = compareReports(a(), next);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: 'changed', array: 'KARA II L Main', what: 'Enclosure #3' });
    expect(changes[0]?.saved).toContain('angle 2');
    expect(changes[0]?.now).toContain('angle 3');
  });

  it('reports a change in C1 #1 apart from C2 #1', () => {
    const d = () => structuredClone(parseFixture('d').report);
    const next = d();
    const source = next.sources.find((s) => s.name === 'SB28 L')!;
    source.cabinets.find((c) => c.column === 1)!.topZ = 1.5;
    const changes = compareReports(d(), next);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: 'changed', array: 'SB28 L', what: 'Enclosure C1 #1' });
  });

  it('reports added and removed enclosures, pickups and warnings', () => {
    const next = a();
    next.sources[0]!.cabinets.pop();
    next.sources[4]!.warnings.push({ severity: 'CAUTION', title: 'New', message: 'Something' });
    const changes = compareReports(a(), next);
    expect(changes).toContainEqual(expect.objectContaining({ kind: 'removed', array: 'KARA II L Main', what: 'Enclosure #15' }));
    expect(changes).toContainEqual(expect.objectContaining({ kind: 'added', array: 'SB28 L Front', what: 'Warning 3' }));
  });

  it('reports an array that is only in one of the reports', () => {
    const next = a();
    next.sources.splice(2, 1);
    next.sources.push({ ...structuredClone(next.sources[0]!), name: 'Brand new' });
    const changes = compareReports(a(), next);
    expect(changes).toContainEqual({ kind: 'removed', array: 'KARA II L Out', what: 'Array', saved: 'in the saved file', now: null });
    expect(changes).toContainEqual({ kind: 'added', array: 'Brand new', what: 'Array', saved: null, now: 'in the new PDF' });
  });

  it('reports changes to the report as a whole', () => {
    const next: Report = a();
    next.document.version = '2026.4.0';
    expect(compareReports(a(), next)).toEqual([
      { kind: 'changed', array: null, what: 'Soundvision version', saved: '2026.3.1', now: '2026.4.0' },
    ]);
  });

  it('is not fooled by arrays being in a different order', () => {
    const next = a();
    next.sources.reverse();
    expect(compareReports(a(), next)).toEqual([]);
  });

  it('matches two arrays with the same name in the order they appear', () => {
    const base = a();
    base.sources[1]!.name = base.sources[0]!.name;
    const next = structuredClone(base);
    next.sources[1]!.weights.total = 1;
    const changes = compareReports(base, next);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ what: 'Total weight', saved: '414.2', now: '1' });
  });
});

describe('matchByName', () => {
  it('maps each saved array to its place in the new report', () => {
    const saved = a();
    const next = a();
    next.sources.reverse();
    const m = matchByName(saved, next);
    expect(m.get(0)).toBe(17);
    expect(m.get(17)).toBe(0);
    expect(m.size).toBe(18);
  });

  it('leaves out an array that is no longer there', () => {
    const next = a();
    next.sources.splice(0, 1);
    const m = matchByName(a(), next);
    expect(m.has(0)).toBe(false);
    expect(m.get(1)).toBe(0);
  });
});

describe('compareReports and fixations', () => {
  it('finds nothing when the reports are the same', () => {
    expect(compareReports(e(), e())).toEqual([]);
  });

  it('names a fixation that moved', () => {
    const next = e();
    next.sources[10]!.fixations![0]!.at.x = -2.9;
    expect(compareReports(e(), next)).toEqual([
      { kind: 'changed', array: 'KARA II 2', what: 'Fixation Fr', saved: '-2.84, 4.6, 1', now: '-2.9, 4.6, 1', difference: 'X -0.06 m' },
    ]);
  });

  it('lists a change to either of two fixations that share a name', () => {
    const twice = (second: number) => {
      const r = e();
      r.sources[10]!.fixations = [{ name: 'Fr', at: { x: 1, y: 2, z: 3 } }, { name: 'Fr', at: { x: second, y: 5, z: 6 } }];
      return r;
    };
    expect(compareReports(twice(4), twice(4))).toEqual([]);
    expect(compareReports(twice(4), twice(7))).toEqual([
      { kind: 'changed', array: 'KARA II 2', what: 'Fixation Fr #2', saved: '4, 5, 6', now: '7, 5, 6', difference: 'X +3.00 m' },
    ]);
    const first = twice(4);
    first.sources[10]!.fixations![0]!.at.x = 7;
    expect(compareReports(twice(4), first)).toEqual([
      { kind: 'changed', array: 'KARA II 2', what: 'Fixation Fr', saved: '1, 2, 3', now: '7, 2, 3', difference: 'X +6.00 m' },
    ]);
  });

  it('tells how far a position, a pickup and an azimuth moved, to the hundredth, and the short way round for an azimuth', () => {
    const next = e();
    const s = next.sources[0]!;
    s.position = { x: s.position!.x + 0.25, y: s.position!.y, z: s.position!.z - 0.4 };
    s.pickups[0]!.at = { ...s.pickups[0]!.at, y: s.pickups[0]!.at.y + 1.005 };
    s.azimuth = 350;
    const saved = e();
    saved.sources[0]!.azimuth = 10;
    const out = compareReports(saved, next).map((c) => [c.what, c.difference]);
    expect(out).toEqual([
      ['Position X, Y, Z', 'X +0.25 m, Z -0.40 m'],
      ['Azimuth', '-20 deg'],
      [`${pickupName(s.pickups[0]!)} pickup`, 'Y +1.01 m'],
    ]);
  });

  it('names a fixation that is gone, and the count', () => {
    const next = e();
    next.sources[10]!.fixations!.pop();
    next.sources[10]!.fixationCount = 3;
    expect(compareReports(e(), next)).toEqual([
      { kind: 'changed', array: 'KARA II 2', what: 'Fixations', saved: '4', now: '3' },
      { kind: 'removed', array: 'KARA II 2', what: 'Fixation Rl', saved: '-2.16, 3.9, 1', now: null },
    ]);
  });
});

describe('compareReports with deleted arrays', () => {
  it('lists a deleted array that is in the new PDF as restored, in one line', () => {
    const changes = compareReports(a(), a(), new Set([0]));
    expect(changes).toEqual([
      { kind: 'restored', array: 'KARA II L Main', what: 'Array', saved: 'deleted in this file', now: 'in the new PDF, so it comes back' },
    ]);
  });

  it('does not list the figures of a deleted array that changed', () => {
    const next = a();
    next.sources[0]!.weights.total = 420;
    expect(compareReports(a(), next, new Set([0])).map((c) => c.kind)).toEqual(['restored']);
  });

  it('says nothing about a deleted array that is not in the new PDF', () => {
    const next = a();
    next.sources.splice(0, 1);
    expect(compareReports(a(), next, new Set([0]))).toEqual([]);
  });

  it('still matches the arrays after a deleted one by name', () => {
    const next = a();
    next.sources[2]!.weights.total = 1;
    const changes = compareReports(a(), next, new Set([0]));
    expect(changes.map((c) => c.kind)).toEqual(['restored', 'changed']);
  });
});

describe('compareReports and cable patches', () => {
  it('lists a patch that is cleared because the enclosure count changed, with the counts', () => {
    const out = compareReports(a(), a(), new Set(), {}, [], [{ array: 'KARA II L Main', rows: 12, nowRows: 14 }]);
    expect(out).toEqual([
      { kind: 'changed', array: 'KARA II L Main', what: 'Cable patch', saved: 'set for 12 enclosures', now: 'cleared, because the new PDF has 14 enclosures in this array' },
    ]);
    expect(compareReports(a(), a(), new Set(), {}, [], [{ array: 'X', rows: 1, nowRows: 1 }])[0]).toMatchObject({ saved: 'set for 1 enclosure', now: expect.stringContaining('1 enclosure in') });
  });

  it('says nothing about patches that carry over', () => {
    expect(compareReports(a(), a(), new Set(), {}, [], [])).toEqual([]);
  });
});

describe('compareReports and tuning', () => {
  const noTuning = () => {
    const r = a();
    for (const s of r.sources) delete s.tuning;
    return r;
  };
  const tuned = (name: string, report: Report) => report.sources.find((s) => s.name === name)!.tuning!;

  it('finds nothing when the tuning is the same', () => {
    expect(compareReports(a(), a())).toEqual([]);
  });

  it('names the figure when a delay, a gain or the zoom changes', () => {
    const next = a();
    tuned('SB28 L Rear', next).delay = '5';
    tuned('KARA II L Main', next).zoom = '1.3';
    tuned('KARA II L Main', next).gain = '2';
    expect(compareReports(a(), next)).toEqual([
      { kind: 'changed', array: 'KARA II L Main', what: 'Gain', saved: 'not stated', now: '2' },
      { kind: 'changed', array: 'KARA II L Main', what: 'Zoom factor', saved: '1.1', now: '1.3' },
      { kind: 'changed', array: 'SB28 L Rear', what: 'Delay', saved: '4.17', now: '5' },
    ]);
  });

  it('names the Autofilter and the LF Contour', () => {
    const next = a();
    tuned('KARA II L Main', next).autofilter = 'Autofilter active - Reduced latency (Disabled LF filters)';
    tuned('KARA II L Main', next).lfContourGain = '4';
    expect(compareReports(a(), next)).toEqual([
      { kind: 'changed', array: 'KARA II L Main', what: 'Autofilter', saved: 'Autofilter active - Default', now: 'Autofilter active - Reduced latency (Disabled LF filters)' },
      { kind: 'changed', array: 'KARA II L Main', what: 'LF Contour', saved: '180 Hz, 2 dB', now: '180 Hz, 4 dB' },
    ]);
  });

  it('names the group when its delay or gain changes', () => {
    const next = a();
    tuned('SB28 L Front', next).groups = [{ group: 'SUBS', delay: '5', gain: '-2' }];
    expect(compareReports(a(), next)).toEqual([{ kind: 'changed', array: 'SB28 L Front', what: 'Group 3 (SUBS) delay', saved: '4', now: '5' }]);
  });

  it('keeps two groups of the same name in one chain apart, by their place in the chain', () => {
    const chain = () => {
      const r = a();
      const s = r.sources.find((x) => x.name === 'SB28 L Front')!;
      s.groups = ['ALL', 'SUB', 'ALL'];
      s.tuning = { ...s.tuning!, groups: [{ group: 'ALL', delay: '3', gain: null }, { group: 'SUB', delay: '4', gain: null }, { group: 'ALL', delay: '5', gain: '-1' }] };
      return r;
    };
    const next = chain();
    next.sources.find((x) => x.name === 'SB28 L Front')!.tuning!.groups[0]!.delay = '7';
    expect(compareReports(chain(), next)).toEqual([{ kind: 'changed', array: 'SB28 L Front', what: 'Group 1 (ALL) delay', saved: '3', now: '7' }]);
    const inner = chain();
    inner.sources.find((x) => x.name === 'SB28 L Front')!.tuning!.groups[2]!.gain = '-2';
    expect(compareReports(chain(), inner)).toEqual([{ kind: 'changed', array: 'SB28 L Front', what: 'Group 3 (ALL) gain', saved: '-1', now: '-2' }]);
  });

  it('says once that the tuning is read when the saved file has none, and does not list it figure by figure', () => {
    expect(compareReports(noTuning(), a())).toEqual([{ kind: 'changed', array: null, what: 'Tuning values', saved: 'not in this file', now: 'read from the new PDF' }]);
  });

  it('says nothing about tuning when the new report has none either', () => {
    expect(compareReports(noTuning(), noTuning())).toEqual([]);
  });
});
