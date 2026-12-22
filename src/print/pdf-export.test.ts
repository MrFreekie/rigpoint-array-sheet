// Builds the PDF and reads it back with the app's own PDF reader, so the tests see what a person would.

import { PT_PER_MM } from './pdf-layout';
import { PDFArray, PDFDict, PDFDocument, PDFName, decodePDFRawStream, type PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { readPdfItems } from '../files/pdf-items';
import { parseFixture } from '../testing/fixtures';
import { newDoc, withOnPlot, withPlotPrinted, withPrinted, type Doc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { CREDIT_TEXT, printFooter } from './footer';
import { addLink, linkTarget, renderPdf } from './pdf-export';

const FOOTER = printFooter({
  appVersion: '0.1.0',
  soundvisionVersion: '2026.3.1',
  fileName: null,
  defaultName: 'Main stage.arraysheet.json',
  dirty: true,
  printedAt: new Date(2026, 9, 22, 9, 5),
  verb: 'Exported',
});
const CARD_FOOTER = printFooter({
  appVersion: '0.1.0',
  soundvisionVersion: '2026.3.1',
  fileName: null,
  defaultName: 'Main stage.arraysheet.json',
  dirty: true,
  printedAt: new Date(2026, 9, 22, 9, 5),
  verb: 'Exported',
  cardFooter: true,
});

function sampleDoc(name: 'a' | 'b' | 'c' | 'e' = 'a'): Doc {
  const doc = newDoc(parseFixture(name), `${name}.pdf`);
  doc.job = { show: 'Main stage', venue: 'Grand Hall', engineer: 'Sam', company: 'Acme Audio', zAxisZero: 'Arena floor', origin: 'DSE', sideLabels: true, showCl: true, xAxisShow: false, xAxisY: '', xAxisLabel: '', xAxisOrigin: false, gridM: 10, notes: '', showDate: '', cloudUrl: '', prefixPa: 'PA', prefixCp: 'CP', prefixCb: 'CB', prefixCustom: 'C', mirrorAuto: false, motorShow: false, ampShow: false, ampIpPrefixShow: false, ampIpPrefix: '192.168.', logo: '' };
  return doc;
}

async function make(doc: Doc, showMirrors = false, checks = 0) {
  const bytes = await renderPdf({ doc, model: sheetModel(doc, showMirrors), footer: FOOTER, cardFooter: CARD_FOOTER, checks });
  // The reader takes over the buffer it is given, so give it a copy and keep the original.
  const items = await readPdfItems(bytes.slice());
  const pages = Math.max(...items.map((i) => i.page));
  const text = (page: number) => items.filter((i) => i.page === page).map((i) => i.text).join(' ');
  return { bytes, items, pages, text, all: items.map((i) => i.text).join(' ') };
}

/** Per page, the grey fold marks drawn: dashed lines (one on a long page, two on a grid page) and any solid ones. */
async function foldMarks(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  return pdf.getPages().map((page) => {
    const contents = page.node.Contents();
    const streams = (contents instanceof PDFArray ? contents.asArray().map((r) => pdf.context.lookup(r)) : [contents]) as PDFRawStream[];
    const ops = streams.map((st) => new TextDecoder('latin1').decode(decodePDFRawStream(st).decode())).join('\n');
    const dash = [...ops.matchAll(/0\.47 0\.47 0\.47 RG\n0\.7 w\n(\[[^\]]*\]) 0 d/g)].map((m) => m[1]);
    return { ticks: dash.filter((d) => d === '[]').length, dashed: dash.filter((d) => d !== '[]').length };
  });
}

describe('renderPdf', () => {
  it('makes a real PDF', async () => {
    const { bytes } = await make(sampleDoc());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(5_000);
  });

  it('prints the cloud link under the notes as a link area and a QR code, and nothing without one', async () => {
    const doc = sampleDoc();
    doc.job = { ...doc.job, notes: 'Bring spare cable', cloudUrl: 'https://example.com/a1', logo: '' };
    const withLink = await make(doc);
    expect(withLink.text(withLink.pages)).toContain('Cloud Link');
    expect(withLink.text(withLink.pages)).toContain('https://example.com/a1');
    const pdf = await PDFDocument.load(withLink.bytes);
    const annots = pdf.getPages()[withLink.pages - 1]!.node.Annots();
    expect(annots?.size()).toBe(2);
    const uris = [0, 1].map((i) => pdf.context.lookup(annots!.get(i), PDFDict).lookup(PDFName.of('A'), PDFDict).get(PDFName.of('URI'))?.toString());
    expect(uris).toEqual(['(https://example.com/a1)', '(https://example.com/a1)']);
    const without = await make(sampleDoc());
    expect(without.all).not.toContain('Cloud Link');
    expect((await PDFDocument.load(without.bytes)).getPages()[without.pages - 1]!.node.Annots()?.size() ?? 0).toBe(0);
  });

  it('writes a link address so that a bracket or backslash cannot end its string, and does not link an address that has one', async () => {
    expect(linkTarget('https://a.co/x?q=1')).toBe('https://a.co/x?q=1');
    expect(linkTarget('https://a.co/)/S/JavaScript/JS(app.alert(1)')).toBe('https://a.co/%29/S/JavaScript/JS%28app.alert%281%29');
    expect(linkTarget('https://a.co/x\\')).toBe('https://a.co/x%5C');
    // Open the bytes of a page with such links: each is one string, and nothing in them is an action of its own.
    const pdf = await PDFDocument.create();
    const page = pdf.addPage();
    const hostile = ['https://a.co/)/S/JavaScript/JS(app.alert(1)', 'https://a.co/x\\', 'https://a.co/(', 'https://a.co/a\\)b'];
    for (const url of hostile) addLink(pdf, page, [0, 0, 10, 10], url);
    const raw = Buffer.from(await pdf.save({ useObjectStreams: false })).toString('latin1');
    expect(raw).not.toContain('/JS(');
    expect(raw).not.toContain(')/S/JavaScript');
    const back = await PDFDocument.load(Buffer.from(raw, 'latin1'));
    const annots = back.getPages()[0]!.node.Annots()!;
    const actions = hostile.map((_, i) => back.context.lookup(annots.get(i), PDFDict).lookup(PDFName.of('A'), PDFDict));
    expect(actions.map((a) => a.get(PDFName.of('URI'))?.toString())).toEqual(hostile.map((u) => `(${linkTarget(u)})`));
    for (const a of actions) expect([...a.keys()].map((k) => k.toString()).sort()).toEqual(['/S', '/Type', '/URI']);
    // A document whose cloud link has a bracket is printed with no link, and without the address.
    const doc = sampleDoc();
    doc.job = { ...doc.job, cloudUrl: 'https://a.co/)/S/JavaScript/JS(app.alert(1)', logo: '' };
    const made = await make(doc);
    expect(made.all).not.toContain('Cloud Link');
    expect((await PDFDocument.load(made.bytes)).getPages()[made.pages - 1]!.node.Annots()?.size() ?? 0).toBe(0);
  });

  it('puts four arrays on a page, then the rigging plot, then the rigging summary last: report A is five pages', async () => {
    const { pages, text } = await make(sampleDoc());
    expect(pages).toBe(5); // 9 arrays = 4 + 4 + 1, then the plot, then the rigging page
    expect(text(1)).toContain('KARA II L Main');
    expect(text(1)).toContain('414.2 kg');
    expect(text(1)).toContain('SB28 L Rear');
    expect(text(2)).toContain('X8 2');
    expect(text(3)).toContain('X12 B L');
    expect(text(4)).toContain('Rigging plot');
    expect(text(5)).toContain('Rigging summary');
    expect(text(5)).toContain('KARA II R Out');
  });

  it('report B is four pages', async () => {
    expect((await make(sampleDoc('b'))).pages).toBe(4);
  });

  it('prints the show date, UK style, on every panel, the plot and the rigging page, and nothing when there is none', async () => {
    const doc = sampleDoc();
    doc.job = { ...doc.job, showDate: '2026-10-23', cloudUrl: '', prefixPa: 'PA', prefixCp: 'CP', prefixCb: 'CB', prefixCustom: 'C', mirrorAuto: false, motorShow: false, ampShow: false, ampIpPrefixShow: false, ampIpPrefix: '192.168.', logo: '' };
    const withDate = await make(doc);
    for (let p = 1; p <= withDate.pages; p++) expect(withDate.text(p), `page ${p}`).toContain('23/10/2026');
    const without = await make(sampleDoc());
    expect(without.all).not.toContain('23/10/2026');
    expect(without.pages).toBe(withDate.pages);
  });

  it('prints the show notes at the end of the rigging page content, under a Notes heading, and nothing when there are none', async () => {
    const doc = sampleDoc();
    doc.job = { ...doc.job, notes: 'Load in at 08:00.\nCall Sam first.' };
    const withNotes = await make(doc);
    const last = withNotes.text(withNotes.pages);
    expect(last).toContain('Rigging summary');
    expect(last).toContain('Notes');
    expect(last).not.toContain('Notes:');
    // After the tables, before the small print.
    expect(last.indexOf('Call Sam first.')).toBeGreaterThan(last.indexOf('Load (kg)'));
    expect(last.indexOf('Call Sam first.')).toBeLessThan(last.indexOf('is provided as it is'));
    expect(last).toContain('Load in at 08:00.');
    expect(last).toContain('Call Sam first.');
    // Only the rigging page carries them.
    for (let p = 1; p < withNotes.pages; p++) expect(withNotes.text(p)).not.toContain('Call Sam first.');
    const without = await make(sampleDoc());
    expect(without.text(without.pages)).not.toContain('Call Sam first.');
    expect(without.pages).toBe(withNotes.pages);
  });

  it('puts the rigging plot just before the rigging summary, on a portrait page, turned a quarter turn', async () => {
    const { bytes, items, text } = await make(sampleDoc('c'));
    const pdf = await PDFDocument.load(bytes);
    const pages = pdf.getPages();
    const plot = pages.length - 2;
    expect(pages[plot]!.getSize().width).toBeCloseTo(595.28, 1);
    expect(pages[plot]!.getSize().height).toBeCloseTo(841.89, 1);
    const t = text(plot + 1);
    expect(t).toContain('Rigging plot');
    expect(t).toContain('PA1');
    expect(t).toContain('Soundvision origin: DSE');
    expect(t).toContain('This plot is drawn from the Soundvision report and from what you type in the app.');
    expect(t).toContain('Created with RigPoint Array Sheet. Find it at https://arraysheet.freekieaudio.uk/');
    expect(t).toContain(`Page ${plot + 1} of ${pages.length}`);
    expect(text(plot + 2)).toContain('Rigging summary');
    // The landscape top left corner lands at the portrait bottom left: the heading starts near the left edge and the foot of the sheet.
    const title = items.find((i) => i.page === plot + 1 && i.text === 'Rigging plot')!;
    expect(title.x).toBeLessThan(40);
    expect(title.y).toBeLessThan(30);
    // The footer, at the landscape bottom, is at the portrait right edge.
    const footer = items.find((i) => i.page === plot + 1 && i.text.startsWith('RigPoint Array Sheet 0.1.0'))!;
    expect(footer.x).toBeGreaterThan(550);
  });

  it('has no plot page when no array is on the plot', async () => {
    let doc = sampleDoc();
    doc.result.report.sources.forEach((_, i) => (doc = withOnPlot(doc, i, false)));
    const { all, pages } = await make(doc);
    expect(all).not.toContain('Rigging plot');
    expect(pages).toBe((await make(sampleDoc())).pages - 1);
  });

  it('has no plot page when Print rigging plot is off, and the page numbers still run on without a gap', async () => {
    const withPlot = await make(sampleDoc());
    const { all, pages, text } = await make(withPlotPrinted(sampleDoc(), false));
    expect(all).not.toContain('Rigging plot');
    expect(pages).toBe(withPlot.pages - 1);
    expect(text(pages)).toContain(`Page ${pages} of ${pages}`);
    expect(text(1)).toContain(`Page 1 of ${pages}`);
  });

  it('keeps the plot on a read-only file only for the session it was chosen in', async () => {
    const locked = { ...sampleDoc(), locked: true };
    const off = withPlotPrinted(locked, false);
    expect((await make(off)).all).not.toContain('Rigging plot');
    expect((await make(locked)).all).toContain('Rigging plot');
  });

  it('does not say Also mirrored with, and no other mirror words either', async () => {
    const { all } = await make(sampleDoc());
    expect(all).not.toContain('Also mirrored with');
    expect(all).not.toContain('exact left-right');
  });

  it('gives every pocket panel its own header and footer', async () => {
    const { text } = await make(sampleDoc());
    const page1 = text(1);
    expect(page1).not.toContain('RIGPOINT ARRAY');
    expect(page1.match(/Created with RigPoint Array Sheet/g)).toHaveLength(4);
    // The show, the venue and the date each stand on a row of their own, the date third.
    for (const part of ['Main stage', 'Venue: Grand Hall']) expect(page1.match(new RegExp(part, 'g'))?.length).toBeGreaterThanOrEqual(4);
    const heads = (await make(sampleDoc())).items.filter((i) => i.page === 1 && /^(Main stage|Venue: Grand Hall|Date not typed)$/.test(i.text));
    const row = (text: string) => heads.filter((i) => i.text === text).map((i) => i.y);
    expect(row('Main stage')).toHaveLength(4);
    expect(row('Venue: Grand Hall')).toHaveLength(4);
    expect(row('Date not typed')).toHaveLength(4);
    row('Main stage').forEach((y, i) => {
      expect(row('Venue: Grand Hall')[i]!).not.toBe(y);
      expect(row('Date not typed')[i]!).not.toBe(row('Venue: Grand Hall')[i]!);
    });
    // No offset is in use, so the key under each table names the Soundvision origin and the Z zero typed, and there is no line of its own.
    expect(page1.match(/Heights are from the Soundvision origin: Arena floor/g)).toHaveLength(4);
    expect(page1).not.toContain('Soundvision Z zero:');
    expect(page1.match(/Page 1 of 5/g)?.length).toBeGreaterThanOrEqual(4);
    expect(page1).toContain('Exported 22/10/2026 09:05 · Page 1 of 5');
    expect(page1).not.toMatch(/RigPoint Array Sheet 0\.1\.0|Soundvision 2026\.3\.1|not saved/);
    // One credit line under the footer of each of the four panels, below the footer text.
    const credits = (await make(sampleDoc())).items.filter((i) => i.page === 1 && i.text === CREDIT_TEXT);
    expect(credits).toHaveLength(4);
  });

  it('says only when on the cards: no app name, Soundvision version, file name or saved status, and no Soundvision project in the header', async () => {
    const doc = sampleDoc();
    const stamp = { appVersion: '0.1.0', soundvisionVersion: '2026.3.1', fileName: 'Saved show.arraysheet.json', defaultName: 'x', dirty: true, printedAt: new Date(2026, 9, 22, 9, 5) };
    const footer = printFooter(stamp);
    const cardFooter = printFooter({ ...stamp, cardFooter: true });
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer, cardFooter, checks: 0 });
    const items = await readPdfItems(bytes.slice());
    const text = (page: number) => items.filter((i) => i.page === page).map((i) => i.text).join(' ');
    const last = Math.max(...items.map((i) => i.page));
    // The four cards of page 1: when, and nothing about the app, the report version, the file or whether it is saved.
    expect(text(1)).not.toContain('Saved show.arraysheet.json');
    expect(text(1)).not.toContain('Example Arena - Example Show');
    expect(text(1)).not.toMatch(/Unsaved changes|Not saved|\(not saved\)|\(unsaved changes\)|Soundvision 2026\.3\.1|RigPoint Array Sheet 0\.1\.0/);
    expect(text(1).match(/Printed 22\/10\/2026 09:05 · Page 1 of/g)).toHaveLength(4);
    // The plot and the rigging summary keep the app name, the version, the file name and the saved status.
    expect(text(last)).toContain('RigPoint Array Sheet 0.1.0 · Soundvision 2026.3.1 · Saved show.arraysheet.json (unsaved changes)');
  });

  it('draws the DRAFT mark of a pocket panel over the shading of its carts, see-through so no figure is hidden', async () => {
    const doc = sampleDoc();
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer: FOOTER, cardFooter: CARD_FOOTER, checks: 0 });
    const pdf = await PDFDocument.load(bytes);
    const contents = pdf.getPages()[0]!.node.Contents();
    const streams = (contents instanceof PDFArray ? contents.asArray().map((r) => pdf.context.lookup(r)) : [contents]) as PDFRawStream[];
    const ops = streams.map((st) => new TextDecoder('latin1').decode(decodePDFRawStream(st).decode())).join('\n');
    // Four panels. Each fills its cart bands (#ebebeb), then sets the see-through graphics state of the mark, then draws the mark.
    const shades = [...ops.matchAll(/0\.9215\d* 0\.9215\d* 0\.9215\d* rg/g)].map((m) => m.index!);
    const marks = [...ops.matchAll(/\/GS\S* gs/g)].map((m) => m.index!);
    expect(shades.length).toBeGreaterThan(4);
    expect(marks).toHaveLength(4);
    // Every mark comes after the shading of its own panel, and the panels are drawn one after the other.
    const panelOf = (at: number) => marks.filter((m) => m < at).length;
    for (const at of shades) expect(marks.some((m) => m > at)).toBe(true);
    expect(shades.filter((at) => panelOf(at) === 0).length).toBeGreaterThan(0);
    expect(ops).toMatch(/\/GS\S* gs\nBT/);
  });

  it('draws the DRAFT mark of the rigging summary over the grey of its table headings, see-through so no figure is hidden', async () => {
    const doc = sampleDoc();
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer: FOOTER, cardFooter: CARD_FOOTER, checks: 0 });
    const pdf = await PDFDocument.load(bytes);
    const page = pdf.getPages()[pdf.getPageCount() - 1]!;
    const contents = page.node.Contents();
    const streams = (contents instanceof PDFArray ? contents.asArray().map((r) => pdf.context.lookup(r)) : [contents]) as PDFRawStream[];
    const ops = streams.map((st) => new TextDecoder('latin1').decode(decodePDFRawStream(st).decode())).join('\n');
    // Each table heading is a #e4e4e4 fill. The mark sets its see-through graphics state once, after the last of them, and then draws.
    const fills = [...ops.matchAll(/0\.8941\d* 0\.8941\d* 0\.8941\d* rg/g)].map((m) => m.index!);
    const marks = [...ops.matchAll(/\/GS\S* gs/g)].map((m) => m.index!);
    expect(fills.length).toBeGreaterThan(1);
    expect(marks).toHaveLength(1);
    for (const at of fills) expect(marks[0]).toBeGreaterThan(at);
    expect(ops.slice(marks[0]!)).toMatch(/^\/GS\S* gs\nBT/);
  });

  it('marks a draft on every panel, and only a draft', async () => {
    const draft = await make(sampleDoc());
    expect(draft.items.filter((i) => i.text === 'DRAFT').length).toBeGreaterThanOrEqual(11); // 9 panel watermarks, the plot and the rigging page
    // The plot page carries the watermark as well as the status in its header.
    const plotPage = draft.pages - 1;
    expect(draft.items.filter((i) => i.page === plotPage && i.text === 'DRAFT')).toHaveLength(2); // the header and the watermark
    const issued = sampleDoc();
    issued.status = 'issued';
    issued.revision = 'Rev B';
    const done = await make(issued);
    expect(done.items.some((i) => i.text === 'DRAFT')).toBe(false);
    expect(done.all).toContain('ISSUED REV B');
    expect(done.items.filter((i) => i.page === done.pages - 1 && i.text === 'DRAFT')).toHaveLength(0);
  });

  it('leaves the word Draft out of a card header, keeps its revision, and keeps the status of an Issued card', async () => {
    const draftDoc = sampleDoc();
    draftDoc.revision = 'Rev B';
    const draft = await make(draftDoc);
    expect(draft.items.filter((i) => i.page === 1 && i.text === 'REV B').length).toBeGreaterThan(0);
    expect(draft.items.some((i) => i.page === 1 && i.text === 'DRAFT REV B')).toBe(false);
    const issuedDoc = sampleDoc();
    issuedDoc.status = 'issued';
    issuedDoc.revision = 'Rev B';
    const done = await make(issuedDoc);
    expect(done.items.filter((i) => i.page === 1 && i.text === 'ISSUED REV B').length).toBeGreaterThan(0);
  });

  it('prints only the arrays that are chosen, and only their pickups', async () => {
    let doc = sampleDoc();
    // Leave out the left main (and the right main it stands for), a sub pair and two fills: four cards remain.
    for (const i of [0, 4, 6, 8, 9]) doc = withPrinted(doc, i, false);
    const { pages, text } = await make(doc);
    expect(pages).toBe(3); // the cards, the plot, the rigging page
    // The cards and the rigging summary follow what is chosen for printing. The plot has its own choice, so it still shows them.
    expect(text(1)).not.toContain('KARA II L Main');
    expect(text(1)).toContain('KARA II L Out');
    expect(text(1)).toContain('X12 B L');
    expect(text(2)).toContain('KARA II L Main');
    expect(text(3)).toContain('KARA II L Out');
    expect(text(3)).not.toContain('KARA II R Main');
    expect(text(3)).not.toContain('KARA II L Main');
  });

  it('says the carts of every card whatever is chosen for printing, and leaves the carts of the system off the rigging page', async () => {
    let doc = sampleDoc();
    doc.cartSizes = [...doc.cartSizes, ...['SB28', 'X8', 'X12'].map((type) => ({ type, size: 24 }))];
    for (const i of [0, 4, 6, 8, 9]) doc = withPrinted(doc, i, false);
    const { text } = await make(doc);
    expect(text(1)).toContain('2x KARA II');
    expect(text(1)).toContain('1x X12');
    expect(text(3)).not.toContain('Carts in the system');
    expect(text(3)).not.toContain('Includes mirrored arrays');
  });

  it('has the QR address and the approved small print on the last page', async () => {
    const { text } = await make(sampleDoc());
    // The address is wrapped under the code, so join the pieces before looking for it.
    expect(text(5).replace(/ /g, '')).toContain('https://arraysheet.freekieaudio.uk/');
    expect(text(5)).toContain('is provided as it is, without warranty');
    expect(text(5)).toContain('Soundvision and L-Acoustics are trademarks of their owners.');
  });

  it('lists the fixation positions of every printed array on the rigging page, and says so', async () => {
    const doc = sampleDoc('e');
    const { pages, text, items } = await make(doc);
    const last = text(pages);
    expect(items.filter((i) => i.page === pages && i.text === 'KARA II 1')).toHaveLength(4);
    expect(last).toContain('Array Fixation X (m) Y (m) Z (m)');
    expect(last).toContain('KARA II 1 Fr'); // the stack that collapses into KARA II 2 is listed with its own positions
    expect(last).toContain('KARA II 2 Fr -2.84 4.6 1');
    // The fixation rows are on the rigging page and nowhere else as a table.
    expect(text(1)).not.toContain('Array Fixation');
  });

  it('leaves the fixations of an array that is not printed off the rigging page', async () => {
    const doc = sampleDoc('e');
    const at = doc.result.report.sources.findIndex((s) => s.name === 'KARA II 2');
    const { pages, items } = await make(withPrinted(doc, at, false));
    const cells = items.filter((i) => i.page === pages).map((i) => i.text);
    expect(cells).not.toContain('KARA II 2');
    expect(cells).not.toContain('KARA II 1'); // the mirror image it stands for goes with it
    expect(cells).toContain('XZ Sym of KARA II 2'); // other stacks stay
  });

  it('has no fixation table and keeps the old line when the report states no fixations', async () => {
    const { text } = await make(sampleDoc());
    expect(text(5)).not.toContain('Fixation');
  });

  it('cuts the middle of an array name that is too long for its column, keeping its end, in both rigging tables', async () => {
    const doc = sampleDoc('e');
    const long = `${'Long name '.repeat(8)}ends here`;
    doc.result.report.sources.find((s) => s.name === 'KARA II 2')!.name = long;
    const { pages, items } = await make(doc);
    const cut = items.filter((i) => i.page === pages && i.text.includes('…') && i.text.startsWith('Long name') && i.text.endsWith('ends here'));
    expect(cut.length).toBeGreaterThanOrEqual(4);
    expect(items.some((i) => i.page === pages && i.text === long)).toBe(false);
  });

  it('adds the number of items to check to every footer', async () => {
    const { all } = await make(sampleDoc(), false, 3);
    expect(all).toContain('3 to check against the PDF');
  });

  it('copes with characters Helvetica does not have', async () => {
    const doc = sampleDoc();
    doc.job.show = 'Show Ω 日本';
    const { all, pages } = await make(doc);
    expect(pages).toBe(5);
    expect(all).toContain('Show ? ??');
  });

  /** Report A with its first array this many rows tall. That array no longer mirrors the right main, so the
   * last array is left out to keep nine on the sheet, unless the mirror is changed too. */
  function tallDoc(rows: Record<string, number>, dropLast = true): Doc {
    const doc = sampleDoc();
    const row = doc.result.report.sources[0]!.cabinets[0]!;
    for (const [name, n] of Object.entries(rows)) {
      const source = doc.result.report.sources.find((s) => s.name === name)!;
      source.cabinets = Array.from({ length: n }, (_, i) => ({ ...row, number: i + 1 }));
    }
    return dropLast ? withPrinted(doc, 9, false) : doc;
  }

  it('puts a 24-row array in a long column on the first page, ahead of the grid pages', async () => {
    const { pages, text } = await make(tallDoc({ 'KARA II L Main': 24 }));
    expect(pages).toBe(5); // one long page, two grid pages of four, the plot, then the rigging page
    expect(text(1).match(/KARA II L Main/g)).toHaveLength(1);
    expect(text(1)).not.toContain('RIGPOINT ARRAY');
    expect(text(1).match(/Created with RigPoint Array Sheet/g)).toHaveLength(1);
    expect(text(1).match(/KARA II/g)?.length).toBeGreaterThanOrEqual(24);
    expect(text(2)).toContain('KARA II R Main');
    expect(text(2).match(/Created with RigPoint Array Sheet/g)).toHaveLength(4);
  });

  it('puts two 24-row arrays side by side on one long page, each with its own header and page number', async () => {
    const { pages, text } = await make(tallDoc({ 'KARA II L Main': 24, 'KARA II R Main': 24, 'KARA II L Out': 24, 'KARA II R Out': 24 }, false));
    expect(pages).toBe(5); // two long columns on one page, then grid pages of four and three, the plot, then the rigging page
    expect(text(1)).toContain('KARA II L Main');
    expect(text(1)).toContain('KARA II L Out');
    expect(text(1).match(/Created with RigPoint Array Sheet/g)).toHaveLength(2);
    expect(text(1).match(/Page 1 of 5/g)).toHaveLength(2);
    expect(text(2).match(/Created with RigPoint Array Sheet/g)).toHaveLength(4);
  });

  it('marks a long page with a DRAFT word per column and a dashed centre line, and a grid page with the dashed cross', async () => {
    const { bytes, items, pages } = await make(tallDoc({ 'KARA II L Main': 24, 'KARA II R Main': 24, 'KARA II L Out': 24, 'KARA II R Out': 24 }, false));
    // The header of each column also says DRAFT, at the top of the page; the watermark sits lower, mid-column.
    expect(items.filter((i) => i.page === 1 && i.text === 'DRAFT' && i.y < 700)).toHaveLength(2);
    const marks = await foldMarks(bytes);
    expect(marks).toHaveLength(pages);
    expect(marks[0]).toEqual({ ticks: 0, dashed: 1 }); // the vertical centre line only, no horizontal fold
    expect(marks[1]).toEqual({ ticks: 0, dashed: 2 });
    expect(marks[2]).toEqual({ ticks: 0, dashed: 2 });
    expect(marks[pages - 1]).toEqual({ ticks: 0, dashed: 0 }); // the rigging page has no fold marks
    expect(marks[pages - 2]).toEqual({ ticks: 0, dashed: 0 }); // nor has the plot
  });

  it('puts a 48-row array in a long column too, so the page count is the same', async () => {
    const { pages, text } = await make(tallDoc({ 'KARA II L Main': 48 }));
    expect(pages).toBe(5);
    expect(text(1).match(/KARA II/g)?.length).toBeGreaterThanOrEqual(48);
  });

  it('with the mirrored arrays shown, prints all eighteen', async () => {
    const { pages, all } = await make(sampleDoc(), true);
    expect(pages).toBe(7); // 18 = 4 + 4 + 4 + 4 + 2, then the plot, then rigging
    expect(all).toContain('KARA II R Main');
  });
});

