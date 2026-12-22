import { PDFDocument, StandardFonts } from 'pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc, withExtra } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { canvasMeasurePt, estimateWidth, type DrawOp } from './array-image';
import { cardContent, KEY_GAP_ABOVE_MM, KEY_GAP_BETWEEN_MM, KEY_LEADING } from './card-content';
import { CELL_H_MM, FULL_H_MM, LONG_H_MM, MIN_FULL_SCALE, PX_PER_MM, fitScale, planPages } from './layout';
import { OVER_RATING_COLOUR, PT_PER_MM, RIGGING_CELL_PAD_PT, RIGGING_FIXATION_WIDTHS_MM, RIGGING_PICKUP_ARRAY_COLUMN, RIGGING_PICKUP_COLUMNS, RIGGING_PICKUP_WIDTHS_MM, clipRiggingCell, layoutPocketCard, layoutRiggingPage, ptToPx, riggingFootnotes, riggingHeadLines, riggingNotes, riggingSubtitle } from './pdf-layout';
import { qrMatrix } from './qr';
import { OVER_RATING_SIGN, riggingFixations, riggingRows } from '../engine/sheet';
import { ratingFlags, ratingLookup } from '../engine/markers';
import { STATUS_LINE, noArrayWeightSentence, smallPrintFor, unreadableRatingSentence } from './small-print';

const ctx = { show: 'Main stage', venue: 'Grand Hall', status: 'draft' as const, revision: 'Rev B', zAxisZero: 'Arena floor' };
const docA = newDoc(parseFixture('a'), 'a.pdf');
const docB = newDoc(parseFixture('b'), 'b.pdf');
const docD = newDoc(parseFixture('d'), 'd.pdf');
const docE = newDoc(parseFixture('e'), 'e.pdf');
const content = (doc: typeof docA, name: string, mirrors = true) =>
  cardContent(sheetModel(doc, mirrors).entries.find((e) => e.column.name === name)!, ctx);
const texts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
const pxHeight = (pt: number) => (pt / PT_PER_MM) * PX_PER_MM;

describe('the facts of a pocket card', () => {
  const textOps = (laid: ReturnType<typeof layoutPocketCard>) => laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text');
  const laid = layoutPocketCard(content(docA, 'KARA II L Main'), estimateWidth);
  const W = 93 * PT_PER_MM;
  const half = (W - 4 * PT_PER_MM) / 2;

  it('stand in two halves 4 mm apart with the long rows full width under them', () => {
    const at = (label: string) => textOps(laid).find((o) => o.text === label && o.size === 7 && !o.bold)!;
    // Array weight, Front motor load: left. Top height to Azimuth: right. Frame/Bar Hole and Carts: full width.
    expect(at('Array weight').x).toBe(0);
    expect(at('Front motor load').x).toBe(0);
    expect(at('Top height').x).toBeCloseTo(half + 4 * PT_PER_MM, 6);
    expect(at('Azimuth').x).toBeCloseTo(half + 4 * PT_PER_MM, 6);
    expect(at('Array weight').y).toBe(at('Top height').y);
    expect(at('Frame/Bar Hole').x).toBe(0);
    expect(at('Frame/Bar Hole').y).toBeGreaterThan(at('Azimuth').y);
    const rules = laid.ops.filter((o): o is Extract<DrawOp, { op: 'line' }> => o.op === 'line' && o.color === '#bbbbbb');
    expect(rules.filter((r) => r.x2 - r.x1 > W - 1)).toHaveLength(2);
    expect(rules.filter((r) => Math.abs(r.x2 - r.x1 - half) < 1e-6)).toHaveLength(6);
  });

  it('put the label and the value of a half inside it', () => {
    for (const o of textOps(laid).filter((t) => t.size === 7 && ['Array weight', 'Front motor load', 'Top height', 'Bottom height', 'Top site', 'Azimuth'].includes(t.text))) {
      const left = o.x;
      expect(left + estimateWidth(o.text, 7, false)).toBeLessThanOrEqual(left < half ? half : W);
    }
  });

  it('cost a table row for each full width row', () => {
    const base = content(docA, 'KARA II L Main');
    const shorter = { ...base, facts: base.facts.filter(([l]) => l !== 'Carts') };
    expect(pxHeight(layoutPocketCard(base, estimateWidth).height - layoutPocketCard(shorter, estimateWidth).height)).toBeCloseTo(14.0625, 3);
  });

  it('put the capitals and figures of every row in the middle of the row', () => {
    const capMiddle = (o: Extract<DrawOp, { op: 'text' }>) => o.y + (0.8 - 0.718 / 2) * o.size;
    const rules = laid.ops.filter((o): o is Extract<DrawOp, { op: 'line' }> => o.op === 'line' && o.color === '#bbbbbb');
    const labels = textOps(laid).filter((o) => o.size === 7 && !o.bold && o.align === 'left' && ['Array weight', 'Front motor load', 'Top height', 'Bottom height', 'Top site', 'Azimuth', 'Frame/Bar Hole', 'Carts'].includes(o.text));
    expect(labels).toHaveLength(8);
    for (const o of labels) {
      const below = Math.min(...rules.filter((r) => Math.abs(r.x1 - o.x) < 1e-6 && r.y1 > capMiddle(o)).map((r) => r.y1));
      // A row is 10.546875 pt from its rule above to its rule below, the first from the top of the block.
      expect(capMiddle(o) - (below - 10.546875 / 2), o.text).toBeCloseTo(0, 6);
    }
  });
});

