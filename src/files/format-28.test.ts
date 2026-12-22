// Format 28: two statuses, a revision that is free text with a date, a build level offset for each array only, and one additional weight
// for both sides of a mirrored pair. Each test writes a file as version 27 held it, opens it, and checks what the person is left with.

import { describe, expect, it } from 'vitest';
import { parseSoundvision } from '../engine/parse';
import type { ReportDocument } from '../engine/types';
import { parseFixture } from '../testing/fixtures';
import { renderReport, type RenderedSource } from '../testing/render-report';
import { effectiveOffset } from '../ui/document';
import { extrasShown, sheetModel } from '../ui/sheet-model';
import { openFileText, serialiseDoc } from './array-file-io';
import { newDoc, type Doc } from './doc';
import { offsetsFor28, weightsFor28 } from './from-27';
import { migrate } from './migrations';
import { mendOlderFile } from './older-files';

const NOW = new Date('2026-10-22T10:30:00.000Z');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

/** The text of a version 27 file made from a document: the new fields taken out, the old ones put back, then `change` applied. */
function v27(doc: Doc, change: (f: Loose) => void = () => {}): string {
  const f = JSON.parse(serialiseDoc(doc, '0.1.0', NOW)) as Loose;
  f.format = 'arraysheet/27';
  delete f.revision_date;
  f.job.default_offset = '';
  change(f);
  return JSON.stringify(f);
}

const fresh = (name: 'a' | 'c' = 'a') => newDoc(parseFixture(name), `${name}.pdf`);

describe('a version 27 file opens with two statuses', () => {
  it.each([
    ['approved', 'issued', /saved as Approved.*has opened as Issued.*read-only/],
    ['issued', 'issued', /saved as Issued.*now read-only/],
    ['superseded', 'issued', /saved as Superseded.*opened as Issued.*read-only/],
  ])('%s opens as %s, locked, with a note', (was, now, note) => {
    const { doc, warning } = openFileText(v27(fresh(), (f) => (f.status = was)), null);
    expect(doc.status).toBe(now);
    expect(doc.locked).toBe(true);
    expect(warning).toMatch(note);
  });

  it('a draft stays a draft, unlocked, with no note', () => {
    const { doc, warning } = openFileText(v27(fresh(), (f) => (f.status = 'draft')), null);
    expect(doc.status).toBe('draft');
    expect(doc.locked).toBe(false);
    expect(warning).toBeNull();
  });

  it('keeps who approved it and when, on the Issued file it becomes', () => {
    const { doc } = openFileText(v27(fresh(), (f) => Object.assign(f, { status: 'approved', approved_by: 'Venue rigger', approved_on: '2026-10-01' })), null);
    expect([doc.approvedBy, doc.approvedOn]).toEqual(['Venue rigger', '2026-10-01']);
  });
});

describe('a version 27 file opens with a revision that is text', () => {
  it.each([
    ['B', 'Rev B'],
    ['AB', 'Rev AB'],
    ['', ''],
  ])('the revision %j opens as %j, with no revision date', (was, now) => {
    const { doc } = openFileText(v27(fresh(), (f) => Object.assign(f, { status: 'draft', revision: was })), null);
    expect(doc.revision).toBe(now);
    expect(doc.revisionDate).toBe('');
  });

  it('saves again as version 28 and opens the same', () => {
    const { doc } = openFileText(v27(fresh(), (f) => Object.assign(f, { status: 'approved', revision: 'C' })), null);
    const again = openFileText(serialiseDoc(doc, '0.1.0', NOW), null);
    expect(JSON.parse(serialiseDoc(doc, '0.1.0', NOW))).toMatchObject({ format: 'arraysheet/33', status: 'issued', revision: 'Rev C', revision_date: '' });
    expect(again.doc.revision).toBe('Rev C');
    expect(again.warning).toBeNull();
  });
});

