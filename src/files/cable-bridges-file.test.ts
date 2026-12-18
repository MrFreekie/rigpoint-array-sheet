// Cable bridges in the document and in the saved file.

import { describe, expect, it } from 'vitest';
import { BRIDGE_PICKUPS_MAX, cableBridges, CABLE_BRIDGES_MAX, newBridgePickup, newCableBridge, type CableBridge } from '../engine/cable-bridges';
import { parseFixture } from '../testing/fixtures';
import { openFileText, serialiseDoc } from './array-file-io';
import { editKey, newDoc, updatedDoc, withCableBridges, type Doc } from './doc';
import { FileError, migrate } from './migrations';

const NOW = new Date('2026-12-18T12:00:00Z');
const e = (): Doc => newDoc(parseFixture('e'), 'e.pdf');
const roundTrip = (doc: Doc): Doc => openFileText(serialiseDoc(doc, '0.1.0', NOW), 'x.arraysheet.json').doc;
const edited = (doc: Doc, change: (f: Record<string, unknown>) => void): string => {
  const f = JSON.parse(serialiseDoc(doc, '0.1.0', NOW)) as Record<string, unknown>;
  change(f);
  return JSON.stringify(f);
};

function typed(): Doc {
  const bridge: CableBridge = {
    ...newCableBridge(),
    x: '1.50',
    y: '-4',
    z1: '9',
    length: '3.0',
    azimuth: '90',
    width: '0.30',
    z2: '0.6',
    weight: '450.50',
    shape: 'two',
    mirror: true,
    pickups: [{ extra: '25' }, newBridgePickup(), { extra: '12.5' }],
  };
  return withCableBridges(e(), [bridge, newCableBridge()]);
}

describe('cable bridges in the document', () => {
  it('start empty and count as an edit', () => {
    expect(e().cableBridges).toEqual([]);
    expect(editKey(typed())).not.toBe(editKey(e()));
  });

  it('cannot be changed on an approved or superseded file', () => {
    const doc = { ...e(), locked: true };
    expect(withCableBridges(doc, [newCableBridge()])).toBe(doc);
  });

  it('are kept as they are by Update from PDF, whatever the arrays do', () => {
    const doc = typed();
    const fresh = { ...doc.result, report: { ...doc.result.report, sources: [...doc.result.report.sources].reverse() } };
    expect(updatedDoc(doc, fresh, 'e2.pdf').cableBridges).toEqual(doc.cableBridges);
  });
});

