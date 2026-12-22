/* eslint-disable @typescript-eslint/no-explicit-any -- these tests poke arbitrary JSON into a saved file */
// Format 29: an Amp IP and an Output for each enclosure row of the cable patch, and the Amp IP prefix, saved in the file.

import { describe, expect, it } from 'vitest';
import { AMP_OUTPUTS, patchUsed } from '../engine/patch';
import { parseFixture } from '../testing/fixtures';
import { blankedNote, blankedOnSave, docToFile, openFileText, saveProblem, serialiseDoc } from './array-file-io';
import { editKey, newDoc, patchOf, updatedDoc, withPatch, type Doc } from './doc';
import { sheetModel } from '../ui/sheet-model';

const NOW = new Date('2026-10-22T10:30:00.000Z');

const fresh = (name: 'a' | 'c' = 'a'): Doc => newDoc(parseFixture(name), `${name}.pdf`);
const roundTrip = (doc: Doc) => openFileText(serialiseDoc(doc, '0.1.0', NOW), 'name.arraysheet.json');
const asFile = (doc: Doc): any => JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
const set = (doc: Doc, row: number, field: 'ip' | 'output' | 'feeder' | 'way', value: string, array = 0): Doc => withPatch(doc, array, row, field, value);

/** The text of a version 28 file: what format 29 added is taken out. */
function v28(doc: Doc, change: (f: any) => void = () => {}): string {
  const f = asFile(doc);
  f.format = 'arraysheet/28';
  delete f.job.amp_ip_prefix_show;
  delete f.job.amp_ip_prefix;
  delete f.job.show_cl;
  for (const rows of f.patch) for (const r of rows) {
      delete r.ip;
      delete r.output;
    }
  change(f);
  return JSON.stringify(f);
}

describe('a version 28 file', () => {
  it('opens with every Amp IP and Output blank, the prefix off at 192.168., and no note', () => {
    const doc = set(set(fresh(), 1, 'feeder', 'MC1'), 1, 'way', '4');
    const { doc: opened, warning } = openFileText(v28(doc), null);
    expect(warning).toBeNull();
    expect(patchOf(opened, 0)[1]).toEqual({ feeder: 'MC1', way: '4', ip: '', output: '' });
    expect(opened.job.ampIpPrefixShow).toBe(false);
    expect(opened.job.ampIpPrefix).toBe('192.168.');
    // CL on the plot is on for an older file, as it is for a new one.
    expect(opened.job.showCl).toBe(true);
    expect(opened.locked).toBe(false);
  });

  it('says nothing about the statuses of an older version, even when it is Issued', () => {
    const issued = { ...fresh(), status: 'issued' as const, revision: 'Rev 2' };
    const { doc, warning } = openFileText(v28(issued), null);
    expect(warning).toBeNull();
    expect(doc.locked).toBe(true);
  });

  it('is saved again as version 29', () => {
    const { doc } = openFileText(v28(fresh()), null);
    expect(asFile(doc).format).toBe('arraysheet/29');
  });
});