describe('a Superseded version 27 file is marked as replaced', () => {
  it.each([
    ['superseded', true],
    ['approved', false],
    ['issued', false],
    ['draft', false],
  ])('%s gives replaced %s', (was, replaced) => {
    expect(openFileText(v27(fresh(), (f) => (f.status = was)), null).doc.replaced).toBe(replaced);
  });

  it('keeps the mark through a save and an open, and the note says a printed line follows', () => {
    const { doc, warning } = openFileText(v27(fresh(), (f) => (f.status = 'superseded')), null);
    expect(warning).toMatch(/saved as Superseded.*opened as Issued, with a printed line saying that a newer revision replaced it.*read-only/);
    expect(openFileText(serialiseDoc(doc, '0.1.0', NOW), null).doc.replaced).toBe(true);
  });

  it('is refused when the file holds something that is not true or false', () => {
    const f = JSON.parse(serialiseDoc(fresh(), '0.1.0', NOW)) as Loose;
    f.replaced = 'yes';
    expect(() => openFileText(JSON.stringify(f), null)).toThrow(/Replaced must be true or false/);
  });
});

describe('a version 27 file opens with a build level offset for each array only', () => {
  /** What the sheet read for the array under the rules of version 27: its own offset, else its mirror's, else the one for every array. */
  const before = (doc: Doc, every: string, own: Record<number, string>) => {
    const mirrors = sheetModel(doc, true).mirrors;
    const partner = new Map([...mirrors].flatMap(([a, b]) => [[a, b], [b, a]] as const));
    return (i: number) => {
      const p = partner.get(i);
      const text = (own[i] ?? '').trim() !== '' ? own[i]! : p !== undefined && (own[p] ?? '').trim() !== '' ? own[p]! : every;
      return Number(text.replace(',', '.').replace(/\s*m$/, '') || 0);
    };
  };

  it('copies the offset for every array to each array that has none of its own, so no height changes', () => {
    const doc = fresh();
    doc.offsets = { 0: '1.5', 2: '0.2' };
    const typed = { ...doc.offsets };
    const { doc: opened, warning } = openFileText(v27(doc, (f) => (f.job.default_offset = '0.3')), null);
    const was = before(doc, '0.3', typed);
    const model = sheetModel(opened, true);
    for (const e of model.entries) expect(e.offset.value, `array ${e.index}`).toBe(was(e.index));
    // 0 and 1 are a pair with one offset typed, 2 and 3 likewise: the array with none keeps taking its partner's. The rest take 0.3.
    expect(opened.offsets[1]).toBeUndefined();
    expect(opened.offsets[3]).toBeUndefined();
    expect(opened.offsets[0]).toBe('1.5');
    expect(opened.offsets[4]).toBe('0.3');
    expect(opened.offsets[5]).toBe('0.3');
    expect(Object.keys(opened.offsets)).toHaveLength(18 - 2);
    expect(warning).toMatch(/ground offset for every array, 0\.3, has been copied to the 14 arrays/);
  });

  it('gives an array whose mirror was deleted the offset for every array, as it had', () => {
    const doc = fresh();
    doc.deleted = { 0: true };
    doc.offsets = { 0: '1.5' };
    const { doc: opened } = openFileText(v27(doc, (f) => (f.job.default_offset = '0.3')), null);
    expect(opened.offsets[1]).toBe('0.3');
    expect(effectiveOffset(opened, 1).value).toBe(0.3);
  });

  it('copies nothing, and says nothing, when no offset was typed for every array', () => {
    const doc = fresh();
    doc.offsets = { 4: '0.5' };
    const { doc: opened, warning } = openFileText(v27(doc), null);
    expect(opened.offsets).toEqual({ 4: '0.5' });
    expect(warning).toBeNull();
  });

  it('writes a comma or a unit as a plain figure and keeps the heights', () => {
    const doc = fresh();
    doc.offsets = { 4: '1,5', 6: '0.3m', 8: '−1,25 metres', 10: ' 2 ', 12: '.5' };
    const { doc: opened, warning } = openFileText(v27(doc), null);
    expect(opened.offsets).toEqual({ 4: '1.5', 6: '0.3', 8: '-1.25', 10: ' 2 ', 12: '.5' });
    const model = sheetModel(opened, true);
    expect(model.badOffsets).toBe(true);
    expect(model.entries.find((e) => e.index === 4)?.offset.value).toBe(1.5);
    expect(warning).toMatch(/3 build level offsets typed with a comma or a unit were rewritten as plain figures/);
    expect(warning).toMatch(/A build level offset cannot be read/);
  });

  it('writes the offset for every array as a plain figure where it is copied', () => {
    const { doc: opened } = openFileText(v27(fresh(), (f) => (f.job.default_offset = '1,5 m')), null);
    expect(opened.offsets[4]).toBe('1.5');
    expect(sheetModel(opened, true).badOffsets).toBe(false);
  });

  it('rounds an offset with more than two decimals to two, so the heights are never hidden on a file that cannot be edited', () => {
    const doc = fresh();
    doc.offsets = { 4: '0.125', 6: '0,126 m', 8: '-0.125', 10: '1.004' };
    const { doc: opened, warning } = openFileText(v27(doc, (f) => (f.status = 'issued')), null);
    expect(opened.offsets).toEqual({ 4: '0.13', 6: '0.13', 8: '-0.13', 10: '1' });
    expect(opened.locked).toBe(true);
    expect(sheetModel(opened, true).badOffsets).toBe(false);
    expect(effectiveOffset(opened, 4).value).toBe(0.13);
    expect(warning).toMatch(/4 build level offsets had more than two decimals.*They were rounded to two decimals, so heights may differ by up to 0.005 m/);
    expect(warning).not.toMatch(/cannot be read/);
  });

  it('says how many were rounded, in the singular for one', () => {
    const doc = fresh();
    doc.offsets = { 4: '0.125' };
    const { warning } = openFileText(v27(doc), null);
    expect(warning).toMatch(/A build level offset had more than two decimals.*It was rounded to two decimals, so a height may differ/);
  });

  it('leaves text no one can read as typed so it opens red, and says the heights are hidden', () => {
    const doc = fresh();
    doc.offsets = { 6: 'x', 8: '1.2.3', 10: '1e3' };
    const { doc: opened, warning } = openFileText(v27(doc, (f) => (f.status = 'issued')), null);
    expect(opened.offsets).toEqual({ 6: 'x', 8: '1.2.3', 10: '1e3' });
    expect(effectiveOffset(opened, 6)).toEqual({ value: null, badField: 'array' });
    expect(sheetModel(opened, true).badOffsets).toBe(true);
    expect(warning).toMatch(/3 build level offsets cannot be read.*red and the heights are hidden. Create a new revision, then type it again/);
  });

  it('blanks a figure over the limit of the box, so a read-only file does not open red, and names the arrays and the figures', () => {
    const doc = fresh();
    doc.offsets = { 0: '5000', 1: '1000.5 m', 3: '0.3' };
    const { doc: opened, warning } = openFileText(v27(doc, (f) => (f.status = 'issued')), null);
    expect(opened.offsets).toEqual({ 3: '0.3' });
    expect(sheetModel(opened, true).badOffsets).toBe(false);
    expect(warning).toMatch(/2 build level offsets were over 1000 m, which a box now refuses, so they have been left blank and the heights show from the Soundvision origin: .* \(typed 5000\), .* \(typed 1000.5 m\)/);
    expect(warning).toMatch(/Create a new revision, then type a figure again in the Edit box if the array is built at a level\./);
  });

  it('says to type it again in the Edit box when the file is not read-only', () => {
    const doc = fresh();
    doc.offsets = { 4: 'x' };
    const { warning } = openFileText(v27(doc, (f) => (f.status = 'draft')), null);
    expect(warning).toMatch(/Type it again in the Edit box\./);
    expect(warning).not.toMatch(/Create a new revision/);
  });

  it('counts only the arrays that are shown, whatever was copied to or read in the arrays that were deleted', () => {
    const doc = fresh();
    doc.deleted = { 4: true, 6: true, 8: true };
    doc.offsets = { 4: '0.125', 6: 'x' };
    const { doc: opened, warning } = openFileText(v27(doc, (f) => (f.job.default_offset = '0.3')), null);
    expect(warning).toMatch(/copied to the 15 arrays/);
    expect(warning).not.toMatch(/decimals|cannot be read/);
    expect(opened.offsets[8]).toBe('0.3');
    expect(opened.offsets[4]).toBe('0.13');
    expect(opened.offsets[6]).toBe('x');
  });

  it('is not undone by a file with a damaged report or a damaged list of offsets', () => {
    const odd = { format: 'arraysheet/27', job: { default_offset: '1' }, offsets: ['', '2', ''], report: { sources: [{}, null, 7] } };
    expect(migrate(odd, 28)).toMatchObject({ offsets: ['1', '2', '1'] });
    expect(migrate({ ...odd, report: null }, 28)).toMatchObject({ offsets: ['1', '2', '1'] });
    expect(migrate({ ...odd, offsets: ['', 3] }, 28)).toMatchObject({ offsets: ['', 3] });
    expect(migrate({ format: 'arraysheet/27', job: 'odd', offsets: 'many' }, 28)).toMatchObject({ job: 'odd', offsets: 'many' });
    expect(migrate({ format: 'arraysheet/27', job: [] }, 28)).toMatchObject({ job: [] });
  });

  it('removes the offset for every array from the job', () => {
    const migrated = migrate(JSON.parse(v27(fresh(), (f) => (f.job.default_offset = '0.3'))) as Loose);
    expect(migrated['job']).not.toHaveProperty('default_offset');
  });
});

