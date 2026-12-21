// Carts on the printed outputs: which rows are shaded, in the card content, the PDF drawing steps and the PNG, and that shading
// changes nothing about a card's height. Also the colour of the band.

import { describe, expect, it } from 'vitest';
import { CART_SHADE, defaultCartSizes } from '../engine/carts';
import { printerLuma } from '../engine/patch';
import { withCartSize } from '../testing/carts';
import { parseFixture } from '../testing/fixtures';
import { cartsOf, newDoc, withCartBreak, withCartSizes, withDeleted, withPrinted, type Doc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth, layoutCardImage, type DrawOp } from './array-image';
import { cardContent, CARD_TABLE_WIDTHS_MM, systemCartsLine } from './card-content';
import { layoutPocketCard, layoutRiggingPage, PT_PER_MM } from './pdf-layout';

const ctx = { show: 'Main stage', venue: 'Grand Hall', status: 'issued' as const, revision: 'Rev B', zAxisZero: 'Arena floor' };
const doc = (name: 'a' | 'c'): Doc => newDoc(parseFixture(name), `${name}.pdf`);
const entryOf = (d: Doc, name: string) => sheetModel(d, true).entries.find((e) => e.column.name === name)!;
/** The document with a size of 24 for every model that has none, so a model is counted as the blocks it is made of. */
const sizedAll = (d: Doc): Doc => {
  const sizes = defaultCartSizes();
  for (const s of d.result.report.sources) for (const c of s.cabinets) if (!sizes.some((z) => z.type.toLowerCase() === c.type.trim().toLowerCase())) sizes.push({ type: c.type.trim(), size: 24 });
  return withCartSizes(d, sizes);
};
const mm = (n: number) => n * PT_PER_MM;
type Rect = Extract<DrawOp, { op: 'rect' }>;
const bands = (ops: DrawOp[]): Rect[] => ops.filter((o): o is Rect => o.op === 'rect' && o.fill === CART_SHADE);

describe('the shading of a card', () => {
  it('is one flag for each row: every other cart, counted from the top, the first one white', () => {
    const content = cardContent(entryOf(doc('a'), 'KARA II L Main'), ctx);
    expect(content.cartShade).toHaveLength(15);
    expect(content.cartShade).toEqual([...Array(3).fill(false), ...Array(3).fill(true), ...Array(3).fill(false), ...Array(3).fill(true), ...Array(3).fill(false)]);
  });

  it('is all white for an array that is one block, so the card looks as it did before carts', () => {
    const d = withCartSizes(doc('a'), []);
    expect(cardContent(entryOf(d, 'KARA II L Main'), ctx).cartShade.every((s) => !s)).toBe(true);
    expect(cardContent(entryOf(doc('a'), 'SB28 L Front'), ctx).cartShade).toEqual([false]);
  });

  it('follows a hand cut array', () => {
    const d = withCartSize(doc('a'), 0, 5);
    const shade = cardContent(entryOf(d, 'KARA II L Main'), ctx).cartShade;
    expect(shade.filter(Boolean)).toHaveLength(5);
    expect(shade.slice(5, 10).every(Boolean)).toBe(true);
  });

  it('breaks at a change of type, then cuts each type by its own size', () => {
    const d = doc('c');
    const name = d.result.report.sources.find((s) => new Set(s.cabinets.map((c) => c.type)).size > 1)!.name;
    const i = d.result.report.sources.findIndex((s) => s.name === name);
    expect(cartsOf(d, i).forced.length).toBeGreaterThan(0);
  });
});

