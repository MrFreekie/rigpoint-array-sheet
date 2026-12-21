import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc, withIssuedDate, withRevision } from './doc';
import { fileTitle, localDateText, nameDate, suggestedFileName, suggestedImageName, suggestedPdfName, safeName } from './file-name';
import { nextRevision, REVISION_MAX } from './revision';

describe('nextRevision', () => {
  it.each([
    ['', 'Rev A'],
    ['  ', 'Rev A'],
    ['Rev 3', 'Rev 4'],
    ['Option 2', 'Option 3'],
    ['Rev 9', 'Rev 10'],
    ['Rev 009', 'Rev 010'],
    ['Rev 099', 'Rev 100'],
    ['7', '8'],
    ['Rev 3 ', 'Rev 4'],
    ['Rev A', 'Rev B'],
    ['Rev B', 'Rev C'],
    ['B', 'C'],
    ['Rev Z', 'Rev AA'],
    ['Rev AZ', 'Rev BA'],
    ['Rev ZZ', 'Rev AAA'],
    ['Rev-B', 'Rev-C'],
    ['v2', 'v3'],
    ['Rev B2', 'Rev B3'],
  ])('%j comes after to %j', (from, to) => expect(nextRevision(from)).toBe(to));

  it.each([['Option'], ['Final'], ['FINAL'], ['Issued for build'], ['Rev b'], ['rev'], ['Rev B (agreed)']])('%j is left for the person to type', (from) => expect(nextRevision(from)).toBeNull());

  it('leaves a revision that would pass the longest the file takes', () => {
    expect(nextRevision('R'.repeat(REVISION_MAX - 1) + '9')).toBeNull();
    expect(nextRevision('Rev ' + '9'.repeat(REVISION_MAX - 4))).toBeNull();
    expect(nextRevision('Rev ' + '1'.repeat(REVISION_MAX - 4))).toBe('Rev ' + '1'.repeat(REVISION_MAX - 5) + '2');
  });

  it('property: steps forward from the first issue on, each revision once', () => {
    let r: string | null = '';
    const seen = new Set<string>();
    for (let i = 0; i < 800 && r !== null; i++) {
      r = nextRevision(r);
      if (r === null) break;
      expect(seen.has(r)).toBe(false);
      seen.add(r);
    }
    expect(seen.size).toBeGreaterThan(26 + 26 * 26);
  });
});