describe('the offset text is read as version 27 read it', () => {
  const read = (...offsets: string[]) => offsetsFor28({ job: { default_offset: '' }, offsets });
  it('rewrites each form the earlier reader took, and leaves a figure that already passes as it is', () => {
    expect(read('1,5', '0.3 m', '0.3m', '2 metres', '2 meter', '-1,25', '−3 m', '1.50', '007').offsets).toEqual(['1.5', '0.3', '0.3', '2', '2', '-1.25', '-3', '1.50', '007']);
  });
  it('leaves what it did not read, and what has no plain form', () => {
    expect(read('1,250.5', '1.2.3', '1 kg', 'm', '9.9.9.9').offsets).toEqual(['1,250.5', '1.2.3', '1 kg', 'm', '9.9.9.9']);
    expect(read('1,250.5', '1.2.3', 'm', '9.9.9.9').unreadable).toBe(4);
  });
  it('counts a default copied to many arrays once, as a copy, and never as a rewrite for each array', () => {
    const r = offsetsFor28({ job: { default_offset: '0,5 m' }, offsets: ['', '', '', '1,5'] });
    expect(r.offsets).toEqual(['0.5', '0.5', '0.5', '1.5']);
    expect([r.copied, r.rewritten, r.rounded]).toEqual([3, 1, 0]);
    const rounded = offsetsFor28({ job: { default_offset: '0.125' }, offsets: ['', '', ''] });
    expect(rounded.offsets).toEqual(['0.13', '0.13', '0.13']);
    expect([rounded.copied, rounded.rewritten, rounded.rounded]).toEqual([3, 0, 1]);
  });
  it('rounds a figure with more than two decimals, and counts it apart from a rewrite', () => {
    const r = read('0.125', '2,5 m', '1.004', '-0.001');
    expect(r.offsets).toEqual(['0.13', '2.5', '1', '0']);
    expect([r.rewritten, r.rounded, r.unreadable]).toEqual([1, 3, 0]);
  });
  it('blanks a figure over the limit of the box, in either form, and lists the array and what was typed', () => {
    const sources = [{ name: 'Hang A' }, { name: 'Hang B' }, { name: 'Hang C' }, { name: 'Hang D' }, { name: 'Hang E' }];
    const r = offsetsFor28({ job: { default_offset: '' }, titles: ['', 'Left main', '', '', ''], report: { sources }, deleted: [false, false, false, false, true], offsets: ['1000', '1000.5', '5000', '-9999 m', '99999'] });
    // 1000 is the limit itself and stays.
    expect(r.offsets).toEqual(['1000', '', '', '', '']);
    expect(r.blanked).toEqual([{ name: 'Left main', text: '1000.5' }, { name: 'Hang C', text: '5000' }, { name: 'Hang D', text: '-9999 m' }]);
    expect(r.unreadable).toBe(0);
  });
  it('does not take a long text for a figure, and reads it in no time', () => {
    const long = `1${' '.repeat(80000)}x`;
    const start = performance.now();
    const r = read(long, `1${' '.repeat(80000)}m`);
    expect(performance.now() - start).toBeLessThan(500);
    expect(r.offsets).toEqual([long, `1${' '.repeat(80000)}m`]);
    expect(r.unreadable).toBe(2);
  });
  it('leaves a figure that is already plain, as typed', () => {
    expect(read('0.3', '-0.25', ' 1 ', '10').offsets).toEqual(['0.3', '-0.25', ' 1 ', '10']);
    expect(read('0.3', '-0.25').rewritten).toBe(0);
  });
});

