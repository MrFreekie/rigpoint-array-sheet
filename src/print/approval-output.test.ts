// "Approved by", typed beside the status, on every output that shows the status.

import { describe, expect, it } from 'vitest';
import { readPdfItems } from '../files/pdf-items';
import { APPROVED_BY_MAX } from '../files/approval';
import { makePng } from '../testing/make-png';
import { parseFixture } from '../testing/fixtures';
import { newDoc, type Doc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, type DrawOp } from './array-image';
import { layoutCardImage, type ImageLayout } from './array-image';
import { cardContent, cardContext } from './card-content';
import { printFooter } from './footer';
import { panelHeader, statusWithApproval } from './panel-header';
import { renderPdf } from './pdf-export';
import { riggingFootnotes, riggingHeadLines } from './pdf-layout';
import { plotDxf } from './plot-dxf';
import { plotContent } from './plot-input';
import { layoutPlotPages, type PlotOp } from './plot-layout';
import { STATUS_LINE } from './small-print';
import { layoutTuningPages } from './tuning-layout';

const LINE = 'Approved by Sam Example, 23/10/2026';

function typed(): Doc {
  const doc = newDoc(parseFixture('a'), 'a.pdf');
  doc.job = { ...doc.job, show: 'Main stage', venue: 'Grand Hall', company: 'Acme Audio', engineer: 'Sam', zAxisZero: 'Arena floor' };
  doc.status = 'issued';
  doc.revision = 'Rev B';
  doc.approvedBy = 'Sam Example';
  doc.approvedOn = '2026-10-23';
  return doc;
}

