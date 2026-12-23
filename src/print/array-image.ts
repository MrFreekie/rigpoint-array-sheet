// A PNG of one array's card. The card is laid out as a list of drawing steps (pure, so it can be
// tested without a browser) and then drawn on a canvas. Drawing text on a canvas needs no markup, so
// it works under the strict Content Security Policy.

import { logoFit } from '../files/logo';
import { CART_SHADE } from '../engine/carts';
import { DRAFT_RGBA } from './draft-mark';
import { isNoteColumn } from '../engine/patch';
import { ampIpParts, factColumns, isLeftColumn, KEY_GAP_ABOVE_MM, KEY_GAP_BETWEEN_MM, KEY_LEADING, PATCH_CHIP, patchChip, warningText, type CardContent, type Fact } from './card-content';
import { CREDIT_TEXT } from './footer';
import { identityLines } from './identity-lines';
import { CARD_W_MM } from './layout';

export const IMAGE_W = 640;
const PAD = 28;
/** The gap between the two halves of the facts: 4 mm of the card at this width. */
const FACT_HALF_GAP = 24;
const FONT = "Arial, Helvetica, 'Liberation Sans', sans-serif";

export type DrawOp =
  | { op: 'text'; x: number; y: number; text: string; size: number; bold: boolean; align: 'left' | 'right' | 'center'; color: string; rotate?: number }
  | { op: 'line'; x1: number; y1: number; x2: number; y2: number; width: number; color: string }
  | { op: 'rect'; x: number; y: number; w: number; h: number; fill: string | null; stroke: string | null; lineWidth: number };

export interface ImageLayout {
  width: number;
  height: number;
  ops: DrawOp[];
  images?: { x: number; y: number; w: number; h: number; href: string }[];
}

/** Width of text in pixels at a size. The browser version measures real text; tests use an estimate. */
export type Measure = (text: string, size: number, bold: boolean) => number;

export const estimateWidth: Measure = (text, size, bold) => text.length * size * (bold ? 0.6 : 0.55);

/**
 * Text width in points for a size in points, measured on a canvas in the page's font. This is what the print
 * preview feeds layoutPocketCard, where the PDF feeds it the widths of Helvetica.
 */
export function canvasMeasurePt(): Measure {
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return (t, size, bold) => estimateWidth(t, size, bold);
  return (t, size, bold) => {
    probe.font = canvasFont(size, bold);
    // Text of N points is the same shape as text of N pixels scaled by 3/4 in both directions, so the number measured
    // at N pixels is the width in points.
    return probe.measureText(t).width;
  };
}

function canvasFont(size: number, bold: boolean): string {
  return `${bold ? 'bold ' : ''}${size}px ${FONT}`;
}

/** Text on one line no wider than `max`: cut short with an ellipsis when it is too long. */
export function clipToWidth(text: string, size: number, bold: boolean, max: number, measure: Measure): string {
  if (measure(text, size, bold) <= max) return text;
  let n = text.length - 1;
  while (n > 0 && measure(`${text.slice(0, n).trimEnd()}…`, size, bold) > max) n--;
  return `${text.slice(0, n).trimEnd()}…`;
}

/** Cuts the middle out of text that is wider than `max`, keeping the start and the end, which is where derived names differ. */
export function clipMiddle(text: string, size: number, bold: boolean, max: number, measure: Measure): string {
  if (measure(text, size, bold) <= max) return text;
  const chars = Array.from(text);
  const fits = (keep: number) => {
    const head = Math.ceil(keep / 2);
    return `${chars.slice(0, head).join('').trimEnd()}…${chars.slice(chars.length - (keep - head)).join('').trimStart()}`;
  };
  let keep = chars.length - 1;
  while (keep > 1 && measure(fits(keep), size, bold) > max) keep--;
  return fits(keep);
}