const DOCUMENT: ReportDocument = { version: '2026.3.1', author: 'Example Author', date: '2026/10/21', fileName: 'Example Show.xmlp', distanceUnit: 'm', weightUnit: 'kg' };

/** A hang whose two pickups the report names left and right, and its mirror across the centre line (see pickup-sides.test.ts). */
function sidedPair(): RenderedSource[] {
  const row = (number: number, site: number, top: number, bottom: number) => ({ number, type: 'KS28', angle: null, site, topZ: top, bottomZ: bottom, panflex: null });
  const a: RenderedSource = {
    number: 1, name: 'Hang A', groups: [], configuration: 'vertical, flown array', orientation: 'vertical', mounting: 'flown', bumper: 'EXT-BUMP', motors: 2,
    pickups: [
      { which: 'front', side: 'left', position: 'EXT', at: { x: 11.1, y: 5.25, z: 8.6 } },
      { which: 'rear', side: 'right', position: 'EXT', at: { x: 9.9, y: 5.25, z: 8.6 } },
    ],
    position: { x: 10.5, y: 5.1, z: 8.5 }, site: 0, azimuth: 0, dimensions: { x: 1.2, y: 0.9, z: 1.6 }, bottomElevation: 6.9, topSite: 0, bottomSite: 0,
    weights: { total: 650, enclosures: 600, frontMotorLoad: 320, rearMotorLoad: 330 },
    cabinets: [row(1, 0, 8.5, 8), row(2, 0, 8, 7.5), row(3, 0, 7.5, 7)], warnings: [],
  };
  const [left, right] = a.pickups;
  const b: RenderedSource = {
    ...a, number: 2, name: 'Hang B',
    pickups: [
      { which: 'front', side: 'left', position: 'EXT', at: { ...right!.at, x: -right!.at.x } },
      { which: 'rear', side: 'right', position: 'EXT', at: { ...left!.at, x: -left!.at.x } },
    ],
    position: { ...a.position!, x: -a.position!.x },
    weights: { ...a.weights, frontMotorLoad: a.weights.rearMotorLoad, rearMotorLoad: a.weights.frontMotorLoad },
  };
  return [a, b];
}