const texts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
const plotTexts = (ops: PlotOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

describe('the header of a pocket panel', () => {
  it('carries the approval beside the status and not in the details line, so neither cuts the other short', () => {
    const h = panelHeader(typed());
    expect(h.status).toBe('Issued Rev B');
    expect(h.approval).toBe(LINE);
    expect(h.details).not.toContain('Approved');
    expect(statusWithApproval(h)).toBe(`Issued Rev B · ${LINE}`);
  });

  it('has none when nothing is typed', () => {
    const doc = typed();
    doc.approvedBy = '';
    doc.approvedOn = '';
    // An Issued sheet prints the gap and never leaves it blank.
    expect(panelHeader(doc).approval).toBe('Approver not stated');
    expect(statusWithApproval(panelHeader(doc))).toBe('Issued Rev B · Approver not stated');
  });

  it('says No revision after the status of an Issued sheet with none, and nothing for a Draft', () => {
    const doc = typed();
    doc.revision = '';
    expect(panelHeader(doc).status).toBe('Issued No revision');
    doc.status = 'draft';
    expect(panelHeader(doc).status).toBe('Draft');
  });
});

describe('the card image and the rigging summary', () => {
  it('say who approved it after the status, in the context of a card (under its title) and under the heading of the summary', () => {
    const doc = typed();
    const entry = sheetModel(doc, false).entries[0]!;
    const content = cardContent(entry, cardContext(doc));
    expect(content.context).toBe(`Issued Rev B · ${LINE}`);
    const layout = layoutCardImage(content, { footer: 'footer', draft: false }, estimateWidth) as ImageLayout;
    expect(texts(layout.ops)).toContain(`Issued Rev B · ${LINE}`);
    expect(riggingHeadLines(doc.job, statusWithApproval(panelHeader(doc)))).toEqual([`Issued Rev B · ${LINE} · Main stage · Venue: Grand Hall`, 'Soundvision Z zero: Arena floor', 'System engineer: Sam · Acme Audio']);
  });
});

describe('the tuning sheet', () => {
  it('draws the approval at the right of the details line, whole, and cuts the details to the room it leaves', () => {
    const doc = typed();
    const header = { ...panelHeader(doc), details: 'D'.repeat(400) };
    const page = layoutTuningPages({ header, rows: [], footer: () => 'footer' }, estimateWidth, { width: 640, height: null, font: 9, margin: 28 })[0]!;
    const approval = page.ops.find((o) => o.op === 'text' && o.text === LINE);
    expect(approval).toBeDefined();
    const details = page.ops.find((o) => o.op === 'text' && o.text.startsWith('DDD'));
    expect(details && details.op === 'text' && details.text.endsWith('…')).toBe(true);
    expect(details && details.op === 'text' && details.x + estimateWidth(details.text, details.size, false)).toBeLessThan(approval && approval.op === 'text' ? approval.x - estimateWidth(LINE, approval.size, false) : 0);
  });
});

describe('the rigging plot and its DXF notes', () => {
  it('print the approval at the right of the second line, whole, and the details are cut to the room it leaves', () => {
    const doc = typed();
    const content = plotContent(doc, sheetModel(doc, false))!;
    expect(content.details).toBe('Company: Acme Audio · System engineer: Sam · Revision: Rev B');
    expect(content.approval).toBe(LINE);
    const first = layoutPlotPages({ ...content, footer: () => '' }, estimateWidth)[0]!.ops;
    expect(plotTexts(first)).toContain(content.details);
    expect(plotTexts(first)).toContain(LINE);
    const long = typed();
    long.job = { ...long.job, company: 'C'.repeat(300) };
    const crowded = plotContent(long, sheetModel(long, false))!;
    const ops = layoutPlotPages({ ...crowded, footer: () => '' }, estimateWidth)[0]!.ops;
    expect(plotTexts(ops)).toContain(LINE);
    expect(plotTexts(ops).find((t) => t.startsWith('Company: CCC'))?.endsWith('…')).toBe(true);
  });

  it('keep the whole approval in the DXF notes however long the company and engineer are', () => {
    const long = typed();
    long.job = { ...long.job, company: 'C'.repeat(200), engineer: 'E'.repeat(200) };
    long.approvedBy = 'N'.repeat(APPROVED_BY_MAX);
    const dxf = plotDxf({ ...plotContent(long, sheetModel(long, false))!, footer: () => '' }, estimateWidth, { venue: false }) ?? '';
    expect(dxf).toContain(`Approved by ${'N'.repeat(APPROVED_BY_MAX)}, 23/10/2026`);
  });
});

describe('a long Soundvision Z zero on the plot and in the DXF', () => {
  const ZERO = 'Arena floor at the front of house, stage deck level at 1.2 m above it';

  it('keeps the Soundvision Z zero whole on the plot heading, and cuts the show and venue first', () => {
    const doc = typed();
    doc.job = { ...doc.job, show: 'S'.repeat(300), venue: 'V'.repeat(300), zAxisZero: ZERO };
    const content = plotContent(doc, sheetModel(doc, false))!;
    const line = plotTexts(layoutPlotPages({ ...content, footer: () => '' }, estimateWidth)[0]!.ops).find((t) => t.startsWith('SSS'));
    expect(line?.endsWith(` · Soundvision Z zero: ${ZERO}`)).toBe(true);
    expect(line).toContain('…');
  });

  it('keeps the Soundvision Z zero, the details and the approval whole in the DXF notes, wrapped over lines', () => {
    const doc = typed();
    doc.job = { ...doc.job, show: 'S'.repeat(100), venue: 'V'.repeat(100), zAxisZero: ZERO, company: 'C'.repeat(200) };
    const dxf = plotDxf({ ...plotContent(doc, sheetModel(doc, false))!, footer: () => '' }, estimateWidth, { venue: false }) ?? '';
    const notes = dxf.replace(/\s/g, '');
    for (const piece of ['stagedecklevelat1.2maboveit', 'C'.repeat(60)]) expect(notes).toContain(piece);
    expect(dxf).not.toContain('…');
  });
});

describe('a Draft', () => {
  it('prints no approval anywhere, though the name and date are typed', async () => {
    const doc = typed();
    doc.status = 'draft';
    const model = sheetModel(doc, false);
    const header = panelHeader(doc);
    expect(header.approval).toBe('');
    expect(statusWithApproval(header)).toBe('Draft Rev B');
    expect(cardContent(model.entries[0]!, cardContext(doc)).context).not.toContain('Approved');
    const plot = plotContent(doc, model)!;
    expect(plot.approval).toBe('');
    expect(plotDxf({ ...plot, footer: () => '' }, estimateWidth, { venue: false }) ?? '').not.toContain('Approved');
    expect(riggingHeadLines(doc.job, statusWithApproval(header)).join(' ')).not.toContain('Approved');
    const footer = printFooter({ appVersion: '0.1.0', soundvisionVersion: null, fileName: null, defaultName: 'a.arraysheet.json', dirty: false, printedAt: new Date(2026, 9, 22, 9, 5), verb: 'Exported' });
    const items = await readPdfItems((await renderPdf({ doc, model, footer, checks: 0 })).slice());
    expect(items.some((i) => i.text.includes('Approved'))).toBe(false);
  });
});

describe('the PDF', () => {
  it('prints the approval in every panel header, under the rigging heading and on the plot page', async () => {
    const doc = typed();
    const footer = printFooter({ appVersion: '0.1.0', soundvisionVersion: null, fileName: null, defaultName: 'a.arraysheet.json', dirty: false, printedAt: new Date(2026, 9, 22, 9, 5), verb: 'Exported' });
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer, checks: 0 });
    const items = await readPdfItems(bytes.slice());
    const last = Math.max(...items.map((i) => i.page));
    // Every card has its panel header: the cards come before the plot page and the summary.
    expect(items.filter((i) => i.page < last - 1 && i.text === LINE)).toHaveLength(sheetModel(doc, false).printedCards.length);
    expect(items.filter((i) => i.page === last).map((i) => i.text).join(' ')).toContain(`Issued Rev B · ${LINE}`);
    expect(items.filter((i) => i.text.includes(LINE)).length).toBeGreaterThan(sheetModel(doc, false).printedCards.length);
  });

  it('cuts a long name, and never the date, when a logo takes room from the panel header', async () => {
    const doc = typed();
    doc.approvedBy = 'N'.repeat(APPROVED_BY_MAX);
    doc.job = { ...doc.job, logo: `data:image/png;base64,${makePng(300, 120).toString('base64')}`, company: 'Acme Audio Hire and Production Limited', engineer: 'Sam Example, Systems' };
    const footer = printFooter({ appVersion: '0.1.0', soundvisionVersion: null, fileName: null, defaultName: 'a.arraysheet.json', dirty: false, printedAt: new Date(2026, 9, 22, 9, 5), verb: 'Exported' });
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer, checks: 0 });
    const items = await readPdfItems(bytes.slice());
    const last = Math.max(...items.map((i) => i.page));
    const heads = items.filter((i) => i.page < last - 1 && i.text.startsWith('Approved by N'));
    expect(heads).toHaveLength(sheetModel(doc, false).printedCards.length);
    for (const h of heads) {
      expect(h.text.endsWith('…, 23/10/2026')).toBe(true);
      expect(h.text.length).toBeLessThan(`Approved by ${'N'.repeat(APPROVED_BY_MAX)}, 23/10/2026`.length);
    }
  });
});

