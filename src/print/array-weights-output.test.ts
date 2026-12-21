// One array weight on every output: the screen card, the print view, the PDF, the images, the plot and the rigging summary
// all take it from arrayWeights, so they agree even when a report's motor loads do not add up to its total.

import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { arrayWeights, riggingWeights, weightTableRows } from '../engine/sheet';
import { parseFixture } from '../testing/fixtures';
import { ArrayCard } from '../ui/ArrayCard';
import { NOT_STATED } from '../ui/format';
import { extraFromFor, extraKgFor, sheetModel } from '../ui/sheet-model';
import { newDoc, withExtra, type Doc } from '../ui/document';
import { estimateWidth, layoutCardImage, type DrawOp } from './array-image';
import { CARD_FOOTNOTE, cardContent, cardKey, FIXATION_KEY, mirrorNoteText, weightFacts } from './card-content';
import { layoutPocketCard, layoutRiggingPage } from './pdf-layout';
import { plotContent } from './plot-input';
import { qrMatrix } from './qr';
import { MISSING_FIGURE_SENTENCE } from './small-print';

const ctx = { show: 'Main stage', venue: 'Grand Hall', status: 'issued' as const, revision: 'Rev B', zAxisZero: '' };
const texts = (ops: DrawOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

/** Fixture B with its two-motor array stating a total of 300 kg and motor loads of 100 and 50 kg, which do not add up to it, and 10 and 5 kg typed on the pickups. */
function unevenDoc(typed = true): { doc: Doc; index: number } {
  const doc = newDoc(parseFixture('b'), 'b.pdf');
  const index = doc.result.report.sources.findIndex((s) => s.name === 'FL KARA II L');
  const source = doc.result.report.sources[index]!;
  source.weights.total = 300;
  source.weights.frontMotorLoad = 100;
  source.weights.rearMotorLoad = 50;
  if (!typed) return { doc, index };
  return { doc: withExtra(withExtra(doc, index, 'front', '10'), index, 'rear', '5'), index };
}

describe('the array weight, the additional weight and the total', () => {
  it('are the report total, the typed sum and their sum for the plot and the summary, and the card shows the report total only', () => {
    const { doc, index } = unevenDoc();
    const model = sheetModel(doc, false);
    const entry = model.entries.find((e) => e.index === index)!;
    expect(entry.weights).toEqual({ array: 300, additional: 15, typed: true, total: 315 });
    const c = cardContent(entry, ctx);
    expect(c.facts.slice(0, 3)).toEqual([['Weight', '300 kg'], ['Front motor load', '100 kg'], ['Rear motor load', '50 kg']]);
  });

  it('are the same on the plot and the rigging summary', () => {
    const { doc, index } = unevenDoc();
    const model = sheetModel(doc, false);
    const plot = plotContent(doc, model)!;
    expect(plot.arrays.find((a) => a.index === index)).toMatchObject({ totalWeight: 315, typedTotal: true });
    const weights = riggingWeights(model.sources, model.live, extraKgFor(doc, model), extraFromFor(model));
    const w = weights.find((x) => x.source === 'FL KARA II L')!;
    expect(w).toMatchObject({ array: 300, additional: 15, typed: true, total: 315 });
    expect(weightTableRows([w], true, NOT_STATED)).toEqual([['FL KARA II L', '300', '15*', '315*']]);
  });

  it('read 0 and no star when nothing is typed, and the total is the array weight, which is all the card says', () => {
    const { doc, index } = unevenDoc(false);
    const model = sheetModel(doc, false);
    const entry = model.entries.find((e) => e.index === index)!;
    expect(entry.weights).toEqual({ array: 300, additional: 0, typed: false, total: 300 });
    expect(cardContent(entry, ctx).facts.slice(0, 1)).toEqual([['Weight', '300 kg']]);
    const plot = plotContent(doc, model)!;
    expect(plot.arrays.find((a) => a.index === index)).toMatchObject({ totalWeight: 300 });
    expect(plot.arrays.find((a) => a.index === index)?.typedTotal).toBeUndefined();
  });

  it('give the card a dash for the array weight when the report states none, and never a typed weight', () => {
    // The report's own figure, the one the plot and the summary print, and not that figure rounded.
    expect(weightFacts(arrayWeights(414.236, []))).toEqual([['Weight', '414.236 kg']]);
    expect(weightFacts(arrayWeights(414.236, [10]))).toEqual([['Weight', '414.236 kg']]);
    expect(weightFacts({ array: null, additional: 0, typed: false, total: null })).toEqual([['Weight', NOT_STATED]]);
    expect(weightFacts({ array: null, additional: 12.5, typed: true, total: null })).toEqual([['Weight', NOT_STATED]]);
  });

  it('count a typed 0 as typed in the engine, and the card still says the array weight', () => {
    const { doc, index } = unevenDoc();
    const zero = withExtra(withExtra(doc, index, 'front', '0'), index, 'rear', '');
    const entry = sheetModel(zero, false).entries.find((e) => e.index === index)!;
    expect(entry.weights).toEqual({ array: 300, additional: 0, typed: true, total: 300 });
    expect(weightFacts(entry.weights)).toEqual([['Weight', '300 kg']]);
  });
});

describe('the screen card', () => {
  it('shows the same weight line, the key and the footnote as the printed card, with a weight typed for the pickups', () => {
    const { doc, index } = unevenDoc();
    const entry = sheetModel(doc, false).entries.find((e) => e.index === index)!;
    const html = renderToStaticMarkup(
      createElement(ArrayCard, {
        column: entry.column, weights: entry.weights, offsetText: '', offsetBad: false, onOffset: () => {}, titleText: '', reportName: entry.reportName, onTitle: () => {}, note: '', onNote: () => {},
        printed: true, onPrinted: () => {}, onPlot: true, onOnPlot: () => {}, markers: { front: { shape: 'one' }, rear: { shape: 'one' } }, onMarker: () => {}, extras: { front: '10', rear: '5' }, onExtra: () => {},
        depth: '', onDepth: () => {}, symbolValues: { two: '2 t', one: '1 t', half: '0.5 t', quarter: '0.25 t' }, patch: [], onPatch: () => {}, carts: { breaks: [], manual: false, groups: [entry.column.rows.length], counts: [], forced: [] }, onCartBreak: () => {}, onCartReset: () => {},
      }),
    );
    for (const [label, value] of weightFacts(entry.weights)) expect(html).toContain(`<dt>${label}</dt><dd>${value}</dd>`);
    expect(html).toContain('<dt>Weight</dt><dd>300 kg</dd>');
    expect(html).not.toContain('additional =');
    expect(html).toContain(cardKey(false, '', entry.column.fixations.length > 0));
    expect(html).toContain(CARD_FOOTNOTE);
  });
});

describe('the key and the footnote of a card', () => {
  const entry = () => sheetModel(unevenDoc().doc, false).entries.find((e) => e.column.name === 'FL KARA II L')!;

  it('say what the heights are measured from and what a dash means, and have no line about stars as no figure on a card is starred', () => {
    const e = entry();
    const c = cardContent(e, ctx);
    expect(c.key).toBe(cardKey(e.offset.value !== 0, ctx.zAxisZero, e.column.fixations.length > 0));
    expect(c.footnote).toBe(MISSING_FIGURE_SENTENCE);
    expect(c.key).not.toContain('marks a figure typed');
    expect(c.footnote).toContain('dash');
  });

  it('name the Soundvision origin and its Z zero when no offset is typed, and the build level when one is', () => {
    expect(cardKey(false, 'Arena floor')).toBe('Heights are from the Soundvision origin: Arena floor. No build level offset.');
    expect(cardKey(false, '  ')).toBe('Heights are from the Soundvision origin: not stated. No build level offset.');
    expect(cardKey(true, 'Arena floor')).toBe('Heights are from the build level: the Soundvision height less the build level offset.');
    expect(cardKey(false, 'x', true)).toBe(`${cardKey(false, 'x')} ${FIXATION_KEY}`);
    expect(FIXATION_KEY).toBe('Fr, Fl, Rr and Rl are the fixation names in the Soundvision report. The app does not say which side they are seen from.');
  });

  it('puts the Build level offset row directly above the heights, and keeps the key on the build level when the offset typed cannot be read', () => {
    const e = entry();
    const typed = cardContent({ ...e, offset: { ...e.offset, value: 0.5 } }, ctx);
    const labels = typed.facts.map((f) => f[0]);
    expect(labels[labels.indexOf('Top height') - 1]).toBe('Build level offset');
    expect(cardContent({ ...e, offset: { ...e.offset, value: 0 } }, ctx).facts.map((f) => f[0])).not.toContain('Build level offset');
    const red = cardContent({ ...e, offset: { ...e.offset, value: null } }, ctx);
    expect(red.facts.find((f) => f[0] === 'Build level offset')?.[1]).toBe(NOT_STATED);
    expect(red.key).toContain('Heights are from the build level');
    expect(red.key).not.toContain('No build level offset');
  });

  it('puts the Soundvision Z zero on its own line only when an offset is in use, as the key names it otherwise', () => {
    const e = entry();
    const named = { ...ctx, zAxisZero: 'Arena floor' };
    expect(cardContent({ ...e, offset: { ...e.offset, value: 0 } }, named).zAxisZero).toBeNull();
    const c = cardContent({ ...e, offset: { ...e.offset, value: 0.5 } }, named);
    expect(c.zAxisZero).toBe('Soundvision Z zero: Arena floor');
    expect(c.key).toContain('Heights are from the build level');
  });

  it('are drawn under the table of the PDF card and the card image', () => {
    const c = cardContent(entry(), ctx);
    const pdf = layoutPocketCard(c, estimateWidth);
    const lines = (ops: DrawOp[]) => texts(ops).join(' ');
    expect(lines(pdf.ops)).toContain('No build level offset');
    expect(lines(pdf.ops)).toContain(MISSING_FIGURE_SENTENCE);
    const image = layoutCardImage(c, { footer: 'footer', draft: false });
    expect(lines(image.ops)).toContain('No build level offset');
    expect(lines(image.ops)).toContain(MISSING_FIGURE_SENTENCE);
    // The last table row comes before the key.
    const lastRow = pdf.ops.filter((o) => o.op === 'text' && o.text === 'FL KARA II L').length;
    expect(lastRow).toBeGreaterThan(0);
    const keyY = Math.min(...pdf.ops.flatMap((o) => (o.op === 'text' && c.key.startsWith(o.text) ? [o.y] : [])));
    const lastLine = Math.max(...pdf.ops.flatMap((o) => (o.op === 'line' ? [o.y1] : [])));
    expect(keyY).toBeGreaterThan(lastLine - 0.01);
  });
});

describe('the mirror line and the report name of a card', () => {
  const docA = () => newDoc(parseFixture('a'), 'a.pdf');
  const left = (doc: Doc) => doc.result.report.sources.findIndex((s) => s.name === 'KARA II L Main');

  it('are the screen card\'s own: the plain line says the additional weight applies to both sides only when one is typed', () => {
    const doc = withExtra(docA(), left(docA()), 'front', '10');
    const typed = sheetModel(doc, false).entries.find((e) => e.column.name === 'KARA II L Main')!;
    expect(mirrorNoteText(typed.coversMirror, typed.mirrorOf, typed.weights.typed)).toBe('Also mirrored with: KARA II R Main. The additional weight applies to both sides.');
    const plain = sheetModel(docA(), false).entries.find((e) => e.column.name === 'KARA II L Main')!;
    expect(mirrorNoteText(plain.coversMirror, plain.mirrorOf, plain.weights.typed)).toBe('Also mirrored with: KARA II R Main');
    const shown = sheetModel(doc, true).entries;
    const l = shown.find((e) => e.column.name === 'KARA II L Main')!;
    expect(mirrorNoteText(l.coversMirror, l.mirrorOf, l.weights.typed)).toBeNull();
    const r = shown.find((e) => e.column.name === 'KARA II R Main')!;
    expect(mirrorNoteText(r.coversMirror, r.mirrorOf, r.weights.typed)).toBe('Also mirrored with: KARA II L Main. The additional weight applies to both sides.');
  });

  it('are in no exported card: not in its content, its PDF layout or its image', () => {
    const doc = withExtra(docA(), left(docA()), 'front', '10');
    const entry = { ...sheetModel(doc, false).entries.find((e) => e.column.name === 'KARA II L Main')!, renamed: true, reportName: 'KARA II L Main' };
    expect(entry.coversMirror).toBe('KARA II R Main');
    const c = cardContent(entry, ctx);
    expect(c).not.toHaveProperty('mirrorNote');
    expect(c).not.toHaveProperty('reportNameNote');
    const all = [...texts(layoutPocketCard(c, estimateWidth).ops), ...texts(layoutCardImage(c, { footer: 'footer', draft: false }).ops)].join(' ');
    expect(all).not.toContain('mirrored');
    expect(all).not.toContain('Soundvision name');
    expect(all).not.toContain('applies to both sides');
  });
});

describe('the footnote of the rigging summary', () => {
  it('says what a dash means, on every summary page', () => {
    const page = texts(layoutRiggingPage({ rows: [], fixations: [], subtitle: '', notes: '', qr: qrMatrix('https://example.com/'), qrUrl: 'https://example.com/' }, estimateWidth).ops).join(' ');
    expect(page).toContain(MISSING_FIGURE_SENTENCE);
  });
});
