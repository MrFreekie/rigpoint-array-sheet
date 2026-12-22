import { describe, expect, it } from 'vitest';
import { suggestedImageName } from '../files/file-name';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, IMAGE_W, layoutCardImage, wrap, type DrawOp } from './array-image';
import { cardContent } from './card-content';
import { CREDIT_TEXT } from './footer';

const ctx = { show: 'Main stage', venue: 'Grand Hall', status: 'issued' as const, revision: 'Rev B', zAxisZero: 'Arena floor' };
const docA = newDoc(parseFixture('a'), 'a.pdf');
const docB = newDoc(parseFixture('b'), 'b.pdf');
const docD = newDoc(parseFixture('d'), 'd.pdf');
const docE = newDoc(parseFixture('e'), 'e.pdf');
const content = (doc: typeof docA, name: string) => cardContent(sheetModel(doc, true).entries.find((e) => e.column.name === name)!, ctx);
const options = { footer: 'Exported 22/10/2026 09:05', draft: false };
const texts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

describe('wrap', () => {
  it('breaks at spaces and keeps every word', () => {
    const lines = wrap('one two three four five six', 10, false, 80, estimateWidth);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe('one two three four five six');
    for (const l of lines) expect(estimateWidth(l, 10, false)).toBeLessThanOrEqual(80);
  });

  it('breaks inside a word that is too long, losing nothing', () => {
    const lines = wrap('x'.repeat(100), 10, false, 80, estimateWidth);
    expect(lines.join('')).toBe('x'.repeat(100));
    for (const l of lines) expect(estimateWidth(l, 10, false)).toBeLessThanOrEqual(80);
  });

  it('gives one empty line for empty text', () => {
    expect(wrap('', 10, false, 80, estimateWidth)).toEqual(['']);
  });

  it('property: wrapping never loses a character', () => {
    for (let n = 1; n < 60; n++) {
      const text = Array.from({ length: n }, (_, i) => 'w'.repeat((i % 9) + 1)).join(' ');
      expect(wrap(text, 12, false, 120, estimateWidth).join(' ')).toBe(text);
    }
  });
});

