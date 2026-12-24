import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { cardContext, cardContent } from './card-content';
import { sheetModel } from '../ui/sheet-model';
import { cardHeader, cardStatusText, identity, showName, identityDate, panelHeader, projectName, revisionText, statusText, venueText } from './panel-header';

// The fixtures state an author, which fills the System engineer; these headers start with nothing typed.
const doc = () => { const d = newDoc(parseFixture('a'), 'a.pdf'); return { ...d, job: { ...d.job, engineer: '' } }; };

describe('panelHeader', () => {
  it('names the status and the Soundvision project when no show is typed', () => {
    expect(panelHeader(doc())).toEqual({
      status: 'Draft',
      approval: '',
      title: 'Example Arena - Example Show · Venue not typed',
      details: '',
      zero: '',
      replaced: '',
    });
  });

  it('puts the show first and keeps the project, engineer and company beneath it, and the Soundvision Z zero on a line of its own', () => {
    const d = doc();
    d.job = { show: 'Main stage', venue: 'Grand Hall', engineer: 'Sam', company: 'Acme Audio', zAxisZero: 'Arena floor', origin: 'DSE', sideLabels: true, showCl: true, xAxisShow: false, xAxisY: '', xAxisLabel: '', xAxisOrigin: false, gridM: 10, notes: '', showDate: '', cloudUrl: '', prefixPa: 'PA', prefixCp: 'CP', prefixCb: 'CB', prefixCustom: 'C', mirrorAuto: false, motorShow: false, ampShow: false, ampIpPrefixShow: false, ampIpPrefix: '192.168.', logo: '' };
    d.status = 'issued';
    d.revision = 'Rev B';
    expect(panelHeader(d)).toEqual({
      status: 'Issued Rev B',
      approval: 'Approver not stated',
      title: 'Main stage · Venue: Grand Hall',
      details: 'Example Arena - Example Show · Sam · Acme Audio',
      zero: 'Soundvision Z zero: Arena floor',
      replaced: '',
    });
  });

  it('leaves the Soundvision project out of the details of a card, which carries no file name, and keeps the rest', () => {
    const d = doc();
    d.job = { ...d.job, show: 'Main stage', engineer: 'Sam', company: 'Acme Audio', showDate: '2026-10-23' };
    expect(panelHeader(d, false).details).toBe('23/10/2026 · Sam · Acme Audio');
    expect(panelHeader(d, false).title).toBe(panelHeader(d).title);
  });

  it('puts the show date first in the details line, UK style, and leaves the line alone when there is none', () => {
    const d = doc();
    d.job = { ...d.job, show: 'Main stage', engineer: 'Sam', showDate: '2026-10-23', cloudUrl: '', prefixPa: 'PA', prefixCp: 'CP', prefixCb: 'CB', prefixCustom: 'C', mirrorAuto: false, motorShow: false, ampShow: false, ampIpPrefixShow: false, ampIpPrefix: '192.168.', logo: '' };
    expect(panelHeader(d).details).toBe('23/10/2026 · Example Arena - Example Show · Sam');
    d.job.showDate = '';
    expect(panelHeader(d).details).toBe('Example Arena - Example Show · Sam');
  });

  it('labels the venue, and says so when none is typed, and never lets the Soundvision project stand in the venue slot', () => {
    const d = doc();
    d.job.venue = 'Grand Hall';
    expect(panelHeader(d).title).toBe('Example Arena - Example Show · Venue: Grand Hall');
    d.job.show = 'Main stage';
    d.job.venue = '';
    expect(panelHeader(d).title).toBe('Main stage · Venue not typed');
    expect(venueText('  ')).toBe('Venue not typed');
    expect(venueText(' Grand Hall ')).toBe('Venue: Grand Hall');
  });

  it('leaves out anything not typed, and does not repeat the project as the show', () => {
    const d = doc();
    d.job.show = 'Example Arena - Example Show';
    d.job.company = 'Acme Audio';
    expect(panelHeader(d).details).toBe('Acme Audio');
    d.job.company = '  ';
    expect(panelHeader(d).details).toBe('');
  });

  it('falls back to the name of the PDF when the report names no project', () => {
    const d = doc();
    d.result.report.document.fileName = null;
    expect(projectName(d)).toBe('');
    expect(panelHeader(d).title).toBe('a.pdf · Venue not typed');
  });

  it('drops the Soundvision file extension', () => {
    const d = doc();
    d.result.report.document.fileName = 'Some Venue 2026 v3.xmlp';
    expect(projectName(d)).toBe('Some Venue 2026 v3');
  });
});

