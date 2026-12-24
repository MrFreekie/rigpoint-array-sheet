/* eslint-disable @typescript-eslint/no-explicit-any -- these tests poke arbitrary JSON into a saved file */
// Format 36: the LF polar pattern the report states, on the tuning sheet. Also the System engineer filled from the report author.

import { describe, expect, it } from 'vitest';
import { parseSoundvision } from '../engine/parse';
import type { ParseResult } from '../engine/types';
import { parseFixture } from '../testing/fixtures';
import { renderReport } from '../testing/render-report';
import { updateChanges, updatedFrom } from '../ui/update-changes';
import { tuningRows, TUNING_COLUMNS } from '../ui/tuning-rows';
import { openFileText, serialiseDoc } from './array-file-io';
import { newDoc, type Doc } from './doc';

const NOW = new Date('2026-12-24T10:30:00.000Z');

/** Fixture A with a polar pattern on its first array and the given author, read back from rendered text. */
function read(pattern: string | null, author: string | null = 'A. Designer'): ParseResult {
  const base = parseFixture('a').report;
  const sources = base.sources.map((s, i) => (i === 0 && s.tuning ? { ...s, tuning: { ...s.tuning, ...(pattern === null ? {} : { lfPolar: pattern }) } } : s));
  return parseSoundvision(renderReport({ ...base.document, author }, sources));
}
const asFile = (doc: Doc): any => JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
const firstPattern = (doc: Doc) => doc.result.report.sources[0]?.tuning?.lfPolar;

describe('the LF polar pattern', () => {
  it('is read from the acoustic settings, and left out when the report does not state it', () => {
    expect(firstPattern(newDoc(read('Cardioid'), 'a.pdf'))).toBe('Cardioid');
    expect(firstPattern(newDoc(read(null), 'a.pdf'))).toBeUndefined();
  });

  it('has its own column on the tuning sheet', () => {
    const column = (TUNING_COLUMNS as readonly string[]).indexOf('LF polar pattern');
    expect(column).toBeGreaterThan(0);
    const rows = tuningRows(newDoc(read('Cardioid'), 'a.pdf'));
    expect(rows[0]?.cells[column]?.map((l) => l.text)).toEqual(['Cardioid']);
    expect(rows[1]?.cells[column]).toEqual([]);
  });

  it('is saved, comes back, and is listed by Update from PDF', () => {
    const doc = newDoc(read('Cardioid'), 'a.pdf');
    expect(asFile(doc).format).toBe('arraysheet/36');
    expect(firstPattern(openFileText(serialiseDoc(doc, '0.1.0', NOW), null).doc)).toBe('Cardioid');
    const changes = updateChanges(newDoc(read(null), 'a.pdf'), read('Cardioid'), 'b.pdf');
    expect(changes.map((c) => c.what)).toContain('LF polar pattern');
  });

  it('opens a version 35 file unchanged, and refuses an over-long pattern and a version 37 file', () => {
    const f = asFile(newDoc(read(null), 'a.pdf'));
    f.format = 'arraysheet/35';
    expect(openFileText(JSON.stringify(f), null).warning).toBeNull();
    const long = asFile(newDoc(read('Cardioid'), 'a.pdf'));
    long.report.sources[0].tuning.lfPolar = 'x'.repeat(41);
    expect(() => openFileText(JSON.stringify(long), null)).toThrow(/LF polar pattern: is too long/);
    long.format = 'arraysheet/37';
    expect(() => openFileText(JSON.stringify(long), null)).toThrow(/newer version/);
  });
});

describe('the System engineer from the report author', () => {
  const typed = (doc: Doc, engineer: string): Doc => ({ ...doc, job: { ...doc.job, engineer } });

  it('is filled when a report is opened, and stays empty when the report states no author', () => {
    expect(newDoc(read(null), 'a.pdf').job.engineer).toBe('A. Designer');
    expect(newDoc(read(null, null), 'a.pdf').job.engineer).toBe('');
  });

  it('is filled by Update from PDF only when empty, and Update lists it even when nothing else differs', () => {
    const empty = typed(newDoc(read(null), 'a.pdf'), '');
    expect(updateChanges(empty, read(null), 'a.pdf').map((c) => c.what)).toContain('System engineer');
    expect(updatedFrom(empty, read(null), 'a.pdf').doc.job.engineer).toBe('A. Designer');
    // A report with no author changes nothing, a box of spaces included.
    const spaces = typed(newDoc(read(null, null), 'a.pdf'), '  ');
    expect(updateChanges(spaces, read(null, null), 'a.pdf')).toEqual([]);
    const own = typed(empty, 'B. Person');
    expect(updateChanges(own, read(null), 'a.pdf')).toEqual([]);
    expect(updatedFrom(own, read(null), 'a.pdf').doc.job.engineer).toBe('B. Person');
  });
});