describe('layoutPocketCard', () => {
  it('has a line of its own that a newer revision replaced the sheet, only when it did', () => {
    const entry = sheetModel(docA, false).entries.find((e) => e.column.name === 'KARA II L Main')!;
    const line = 'This revision was replaced by a newer one.';
    expect(texts(layoutPocketCard(cardContent(entry, { ...ctx, zAxisZero: '', replaced: true }), estimateWidth).ops)).toContain(line);
    expect(texts(layoutPocketCard(cardContent(entry, { ...ctx, zAxisZero: '' }), estimateWidth).ops)).not.toContain(line);
  });

  it('has the title, every fact and every enclosure row', () => {
    const c = content(docA, 'KARA II L Main', false); // the card that also stands for the right-hand main
    const laid = layoutPocketCard(c, estimateWidth);
    const t = texts(laid.ops);
    expect(t).toContain('KARA II L Main');
    for (const [label, value] of c.facts) {
      expect(t).toContain(label);
      expect(t).toContain(value);
    }
    expect(t.filter((x) => x === 'KARA II')).toHaveLength(15);
    expect(t.join(' ')).not.toContain('mirrored');
    expect(t).toContain('90 On');
  });

  it('is as wide as an A6 panel less its padding', () => {
    expect(layoutPocketCard(content(docA, 'X8 2'), estimateWidth).width).toBeCloseTo(93 * PT_PER_MM, 5);
  });

  it('boxes each Soundvision warning, with the severity in bold', () => {
    const laid = layoutPocketCard(content(docA, 'SB28 L Front'), estimateWidth);
    expect(laid.ops.filter((o) => o.op === 'rect' && o.stroke === '#000' && Math.abs(o.lineWidth - 0.4 * PT_PER_MM) < 1e-9)).toHaveLength(2);
    const bold = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.bold).map((o) => o.text);
    expect(bold).toContain('WARNING');
    expect(bold).toContain('CAUTION');
  });

  it('keeps everything inside the card width and its height', () => {
    for (const [doc, name] of [[docA, 'KARA II L Main'], [docB, 'FL KARA II L'], [docB, 'GS KARA II L'], [docA, 'SB28 L Front'], [docD, 'SB28 L']] as const) {
      const laid = layoutPocketCard(content(doc, name), estimateWidth);
      for (const o of laid.ops) {
        if (o.op === 'text') {
          const w = estimateWidth(o.text, o.size, o.bold);
          const left = o.align === 'left' ? o.x : o.align === 'right' ? o.x - w : o.x - w / 2;
          expect(left, o.text).toBeGreaterThanOrEqual(-0.01);
          expect(left + w, o.text).toBeLessThanOrEqual(laid.width + 0.01);
          expect(o.y, o.text).toBeLessThanOrEqual(laid.height);
        } else if (o.op === 'rect') {
          expect(o.x + o.w).toBeLessThanOrEqual(laid.width + 0.01);
          expect(o.y + o.h).toBeLessThanOrEqual(laid.height + 0.01);
        }
      }
    }
  });

  it('gets taller with each row, by the same amount', () => {
    const base = content(docA, 'KARA II L Main');
    const heightOf = (n: number) => layoutPocketCard({ ...base, rows: Array.from({ length: n }, (_, i) => base.rows[i % base.rows.length]!) }, estimateWidth).height;
    const step = heightOf(13) - heightOf(12);
    expect(step).toBeGreaterThan(5);
    expect(pxHeight(step)).toBeCloseTo(14.0625, 3); // a table row measures this in the print stylesheet (e2e/print.spec.ts checks it), so the PDF breaks at the same height
    expect(heightOf(24) - heightOf(12)).toBeCloseTo(12 * step, 5);
  });

  it('puts the capitals and figures of every table cell in the middle of its row, the fixations included', () => {
    // Text is placed by its top edge and drawn with its baseline 0.8 em below, and a Helvetica capital is 0.718 em high.
    const capMiddle = (o: Extract<DrawOp, { op: 'text' }>) => o.y + (0.8 - 0.718 / 2) * o.size;
    for (const [doc, name] of [[docA, 'KARA II L Main'], [docE, 'KARA II 2']] as const) {
      const laid = layoutPocketCard(content(doc, name), estimateWidth);
      const rules = laid.ops.filter((o): o is Extract<DrawOp, { op: 'line' }> => o.op === 'line' && o.y1 === o.y2 && o.color === '#777777').map((o) => o.y1);
      const cells = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.size === 7 && ['KARA II', '1', 'Fr'].includes(o.text));
      expect(cells.length).toBeGreaterThan(3);
      for (const o of cells) {
        const above = Math.max(...rules.filter((y) => y <= capMiddle(o)));
        const below = Math.min(...rules.filter((y) => y > capMiddle(o)));
        expect(capMiddle(o) - (above + below) / 2, `${name} ${o.text}`).toBeCloseTo(0, 6);
      }
    }
  });

  it('fits a pocket panel at full size with 17 rows, and a long column at full size with 24 and 48', () => {
    const base = content(docA, 'KARA II L Main');
    const withRows = (n: number) => ({ ...base, rows: Array.from({ length: n }, (_, i) => base.rows[i % base.rows.length]!) });
    const height = (n: number) => pxHeight(layoutPocketCard(withRows(n), estimateWidth).height);
    expect(fitScale(height(12), CELL_H_MM, MIN_FULL_SCALE)).toEqual({ scale: 1, overflow: false });
    expect(fitScale(height(17), CELL_H_MM, MIN_FULL_SCALE)).toEqual({ scale: 1, overflow: false });
    expect(height(24)).toBeGreaterThan(CELL_H_MM * PX_PER_MM);
    expect(fitScale(height(24), LONG_H_MM, MIN_FULL_SCALE)).toEqual({ scale: 1, overflow: false });
    expect(fitScale(height(48), LONG_H_MM, MIN_FULL_SCALE)).toEqual({ scale: 1, overflow: false });
  });

  it('is the same every time', () => {
    const c = content(docB, 'FL KARA II L');
    expect(layoutPocketCard(c, estimateWidth)).toEqual(layoutPocketCard(c, estimateWidth));
  });
});

