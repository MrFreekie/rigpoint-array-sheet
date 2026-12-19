import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { panelHeader, projectName } from './panel-header';

const doc = () => newDoc(parseFixture('a'), 'a.pdf');

describe('panelHeader', () => {
  it('names the status and the Soundvision project when no show is typed', () => {
    expect(panelHeader(doc())).toEqual({
      status: 'Draft',
      approval: '',
      title: 'Example Arena - Example Show',
      details: '',
      zero: '',
    });
  });

  it('puts the show first and keeps the project, engineer and company beneath it, and the Z-axis zero on a line of its own', () => {
    const d = doc();
    d.job = { show: 'Main stage', venue: 'Grand Hall', engineer: 'Sam', company: 'Acme Audio', zAxisZero: 'Arena floor', defaultOffset: '', origin: 'DSE', sideLabels: true, gridM: 10, notes: '', showDate: '', cloudUrl: '', prefixPa: 'PA', prefixCp: 'CP', prefixCb: 'CB', prefixCustom: 'C', logo: '' };
    d.status = 'issued';
    d.revision = 'B';
    expect(panelHeader(d)).toEqual({
      status: 'Issued Rev B',
      approval: '',
      title: 'Main stage · Grand Hall',
      details: 'Example Arena - Example Show · Sam · Acme Audio',
      zero: 'Z-axis zero: Arena floor',
    });
  });

  it('puts the show date first in the details line, UK style, and leaves the line alone when there is none', () => {
    const d = doc();
    d.job = { ...d.job, show: 'Main stage', engineer: 'Sam', showDate: '2026-10-23', cloudUrl: '', prefixPa: 'PA', prefixCp: 'CP', prefixCb: 'CB', prefixCustom: 'C', logo: '' };
    expect(panelHeader(d).details).toBe('23/10/2026 · Example Arena - Example Show · Sam');
    d.job.showDate = '';
    expect(panelHeader(d).details).toBe('Example Arena - Example Show · Sam');
  });

  it('uses the venue alone when there is no show, and the show alone when there is no venue', () => {
    const d = doc();
    d.job.venue = 'Grand Hall';
    expect(panelHeader(d).title).toBe('Grand Hall');
    d.job.show = 'Main stage';
    d.job.venue = '';
    expect(panelHeader(d).title).toBe('Main stage');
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
    expect(panelHeader(d).title).toBe('a.pdf');
  });

  it('drops the Soundvision file extension', () => {
    const d = doc();
    d.result.report.document.fileName = 'Some Venue 2026 v3.xmlp';
    expect(projectName(d)).toBe('Some Venue 2026 v3');
  });
});
