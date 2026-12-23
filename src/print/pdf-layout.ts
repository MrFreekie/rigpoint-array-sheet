// Lays out the parts of the PDF as drawing steps in points (pure, so it can be tested without a
// browser): one pocket card, and the rigging summary page. pdf-export.ts draws them with pdf-lib.
// Sizes match the print stylesheet, so the downloaded PDF and the printed sheet look alike.

import { motorTable, type Motor } from '../engine/motor-patch';
import { BRIDGE_NOTE_COLOUR, BRIDGE_NOTE_PT, BRIDGE_TABLE_TITLE, BRIDGE_WEIGHTS_TITLE, splitBridgeNote, type BridgeTable } from '../engine/cable-bridges';
import { POINT_TABLE_COLUMNS, POINT_TABLE_LEFT_COLUMNS, POINT_TABLE_TITLE, POINT_TABLE_MOTOR_WIDTHS_MM, POINT_TABLE_WIDTHS_MM } from '../engine/extra-points';
import { splitRatingSign, EXTRA_TABLE_COLUMNS, EXTRA_TABLE_LEFT_COLUMNS, EXTRA_TABLE_TITLE, EXTRA_TABLE_WIDTHS_MM, extraTableRows, extrasUsed, mirrorWeightNotes, pickupTableRows, weightTableColumns, weightTableRows, weightTableWidthsMm, type FixationRow, type RiggingRow, type RiggingWeight } from '../engine/sheet';
import { CLOUD_LINK_HEADING, CLOUD_LINK_LABEL } from '../files/cloud-url';
import { showDateText } from '../files/show-date';
import { NOT_STATED } from '../ui/format';
import { clipMiddle, clipToWidth, noteLines, wrap, wrapAfterLead, type DrawOp, type Measure } from './array-image';
import { CART_SHADE } from '../engine/carts';
import { isNoteColumn } from '../engine/patch';
import type { XAxis } from '../engine/x-axis';
import { ampIpParts, FACT_HALF_GAP_MM, factColumns, FIXATION_NUMBER_MM, isLeftColumn, KEY_GAP_ABOVE_MM, KEY_GAP_BETWEEN_MM, KEY_LEADING, PATCH_CHIP, patchChip, warningText, type CardContent, type Fact } from './card-content';
import { CARD_W_MM, PX_PER_MM } from './layout';
import { venueText, zAxisZeroLine } from './panel-header';
import { BRIDGE_GUIDE_SENTENCE, smallPrintFor, summaryRatingNotes, TYPED_MARK, TYPED_VALUES_SENTENCE } from './small-print';

export const PT_PER_MM = 72 / 25.4;
const mm = (n: number) => n * PT_PER_MM;
/** Points to the CSS pixels the page planner works in. */
export const ptToPx = (pt: number) => (pt / PT_PER_MM) * PX_PER_MM;

/** A clickable area of a page, in the same points as the ops, that opens an address. */
interface LinkArea {
  x: number;
  y: number;
  w: number;
  h: number;
  url: string;
}

export interface Laid {
  width: number;
  height: number;
  ops: DrawOp[];
  /** The areas that are links, in the PDF. The print view draws its own anchors. */
  links?: LinkArea[];
}

/** Height of a fact row and of a table row in the print stylesheet, as Chromium lays them out: 14.0625 CSS pixels. */
const ROW_PT = 10.546875;
/** A border of 0.25 or 0.4 mm is drawn one CSS pixel wide in Chromium, and takes that much height. */
const BORDER_PT = 0.75;
/** The table's top border, one CSS pixel. */
const TABLE_EDGE_PT = BORDER_PT;

/** The gap between a fact's label and its value (2 mm in the print stylesheet). */
const FACT_GAP_PT = mm(2);

const FONT_SIZES = { title: 11, note: 6.5, body: 7 };

/**
 * Where the text of a table cell starts, from the top of its row, so the capitals and figures stand in the middle of the row as the
 * print stylesheet's `vertical-align: middle` puts them: the row's middle less the middle of the capitals. Text is placed by its top
 * edge and drawn with its baseline 0.8 em below it (drawOps), and Helvetica capitals are 0.718 em high.
 */
const TABLE_TEXT_Y = ROW_PT / 2 - (0.8 - 0.718 / 2) * FONT_SIZES.body;

function textOp(x: number, y: number, text: string, size: number, opts: { bold?: boolean; color?: string; align?: 'left' | 'right' | 'center' } = {}): DrawOp {
  return { op: 'text', x, y, text, size, bold: opts.bold ?? false, align: opts.align ?? 'left', color: opts.color ?? '#000' };
}