describe('layoutRiggingPage', () => {
  const input = (rows = riggingRows(docB.result.report.sources), fixations = riggingFixations(docB.result.report.sources)) => ({
    rows,
    fixations,
    subtitle: 'Main stage · Venue: Grand Hall',
    notes: '',
    qr: qrMatrix('https://example.com/'),
    qrUrl: 'https://example.com/',
  });

  it('wraps a long line under the heading, so the approval and the Soundvision Z zero stay on the page', () => {
    const subtitle = `Issued Rev B · Approved by ${'N'.repeat(60)}, 23/10/2026 · Main stage · Venue: Grand Hall · Soundvision Z zero: Arena floor, stage deck level`;
    const one = layoutRiggingPage(input(), estimateWidth);
    const laid = layoutRiggingPage({ ...input(), subtitle }, estimateWidth);
    const lines = texts(laid.ops).filter((t) => subtitle.includes(t) && t.length > 20);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(subtitle);
    expect(laid.height).toBeGreaterThan(one.height);
  });

  it('lists every pickup with its position and load', () => {
    const t = texts(layoutRiggingPage(input(), estimateWidth).ops);
    expect(t).toContain('Rigging summary');
    expect(t).toContain('Main stage · Venue: Grand Hall');
    expect(t).toContain('FL KARA II L');
    expect(t).toContain('182.7');
    expect(t).toContain('52.7');
    expect(t).toContain('Front');
    expect(t).toContain('Rear');
  });

  it('keeps Array and Pickup left aligned and centres every other column, in the middle of its column, header included', () => {
    const laid = layoutRiggingPage(input(), estimateWidth);
    const textOps = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text');
    const at = (t: string) => textOps.filter((o) => o.text === t);
    // The first two columns are left aligned, so the same names are never centred or right aligned.
    for (const o of [...at('Array'), ...at('Pickup'), ...at('FL KARA II L'), ...at('Front')]) expect(o.align).toBe('left');
    // The numeric headers and values are centred, and nothing on the page is right aligned except a pocket-card fact (none here).
    for (const t of ['X (m)', 'Y (m)', 'Z (m)', '182.7']) {
      const found = at(t);
      expect(found.length).toBeGreaterThan(0);
      for (const o of found) expect(o.align).toBe('center');
    }
    expect(textOps.filter((o) => o.align === 'right')).toEqual([]);
    // A centred value sits in the middle of its column: between the column's two lines.
    const cell = at('182.7')[0]!;
    const lines = laid.ops.filter((o): o is Extract<DrawOp, { op: 'line' }> => o.op === 'line' && o.x1 === o.x2 && cell.y >= o.y1 - 0.01 && cell.y <= o.y2 + 0.01).map((o) => o.x1).sort((p, q) => p - q);
    const left = [...lines].reverse().find((x) => x < cell.x)!;
    const right = lines.find((x) => x > cell.x)!;
    expect(cell.x).toBeCloseTo((left + right) / 2, 1);
  });

  it('draws the QR code as squares, one run at a time, in a 30 mm box in the middle at the bottom, under the small print', () => {
    const laid = layoutRiggingPage(input(), estimateWidth);
    const squares = laid.ops.filter((o) => o.op === 'rect' && o.fill === '#000000');
    expect(squares.length).toBeGreaterThan(50);
    const side = 30 * PT_PER_MM;
    const smallPrint = laid.ops.filter((o) => o.op === 'text' && o.text.startsWith('RigPoint Array is provided'));
    expect(smallPrint).toHaveLength(1);
    const left = (laid.width - side) / 2;
    const top = Math.min(...squares.map((s) => (s.op === 'rect' ? s.y : Infinity)));
    for (const s of squares) {
      if (s.op !== 'rect') continue;
      expect(s.x).toBeGreaterThanOrEqual(left - 0.01);
      expect(s.x + s.w).toBeLessThanOrEqual(left + side + 0.01);
      expect(s.y + s.h).toBeLessThanOrEqual(top + side + 0.01);
    }
    // Centred, below the small print, with the caption under it and nothing after the caption.
    const xs = squares.flatMap((s) => (s.op === 'rect' ? [s.x, s.x + s.w] : []));
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(laid.width / 2, 0);
    expect(top).toBeGreaterThan((smallPrint[0] as { y: number }).y);
    const caption = laid.ops.filter((o) => o.op === 'text' && o.text === 'RigPoint Array Sheet');
    expect(caption).toHaveLength(1);
    expect((caption[0] as { y: number }).y).toBeGreaterThan(Math.max(...squares.map((q) => (q.op === 'rect' ? q.y + q.h : 0))));
    expect((caption[0] as { x: number }).x).toBeCloseTo(laid.width / 2, 0);
    expect(laid.height).toBeGreaterThan((caption[0] as { y: number }).y);
  });

  it('carries the approved small print, word for word', () => {
    const t = texts(layoutRiggingPage(input(), estimateWidth).ops).join(' ');
    for (const p of smallPrintFor(false)) {
      const words = p.text.split(' ');
      // Wrapped lines are joined with spaces, so the first and last words are enough to show it is there.
      expect(t).toContain(words[0]);
      expect(t).toContain(words.slice(-3).join(' '));
    }
  });

  it('says so when no array has a pickup', () => {
    const t = texts(layoutRiggingPage(input([]), estimateWidth).ops);
    expect(t).toContain('No flown array in this report has a pickup position.');
  });

  describe('with fixations, report E', () => {
    const sources = docE.result.report.sources;
    const withFixations = () => input(riggingRows(sources), riggingFixations(sources));

    it('lists every fixation under the pickups, with the line that covers both', () => {
      const t = texts(layoutRiggingPage(withFixations(), estimateWidth).ops);
      expect(t).toContain('Fixation');
      expect(t.filter((x) => x === 'Fr').length).toBe(riggingFixations(sources).filter((f) => f.name === 'Fr').length);
      expect(t).toContain('-2.84');
    });

    it('shows no fixation table when there are none', () => {
      const t = texts(layoutRiggingPage(input(riggingRows(docB.result.report.sources), []), estimateWidth).ops);
      expect(t).not.toContain('Fixation');
    });

    it('fits one A4 page with all 12 pickups and 32 fixations, shrunk only to 0.892 (it was 0.883 before the sentences about a dash, the standing of a flag and the default rating came off the page; the datum sentence of the X, Y and Z footnote, the longer What it shows paragraph of the small print, the QR code and the Rigging Points heading cost the rest; fixation rows are at a pocket card\'s 10.5 pt)', () => {
      const laid = layoutRiggingPage(withFixations(), estimateWidth);
      const fit = fitScale(pxHeight(laid.height), FULL_H_MM, MIN_FULL_SCALE);
      expect(fit.overflow).toBe(false);
      expect(fit.scale).toBe(0.892);
    });

    it('sets every rigging table in 7 pt text', () => {
      const ops = layoutRiggingPage(withFixations(), estimateWidth).ops;
      const sizeOf = (s: string) => ops.flatMap((o) => (o.op === 'text' && o.text === s ? [o.size] : []))[0];
      expect(sizeOf('Fixation')).toBe(7);
      expect(sizeOf('Pickup')).toBe(7);
    });

    it('keeps a long array name inside its own column, with the 3 pt inset, in both tables', () => {
      const long = 'W'.repeat(80);
      const rows = riggingRows(docB.result.report.sources).map((r) => ({ ...r, source: long }));
      const fixations = riggingFixations(sources).map((f) => ({ ...f, source: long, name: long }));
      const laid = layoutRiggingPage(input(rows, fixations), estimateWidth);
      const names = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.text.startsWith('WW'));
      expect(names.length).toBe(rows.length + 2 * fixations.length);
      const limit = (mmWidth: number) => mmWidth * PT_PER_MM - 3;
      // Pickup array names come first in the ops, then each fixation row's array and fixation name.
      names.forEach((o, i) => {
        const column = i < rows.length ? RIGGING_PICKUP_WIDTHS_MM[RIGGING_PICKUP_ARRAY_COLUMN]! : RIGGING_FIXATION_WIDTHS_MM[(i - rows.length) % 2]!;
        expect(o.text).toContain('…');
        expect(o.text.endsWith('W')).toBe(true);
        expect(estimateWidth(o.text, o.size, o.bold)).toBeLessThanOrEqual(limit(column));
      });
    });

    it('fits every array name of report E in the Fixations Array column without clipping', () => {
      const t = texts(layoutRiggingPage(withFixations(), estimateWidth).ops);
      for (const f of riggingFixations(sources)) expect(t).toContain(f.source);
    });
  });

  describe('clipRiggingCell', () => {
    it('cuts the middle and keeps the end of a name', () => {
      const name = 'YZ Sym of XZ Sym of Copy of KARA II 2';
      const clipped = clipRiggingCell(name, 40, false, estimateWidth, 7);
      expect(clipped.startsWith('YZ Sym')).toBe(true);
      expect(clipped.endsWith('KARA II 2')).toBe(true);
      expect(clipped).toContain('…');
      expect(estimateWidth(clipped, 7, false)).toBeLessThanOrEqual(40 * PT_PER_MM - RIGGING_CELL_PAD_PT);
    });

    it('leaves a name that fits alone', () => {
      expect(clipRiggingCell('KARA II 2', 80, false, estimateWidth, 7)).toBe('KARA II 2');
    });
  });

  describe('riggingSubtitle', () => {
    it('joins show, venue and Soundvision Z zero, trimmed, leaving out what is empty', () => {
      expect(riggingSubtitle({ show: ' Main stage ', venue: 'Grand Hall', zAxisZero: 'Stage floor' })).toBe('Main stage · Venue: Grand Hall · Soundvision Z zero: Stage floor');
      expect(riggingSubtitle({ show: 'Main stage', venue: ' ', zAxisZero: '' })).toBe('Main stage · Venue not typed');
    });

    it('puts the show date, UK style, after the venue, and leaves it out when there is none', () => {
      expect(riggingSubtitle({ show: 'Main stage', venue: 'Grand Hall', zAxisZero: 'Stage floor', showDate: '2026-10-23' })).toBe('Main stage · Venue: Grand Hall · 23/10/2026 · Soundvision Z zero: Stage floor');
      expect(riggingSubtitle({ show: 'Main stage', venue: 'Grand Hall', zAxisZero: '', showDate: '' })).toBe('Main stage · Venue: Grand Hall');
      expect(riggingSubtitle({ show: 'Main stage', venue: '', zAxisZero: '' })).toBe('Main stage · Venue not typed');
    });
  });

  describe('riggingHeadLines', () => {
    const job = { show: ' Main stage ', venue: 'Grand Hall', zAxisZero: 'Arena Floor', engineer: 'Sam', company: 'Acme Audio', showDate: '2026-10-23' };

    it('puts the status, show, venue and show date on the first row, the Soundvision Z zero alone on the second, and the engineer and company on the third', () => {
      expect(riggingHeadLines(job, 'Draft Rev B')).toEqual([
        'Draft Rev B · Main stage · Venue: Grand Hall · 23/10/2026',
        'Soundvision Z zero: Arena Floor',
        'System engineer: Sam · Acme Audio',
      ]);
    });

    it('leaves out what is not typed, keeps the company alone without the engineer label, and prints no third row when neither is typed', () => {
      expect(riggingHeadLines({ ...job, zAxisZero: ' ', company: '' }, '')).toEqual(['Main stage · Venue: Grand Hall · 23/10/2026', 'System engineer: Sam']);
      expect(riggingHeadLines({ ...job, engineer: '' })[2]).toBe('Acme Audio');
      expect(riggingHeadLines({ ...job, engineer: ' ', company: ' ', showDate: '' })).toEqual(['Main stage · Venue: Grand Hall', 'Soundvision Z zero: Arena Floor']);
      expect(riggingHeadLines({ show: '', venue: '', zAxisZero: '', engineer: '', company: '' })).toEqual(['Venue not typed']);
    });

    it('is drawn as three rows in the PDF, each at 8 pt, one under the other, and a long one still wraps', () => {
      const lines = riggingHeadLines(job, 'Draft Rev B');
      const laid = layoutRiggingPage({ rows: [], fixations: [], subtitle: lines[0]!, subtitleMore: lines.slice(1), notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth);
      const ops = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && lines.includes(o.text));
      expect(ops.map((o) => o.text)).toEqual(lines);
      expect(ops.every((o) => o.size === 8)).toBe(true);
      expect(ops[1]!.y - ops[0]!.y).toBeCloseTo(10, 5);
      expect(ops[2]!.y - ops[1]!.y).toBeCloseTo(10, 5);
      const one = layoutRiggingPage({ rows: [], fixations: [], subtitle: lines[0]!, notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth);
      expect(laid.height - one.height).toBeCloseTo(20, 5);
    });
  });

  describe('riggingNotes', () => {
    it('keeps line breaks, drops trailing space, and is blank when there is nothing to print', () => {
      expect(riggingNotes({ notes: 'Load in at 08:00.\nCall Sam first.\n\n' })).toBe('Load in at 08:00.\nCall Sam first.');
      expect(riggingNotes({ notes: ' \n ' })).toBe('');
      expect(riggingNotes({ notes: '' })).toBe('');
    });
  });

  describe('show notes on the rigging page', () => {
    const ops = (notes: string) => layoutRiggingPage({ ...input(), notes }, estimateWidth).ops;
    const y = (all: DrawOp[], text: string) => (all.find((o) => o.op === 'text' && o.text === text) as { y: number }).y;

    it('prints a small bold Notes heading and the text, one line per line break, after the tables and above the small print', () => {
      const all = ops('Load in at 08:00.\nCall Sam first.');
      const heading = all.filter((o) => o.op === 'text' && o.text === 'Notes');
      expect(heading).toHaveLength(1);
      expect(heading[0]).toMatchObject({ bold: true, size: 7 });
      expect(texts(all)).toContain('Load in at 08:00.');
      expect(texts(all)).toContain('Call Sam first.');
      expect(texts(all)).not.toContain('Notes:');
      expect(y(all, 'Call Sam first.')).toBeGreaterThan(y(all, 'Load in at 08:00.'));
      expect(y(all, 'Notes')).toBeGreaterThan(y(all, 'Array'));
      const footnotes = riggingFootnotes(false);
      const smallPrintTop = Math.min(...all.filter((o) => o.op === 'text' && o.size === 6.5 && !footnotes.some((f) => f.includes(o.text))).map((o) => (o as { y: number }).y));
      expect(y(all, 'Call Sam first.')).toBeLessThan(smallPrintTop);
    });

    it('keeps a blank line blank and wraps a long note inside the page width, even a word with no spaces', () => {
      const blank = ops('One.\n\nThree.');
      expect(y(blank, 'Three.') - y(blank, 'One.')).toBeCloseTo(2 * 8 * 1.3, 5);
      const laid = layoutRiggingPage({ ...input(), notes: `${'word '.repeat(120)}${'x'.repeat(80)}`.slice(0, 500) }, estimateWidth);
      for (const o of laid.ops) {
        if (o.op === 'text' && o.size === 8 && o.text.startsWith('word')) expect(estimateWidth(o.text, 8, false)).toBeLessThanOrEqual(laid.width + 0.5);
      }
      expect(laid.ops.filter((o) => o.op === 'text' && o.size === 8 && o.text.startsWith('word')).length).toBeGreaterThan(2);
    });

    it('leaves the page exactly as it was when there are no notes', () => {
      const none = layoutRiggingPage(input(), estimateWidth);
      expect(layoutRiggingPage({ ...input(), notes: '' }, estimateWidth)).toEqual(none);
      expect(texts(none.ops)).not.toContain('Notes');
    });

    it('makes the page taller by the lines the note takes', () => {
      const one = layoutRiggingPage({ ...input(), notes: 'One line.' }, estimateWidth).height;
      const three = layoutRiggingPage({ ...input(), notes: 'One.\nTwo.\nThree.' }, estimateWidth).height;
      expect(three).toBeGreaterThan(one);
      expect(one).toBeGreaterThan(layoutRiggingPage(input(), estimateWidth).height);
    });
  });

  it('lists only the rows it is given', () => {
    const rows = riggingRows(docB.result.report.sources, new Set([0]));
    const t = texts(layoutRiggingPage(input(rows), estimateWidth).ops);
    expect(t).toContain('FL KARA II L');
    expect(t).not.toContain('FL KARA II R');
  });
});