describe('the shaded rows in the PDF', () => {
  const laid = (d: Doc, name: string) => layoutPocketCard(cardContent(entryOf(d, name), ctx), estimateWidth);

  it('are one rectangle for each shaded row, filled #ebebeb, from the left edge to the first patch column', () => {
    const l = laid(doc('a'), 'KARA II L Main');
    const rects = bands(l.ops);
    expect(rects).toHaveLength(6);
    const content = cardContent(entryOf(doc('a'), 'KARA II L Main'), ctx);
    const feeder = content.columns.indexOf('Feeder');
    const widths = content.columns.map((c) => mm(CARD_TABLE_WIDTHS_MM[c] ?? 0));
    const type = content.columns.indexOf('Type');
    widths[type] = l.width - widths.reduce((n, w) => n + w, 0);
    const edge = widths.slice(0, feeder).reduce((n, w) => n + w, 0);
    for (const r of rects) {
      expect(r.x).toBe(0);
      expect(r.w).toBeCloseTo(edge, 6);
      expect(r.stroke).toBeNull();
    }
    expect(feeder).toBeGreaterThan(0);
  });

  it('stop short of the Feeder and Way cells, so the chips and the pencil boxes stay on white', () => {
    const l = laid(doc('a'), 'KARA II L Main');
    const boxes = l.ops.filter((o): o is Rect => o.op === 'rect' && o.fill === '#ffffff' && o.w < mm(5));
    expect(boxes).toHaveLength(30);
    for (const band of bands(l.ops)) for (const box of boxes) expect(box.x).toBeGreaterThanOrEqual(band.x + band.w);
  });

  it('are drawn before the text of the row, so the shading never covers a value', () => {
    const l = laid(doc('a'), 'KARA II L Main');
    const firstText = l.ops.findIndex((o) => o.op === 'text' && o.text === 'KARA II');
    for (const band of bands(l.ops)) expect(l.ops.indexOf(band)).toBeGreaterThan(-1);
    const shadedRowTop = bands(l.ops)[0]!.y;
    const textAtRow = l.ops.findIndex((o) => o.op === 'text' && o.text === 'KARA II' && o.y >= shadedRowTop && o.y < shadedRowTop + 10);
    expect(l.ops.indexOf(bands(l.ops)[0]!)).toBeLessThan(textAtRow);
    expect(firstText).toBeGreaterThan(-1);
  });

  it('draw nothing for an array that is one block', () => {
    expect(bands(laid(withCartSizes(doc('a'), []), 'KARA II L Main').ops)).toHaveLength(0);
    expect(bands(laid(doc('a'), 'SB28 L Front').ops)).toHaveLength(0);
  });

  it('leave the height of a card exactly as it was, auto or hand cut, and a card with no counted model is one row shorter', () => {
    const base = laid(doc('a'), 'KARA II L Main').height;
    expect(laid(withCartBreak(doc('a'), 0, 4), 'KARA II L Main').height).toBe(base);
    // With no size there is no Carts row, so the card is one fact row shorter.
    expect(laid(withCartSizes(doc('a'), []), 'KARA II L Main').height).toBeCloseTo(base - 10.546875, 5);
    const c = doc('c');
    expect(laid(withCartBreak(c, 0, 4), 'K2 Left').height).toBe(laid(c, 'K2 Left').height);
  });
});

describe('the shaded rows in the PNG', () => {
  it('are #ebebeb across the whole row, Feeder and Way included, one for each shaded row', () => {
    const content = cardContent(entryOf(doc('a'), 'KARA II L Main'), ctx);
    const img = layoutCardImage(content, { footer: 'footer', draft: false }, estimateWidth);
    const rects = bands(img.ops as DrawOp[]);
    expect(rects).toHaveLength(6);
    const first = rects[0]!;
    for (const r of rects) {
      expect(r.x).toBe(first.x);
      expect(r.w).toBe(first.w);
    }
    expect(first.x + first.w).toBe(img.width - first.x);
    // With no size there is no Carts row, so the image is one row shorter and nothing else changes.
    expect(layoutCardImage(cardContent(entryOf(withCartSizes(doc('a'), []), 'KARA II L Main'), ctx), { footer: 'footer', draft: false }, estimateWidth).height).toBeLessThan(img.height);
  });
});

describe('the colour of the band', () => {
  const luma = printerLuma;

  it('is a neutral grey, 20 steps of printer luma below white, and 7 above the header grey', () => {
    expect(CART_SHADE).toBe('#ebebeb');
    expect(Math.round(luma(CART_SHADE))).toBe(235);
    expect(255 - luma(CART_SHADE)).toBeGreaterThanOrEqual(20);
    expect(luma(CART_SHADE) - luma('#e4e4e4')).toBeGreaterThan(5);
  });

  it('keeps black text legible on it: at least 15 to 1', () => {
    const channel = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const n = parseInt(CART_SHADE.slice(1), 16);
    const lum = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
    expect((lum + 0.05) / 0.05).toBeGreaterThan(15);
  });
});