describe('layoutCardImage', () => {
  it('draws a line of its own that a newer revision replaced the sheet, only when it did', () => {
    const entry = sheetModel(docA, true).entries.find((e) => e.column.name === 'KARA II L Main')!;
    const replaced = layoutCardImage(cardContent(entry, { ...ctx, replaced: true }), options);
    expect(texts(replaced.ops)).toContain('This revision was replaced by a newer one.');
    expect(texts(layoutCardImage(cardContent(entry, ctx), options).ops)).not.toContain('This revision was replaced by a newer one.');
  });

  it('draws every fact and every enclosure row of a flown array', () => {
    const c = content(docA, 'KARA II L Main');
    const layout = layoutCardImage(c, options);
    const t = texts(layout.ops);
    expect(layout.width).toBe(IMAGE_W);
    expect(t).toContain('KARA II L Main');
    // The configuration and the Soundvision group are on the screen card only.
    expect(t).not.toContain('vertical, flown array');
    expect(t.join(' ')).not.toContain('MAINS');
    // The identity is the first line, in bold, above the title.
    const [identity] = layout.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text');
    expect(identity).toMatchObject({ text: 'Main stage', size: 18, bold: true });
    // The venue and the date are rows of their own under the show.
    expect(t.slice(t.indexOf('Main stage'), t.indexOf('Main stage') + 3)).toEqual(['Main stage', 'Venue: Grand Hall', 'Date not typed']);
    expect(t.indexOf('KARA II L Main')).toBeGreaterThan(t.indexOf('Date not typed'));
    expect(t).toContain('Issued Rev B');
    // With no offset in use the Soundvision Z zero is named in the key under the table, and with one it has a line of its own.
    expect(c.zAxisZero).toBeNull();
    expect(t.join(' ')).toContain('Heights are from the Soundvision origin: Arena floor. No build level offset.');
    const offset = cardContent({ ...sheetModel(docA, false).entries.find((e) => e.column.name === 'KARA II L Main')!, offset: { value: 0.5, badField: null } }, ctx);
    expect(texts(layoutCardImage(offset, options).ops)).toContain('Soundvision Z zero: Arena floor');
    for (const [label, value] of c.facts) {
      expect(t).toContain(label);
      expect(t).toContain(value);
    }
    for (const cell of c.columns) expect(t).toContain(cell);
    expect(t.filter((x) => x === 'KARA II')).toHaveLength(15);
    expect(t).toContain('90 On');
    expect(t).toContain(options.footer);
    expect(t).toContain('Created with RigPoint Array Sheet. Find it at https://arraysheet.freekieaudio.uk/');
    expect(CREDIT_TEXT).not.toMatch(/[–—-]\s/);
  });

  it('gets taller with more rows, and every row adds the same height', () => {
    const one = layoutCardImage(content(docA, 'X8 2'), options).height;
    const six = layoutCardImage(content(docA, 'KARA II L Out'), options).height;
    const fifteen = layoutCardImage(content(docA, 'KARA II L Main'), options).height;
    expect(one).toBeLessThan(six);
    expect(six).toBeLessThan(fifteen);
  });

  it('boxes each Soundvision warning with its word', () => {
    const layout = layoutCardImage(content(docA, 'SB28 L Front'), options);
    const t = texts(layout.ops);
    expect(t).toContain('WARNING');
    expect(t).toContain('CAUTION');
    expect(t.filter((x) => x.startsWith('Tipping hazard.'))).toHaveLength(2);
    expect(layout.ops.filter((o) => o.op === 'rect' && o.stroke === '#000' && o.lineWidth === 3)).toHaveLength(2);
  });

  it('does not say when it stands for a mirror image', () => {
    const t = texts(layoutCardImage(content(docA, 'KARA II R Main'), options).ops).join(' ');
    expect(t).not.toContain('mirrored');
  });

  it('watermarks drafts only', () => {
    const draft = layoutCardImage(content(docA, 'X8 2'), { ...options, draft: true });
    expect(texts(draft.ops)).toContain('DRAFT');
    expect(texts(layoutCardImage(content(docA, 'X8 2'), options).ops)).not.toContain('DRAFT');
  });

  it('keeps everything inside the picture', () => {
    for (const [doc, name] of [[docA, 'KARA II L Main'], [docB, 'FL KARA II L'], [docB, 'GS KARA II L'], [docA, 'SB28 L Front'], [docD, 'SB28 L']] as const) {
      const layout = layoutCardImage(content(doc, name), { ...options, footer: 'x '.repeat(120) });
      for (const o of layout.ops) {
        if (o.op === 'text' && o.rotate === undefined) {
          const w = estimateWidth(o.text, o.size, o.bold);
          const left = o.align === 'left' ? o.x : o.align === 'right' ? o.x - w : o.x - w / 2;
          expect(left, o.text).toBeGreaterThanOrEqual(0);
          expect(left + w, o.text).toBeLessThanOrEqual(IMAGE_W + 0.001);
          expect(o.y + o.size, o.text).toBeLessThanOrEqual(layout.height);
        }
        if (o.op === 'line') expect(o.y2).toBeLessThanOrEqual(layout.height);
        if (o.op === 'rect') expect(o.y + o.h).toBeLessThanOrEqual(layout.height);
      }
    }
  });

  it('labels the rows of a stack laid out in columns', () => {
    const t = texts(layoutCardImage(content(docD, 'SB28 L'), options).ops);
    expect(t).toContain('Col #');
    expect(t).toContain('C1 #1');
    expect(t).toContain('C2 #1');
  });

  it('is the same every time', () => {
    const c = content(docB, 'FL KARA II L');
    expect(layoutCardImage(c, options)).toEqual(layoutCardImage(c, options));
  });

  it('leaves out the Panflex and Angle columns when the report has none', () => {
    const t = texts(layoutCardImage(content(docA, 'X8 2'), options).ops);
    expect(t).not.toContain('Panflex');
    expect(t).not.toContain('Angle');
  });
});