/** Breaks text into lines no wider than `max`, at spaces where possible and inside a word if it is too long. */
export function wrap(text: string, size: number, bold: boolean, max: number, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const trial = line ? `${line} ${word}` : word;
    if (measure(trial, size, bold) <= max) {
      line = trial;
      continue;
    }
    if (line) lines.push(line);
    let rest = word;
    while (measure(rest, size, bold) > max && rest.length > 1) {
      let n = rest.length - 1;
      while (n > 1 && measure(rest.slice(0, n), size, bold) > max) n--;
      lines.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

/** Wraps text that follows a lead on the first line: that line is `firstMax` wide, the rest `max`. The first line may be empty. */
export function wrapAfterLead(text: string, size: number, bold: boolean, firstMax: number, max: number, measure: Measure): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  let first = '';
  let n = 0;
  for (; n < words.length; n++) {
    const trial = first ? `${first} ${words[n]}` : (words[n] as string);
    if (measure(trial, size, bold) > firstMax) break;
    first = trial;
  }
  const rest = words.slice(n).join(' ');
  return rest ? [first, ...wrap(rest, size, bold, max, measure)] : [first];
}

/**
 * The lines of a note for the crew: "Note:" in bold runs into the first line, each line break the person typed starts a new
 * line, and a blank line stays blank. Every printed form of a card wraps the note with this, so they agree.
 */
export function noteLines(note: string, size: number, max: number, measure: Measure, lead = 'Note: '): { text: string; lead: boolean }[] {
  const indent = measure(lead, size, true);
  const out: { text: string; lead: boolean }[] = [];
  note.split(/\r?\n/).forEach((segment, i) => {
    if (i === 0) {
      wrapAfterLead(segment, size, false, max - indent, max, measure).forEach((text, k) => out.push({ text, lead: k === 0 }));
    } else if (segment.trim() === '') {
      out.push({ text: '', lead: false });
    } else {
      wrap(segment, size, false, max, measure).forEach((text) => out.push({ text, lead: false }));
    }
  });
  return out;
}

/** The room for the custom logo on a card image, in layout pixels. */
const IMAGE_LOGO = { w: 160, h: 60 };

interface ImageOptions {
  /** Footer text, e.g. when it was exported. */
  footer: string;
  draft: boolean;
  /** The custom logo, drawn at the top right, or blank. */
  logo?: string;
}

export function layoutCardImage(content: CardContent, options: ImageOptions, measure: Measure = estimateWidth): ImageLayout {
  const inner = IMAGE_W - 2 * PAD;
  const ops: DrawOp[] = [];
  let y = PAD;

  const text = (t: string, size: number, opts: { bold?: boolean; color?: string; x?: number; align?: 'left' | 'right' | 'center'; yy?: number } = {}) =>
    ops.push({ op: 'text', x: opts.x ?? PAD, y: opts.yy ?? y, text: t, size, bold: opts.bold ?? false, align: opts.align ?? 'left', color: opts.color ?? '#000' });
  // The heading lines wrap short of the logo while they are beside it.
  const logo = logoFit(options.logo, IMAGE_LOGO);
  const images = logo ? [{ x: IMAGE_W - PAD - logo.w, y: PAD, w: logo.w, h: logo.h, href: options.logo as string }] : [];
  const logoBottom = logo ? PAD + logo.h : 0;
  const paragraph = (t: string, size: number, opts: { bold?: boolean; color?: string; gap?: number; leading?: number } = {}) => {
    const room = logo && y < logoBottom ? inner - logo.w - 12 : inner;
    for (const line of wrap(t, size, opts.bold ?? false, room, measure)) {
      text(line, size, opts);
      y += Math.round(size * (opts.leading ?? 1.3));
    }
    y += opts.gap ?? 0;
  };

  // The identity first, in bold and large: the show, the venue and the date, in as many lines as it takes, beside the logo if there is one.
  const identityRoom = logo ? inner - logo.w - 12 : inner;
  for (const line of identityLines(content.identity, 18, identityRoom, identityRoom, measure)) {
    text(line, 18, { bold: true });
    y += Math.round(18 * 1.3);
  }
  y += 6;
  paragraph(content.title, 26, { bold: true, gap: 2 });
  if (content.context) paragraph(content.context, 12, { color: '#444', gap: 8 });
  else y += 6;
  y = Math.max(y, logoBottom + (logo ? 8 : 0));

  const box = (lines: { text: string; bold: boolean }[], lineWidth: number) => {
    const size = 12;
    const wrapped = lines.flatMap((l) => wrap(l.text, size, l.bold, inner - 16, measure).map((t) => ({ text: t, bold: l.bold })));
    const h = wrapped.length * Math.round(size * 1.35) + 12;
    ops.push({ op: 'rect', x: PAD, y, w: inner, h, fill: null, stroke: '#000', lineWidth });
    let ty = y + 6;
    for (const l of wrapped) {
      text(l.text, size, { bold: l.bold, x: PAD + 8, yy: ty });
      ty += Math.round(size * 1.35);
    }
    y += h + 8;
  };

  if (content.zAxisZero) {
    paragraph(content.zAxisZero, 12, { color: '#333', gap: 8 });
  }
  if (content.replacedNote) {
    paragraph(content.replacedNote, 12, { color: '#333', gap: 8 });
  }
  if (content.note) {
    const size = 13;
    const leadW = measure('Note: ', size, true);
    for (const line of noteLines(content.note, size, inner, measure)) {
      if (line.lead) text('Note:', size, { bold: true });
      if (line.text) text(line.text, size, { x: PAD + (line.lead ? leadW : 0) });
      y += Math.round(size * 1.3);
    }
    y += 8;
  }
  for (const w of content.warnings) {
    box(
      [
        { text: w.severity, bold: true },
        { text: warningText(w), bold: false },
      ],
      3,
    );
  }

  // Facts: label on the left, value on the right, a light line under each, with the text in the middle of the row. The first groups
  // of rows stand in two halves side by side and the rows with long values run the full width under them, as in the printed card.
  const rowH = 25;
  // Where the text of a table cell starts, from the top of its row: the capitals and figures stand in the middle of the row, as in the printed card.
  const tableTextY = 7;
  const factLineH = 17;
  /** Draws rows from `x0` across `width`, and gives the height they take. A long value wraps in the room the label leaves. */
  const factRows = (rows: readonly Fact[], x0: number, width: number): number => {
    let h = 0;
    for (const [label, value] of rows) {
      const lines = wrap(value, 14, true, width - measure(label, 14, false) - 12, measure);
      const height = rowH + (lines.length - 1) * factLineH;
      text(label, 14, { x: x0, yy: y + h + tableTextY });
      lines.forEach((line, i) => text(line, 14, { bold: true, x: x0 + width, align: 'right', yy: y + h + tableTextY + i * factLineH }));
      ops.push({ op: 'line', x1: x0, y1: y + h + height, x2: x0 + width, y2: y + h + height, width: 1, color: '#bbb' });
      h += height;
    }
    return h;
  };
  const factCols = factColumns(content.facts);
  const halfW = (inner - FACT_HALF_GAP) / 2;
  y += Math.max(factRows(factCols.left, PAD, halfW), factRows(factCols.right, PAD + halfW + FACT_HALF_GAP, halfW));
  y += factRows(factCols.full, PAD, inner);
  y += 14;

  // Fixations: a small table of the positions the report states, when it states any.
  if (content.fixations.length > 0) {
    const numberW = 90;
    const fx = [PAD, IMAGE_W - PAD - 3 * numberW, IMAGE_W - PAD - 2 * numberW, IMAGE_W - PAD - numberW, IMAGE_W - PAD];
    const fixationRow = (cells: string[], header: boolean) => {
      if (header) ops.push({ op: 'rect', x: PAD, y, w: inner, h: rowH, fill: '#e4e4e4', stroke: null, lineWidth: 0 });
      cells.forEach((cell, i) => {
        text(cell, 14, { bold: header || i === 0, x: i === 0 ? PAD + 8 : ((fx[i] ?? PAD) + (fx[i + 1] ?? IMAGE_W - PAD)) / 2, align: i === 0 ? 'left' : 'center', yy: y + tableTextY });
      });
      ops.push({ op: 'line', x1: PAD, y1: y + rowH, x2: IMAGE_W - PAD, y2: y + rowH, width: header ? 2 : 1, color: header ? '#000' : '#777' });
      y += rowH;
    };
    fixationRow(content.fixationColumns, true);
    for (const row of content.fixations) fixationRow(row, false);
    y += 14;
  }

  // Enclosure table. Type takes whatever the other columns leave, which are the widths of the pocket card's table scaled to this image.
  const pxPerMm = inner / CARD_W_MM;
  const widths = content.columns.map((c) => Math.round((content.widthsMm[c] ?? 0) * pxPerMm));
  const typeIndex = content.columns.findIndex(isLeftColumn);
  widths[typeIndex] = inner - widths.reduce((a, b) => a + b, 0);
  const xs = widths.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? PAD) + w], [PAD]);
  // A shaded cart fills its rows right across, Feeder and Way included, as an image has no pencil boxes to keep clear.
  const shadeTo = IMAGE_W - PAD;
  const tableRow = (cells: string[], header: boolean, shaded = false) => {
    // As many lines high as the tallest cell, the Panflex cell of an enclosure with more than one pair. Every other cell sits in the middle.
    const height = rowH * Math.max(...cells.map((c) => c.split('\n').length));
    const middle = y + (height - rowH) / 2;
    if (header) ops.push({ op: 'rect', x: PAD, y, w: inner, h: height, fill: '#e4e4e4', stroke: null, lineWidth: 0 });
    else if (shaded) ops.push({ op: 'rect', x: PAD, y: y + 1, w: shadeTo - PAD, h: height - 1, fill: CART_SHADE, stroke: null, lineWidth: 0 });
    cells.forEach((cell, i) => {
      const left = i === typeIndex;
      const x0 = xs[i] ?? PAD;
      const x1 = xs[i + 1] ?? IMAGE_W - PAD;
      const chip = header ? null : patchChip(content.columns[i] ?? '', cell);
      const lines = cell.split('\n');
      if (lines.length > 1) {
        lines.forEach((line, k) => {
          if (k > 0) ops.push({ op: 'line', x1: x0, y1: y + k * rowH, x2: x1, y2: y + k * rowH, width: 1, color: '#777' });
          text(line, 14, { x: (x0 + x1) / 2, align: 'center', yy: y + k * rowH + tableTextY });
        });
        return;
      }
      if (chip) {
        const w = Math.round(PATCH_CHIP.widthMm * pxPerMm);
        const h = Math.round((PATCH_CHIP.heightPt / 10.546875) * rowH);
        ops.push({ op: 'rect', x: (x0 + x1) / 2 - w / 2, y: y + (height - h) / 2, w, h, fill: chip.fill, stroke: chip.outline, lineWidth: chip.outline ? 1.5 : 0 });
        if (cell !== '') text(cell, 14, { bold: true, color: chip.text, x: (x0 + x1) / 2, align: 'center', yy: middle + tableTextY });
        return;
      }
      const bold = header || i === 0;
      // An Amp IP with the prefix in smaller type before it, when both fit the column. The prefix is the first thing to go.
      if (!header && content.columns[i] === 'Amp IP' && content.ampPrefix !== '' && cell !== '') {
        const parts = ampIpParts(cell, content.ampPrefix, x1 - x0, 14, measure);
        if (parts.prefix !== '') {
          const left0 = (x0 + x1) / 2 - (parts.prefixWidth + parts.gap + parts.valueWidth) / 2;
          text(parts.prefix, parts.prefixSize, { x: left0, align: 'left', yy: middle + tableTextY + 0.8 * (14 - parts.prefixSize) });
          text(cell, 14, { x: left0 + parts.prefixWidth + parts.gap, align: 'left', yy: middle + tableTextY });
          return;
        }
      }
      text(left || (!header && isNoteColumn(content.columns[i] ?? '')) ? clipToWidth(cell, 14, bold, x1 - x0 - 16, measure) : cell, 14, { bold, x: left ? x0 + 8 : (x0 + x1) / 2, align: left ? 'left' : 'center', yy: middle + tableTextY });
    });
    ops.push({ op: 'line', x1: PAD, y1: y + height, x2: IMAGE_W - PAD, y2: y + height, width: header ? 2 : 1, color: header ? '#000' : '#777' });
    y += height;
  };
  tableRow(content.columns, true);
  content.rows.forEach((row, i) => tableRow(row, false, content.cartShade[i] === true));
  // The notes under the table, spaced as the card is (KEY_LEADING and the gaps in card-content.ts), at the image's scale (pxPerMm).
  y += Math.round(KEY_GAP_ABOVE_MM * pxPerMm);
  if (content.key) paragraph(content.key, 12, { color: '#333', leading: KEY_LEADING });
  if (content.panflexNote) {
    y += Math.round(KEY_GAP_BETWEEN_MM * pxPerMm);
    paragraph(content.panflexNote, 12, { color: '#333', leading: KEY_LEADING });
  }

  // Footer: when the card was exported.
  for (const line of wrap(options.footer, 11, false, inner, measure)) {
    text(line, 11, { color: '#333' });
    y += 15;
  }
  text(CREDIT_TEXT, 11, { color: '#333' });
  y += 15;
  y += PAD - 10;

  const height = Math.max(y, 200);
  if (options.draft) {
    ops.push({
      op: 'text', x: IMAGE_W / 2, y: height / 2 - 60, text: 'DRAFT', size: 150, bold: true, align: 'center', color: DRAFT_RGBA, rotate: -35,
    });
  }
  return { width: IMAGE_W, height, ops, images };
}