const cartsOfCard = (d: Doc, name: string) => cardContent(entryOf(d, name), ctx).facts.find(([label]) => label === 'Carts')?.[1];
const systemLine = (d: Doc, mirrors = false) => systemCartsLine(sheetModel(d, mirrors));
const indexOf = (d: Doc, name: string) => d.result.report.sources.findIndex((x) => x.name === name);

describe('the carts line of a card', () => {
  it('counts the carts of the array: 5 KARA II carts for 15 enclosures on threes', () => {
    expect(cartsOfCard(doc('a'), 'KARA II L Main')).toBe('5 KARA II carts (3 + 3 + 3 + 3 + 3)');
  });

  it('counts only a model with a size in Settings: with none the card has no Carts row, and with one it counts the blocks', () => {
    expect(cartsOfCard(doc('a'), 'SB28 L Front')).toBeUndefined();
    expect(cardContent(entryOf(doc('a'), 'SB28 L Front'), ctx).facts.some(([label]) => label === 'Carts')).toBe(false);
    expect(cartsOfCard(withCartSizes(doc('a'), [...defaultCartSizes(), { type: 'SB28', size: 2 }]), 'SB28 L Front')).toBe('1 SB28 cart');
    expect(cartsOfCard(withCartSizes(doc('a'), [{ type: 'SB28', size: 1 }]), 'KARA II L Main')).toBeUndefined();
  });

  it('counts by model within one array, a part cart as a cart', () => {
    expect(cartsOfCard(sizedAll(doc('c')), 'KS28 1')).toBe('2 KS28 carts plus 1 KS28_C cart (1 + 1 + 1)');
    expect(cartsOfCard(doc('c'), 'K2 SL')).toBe('2 K2 carts (4 + 2)');
    const four = withCartSize(doc('a'), indexOf(doc('a'), 'KARA II L Main'), 4);
    expect(cartsOfCard(four, 'KARA II L Main')).toBe('4 KARA II carts (4 + 4 + 4 + 3)');
  });

  it('follows a hand cut array, and counts one cart when the array fits one cart', () => {
    expect(cartsOfCard(withCartBreak(doc('a'), indexOf(doc('a'), 'KARA II L Main'), 4), 'KARA II L Main')).toBe('6 KARA II carts (3 + 1 + 2 + 3 + 3 + 3)');
    expect(cartsOfCard(withCartSizes(doc('a'), [{ type: 'KARA II', size: 24 }]), 'KARA II L Main')).toBe('1 KARA II cart');
  });

  it('is the last of the facts, and a card that stands for a pair counts its own array only', () => {
    const facts = cardContent(entryOf(doc('a'), 'KARA II L Main'), ctx).facts;
    expect(facts[facts.length - 1]).toEqual(['Carts', '5 KARA II carts (3 + 3 + 3 + 3 + 3)']);
    const hand = withCartSize(doc('a'), indexOf(doc('a'), 'KARA II L Main'), 5);
    expect(cartsOfCard(hand, 'KARA II L Main')).toBe('3 KARA II carts (5 + 5 + 5)');
  });

  it('is left out when the array has no enclosure table', () => {
    const entry = entryOf(doc('a'), 'KARA II L Main');
    const none = { ...entry, column: { ...entry.column, rows: [] }, carts: { ...entry.carts, breaks: [], counts: [], shade: [], groups: [] } };
    expect(cardContent(none, ctx).facts.some(([label]) => label === 'Carts')).toBe(false);
  });

  it('gives the split alone for a hand cut array of a model with no size, so the carts survive a black and white copy', () => {
    const hand = withCartBreak(withCartSizes(doc('a'), []), indexOf(doc('a'), 'KARA II L Main'), 5);
    expect(cartsOfCard(hand, 'KARA II L Main')).toBe('5 + 10');
    expect(cartsOfCard(withCartSizes(doc('a'), []), 'KARA II L Main')).toBeUndefined();
  });

  it('is in the PDF and in the PNG, from the same content', () => {
    const content = cardContent(entryOf(doc('a'), 'KARA II L Main'), ctx);
    const text = (ops: DrawOp[]) => ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text').map((o) => o.text);
    expect(text(layoutPocketCard(content, estimateWidth).ops)).toEqual(expect.arrayContaining(['Carts', '5 KARA II carts (3 + 3 + 3 + 3 + 3)']));
    expect(text(layoutCardImage(content, { footer: 'footer', draft: false }, estimateWidth).ops as DrawOp[])).toEqual(expect.arrayContaining(['Carts', '5 KARA II carts (3 + 3 + 3 + 3 + 3)']));
  });

  it('costs one row of a card, the same as any other fact', () => {
    const content = cardContent(entryOf(doc('a'), 'KARA II L Main'), ctx);
    const without = { ...content, facts: content.facts.filter(([label]) => label !== 'Carts') };
    const step = layoutPocketCard(content, estimateWidth).height - layoutPocketCard(without, estimateWidth).height;
    expect(step).toBeCloseTo(10.546875, 5);
  });
});