/** One array as a pocket card, at the width of an A6 panel less its padding. Height depends on the content. */
export function layoutPocketCard(content: CardContent, measure: Measure): Laid {
  const W = mm(CARD_W_MM);
  const ops: DrawOp[] = [];
  let y = 0;

  // Every number below is the print stylesheet's (.pc in print.css), so the card comes out the same height there.
  const paragraph = (text: string, size: number, lineHeight: number, opts: { bold?: boolean; color?: string } = {}) => {
    for (const line of wrap(text, size, opts.bold ?? false, W, measure)) {
      ops.push(textOp(0, y, line, size, opts));
      y += size * lineHeight;
    }
  };

  paragraph(content.title, FONT_SIZES.title, 1.15, { bold: true });
  y += mm(0.5);

  const padX = mm(1);
  const padY = mm(0.6);
  /** A bordered box of text. `lead` is a bold word at the start of the first line. */
  const box = (lead: string | null, text: string, borderMm: number, boldAll: boolean) => {
    const size = FONT_SIZES.note;
    const border = BORDER_PT;
    const lead_ = lead ? `${lead} ` : '';
    const indent = lead_ ? measure(lead_, size, true) : 0;
    const inner = W - 2 * padX - 2 * border;
    // The sheet runs the bold word into the text, so only the first line is shorter by its width.
    const lines = lead_ ? wrapAfterLead(text, size, boldAll, inner - indent, inner, measure) : wrap(text, size, boldAll, inner, measure);
    const lineH = size * 1.2;
    const h = lines.length * lineH + 2 * padY + 2 * border;
    ops.push({ op: 'rect', x: 0, y, w: W, h, fill: null, stroke: '#000', lineWidth: mm(borderMm) });
    lines.forEach((line, i) => {
      if (i === 0 && lead_) ops.push(textOp(padX + border, y + border + padY, lead_.trim(), size, { bold: true }));
      if (line) ops.push(textOp(padX + border + (i === 0 ? indent : 0), y + border + padY + i * lineH, line, size, { bold: boldAll }));
    });
    y += h;
  };

  // A plain small line under the title, not a box, so it cannot be mistaken for a warning.
  if (content.zAxisZero) {
    paragraph(content.zAxisZero, FONT_SIZES.note, 1.2);
    y += mm(1);
  }
  if (content.replacedNote) {
    paragraph(content.replacedNote, FONT_SIZES.note, 1.2);
    y += mm(1);
  }
  // The crew's note: a plain paragraph, "Note:" in bold running into the first line, the person's line breaks kept.
  if (content.note) {
    const size = FONT_SIZES.note;
    const lead = measure('Note: ', size, true);
    for (const line of noteLines(content.note, size, W, measure)) {
      if (line.lead) ops.push(textOp(0, y, 'Note:', size, { bold: true }));
      if (line.text) ops.push(textOp(line.lead ? lead : 0, y, line.text, size));
      y += size * 1.2;
    }
    y += mm(1);
  }
  for (const w of content.warnings) {
    box(w.severity, warningText(w), 0.4, false);
    y += mm(0.6);
  }
  // The last box's gap and the list's own margin collapse into one of 1 mm.
  if (content.warnings.length > 0) y += mm(0.4);

  // Facts: label on the left, value in bold on the right, a light line under each. The first groups of rows stand in two halves side
  // by side, and the rows with long values run the full width under them (factColumns). Each row has the height of a table row, with its
  // text in the middle of it. Chromium lays a fact row out at 14.0625 CSS pixels (10.546875 pt), the line, the padding and the hairline
  // together. A long value wraps in the space the label leaves (the sheet gives it overflow-wrap: anywhere) and each extra line
  // makes the row one line taller.
  const factLineH = FONT_SIZES.body * 1.2;
  /** Draws rows from `x0` across `width`, and gives the height they take. */
  const factRows = (rows: readonly Fact[], x0: number, width: number): number => {
    let h = 0;
    for (const [label, value] of rows) {
      const room = width - measure(label, FONT_SIZES.body, false) - FACT_GAP_PT;
      const lines = wrap(value, FONT_SIZES.body, true, room, measure);
      const rowH = ROW_PT + (lines.length - 1) * factLineH;
      ops.push(textOp(x0, y + h + TABLE_TEXT_Y, label, FONT_SIZES.body));
      lines.forEach((line, i) => ops.push(textOp(x0 + width, y + h + TABLE_TEXT_Y + i * factLineH, line, FONT_SIZES.body, { bold: true, align: 'right' })));
      ops.push({ op: 'line', x1: x0, y1: y + h + rowH, x2: x0 + width, y2: y + h + rowH, width: 0.4, color: '#bbbbbb' });
      h += rowH;
    }
    return h;
  };
  const factCols = factColumns(content.facts);
  const halfW = (W - mm(FACT_HALF_GAP_MM)) / 2;
  y += Math.max(factRows(factCols.left, 0, halfW), factRows(factCols.right, halfW + mm(FACT_HALF_GAP_MM), halfW));
  y += factRows(factCols.full, 0, W);
  y += mm(1);

  // Tables. Fixed columns, and one column that takes whatever they leave. The print stylesheet's table rows come out
  // 14.0625 CSS pixels (10.546875 pt) high in Chromium, which an e2e test measures, so the same height is used
  // here and the two agree on where a card stops fitting.
  const tableRowH = ROW_PT;
  /**
   * `left` is the index of the column that is set left and takes whatever the others leave; every other cell is centred.
   * A cell of a patch column that holds a single digit is a colour chip with the digit on it. Any other feeder or way is plain text,
   * cut with an ellipsis like Type if it is wider than its column, so the row keeps its height.
   */
  const table = (columns: string[], rows: string[][], left: number, widthsMm: Readonly<Record<string, number>>, shade: readonly boolean[] = []) => {
    const widths = columns.map((c) => mm(widthsMm[c] ?? 0));
    widths[left] = W - widths.reduce((a, b) => a + b, 0);
    const xs = widths.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? 0) + w], [0]);
    const cell = (cells: string[], header: boolean, shaded = false) => {
      // A row is as many lines high as its tallest cell, the Panflex cell of an enclosure with more than one pair. Every other cell sits in the middle.
      const h = tableRowH * Math.max(...cells.map((c) => c.split('\n').length));
      const middle = y + (h - tableRowH) / 2;
      if (header) ops.push({ op: 'rect', x: 0, y, w: W, h, fill: '#e4e4e4', stroke: null, lineWidth: 0 });
      else if (shaded) ops.push({ op: 'rect', x: 0, y: y + 0.2, w: W, h: h - 0.2, fill: CART_SHADE, stroke: null, lineWidth: 0 });
      cells.forEach((text, i) => {
        const isLeft = i === left;
        const bold = header || i === 0;
        const x0 = xs[i] ?? 0;
        const x1 = xs[i + 1] ?? W;
        const chip = header ? null : patchChip(columns[i] ?? '', text);
        const lines = text.split('\n');
        if (lines.length > 1) {
          lines.forEach((line, k) => {
            if (k > 0) ops.push({ op: 'line', x1: x0, y1: y + k * tableRowH, x2: x1, y2: y + k * tableRowH, width: 0.4, color: '#777777' });
            ops.push(textOp((x0 + x1) / 2, y + k * tableRowH + TABLE_TEXT_Y, line, FONT_SIZES.body, { align: 'center' }));
          });
          return;
        }
        if (chip) {
          const cw = mm(PATCH_CHIP.widthMm);
          const cx = (x0 + x1) / 2;
          const top = y + (h - PATCH_CHIP.heightPt) / 2;
          ops.push({ op: 'rect', x: cx - cw / 2, y: top, w: cw, h: PATCH_CHIP.heightPt, fill: chip.fill, stroke: chip.outline, lineWidth: chip.outline ? mm(PATCH_CHIP.outlineMm) : 0 });
          if (text !== '') ops.push(textOp(cx, middle + TABLE_TEXT_Y, text, FONT_SIZES.body, { bold: true, align: 'center', color: chip.text }));
          return;
        }
        // An Amp IP with the prefix in small type before it, when both fit the column. The prefix is the first thing to go, so the typed value is never cut.
        if (!header && columns[i] === 'Amp IP' && content.ampPrefix !== '' && text !== '') {
          const parts = ampIpParts(text, content.ampPrefix, x1 - x0, FONT_SIZES.body, measure);
          if (parts.prefix !== '') {
            const left0 = (x0 + x1) / 2 - (parts.prefixWidth + parts.gap + parts.valueWidth) / 2;
            // The two share a baseline: the smaller text starts lower by 0.8 em of the difference in size.
            ops.push(textOp(left0, middle + TABLE_TEXT_Y + 0.8 * (FONT_SIZES.body - parts.prefixSize), parts.prefix, parts.prefixSize));
            ops.push(textOp(left0 + parts.prefixWidth + parts.gap, middle + TABLE_TEXT_Y, text, FONT_SIZES.body));
            return;
          }
        }
        // Type is cut with an ellipsis so it stays on one line in its column and the row keeps its height, and so is a feeder, way, Amp IP or Output typed as text.
        const shown = isLeft || (!header && isNoteColumn(columns[i] ?? '')) ? clipToWidth(text, FONT_SIZES.body, bold, x1 - x0 - 4, measure) : text;
        ops.push(textOp(isLeft ? x0 + 2 : (x0 + x1) / 2, middle + TABLE_TEXT_Y, shown, FONT_SIZES.body, { bold, align: isLeft ? 'left' : 'center' }));
      });
      ops.push({ op: 'line', x1: 0, y1: y + h, x2: W, y2: y + h, width: 0.4, color: '#777777' });
      xs.forEach((x) => ops.push({ op: 'line', x1: x, y1: y, x2: x, y2: y + h, width: 0.4, color: '#777777' }));
      y += h;
    };
    ops.push({ op: 'line', x1: 0, y1: y, x2: W, y2: y, width: 0.4, color: '#777777' });
    y += TABLE_EDGE_PT;
    cell(columns, true);
    rows.forEach((row, i) => cell(row, false, shade[i] === true));
  };
  // Fixations sit under the facts, with the same 1 mm gap below as the facts have (.pc-fix in print.css).
  if (content.fixations.length > 0) {
    table(content.fixationColumns, content.fixations, 0, { 'X (m)': FIXATION_NUMBER_MM, 'Y (m)': FIXATION_NUMBER_MM, 'Z (m)': FIXATION_NUMBER_MM });
    y += mm(1);
  }
  table(content.columns, content.rows, content.columns.findIndex(isLeftColumn), content.widthsMm, content.cartShade);
  // The key under the table, with the gap above and the line height of .pc-key in print.css.
  if (content.key) {
    y += mm(KEY_GAP_ABOVE_MM);
    paragraph(content.key, FONT_SIZES.note, KEY_LEADING);
  }
  if (content.panflexNote) {
    y += mm(KEY_GAP_BETWEEN_MM);
    paragraph(content.panflexNote, FONT_SIZES.note, KEY_LEADING);
  }

  return { width: W, height: y, ops };
}