describe('cable bridges in a saved file', () => {
  it('open from a version 24 file as none', () => {
    const f = JSON.parse(serialiseDoc(e(), '0.1.0', NOW)) as Record<string, unknown>;
    delete f['cable_bridges'];
    f['format'] = 'arraysheet/24';
    expect(openFileText(JSON.stringify(f), 'old.arraysheet.json').doc.cableBridges).toEqual([]);
    expect(migrate(f)['cable_bridges']).toEqual([]);
  });

  it('open from a version 25 file without the names typed for the pickups, with the usual prefixes', () => {
    const f = JSON.parse(serialiseDoc(typed(), '0.1.0', NOW)) as Record<string, unknown>;
    f['format'] = 'arraysheet/25';
    const savedJob = f['job'] as Record<string, unknown>;
    for (const key of ['prefix_pa', 'prefix_cp', 'prefix_cb', 'prefix_custom']) savedJob[key] = undefined;
    const old = (f['cable_bridges'] as { pickups: Record<string, string>[] }[])[0]!;
    old.pickups = [{ name: 'Stage L', extra: '25' }, { name: '', extra: '' }, { name: '', extra: '12.5' }];
    const opened = openFileText(JSON.stringify(f), 'old.arraysheet.json').doc;
    expect(opened.cableBridges[0]?.pickups).toEqual([{ extra: '25' }, { extra: '' }, { extra: '12.5' }]);
    expect([opened.job.prefixPa, opened.job.prefixCp, opened.job.prefixCb, opened.job.prefixCustom]).toEqual(['PA', 'CP', 'CB', 'C']);
    expect(cableBridges(opened.cableBridges, opened.job.prefixCb)[0]?.pickups.map((p) => p.label)).toEqual(['CB1', 'CB2', 'CB3']);
  });

  it('are saved with plain numbers and open again as they were', () => {
    const doc = typed();
    const saved = JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
    expect(saved.format).toBe('arraysheet/26');
    expect(saved.cable_bridges[0]).toMatchObject({ x: '1.5', y: '-4', z1: '9', length: '3', azimuth: '90', width: '0.3', z2: '0.6', weight: '450.5', shape: 'two', mirror: true });
    expect(saved.cable_bridges[0].pickups).toEqual([{ extra: '25' }, { extra: '' }, { extra: '12.5' }]);
    const back = roundTrip(doc);
    expect(back.cableBridges[0]).toEqual({ ...doc.cableBridges[0], x: '1.5', length: '3', width: '0.3', weight: '450.5' });
    expect(back.cableBridges[1]).toEqual(doc.cableBridges[1]);
    expect(editKey(back)).toBe(back.savedKey);
  });

  it('is refused by an older copy of the app, which knows only version 25', () => {
    const f = JSON.parse(serialiseDoc(typed(), '0.1.0', NOW)) as Record<string, unknown>;
    expect(() => migrate(f, 25)).toThrow(/newer version/);
  });

  it('refuses a bad figure, symbol, name or count', () => {
    const bridge = (f: Record<string, unknown>) => (f['cable_bridges'] as Record<string, unknown>[])[0] as Record<string, unknown>;
    const pickup = (f: Record<string, unknown>) => (bridge(f)['pickups'] as Record<string, unknown>[])[0] as Record<string, unknown>;
    const bad: ((f: Record<string, unknown>) => void)[] = [
      (f) => (bridge(f)['x'] = 'x'.repeat(13)),
      (f) => (bridge(f)['length'] = 5),
      (f) => (bridge(f)['azimuth'] = 'line\nbreak'),
      (f) => (bridge(f)['width'] = null),
      (f) => (bridge(f)['weight'] = '-5'),
      (f) => (bridge(f)['shape'] = 'hexagon'),
      (f) => (bridge(f)['mirror'] = 'yes'),
      (f) => (pickup(f)['extra'] = '1e3'),
      (f) => (bridge(f)['pickups'] = [pickup(f)]),
      (f) => (bridge(f)['pickups'] = Array.from({ length: BRIDGE_PICKUPS_MAX + 1 }, newBridgePickup)),
      (f) => delete f['cable_bridges'],
    ];
    for (const change of bad) expect(() => openFileText(edited(typed(), change), 'x.arraysheet.json')).toThrow(FileError);
  });

  it('refuses more bridges than the limit, and takes the limit itself', () => {
    const many = (n: number) => withCableBridges(e(), Array.from({ length: n }, newCableBridge));
    expect(() => openFileText(serialiseDoc(many(CABLE_BRIDGES_MAX + 1), '0.1.0', NOW), 'x.arraysheet.json')).toThrow(FileError);
    expect(roundTrip(many(CABLE_BRIDGES_MAX)).cableBridges).toHaveLength(CABLE_BRIDGES_MAX);
  });

  it('keeps a figure that is typed and wrong exactly as typed, so the file reopens as wrong and the bridge is not placed', () => {
    const wrong = { ...newCableBridge(), x: '0', y: '10', length: '.5', azimuth: ' 400', width: '0.1', z1: 'q', z2: '1.234' };
    const reopened = roundTrip(withCableBridges(e(), [wrong])).cableBridges[0]!;
    expect(reopened).toMatchObject({ length: '.5', azimuth: '400', width: '0.1', z1: 'q', z2: '1.234' });
    expect(cableBridges([reopened])[0]?.notPlaced).toBe('bad length');
    expect(cableBridges([{ ...reopened, length: '3' }])[0]?.notPlaced).toBe('bad azimuth');
    expect(cableBridges([{ ...reopened, length: '3', azimuth: '90' }])[0]?.notPlaced).toBe('bad width');
  });

  it('names a bad bridge field as the box does', () => {
    const text = edited(typed(), (f) => (((f['cable_bridges'] as Record<string, unknown>[])[0] as Record<string, unknown>)['width'] = 5));
    try {
      openFileText(text, 'x.arraysheet.json');
      expect.unreachable();
    } catch (error) {
      expect((error as FileError).message).toContain('Cable bridges');
      expect((error as FileError).message).toContain('Width (m)');
    }
  });

  it('takes a blank length, azimuth and width, which the bridge reads as not typed or default', () => {
    const doc = withCableBridges(e(), [{ ...newCableBridge(), length: '', azimuth: '', width: '' }]);
    expect(roundTrip(doc).cableBridges[0]).toMatchObject({ length: '', azimuth: '', width: '' });
  });
});