describe('a version 27 file opens with one additional weight for both sides of a mirrored pair', () => {
  const typed = (doc: Doc, extras: Record<number, { front: string; rear: string }>) => ({ ...doc, extras });

  it('moves a weight typed only on the mirror image to the array shown', () => {
    const { doc, warning } = openFileText(v27(typed(fresh(), { 1: { front: '25', rear: '' } })), null);
    expect(doc.extras).toEqual({ 0: { front: '25', rear: '' } });
    expect(warning).toMatch(/moved to the array shown: KARA II R Main to KARA II L Main \(25 kg on the front pickup\)/);
    // The loads change, and the note says so.
    expect(warning).toMatch(/the loads and total weights of these arrays on the sheet have changed/);
  });

  it('keeps the weight of the array shown when both hold one and they differ, and says so', () => {
    const { doc, warning } = openFileText(v27(typed(fresh(), { 0: { front: '10', rear: '' }, 1: { front: '20', rear: '' } })), null);
    expect(doc.extras).toEqual({ 0: { front: '10', rear: '' } });
    expect(warning).toMatch(/different additional weights.*The array shown keeps its own.*\(KARA II R Main\)/);
    expect(warning).not.toMatch(/moved/);
  });

  it('drops the copy when both hold the same weight, with no note', () => {
    const { doc, warning } = openFileText(v27(typed(fresh(), { 0: { front: '10', rear: '' }, 1: { front: '10', rear: '' } })), null);
    expect(doc.extras).toEqual({ 0: { front: '10', rear: '' } });
    expect(warning).toBeNull();
  });

  it('leaves the weight of an array with no mirror alone', () => {
    const { doc, warning } = openFileText(v27(typed(fresh('c'), { 14: { front: '7', rear: '8' } })), null);
    expect(doc.extras).toEqual({ 14: { front: '7', rear: '8' } });
    expect(warning).toBeNull();
  });

  it('swaps the pickups when the report names them left and right', () => {
    const report = parseSoundvision(renderReport(DOCUMENT, sidedPair()));
    expect(report.problems).toEqual([]);
    const doc = typed(newDoc(report, 'x.pdf'), { 1: { front: '30', rear: '40' } });
    const { doc: opened } = openFileText(v27(doc), null);
    expect(opened.extras).toEqual({ 0: { front: '40', rear: '30' } });
    // The mirror image shows what the sheet takes from its partner, whether or not it is shown.
    const model = sheetModel(opened, true);
    expect(extrasShown(opened, model, 1)).toEqual({ front: '30', rear: '40' });
    expect(extrasShown(opened, model, 0)).toEqual({ front: '40', rear: '30' });
  });

  it('is read the same for a report with a damaged list of weights, and leaves it alone', () => {
    const report = { sources: [{}, {}] };
    expect(weightsFor28({ report, extra_weight: [{ front: '1', rear: '' }] }).extra_weight).toEqual([{ front: '1', rear: '' }]);
    expect(weightsFor28({ report, extra_weight: 'odd' }).extra_weight).toBe('odd');
    expect(weightsFor28({ extra_weight: [] }).moved).toEqual([]);
  });
});

