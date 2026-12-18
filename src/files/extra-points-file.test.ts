// Cable picks and custom points in the document and in the saved file.

import { describe, expect, it } from 'vitest';
import { CABLE_PICKS_MAX, CUSTOM_POINTS_MAX, newCablePick, newCustomPoint, POINT_NOTES_MAX, type CablePick, type CustomPoint } from '../engine/extra-points';
import { parseFixture } from '../testing/fixtures';
import { openFileText, serialiseDoc } from './array-file-io';
import { editKey, newDoc, updatedDoc, withCablePicks, withCustomPoints, type Doc } from './doc';
import { FileError } from './migrations';

const NOW = new Date('2026-11-29T12:00:00Z');
const e = (): Doc => newDoc(parseFixture('e'), 'e.pdf');
const indexOf = (doc: Doc, name: string) => doc.result.report.sources.findIndex((s) => s.name === name);
const roundTrip = (doc: Doc): Doc => openFileText(serialiseDoc(doc, '0.1.0', NOW), 'x.arraysheet.json').doc;
const edited = (doc: Doc, change: (f: Record<string, unknown>) => void): string => {
  const f = JSON.parse(serialiseDoc(doc, '0.1.0', NOW)) as Record<string, unknown>;
  change(f);
  return JSON.stringify(f);
};

function typed(): Doc {
  const doc = e();
  const picks: CablePick[] = [{ a: { array: indexOf(doc, 'YZ Sym of YZ Sym of Left'), pickup: 'pair' }, b: { array: indexOf(doc, 'Copy of YZ Sym of Left'), pickup: 'front' }, shape: 'two', weight: '150.50', mirror: true, notes: 'Multicore' }, newCablePick()];
  const points: CustomPoint[] = [{ name: 'FOH', x: '0', y: '-25.50', z: '4.2', shape: 'quarter', weight: '80', notes: 'Delay' }, newCustomPoint()];
  return withCustomPoints(withCablePicks(doc, picks), points);
}

describe('cable picks and custom points in the document', () => {
  it('start empty and count as an edit', () => {
    const doc = e();
    expect(doc.cablePicks).toEqual([]);
    expect(doc.customPoints).toEqual([]);
    expect(editKey(typed())).not.toBe(editKey(doc));
  });

  it('cannot be changed on an approved or superseded file', () => {
    const doc = { ...e(), locked: true };
    expect(withCablePicks(doc, [newCablePick()])).toBe(doc);
    expect(withCustomPoints(doc, [newCustomPoint()])).toBe(doc);
  });

  it('are kept by Update from PDF: the custom points as they are, the cable picks moved with their arrays', () => {
    const doc = typed();
    const fresh = { ...doc.result, report: { ...doc.result.report, sources: [...doc.result.report.sources].reverse() } };
    const next = updatedDoc(doc, fresh, 'e2.pdf');
    expect(next.customPoints).toEqual(doc.customPoints);
    expect(next.cablePicks[0]?.a).toEqual({ array: fresh.report.sources.findIndex((s) => s.name === 'YZ Sym of YZ Sym of Left'), pickup: 'pair' });
    expect(next.cablePicks[1]).toEqual(newCablePick());
  });
});

describe('cable picks and custom points in a saved file', () => {
  it('are saved with plain numbers and open again as they were', () => {
    const doc = typed();
    const saved = JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
    expect(saved.format).toBe('arraysheet/26');
    expect(saved.cable_picks[0]).toMatchObject({ weight: '150.5', mirror: true, shape: 'two' });
    expect(saved.custom_points[0]).toMatchObject({ name: 'FOH', x: '0', y: '-25.5', weight: '80' });
    const back = roundTrip(doc);
    expect(back.cablePicks).toEqual([{ ...doc.cablePicks[0], weight: '150.5' }, doc.cablePicks[1]]);
    expect(back.customPoints).toEqual([{ ...doc.customPoints[0], y: '-25.5' }, doc.customPoints[1]]);
  });

  it('refuses a line to an array the report does not have', () => {
    const text = edited(typed(), (f) => ((f.cable_picks as { a: unknown }[])[0]!.a = { array: 99, pickup: 'pair' }));
    expect(() => openFileText(text, 'x.arraysheet.json')).toThrow(FileError);
  });

  it('refuses a bad pickup, symbol, weight, place or note', () => {
    const bad: ((f: Record<string, unknown>) => void)[] = [
      (f) => ((f.cable_picks as { a: { pickup: string } }[])[0]!.a.pickup = 'side'),
      (f) => ((f.cable_picks as { shape: string }[])[0]!.shape = 'hexagon'),
      (f) => ((f.cable_picks as { weight: string }[])[0]!.weight = '-5'),
      (f) => ((f.custom_points as { x: string }[])[0]!.x = '1.234'),
      (f) => ((f.custom_points as { notes: string }[])[0]!.notes = 'line\nbreak'),
      (f) => ((f.custom_points as { notes: string }[])[0]!.notes = 'x'.repeat(POINT_NOTES_MAX + 1)),
      (f) => ((f.custom_points as { name: string }[])[0]!.name = 'x'.repeat(17)),
      (f) => delete f.cable_picks,
    ];
    for (const change of bad) expect(() => openFileText(edited(typed(), change), 'x.arraysheet.json')).toThrow(FileError);
  });

  it('refuses more points than the limits', () => {
    const doc = e();
    const many = withCablePicks(doc, Array.from({ length: CABLE_PICKS_MAX + 1 }, newCablePick));
    expect(() => openFileText(serialiseDoc(many, '0.1.0', NOW), 'x.arraysheet.json')).toThrow(FileError);
    const lots = withCustomPoints(doc, Array.from({ length: CUSTOM_POINTS_MAX + 1 }, newCustomPoint));
    expect(() => openFileText(serialiseDoc(lots, '0.1.0', NOW), 'x.arraysheet.json')).toThrow(FileError);
  });
});
