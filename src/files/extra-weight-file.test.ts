// The additional weight typed for a pickup, in the document and in the saved file.

import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { extraKgFor, sheetModel } from '../ui/sheet-model';
import { blankedNote, blankedOnSave, openFileText, serialiseDoc } from './array-file-io';
import { editKey, extraOf, newDoc, settleDocWeights, updatedDoc, withDeleted, withExtra, type Doc } from './doc';
import { FileError } from './migrations';

const NOW = new Date('2026-10-28T12:00:00Z');
const a = (): Doc => newDoc(parseFixture('a'), 'a.pdf');
const indexOf = (doc: Doc, name: string) => doc.result.report.sources.findIndex((s) => s.name === name);
const roundTrip = (doc: Doc): Doc => openFileText(serialiseDoc(doc, '0.1.0', NOW), 'x.arraysheet.json').doc;
const edited = (doc: Doc, change: (f: Record<string, unknown>) => void): string => {
  const f = JSON.parse(serialiseDoc(doc, '0.1.0', NOW)) as Record<string, unknown>;
  change(f);
  return JSON.stringify(f);
};

describe('the additional weight of a pickup in the document', () => {
  it('starts empty and is typed for the front and the rear pickup separately', () => {
    const doc = a();
    const i = indexOf(doc, 'KARA II L Main');
    expect(extraOf(doc, i, 'front')).toBe('');
    const typed = withExtra(withExtra(doc, i, 'front', '12.5'), i, 'rear', '3');
    expect(extraOf(typed, i, 'front')).toBe('12.5');
    expect(extraOf(typed, i, 'rear')).toBe('3');
    expect(withExtra(typed, i, 'front', '').extras[i]).toEqual({ front: '', rear: '3' });
  });

  it('forgets an array whose two weights are blank again', () => {
    const doc = a();
    const i = indexOf(doc, 'KARA II L Main');
    expect(withExtra(withExtra(doc, i, 'front', '5'), i, 'front', '').extras).toEqual({});
  });

  it('cannot be changed on an Issued file', () => {
    const doc = { ...a(), locked: true };
    expect(withExtra(doc, 0, 'front', '5')).toBe(doc);
  });

  it('makes the file count as edited, so it asks to be saved', () => {
    const doc = a();
    expect(editKey(withExtra(doc, 0, 'front', '5'))).not.toBe(editKey(doc));
    expect(editKey(withExtra(withExtra(doc, 0, 'front', '5'), 0, 'front', ''))).toBe(editKey(doc));
  });

  it('a mirror image takes the weight typed on the array shown, whether or not it is shown', () => {
    const doc = a();
    const left = indexOf(doc, 'KARA II L Main');
    const right = indexOf(doc, 'KARA II R Main');
    const typed = withExtra(doc, left, 'front', '20');
    const collapsed = extraKgFor(typed, sheetModel(typed, false));
    expect(collapsed(left, 'front')).toBe(20);
    expect(collapsed(right, 'front')).toBe(20);
    // Shown or not, a weight typed once applies to both sides: the mirror image takes it from the array shown.
    const shown = extraKgFor(typed, sheetModel(typed, true));
    expect(shown(left, 'front')).toBe(20);
    expect(shown(right, 'front')).toBe(20);
  });
});

describe('a weight typed on the mirror image while its partner is deleted', () => {
  const L = (d: Doc) => indexOf(d, 'KARA II L Main');
  const R = (d: Doc) => indexOf(d, 'KARA II R Main');

  it('moves to the array shown when the partner is restored, and says so', () => {
    const doc = a();
    const gone = withDeleted(doc, L(doc), true);
    const typed = withExtra(gone, R(doc), 'front', '12');
    // The right array stands alone while the left is deleted, so its own weight is its own.
    expect(extraKgFor(typed, sheetModel(typed, false))(R(doc), 'front')).toBe(12);
    const back = withDeleted(typed, L(doc), false);
    expect(extraOf(back, L(doc), 'front')).toBe('12');
    expect(extraOf(back, R(doc), 'front')).toBe('');
    const model = sheetModel(back, false);
    expect(extraKgFor(back, model)(L(doc), 'front')).toBe(12);
    expect(extraKgFor(back, model)(R(doc), 'front')).toBe(12);
    expect(settleDocWeights({ ...typed, deleted: {} }).notice).toMatch(/KARA II R Main to KARA II L Main \(12 kg on the front pickup\).*have changed/);
  });

  it('is left alone, as the same document, when nothing needs to move', () => {
    const doc = withExtra(a(), L(a()), 'front', '5');
    expect(settleDocWeights(doc)).toEqual({ doc, notice: '' });
    expect(withDeleted(withDeleted(doc, R(doc), true), R(doc), false).extras).toEqual(doc.extras);
  });

  it('keeps the weight of the array shown when both differ, and says the other was dropped', () => {
    const doc = withExtra(withExtra(withDeleted(a(), L(a()), true), L(a()), 'front', '5'), R(a()), 'front', '9');
    const back = withDeleted(doc, L(doc), false);
    expect(back.extras).toEqual({ [L(doc)]: { front: '5', rear: '' } });
    expect(settleDocWeights({ ...doc, deleted: {} }).notice).toMatch(/different additional weights.*KARA II R Main/);
  });

  it('moves when a newer PDF brings the deleted array back', () => {
    const doc = withExtra(withDeleted(a(), L(a()), true), R(a()), 'front', '12');
    const next = updatedDoc(doc, parseFixture('a'), 'a2.pdf');
    expect(extraOf(next, L(next), 'front')).toBe('12');
    expect(extraOf(next, R(next), 'front')).toBe('');
  });
});