export const RIGGING_PICKUP_COLUMNS = ['Point', 'Array', 'Pickup', 'Position no.', 'X (m)', 'Y (m)', 'Z (m)', 'Load (kg)', 'Rating (symbol, Settings)'];
export const RIGGING_FIXATION_COLUMNS = ['Array', 'Fixation', 'X (m)', 'Y (m)', 'Z (m)'];
/** Column widths on the 192 mm rigging page; the print stylesheet's tables use the same shares. */
export const RIGGING_PICKUP_WIDTHS_MM = [13, 55, 13, 17.5, 12, 12, 12, 24, 33.5];
/** The same columns when the motor patch takes 39 mm at the end. */
export const RIGGING_PICKUP_MOTOR_WIDTHS_MM = [11, 25.5, 13, 17.5, 11.5, 11.5, 11.5, 18, 33.5];
/** The columns of the Soundvision Array Pickup Points table that are left aligned: Array and Pickup. Every other column is centred. */
export const RIGGING_PICKUP_LEFT_COLUMNS = [1, 2];
/** Where the Array column sits in the Rigging Points table. */
export const RIGGING_PICKUP_ARRAY_COLUMN = 1;
/** Where the Rating column sits, the one that carries the warning sign. */
export const RIGGING_PICKUP_RATING_COLUMN = 8;
export const RIGGING_FIXATION_WIDTHS_MM = [80, 40, 24, 24, 24];
/** What a cell keeps free of text: its padding on both sides and the border (1.2 mm each side, as the stylesheet pads). */
export const RIGGING_CELL_PAD_PT = mm(2.4) + 2;

