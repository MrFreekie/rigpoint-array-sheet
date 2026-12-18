// The label prefixes and the height of a custom point in a saved file.

import { describe, expect, it } from 'vitest';
import { newCustomPoint } from '../engine/extra-points';
import { PREFIXES_DEFAULT } from '../engine/prefixes';
import { parseFixture } from '../testing/fixtures';
import { openFileText, serialiseDoc } from './array-file-io';
import { editKey, newDoc, updatedDoc, withCustomPoints, type Doc } from './doc';
import { FileError } from './migrations';

const NOW = new Date('2026-12-18T12:00:00Z');
const e = (): Doc => newDoc(parseFixture('e'), 'e.pdf');
const edited = (doc: Doc, change: (f: Record<string, unknown>) => void): string => {
  const f = JSON.parse(serialiseDoc(doc, '0.1.0', NOW)) as Record<string, unknown>;
  change(f);
  return JSON.stringify(f);
};
const job = (f: Record<string, unknown>) => f['job'] as Record<string, unknown>;

describe('the label prefixes in a saved file', () => {
  it('start as PA, CP, CB and C, are saved as typed and open again, and count as an edit', () => {
    const doc = e();
    expect([doc.job.prefixPa, doc.job.prefixCp, doc.job.prefixCb, doc.job.prefixCustom]).toEqual([PREFIXES_DEFAULT.pa, PREFIXES_DEFAULT.cp, PREFIXES_DEFAULT.cb, PREFIXES_DEFAULT.custom]);
    const changed: Doc = { ...doc, job: { ...doc.job, prefixPa: 'rA', prefixCp: 'X9', prefixCb: 'BR', prefixCustom: 'Zz' } };
    expect(editKey(changed)).not.toBe(editKey(doc));
    const saved = JSON.parse(serialiseDoc(changed, '0.1.0', NOW));
    expect(saved.job).toMatchObject({ prefix_pa: 'rA', prefix_cp: 'X9', prefix_cb: 'BR', prefix_custom: 'Zz' });
    const back = openFileText(serialiseDoc(changed, '0.1.0', NOW), 'x.arraysheet.json').doc;
    expect(back.job).toEqual(changed.job);
    expect(editKey(back)).toBe(back.savedKey);
  });

  it('are kept by Update from PDF', () => {
    const doc: Doc = { ...e(), job: { ...e().job, prefixPa: 'RA' } };
    expect(updatedDoc(doc, doc.result, 'e2.pdf').job.prefixPa).toBe('RA');
  });

  it('refuse a prefix that is blank, too long, has a space, a symbol or a control character, or is missing, naming the box', () => {
    for (const bad of ['', 'ABCDE', 'P A', 'P-1', 'P\n', 'é', 3, null]) {
      const text = edited(e(), (f) => (job(f)['prefix_cb'] = bad));
      expect(() => openFileText(text, 'x.arraysheet.json')).toThrow(FileError);
    }
    expect(() => openFileText(edited(e(), (f) => (job(f)['prefix_pa'] = '')), 'x.arraysheet.json')).toThrow(/Array pickups prefix/);
    expect(() => openFileText(edited(e(), (f) => delete job(f)['prefix_custom']), 'x.arraysheet.json')).toThrow(FileError);
  });
});

describe('the height of a custom point in a saved file', () => {
  it('is saved as a plain number, opens again, and is blank for a point with none', () => {
    const doc = withCustomPoints(e(), [{ ...newCustomPoint(), name: 'FOH', x: '0', y: '-3', z: ' 4.20 ' }, newCustomPoint()]);
    const saved = JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
    expect(saved.custom_points.map((p: { z: string }) => p.z)).toEqual(['4.2', '']);
    const back = openFileText(serialiseDoc(doc, '0.1.0', NOW), 'x.arraysheet.json').doc;
    expect(back.customPoints.map((p) => p.z)).toEqual(['4.2', '']);
  });

  it('refuses a height that is not blank or a number of metres with at most 2 decimals, or that is missing', () => {
    const doc = withCustomPoints(e(), [newCustomPoint()]);
    const point = (f: Record<string, unknown>) => (f['custom_points'] as Record<string, unknown>[])[0] as Record<string, unknown>;
    for (const bad of ['abc', '1.234', '10000', 'line\nbreak', 4, null]) {
      expect(() => openFileText(edited(doc, (f) => (point(f)['z'] = bad)), 'x.arraysheet.json')).toThrow(FileError);
    }
    expect(() => openFileText(edited(doc, (f) => (point(f)['z'] = '1.234')), 'x.arraysheet.json')).toThrow(/Z height of a custom point/);
    expect(() => openFileText(edited(doc, (f) => delete point(f)['z']), 'x.arraysheet.json')).toThrow(FileError);
  });
});
