import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { plotContent } from './plot-input';
import { cardContent, factColumns, frameFacts, PANFLEX_NOTE, panflexNoteFor, warningText, type CardContext, type Fact } from './card-content';
import { formatStamp, printFooter } from './footer';
import { CARDS_PER_PAGE, CELL_H_MM, fitScale, LONG_H_MM, MIN_FULL_SCALE, PX_PER_MM, planPages, type PagePlan } from './layout';

const px = (mm: number) => mm * PX_PER_MM;
const MIN_SCALE = 0.72;

describe('fitScale', () => {
  it('leaves content that already fits at full size, and never scales up', () => {
    expect(fitScale(px(100), 130, MIN_SCALE)).toEqual({ scale: 1, overflow: false });
    expect(fitScale(px(10), 130, MIN_SCALE).scale).toBe(1);
  });

  it('shrinks content that is a little too tall', () => {
    const fit = fitScale(px(160), 128, MIN_SCALE);
    expect(fit.scale).toBeCloseTo(0.8, 2);
    expect(fit.overflow).toBe(false);
  });

  it('rounds down, so the scaled content is never taller than its box', () => {
    for (const mm of [140, 150, 163, 170, 175]) {
      expect(mm * fitScale(px(mm), 128, MIN_SCALE).scale).toBeLessThanOrEqual(128 + 1e-9);
    }
  });

  it('stops at the minimum and says it overflows', () => {
    expect(fitScale(px(400), 128, MIN_SCALE)).toEqual({ scale: MIN_SCALE, overflow: true });
  });

  it('property: the scale is always between the minimum and 1', () => {
    for (let mm = 1; mm < 2000; mm += 13) {
      const { scale } = fitScale(px(mm), 128, MIN_SCALE);
      expect(scale).toBeGreaterThanOrEqual(MIN_SCALE);
      expect(scale).toBeLessThanOrEqual(1);
    }
  });

  it('copes with nothing to measure', () => {
    expect(fitScale(0, 128, 0.5)).toEqual({ scale: 1, overflow: false });
    expect(fitScale(Number.NaN, 128, 0.5)).toEqual({ scale: 1, overflow: false });
  });
});

describe('planPages', () => {
  const cards = (heights: number[]) => heights.map((h, i) => ({ item: i, heightPx: px(h) }));
  const shape = (pages: PagePlan<number>[]) => pages.map((p) => `${p.kind} ${p.cards.map((c) => c.item).join(',')}`);

  it('puts four cards on a page, in order', () => {
    expect(shape(planPages(cards(Array(9).fill(100))))).toEqual(['grid 0,1,2,3', 'grid 4,5,6,7', 'grid 8']);
  });

  it('puts a card exactly CELL_H_MM tall in a pocket panel at full size, and one a little taller in a long column', () => {
    const [fits] = planPages(cards([CELL_H_MM]));
    expect(fits).toEqual({ kind: 'grid', cards: [{ item: 0, scale: 1 }] });
    const [taller] = planPages(cards([CELL_H_MM + 0.1]));
    expect(taller).toEqual({ kind: 'long', cards: [{ item: 0, scale: 1, overflow: false }] });
  });

  it('puts two long cards on a page, in order, and the odd one on its own', () => {
    expect(shape(planPages(cards([300, 300, 300])))).toEqual(['long 0,1', 'long 2']);
  });

  it('puts long pages before grid pages, each kind in report order', () => {
    expect(shape(planPages(cards([100, 100, 300, 100, 100, 300, 300])))).toEqual(['long 2,5', 'long 6', 'grid 0,1,3,4']);
  });

  it('shrinks a card above LONG_H_MM to fit, and stops at the floor with overflow', () => {
    const [shrunk] = planPages(cards([LONG_H_MM * 1.5]));
    expect(shrunk).toMatchObject({ kind: 'long', cards: [{ overflow: false }] });
    const scale = shrunk?.cards[0]?.scale ?? 0;
    expect(scale).toBeCloseTo(1 / 1.5, 2);
    expect(scale * LONG_H_MM * 1.5).toBeLessThanOrEqual(LONG_H_MM * 1.5 / 1.5 + 1e-9);
    const [huge] = planPages(cards([LONG_H_MM / MIN_FULL_SCALE + 50]));
    expect(huge).toEqual({ kind: 'long', cards: [{ item: 0, scale: MIN_FULL_SCALE, overflow: true }] });
  });

  it('never pairs a card that overflows', () => {
    const huge = LONG_H_MM / MIN_FULL_SCALE + 50;
    const pages = planPages(cards([300, huge, 300]));
    expect(shape(pages)).toEqual(['long 0', 'long 1', 'long 2']);
    expect(pages.map((p) => p.cards.length)).toEqual([1, 1, 1]);
  });

  it('property: grid cards print at full size, four to a grid page and two to a long page, every card once, long pages first', () => {
    for (let n = 0; n < 40; n++) {
      const heights = Array.from({ length: n }, (_, i) => 40 + ((i * 37) % 700));
      const pages = planPages(cards(heights));
      const placed = pages.flatMap((p) => p.cards.map((c) => c.item));
      expect([...placed].sort((a, b) => a - b)).toEqual(heights.map((_, i) => i));
      let seenGrid = false;
      for (const p of pages) {
        if (p.kind === 'grid') {
          seenGrid = true;
          expect(p.cards.length).toBeLessThanOrEqual(CARDS_PER_PAGE);
          for (const c of p.cards) expect(c.scale).toBe(1);
        } else {
          expect(seenGrid).toBe(false);
          expect(p.cards.length).toBeLessThanOrEqual(2);
        }
      }
      // Within each kind the report order is kept.
      for (const kind of ['grid', 'long']) {
        const ids = pages.filter((p) => p.kind === kind).flatMap((p) => p.cards.map((c) => c.item));
        expect(ids).toEqual([...ids].sort((a, b) => a - b));
      }
    }
  });

  it('plans nothing for no cards', () => {
    expect(planPages([])).toEqual([]);
  });
});