/** A table cell's text, cut in the middle with an ellipsis to fit a column of this width (in mm, on the 192 mm page). The print preview and the PDF both use it. */
export function clipRiggingCell(text: string, columnMm: number, bold: boolean, measure: Measure, size = 8): string {
  return clipMiddle(text, size, bold, mm(columnMm) - RIGGING_CELL_PAD_PT, measure);
}

/**
 * A Bridge cell of the table of cable bridges that ends in a note, such as "mirror of Bridge A", as the two runs it is drawn in: the
 * name and size cut to the room the note leaves, and the note whole, smaller and in grey. The print view and the PDF both use it.
 */
export function bridgeCellRuns(cell: string, note: string | undefined, columnMm: number, measure: Measure, size = 7): { main: string; note: string } {
  const parts = splitBridgeNote(cell, note);
  if (!parts.note) return { main: clipRiggingCell(cell, columnMm, false, measure, size), note: '' };
  return { main: clipRiggingCell(parts.main, columnMm - measure(parts.note, BRIDGE_NOTE_PT, false) / PT_PER_MM, false, measure, size), note: parts.note };
}

/** The line under the rigging heading: status, show, venue, show date and Soundvision Z zero. The print preview and the PDF both use it. */
export function riggingSubtitle(job: { show: string; venue: string; zAxisZero: string; showDate?: string }, status = ''): string {
  return [status, job.show.trim(), venueText(job.venue), showDateText(job.showDate ?? ''), zAxisZeroLine(job.zAxisZero)].filter(Boolean).join(' · ');
}