describe('the carts of the system', () => {
  it('counts every array by model and says it includes the mirrored arrays', () => {
    expect(systemLine(sizedAll(doc('a')))).toBe('Carts in the system: 14 KARA II carts, 4 SB28 carts, 6 X8 carts, 4 X12 carts. Includes mirrored arrays.');
  });

  it('counts only the models that have a size in Settings, and leaves the others out of the total', () => {
    expect(systemLine(doc('a'))).toBe('Carts in the system: 14 KARA II carts. Includes mirrored arrays.');
    expect(systemLine(withCartSizes(doc('a'), [...defaultCartSizes(), { type: 'X8', size: 24 }]))).toBe('Carts in the system: 14 KARA II carts, 6 X8 carts. Includes mirrored arrays.');
    expect(systemLine(withCartSizes(doc('a'), []))).toBeNull();
  });

  it('is the same whether the mirrored arrays are shown or hidden, because both sides are built', () => {
    expect(systemLine(doc('a'), true)).toBe(systemLine(doc('a'), false));
    expect(systemLine(doc('c'), true)).toBe(systemLine(doc('c'), false));
    expect(systemLine(sizedAll(doc('c')))).toBe('Carts in the system: 6 K1 carts, 12 KS28 carts, 6 KS28_C carts, 10 K2 carts, 4 KARA II carts, 2 A15 FOCUS carts, 2 X15 HiQ carts. Includes mirrored arrays.');
  });

  it('counts a pair twice from the card that stands for it, and each card of a pair when both are shown', () => {
    const hand = withCartSize(doc('a'), indexOf(doc('a'), 'KARA II L Main'), 5);
    // Hidden: the shown card is cut in 3 and stands for both sides, 3 + 3 and the Out pair 2 + 2. Shown: the mirror keeps its own 5.
    expect(systemLine(hand, false)).toContain('10 KARA II carts');
    expect(systemLine(hand, true)).toContain('12 KARA II carts');
  });

  it('does not depend on what is chosen for printing', () => {
    let d = doc('a');
    d.result.report.sources.forEach((_, i) => (d = withPrinted(d, i, false)));
    expect(systemLine(d)).toBe(systemLine(doc('a')));
  });

  it('leaves out an array that is deleted, and the mirror then counts as one', () => {
    expect(systemLine(withDeleted(doc('a'), indexOf(doc('a'), 'KARA II L Main'), true))).toContain('9 KARA II carts');
  });

  it('does not say mirrored when no pair is left, and is null when there are no carts', () => {
    let one = doc('a');
    for (const [i, s] of one.result.report.sources.entries()) if (s.name !== 'X8 2') one = withDeleted(one, i, true);
    expect(systemLine(sizedAll(one))).toBe('Carts in the system: 1 X8 cart.');
    expect(systemLine(sizedAll(withDeleted(one, indexOf(one, 'X8 2'), true)))).toBeNull();
    expect(systemLine(one)).toBeNull();
  });

  it('is one line on the rigging summary page, under the show line', () => {
    const line = systemLine(doc('a'));
    const base = { rows: [], fixations: [], subtitle: 'Main stage', notes: '', qr: [[true]], qrUrl: 'https://example.com/' };
    const withLine = layoutRiggingPage({ ...base, carts: line }, estimateWidth);
    const without = layoutRiggingPage(base, estimateWidth);
    const text = withLine.ops.filter((o): o is Extract<DrawOp, { op: 'text' }> => o.op === 'text').map((o) => o.text);
    expect(text.join(' ')).toContain('Carts in the system: 14 KARA II carts');
    expect(withLine.height - without.height).toBeGreaterThan(8 * 1.25 - 0.001);
    expect(layoutRiggingPage({ ...base, carts: null }, estimateWidth)).toEqual(without);
  });
});
