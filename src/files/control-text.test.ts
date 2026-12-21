// Text in a saved file: no control character in a name, a figure or a report string, and a line break only in the notes.

import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { openFileText, serialiseDoc } from './array-file-io';
import { newDoc, type Doc } from './doc';
import { FileError } from './migrations';

const NOW = new Date('2026-12-18T12:00:00Z');
const doc = (): Doc => newDoc(parseFixture('e'), 'e.pdf');
/** The saved file as loose data, for the tests to damage. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;
const file = (d: Doc): Loose => JSON.parse(serialiseDoc(d, '0.1.0', NOW)) as Loose;
const opens = (f: unknown) => openFileText(JSON.stringify(f), 'x.arraysheet.json');

describe('control characters in a saved file', () => {
  const bad = ['a\nb', 'a\tb', 'a\u0007b', 'a\u007fb', 'a\u0000b', 'a\rb'];

  it('are refused in every name and figure of the show details', () => {
    for (const key of ['show', 'venue', 'engineer', 'company', 'z_axis_zero', 'origin']) {
      for (const t of bad) {
        const f = file(doc());
        f['job'][key] = t;
        expect(() => opens(f), `${key} ${JSON.stringify(t)}`).toThrow(FileError);
      }
    }
  });

  it('are refused in the source name, the app version, the offsets and the titles', () => {
    for (const t of bad) {
      const a = file(doc());
      a['source_name'] = t;
      expect(() => opens(a)).toThrow(FileError);
      const b = file(doc());
      b['app_version'] = t;
      expect(() => opens(b)).toThrow(FileError);
      const c = file(doc());
      c['offsets'][0] = t;
      expect(() => opens(c)).toThrow(FileError);
      const d = file(doc());
      d['titles'][0] = t;
      expect(() => opens(d)).toThrow(FileError);
    }
  });

  it('are refused in the strings of the report, naming the field', () => {
    const paths: ((f: Loose) => void)[] = [
      (f) => (f['report'].document.version = 'v\u0007'),
      (f) => (f['report'].document.fileName = 'a\nb'),
      (f) => (f['report'].sources[0].name = 'a\tb'),
      (f) => (f['report'].sources[0].groups = ['G\nH']),
      (f) => (f['report'].sources[0].cabinets[0].type = 'K2\u0001'),
      (f) => (f['problems'] = [{ level: 'check', source: null, message: 'a\nb' }]),
    ];
    for (const change of paths) {
      const f = file(doc());
      change(f);
      expect(() => opens(f)).toThrow(/control characters/);
    }
  });

  it('are refused in a venue layer name', () => {
    const f = file(doc());
    f['underlay'] = { layers: [{ name: 'Wall\n', hidden: false, shades: [] }], offset_y: '' };
    expect(() => opens(f)).toThrow(/venue layer name/);
  });

  it('are allowed as line breaks in the show notes and in the note of an array, and in nothing else of the two', () => {
    const f = file(doc());
    f['job']['notes'] = 'Line one\nLine two';
    f['notes'][0] = 'a\nb';
    const back = opens(f).doc;
    expect(back.job.notes).toBe('Line one\nLine two');
    expect(back.notes[0]).toBe('a\nb');
    const g = file(doc());
    g['job']['notes'] = 'a\tb';
    expect(() => opens(g)).toThrow(/control characters/);
    const h = file(doc());
    h['notes'][0] = 'a\u0007b';
    expect(() => opens(h)).toThrow(/control characters/);
  });

  it('are saved as spaces when typed into a box for one line, so the file still opens, and the notes keep their line breaks', () => {
    const d = doc();
    d.job = { ...d.job, show: 'Main\tstage', venue: 'Hall\u0007', origin: 'P0\n', notes: 'one\ntwo\tthree' };
    d.titles = { 0: 'Left\tHang' };
    d.offsets = { 0: '1\n' };
    const back = opens(file(d)).doc;
    expect([back.job.show, back.job.venue, back.job.origin]).toEqual(['Main stage', 'Hall ', 'P0 ']);
    expect(back.job.notes).toBe('one\ntwo three');
    expect(back.titles[0]).toBe('Left Hang');
  });
});

describe('a file of an older version, written under looser rules', () => {
  const withoutPrefixes = (f: Loose) => {
    f['job'] = Object.fromEntries(Object.entries(f['job']).filter(([key]) => !key.startsWith('prefix_')));
  };

  /** A version 25 file with what the app let through then: a tab, a link with brackets, report text that is too long. */
  const older = (status = 'draft'): Loose => {
    const f = file(doc());
    f['format'] = 'arraysheet/25';
    f['status'] = status;
    f['job']['venue'] = 'Main\thall';
    f['job']['cloud_url'] = 'https://example.org/a(b)';
    f['job']['notes'] = 'one\ntwo\tthree';
    f['source_name'] = 'report\n.pdf';
    f['offsets'][0] = '1\n';
    f['job']['default_offset'] = '2\t';
    f['titles'][0] = 'Left\tHang';
    f['report'].document.fileName = 'f'.repeat(900);
    f['report'].sources[0].groups = ['G\nH'];
    f['problems'] = [{ level: 'check', source: null, message: 'a\nb' }];
    withoutPrefixes(f);
    return f;
  };

  it.each(['draft', 'issued', 'approved', 'superseded'])('opens as a %s file, mended, and says so', (status) => {
    const opened = opens(older(status));
    expect(opened.doc.locked).toBe(status !== 'draft');
    expect(opened.doc.job.venue).toBe('Main hall');
    expect(opened.doc.job.cloudUrl).toBe('');
    expect(opened.doc.job.notes).toBe('one\ntwo three');
    expect(opened.doc.sourceName).toBe('report .pdf');
    expect(opened.doc.titles[0]).toBe('Left Hang');
    // The offset for every array of an older file is mended like the rest, then copied to the arrays that had none.
    expect(opened.doc.offsets[0]).toBe('1 ');
    expect(Object.values(opened.doc.offsets)).toContain('2 ');
    expect(opened.doc.result.report.document.fileName).toHaveLength(200);
    expect(opened.doc.result.report.sources[0]?.groups).toEqual(['G H']);
    expect(opened.warning).toContain('https://example.org/a(b)');
    expect(opened.warning).toContain('replaced with a space');
    expect(opened.warning).toContain('has been cut or mended');
  });

  it('opens a plain older file with no warning at all', () => {
    const f = file(doc());
    f['format'] = 'arraysheet/25';
    withoutPrefixes(f);
    expect(opens(f).warning).toBeNull();
  });

  it('says how many names typed for pickups of a cable bridge are no longer kept', () => {
    const f = file(doc());
    f['format'] = 'arraysheet/25';
    withoutPrefixes(f);
    const pickup = (name: string) => ({ name, extra: '' });
    f['cable_bridges'] = [{ x: '1', y: '2', z1: '', length: '3', azimuth: '90', width: '0.3', z2: '', weight: '', shape: 'half', mirror: false, pickups: [pickup('Stage L'), pickup(''), pickup('  '), pickup('Stage R')] }];
    expect(opens(f).warning).toBe('2 names typed for cable bridge pickups are not kept. Pickups are now labelled with the Cable bridges prefix and a number, set in Settings.');
    (f['cable_bridges'] as { pickups: unknown[] }[])[0]!.pickups = [pickup('Only'), pickup('')];
    expect(opens(f).warning).toBe('The name typed for a cable bridge pickup is not kept. Pickups are now labelled with the Cable bridges prefix and a number, set in Settings.');
  });

  it('leaves a file of the present version to the strict rules', () => {
    const f = file(doc());
    f['job']['venue'] = 'a\tb';
    expect(() => opens(f)).toThrow(FileError);
  });
});