/**
 * The lines under the rigging summary's heading, each on a row of its own: status, show, venue and show date; then the Soundvision Z zero
 * alone; then the system engineer and company (the company alone when no engineer is typed), with what is empty left out. The print view
 * and the PDF both use it. The plot keeps the single line of riggingSubtitle.
 */
export function riggingHeadLines(job: { show: string; venue: string; zAxisZero: string; engineer: string; company: string; showDate?: string }, status = ''): string[] {
  const who = [job.engineer.trim(), job.company.trim()].filter(Boolean).join(' · ');
  return [
    [status, job.show.trim(), venueText(job.venue), showDateText(job.showDate ?? '')].filter(Boolean).join(' · '),
    zAxisZeroLine(job.zAxisZero),
    job.engineer.trim() ? `System engineer: ${who}` : who,
  ].filter(Boolean);
}

/** True when a value typed or changed in the app, which ends in a star, is on the rigging summary. */
export const typedValuesOnSummary = (rows: readonly Pick<RiggingRow, 'extra'>[], points: readonly (readonly string[])[], bridges: readonly (readonly string[])[] = []): boolean =>
  extrasUsed(rows) || points.some((r) => r.some((c) => c.endsWith(TYPED_MARK))) || bridges.some((r) => r.some((c) => c.endsWith(TYPED_MARK)));

/** The footnotes under the tables of the rigging summary. The print preview and the PDF both use them. */
export function riggingFootnotes(typedValues: boolean, bridges = false, mirrorWeights: readonly string[] = [], ratings: readonly string[] = [], axis?: XAxis | null): string[] {
  return [
    axis?.origin
      ? `X and Y are measured from ${axis.label}. Z is from the Soundvision origin, with no build level offset taken off. In the pickup table Z is the pickup Z.`
      : 'X, Y and Z are measured from the Soundvision origin, as the report prints them, with no build level offset taken off. In the pickup table Z is the pickup Z.',
    ...(typedValues ? [TYPED_VALUES_SENTENCE] : []),
    ...mirrorWeights,
    ...ratings,
    ...(bridges ? [BRIDGE_GUIDE_SENTENCE] : []),
  ];
}

/** The notes for the whole show as printed on the rigging summary: line breaks kept, nothing when there are none. The print preview and the PDF both use it. */
export function riggingNotes(job: { notes: string }): string {
  return job.notes.trim() === '' ? '' : job.notes.replace(/\s+$/, '');
}

/** The lines of the show notes: each line break the person typed starts a new line, a blank line stays blank, long lines wrap. */
function showNoteLines(notes: string, size: number, max: number, measure: Measure): string[] {
  return notes.split(/\r?\n/).flatMap((segment) => (segment.trim() === '' ? [''] : wrap(segment, size, false, max, measure)));
}

interface RiggingInput {
  rows: readonly RiggingRow[];
  /** The weights of each array with a pickup: the report's total and, when typed, the additional weight. */
  weights?: readonly RiggingWeight[];
  fixations: readonly FixationRow[];
  /** The added X axis, for the sentence on what X and Y are measured from. The rows come in already translated. */
  xAxis?: XAxis | null;
  /** The rows of the cable picks and custom points table (pointTableRows), or none. */
  points?: readonly string[][];
  /** The table of cable bridges and their pickups (bridgeTable), or none. */
  bridges?: BridgeTable;
  /** What each cable bridge weighs, under the Array weights table. */
  bridgeWeights?: BridgeTable;
  /** Show and venue line under the heading: status, show, venue and show date. */
  subtitle: string;
  /** The lines under it, each on a row of its own: the Soundvision Z zero, then the system engineer and company. */
  subtitleMore?: readonly string[];
  /** Notes for the whole show, or blank. Printed at the end of the page content, above the small print. */
  notes: string;
  /** True when a value ending in a star is on the page, so the footnotes say what the star means. */
  typedValues?: boolean;
  /** The motor patch of each row of the three tables of pickups, in their order. Left out when Settings has it off. */
  motors?: { pickups: readonly Motor[]; points: readonly Motor[]; bridges: readonly Motor[] };
  /** The line an Issued sheet prints under the heading, at the same size as the line above it, or blank. */
  statusLine?: string;
  /** Dark squares of the QR code, and the address it holds. */
  qr: boolean[][];
  qrUrl: string;
  /** The cloud link under the notes: the address and its QR code. Left out when the show has none. */
  cloud?: { url: string; qr: boolean[][] };
}

/** The dark squares of a QR code as rectangles, in a square of this size (points) with its quiet zone, top left at x, y. */
function pushQr(ops: DrawOp[], qr: boolean[][], x: number, y: number, size: number) {
  const quiet = 4;
  const unit = size / (qr.length + 2 * quiet);
  qr.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (!row[c]) {
        c++;
        continue;
      }
      let end = c;
      while (end < row.length && row[end]) end++;
      ops.push({ op: 'rect', x: x + (c + quiet) * unit, y: y + (r + quiet) * unit, w: (end - c) * unit, h: unit, fill: '#000000', stroke: null, lineWidth: 0 });
      c = end;
    }
  });
}