describe('a hostile older file', () => {
  it('is not paired when it holds more arrays than a file may, so the check cannot be made slow', () => {
    const sources = Array.from({ length: 200_000 }, () => ({}));
    const started = Date.now();
    const offsets = offsetsFor28({ job: { default_offset: '1' }, offsets: sources.map(() => ''), report: { sources } });
    const weights = weightsFor28({ report: { sources }, extra_weight: sources.map(() => ({ front: '', rear: '' })) });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(offsets.copied).toBe(200_000);
    expect(weights.moved).toEqual([]);
  });
});

describe('a restored safety copy of a version 27 file', () => {
  it('says it becomes read-only when saved, not that it is read-only now', () => {
    const text = v27(fresh(), (f) => (f.status = 'approved'));
    const { warning } = openFileText(text, null, true);
    expect(warning).toMatch(/This copy was saved as Approved.*It becomes read-only when you save it\./);
    expect(warning).not.toMatch(/create a new revision|has opened read-only/i);
    // The same text opened as a file says it is read-only.
    expect(openFileText(text, null).warning).toMatch(/Create a new revision|create a new revision/);
  });
});

describe('the notes of an older file', () => {
  it('raise nothing for a file of the present version', () => {
    expect(mendOlderFile({ format: 'arraysheet/29', status: 'issued' }).notes).toEqual([]);
  });

  it('raise nothing for an old Draft that needs nothing', () => {
    expect(mendOlderFile(JSON.parse(v27(fresh(), (f) => (f.status = 'draft')))).notes).toEqual([]);
  });

  it('say, once each, what changed for an old Approved file with offsets and weights', () => {
    const doc = { ...fresh(), offsets: { 4: '1,5', 6: '0.125' }, extras: { 1: { front: '5', rear: '' } } };
    const { notes } = mendOlderFile(JSON.parse(v27(doc, (f) => Object.assign(f, { status: 'approved', job: { ...f.job, default_offset: '0.3' } }))));
    expect(notes).toHaveLength(5);
    expect(notes[0]).toMatch(/saved as Approved/);
    expect(notes.join(' ')).toMatch(/copied to the 14 arrays/);
    expect(notes.join(' ')).toMatch(/A build level offset typed with a comma or a unit was rewritten/);
    expect(notes.join(' ')).toMatch(/A build level offset had more than two decimals/);
    expect(notes.join(' ')).toMatch(/moved to the array shown/);
  });
});

