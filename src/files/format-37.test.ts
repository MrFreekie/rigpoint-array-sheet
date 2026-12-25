/* eslint-disable @typescript-eslint/no-explicit-any -- these tests poke arbitrary JSON into a saved file */
// Format 37: a file saved before the app read the LF polar pattern is marked, so the tuning sheet can say why the column is blank.

import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { tuningFootnotes, tuningRows } from '../ui/tuning-rows';
import { openFileText, serialiseDoc } from './array-file-io';
import { newDoc, type Doc } from './doc';

const NOW = new Date('2026-12-25T10:30:00.000Z');
const fresh = () => newDoc(parseFixture('a'), 'a.pdf');
const asFile = (doc: Doc): any => JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
const open = (f: unknown) => openFileText(JSON.stringify(f), null).doc;
const NOTE = 'This file was saved before the app read the LF polar pattern, so that column is blank. To read it, use Update from PDF with the same report. A read-only file needs a new revision first.';
const notes = (doc: Doc) => tuningFootnotes(tuningRows(doc));

describe('the LF polar pattern of an older file', () => {
  it('is named as not read on the tuning sheet, and stays so once saved again', () => {
    const f = asFile(fresh());
    f.format = 'arraysheet/35';
    const doc = open(f);
    expect(notes(doc)).toContain(NOTE);
    expect(asFile(doc).format).toBe('arraysheet/37');
    expect(notes(open(asFile(doc)))).toContain(NOTE);
  });

  it('has no such note for a new sheet or a version 36 file whose report states no pattern', () => {
    expect(notes(fresh())).not.toContain(NOTE);
    const f = asFile(fresh());
    f.format = 'arraysheet/36';
    expect(notes(open(f))).not.toContain(NOTE);
  });

  it('is refused by the number after this one', () => {
    const f = asFile(fresh());
    f.format = 'arraysheet/38';
    expect(() => open(f)).toThrow(/newer version/);
  });
});