describe('a ground stack laid out in columns', () => {
  it('labels each row with its column, so the repeated #1 can be told apart', () => {
    const card = content(docD, 'SB28 L');
    expect(card.columns).toEqual(['Col #', 'Type', 'Feeder', 'Way']);
    expect(card.rows).toEqual([
      ['C1 #1', 'SB28', '', ''],
      ['C2 #1', 'SB28', '', ''],
    ]);
  });

  it('keeps the plain # heading for arrays without columns', () => {
    expect(content(docD, '12 KARA II L').columns[0]).toBe('#');
    expect(content(docB, 'GS KARA II L').rows[0]?.[0]).toBe('6');
  });
});

describe('which panel a typical mirrored main goes in', () => {
  /** Fixture A with this many rows on both mains, so the pair is still found to be mirrored. */
  const docWithMainRows = (n: number) => {
    const result = parseFixture('a');
    for (const s of result.report.sources) {
      if (s.name === 'KARA II L Main' || s.name === 'KARA II R Main') s.cabinets = Array.from({ length: n }, (_, i) => s.cabinets[i % s.cabinets.length]!);
    }
    return newDoc(result, 'a.pdf');
  };
  /** A build level offset of 0.5 m typed for the main: the card gains the offset row and the line that names the Soundvision Z zero. */
  const withOffset = (doc: typeof docA): typeof docA => ({ ...doc, offsets: { ...doc.offsets, [doc.result.report.sources.findIndex((s) => s.name === 'KARA II L Main')]: '0.5' } });
  const kindOf = (doc: typeof docA, offset = false) => {
    const c = content(offset ? withOffset(doc) : doc, 'KARA II L Main', false);
    expect(c).not.toHaveProperty('mirrorNote');
    expect(c.facts.map((f) => f[0])).toContain('Front motor load');
    return planPages([{ item: 0, heightPx: ptToPx(layoutPocketCard(c, estimateWidth).height) }])[0]?.kind;
  };

  // The printed card has no mirror line, no subtitle and no line about stars, the facts stand two halves to a row, the header is 14 mm
  // for the identity in three rows, and the notes under the table are spaced out, so a panel holds 18 rows. The Panflex line of the key is
  // in this count, as the sample has On and Off.
  it('keeps 15 rows (the real sample) and 18 rows, with the motor fact and the carts row, in a pocket panel', () => {
    expect(kindOf(docA)).toBe('grid');
    expect(kindOf(docWithMainRows(18))).toBe('grid');
  });

  it('puts 19 rows, and so 20, in a long column', () => {
    expect(kindOf(docWithMainRows(19))).toBe('long');
    expect(kindOf(docWithMainRows(20))).toBe('long');
  });

  it('gains the row of the carts line when no model of the array has a size, so 19 rows fit a pocket panel and 20 do not, or 18 and 19 with a build level offset', () => {
    const unsized = (n: number) => ({ ...docWithMainRows(n), cartSizes: [] });
    expect(kindOf(unsized(18))).toBe('grid');
    expect(kindOf(unsized(19))).toBe('grid');
    expect(kindOf(unsized(20))).toBe('long');
    expect(kindOf(unsized(18), true)).toBe('grid');
    expect(kindOf(unsized(19), true)).toBe('long');
  });

  it('does not charge a typed weight a row: the card says the report weight only, and has no mirror line to wrap', () => {
    const typed = (n: number, offset: boolean) => {
      const doc = docWithMainRows(n);
      const i = doc.result.report.sources.findIndex((s) => s.name === 'KARA II L Main');
      const c = content(withExtra(offset ? withOffset(doc) : doc, i, 'front', '10'), 'KARA II L Main', false);
      expect(c).not.toHaveProperty('mirrorNote');
      expect(c.facts[0]?.[1]).not.toContain('additional');
      return planPages([{ item: 0, heightPx: ptToPx(layoutPocketCard(c, estimateWidth).height) }])[0]?.kind;
    };
    expect(typed(18, false)).toBe('grid');
    expect(typed(19, false)).toBe('long');
    expect(typed(17, true)).toBe('grid');
    expect(typed(18, true)).toBe('long');
  });

  it('gives the Soundvision Z zero a line of the card only when a build level offset is in use, which the panel has room for up to 17 rows', () => {
    expect(content(docA, 'KARA II L Main').zAxisZero).toBeNull();
    expect(content(withOffset(docA), 'KARA II L Main').zAxisZero).toBe('Soundvision Z zero: Arena floor');
    expect(kindOf(docWithMainRows(17), true)).toBe('grid');
    expect(kindOf(docWithMainRows(18), true)).toBe('long');
  });
});