describe('image file names', () => {
  it('names the image after the show and the array', () => {
    expect(suggestedImageName('Main stage', 'KARA II L Main')).toBe('Main stage - KARA II L Main.png');
  });

  it('drops the Soundvision extension and unsafe characters', () => {
    expect(suggestedImageName('Example Arena - Example Show.xmlp', 'SB28 L/R')).toBe('Example Arena - Example Show - SB28 L R.png');
  });
});

describe('fixations on the card', () => {
  const stack = content(docE, 'KARA II 2');

  it('turns the printed fixations into one row each, as the report prints them', () => {
    expect(stack.fixations).toEqual([
      ['Fr', '-2.84', '4.6', '1'],
      ['Fl', '-2.16', '4.6', '1'],
      ['Rr', '-2.84', '3.9', '1'],
      ['Rl', '-2.16', '3.9', '1'],
    ]);
    expect(content(docE, 'KS28 4').fixations).toEqual([]);
    expect(content(docA, 'KARA II L Main').fixations).toEqual([]);
  });

  it('draws the heading and every fixation in the image, under the facts and above the enclosures', () => {
    const layout = layoutCardImage(stack, options);
    const t = texts(layout.ops);
    for (const word of ['Fixations from Soundvision origin', 'X (m)', 'Y (m)', 'Z (m)', 'Fr', 'Fl', 'Rr', 'Rl', '-2.84', '-2.16', '4.6', '3.9']) expect(t).toContain(word);
    const at = (text: string) => layout.ops.find((o) => o.op === 'text' && o.text === text) as Extract<DrawOp, { op: 'text' }>;
    expect(at('Fixations from Soundvision origin').y).toBeGreaterThan(at('Azimuth').y);
    expect(at('Fixations from Soundvision origin').y).toBeLessThan(at('Type').y);
  });

  it('puts the text of every table cell at the same depth in its row, in the middle of it', () => {
    const layout = layoutCardImage(stack, options);
    const text = layout.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text' && o.size === 14);
    const rules = layout.ops.filter((o): o is Extract<DrawOp, { op: 'line' }> => o.op === 'line' && o.y1 === o.y2 && (o.color === '#777' || o.color === '#000')).map((o) => o.y1);
    const cells = text.filter((o) => ['Fr', 'KARA II'].includes(o.text));
    expect(cells.length).toBeGreaterThan(1);
    for (const o of cells) {
      const top = Math.max(...rules.filter((y) => y <= o.y));
      // The row is 25 high and a 14 px capital about 10 high: the text starts 7 below the row's top, so about 7 is left under it.
      expect(o.y - top, o.text).toBe(7);
    }
  });

  it('cuts a very long fixation name so it stays in its column', () => {
    const long = { ...docE.result, report: structuredClone(docE.result.report) };
    long.report.sources.find((s) => s.name === 'KARA II 2')!.fixations![0]!.name = 'W'.repeat(80);
    const row = content({ ...docE, result: long }, 'KARA II 2').fixations[0]!;
    expect(row[0]).toBe(`${'W'.repeat(11)}…`);
    expect(row.slice(1)).toEqual(['-2.84', '4.6', '1']);
  });

  it('adds five rows of height, and nothing for a card without fixations', () => {
    const without = layoutCardImage({ ...stack, fixations: [] }, options).height;
    expect(layoutCardImage(stack, options).height - without).toBe(5 * 25 + 14);
    const plain = content(docA, 'X8 2');
    expect(texts(layoutCardImage(plain, options).ops)).not.toContain('Fixations from Soundvision origin');
  });
});