describe('the additional weight in a saved file', () => {
  it('is saved as one pair of text weights for each array and opens again as it was', () => {
    const doc = a();
    const i = indexOf(doc, 'KARA II L Main');
    const typed = withExtra(withExtra(doc, i, 'front', '12.50'), i, 'rear', '0.5');
    const saved = JSON.parse(serialiseDoc(typed, '0.1.0', NOW));
    expect(saved.format).toBe('arraysheet/36');
    expect(saved.extra_weight).toHaveLength(doc.result.report.sources.length);
    expect(saved.extra_weight[i]).toEqual({ front: '12.5', rear: '0.5' });
    expect(saved.extra_weight[0 === i ? 1 : 0]).toEqual({ front: '', rear: '' });
    expect(roundTrip(typed).extras).toEqual({ [i]: { front: '12.5', rear: '0.5' } });
  });

  it('is saved blank when the box is red, whatever was typed, and says which box', () => {
    const doc = a();
    const i = indexOf(doc, 'KARA II L Main');
    for (const red of ['12,5', '12.5 kg', '1,250', '1e3', '-5', '100001', '12.', '.5']) {
      const typed = withExtra(withExtra(doc, i, 'front', red), i, 'rear', '3');
      expect(extraOf(typed, i, 'front')).toBe(red);
      expect(JSON.parse(serialiseDoc(typed, '0.1.0', NOW)).extra_weight[i]).toEqual({ front: '', rear: '3' });
      expect(blankedOnSave(typed), red).toHaveLength(1);
      expect(blankedOnSave(typed)[0]).toContain('KARA II L Main: additional weight');
    }
    expect(blankedOnSave(withExtra(doc, i, 'front', '12.5'))).toEqual([]);
    expect(blankedOnSave(withExtra(doc, i, 'front', '  '))).toEqual([]);
  });

  it('keeps a weight over the soft limit as typed, saved and opened again, with nothing blanked', () => {
    const doc = a();
    const i = indexOf(doc, 'KARA II L Main');
    for (const heavy of ['2000.01', '5000', '100000']) {
      const typed = withExtra(doc, i, 'front', heavy);
      expect(JSON.parse(serialiseDoc(typed, '0.1.0', NOW)).extra_weight[i].front).toBe(heavy);
      expect(blankedOnSave(typed)).toEqual([]);
      expect(roundTrip(typed).extras[i]?.front).toBe(heavy);
    }
  });

  it('words the save notice for one box, for several, and for none', () => {
    expect(blankedNote([])).toBe('');
    expect(blankedNote(['A: additional weight'])).toBe(' This box was red, so it was saved blank: A: additional weight.');
    expect(blankedNote(['A', 'B'])).toBe(' These boxes were red, so they were saved blank: A; B.');
  });

  it('refuses a weight that is not a weight, naming it', () => {
    const doc = a();
    for (const bad of ['abc', '-5', '1.234', '100001', '1e3']) {
      expect(() => openFileText(edited(doc, (f) => ((f['extra_weight'] as { front: string }[])[0]!.front = bad)), 'x.json'), bad).toThrow(FileError);
    }
    expect(() => openFileText(edited(doc, (f) => ((f['extra_weight'] as { front: unknown }[])[0]!.front = 5)), 'x.json')).toThrow(FileError);
  });

  it('refuses a file with the wrong number of weights', () => {
    expect(() => openFileText(edited(a(), (f) => (f['extra_weight'] as unknown[]).pop()), 'x.json')).toThrow(/one pair of additional weights for each array/);
  });

  it('is kept on a file that is read-only, and cannot be changed there', () => {
    const doc = a();
    const i = indexOf(doc, 'KARA II L Main');
    const approved = openFileText(edited(withExtra(doc, i, 'front', '9'), (f) => (f['status'] = 'issued')), 'x.json').doc;
    expect(approved.locked).toBe(true);
    expect(extraOf(approved, i, 'front')).toBe('9');
    expect(withExtra(approved, i, 'front', '1')).toBe(approved);
  });
});

describe('Update from PDF and the additional weight', () => {
  it('keeps a weight on the array of the same name and the same pickup', () => {
    const doc = withExtra(a(), indexOf(a(), 'KARA II L Main'), 'front', '15');
    const next = updatedDoc(doc, parseFixture('a'), 'a2.pdf');
    expect(extraOf(next, indexOf(next, 'KARA II L Main'), 'front')).toBe('15');
  });
});