describe('file names', () => {
  it('leaves the first issue without a revision suffix', () => {
    expect(suggestedFileName('Main stage', '')).toBe('Main stage.arraysheet.json');
  });

  it('adds the revision, as the family does', () => {
    expect(suggestedFileName('Main stage', 'Rev B')).toBe('Main stage - Rev B.arraysheet.json');
  });

  it('puts the day it was saved after the revision, in brackets, when it is given', () => {
    expect(suggestedFileName('Main stage', 'Rev C', '2026-11-15')).toBe('Main stage (Rev C 2026-11-15).arraysheet.json');
    expect(suggestedPdfName('Main stage', 'Rev C', '2026-11-15')).toBe('Main stage (Rev C 2026-11-15).pdf');
    expect(suggestedFileName('Main stage', '', '2026-11-15')).toBe('Main stage.arraysheet.json');
  });

  it('names the file with the revision as typed, made safe for a file system', () => {
    expect(suggestedFileName('Main stage', 'Option 2')).toBe('Main stage - Option 2.arraysheet.json');
    expect(suggestedFileName('Main stage', 'Rev 3/4', '2026-11-15')).toBe('Main stage (Rev 3 4 2026-11-15).arraysheet.json');
    expect(suggestedFileName('Main stage', '   ', '2026-11-15')).toBe('Main stage.arraysheet.json');
  });

  it('adds nothing for a revision that is only characters a file name cannot hold', () => {
    expect(suggestedFileName('Main stage', '///', '2026-11-15')).toBe('Main stage.arraysheet.json');
    expect(suggestedFileName('Main stage', ' ?*:  ')).toBe('Main stage.arraysheet.json');
    expect(suggestedFileName('Main stage', 'Rev 3/')).toBe('Main stage - Rev 3.arraysheet.json');
  });

  it('writes today as YYYY-MM-DD', () => {
    expect(localDateText(new Date(2026, 10, 5))).toBe('2026-11-05');
  });

  it('names a file with the revision date when the sheet has one, and with today only when it has none', () => {
    const today = new Date(2026, 11, 21);
    expect(nameDate('2026-10-02', today)).toBe('2026-10-02');
    expect(nameDate('', today)).toBe('2026-12-21');
    expect(nameDate('02/10/2026', today)).toBe('2026-12-21');
    expect(suggestedImageName('Main stage', 'KARA L', 'Rev B', nameDate('2026-10-02', today))).toBe('Main stage - KARA L (Rev B 2026-10-02).png');
  });

  it('stamps the revision date when a revision is first typed, and never changes it by typing again', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    expect(doc.revisionDate).toBe('');
    expect(withRevision(doc, '  ', '2026-12-21').revisionDate).toBe('');
    const typed = withRevision(doc, 'Rev A', '2026-12-21');
    expect([typed.revision, typed.revisionDate]).toEqual(['Rev A', '2026-12-21']);
    const retyped = withRevision(typed, 'Rev A2', '2027-01-05');
    expect([retyped.revision, retyped.revisionDate]).toEqual(['Rev A2', '2026-12-21']);
    expect(withRevision(withRevision(typed, '', '2027-01-05'), 'Rev B', '2027-01-06').revisionDate).toBe('2026-12-21');
  });

  it('does not change a read-only file when a revision is typed', () => {
    const doc = { ...newDoc(parseFixture('a'), 'a.pdf'), locked: true, status: 'issued' as const };
    expect(withRevision(doc, 'Rev Z', '2026-12-21')).toBe(doc);
  });

  it('stamps today on the first save as Issued when there is no revision date, once', () => {
    const draft = newDoc(parseFixture('a'), 'a.pdf');
    expect(withIssuedDate(draft, '2026-12-21')).toBe(draft);
    const issued = { ...draft, status: 'issued' as const };
    expect(withIssuedDate(issued, '2026-12-21').revisionDate).toBe('2026-12-21');
    const dated = { ...issued, revisionDate: '2026-10-02' };
    expect(withIssuedDate(dated, '2026-12-21')).toBe(dated);
  });

  it('starts with the show date, then the show and the venue, leaving out what is blank', () => {
    const job = { show: 'Example Tour 26', venue: 'Sampleton - Example Theatre', showDate: '2026-11-15' };
    expect(fileTitle(job, 'report')).toBe('2026-11-15 - Example Tour 26 - Sampleton - Example Theatre');
    expect(fileTitle({ ...job, venue: '' }, 'report')).toBe('2026-11-15 - Example Tour 26');
    expect(fileTitle({ ...job, showDate: '' }, 'report')).toBe('Example Tour 26 - Sampleton - Example Theatre');
    expect(fileTitle({ ...job, showDate: '15/11/2026', show: ' ' }, 'Example Show.xmlp')).toBe('Example Show - Sampleton - Example Theatre');
    expect(suggestedFileName(fileTitle(job, 'r'), 'Rev C', '2026-11-15')).toBe('2026-11-15 - Example Tour 26 - Sampleton - Example Theatre (Rev C 2026-11-15).arraysheet.json');
  });

  it('keeps a long show and venue whole, and takes out what a file system would refuse', () => {
    expect(fileTitle({ show: 'a/b', venue: 'c:d', showDate: '' }, 'r')).toBe('a b - c d');
    expect(suggestedFileName(fileTitle({ show: 'S'.repeat(70), venue: 'V'.repeat(70), showDate: '2026-11-15' }, 'r'), '', undefined).length).toBeGreaterThan(150);
  });

  it('drops the Soundvision file extension', () => {
    expect(suggestedFileName('Example Arena - Example Show.xmlp', '')).toBe('Example Arena - Example Show.arraysheet.json');
  });

  it('removes characters a file system would refuse', () => {
    expect(safeName('A/B\\C:D*E?F"G<H>I|J')).toBe('A B C D E F G H I J');
    expect(safeName('  ..hidden.. ')).toBe('hidden');
    expect(safeName('tab\there')).toBe('tab here');
  });

  it('never returns an empty name, and keeps names short', () => {
    expect(safeName('///')).toBe('Array sheet');
    expect(safeName('')).toBe('Array sheet');
    expect(safeName('x'.repeat(500)).length).toBe(80);
  });
});