describe('an Amp IP and an Output in the file', () => {
  it('are saved for each row and come back as they were, with the prefix', () => {
    let doc = fresh();
    doc = set(doc, 0, 'ip', '1.12');
    doc = set(doc, 0, 'output', 'ABC');
    doc = set(doc, 3, 'ip', '007');
    doc = set(doc, 4, 'output', 'CD');
    doc = { ...doc, job: { ...doc.job, ampIpPrefixShow: true, ampIpPrefix: '192.168.1.' } };
    const file = asFile(doc);
    expect(file.patch[0][0]).toMatchObject({ ip: '1.12', output: 'ABC' });
    expect(file.patch[0][3]).toMatchObject({ ip: '007', output: '' });
    expect(file.job).toMatchObject({ amp_ip_prefix_show: true, amp_ip_prefix: '192.168.1.' });
    const back = roundTrip(doc).doc;
    expect(patchOf(back, 0)[0]).toMatchObject({ ip: '1.12', output: 'ABC' });
    expect(patchOf(back, 0)[3]).toMatchObject({ ip: '007', output: '' });
    expect(patchOf(back, 0)[4]).toMatchObject({ ip: '', output: 'CD' });
    expect(back.job.ampIpPrefixShow).toBe(true);
    expect(back.job.ampIpPrefix).toBe('192.168.1.');
    expect(editKey(back)).toBe(back.savedKey);
  });

  it('keep an array that has only an Amp IP, and one that has only an Output', () => {
    expect(Object.keys(roundTrip(set(fresh(), 2, 'ip', '9')).doc.patches)).toEqual(['0']);
    expect(Object.keys(roundTrip(set(fresh(), 2, 'output', 'D', 1)).doc.patches)).toEqual(['1']);
    expect(patchUsed(patchOf(set(fresh(), 0, 'ip', '9'), 0))).toBe(true);
  });

  it('count as a change, and put right when typed back', () => {
    const opened = roundTrip(fresh()).doc;
    expect(editKey(opened)).toBe(opened.savedKey);
    const typed = set(opened, 0, 'ip', '5');
    expect(editKey(typed)).not.toBe(opened.savedKey);
    expect(editKey(set(typed, 0, 'ip', ''))).toBe(opened.savedKey);
    expect(editKey(set(opened, 0, 'output', 'A'))).not.toBe(opened.savedKey);
    expect(editKey({ ...opened, job: { ...opened.job, ampIpPrefixShow: true } })).not.toBe(opened.savedKey);
    expect(editKey({ ...opened, job: { ...opened.job, ampIpPrefix: '10.' } })).not.toBe(opened.savedKey);
  });

  it('keep every Output the list has, and drop one that is not in it when it is typed', () => {
    AMP_OUTPUTS.forEach((o, i) => expect(patchOf(roundTrip(set(fresh(), i % 4, 'output', o)).doc, 0)[i % 4]?.output).toBe(o));
    expect(patchOf(set(fresh(), 0, 'output', 'AC'), 0)[0]?.output).toBe('');
  });

  it('are cut to 15 characters while typed, so a pasted full address stays whole and shows red', () => {
    const doc = set(fresh(), 0, 'ip', '192.168.100.123456');
    expect(patchOf(doc, 0)[0]?.ip).toBe('192.168.100.123');
  });

  it('are saved blank when the Amp IP is refused, and the box that was red is listed', () => {
    let doc = set(fresh(), 2, 'ip', '300');
    doc = set(doc, 2, 'feeder', 'F1');
    doc = set(doc, 3, 'ip', '12.');
    const file = asFile(doc);
    expect(file.patch[0][2]).toMatchObject({ feeder: 'F1', ip: '' });
    expect(file.patch[0][3].ip).toBe('');
    const names = blankedOnSave(doc);
    expect(names).toHaveLength(2);
    expect(names[0]).toMatch(/^.*: Amp IP, enclosure 3$/);
    expect(blankedNote(names)).toMatch(/These boxes were red, so they were saved blank: .*Amp IP, enclosure 3/);
    expect(saveProblem(doc, '0.1.0', NOW)).toBeNull();
    // A red box alone is not a change that is saved, and the file reopens without it.
    expect(Object.keys(roundTrip(set(fresh(), 2, 'ip', '300')).doc.patches)).toEqual([]);
    expect(editKey(set(fresh(), 2, 'ip', '300'))).toBe(editKey(fresh()));
  });

  it('are not listed as blank when they are fine, or blank', () => {
    expect(blankedOnSave(set(set(fresh(), 0, 'ip', '1.12'), 1, 'ip', '   '))).toEqual([]);
  });

  it('cannot be changed once the file is Issued, and are kept when it is opened', () => {
    const issued = roundTrip({ ...set(set(fresh(), 0, 'ip', '2.7'), 0, 'output', 'AB'), status: 'issued' as const }).doc;
    expect(issued.locked).toBe(true);
    expect(set(issued, 0, 'ip', '9')).toBe(issued);
    expect(set(issued, 0, 'output', 'D')).toBe(issued);
    expect(patchOf(issued, 0)[0]).toMatchObject({ ip: '2.7', output: 'AB' });
  });

  it('follow an array through Update from PDF, row for row', () => {
    const doc = set(set(fresh(), 1, 'ip', '1.12'), 1, 'output', 'BCD');
    const updated = updatedDoc(doc, parseFixture('a'), 'a2.pdf');
    expect(patchOf(updated, 0)[1]).toMatchObject({ ip: '1.12', output: 'BCD' });
  });

  it('are each array\'s own on a card: a mirror card shows its own rows only', () => {
    const doc = set(fresh(), 1, 'ip', '44');
    const entry = sheetModel(doc, true).entries.find((e) => e.index === 0);
    expect(entry?.patch[1]?.ip).toBe('44');
    expect(sheetModel(doc, true).entries.find((e) => e.index === 1)?.patch.every((r) => r.ip === '')).toBe(true);
  });
});