/** The red of a rating the array weight is over: dark enough to print as a dark grey on a black and white printer, with the sign beside it. */
export const OVER_RATING_COLOUR = '#b00020';

/** A warning sign, a triangle with an exclamation mark, drawn as lines and a dot, `size` points wide with its middle at `middle` from the top. */
function pushWarningSign(ops: DrawOp[], x: number, middle: number, size: number) {
  const h = size * 0.88;
  const top = middle - h / 2;
  const line = (x1: number, y1: number, x2: number, y2: number) => ops.push({ op: 'line', x1, y1, x2, y2, width: 0.8, color: OVER_RATING_COLOUR });
  line(x + size / 2, top, x, top + h);
  line(x, top + h, x + size, top + h);
  line(x + size, top + h, x + size / 2, top);
  line(x + size / 2, top + h * 0.38, x + size / 2, top + h * 0.64);
  ops.push({ op: 'rect', x: x + size / 2 - 0.45, y: top + h * 0.76, w: 0.9, h: 0.9, fill: OVER_RATING_COLOUR, stroke: null, lineWidth: 0 });
}

/** The rigging summary page, with the small print and, at the bottom, the QR code. Width is the page less the margins. */
export function layoutRiggingPage(input: RiggingInput, measure: Measure, widthMm = 192): Laid {
  const W = mm(widthMm);
  const ops: DrawOp[] = [];
  let y = 0;

  ops.push(textOp(0, y, 'Rigging summary', 14, { bold: true }));
  y += 14 * 1.3;
  // The line under the heading holds the status, the approval, the show, the venue and the Soundvision Z zero, so it wraps instead of running off the page.
  const subtitleLines = [input.subtitle, ...(input.subtitleMore ?? [])].filter(Boolean).flatMap((l) => wrap(l, 8, false, W, measure));
  subtitleLines.forEach((line, i) => ops.push(textOp(0, y + i * 8 * 1.25, line, 8)));

  y += Math.max(subtitleLines.length, 1) * 8 * 1.25;
  // The status line of an Issued sheet, in its own words and at the same size, under the title block. The print stylesheet's .as-rigging-status matches.
  if (input.statusLine) {
    for (const line of wrap(input.statusLine, 8, false, W, measure)) {
      ops.push(textOp(0, y, line, 8));
      y += 8 * 1.25;
    }
  }
  y += 8 * 0.25 + mm(3);

  /** A table whose first columns are text (left) and the rest numbers (centred in their column). Text that does not fit its column is cut with an ellipsis. */
  const table = (heads: string[], widthsMm: number[], body: string[][], compact = false, leftCols: number | readonly number[] = 2, notes: readonly string[] = []) => {
    const isLeft = (i: number) => (typeof leftCols === 'number' ? i < leftCols : leftCols.includes(i));
    const xs = widthsMm.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? 0) + mm((w * widthMm) / 192)], [0]);
    // The fixation table uses a pocket card's rows (7 pt text, 10.5 pt high) so the long list costs the page little scale.
    const size = compact ? FONT_SIZES.body : 8;
    const rowH = compact ? ROW_PT : 8 * 1.2 + mm(1.2);
    const row = (cells: string[], header: boolean, note = '') => {
      if (header) ops.push({ op: 'rect', x: 0, y, w: W, h: rowH, fill: '#e4e4e4', stroke: null, lineWidth: 0 });
      cells.forEach((cellText, i) => {
        const left = isLeft(i);
        // A feeder or way that is a single digit is a colour chip, and a blank one is the white box to write in, as on the cards.
        const chip = header ? null : patchChip(heads[i] ?? '', cellText);
        if (chip) {
          const cw = mm(PATCH_CHIP.widthMm);
          const cx = ((xs[i] ?? 0) + (xs[i + 1] ?? W)) / 2;
          const height = Math.min(PATCH_CHIP.heightPt, rowH - 1.5);
          ops.push({ op: 'rect', x: cx - cw / 2, y: y + (rowH - height) / 2, w: cw, h: height, fill: chip.fill, stroke: chip.outline, lineWidth: chip.outline ? mm(PATCH_CHIP.outlineMm) : 0 });
          if (cellText !== '') ops.push(textOp(cx, y + (compact ? 0.5 : 2), cellText, size, { bold: true, align: 'center', color: chip.text }));
          return;
        }
        const { over, text } = header ? { over: false, text: cellText } : splitRatingSign(cellText);
        const room = ((xs[i + 1] ?? W) - (xs[i] ?? 0)) / PT_PER_MM;
        const textY = y + (compact ? 0.5 : 2);
        if (over) {
          // A rating the array weight is over: the warning sign in red, drawn by hand since Helvetica has none, then the rating in bold red.
          const sign = size * 1.0;
          const gap = size * 0.3;
          const shown = clipRiggingCell(text, room - (sign + gap) / PT_PER_MM, true, measure, size);
          const group = sign + gap + measure(shown, size, true);
          const x0 = ((xs[i] ?? 0) + (xs[i + 1] ?? W)) / 2 - group / 2;
          pushWarningSign(ops, x0, textY + 0.44 * size, sign);
          ops.push(textOp(x0 + sign + gap, textY, shown, size, { bold: true, color: OVER_RATING_COLOUR }));
          return;
        }
        if (!header && note && i === 1) {
          // The Bridge cell with a note at its end: the note smaller and in grey, on the same baseline.
          const runs = bridgeCellRuns(text, note, room, measure, size);
          const x = (xs[i] ?? 0) + 3;
          ops.push(textOp(x, textY, runs.main, size, { align: 'left' }));
          ops.push(textOp(x + measure(runs.main, size, false), textY + 0.8 * (size - BRIDGE_NOTE_PT), runs.note, BRIDGE_NOTE_PT, { align: 'left', color: BRIDGE_NOTE_COLOUR }));
          return;
        }
        const shown = clipRiggingCell(text, room, header, measure, size);
        ops.push(textOp(left ? (xs[i] ?? 0) + 3 : ((xs[i] ?? 0) + (xs[i + 1] ?? W)) / 2, textY, shown, size, { bold: header, align: left ? 'left' : 'center' }));
      });
      ops.push({ op: 'line', x1: 0, y1: y + rowH, x2: W, y2: y + rowH, width: 0.4, color: '#777777' });
      xs.forEach((x) => ops.push({ op: 'line', x1: x, y1: y, x2: x, y2: y + rowH, width: 0.4, color: '#777777' }));
      y += rowH;
    };
    ops.push({ op: 'line', x1: 0, y1: y, x2: W, y2: y, width: 0.4, color: '#777777' });
    if (compact) y += TABLE_EDGE_PT;
    row(heads, true);
    body.forEach((r, i) => row(r, false, notes[i] ?? ''));
  };

  /** A table of pickups with the motor patch at its end, when there is one. */
  const patched = (columns: readonly string[], widthsMm: readonly number[], rows: readonly (readonly string[])[], narrowMm: readonly number[], motors: readonly Motor[] | undefined) =>
    motors ? motorTable(columns, narrowMm, rows, motors) : { columns: [...columns], widthsMm: [...widthsMm], rows: rows.map((r) => [...r]) };

  if (input.rows.length === 0) {
    ops.push(textOp(0, y, 'No flown array in this report has a pickup position.', 7));
    y += 7 * 1.5;
  } else {
    ops.push(textOp(0, y, 'Soundvision Array Pickup Points', 7, { bold: true }));
    y += 7 * 1.4;
    const t = patched(RIGGING_PICKUP_COLUMNS, RIGGING_PICKUP_WIDTHS_MM, pickupTableRows(input.rows, NOT_STATED), RIGGING_PICKUP_MOTOR_WIDTHS_MM, input.motors?.pickups);
    table(t.columns, t.widthsMm, t.rows, true, RIGGING_PICKUP_LEFT_COLUMNS);
  }
  const heading = (text: string) => {
    y += mm(6);
    ops.push(textOp(0, y, text, 7, { bold: true }));
    y += 7 * 1.4;
  };
  const used = extrasUsed(input.rows);
  if (used) {
    heading(EXTRA_TABLE_TITLE);
    table(EXTRA_TABLE_COLUMNS, EXTRA_TABLE_WIDTHS_MM, extraTableRows(input.rows, NOT_STATED), true, EXTRA_TABLE_LEFT_COLUMNS);
  }
  const points = input.points ?? [];
  if (points.length > 0) {
    heading(POINT_TABLE_TITLE);
    const t = patched(POINT_TABLE_COLUMNS, POINT_TABLE_WIDTHS_MM, points, POINT_TABLE_MOTOR_WIDTHS_MM, input.motors?.points);
    table(t.columns, t.widthsMm, t.rows, true, POINT_TABLE_LEFT_COLUMNS);
  }
  const bridges = input.bridges;
  if (bridges && bridges.rows.length > 0) {
    heading(BRIDGE_TABLE_TITLE);
    const t = patched(bridges.columns, bridges.widthsMm, bridges.rows, bridges.motorWidthsMm ?? bridges.widthsMm, input.motors?.bridges);
    table(t.columns, t.widthsMm, t.rows, true, bridges.leftColumns, bridges.notes ?? []);
  }
  const weights = input.weights ?? [];
  if (weights.length > 0) {
    heading('Array weights');
    table(weightTableColumns(used), weightTableWidthsMm(used), weightTableRows(weights, used, NOT_STATED), true, 1);
  }
  const bridgeWeights = input.bridgeWeights;
  if (bridgeWeights && bridgeWeights.rows.length > 0) {
    heading(BRIDGE_WEIGHTS_TITLE);
    table(bridgeWeights.columns, bridgeWeights.widthsMm, bridgeWeights.rows.map((r) => [...r]), true, bridgeWeights.leftColumns);
  }
  if (input.fixations.length > 0) {
    y += mm(6);
    table(
      RIGGING_FIXATION_COLUMNS,
      RIGGING_FIXATION_WIDTHS_MM,
      input.fixations.map((f) => [f.source, f.name, String(f.x), String(f.y), String(f.z)]),
      true,
    );
  }
  // The footnotes under the tables.
  y += mm(2);
  for (const note of riggingFootnotes(input.typedValues === true, (input.bridges?.rows.length ?? 0) > 0, mirrorWeightNotes(input.rows), summaryRatingNotes(input.rows), input.xAxis)) {
    for (const line of wrap(note, 6.5, false, W, measure)) {
      ops.push(textOp(0, y, line, 6.5));
      y += 6.5 * 1.3;
    }
  }
  // The show notes, last of the content: a small heading, then the text with the person's line breaks kept.
  if (input.notes) {
    y += mm(3);
    ops.push(textOp(0, y, 'Notes', 7, { bold: true }));
    y += 7 * 1.4;
    for (const line of showNoteLines(input.notes, 8, W, measure)) {
      if (line) ops.push(textOp(0, y, line, 8));
      y += 8 * 1.3;
    }
  }

  // The cloud link, under the notes: its QR code on the left, the invitation and the address on the right.
  const links: LinkArea[] = [];
  if (input.cloud) {
    // Set apart from the summary: a space, a rule across the page, then the block.
    y += mm(7);
    ops.push({ op: 'line', x1: 0, y1: y, x2: W, y2: y, width: 0.4, color: '#777777' });
    y += mm(4);
    ops.push(textOp(0, y, CLOUD_LINK_HEADING, 7, { bold: true }));
    y += 7 * 1.4;
    const box = mm(22);
    pushQr(ops, input.cloud.qr, 0, y, box);
    links.push({ x: 0, y, w: box, h: box, url: input.cloud.url });
    const tx = box + mm(3);
    let ty = y + mm(3);
    for (const line of wrap(CLOUD_LINK_LABEL, 8, true, W - tx, measure)) {
      ops.push(textOp(tx, ty, line, 8, { bold: true }));
      ty += 8 * 1.3;
    }
    ty += 2;
    const w = measure(input.cloud.url, 7, false);
    ops.push(textOp(tx, ty, input.cloud.url, 7));
    ops.push({ op: 'line', x1: tx, y1: ty + 7 * 1.1, x2: tx + w, y2: ty + 7 * 1.1, width: 0.4, color: '#000000' });
    links.push({ x: tx, y: ty, w, h: 7 * 1.2, url: input.cloud.url });
    y += box;
  }

  // The approved disclaimer, word for word.
  y += mm(6);
  ops.push({ op: 'line', x1: 0, y1: y, x2: W, y2: y, width: 0.7, color: '#000000' });
  y += mm(2);
  for (const p of smallPrintFor((input.bridges?.rows.length ?? 0) > 0)) {
    const size = 6.5;
    const lead = p.label ? `${p.label} ` : '';
    const indent = lead ? measure(lead, size, true) : 0;
    const lines = wrap(p.text, size, false, W - indent, measure);
    lines.forEach((line, i) => {
      if (i === 0 && lead) ops.push(textOp(0, y, p.label ?? '', size, { bold: true }));
      ops.push(textOp(i === 0 ? indent : 0, y, line, size));
      y += size * 1.25;
    });
    y += mm(1);
  }


  // The QR code at the bottom of the page, in the middle, 30 mm square with its quiet zone, and the address under it.
  y += mm(4);
  const qrSize = mm(30);
  const qx = (W - qrSize) / 2;
  const qy = y;
  pushQr(ops, input.qr, qx, qy, qrSize);
  let cy = qy + qrSize + 2;
  ops.push(textOp(qx + qrSize / 2, cy, 'RigPoint Array Sheet', 5.5, { align: 'center' }));
  cy += 5.5 * 1.2;
  for (const line of wrap(input.qrUrl, 5.5, false, qrSize, measure)) {
    ops.push(textOp(qx + qrSize / 2, cy, line, 5.5, { align: 'center' }));
    cy += 5.5 * 1.2;
  }
  y = cy;

  return { width: W, height: y, ops, links };
}