describe('identity', () => {
  it('holds the show, venue, status, revision and revision date every output prints, and the date is blank until the file holds one', () => {
    const d = doc();
    d.job.show = ' Main stage ';
    d.job.venue = 'Grand Hall';
    d.status = 'issued';
    d.revision = 'Rev B';
    expect(identity(d)).toEqual({ show: 'Main stage', venue: 'Grand Hall', status: 'issued', revision: 'Rev B', revisionDate: '', replaced: false });
    d.replaced = true;
    expect(identity(d).replaced).toBe(true);
    expect(panelHeader(d).replaced).toBe('This revision was replaced by a newer one.');
  });

  it('writes the status, the revision and its date as one text', () => {
    expect(statusText({ status: 'draft', revision: '', revisionDate: '' })).toBe('Draft');
    expect(statusText({ status: 'issued', revision: 'Rev B', revisionDate: '' })).toBe('Issued Rev B');
    expect(statusText({ status: 'issued', revision: 'Rev B', revisionDate: '2026-10-23' })).toBe('Issued Rev B, 23/10/2026');
    expect(revisionText({ revision: 'Rev B', revisionDate: '2026-10-23' })).toBe('Rev B, 23/10/2026');
    expect(revisionText({ revision: '', revisionDate: '2026-10-23' })).toBe('');
  });

  it('feeds the panel header, so the header and the identity cannot disagree', () => {
    const d = doc();
    d.status = 'issued';
    d.revision = 'Rev C';
    expect(panelHeader(d).status).toBe(statusText(identity(d)));
  });
});

describe('the header of a pocket card', () => {
  it('puts the show, the venue and the date first as three parts, and keeps only the engineer and company in the details', () => {
    const d = doc();
    d.job = { ...d.job, show: 'Main stage', venue: 'Grand Hall', engineer: 'Sam', company: 'Acme Audio', showDate: '2026-10-23' };
    const head = cardHeader(d);
    expect(head.identity).toEqual(['Main stage', 'Venue: Grand Hall', '23/10/2026']);
    expect(head.details).toBe('Sam · Acme Audio');
    expect(head.status).toBe(cardStatusText(identity(d)));
  });

  it('prints no Draft word on a card, keeps the revision of a Draft, and keeps the status of an Issued sheet', () => {
    const d = doc();
    expect(cardHeader(d).status).toBe('');
    expect(panelHeader(d).status).toBe('Draft');
    d.revision = 'Rev B';
    expect(cardHeader(d).status).toBe('Rev B');
    expect(panelHeader(d).status).toBe('Draft Rev B');
    d.revisionDate = '2026-11-02';
    expect(cardHeader(d).status).toBe('Rev B, 02/11/2026');
    d.status = 'issued';
    expect(cardHeader(d).status).toBe('Issued Rev B, 02/11/2026');
    d.revision = '';
    expect(cardHeader(d).status).toBe('Issued No revision');
  });

  it('names the Soundvision project as the show when none is typed, and says the venue and date are not typed', () => {
    expect(cardHeader(doc()).identity).toEqual(['Example Arena - Example Show', 'Venue not typed', 'Date not typed']);
    expect(cardHeader(doc()).details).toBe('');
  });

  it('takes the show date, else the revision date said to be that, else says no date is typed', () => {
    expect(identityDate('2026-10-23', '2026-11-02')).toBe('23/10/2026');
    expect(identityDate('', '2026-11-02')).toBe('Revision date 02/11/2026');
    expect(identityDate('', '')).toBe('Date not typed');
    expect(identityDate('not a date', '')).toBe('Date not typed');
  });

  it('leaves the header of the tuning sheet and the rest as it was', () => {
    const d = doc();
    d.job = { ...d.job, show: 'Main stage', showDate: '2026-10-23' };
    expect(panelHeader(d).details).toBe('23/10/2026 · Example Arena - Example Show');
  });

  it('gives the card image the same show, venue and date as the header, with the Soundvision project as the show when none is typed', () => {
    for (const typed of ['', 'Main stage']) {
      const d = doc();
      d.job = { ...d.job, show: typed, venue: 'Grand Hall', showDate: '2026-10-23' };
      const entry = sheetModel(d, false).entries[0]!;
      expect(cardContent(entry, cardContext(d, showName(d))).identity).toEqual(cardHeader(d).identity);
    }
  });
});