describe('printFooter', () => {
  const printedAt = new Date(2026, 9, 22, 9, 5);
  const base = { appVersion: '0.1.0', soundvisionVersion: '2026.3.1', defaultName: 'Main stage.arraysheet.json', dirty: false, printedAt };

  it('marks a file that was never saved', () => {
    expect(printFooter({ ...base, fileName: null })).toBe(
      'RigPoint Array Sheet 0.1.0 · Soundvision 2026.3.1 · Main stage.arraysheet.json (not saved) · Printed 22/10/2026 09:05',
    );
  });

  it('names a saved file, and marks it when it has changed since', () => {
    expect(printFooter({ ...base, fileName: 'a.arraysheet.json' })).toContain('a.arraysheet.json · Printed');
    expect(printFooter({ ...base, fileName: 'a.arraysheet.json', dirty: true })).toContain('a.arraysheet.json (unsaved changes)');
  });

  it('says only when on a card: no app name, Soundvision version, file name or saved status', () => {
    const card = { ...base, cardFooter: true };
    expect(printFooter({ ...card, fileName: null })).toBe('Printed 22/10/2026 09:05');
    expect(printFooter({ ...card, fileName: 'a.arraysheet.json', dirty: true })).toBe('Printed 22/10/2026 09:05');
    expect(printFooter({ ...card, fileName: 'a.arraysheet.json', verb: 'Exported' })).toBe('Exported 22/10/2026 09:05');
  });

  it('copes with a report that states no version, and can say Exported', () => {
    const text = printFooter({ ...base, soundvisionVersion: null, fileName: 'a', verb: 'Exported' });
    expect(text).not.toContain('Soundvision');
    expect(text).toContain('Exported 22/10/2026 09:05');
  });

  it('pads the stamp', () => {
    expect(formatStamp(new Date(2026, 0, 2, 3, 4))).toBe('02/01/2026 03:04');
  });
});

describe('warningText', () => {
  it('joins the title and the message with a full stop, and is just the title with no message', () => {
    expect(warningText({ title: 'Tipping hazard', message: 'Check the rigging.' })).toBe('Tipping hazard. Check the rigging.');
    expect(warningText({ title: 'Tipping hazard', message: '' })).toBe('Tipping hazard');
  });
});