describe('the notes under the table of a pocket card', () => {
  const laid = layoutPocketCard(content(docA, 'KARA II L Main'), estimateWidth);
  const notes = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.size === 6.5 && /^(Heights are|Panflex:)/.test(o.text));

  it('stand 1.5 lines apart, with 1 mm more between the Heights line and the Panflex line', () => {
    expect(notes.map((o) => o.text.slice(0, 7))).toEqual(['Heights', 'Panflex']);
    const heights = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.size === 6.5 && o.y >= notes[0]!.y && o.y < notes[1]!.y);
    const lineH = 6.5 * KEY_LEADING;
    expect(notes[1]!.y - notes[0]!.y).toBeCloseTo(heights.length * lineH + KEY_GAP_BETWEEN_MM * PT_PER_MM, 6);
    expect(KEY_LEADING).toBe(1.5);
  });

  it('start 2.5 mm under the last row of the table', () => {
    const rule = laid.ops.filter((o): o is Extract<DrawOp, { op: 'line' }> => o.op === 'line' && o.y1 < notes[0]!.y).map((o) => o.y1);
    expect(notes[0]!.y - Math.max(...rule)).toBeCloseTo(KEY_GAP_ABOVE_MM * PT_PER_MM, 6);
    expect(KEY_GAP_ABOVE_MM).toBe(2.5);
  });

  it('end the card, so its height is the last note plus its lines', () => {
    expect(laid.height).toBeCloseTo(notes[1]!.y + 6.5 * KEY_LEADING, 6);
  });
});