describe('the schema holds an Amp IP and an Output to their limits', () => {
  const bad = (change: (f: any) => void, message: RegExp) => {
    const f = asFile(fresh());
    change(f);
    expect(() => openFileText(JSON.stringify(f), null)).toThrow(message);
  };
  const open = (change: (f: any) => void) => {
    const f = asFile(fresh());
    change(f);
    return openFileText(JSON.stringify(f), null).doc;
  };

  it('refuses an Amp IP that is not blank or a device number of at most 7 characters', () => {
    for (const ip of ['0', '255', '1.0', '1..2', '1.2.3', '192.168.1.12', '12345678', 'abc', '-1', '1,2', '12.']) bad((f) => (f.patch[0][0].ip = ip), /Amp IP/);
    bad((f) => (f.patch[0][0].ip = 5), /Amp IP: An Amp IP must be text/);
    bad((f) => (f.patch[0][0].ip = null), /must be text/);
    bad((f) => (f.patch[0][0].ip = '1\n'), /Amp IP/);
    bad((f) => delete f.patch[0][0].ip, /Amp IP.*(missing|text)/i);
  });

  it('accepts an Amp IP of one part or two, and leading zeros, as typed', () => {
    for (const ip of ['', '1', '254', '254.254', '007', '007.001', '1.12', ' 12 ']) {
      expect(patchOf(open((f) => (f.patch[0][0].ip = ip)), 0)[0]?.ip).toBe(ip.trim());
    }
  });

  it('refuses an Output that is not blank or one of the list', () => {
    for (const o of ['a', 'E', 'AC', 'DCBA', ' A', 'ABCDE', 'BC']) bad((f) => (f.patch[0][0].output = o), /Output: An output must be blank or one of A, B, C, D, AB, CD, ABC, BCD, ABCD/);
    bad((f) => (f.patch[0][0].output = 1), /Output/);
    bad((f) => delete f.patch[0][0].output, /Output/);
  });

  it('refuses a prefix that is too long, holds other characters, or a tick that is not true or false', () => {
    bad((f) => (f.job.amp_ip_prefix = '0123456789abcdefg'), /Amp IP prefix: The Amp IP prefix is at most 16 characters/);
    bad((f) => (f.job.amp_ip_prefix = '192 168'), /letters, digits, points, hyphens and colons/);
    bad((f) => (f.job.amp_ip_prefix = '192.168.\n'), /letters, digits, points, hyphens and colons/);
    bad((f) => (f.job.amp_ip_prefix = 5), /must be text/);
    bad((f) => (f.job.amp_ip_prefix_show = 'yes'), /Show the Amp IP prefix must be true or false/);
    bad((f) => delete f.job.amp_ip_prefix, /Amp IP prefix/);
  });

  it('accepts a blank prefix, one of 16 characters and a full subnet such as 192.168.1.', () => {
    for (const prefix of ['', '192.168.1.', '0123456789abcdef', 'AMP-', 'a:b']) expect(open((f) => (f.job.amp_ip_prefix = prefix)).job.ampIpPrefix).toBe(prefix);
  });

  it('keeps the Show CL on the plot choice in the file, on by default, and refuses a file where it is not true or false', () => {
    expect(asFile(fresh()).job.show_cl).toBe(true);
    const off = { ...fresh(), job: { ...fresh().job, showCl: false } };
    expect(asFile(off).job.show_cl).toBe(false);
    expect(roundTrip(off).doc.job.showCl).toBe(false);
    expect(open((f) => (f.job.show_cl = false)).job.showCl).toBe(false);
    bad((f) => (f.job.show_cl = 'yes'), /Show CL on the plot must be true or false/);
    bad((f) => delete f.job.show_cl, /Show CL on the plot/);
  });

  it('refuses a file of version 30', () => {
    bad((f) => (f.format = 'arraysheet/30'), /newer version/);
  });

  it('is written by the app with every field of the schema', () => {
    const file = docToFile(fresh(), '0.1.0', NOW);
    expect(file.format).toBe('arraysheet/29');
    expect(Object.keys(file.patch[0]?.[0] ?? {}).sort()).toEqual(['feeder', 'ip', 'output', 'way']);
    expect(file.job.amp_ip_prefix_show).toBe(false);
    expect(file.job.amp_ip_prefix).toBe('192.168.');
  });
});