/** Pictures are decoded before drawing, which cannot wait. */
async function loadImages(layout: ImageLayout) {
  const loaded = await Promise.all(
    (layout.images ?? []).map(async (at) => {
      const img = new Image();
      img.src = at.href;
      // A damaged picture in an opened file is left out; it must not stop the image.
      return img.decode().then(
        () => ({ ...at, img }),
        () => null,
      );
    }),
  );
  return loaded.filter((p) => p !== null);
}

/** Draws a layout on a canvas context. Text is drawn from its top edge. */
function drawLayout(ctx: CanvasRenderingContext2D, layout: ImageLayout): void {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.textBaseline = 'top';
  for (const o of layout.ops) {
    if (o.op === 'rect') {
      if (o.fill) {
        ctx.fillStyle = o.fill;
        ctx.fillRect(o.x, o.y, o.w, o.h);
      }
      if (o.stroke) {
        ctx.strokeStyle = o.stroke;
        ctx.lineWidth = o.lineWidth;
        ctx.strokeRect(o.x + o.lineWidth / 2, o.y + o.lineWidth / 2, o.w - o.lineWidth, o.h - o.lineWidth);
      }
    } else if (o.op === 'line') {
      ctx.strokeStyle = o.color;
      ctx.lineWidth = o.width;
      ctx.beginPath();
      ctx.moveTo(o.x1, o.y1 + 0.5);
      ctx.lineTo(o.x2, o.y2 + 0.5);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.font = canvasFont(o.size, o.bold);
      ctx.fillStyle = o.color;
      ctx.textAlign = o.align;
      if (o.rotate) {
        ctx.translate(o.x, o.y + o.size / 2);
        ctx.rotate((o.rotate * Math.PI) / 180);
        ctx.fillText(o.text, 0, -o.size / 2);
      } else {
        ctx.fillText(o.text, o.x, o.y);
      }
      ctx.restore();
    }
  }
}

/** A PNG of a layout, at twice its size so it stays sharp on a phone. The layout is made with a measure of real text. */
export async function layoutImageBlob(make: (measure: Measure) => ImageLayout, scale = 2): Promise<Blob> {
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) throw new Error('This browser cannot draw images.');
  const measure: Measure = (t, size, bold) => {
    probe.font = canvasFont(size, bold);
    return probe.measureText(t).width;
  };
  const layout = make(measure);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(layout.width * scale);
  canvas.height = Math.round(layout.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw images.');
  ctx.scale(scale, scale);
  const pictures = await loadImages(layout);
  drawLayout(ctx, layout);
  for (const p of pictures) ctx.drawImage(p.img, p.x, p.y, p.w, p.h);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be made.'))), 'image/png');
  });
}

/** A PNG of the card, at twice the layout size so it stays sharp on a phone. */
export function cardImageBlob(content: CardContent, options: ImageOptions, scale = 2): Promise<Blob> {
  return layoutImageBlob((measure) => layoutCardImage(content, options, measure), scale);
}
