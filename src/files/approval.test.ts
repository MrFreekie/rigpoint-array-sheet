import { describe, expect, it } from 'vitest';
import { newDoc, editKey, issuedUnsaved, updatedDoc, type Doc } from './doc';
import { APPROVED_BY_MAX, APPROVER_NOT_STATED, NO_REVISION, approvalOf, approvalText, clipApproval, issuedGaps, issuedGapsText } from './approval';
import { docToFile, openFileText, saveProblem, serialiseDoc } from './array-file-io';
import { FileError } from './migrations';
import { parseFixture } from '../testing/fixtures';

const NOW = new Date('2026-10-22T10:30:00.000Z');

function sample(): Doc {
  const doc = newDoc(parseFixture('a'), 'report-a.pdf');
  doc.status = 'issued';
  doc.revision = 'Rev B';
  doc.approvedBy = 'Sam Example';
  doc.approvedOn = '2026-10-23';
  return doc;
}

const roundTrip = (doc: Doc) => openFileText(serialiseDoc(doc, '0.1.0', NOW), 'name.arraysheet.json');
const fileOf = () => JSON.parse(serialiseDoc(sample(), '0.1.0', NOW)) as Record<string, unknown>;

describe('approvalText', () => {
  it('names who approved it and when, UK style', () => {
    expect(approvalText('Sam Example', '2026-10-23')).toBe('Approved by Sam Example, 23/10/2026');
  });

  it('keeps what is typed when only one of the two is', () => {
    expect(approvalText(' Sam Example ', '')).toBe('Approved by Sam Example');
    expect(approvalText('', '2026-10-23')).toBe('Approved 23/10/2026');
  });

  it('is blank when neither is typed, and leaves out a date that is not a date', () => {
    expect(approvalText('', '')).toBe('');
    expect(approvalText('  ', '')).toBe('');
    expect(approvalText('', '2026-02-30')).toBe('');
    expect(approvalText('Sam Example', 'tomorrow')).toBe('Approved by Sam Example');
  });
});

describe('Approved by in a saved file', () => {
  it('is saved beside the status and opens again as it was', () => {
    const file = docToFile(sample(), '0.1.0', NOW);
    expect(file.format).toBe('arraysheet/30');
    expect(file.approved_by).toBe('Sam Example');
    expect(file.approved_on).toBe('2026-10-23');
    const back = roundTrip(sample()).doc;
    expect(back.approvedBy).toBe('Sam Example');
    expect(back.approvedOn).toBe('2026-10-23');
  });

  it('is blank in a new sheet, and a blank one is saved and opens as blank', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    expect(doc.approvedBy).toBe('');
    expect(doc.approvedOn).toBe('');
    expect(roundTrip(doc).doc.approvedBy).toBe('');
    expect(docToFile(doc, '0.1.0', NOW).approved_on).toBe('');
  });

  it('counts as a change, so the unsaved mark and the autosave see it', () => {
    const a = sample();
    const b = { ...sample(), approvedBy: 'Alex Example' };
    const c = { ...sample(), approvedOn: '2026-10-24' };
    expect(editKey(b)).not.toBe(editKey(a));
    expect(editKey(c)).not.toBe(editKey(a));
  });

  it('is kept on an Issued file, which opens read-only', () => {
    const doc = sample();
    doc.status = 'issued';
    const back = roundTrip(doc).doc;
    expect(back.locked).toBe(true);
    expect(back.approvedBy).toBe('Sam Example');
  });

  it('takes a control character in the name as a space, as every other typed line does, so the file always opens', () => {
    const doc = sample();
    doc.approvedBy = 'Sam\tExample\nOne';
    expect(roundTrip(doc).doc.approvedBy).toBe('Sam Example One');
  });

  it('is refused when the name is too long, is not text, or holds a control character', () => {
    const long = fileOf();
    long['approved_by'] = 'x'.repeat(APPROVED_BY_MAX + 1);
    expect(() => openFileText(JSON.stringify(long), null)).toThrow(/Approved by is too long/);
    const edge = fileOf();
    edge['approved_by'] = 'x'.repeat(APPROVED_BY_MAX);
    expect(openFileText(JSON.stringify(edge), null).doc.approvedBy).toHaveLength(APPROVED_BY_MAX);
    const odd = fileOf();
    odd['approved_by'] = 5;
    expect(() => openFileText(JSON.stringify(odd), null)).toThrow(/Approved by must be text/);
    const control = fileOf();
    control['approved_by'] = 'Sam\u0007';
    expect(() => openFileText(JSON.stringify(control), null)).toThrow(/Approved by cannot hold line breaks or control characters/);
  });

  it('is left blank with a warning when the date is not a real date, and refused when it is not text', () => {
    for (const bad of ['23/10/2026', '2026-02-30', '20207-01-28', 'tomorrow']) {
      const file = fileOf();
      file['approved_on'] = bad;
      const opened = openFileText(JSON.stringify(file), null);
      expect(opened.doc.approvedOn, bad).toBe('');
      expect(opened.doc.approvedBy, bad).toBe('Sam Example');
      expect(opened.warning, bad).toContain(`The approval date in this file, ${bad}`);
    }
    const odd = fileOf();
    odd['approved_on'] = 5;
    expect(() => openFileText(JSON.stringify(odd), null)).toThrow(/Approval date must be text/);
  });

  it('is never written as a file that would not open again', () => {
    const doc = sample();
    doc.approvedOn = '2026-02-30';
    expect(saveProblem(doc, '0.1.0', NOW)).toBeNull();
    expect(roundTrip(doc).doc.approvedOn).toBe('');
    doc.approvedBy = 'x'.repeat(APPROVED_BY_MAX + 1);
    expect(saveProblem(doc, '0.1.0', NOW)).toContain('Approved by is too long');
    expect(() => serialiseDoc(doc, '0.1.0', NOW)).toThrow(FileError);
  });

  it('comes from a version 26 file as blank, so the file opens as it did', () => {
    const v26 = fileOf();
    v26['format'] = 'arraysheet/26';
    delete v26['approved_by'];
    delete v26['approved_on'];
    const opened = openFileText(JSON.stringify(v26), null);
    expect(opened.doc.approvedBy).toBe('');
    expect(opened.doc.approvedOn).toBe('');
    // The file was Issued, so it opens read-only and says so; nothing else is said.
    expect(opened.warning).toMatch(/^This file was saved as Issued\./);
    expect(opened.warning).not.toMatch(/approval/i);
  });
});