describe('renderPdf with fixations (report E)', () => {
  it('writes the fixations of each of the eight stacked fills into the PDF', async () => {
    const { all } = await make(sampleDoc('e'), true);
    expect(all.match(/Fixations/g)).toHaveLength(8);
    expect(all).toContain('X (m) Y (m) Z (m)');
    expect(all).toContain('-2.84');
    expect(all).toContain('3.9');
  });
});

describe('the plot page of the PDF', () => {
  it('carries the DRAFT mark as one of the plot\'s own steps, turned with the page and centred on the plot, and only for a Draft', async () => {
    const draft = await make(sampleDoc());
    const plotPage = draft.items.find((i) => i.text === 'Rigging plot')!.page;
    const marks = draft.items.filter((i) => i.page === plotPage && i.text === 'DRAFT');
    expect(marks).toHaveLength(2); // the status at the head, and the mark
    // The mark's start, then half its width along its direction and half a capital's height up, is the centre of the plot: 142 mm across and 99 mm down the landscape page, 6 mm in from the paper.
    const mark = marks.reduce((a, b) => (a.y < b.y ? a : b));
    const angle = (125 * Math.PI) / 180;
    const width = (130 * (722 + 722 + 722 + 611 + 611)) / 1000;
    const cap = 130 * 0.72;
    const cx = mark.x + (width / 2) * Math.cos(angle) - (cap / 2) * Math.sin(angle);
    const cy = mark.y + (width / 2) * Math.sin(angle) + (cap / 2) * Math.cos(angle);
    expect(Math.abs(cx - (99 + 6) * PT_PER_MM)).toBeLessThan(3);
    expect(Math.abs(cy - (142 + 6) * PT_PER_MM)).toBeLessThan(3);
    const issued = sampleDoc();
    issued.status = 'issued';
    const done = await make(issued);
    expect(done.items.some((i) => i.text === 'DRAFT')).toBe(false);
  });

  it('prints the status line of an Issued sheet on the summary only, and none for a Draft', async () => {
    const issued = sampleDoc();
    issued.status = 'issued';
    const done = await make(issued);
    expect(done.all.match(/This is an admin note that the design is good to build/g)?.length).toBe(1);
    expect((await make(sampleDoc())).all).not.toContain('admin note');
  });
});
