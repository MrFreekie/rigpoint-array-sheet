/* eslint-disable @typescript-eslint/no-explicit-any -- these tests poke arbitrary JSON into a saved file */
// Format 30: the Settings tick that shows the Amp IP and Output columns, off for a new sheet.

import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { openFileText, serialiseDoc } from './array-file-io';
import { editKey, newDoc, patchOf, withPatch, type Doc } from './doc';
import { sheetModel } from '../ui/sheet-model';

const NOW = new Date('2026-12-22T10:30:00.000Z');
const fresh = (): Doc => newDoc(parseFixture('a'), 'a.pdf');
const asFile = (doc: Doc): any => JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
const shown = (doc: Doc): Doc => ({ ...doc, job: { ...doc.job, ampShow: true } });

function v29(doc: Doc): string {
  const f = asFile(doc);
  f.format = 'arraysheet/29';
  delete f.job.amp_show;
  return JSON.stringify(f);
}

describe('the Amp IP and Output tick', () => {
  it('is off for a new sheet, is saved, comes back, and counts as a change', () => {
    expect(fresh().job.ampShow).toBe(false);
    expect(asFile(fresh()).job.amp_show).toBe(false);
    expect(asFile(fresh()).format).toBe('arraysheet/32');
    const back = openFileText(serialiseDoc(shown(fresh()), '0.1.0', NOW), null).doc;
    expect(back.job.ampShow).toBe(true);
    expect(editKey(shown(back))).toBe(editKey(back));
    expect(editKey({ ...back, job: { ...back.job, ampShow: false } })).not.toBe(back.savedKey);
  });

  it('keeps what was typed while it is off, and prints nothing of it', () => {
    const typed = withPatch(fresh(), 0, 0, 'ip', '1.12');
    expect(sheetModel(typed, true).entries.every((e) => !e.ampColumns)).toBe(true);
    expect(sheetModel(shown(typed), true).entries.every((e) => e.ampColumns)).toBe(true);
    expect(patchOf(openFileText(serialiseDoc(typed, '0.1.0', NOW), null).doc, 0)[0]?.ip).toBe('1.12');
  });

  it('opens a version 29 file with it on when something was typed, and off when nothing was', () => {
    expect(openFileText(v29(fresh()), null).doc.job.ampShow).toBe(false);
    for (const field of ['ip', 'output'] as const) {
      const opened = openFileText(v29(withPatch(fresh(), 1, 0, field, field === 'ip' ? '7' : 'AB')), null);
      expect(opened.doc.job.ampShow, field).toBe(true);
      expect(opened.warning).toBeNull();
    }
  });

  it('is refused when it is missing or not true or false, and a version 33 file is refused', () => {
    const bad = (change: (f: any) => void, message: RegExp) => {
      const f = asFile(fresh());
      change(f);
      expect(() => openFileText(JSON.stringify(f), null)).toThrow(message);
    };
    bad((f) => (f.job.amp_show = 'yes'), /Show Amp IP and Output must be true or false/);
    bad((f) => delete f.job.amp_show, /Show Amp IP and Output/);
    bad((f) => (f.format = 'arraysheet/33'), /newer version/);
  });
});