describe('clipApproval', () => {
  const fitsIn = (n: number) => (t: string) => t.length <= n;
  it('leaves a line that fits', () => {
    expect(clipApproval('Approved by Sam Example, 23/10/2026', fitsIn(60))).toBe('Approved by Sam Example, 23/10/2026');
  });
  it('cuts the name, never the date', () => {
    const line = `Approved by ${'N'.repeat(60)}, 23/10/2026`;
    const out = clipApproval(line, fitsIn(40));
    expect(out.length).toBeLessThanOrEqual(40);
    expect(out.startsWith('Approved by N')).toBe(true);
    expect(out.endsWith('…, 23/10/2026')).toBe(true);
  });
  it('cuts a name with no date the same way', () => {
    expect(clipApproval(`Approved by ${'N'.repeat(60)}`, fitsIn(20))).toBe(`Approved by ${'N'.repeat(7)}…`);
  });
});

describe('Update from PDF', () => {
  // The owner has not ruled on this yet. The test documents what the app does now: an update keeps the name and date typed,
  // and Create new revision (in App.tsx) clears both, as the e2e test of Approved by shows.
  it('keeps the name and date typed', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.approvedBy = 'Sam Example';
    doc.approvedOn = '2026-10-23';
    const updated = updatedDoc(doc, parseFixture('a'), 'new.pdf');
    expect(updated.approvedBy).toBe('Sam Example');
    expect(updated.approvedOn).toBe('2026-10-23');
  });
});

describe('approvalOf', () => {
  const typed = { approvedBy: 'Sam Example', approvedOn: '2026-10-23' };

  it('is blank on a Draft, whatever is typed', () => {
    expect(approvalOf({ status: 'draft', ...typed })).toBe('');
  });

  it('says it on Issued, and says the approver is not stated when no name is typed', () => {
    expect(approvalOf({ status: 'issued', ...typed })).toBe('Approved by Sam Example, 23/10/2026');
    expect(approvalOf({ status: 'issued', approvedBy: '', approvedOn: '' })).toBe('Approver not stated');
    expect(approvalOf({ status: 'issued', approvedBy: '   ', approvedOn: '2026-10-23' })).toBe('Approver not stated, 23/10/2026');
    expect(approvalOf({ status: 'issued', approvedBy: 'Sam', approvedOn: '' })).toBe('Approved by Sam');
    expect(approvalOf({ status: 'draft', approvedBy: '', approvedOn: '' })).toBe('');
  });

  it('leaves the typed name and date in the file on a Draft', () => {
    const doc = sample();
    doc.status = 'draft';
    doc.approvedBy = 'Sam Example';
    doc.approvedOn = '2026-10-23';
    const again = roundTrip(doc);
    expect(again.doc.approvedBy).toBe('Sam Example');
    expect(again.doc.approvedOn).toBe('2026-10-23');
  });
});

describe('the gaps of an Issued sheet', () => {
  it('are the revision and the approver, and only an Issued sheet has any', () => {
    expect(issuedGaps({ status: 'issued', revision: '', approvedBy: '' })).toEqual({ revision: true, approver: true });
    expect(issuedGaps({ status: 'issued', revision: ' ', approvedBy: 'Sam' })).toEqual({ revision: true, approver: false });
    expect(issuedGaps({ status: 'issued', revision: 'Rev A', approvedBy: '' })).toEqual({ revision: false, approver: true });
    expect(issuedGaps({ status: 'issued', revision: 'Rev A', approvedBy: 'Sam' })).toEqual({ revision: false, approver: false });
    expect(issuedGaps({ status: 'draft', revision: '', approvedBy: '' })).toEqual({ revision: false, approver: false });
  });

  it('are named in one sentence that says what the sheet will print', () => {
    expect(issuedGapsText({ revision: false, approver: false })).toBe('');
    expect(issuedGapsText({ revision: true, approver: false })).toBe(`No revision is typed, so the printed sheet will say "${NO_REVISION}".`);
    expect(issuedGapsText({ revision: false, approver: true })).toBe(`Approved by is blank, so the printed sheet will say "${APPROVER_NOT_STATED}".`);
    expect(issuedGapsText({ revision: true, approver: true })).toBe(`No revision is typed and Approved by is blank, so the printed sheet will say "No revision" and "Approver not stated".`);
  });
});

describe('issuedUnsaved', () => {
  it('is true for an Issued sheet whose file is not saved as it stands, and false once it is saved', () => {
    const doc = sample();
    doc.status = 'issued';
    expect(issuedUnsaved(doc)).toBe(true);
    doc.savedKey = editKey(doc);
    expect(issuedUnsaved(doc)).toBe(false);
    doc.job.show = 'Changed after saving';
    expect(issuedUnsaved(doc)).toBe(true);
  });

  it('is never true for a Draft, saved or not', () => {
    const doc = sample();
    doc.status = 'draft';
    expect(issuedUnsaved(doc)).toBe(false);
    doc.savedKey = editKey(doc);
    expect(issuedUnsaved(doc)).toBe(false);
  });
});