describe('the status line of an Issued sheet', () => {
  it('is no longer a footnote of the rigging summary: it has a line of its own under the heading', () => {
    expect(riggingFootnotes(false, false, [], [])).not.toContain(STATUS_LINE);
  });

  it('prints in the PDF on the summary and on the plot, and the plot says it in the same words as the DXF', async () => {
    const doc = typed();
    const footer = printFooter({ appVersion: '0.1.0', soundvisionVersion: null, fileName: null, defaultName: 'a.arraysheet.json', dirty: false, printedAt: new Date(2026, 9, 22, 9, 5), verb: 'Exported' });
    const items = await readPdfItems((await renderPdf({ doc, model: sheetModel(doc, false), footer, checks: 0 })).slice());
    const last = Math.max(...items.map((i) => i.page));
    const summary = items.filter((i) => i.page === last).map((i) => i.text).join(' ');
    expect(summary).toContain('This is an admin note that the design is good to build and no changes should be made.');
    const plot = items.filter((i) => i.page === last - 1).map((i) => i.text).join(' ');
    expect(plot).toContain('admin note that the design is good to build');
    expect(plotContent(doc, sheetModel(doc, false))!.statusLine).toBe(STATUS_LINE);
  });

  it('is not printed on a Draft', () => {
    const doc = typed();
    doc.status = 'draft';
    expect(plotContent(doc, sheetModel(doc, false))!.statusLine).toBeUndefined();
  });
});