describe('a long fact value', () => {
  const base = content(docA, 'KARA II L Main');
  const withFrame = (value: string) => ({ ...base, facts: base.facts.map(([l, v]): [string, string] => (l === 'Frame/Bar Hole' ? [l, value] : [l, v])) });
  const long = 'Bumper with a very long name that cannot possibly fit beside its label on one line';
  const text = (laid: ReturnType<typeof layoutPocketCard>) => laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text');

  it('wraps in the space the label leaves, one row line taller for each extra line, and never over the label', () => {
    const short = layoutPocketCard(withFrame('Bumper'), estimateWidth);
    const wrapped = layoutPocketCard(withFrame(long), estimateWidth);
    const parts = text(wrapped).filter((o) => o.align === 'right' && o.bold && long.includes(o.text));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.map((o) => o.text).join(' ')).toBe(long);
    const label = estimateWidth('Frame/Bar Hole', 7, false);
    for (const o of parts) expect(wrapped.width - estimateWidth(o.text, o.size, true)).toBeGreaterThanOrEqual(label + 2 * PT_PER_MM - 0.01);
    const step = (7 * 1.2);
    expect(wrapped.height - short.height).toBeCloseTo((parts.length - 1) * step, 5);
    expect(pxHeight(step)).toBeCloseTo(11.2, 5); // a wrapped line is 7 pt at 1.2, in the print stylesheet too
  });

  it('stays one row for a value that fits', () => {
    expect(layoutPocketCard(withFrame('Bumper'), estimateWidth).height).toBe(layoutPocketCard(withFrame('Truss'), estimateWidth).height);
  });
});

describe('a warning that runs to several lines', () => {
  const message = 'This is a long message from the report that goes on for a good while so that the box needs at least three lines at the width of a pocket panel. '.repeat(2).trim();
  const warn = { severity: 'WARNING', title: 'Long', message };
  const laid = layoutPocketCard({ ...content(docA, 'X8 2'), zAxisZero: null, warnings: [warn], key: '' }, estimateWidth);
  const inBox = laid.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.size === 6.5 && o.text !== '');

  it('indents only the first line past the bold word', () => {
    const body = inBox.filter((o) => !o.bold);
    expect(body.length).toBeGreaterThanOrEqual(3);
    expect(body[0]!.x).toBeGreaterThan(body[1]!.x);
    expect(body[1]!.x).toBe(body[2]!.x);
    expect(body.map((o) => o.text).join(' ')).toBe(`Long. ${message}`);
  });

  it('fills the later lines to the full width of the box', () => {
    const body = inBox.filter((o) => !o.bold);
    const full = laid.width - 2 * (PT_PER_MM + 0.75);
    const widest = Math.max(...body.slice(1).map((o) => estimateWidth(o.text, 6.5, false)));
    expect(widest).toBeLessThanOrEqual(full + 0.01);
    expect(widest).toBeGreaterThan(full - estimateWidth('WARNING ', 6.5, true) - 40);
    expect(body[1]!.text.length).toBeGreaterThan(body[0]!.text.length);
  });
});