describe('cardContent', () => {
  const ctx: CardContext = { show: 'Main stage', venue: 'Grand Hall', status: 'issued', revision: 'Rev B', zAxisZero: 'Arena floor' };
  const docA = newDoc(parseFixture('a'), 'a.pdf');
  const docB = newDoc(parseFixture('b'), 'b.pdf');
  const card = (doc: typeof docA, name: string, mirrors = false) => {
    const entry = sheetModel(doc, mirrors).entries.find((e) => e.column.name === name);
    if (!entry) throw new Error(name);
    return cardContent(entry, ctx);
  };

  it('a flown main array', () => {
    const c = card(docA, 'KARA II L Main');
    expect(c.title).toBe('KARA II L Main');
    // The configuration and the Soundvision group (MAINS) are on the screen card only.
    expect(c).not.toHaveProperty('subtitle');
    expect(c.identity).toEqual(['Main stage', 'Venue: Grand Hall', 'Date not typed']);
    expect(c.context).toBe('Issued Rev B');
    // No offset is in use: the key names the Z zero, and the card has no line for it.
    expect(c.zAxisZero).toBeNull();
    expect(c.key).toContain('Heights are from the Soundvision origin: Arena floor. No build level offset.');
    expect(c.facts).toEqual([
      ['Array weight', '414.2 kg'], ['Front motor load', '414.2 kg'], ['Top height', '9.4 m'],
      ['Bottom height', '5.75 m'], ['Top site', '3.8°'], ['Azimuth', '0°'],
      ['Frame/Bar Hole', 'M-BUMP+MBAR hole A / 6'], ['Carts', '5x KARA II'],
    ]);
    expect(c.columns).toEqual(['#', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way']);
    expect(c.rows).toHaveLength(15);
    expect(c.rows[0]).toEqual(['1', 'KARA II', '70', '5', '', '']);
    expect(c.rows[14]).toEqual(['15', 'KARA II', '90 On', '10', '', '']);
  });

  it('does not say it covers a mirror: the printed card has no mirror line, the screen card has', () => {
    for (const [name, shown] of [['KARA II L Main', false], ['KARA II R Main', true], ['KARA II L Out', true]] as const) {
      expect(card(docA, name, shown)).not.toHaveProperty('mirrorNote');
    }
  });

  it('a two-motor array lists both loads and both pickups', () => {
    const c = card(docB, 'FL KARA II L');
    expect(c.facts.slice(0, 3)).toEqual([['Array weight', '235.4 kg'], ['Front motor load', '182.7 kg'], ['Rear motor load', '52.7 kg']]);
    expect(c.facts.find(([l]) => l === 'Pickups')?.[1]).toBe('Front 16, Rear 0 · Spacing 0.83 m');
  });

  it('leaves out the Angle and Panflex columns when the report has none, and carries warnings', () => {
    const c = card(docA, 'SB28 L Front');
    expect(c.columns).toEqual(['#', 'Type', 'Feeder', 'Way']);
    expect(c.rows).toEqual([['1', 'SB28', '', '']]);
    expect(c.warnings.map((w) => w.severity)).toEqual(['WARNING', 'CAUTION']);
    expect(c.facts.some(([l]) => l === 'Front motor load')).toBe(false);
  });

  it('shows a blank angle as a dash and keeps a stack in report order', () => {
    const c = card(docB, 'GS KARA II L');
    expect(c.rows.map((r) => r[0])).toEqual(['6', '5', '4', '3', '2', '1']);
    expect(c.rows[4]).toEqual(['2', 'SB18', '–', '–', '', '']);
  });

  it('puts the show date, UK style, after the venue in the identity, else the revision date said to be that, else that no date is typed', () => {
    const entry = sheetModel(docA, false).entries[0]!;
    expect(cardContent(entry, { ...ctx, showDate: '2026-10-23' }).identity).toEqual(['Main stage', 'Venue: Grand Hall', '23/10/2026']);
    expect(cardContent(entry, { ...ctx, showDate: '2026-10-23', revisionDate: '2026-11-02' }).identity[2]).toBe('23/10/2026');
    expect(cardContent(entry, { ...ctx, showDate: '', revisionDate: '2026-11-02' }).identity[2]).toBe('Revision date 02/11/2026');
    expect(cardContent(entry, { ...ctx, showDate: '', revisionDate: '' }).identity[2]).toBe('Date not typed');
  });

  it('drops empty identity parts, and keeps the status and approval in the context', () => {
    const entry = sheetModel(docA, false).entries[0]!;
    expect(cardContent(entry, { show: '', venue: '', status: 'draft', revision: '', zAxisZero: '' }).identity).toEqual(['Venue not typed', 'Date not typed']);
    expect(cardContent(entry, { show: '', venue: '', status: 'draft', revision: '', zAxisZero: '' }).context).toBe('');
    expect(cardContent(entry, { show: '', venue: '', status: 'draft', revision: 'Rev B', zAxisZero: '' }).context).toBe('Rev B');
    expect(cardContent(entry, { show: '', venue: '', status: 'issued', revision: 'Rev B', zAxisZero: '' }).context).toBe('Issued Rev B');
    expect(cardContent(entry, { show: '', venue: '', status: 'draft', revision: '', zAxisZero: '  ' }).zAxisZero).toBeNull();
  });

  it('a bad offset shows dashes, not zero', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.offsets[0] = 'x';
    const c = cardContent(sheetModel(doc, false).entries[0]!, ctx);
    expect(c.facts.find(([l]) => l === 'Build level offset')?.[1]).toBe('–');
    expect(c.facts.find(([l]) => l === 'Top height')?.[1]).toBe('–');
  });
});

describe('the card facts that are left out or joined', () => {
  const ctx: CardContext = { show: 'Main stage', venue: 'Grand Hall', status: 'issued', revision: 'Rev B', zAxisZero: 'Arena floor' };
  const docA = newDoc(parseFixture('a'), 'a.pdf');
  const card = (doc: typeof docA, name: string) => cardContent(sheetModel(doc, false).entries.find((e) => e.column.name === name)!, ctx);
  it('leaves out the build level offset when none is used, and shows it when one is', () => {
    expect(card(docA, 'KARA II L Main').facts.map(([l]) => l)).not.toContain('Build level offset');
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.offsets[0] = '0.4';
    const c = cardContent(sheetModel(doc, false).entries[0]!, ctx);
    expect(c.facts.find(([l]) => l === 'Build level offset')?.[1]).toBe('0.4 m');
  });

  it('has no position row and no bottom site row', () => {
    const labels = card(docA, 'KARA II L Main').facts.map(([l]) => l);
    expect(labels).not.toContain('Position X, Y, Z');
    expect(labels).not.toContain('Bottom site');
  });

  it('gives the spacing on the Pickups row as the plot table prints it, for every array with a front and a rear pickup', () => {
    let seen = 0;
    for (const name of ['a', 'b', 'c', 'e'] as const) {
      const doc = newDoc(parseFixture(name), `${name}.pdf`);
      const model = sheetModel(doc, false);
      const points = plotContent(doc, model)!.points.filter((p) => p.which === 'front' && p.spacing !== null);
      for (const p of points) {
        const entry = model.entries.find((e) => e.index === p.arrayIndex);
        if (!entry) continue; // the mirror image a card stands for
        seen++;
        const row = cardContent(entry, ctx).facts.find(([label]) => label === 'Pickups');
        expect(row?.[1]).toContain(` · Spacing ${p.spacing!.toFixed(2)} m`);
      }
      // An array with fewer than two pickups has no spacing on its card.
      for (const e of model.entries.filter((x) => x.column.pickups.length < 2)) {
        expect(cardContent(e, ctx).facts.some(([, v]) => v.includes('Spacing'))).toBe(false);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('joins the frame and the bar hole into one row for a single pickup, and keeps them apart otherwise', () => {
    const at = { x: 0, y: 0, z: 5 };
    expect(frameFacts('M-BUMP+MBAR hole A', [{ which: 'front', position: 6, at }])).toEqual([['Frame/Bar Hole', 'M-BUMP+MBAR hole A / 6']]);
    expect(frameFacts(null, [{ which: 'rear', position: 2, at }])).toEqual([['Frame/Bar Hole', '2']]);
    // The spacing is the plan distance between the pickups: X and Y only, never Z, to two decimals, as the plot prints it.
    const pair = [{ which: 'front' as const, position: 1, at }, { which: 'rear' as const, position: 4, at: { x: 0.6, y: 0.8, z: 9 } }];
    expect(frameFacts('Bar', pair)).toEqual([['Frame', 'Bar'], ['Pickups', 'Front 1, Rear 4 · Spacing 1.00 m']]);
    expect(frameFacts('Bar', [{ ...pair[0]!, which: 'front' as const }, { ...pair[1]!, which: 'front' as const }])).toEqual([['Frame', 'Bar'], ['Pickups', 'Front 1, Front 4']]);
    expect(frameFacts(null, [])).toEqual([['Frame', '–'], ['Pickups', '–']]);
  });
});

describe('factColumns', () => {
  const labels = (rows: Fact[]) => rows.map((f) => f[0]);
  const f = (label: string, value = '1 m'): Fact => [label, value];

  it('sets a full card as three rows left, four right, and the long ones full width', () => {
    const cols = factColumns([f('Array weight'), f('Front motor load'), f('Rear motor load'), f('Top height'), f('Bottom height'), f('Top site'), f('Azimuth'), f('Frame'), f('Pickups', 'Front 3, Rear 5 · Spacing 2.35 m'), f('Carts', '4x K2 & 2x KARA II')]);
    expect(labels(cols.left)).toEqual(['Array weight', 'Front motor load', 'Rear motor load']);
    expect(labels(cols.right)).toEqual(['Top height', 'Bottom height', 'Top site', 'Azimuth']);
    expect(labels(cols.full)).toEqual(['Frame', 'Pickups', 'Carts']);
  });

  it('keeps a pair together in one half, and a pair with one row missing is that row alone', () => {
    const one = factColumns([f('Array weight'), f('Front motor load'), f('Top height'), f('Bottom height'), f('Top site'), f('Azimuth'), f('Frame/Bar Hole'), f('Carts')]);
    expect(labels(one.left)).toEqual(['Array weight', 'Front motor load']);
    expect(labels(one.right)).toEqual(['Top height', 'Bottom height', 'Top site', 'Azimuth']);
    expect(labels(one.full)).toEqual(['Frame/Bar Hole', 'Carts']);
  });

  it('keeps the offset a single, and balances the halves with whole groups', () => {
    const cols = factColumns([f('Array weight'), f('Front motor load'), f('Rear motor load'), f('Build level offset'), f('Top height'), f('Bottom height'), f('Top site'), f('Azimuth'), f('Frame'), f('Pickups')]);
    expect(labels(cols.left)).toEqual(['Array weight', 'Front motor load', 'Rear motor load', 'Build level offset']);
    expect(labels(cols.right)).toEqual(['Top height', 'Bottom height', 'Top site', 'Azimuth']);
  });

  it('puts a card of seven rows or fewer wholly in the halves, and a lone group on the left', () => {
    const five = factColumns([f('Array weight'), f('Top height'), f('Bottom height'), f('Top site'), f('Azimuth')]);
    expect(labels(five.left)).toEqual(['Array weight', 'Top height', 'Bottom height']);
    expect(labels(five.right)).toEqual(['Top site', 'Azimuth']);
    expect(factColumns([f('Array weight')])).toEqual({ left: [f('Array weight')], right: [], full: [] });
    expect(factColumns([])).toEqual({ left: [], right: [], full: [] });
  });

  it('sends a pair that would not fit a half to the full width, before the long rows', () => {
    const wide = factColumns([f('Array weight'), f('Top height', 'a value that is much too long for half'), f('Bottom height'), f('Top site'), f('Azimuth'), f('Pickups')]);
    expect(labels(wide.full)).toEqual(['Top height', 'Bottom height', 'Pickups']);
    expect(labels([...wide.left, ...wide.right])).toEqual(['Array weight', 'Top site', 'Azimuth']);
  });

  it('keeps every fact of every real card once, and the long rows full width', () => {
    const long = ['Frame', 'Frame/Bar Hole', 'Pickups', 'Carts'];
    for (const doc of [newDoc(parseFixture('a'), 'a.pdf'), newDoc(parseFixture('c'), 'c.pdf')]) {
      for (const e of sheetModel(doc, true).entries) {
        const c = cardContent(e, { show: 'S', venue: 'V', status: 'draft', revision: '', zAxisZero: '' });
        const cols = factColumns(c.facts);
        expect(labels([...cols.left, ...cols.right, ...cols.full]).sort()).toEqual(labels(c.facts).sort());
        expect(labels(cols.full).filter((l) => long.includes(l))).toEqual(labels(c.facts).filter((l) => long.includes(l)));
      }
    }
  });
});

describe('the Panflex line of the key', () => {
  it('is one more key line when a Panflex figure says On or Off, and not otherwise', () => {
    expect(PANFLEX_NOTE).toBe('Panflex: On = On Stage, Off = Off Stage.');
    expect(panflexNoteFor([{ panflex: [{ side: 'on' }] }, { panflex: [] }])).toBe(PANFLEX_NOTE);
    expect(panflexNoteFor([{ panflex: [null, { side: 'off' }] }])).toBe(PANFLEX_NOTE);
    expect(panflexNoteFor([{ panflex: [{ side: null }] }, { panflex: [null] }])).toBeNull();
    expect(panflexNoteFor([])).toBeNull();
  });

  it('is on the card of an array whose table has On or Off, and not on one that has none', () => {
    const c = (name: string) => cardContent(sheetModel(newDoc(parseFixture('a'), 'a.pdf'), true).entries.find((e) => e.column.name === name)!, { show: 'S', venue: 'V', status: 'draft', revision: '', zAxisZero: '' });
    expect(c('KARA II L Main').panflexNote).toBe(PANFLEX_NOTE);
    expect(c('SB28 L Front').panflexNote).toBeNull();
  });
});