describe('the feeder and the way are short text', () => {
  const withDigits = () => {
    const doc = fresh();
    return { ...doc, patches: { 0: [{ feeder: '1', way: '4', ip: '', output: '' as const }, ...Array.from({ length: (doc.result.report.sources[0]?.cabinets.length ?? 1) - 1 }, () => ({ feeder: '', way: '', ip: '', output: '' as const }))] } };
  };

  it('opens a version 27 file with a digit patch as it was, with no note', () => {
    const { doc, warning } = openFileText(v27(withDigits()), null);
    expect(doc.patches[0]?.[0]).toEqual({ feeder: '1', way: '4', ip: '', output: '' });
    expect(warning).toBeNull();
  });

  it('opens a file saved with digits, and one saved with text', () => {
    const digits = JSON.parse(serialiseDoc(withDigits(), '0.1.0', NOW)) as Loose;
    expect(digits.format).toBe('arraysheet/33');
    expect(openFileText(JSON.stringify(digits), null).doc.patches[0]?.[0]).toEqual({ feeder: '1', way: '4', ip: '', output: '' });
    Object.assign(digits.patch[0][0], { feeder: 'L12-04', way: 'A' });
    const { doc, warning } = openFileText(JSON.stringify(digits), null);
    expect(doc.patches[0]?.[0]).toEqual({ feeder: 'L12-04', way: 'A', ip: '', output: '' });
    expect(warning).toBeNull();
  });

  it('opens an older file whose patch holds control characters, with a note, and trims it', () => {
    const { doc, warning } = openFileText(v27(withDigits(), (f) => Object.assign(f.patch[0][1], { feeder: ' A\tB ', way: 'C\n' })), null);
    expect(doc.patches[0]?.[1]).toEqual({ feeder: 'A B', way: 'C', ip: '', output: '' });
    expect(warning).toMatch(/control character.*replaced with a space/);
  });

  it('opens an older file whose patch holds a value over the limit with that value blank, and says so, never cut', () => {
    const { doc, warning } = openFileText(v27(withDigits(), (f) => Object.assign(f.patch[0][1], { feeder: 'LOOM-12345', way: '7' })), null);
    expect(doc.patches[0]?.[1]).toEqual({ feeder: '', way: '7', ip: '', output: '' });
    expect(warning).toMatch(/A feeder or way in this file is longer than 6 characters \(LOOM-12345\), so it has been left blank\. Type it again\./);
  });

  it('tells the person of a locked older file to create a new revision first, and counts several', () => {
    const text = v27(withDigits(), (f) => {
      f.status = 'approved';
      Object.assign(f.patch[0][1], { feeder: 'LOOM-12345', way: 'WAY-12345' });
    });
    const { doc, warning } = openFileText(text, null);
    expect(doc.locked).toBe(true);
    expect(warning).toMatch(/2 feeders or ways in this file are longer than 6 characters.*they have been left blank\. Create a new revision, then type it again\./);
  });

  it('leaves a value that is not text for the checks of the file to refuse', () => {
    expect(() => openFileText(v27(withDigits(), (f) => (f.patch[0][0].way = 4)), null)).toThrow(/must be text/);
  });

  it('raises no note for a file of the present version, and the schema holds it to the limit', () => {
    expect(mendOlderFile({ format: 'arraysheet/33', patch: [[{ feeder: 'ABCDEFGH', way: '' }]] }).notes).toEqual([]);
    const f = JSON.parse(serialiseDoc(withDigits(), '0.1.0', NOW)) as Loose;
    f.patch[0][0].feeder = 'ABCDEFGH';
    expect(() => openFileText(JSON.stringify(f), null)).toThrow(/at most 6 characters/);
  });
});