describe('canvasMeasurePt without a canvas', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('falls back to the estimate, and the plan is the same as one made with the estimate', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const measure = canvasMeasurePt();
    expect(measure('Total weight', 7, true)).toBe(estimateWidth('Total weight', 7, true));
    const c = content(docA, 'KARA II L Main', false);
    expect(layoutPocketCard(c, measure)).toEqual(layoutPocketCard(c, estimateWidth));
    expect(planPages([{ item: 0, heightPx: ptToPx(layoutPocketCard(c, measure).height) }])[0]?.kind).toBe('grid');
  });
});

describe('a stacked card with fixations', () => {
  const stack = content(docE, 'KARA II 2');

  it('draws the heading, the column names and every fixation', () => {
    const t = texts(layoutPocketCard(stack, estimateWidth).ops);
    for (const word of ['Fixations from Soundvision origin', 'X (m)', 'Y (m)', 'Z (m)', 'Fr', 'Fl', 'Rr', 'Rl', '-2.84', '-2.16', '4.6', '3.9']) expect(t).toContain(word);
  });

  it('is five table rows and 1 mm taller than the same card without them', () => {
    const rows = ptToPx(layoutPocketCard(stack, estimateWidth).height) - ptToPx(layoutPocketCard({ ...stack, fixations: [] }, estimateWidth).height);
    // One border pixel, five rows of 14.0625 px, and the 1 mm gap under the block.
    expect(rows).toBeCloseTo(1 + 5 * 14.0625 + PX_PER_MM, 3);
  });

  it('stays in a pocket panel, as do all eight KARA II stacks', () => {
    const entries = sheetModel(docE, true).entries.filter((e) => e.column.fixations.length > 0);
    expect(entries).toHaveLength(8);
    for (const e of entries) {
      const px = ptToPx(layoutPocketCard(cardContent(e, ctx), estimateWidth).height);
      expect(px, e.column.name).toBeLessThan(CELL_H_MM * PX_PER_MM);
      expect(planPages([{ item: 0, heightPx: px }])[0]?.kind).toBe('grid');
    }
  });

  it('leaves the fixation block off a flown array', () => {
    expect(layoutPocketCard(content(docE, 'Copy of YZ Sym of Left'), estimateWidth).ops.some((o) => o.op === 'text' && o.text === 'Fixations from Soundvision origin')).toBe(false);
  });
});

describe('the rating on the rigging summary', () => {
  const sources = parseFixture('c').report.sources;
  const page = (symbol: string) => {
    const rows = riggingRows(sources, undefined, undefined, undefined, undefined, ratingLookup(ratingFlags(sources, () => symbol, () => symbol === '1 t')));
    return { rows, laid: layoutRiggingPage({ rows, fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth) };
  };

  it('shares the 192 mm page between nine columns, one of them Rating, beside the load', () => {
    expect(RIGGING_PICKUP_COLUMNS.slice(-2)).toEqual(['Load (kg)', 'Rating (symbol, Settings)']);
    expect(RIGGING_PICKUP_WIDTHS_MM).toHaveLength(RIGGING_PICKUP_COLUMNS.length);
    expect(RIGGING_PICKUP_WIDTHS_MM.reduce((a, b) => a + b, 0)).toBe(192);
  });

  it('prints the value written for the symbol in the Rating column, with a red warning sign before a rating the array weight is over, and the load as it is', () => {
    const { rows, laid } = page('1 t');
    const t = texts(laid.ops);
    expect(t.some((x) => x.startsWith('Rating'))).toBe(true);
    // The rating is the one Settings starts with, and it prints as it is: no word says nobody typed it.
    expect(t.filter((x) => x === '1 t')).toHaveLength(rows.length);
    expect(t.some((x) => x.includes('default'))).toBe(false);
    const over = rows.filter((r) => r.over);
    expect(over.length).toBeGreaterThan(0);
    expect(over.length).toBeLessThan(rows.length);
    // The load is only the load: no word, no array weight. The sign is drawn, not typed, so the text of the cell is the rating alone.
    for (const r of over) expect(t).toContain(String(r.load));
    expect(t.some((x) => x.includes('OVER') || x.includes('(array'))).toBe(false);
    expect(t.some((x) => x.includes(OVER_RATING_SIGN))).toBe(false);
    const red = laid.ops.filter((o) => o.op === 'text' && o.color === OVER_RATING_COLOUR);
    expect(red.map((o) => (o.op === 'text' ? o.text : ''))).toEqual(over.map(() => '1 t'));
    // One sign for each, a triangle of three lines, the stroke of the mark, and a dot.
    const sign = laid.ops.filter((o) => o.op === 'line' && o.color === OVER_RATING_COLOUR);
    expect(sign).toHaveLength(over.length * 4);
    expect(laid.ops.filter((o) => o.op === 'rect' && o.fill === OVER_RATING_COLOUR)).toHaveLength(over.length);
    // No sentence explains the red mark, the flag, the default rating or a typed weight.
    const all = t.join(' ');
    for (const gone of ['OVER beside', 'No flag does not mean', 'default after a rating means', 'Typed weights are not counted']) expect(all).not.toContain(gone);
  });

  it('fits the longest flagged load and the longest heading in their columns, in Helvetica', async () => {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const helvetica = (t: string, size: number, isBold: boolean) => (isBold ? bold : regular).widthOfTextAtSize(t, size);
    const load = RIGGING_PICKUP_COLUMNS.indexOf('Load (kg)');
    const rating = RIGGING_PICKUP_COLUMNS.indexOf('Rating (symbol, Settings)');
    const point = RIGGING_PICKUP_COLUMNS.indexOf('Point');
    for (const text of ['12345.67', '589.8']) expect(clipRiggingCell(text, RIGGING_PICKUP_WIDTHS_MM[load] ?? 0, false, helvetica, 7), text).toBe(text);
    // The Rating column holds the sign and the longest rating that is also a default, in bold.
    expect(clipRiggingCell('0.25 t default', (RIGGING_PICKUP_WIDTHS_MM[rating] ?? 0) - (7 * 1.3) / PT_PER_MM, true, helvetica, 7)).toBe('0.25 t default');
    expect(clipRiggingCell('Rating (symbol, Settings)', RIGGING_PICKUP_WIDTHS_MM[rating] ?? 0, true, helvetica, 7)).toBe('Rating (symbol, Settings)');
    expect(clipRiggingCell('0.25 t default', RIGGING_PICKUP_WIDTHS_MM[rating] ?? 0, false, helvetica, 7)).toBe('0.25 t default');
    // The Point column holds the longest point labels at 7 pt, such as ABCD12 and SUBS10.
    for (const text of ['ABCD12', 'SUBS10']) expect(clipRiggingCell(text, RIGGING_PICKUP_WIDTHS_MM[point] ?? 0, false, helvetica, 7), text).toBe(text);
    // A coordinate of a big venue, three digits and two decimals with a minus, is not cut in X, Y or Z, and Position no. and Pickup headings stay whole.
    for (const col of ['X (m)', 'Y (m)', 'Z (m)']) expect(clipRiggingCell('-123.45', RIGGING_PICKUP_WIDTHS_MM[RIGGING_PICKUP_COLUMNS.indexOf(col)] ?? 0, false, helvetica, 7), col).toBe('-123.45');
    for (const col of ['Position no.', 'Pickup', 'Point']) expect(clipRiggingCell(col, RIGGING_PICKUP_WIDTHS_MM[RIGGING_PICKUP_COLUMNS.indexOf(col)] ?? 0, true, helvetica, 7), col).toBe(col);
    // The Array column holds the longest array name of the sample reports whole, at the 7 pt of the table.
    for (const text of ['XZ Sym of Copy of YZ Sym of Left', 'Copy of YZ Sym of Left']) expect(clipRiggingCell(text, RIGGING_PICKUP_WIDTHS_MM[RIGGING_PICKUP_ARRAY_COLUMN] ?? 0, false, helvetica, 7), text).toBe(text);
  });

  it('prints no red mark when no pickup is over its rating', () => {
    const { laid } = page('100 t');
    expect(laid.ops.some((o) => (o.op === 'text' || o.op === 'line') && o.color === OVER_RATING_COLOUR)).toBe(false);
    expect(texts(laid.ops).join(' ')).not.toContain('No flag does not mean');
  });

  it('says plainly that a symbol it cannot read gives no flag, and keeps the text as written', () => {
    const { laid } = page('SWL');
    const t = texts(laid.ops);
    expect(laid.ops.some((o) => o.op === 'line' && o.color === OVER_RATING_COLOUR)).toBe(false);
    expect(t).toContain('SWL');
    expect(t.join(' ')).toContain(unreadableRatingSentence(['SWL']));
  });

  it('names the pickups of an array whose report states no array weight, and says they were not compared', () => {
    const none = sources.map((s) => ({ ...s, weights: { ...s.weights, total: null } }));
    const rows = riggingRows(none, undefined, undefined, undefined, undefined, ratingLookup(ratingFlags(none, () => '1 t')));
    const t = texts(layoutRiggingPage({ rows, fixations: [], subtitle: '', notes: '', qr: qrMatrix('x'), qrUrl: 'x' }, estimateWidth).ops).join(' ');
    expect(t).toContain(noArrayWeightSentence(rows.map((r) => r.point || `${r.source} ${r.location.toLowerCase()}`)).slice(0, 40));
    expect(t).not.toContain(' OVER ');
  });
});

describe('the status line of an Issued sheet', () => {
  it('is a line of its own under the title block of the rigging summary, at the size of the line above it, and not among the footnotes', () => {
    const sources = parseFixture('c').report.sources;
    const rows = riggingRows(sources);
    const input = { rows, fixations: [], subtitle: 'Draft', notes: '', qr: qrMatrix('x'), qrUrl: 'x' };
    const plain = layoutRiggingPage(input, estimateWidth);
    const laid = layoutRiggingPage({ ...input, statusLine: STATUS_LINE }, estimateWidth);
    const words = laid.ops.flatMap((o) => (o.op === 'text' && o.size === 8 && o.y < 60 ? [o.text] : []));
    expect(words.join(' ')).toContain(STATUS_LINE.slice(0, 40));
    expect(laid.height).toBeGreaterThan(plain.height);
    // The footnotes are the same with or without it.
    expect(riggingFootnotes(false)).not.toContain(STATUS_LINE);
  });
});

describe('the status line on a pocket card', () => {
  const issued = { ...ctx, status: 'issued' as const };
  const entry = (name: string) => sheetModel(docA, false).entries.find((e) => e.column.name === name)!;

  it('is on an Issued card as a plain line in its own words, and not on a Draft', () => {
    expect(cardContent(entry('KARA II L Main'), issued).statusNote).toBe(STATUS_LINE);
    expect(cardContent(entry('KARA II L Main'), ctx).statusNote).toBeNull();
    expect(texts(layoutPocketCard(cardContent(entry('KARA II L Main'), issued), estimateWidth).ops).join(' ')).toContain('This is an admin note that the design is good to build');
  });

  it('costs an Issued pocket panel three rows: it holds 15 where a Draft holds 18, so the sample of 15 still fits a pocket panel', () => {
    const kind = (n: number, state: typeof ctx | typeof issued) => {
      const result = structuredClone(parseFixture('a'));
      for (const s of result.report.sources) if (s.name === 'KARA II L Main' || s.name === 'KARA II R Main') s.cabinets = Array.from({ length: n }, (_, i) => s.cabinets[i % s.cabinets.length]!);
      const e = sheetModel(newDoc(result, 'a.pdf'), false).entries.find((x) => x.column.name === 'KARA II L Main')!;
      return planPages([{ item: 0, heightPx: ptToPx(layoutPocketCard({ ...cardContent(e, state), zAxisZero: null }, estimateWidth).height) }])[0]?.kind;
    };
    expect(kind(18, ctx)).toBe('grid');
    expect(kind(19, ctx)).toBe('long');
    expect(kind(15, issued)).toBe('grid');
    expect(kind(16, issued)).toBe('long');
  });
});
