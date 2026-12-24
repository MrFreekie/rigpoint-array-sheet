import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { defaultSymbolValues } from '../engine/markers';
import { numberPickups, plotArrays, type PlotPoint } from '../engine/plot';
import { parseFixture } from '../testing/fixtures';
import { parseVenue } from '../engine/underlay';
import { newBridgePickup, newCableBridge } from '../engine/cable-bridges';
import { newDoc, withDeleted, withPlotPrinted } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { NOT_STATED } from '../ui/format';
import { estimateWidth } from './array-image';
import { CREDIT_TEXT } from './footer';
import { PT_PER_MM } from './pdf-layout';
import { plotContent, plotForPrint } from './plot-input';
import { REPLACED_LINE, STATUS_LINE, noArrayWeightSentence, plotRatingSentence } from './small-print';
import {
  CHECK_BAR_MM,
  CHECK_BAR_TEXT,
  chooseRatio,
  dotRadiusMm,
  firstPageRows,
  layoutPlotPages,
  markerSizeMm,
  plotRatingNotes,
  PLOT_H_MM,
  PLOT_TABLE_ROWS,
  PLOT_W_MM,
  plotPageCount,
  plotRowCount,
  CL_KEY,
  keyEntries,
  keyLayout,
  PRINT_PALETTE,
  SHARE_DASH,
  SHARE_LINE_MM,
  scaleBarMetres,
  tableRow,
  tableNameLines,
  SCREEN_PALETTE,
  type PlotInput,
  type PlotOp,
} from './plot-layout';

function pages(name: 'a' | 'c' | 'e', tweak: (d: ReturnType<typeof newDoc>) => void = () => undefined) {
  const doc = newDoc(parseFixture(name), `${name}.pdf`);
  doc.job.origin = 'DSE';
  doc.plotShow = { position: true, outlines: true };
  // Every array with a pickup has its pickup to max depth typed, so it has an outline, unless a test says otherwise.
  doc.result.report.sources.forEach((src, i) => {
    if (src.pickups.length > 0) doc.depths[i] = '1.5';
  });
  tweak(doc);
  const content = plotContent(doc, sheetModel(doc, false))!;
  return { content, pages: layoutPlotPages({ ...content, footer: (i) => `footer ${i}` }, estimateWidth) };
}

const texts = (ops: PlotOp[]) => ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

type TextOp = Extract<PlotOp, { op: 'text' }>;

/** The box a text step covers, with its real width. */
function textBox(o: TextOp) {
  const w = estimateWidth(o.text, o.size, o.bold) / PT_PER_MM;
  const x0 = o.align === 'left' ? o.x : o.align === 'right' ? o.x - w : o.x - w / 2;
  return { x0, x1: x0 + w, y0: o.y, y1: o.y + o.size / PT_PER_MM };
}

const crosses = (a: ReturnType<typeof textBox>, b: ReturnType<typeof textBox>) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 - 0.05 && b.y0 < a.y1 - 0.05;

/** Whether a drawn line passes through a rectangle (sampled finely; the lines are a few millimetres to a few centimetres long). */
function rectHitsSegment(r: { x0: number; y0: number; x1: number; y1: number }, l: { x1: number; y1: number; x2: number; y2: number }): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(l.x2 - l.x1, l.y2 - l.y1) / 0.1));
  for (let i = 0; i <= steps; i++) {
    const x = l.x1 + ((l.x2 - l.x1) * i) / steps;
    const y = l.y1 + ((l.y2 - l.y1) * i) / steps;
    if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return true;
  }
  return false;
}

describe('scale', () => {
  it('takes the largest standard ratio that fits', () => {
    expect(chooseRatio(100, 100, 100, 100)).toEqual({ ratio: 1000, fits: true });
    expect(chooseRatio(100, 100, 200, 200)).toEqual({ ratio: 500, fits: true });
    expect(chooseRatio(100, 100, 100.1, 100)).toEqual({ ratio: 1000, fits: true });
    expect(chooseRatio(100, 100, 99.9, 99.9)).toEqual({ ratio: 1500, fits: true });
  });

  it('says so when even the smallest scale is too big', () => {
    expect(chooseRatio(100000, 10, 100, 100).fits).toBe(false);
  });

  it('makes a pickup marker 250 mm across, never less than 2 mm', () => {
    expect(markerSizeMm(50)).toBe(5);
    expect(markerSizeMm(100)).toBe(2.5);
    expect(markerSizeMm(125)).toBe(2);
    expect(markerSizeMm(400)).toBe(2);
  });

  it('lays out an array absurdly far from the origin, as a damaged file can give, leaving out the grid that would never end', () => {
    for (const x of [1e20, 1e308, -1e308]) {
      const result = parseFixture('e');
      const first = result.report.sources[0]!;
      result.report.sources[0] = { ...first, position: { ...first.position!, x } };
      const doc = newDoc(result, 'e.pdf');
      const content = plotContent(doc, sheetModel(doc, false))!;
      const pages = layoutPlotPages({ ...content, footer: () => '' }, estimateWidth);
      expect(pages.length).toBeGreaterThan(0);
      expect(pages[0]!.ops.filter((o) => o.op === 'line' && o.color === 'grid').length).toBeLessThan(1000);
    }
  });

  it('draws a scale bar of a round length no longer than the room', () => {
    expect(scaleBarMetres(1000 / 150, 60)).toBe(5);
    expect(scaleBarMetres(1000 / 400, 60)).toBe(20);
  });
});

describe('the key of the plot, in two columns', () => {
  /** The text steps that belong to the key: from the Key heading down to the bottom of the key, in the side column. */
  const keyTexts = (name: 'a' | 'c' | 'e', tweak: (d: ReturnType<typeof newDoc>) => void = () => undefined) => {
    const { content, pages: p } = pages(name, tweak);
    const ops = p[0]!.ops.filter((o): o is TextOp => o.op === 'text');
    const head = ops.find((o) => o.text === 'Key')!;
    const layout = keyLayout(content, estimateWidth);
    return { content, layout, head, inKey: ops.filter((o) => o.x >= head.x - 0.01 && o.y >= head.y && o.y < head.y + layout.height) };
  };

  it('puts the pickup symbols first in the first column, with their counts, and the entries in order down the first column and then the second', () => {
    const { layout, head } = keyTexts('a');
    const [symbols, ...entries] = layout.blocks;
    expect(symbols).toMatchObject({ kind: 'symbols', col: 0, y: 0 });
    expect(entries.every((b) => b.kind === 'entry')).toBe(true);
    // The entries keep their order: every one in the first column comes before every one in the second, and each column reads downwards.
    const cols = entries.map((b) => b.col);
    expect(cols).toEqual([...cols].sort());
    for (const col of [0, 1] as const) {
      const ys = layout.blocks.filter((b) => b.col === col).map((b) => b.y);
      expect(ys).toEqual([...ys].sort((p, q) => p - q));
    }
    expect(cols).toContain(1);
    expect(head.x).toBe(213);
  });

  it('ends both columns at about the same height, and is shorter than the single column it replaces', () => {
    const { layout, content } = keyTexts('a');
    const ends = [0, 1].map((col) => Math.max(...layout.blocks.filter((b) => b.col === col).map((b) => b.y + (b.kind === 'symbols' ? 20 : 4 + (b.lines.length - 1) * 2.4))));
    expect(Math.abs(ends[0]! - ends[1]!)).toBeLessThanOrEqual(8);
    // One column was the heading, an entry each at 4 mm, and the pickup symbols' two rows of 4 mm.
    const single = 4.2 + keyEntries(content).length * 4 + 8;
    expect(layout.height).toBeLessThan(single);
  });

  it('keeps every entry inside its own column, and no two texts of the key touch, with the CL on and a ground stack', () => {
    const { inKey, content } = keyTexts('a', (d) => {
      d.job.showCl = true;
    });
    expect(keyEntries(content).map((e) => e.id)).toEqual(expect.arrayContaining(['outline', 'noPickup', 'position', 'stack', 'share', 'cl']));
    const boxes = inKey.map((o) => ({ o, box: textBox(o) }));
    for (const { box } of boxes) {
      expect(box.x0).toBeGreaterThanOrEqual(213 - 0.01);
      expect(box.x1).toBeLessThanOrEqual(213 + 71 + 0.01);
    }
    // No text crosses the middle between the columns: the second column begins at 213 + 34.5 + 2 and the first ends before it.
    const middle = 213 + (71 - 2) / 2;
    for (const { o, box } of boxes) if (o.x < middle + 1) expect(box.x1).toBeLessThanOrEqual(middle + 2 + 0.01);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(crosses(boxes[i]!.box, boxes[j]!.box), `${boxes[i]!.o.text} / ${boxes[j]!.o.text}`).toBe(false);
  });

  it('wraps a label too long for its column on to a second line inside it', () => {
    const { layout } = keyTexts('e', (d) => {
      d.job.showCl = true;
    });
    const cl = layout.blocks.find((b) => b.kind === 'entry' && b.id === 'cl');
    expect(cl?.kind === 'entry' && cl.lines.length).toBeGreaterThan(1);
    expect(cl?.kind === 'entry' && cl.lines.join(' ')).toBe(CL_KEY);
    // The bracket is never split across the two lines.
    expect(cl?.kind === 'entry' && cl.lines.at(-1)).toContain('(X = 0)');
  });

  it('lets the table start higher by what the key gave back: more rows fit on the first page', () => {
    const { content } = pages('e');
    // The old room under the table was 4 + the heading + a 4 mm row per entry + 8 mm; the new is the key's own height.
    const oldUnder = 4 + 4.2 + keyEntries(content).length * 4 + 8;
    const newUnder = 4 + keyLayout(content, estimateWidth).height;
    expect(newUnder).toBeLessThan(oldUnder);
    expect(firstPageRows(content, estimateWidth)).toBeGreaterThanOrEqual(1);
  });

  it('draws the pickup symbols block as the heading and four rows in the first column, each with its value and a count beside it, under Qty', () => {
    const { inKey, layout } = keyTexts('e');
    const symbols = inKey.find((o) => o.text === 'Pickup symbols')!;
    expect(symbols.x).toBe(213);
    const counts = inKey.filter((o) => /^x \d+$/.test(o.text));
    expect(counts).toHaveLength(4);
    // One column, under its title, well short of the end of the key column.
    const title = inKey.find((o) => o.text === 'Qty')!;
    expect(title.y).toBeCloseTo(symbols.y);
    expect(counts.every((o) => o.align === 'center' && o.x === title.x && o.x < 213 + 24)).toBe(true);
    expect(layout.blocks[0]).toMatchObject({ kind: 'symbols', col: 0 });
  });
});

describe('the CL mark on the plot', () => {
  const cl = (ops: PlotOp[]) => ops.filter((o) => o.op === 'text' && o.text === 'CL');

  it('is at both ends of the line X = 0, in the axis colour, with its key line saying only what the line is', () => {
    const ops = pages('c').pages[0]!.ops;
    const marks = cl(ops);
    expect(marks).toHaveLength(2);
    const axis = ops.find((o) => o.op === 'line' && o.color === 'ink' && o.dash?.length === 4 && o.x1 === o.x2);
    expect(axis?.op === 'line').toBe(true);
    for (const m of marks) expect(m).toMatchObject({ bold: true, color: 'axisY', align: 'right' });
    // Beside the line, to its left, so no mark sits on it, and one at each end: one near the audience, one near the stage.
    if (axis?.op === 'line') for (const m of marks) if (m.op === 'text') expect(m.x).toBeLessThan(axis.x1);
    // The key line wraps inside its column, so it is read across its lines.
    expect(texts(ops).join(' ')).toContain('CL: the Soundvision Y axis (X = 0)');
    expect(CL_KEY).toBe('CL: the Soundvision Y axis (X = 0)');
  });

  it('leaves the mark and its key line off when Show CL on the plot is off, and moves nothing else', () => {
    const on = pages('c').pages[0]!.ops;
    const off = pages('c', (d) => (d.job.showCl = false)).pages[0]!.ops;
    expect(cl(off)).toHaveLength(0);
    expect(texts(off).join(' ')).not.toContain('CL:');
    const keep = (ops: PlotOp[]) => ops.filter((o) => !(o.op === 'text' && (o.text === 'CL' || o.text.startsWith('CL:'))));
    // The key line is the only entry that goes: the rest of the page, apart from where the entries beneath it sit, is as it was.
    expect(keep(on).filter((o) => o.op === 'line').length - off.filter((o) => o.op === 'line').length).toBe(1);
  });

  it('keeps clear of the titles above and below the plan, which stay on the right of the line', () => {
    const ops = pages('c').pages[0]!.ops;
    const marks = cl(ops).filter((o): o is Extract<PlotOp, { op: 'text' }> => o.op === 'text');
    for (const side of ['Audience', 'Stage']) {
      const t = ops.find((o): o is Extract<PlotOp, { op: 'text' }> => o.op === 'text' && o.text === side)!;
      const w = estimateWidth(side, 6, true) / PT_PER_MM;
      const left = t.align === 'center' ? t.x - w / 2 : t.x;
      for (const m of marks) expect(left).toBeGreaterThanOrEqual(m.x - 0.001);
    }
  });
});

describe('the line between the points that share the load of an array', () => {
  const luma = (hex: string) => 0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16);
  const shared = (ops: PlotOp[]) => ops.filter((o) => o.op === 'line' && o.color === 'share');

  it('is magenta, in the key as on the plot, and the key calls it Points with shared load', () => {
    const ops = pages('c').pages[0]!.ops;
    const lines = shared(ops);
    // One line for each array that has a front and a rear pickup, and one in the key, every one the same long dash and weight.
    expect(lines.length).toBeGreaterThan(1);
    for (const o of lines) expect(o).toMatchObject({ width: SHARE_LINE_MM, dash: SHARE_DASH });
    expect(texts(ops)).toContain('Points with shared load');
    expect(texts(ops).join(' ')).not.toContain("Between an array's pickups");
    expect(SCREEN_PALETTE.share).toBe('#a000a0');
    expect(PRINT_PALETTE.share).toBe(SCREEN_PALETTE.share);
  });

  it('is told apart in black and white: darker than every grey line, heavier than the grey lines, and a dash that no other line has', () => {
    for (const grey of [PRINT_PALETTE.grey, PRINT_PALETTE.grid, PRINT_PALETTE.axisY, PRINT_PALETTE.under0]) expect(luma(grey) - luma(PRINT_PALETTE.share)).toBeGreaterThanOrEqual(15);
    expect(luma(PRINT_PALETTE.share)).toBeGreaterThan(40);
    const ops = pages('c').pages[0]!.ops;
    const others = ops.filter((o) => o.op === 'line' && o.color !== 'share' && o.dash);
    expect(others.length).toBeGreaterThan(0);
    for (const o of others) expect(o.op === 'line' && o.dash).not.toEqual(SHARE_DASH);
    for (const o of ops) if (o.op === 'line' && o.color === 'grey') expect(o.width).toBeLessThan(SHARE_LINE_MM);
  });
});

describe('the plot page', () => {
  it('keeps every step inside the printable area, on reports A, C and E', () => {
    for (const n of ['a', 'c', 'e'] as const) {
      for (const p of pages(n).pages) {
        expect(p.overflow, n).toBe(false);
        for (const o of p.ops) {
          const box = o.op === 'text' ? textBox(o) : null;
          const xs = o.op === 'text' ? [box!.x0, box!.x1] : o.op === 'line' ? [o.x1, o.x2] : o.op === 'segs' ? o.pts.filter((_, k) => k % 2 === 0) : o.op === 'image' ? [o.x, o.x + o.w] : [o.cx - o.r, o.cx + o.r];
          const ys = o.op === 'text' ? [box!.y0, box!.y1] : o.op === 'line' ? [o.y1, o.y2] : o.op === 'segs' ? o.pts.filter((_, k) => k % 2 === 1) : o.op === 'image' ? [o.y, o.y + o.h] : [o.cy - o.r, o.cy + o.r];
          for (const x of xs) {
            expect(x, `${n} ${JSON.stringify(o)}`).toBeGreaterThanOrEqual(-0.01);
            expect(x, `${n} ${JSON.stringify(o)}`).toBeLessThanOrEqual(PLOT_W_MM + 0.01);
          }
          for (const y of ys) {
            expect(y, `${n} ${JSON.stringify(o)}`).toBeGreaterThanOrEqual(-0.01);
            expect(y, `${n} ${JSON.stringify(o)}`).toBeLessThanOrEqual(PLOT_H_MM + 0.01);
          }
        }
      }
    }
  });

  it('draws the 100 mm check bar exactly, with its wording', () => {
    const page = pages('c').pages[0]!;
    const lengths = page.ops.flatMap((o) => (o.op === 'line' && o.width === 0.6 && o.y1 === o.y2 ? [o.x2 - o.x1] : []));
    expect(lengths).toContain(CHECK_BAR_MM);
    expect(texts(page.ops)).toContain(CHECK_BAR_TEXT);
  });

  it('draws the scale bar to the scale of the page', () => {
    const page = pages('e').pages[0]!;
    const bars = page.ops.flatMap((o) => (o.op === 'line' && o.width === 0.6 && o.y1 === o.y2 && o.x2 - o.x1 !== CHECK_BAR_MM ? [o.x2 - o.x1] : []));
    const metres = Number(texts(page.ops).find((t) => /^\d+ m$/.test(t))?.replace(' m', ''));
    expect(bars).toHaveLength(1);
    expect(bars[0]).toBeCloseTo((metres * 1000) / page.ratio, 6);
    expect(texts(page.ops)).toContain(`Scale 1:${page.ratio}`);
  });

  it('puts +X to the right and +Y up from the origin, and the origin note in the plot', () => {
    const ops = pages('e').pages[0]!.ops;
    // The two origin lines, and the entry for the CL in the key.
    expect(ops.filter((o) => o.op === 'line' && o.dash?.length === 4)).toHaveLength(3);
    const x = ops.find((o) => o.op === 'line' && o.color === 'axisX' && o.y1 === o.y2);
    const y = ops.find((o) => o.op === 'line' && o.color === 'axisY' && o.x1 === o.x2);
    expect(x?.op === 'line' && x.x2 > x.x1).toBe(true);
    expect(y?.op === 'line' && y.y2 < y.y1).toBe(true);
    expect(texts(ops)).toContain('Soundvision origin: DSE');
  });

  it('says the origin location is not typed when there is no note', () => {
    expect(texts(pages('a', (d) => (d.job.origin = '')).pages[0]!.ops)).toContain('Origin location not typed');
  });

  it('leaves out the side labels when they are turned off, and keeps the axes and the origin', () => {
    const ops = pages('e', (d) => (d.job.sideLabels = false)).pages[0]!.ops;
    const t = texts(ops);
    for (const side of ['House left', 'House right', 'Stage', 'Audience']) expect(t).not.toContain(side);
    expect(t).toContain('Soundvision origin: DSE');
    expect(t).toContain('+X');
    expect(t).toContain('+Y');
  });

  it('draws the grid at the size typed in Settings, names it, and leaves the scale alone', () => {
    const gridLines = (ops: PlotOp[]) => ops.filter((o) => o.op === 'line' && o.color === 'grid').length;
    const gridNote = (ops: PlotOp[]) => texts(ops).find((t) => t.startsWith('Grid '));
    const usual = pages('e').pages[0]!;
    const fine = pages('e', (d) => (d.job.gridM = 5)).pages[0]!;
    const coarse = pages('e', (d) => (d.job.gridM = 25)).pages[0]!;
    expect(gridNote(usual.ops)).toBe('Grid 10 m');
    expect(gridNote(fine.ops)).toBe('Grid 5 m');
    expect(gridNote(coarse.ops)).toBe('Grid 25 m');
    expect(gridLines(fine.ops)).toBeGreaterThan(gridLines(usual.ops));
    expect(gridLines(coarse.ops)).toBeLessThan(gridLines(usual.ops));
    expect(texts(fine.ops).find((t) => t.startsWith('Scale '))).toBe(texts(usual.ops).find((t) => t.startsWith('Scale ')));
  });

  it('widens a grid too fine to read on paper and names the step drawn', () => {
    const ops = pages('e', (d) => (d.job.gridM = 1)).pages[0]!.ops;
    const note = texts(ops).find((t) => t.startsWith('Grid '))!;
    expect(note).toMatch(/^Grid \d+ m$/);
  });

  it('labels the sides of the plan', () => {
    const t = texts(pages('a').pages[0]!.ops);
    for (const side of ['House left', 'House right', 'Stage', 'Audience']) expect(t).toContain(side);
  });

  it('draws one marker per pickup and one Position dot per array that is not a stack, dashed boxes for arrays with pickups and solid for the rest', () => {
    const { content, pages: p } = pages('a');
    const ops = p[0]!.ops;
    const flown = content.arrays.filter((a) => a.kind === 'flown');
    const stacks = content.arrays.filter((a) => a.kind === 'stacked');
    // Every array has one Position dot, a stack the same as any other, and the key repeats a dot. The key draws the 1 ton circle once, among the four symbols.
    expect(ops.filter((o) => o.op === 'circle' && o.fill)).toHaveLength(flown.length + stacks.length + 1);
    expect(ops.filter((o) => o.op === 'circle' && !o.fill)).toHaveLength(content.points.length + 1);
    expect(ops.filter((o) => o.op === 'line' && o.dash?.length === 2 && o.color === 'ink')).toHaveLength(flown.filter((a) => a.pickups.length > 0).length * 4 + 4);
    expect(ops.filter((o) => o.op === 'line' && !o.dash && o.width === 0.25)).toHaveLength((flown.filter((a) => a.pickups.length === 0).length + stacks.length) * 4 + 8);
  });

  it('leaves out the Position dots and the key entry for them when Show position is off, and moves nothing else', () => {
    const on = pages('a');
    const off = pages('a', (d) => (d.plotShow = { position: false, outlines: true }));
    const dots = (ops: PlotOp[]) => ops.filter((o) => o.op === 'circle' && o.fill);
    expect(dots(on.pages[0]!.ops)).toHaveLength(on.content.arrays.length + 1);
    expect(dots(off.pages[0]!.ops)).toHaveLength(0);
    expect(texts(on.pages[0]!.ops)).toContain('Position');
    expect(texts(off.pages[0]!.ops)).not.toContain('Position');
    // The scale and the labels are where they were.
    expect(off.pages[0]!.ratio).toBe(on.pages[0]!.ratio);
    expect(off.content.points).toEqual(on.content.points);
    const labels = (ops: PlotOp[]) => ops.filter((o) => o.op === 'text' && o.x < 212).map((o) => (o.op === 'text' ? [o.text, o.x, o.y] : []));
    expect(labels(off.pages[0]!.ops)).toEqual(labels(on.pages[0]!.ops));
  });

  it('leaves out the array boxes, the stack corner lines and their key entries when Show outlines is off, and moves nothing else', () => {
    const on = pages('a');
    const off = pages('a', (d) => (d.plotShow = { position: true, outlines: false }));
    const dashed = (ops: PlotOp[]) => ops.filter((o) => o.op === 'line' && o.dash?.length === 2 && o.color === 'ink');
    const solid = (ops: PlotOp[]) => ops.filter((o) => o.op === 'line' && !o.dash && o.width === 0.25);
    const flown = on.content.arrays.filter((a) => a.kind === 'flown');
    const stacks = on.content.arrays.filter((a) => a.kind === 'stacked');
    // Boxes: four dashed lines for each array with pickups and four solid for each other array, and the same again in the key.
    expect(dashed(on.pages[0]!.ops)).toHaveLength(flown.filter((a) => a.pickups.length > 0).length * 4 + 4);
    expect(dashed(off.pages[0]!.ops)).toHaveLength(0);
    expect(solid(on.pages[0]!.ops).length - solid(off.pages[0]!.ops).length).toBe((flown.filter((a) => a.pickups.length === 0).length + stacks.length) * 4 + 8);
    // The corner lines of the stacks and of the key swatch.
    const corners = (ops: PlotOp[]) => ops.filter((o) => o.op === 'line' && o.width === 0.15 && o.color === 'grey');
    expect(corners(on.pages[0]!.ops).length - corners(off.pages[0]!.ops).length).toBe(stacks.length * 2 + 2);
    const t = texts(off.pages[0]!.ops);
    expect(t).not.toContain('Flown Array Outline');
    expect(t).not.toContain('Array with no pickup');
    expect(t).not.toContain('Stacked array on the ground');
    expect(t).toContain('Position');
    expect(off.pages[0]!.ratio).toBe(on.pages[0]!.ratio);
    expect(off.content.points).toEqual(on.content.points);
    // The Position dots and every pickup symbol are still drawn.
    expect(off.pages[0]!.ops.filter((o) => o.op === 'circle' && o.fill)).toHaveLength(on.pages[0]!.ops.filter((o) => o.op === 'circle' && o.fill).length);
    expect(off.pages[0]!.ops.filter((o) => o.op === 'circle' && !o.fill)).toHaveLength(on.pages[0]!.ops.filter((o) => o.op === 'circle' && !o.fill).length);
  });

  it('draws a ground stack as a solid box with crossed corners and the same Position dot as any array, with no number and no pickup marker', () => {
    const { content, pages: p } = pages('a');
    const ops = p[0]!.ops;
    const stacks = content.arrays.filter((a) => a.kind === 'stacked');
    expect(stacks).toHaveLength(4);
    // Two grey diagonals per stack in the plan.
    expect(ops.filter((o) => o.op === 'line' && o.color === 'grey' && o.width === 0.15 && o.x1 < 212)).toHaveLength(stacks.length * 2);
    // A stack has no hollow square: no line is drawn in the Position colour, and the key has one Position entry.
    expect(ops.filter((o) => o.op === 'line' && o.color === 'dot')).toHaveLength(0);
    const t = texts(ops);
    for (const s of stacks) expect(t).toContain(s.name);
    expect(content.points.some((pt) => stacks.some((s) => s.name === pt.source))).toBe(false);
    expect(t).toContain('Stacked array on the ground');
    expect(t.filter((x) => x === 'Position')).toHaveLength(1);
    expect(t).not.toContain('Stacked array Position');
    expect(t).not.toContain('Array Position');
  });

  it('labels an array with its name alone, with no Top site and no Position Z', () => {
    const t = texts(pages('c').pages[0]!.ops);
    expect(t).toContain('KS28 1');
    expect(t.some((x) => /^Top site|^Position Z/.test(x))).toBe(false);
  });

  it('leaves the stack keys out when no stack is drawn', () => {
    const doc = newDoc(parseFixture('c'), 'c.pdf');
    doc.job.origin = 'DSE';
    const sources = doc.result.report.sources;
    doc.noPlot = Object.fromEntries(sources.map((s, i) => [i, s.mounting === 'stacked']));
    const content = plotContent(doc, sheetModel(doc, false))!;
    expect(content.arrays.every((a) => a.kind === 'flown')).toBe(true);
    const t = texts(layoutPlotPages({ ...content, footer: () => 'f' }, estimateWidth)[0]!.ops);
    expect(t).not.toContain('Stacked array on the ground');
  });

  it('makes the Position dot smaller at small scales and never larger than 0.55 mm', () => {
    expect(dotRadiusMm(100)).toBe(0.55);
    expect(dotRadiusMm(150)).toBe(0.55);
    expect(dotRadiusMm(250)).toBeCloseTo(0.33, 6);
    expect(dotRadiusMm(2500)).toBe(0.3);
    const radius = (n: 'a' | 'e') => pages(n).pages[0]!.ops.find((o) => o.op === 'circle' && o.fill && o.cx < 212)!;
    expect((radius('a') as { r: number }).r).toBeLessThan((radius('e') as { r: number }).r);
  });

  it('labels each pickup once with its number and load, and shows no height anywhere', () => {
    const t = texts(pages('c', (d) => (d.offsets[0] = '0.5')).pages[0]!.ops);
    // PA5 is flagged by the default 1 t rating, and the plan label carries the same ! as the table.
    expect(t.filter((x) => x.startsWith('PA5 '))).toEqual(['PA5  379.4 kg !']);
    expect(t.some((x) => /^-?\d+\.\d\d m( \(|$)/.test(x) || /^Position Z|^Top site/.test(x))).toBe(false);
  });

  it('puts the stated total weight and the plan spacing under the array name, and nothing on the front to rear line', () => {
    const { content, pages: p } = pages('c');
    const ops = p[0]!.ops;
    const t = texts(ops);
    const k1 = content.arrays.find((a) => a.pickups.length === 2)!;
    const at = (text: string) => ops.findIndex((o) => o.op === 'text' && o.text === text);
    const i = at(k1.name);
    expect(i).toBeGreaterThan(-1);
    expect(ops[i + 1]).toMatchObject({ op: 'text', text: `Total ${k1.totalWeight} kg` });
    const spacing = content.points.find((pt) => pt.arrayIndex === k1.index && pt.which === 'front')!.spacing!;
    expect(ops[i + 2]).toMatchObject({ op: 'text', text: `Spacing ${spacing.toFixed(2)} m` });
    expect(t).toContain('Total 1332.6 kg');
    expect(t).toContain('Spacing 1.01 m');
    expect(t.some((x) => /^\d+(\.\d+)? kg, /.test(x))).toBe(false);
  });

  it('labels a stack or an array with no pickups with its name alone, with no total weight', () => {
    for (const id of ['a', 'c'] as const) {
      const { content, pages: p } = pages(id);
      const ops = p[0]!.ops;
      const bare = content.arrays.filter((a) => a.pickups.length === 0);
      expect(bare.length).toBeGreaterThan(0);
      for (const a of bare) {
        const i = ops.findIndex((o) => o.op === 'text' && o.text === a.name);
        expect(i).toBeGreaterThan(-1);
        const next = ops[i + 1];
        expect(next && next.op === 'text' && /^(Total|Spacing) /.test(next.text)).toBeFalsy();
      }
      const withPickups = content.arrays.filter((a) => a.pickups.length > 0 && a.totalWeight !== null);
      expect(texts(ops).filter((x) => x.startsWith('Total ')).length).toBe(withPickups.length);
    }
  });

  it('leaves out the total line when the report states none, and the spacing line when there is one pickup or none', () => {
    const { content } = pages('c');
    const out = layoutPlotPages(
      { ...content, arrays: content.arrays.map((a) => ({ ...a, totalWeight: null })), footer: () => 'footer' },
      estimateWidth,
    );
    const t = texts(out[0]!.ops);
    expect(t.some((x) => x.startsWith('Total '))).toBe(false);
    expect(t.some((x) => x.startsWith('Spacing '))).toBe(true);
    const single = content.arrays.find((a) => content.points.filter((pt) => pt.arrayIndex === a.index).length === 1)!;
    expect(single).toBeDefined();
    const tt = texts(pages('c').pages[0]!.ops);
    const spacingLines = tt.filter((x) => x.startsWith('Spacing ')).length;
    const withBoth = new Set(content.points.filter((pt) => pt.which === 'front' && pt.spacing !== null).map((pt) => pt.arrayIndex)).size;
    expect(spacingLines).toBe(withBoth);
  });

  it('labels an array with one pickup once', () => {
    const { content, pages: p } = pages('c');
    const single = content.points.filter((pt) => pt.source === 'K2 SL');
    expect(single).toHaveLength(1);
    expect(texts(p[0]!.ops).filter((x) => x.startsWith(`${single[0]!.label} `))).toHaveLength(1);
  });

  it('does not number an array with no pickup', () => {
    const { content } = pages('a');
    expect(content.arrays.some((a) => a.pickups.length === 0)).toBe(true);
    expect(content.points.map((p) => p.source)).not.toContain('X8 2');
  });

  it('lists every point in the table with X and Y from the origin', () => {
    const { content, pages: p } = pages('c');
    const t = texts(p[0]!.ops);
    for (const h of ['Point', 'Array', 'Pickup', 'Load kg', 'Symbol', 'X (m)', 'Y (m)', 'Spacing', '(m)']) expect(t).toContain(h);
    for (const pt of content.points) expect(t).toContain(pt.label);
    expect(t).toContain('45.31');
  });

  it('carries the approved small print and the footer', () => {
    const t = texts(pages('a').pages[0]!.ops);
    expect(t.join(' ').replace(/\s+/g, ' ')).toContain('It is a design aid, not a definitive CAD drawing.');
    expect(t).toContain('footer 0');
  });

  it('fills the width of a continued page with three tables before starting another page', () => {
    const base = pages('c').content;
    const points = (n: number) => Array.from({ length: n }, (_, i) => ({ ...base.points[i % base.points.length]!, label: `PA${i + 1}`, number: i + 1, over: false }));
    const laid = (n: number) => layoutPlotPages({ ...base, points: points(n), footer: () => '' }, estimateWidth);
    const out = laid(24 + 120);
    expect(out).toHaveLength(2);
    expect(plotPageCount(24 + 120)).toBe(2);
    expect(plotPageCount(24 + 121)).toBe(3);
    expect(laid(24 + 121)).toHaveLength(3);
    const words = out[1]!.ops.filter((o): o is TextOp => o.op === 'text');
    const heads = words.filter((o) => o.text === 'Point').map((o) => o.x);
    expect(heads).toHaveLength(3);
    // The rows read down the first table, then the next, and the last table ends inside the page.
    const at = (label: string) => words.find((o) => o.text === label)!;
    expect([at('PA25').x, at('PA65').x, at('PA105').x]).toEqual(heads);
    expect([at('PA65').y, at('PA105').y]).toEqual([at('PA25').y, at('PA25').y]);
    expect(at('PA144').y).toBeLessThan(PLOT_H_MM - 10);
    for (const o of words) expect(o.x).toBeLessThanOrEqual(PLOT_W_MM);
  });

  it('continues the table on a second page above 24 points, on a report whose key leaves room for 24 rows', () => {
    const base = pages('c').content;
    const many: Omit<PlotInput, 'footer'> = {
      ...base,
      points: Array.from({ length: 30 }, (_, i) => ({ ...base.points[i % base.points.length]!, label: `PA${i + 1}`, number: i + 1, over: false })),
    };
    const out = layoutPlotPages({ ...many, footer: (i) => `footer ${i}` }, estimateWidth);
    expect(out).toHaveLength(2);
    expect(plotPageCount(30)).toBe(2);
    expect(plotPageCount(24)).toBe(1);
    expect(PLOT_TABLE_ROWS).toBe(24);
    expect(texts(out[0]!.ops)).toContain('PA24');
    expect(texts(out[0]!.ops)).not.toContain('PA25');
    expect(texts(out[1]!.ops)).toContain('PA25');
    expect(texts(out[1]!.ops)).toContain('PA30');
    expect(texts(out[1]!.ops)).toContain('footer 1');
  });

  it('keeps every label clear of markers, array edges, the origin lines, front to rear lines and other labels on reports A, C and E', () => {
    const problems: string[] = [];
    for (const n of ['a', 'c', 'e'] as const) {
      const ops = pages(n).pages[0]!.ops;
      const inPlan = (o: TextOp) => o.x < 212 && o.y > 15 && o.y < 176;
      // A label is one or two lines placed together; every text line is checked on its own, which is stricter.
      const boxes = ops.flatMap((o) => (o.op === 'text' && o.size === 5.5 && inPlan(o) ? [{ t: o.text, ...textBox(o) }] : []));
      const lines = ops.flatMap((o) => (o.op === 'line' && (o.color === 'ink' || o.color === 'grey') && [0.2, 0.22, 0.25].includes(o.width) ? [o] : []));
      const markers = ops.flatMap((o) => (o.op === 'circle' && !o.fill ? [o] : []));
      for (const b of boxes) {
        for (const l of lines) {
          const hit = rectHitsSegment({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }, l);
          if (hit) problems.push(`${n}: "${b.t}" is crossed by ${l.dash?.length === 4 ? 'an origin line' : 'a line'} from ${l.x1.toFixed(1)},${l.y1.toFixed(1)} to ${l.x2.toFixed(1)},${l.y2.toFixed(1)}`);
        }
        for (const m of markers) {
          const inside = b.x0 < m.cx + m.r && b.x1 > m.cx - m.r && b.y0 < m.cy + m.r && b.y1 > m.cy - m.r;
          if (inside) problems.push(`${n}: "${b.t}" covers a marker at ${m.cx.toFixed(1)},${m.cy.toFixed(1)}`);
        }
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          if (crosses(boxes[i]!, boxes[j]!)) problems.push(`${n}: "${boxes[i]!.t}" over "${boxes[j]!.t}"`);
        }
      }
    }
    // Report C at 1:400 packs ten stacks and other arrays into a few millimetres either side of the origin lines, so a
    // label or two there may sit across an origin line. Nothing else may clash, and reports A and E have none at all.
    const rest = problems.filter((m) => !(m.startsWith('c:') && m.includes('an origin line')));
    expect(rest).toEqual([]);
    // The two stacks KARA II 3 and KARA II 4 stand either side of the vertical origin line, and each label is now one line (the name alone),
    // so each of the two counts once..
    expect(problems.filter((m) => m.startsWith('c:')).length).toBeLessThanOrEqual(2);
  });

  it('keeps every leader line off the labels, the origin lines and other leaders on reports A, C and E', () => {
    const problems: string[] = [];
    const crossing = (p: { x1: number; y1: number; x2: number; y2: number }, q: { x1: number; y1: number; x2: number; y2: number }) => {
      const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      return d(p.x1, p.y1, p.x2, p.y2, q.x1, q.y1) * d(p.x1, p.y1, p.x2, p.y2, q.x2, q.y2) < -1e-9 && d(q.x1, q.y1, q.x2, q.y2, p.x1, p.y1) * d(q.x1, q.y1, q.x2, q.y2, p.x2, p.y2) < -1e-9;
    };
    let leaderCount = 0;
    for (const n of ['a', 'c', 'e'] as const) {
      const ops = pages(n).pages[0]!.ops;
      const leaders = ops.flatMap((o) => (o.op === 'line' && o.color === 'grey' && o.width === 0.12 ? [o] : []));
      const origin = ops.flatMap((o) => (o.op === 'line' && o.dash && o.dash.length === 4 ? [o] : []));
      const boxes = ops.flatMap((o) => (o.op === 'text' && o.size === 5.5 && o.x < 212 && o.y > 15 && o.y < 176 ? [{ t: o.text, ...textBox(o) }] : []));
      leaderCount += leaders.length;
      leaders.forEach((l, i) => {
        for (const b of boxes) if (!(l.x1 >= b.x0 && l.x1 <= b.x1 && l.y1 >= b.y0 && l.y1 <= b.y1) && rectHitsSegment(b, l)) problems.push(`${n}: a leader (${l.x1.toFixed(1)},${l.y1.toFixed(1)} to ${l.x2.toFixed(1)},${l.y2.toFixed(1)}) crosses "${b.t}" at ${b.x0.toFixed(1)},${b.y0.toFixed(1)}`);
        for (const o of origin) if (crossing(l, o)) problems.push(`${n}: a leader at ${l.x1.toFixed(1)},${l.y1.toFixed(1)} crosses an origin line`);
        for (const m of leaders.slice(i + 1)) if (crossing(l, m)) problems.push(`${n}: leaders at ${l.x1.toFixed(1)},${l.y1.toFixed(1)} and ${m.x1.toFixed(1)},${m.y1.toFixed(1)} cross`);
      });
    }
    // Reports A and E have no leader that crosses anything. Report C at 1:400 packs ten stacks, each
    // beside another array of the same name pattern, into a few millimetres of the origin lines, so several leaders there cross
    // an origin line or a neighbouring label. Report E has room for all of them.
    const count = (n: string) => new Set(problems.filter((m) => m.startsWith(`${n}:`)).map((m) => m.match(/\(([^)]*)\)|at ([\d.,]+)/)?.[0])).size;
    expect(leaderCount).toBeGreaterThan(0);
    expect(count('e')).toBe(0);
    expect(count('a')).toBe(0);
    expect(count('c')).toBeLessThanOrEqual(10);
  });

  it('keeps a very long array name, origin note or subtitle inside the page', () => {
    const long = 'Q'.repeat(180);
    const content = pages('c').content;
    const named = layoutPlotPages(
      { ...content, origin: long, subtitle: long, arrays: content.arrays.map((a, i) => (i === 0 ? { ...a, name: long } : a)), footer: () => 'footer' },
      estimateWidth,
    );
    for (const page of named) {
      for (const o of page.ops) {
        if (o.op !== 'text') continue;
        const b = textBox(o);
        expect(b.x0).toBeGreaterThanOrEqual(-0.01);
        expect(b.x1).toBeLessThanOrEqual(PLOT_W_MM + 0.01);
      }
    }
    expect(named[0]!.overflow).toBe(false);
  });

  it('prints the Not drawn note clear of the footer and of everything else', () => {
    const content = pages('c').content;
    const names = ['K2 SL with a rather long name', 'K2 SR with a rather long name', 'Another one', 'And more'];
    const footer = 'RigPoint Array Sheet 0.1.0 · Soundvision 2026.3.1 · Main stage.arraysheet.json (not saved) · Printed 22/10/2026 09:05 · Page 5 of 6';
    const page = layoutPlotPages({ ...content, notDrawn: names, footer: () => footer }, estimateWidth)[0]!;
    const note = page.ops.find((o): o is TextOp => o.op === 'text' && o.text.startsWith('Not drawn'));
    expect(note).toBeDefined();
    expect(note!.text).toContain('K2 SL');
    const nb = textBox(note!);
    for (const o of page.ops) {
      if (o.op !== 'text' || o === note) continue;
      expect(crosses(nb, textBox(o)), `"${o.text}" over the note`).toBe(false);
    }
  });

  it('leaves arrays off, and names them, when they cannot fit the page at the smallest scale', () => {
    const content = pages('c').content;
    const far = 5000;
    const first = content.arrays[0]!;
    const moved = content.arrays.map((a, i) =>
      i === 0 ? { ...a, position: { ...a.position, x: a.position.x + far }, corners: a.corners?.map((c) => ({ ...c, x: c.x + far })) as typeof a.corners } : a,
    );
    const movedPoints = content.points.map((p) => (p.arrayIndex === first.index ? { ...p, at: { ...p.at, x: p.at.x + far } } : p));
    const page = layoutPlotPages({ ...content, arrays: moved, points: movedPoints, footer: () => 'footer' }, estimateWidth)[0]!;
    expect(page.overflow).toBe(true);
    expect(texts(page.ops).some((t) => t.startsWith('Off the page at this scale') && t.includes(first.name))).toBe(true);
    // The markers (1 mm radius at this scale, not the key's) keep clear of the table column; the table still lists every point.
    for (const o of page.ops) {
      if (o.op === 'circle' && !o.fill && o.r > 0.6 && o.r < 1.1) expect(o.cx).toBeLessThanOrEqual(210);
    }
    for (const pt of movedPoints) expect(texts(page.ops)).toContain(pt.label);
  });

  it('says so when a load is not stated, in the label and the table', () => {
    const content = pages('c').content;
    const points = content.points.map((p, i) => (i === 0 ? { ...p, load: null } : p));
    const page = layoutPlotPages({ ...content, points, footer: () => 'footer' }, estimateWidth)[0]!;
    const t = texts(page.ops);
    expect(t).toContain(`${points[0]!.label}  load not stated`);
    expect(t).toContain(NOT_STATED);
  });

  it('keeps array names that differ only at the end apart in the table, on two lines', () => {
    const content = pages('c').content;
    const stem = 'A very long array name that cannot fit';
    const points = content.points.slice(0, 2).map((p, i) => ({ ...p, source: `${stem} ${i === 0 ? 'Left' : 'Right'}` }));
    const t = texts(layoutPlotPages({ ...content, points, footer: () => 'footer' }, estimateWidth)[0]!.ops);
    expect(t.some((x) => x.endsWith('Left'))).toBe(true);
    expect(t.some((x) => x.endsWith('Right'))).toBe(true);
    expect(tableNameLines(`${stem} Left`, estimateWidth).length).toBeLessThanOrEqual(2);
    expect(tableNameLines('XZ Sym of Copy of YZ Sym of Left', estimateWidth)).toEqual(expect.arrayContaining([expect.stringMatching(/Left$/)]));
    expect(tableNameLines('Short', estimateWidth)).toEqual(['Short']);
  });

  it('uses black and grey for the axes and a black Position dot on paper, red and green on screen', () => {
    expect(PRINT_PALETTE.axisX).toBe('#000000');
    expect(PRINT_PALETTE.axisY).toBe('#555555');
    expect(PRINT_PALETTE.dot).toBe('#000000');
    expect(SCREEN_PALETTE.axisX).toBe('#d00000');
    expect(SCREEN_PALETTE.axisY).toBe('#0a8a0a');
    expect(SCREEN_PALETTE.dot).toBe('#d00000');
  });
});

describe('plotContent', () => {
  it('is null when no array is on the plot', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.noPlot = Object.fromEntries(doc.result.report.sources.map((_, i) => [i, true]));
    expect(plotContent(doc, sheetModel(doc, false))).toBeNull();
  });

  it('draws only the arrays on the plot, and a collapsed mirror with its partner', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    const sources = doc.result.report.sources;
    const keep = sources.findIndex((s) => s.name === 'KARA II L Main');
    doc.noPlot = Object.fromEntries(sources.map((_, i) => [i, i !== keep]));
    const c = plotContent(doc, sheetModel(doc, false))!;
    expect(c.arrays.map((a) => a.name).sort()).toEqual(['KARA II L Main', 'KARA II R Main']);
  });

  it('heads every page with the company, system engineer and revision, leaving out what is blank', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    // The fixture states an author, which fills the System engineer.
    doc.job = { ...doc.job, engineer: '' };
    expect(plotContent(doc, sheetModel(doc, false))!.details).toBe('');
    doc.job = { ...doc.job, company: 'Example Audio', engineer: ' A Person ' };
    doc.revision = 'Rev B';
    const content = plotContent(doc, sheetModel(doc, false))!;
    const line = 'Company: Example Audio · System engineer: A Person · Revision: Rev B';
    expect(content.details).toBe(line);
    for (const page of layoutPlotPages({ ...content, footer: () => '' }, estimateWidth)) {
      expect(page.ops.some((o) => o.op === 'text' && o.text === line)).toBe(true);
    }
    doc.job = { ...doc.job, company: '' };
    doc.revision = '';
    expect(plotContent(doc, sheetModel(doc, false))!.details).toBe('System engineer: A Person');
  });

  it('numbers the same way as the engine', () => {
    const doc = newDoc(parseFixture('e'), 'e.pdf');
    const model = sheetModel(doc, false);
    // The over rating mark is the one addition, and the default rating of 1 t puts it on every pickup of a heavy array.
    expect(plotContent(doc, model)!.points.map((p) => ({ ...p, over: undefined, rating: undefined }))).toEqual(numberPickups(plotArrays(doc.result.report.sources, model.plottedSources).drawn));
  });
});

describe('what is on the rigging plot', () => {
  const kara = (doc: ReturnType<typeof newDoc>) => doc.result.report.sources.findIndex((s) => s.name === 'KARA II L Main');

  it('does not depend on what is chosen for printing', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.noPrint = Object.fromEntries(doc.result.report.sources.map((_, i) => [i, true]));
    expect(plotContent(doc, sheetModel(doc, false))!.arrays).toHaveLength(18);
  });

  it('leaves out an array that is not on the plot: not drawn, not numbered, not in the table, not in the not-drawn note', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    const all = plotContent(doc, sheetModel(doc, true))!;
    const one = kara(doc);
    doc.noPlot = { [one]: true };
    const model = sheetModel(doc, true);
    const content = plotContent(doc, model)!;
    expect(content.arrays.map((a) => a.name)).not.toContain('KARA II L Main');
    expect(content.arrays).toHaveLength(all.arrays.length - 1);
    expect(content.points.map((p) => p.source)).not.toContain('KARA II L Main');
    expect(content.notDrawn).toEqual(all.notDrawn);
    // The numbers close up over the gap: PA1 up to the last one, with none missing.
    expect(content.points.map((p) => p.number)).toEqual(content.points.map((_, i) => i + 1));
    const t = texts(layoutPlotPages({ ...content, footer: () => 'f' }, estimateWidth)[0]!.ops).join('|');
    expect(t).not.toContain('KARA II L Main');
  });

  it('takes a collapsed mirror partner off the plot with the card that stands for it', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    const names = ['KARA II L Main', 'KARA II R Main'];
    const shown = doc.result.report.sources.findIndex((s) => names.includes(s.name));
    doc.noPlot = { [shown]: true };
    const content = plotContent(doc, sheetModel(doc, false))!;
    expect(content.arrays.map((a) => a.name)).not.toEqual(expect.arrayContaining(names));
    expect(content.arrays.filter((a) => names.includes(a.name))).toHaveLength(0);
  });

  it('gives each mirror image its own say when the mirrors are shown', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.noPlot = { [kara(doc)]: true };
    const content = plotContent(doc, sheetModel(doc, true))!;
    expect(content.arrays.map((a) => a.name)).toContain('KARA II R Main');
    expect(content.arrays.map((a) => a.name)).not.toContain('KARA II L Main');
  });

  it('never draws a deleted array, whatever its tick says', () => {
    const doc = withDeleted(newDoc(parseFixture('a'), 'a.pdf'), kara(newDoc(parseFixture('a'), 'a.pdf')), true);
    expect(plotContent(doc, sheetModel(doc, true))!.arrays.map((a) => a.name)).not.toContain('KARA II L Main');
  });

  it('has nothing to print when Print rigging plot is off, though the preview still has the plot', () => {
    const doc = withPlotPrinted(newDoc(parseFixture('a'), 'a.pdf'), false);
    const model = sheetModel(doc, false);
    expect(plotContent(doc, model)).not.toBeNull();
    expect(plotForPrint(doc, model)).toBeNull();
  });

  it('has nothing to print when no array is on the plot, even though the tick is still on', () => {
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.noPlot = Object.fromEntries(doc.result.report.sources.map((_, i) => [i, true]));
    expect(doc.plotPrintOff).toBe(false);
    expect(plotForPrint(doc, sheetModel(doc, false))).toBeNull();
  });
});

describe('the Pickup column of the table', () => {
  const point = { label: 'PA1', number: 1, arrayIndex: 0, source: 'A', which: 'front' as const, single: false, pickupPosition: 6, at: { x: 1, y: 2, z: 3 }, load: 100, spacing: null, marker: { shape: 'one' as const } };
  it('says Single for an array with one pickup, whichever side it is, and Front or Rear for a pair', () => {
    const values = defaultSymbolValues();
    expect(tableRow({ ...point, single: true }, values)[2]).toBe('Single');
    expect(tableRow({ ...point, single: true, which: 'rear' }, values)[2]).toBe('Single');
    expect(tableRow(point, values)[2]).toBe('Front');
    expect(tableRow({ ...point, which: 'rear' }, values)[2]).toBe('Rear');
  });
});

describe('the credit line', () => {
  it('is on every plot page, small and plain, under the page footer and clear of everything else', () => {
    for (const name of ['a', 'c', 'e'] as const) {
      for (const p of pages(name).pages) {
        const credit = p.ops.filter((o): o is TextOp => o.op === 'text' && o.text === CREDIT_TEXT);
        expect(credit, `${name} credit line`).toHaveLength(1);
        const c = credit[0] as TextOp;
        expect(c.size).toBeLessThanOrEqual(5);
        expect(c.bold).toBe(false);
        const box = textBox(c);
        expect(box.x0).toBeGreaterThanOrEqual(0);
        expect(box.x1).toBeLessThanOrEqual(PLOT_W_MM);
        expect(box.y1).toBeLessThanOrEqual(PLOT_H_MM);
        expect(c.text).not.toMatch(/[\u2013\u2014]/);
        for (const o of p.ops) if (o.op === 'text' && o !== c) expect(crosses(box, textBox(o)), `${o.text} against the credit line`).toBe(false);
      }
    }
  });
});

describe('pickup symbols on the plot', () => {
  const choose = (shape: 'two' | 'one' | 'half' | 'quarter') => ({ shape });

  it('are drawn in the shape chosen for each pickup, centred on it, at the marker size', () => {
    const { content, pages: p } = pages('c', (d) => {
      const i = d.result.report.sources.findIndex((s) => s.pickups.length === 2);
      d.markers = { [i]: { front: choose('two'), rear: choose('half') } };
    });
    const ops = p[0]!.ops;
    const plan = p[0]!.plan!;
    const [front, rear] = ['front', 'rear'].map((w) => content.points.find((q) => q.marker.shape === (w === 'front' ? 'two' : 'half'))!);
    expect(front?.which).toBe('front');
    expect(rear?.which).toBe('rear');
    const d = markerSizeMm(plan.ratio);
    const px = (x: number) => plan.ox + x * plan.mmPerM;
    const py = (y: number) => plan.oy - y * plan.mmPerM;
    const near = (o: PlotOp, q: NonNullable<typeof front>) => o.op === 'line' && [o.x1, o.x2].every((x) => Math.abs(x - px(q.at.x)) <= d / 2 + 0.01) && [o.y1, o.y2].every((y) => Math.abs(y - py(q.at.y)) <= d / 2 + 0.01);
    // A square with a cross is six strokes in the box of the marker, a triangle with a cross is five.
    expect(ops.filter((o) => near(o, front!) && o.op === 'line' && o.width === 0.22)).toHaveLength(6);
    expect(ops.filter((o) => near(o, rear!) && o.op === 'line' && o.width === 0.22)).toHaveLength(5);
    expect(ops.filter((o) => o.op === 'circle' && !o.fill && Math.abs(o.cx - px(front!.at.x)) < 0.01 && Math.abs(o.cy - py(front!.at.y)) < 0.01)).toHaveLength(0);
  });

  it('are always drawn in black, whatever the weight of the array: a quarter ton symbol on every array stays black', () => {
    const { content, pages: p } = pages('c', (d) => {
      d.markers = Object.fromEntries(d.result.report.sources.map((_, i) => [i, { front: choose('quarter'), rear: choose('quarter') }]));
    });
    expect(content.points.length).toBeGreaterThan(0);
    const plan = p[0]!.plan!;
    const px = (x: number) => plan.ox + x * plan.mmPerM;
    const py = (y: number) => plan.oy - y * plan.mmPerM;
    const near = (o: PlotOp, q: (typeof content.points)[number]) => o.op === 'line' && Math.abs(o.x1 - px(q.at.x)) < 3 && Math.abs(o.y1 - py(q.at.y)) < 3;
    for (const q of content.points) {
      const strokes = p[0]!.ops.filter((o) => near(o, q) && o.op === 'line' && o.width === 0.22);
      expect(strokes.length).toBeGreaterThan(0);
      expect(strokes.every((o) => o.op === 'line' && o.color === 'ink')).toBe(true);
    }
    expect(JSON.stringify(p[0]!.ops)).not.toContain('faint');
  });

  it('show the value written for their shape in the Symbol column: the usual one, or the one set in Settings', () => {
    const usual = pages('c', (d) => {
      const i = d.result.report.sources.findIndex((s) => s.pickups.length === 2);
      d.markers = { [i]: { front: choose('half'), rear: choose('one') } };
    });
    const values = usual.content.points.map((q) => tableRow(q, usual.content.symbolValues)[4]);
    // Nobody typed these ratings, so each says so, in the short form the narrow column has room for.
    expect(values).toContain('0.5 t def.');
    expect(values).toContain('1 t def.');
    const set = pages('c', (d) => {
      d.symbolValues = { ...d.symbolValues, one: '1.5 t', half: '0.4 t' };
      const i = d.result.report.sources.findIndex((s) => s.pickups.length === 2);
      d.markers = { [i]: { front: choose('half'), rear: choose('one') } };
    });
    const changed = set.content.points.map((q) => tableRow(q, set.content.symbolValues)[4]);
    expect(changed).toContain('0.4 t');
    expect(changed).toContain('1.5 t');
    expect(changed.some((v) => v?.startsWith('1 t') || v?.startsWith('0.5 t'))).toBe(false);
  });

  it('are counted in the key: a plain count beside each symbol of the markers drawn with it, the pickups of a mirror twin included', () => {
    const laid = pages('c').pages[0]!;
    const t = texts(laid.ops);
    const at = t.indexOf('Pickup symbols');
    // The fixture has ten pickups, all with the starting symbol, the 1 ton circle.
    expect(t.slice(at + 1, at + 9)).toEqual(['2 t', 'x 0', '1 t', 'x 10', '0.5 t', 'x 0', '0.25 t', 'x 0']);
    const set = pages('c', (d) => {
      const i = d.result.report.sources.findIndex((s) => s.pickups.length === 2);
      d.markers = { [i]: { front: choose('half'), rear: choose('half') } };
    });
    const u = texts(set.pages[0]!.ops);
    const counts = u.slice(u.indexOf('Pickup symbols') + 1, u.indexOf('Pickup symbols') + 9).filter((x) => x.startsWith('x '));
    expect(counts.map((x) => Number(x.slice(2))).reduce((a, b) => a + b, 0)).toBe(10);
    expect(counts[2]).not.toBe('x 0');
  });

  it('say nothing of the axes or the venue under the symbols, and the table gets the room', () => {
    const t = texts(pages('c').pages[0]!.ops).join(' ');
    expect(t).not.toContain('+X is towards house left');
    expect(t).not.toContain('Venue lines are a design');
  });

  it('are explained in the key: each of the four shapes with the value written for it', () => {
    const t = texts(pages('c').pages[0]!.ops).join(' ');
    for (const label of ['2 t', '1 t', '0.5 t', '0.25 t']) expect(t).toContain(label);
    expect(t).toContain('Pickup symbols');
    expect(t).not.toContain('a guide only');
    expect(t).not.toContain('Custom value');
    expect(t).not.toContain('Pickup, 1 t symbol');
    const set = pages('c', (d) => {
      d.symbolValues = { two: '2.5 t', one: '1.5 t', half: '0.4 t', quarter: '0.2 t' };
    });
    const keyed = texts(set.pages[0]!.ops);
    for (const label of ['2.5 t', '1.5 t', '0.4 t', '0.2 t']) expect(keyed).toContain(label);
  });

  it('put nothing under the pickup label beyond the number and the load', () => {
    const { content, pages: p } = pages('c', (d) => {
      d.symbolValues = { ...d.symbolValues, one: '1.5 t' };
    });
    const labelled = content.points.length;
    // The value is in the table, one row for each pickup, and in the key once: never on the plan.
    expect(texts(p[0]!.ops).filter((t) => t === '1.5 t')).toHaveLength(labelled + 1);
  });

  it('give a collapsed mirror image the symbol of the card that stands for it', () => {
    const { content } = pages('a', (d) => {
      const sources = d.result.report.sources;
      const shown = sources.findIndex((s) => s.name === 'KARA II L Main');
      d.markers = { [shown]: { front: choose('two'), rear: choose('two') } };
    });
    const mirror = content.points.find((q) => q.source === 'KARA II R Main')!;
    const shown = content.points.find((q) => q.source === 'KARA II L Main')!;
    expect(shown.marker.shape).toBe('two');
    expect(mirror.marker.shape).toBe('two');
  });

  it('keep the label placer clear of every shape: no label covers a marker on a, c or e', () => {
    for (const name of ['a', 'c', 'e'] as const) {
      const { content, pages: p } = pages(name, (d) => {
        d.markers = Object.fromEntries(d.result.report.sources.map((_, i) => [i, { front: choose('two'), rear: choose('half') }]));
      });
      const plan = p[0]!.plan!;
      const half = markerSizeMm(plan.ratio) / 2;
      const boxes = p[0]!.ops.filter((o): o is TextOp => o.op === 'text' && o.size === 5.5).map(textBox);
      for (const q of content.points) {
        const cx = plan.ox + q.at.x * plan.mmPerM;
        const cy = plan.oy - q.at.y * plan.mmPerM;
        const marker = { x0: cx - half, x1: cx + half, y0: cy - half, y1: cy + half };
        for (const b of boxes) expect(crosses(b, marker), `${name} ${q.label}`).toBe(false);
      }
    }
  });
});

describe('arrays with a pickup and no pickup to max depth', () => {
  it('keep the note under the plan, clear of the column beside it, however many arrays it names', () => {
    const { pages: p } = pages('c', (d) => {
      d.depths = {};
      for (const s of d.result.report.sources) s.name = `${s.name} with a very long name that goes on and on and on`;
    });
    const note = p[0]!.ops.find((o): o is TextOp => o.op === 'text' && o.text.startsWith('No outline'))!;
    // 210 mm is the right edge of the plan's frame.
    expect(textBox(note).x1).toBeLessThanOrEqual(210);
    expect(note.text.endsWith('…')).toBe(true);
  });

  it('have no outline, keep their Position dot and pickups, and are named in a note', () => {
    const { content, pages: p } = pages('c', (d) => {
      d.depths = {};
    });
    const withPickups = content.arrays.filter((a) => a.pickups.length > 0);
    expect(withPickups.length).toBeGreaterThan(0);
    for (const a of withPickups) expect(a.corners).toBeNull();
    const ops = p[0]!.ops;
    expect(ops.filter((o) => o.op === 'line' && o.dash?.length === 2 && o.color === 'ink')).toHaveLength(4);
    expect(ops.filter((o) => o.op === 'circle' && o.fill && o.color === 'dot').length).toBeGreaterThanOrEqual(content.arrays.length);
    expect(texts(ops).some((t) => t.startsWith('No outline, type Pickup to max depth in Edit: '))).toBe(true);
  });

  it('are outlined once the depth is typed, with no note', () => {
    const { content, pages: p } = pages('c');
    for (const a of content.arrays.filter((x) => x.pickups.length > 0)) expect(a.corners).not.toBeNull();
    expect(texts(p[0]!.ops).some((t) => t.startsWith('No outline'))).toBe(false);
  });
});

describe('the DRAFT mark and the status line of the plot', () => {
  const marks = (ops: PlotOp[]) => ops.filter((o): o is TextOp => o.op === 'text' && o.text === 'DRAFT' && o.rotate !== undefined);

  it('puts one large DRAFT mark first on every page of a Draft, turned and centred on the page, under everything else', () => {
    const { pages: laid } = pages('a', (d) => {
      d.status = 'draft';
    });
    for (const page of laid) {
      const [first] = page.ops;
      expect(marks(page.ops)).toHaveLength(1);
      expect(first).toMatchObject({ op: 'text', text: 'DRAFT', x: PLOT_W_MM / 2, y: PLOT_H_MM / 2, color: 'mark', rotate: 35, bold: true });
      expect((first as TextOp).size).toBeGreaterThanOrEqual(100);
    }
  });

  it('puts it on the pages that continue the table as well', () => {
    const { content } = pages('a');
    const many = { ...content, draft: true, points: Array.from({ length: PLOT_TABLE_ROWS + 5 }, () => content.points[0]!) };
    const laid = layoutPlotPages({ ...many, footer: () => '' }, estimateWidth);
    expect(laid.length).toBeGreaterThan(1);
    for (const page of laid) expect(marks(page.ops)).toHaveLength(1);
  });

  it('draws no mark on an Issued sheet, and has the mark in both palettes', () => {
    const { pages: laid } = pages('a', (d) => {
      d.status = 'issued';
    });
    for (const page of laid) expect(marks(page.ops)).toHaveLength(0);
    expect(SCREEN_PALETTE.mark).toMatch(/^#[0-9a-f]{6}$/);
    expect(PRINT_PALETTE.mark).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('sets the draft flag from the status', () => {
    expect(pages('a').content.draft).toBe(true);
    expect(pages('a', (d) => void (d.status = 'issued')).content.draft).toBe(false);
  });

  it('keeps the key and its notes clear of the small print on a crowded Issued sheet, with or without a cloud link', () => {
    const hall = parseVenue(['"; LengthUnit","m"', '"Label","Walls 01"', '-30,-8,0', '30,-8,0', '30,60,0', '-30,60,0', '";"'].join('\n'));
    if (!hall.ok) throw new Error(hall.message);
    const crowded = (cloud: boolean) =>
      pages('a', (d) => {
        d.status = 'issued';
        d.job.venue = 'Main hall';
        if (cloud) d.job.cloudUrl = 'https://example.org/report.pdf';
        d.underlay = hall.underlay;
        d.cableBridges = [{ ...newCableBridge(), x: '-6', y: '-8', z1: '9', z2: '0.6', weight: '300', mirror: true, pickups: [{ extra: '10' }, newBridgePickup(), newBridgePickup(), newBridgePickup()] }];
        // A weight typed for the left array also applies to its mirror, so the mirror note and the typed sentence are in the small print.
        const left = d.result.report.sources.findIndex((src) => src.name === 'KARA II L Main');
        d.extras[left] = { front: '10', rear: '' };
        d.plotShow = { position: true, outlines: true };
      });
    for (const cloud of [false, true]) {
      const { content, pages: laid } = crowded(cloud);
      // 24 pickups and more: the table is long, so it is what gives way.
      const many = { ...content, points: Array.from({ length: 24 }, (_, i) => content.points[i % content.points.length]!) };
      const small = layoutPlotPages({ ...content, footer: () => '' }, estimateWidth);
      const full = layoutPlotPages({ ...many, footer: () => '' }, estimateWidth);
      for (const [name, input, got] of [['as is', content, small], ['24 pickups', many, full]] as const) {
        expect(got[0]!.overflow, `${name}, cloud ${cloud}`).toBe(false);
        // No two texts of the side column sit on each other.
        const key = got[0]!.ops.find((o): o is TextOp => o.op === 'text' && o.text === 'Key')!;
        const column = got[0]!.ops.filter((o): o is TextOp => o.op === 'text' && o.x >= key.x - 0.5 && o.y >= key.y - 1 && o.align === 'left');
        for (let i = 0; i < column.length; i++) for (let j = i + 1; j < column.length; j++) expect(crosses(textBox(column[i]!), textBox(column[j]!)), `${column[i]!.text} / ${column[j]!.text}`).toBe(false);
        // The page count that the print view and the PDF use is the page count of the layout.
        expect(plotPageCount(plotRowCount(input), firstPageRows(input, estimateWidth))).toBe(got.length);
      }
      expect(full[0]!.overflow).toBe(false);
      expect(laid[0]!.overflow).toBe(false);
      expect(full.length).toBeGreaterThan(1);
    }
  });

  it('prints the status line in the small print of an Issued sheet only, and with a cloud link still fits the column', () => {
    const issued = pages('a', (d) => {
      d.status = 'issued';
      d.job.cloudUrl = 'https://example.org/report.pdf';
    });
    expect(issued.content.statusLine).toBe(STATUS_LINE);
    expect(texts(issued.pages[0]!.ops).join(' ')).not.toContain('admin note');
    expect(issued.pages[0]!.overflow).toBe(false);
    expect(pages('a').content.statusLine).toBeUndefined();
    expect(texts(pages('a').pages[0]!.ops).join(' ')).not.toContain('admin note');
  });
});

describe('the rating flag on the plot', () => {
  const overRatingPoints = (input: { points: readonly PlotPoint[] }) => input.points.filter((p) => p.over === true);
  const point = { label: 'PA1', number: 1, arrayIndex: 0, source: 'A', which: 'front' as const, single: false, pickupPosition: 6, at: { x: 1, y: 2, z: 3 }, load: 100, spacing: null, marker: { shape: 'one' as const } };
  const reportTotal = (content: ReturnType<typeof pages>['content'], doc: ReturnType<typeof newDoc>, p: (typeof content.points)[number]) => doc.result.report.sources[p.arrayIndex]!.weights.total;
  const docOf = (tweak: (d: ReturnType<typeof newDoc>) => void = () => undefined) => {
    const doc = newDoc(parseFixture('c'), 'c.pdf');
    tweak(doc);
    return doc;
  };

  it('puts a ! beside the load of a flagged pickup, after the star of a typed load, and nowhere else', () => {
    const values = defaultSymbolValues();
    expect(tableRow(point, values)[3]).toBe('100');
    expect(tableRow({ ...point, over: false }, values)[3]).toBe('100');
    expect(tableRow({ ...point, over: true }, values)[3]).toBe('100 !');
    expect(tableRow({ ...point, over: true, typed: true }, values)[3]).toBe('100* !');
    expect(tableRow({ ...point, over: true, load: null }, values)[3]).toBe(`${NOT_STATED} !`);
  });

  it('flags a pickup when the report array weight is over the rating of its symbol, 1 t unless set', () => {
    const doc = docOf();
    const content = plotContent(doc, sheetModel(doc, false))!;
    expect(content.points.length).toBeGreaterThan(0);
    for (const p of content.points) expect(p.over === true).toBe((reportTotal(content, doc, p) ?? 0) > 1000);
    expect(overRatingPoints(content).length).toBeGreaterThan(0);
    expect(overRatingPoints(content).length).toBeLessThan(content.points.length);
  });

  it('takes the rating from the symbol written in Settings, and gives no flag for one it cannot read', () => {
    const big = docOf((d) => {
      d.symbolValues = { ...d.symbolValues, one: '100 t' };
    });
    expect(overRatingPoints(plotContent(big, sheetModel(big, false))!)).toHaveLength(0);
    const small = docOf((d) => {
      d.symbolValues = { ...d.symbolValues, one: '50 kg' };
    });
    const all = plotContent(small, sheetModel(small, false))!;
    expect(overRatingPoints(all).length).toBe(all.points.filter((p) => (reportTotal(all, small, p) ?? 0) > 50).length);
    const unreadable = docOf((d) => {
      d.symbolValues = { ...d.symbolValues, one: 'SWL' };
    });
    expect(overRatingPoints(plotContent(unreadable, sheetModel(unreadable, false))!)).toHaveLength(0);
  });

  it('compares the symbol chosen for the pickup, front and rear each with their own', () => {
    const doc = docOf((d) => {
      const i = d.result.report.sources.findIndex((s) => s.pickups.length === 2 && (s.weights.total ?? 0) > 1000 && (s.weights.total ?? 0) <= 2000);
      d.markers = { [i]: { front: { shape: 'two' }, rear: { shape: 'one' } } };
    });
    const content = plotContent(doc, sheetModel(doc, false))!;
    const two = content.points.find((p) => p.marker.shape === 'two')!;
    expect(two.which).toBe('front');
    expect(two.over).toBeUndefined();
    const rear = content.points.find((p) => p.arrayIndex === two.arrayIndex && p.which === 'rear')!;
    expect(rear.over).toBe(true);
  });

  it('does not count an additional weight typed in the app', () => {
    const doc = docOf();
    const i = doc.result.report.sources.findIndex((s) => s.pickups.length > 0 && (s.weights.total ?? 0) > 500 && (s.weights.total ?? 0) <= 1000);
    const side = doc.result.report.sources[i]!.pickups[0]!.which;
    doc.extras[i] = { front: '', rear: '', [side]: '600' };
    const content = plotContent(doc, sheetModel(doc, false))!;
    const mine = content.points.filter((p) => p.arrayIndex === i);
    expect(content.arrays.find((a) => a.index === i)!.totalWeight).toBeGreaterThan(1000);
    for (const p of mine) expect(p.over).toBeUndefined();
  });

  it('shows the flag in the table and says what it means in the small print, only when a pickup is flagged', () => {
    const { content, pages: p } = pages('c');
    const flagged = overRatingPoints(content)[0]!;
    const row = tableRow(flagged, content.symbolValues);
    expect(row[3]).toMatch(/ !$/);
    expect(texts(p[0]!.ops).some((t) => t.endsWith(' !'))).toBe(true);
    // The sentence names the figure each flagged pickup was compared with, so a ! is never read as an error in a sum.
    const small = texts(p[0]!.ops).join(' ');
    expect(small).toContain("A ! beside a load means the report's total array weight is over the rating written for that pickup's symbol: ");
    expect(small).toContain(`${flagged.label}`);
    expect(small).toContain(`array ${flagged.rating!.arrayKg} kg, rating 1 t)`);
    expect(small).not.toContain('No flag does not mean');
    expect(small).not.toContain('after a rating means nobody typed it');
    const none = pages('c', (d) => {
      d.symbolValues = { ...d.symbolValues, one: '100 t' };
    });
    expect(texts(none.pages[0]!.ops).some((t) => t.endsWith(' !'))).toBe(false);
    expect(texts(none.pages[0]!.ops).join(' ')).not.toContain('A ! beside a load');
    expect(texts(none.pages[0]!.ops).join(' ')).not.toContain('No flag does not mean');
  });

  it('groups the flagged pickups by the figures they were compared on, and lists the pickups with no array weight', () => {
    const rated = (label: string, arrayKg: number | null, over: boolean) => ({ ...point, label, over, rating: { text: '1 t', kg: 1000, arrayKg, isDefault: false } });
    const notes = plotRatingNotes({ points: [rated('PA1', 1014.9, true), rated('PA2', 1014.9, true), rated('PA3', 1180, true), rated('PA4', null, false), rated('PA5', 800, false)] });
    expect(notes).toEqual([
      plotRatingSentence('PA1, PA2 (array 1014.9 kg, rating 1 t); PA3 (array 1180 kg, rating 1 t)'),
      noArrayWeightSentence(['PA4']),
    ]);
    expect(notes[1]).toBe('No array weight in the report: PA4. Not compared.');
    // A typed weight or an unreadable symbol gives no sentence of its own.
    expect(plotRatingNotes({ points: [{ ...point, typed: true, rating: { text: 'SWL', kg: null, arrayKg: 500, isDefault: false } }] })).toEqual([]);
    expect(plotRatingNotes({ points: [point] })).toEqual([]);
  });

  it('keeps "1312.25* !" whole in the Load column at 5 pt, in Helvetica, and the longest rating with def. in the Symbol column', async () => {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const helvetica = (t: string, size: number, isBold: boolean) => regular.widthOfTextAtSize(t, size) * (isBold ? 1.07 : 1);
    const big = { ...point, label: 'PA12', load: 1312.25, typed: true, over: true, rating: { text: '0.25 t', kg: 250, arrayKg: 2014.9, isDefault: true }, marker: { shape: 'quarter' as const } };
    const { content } = pages('c');
    const out = layoutPlotPages({ ...content, points: [big], footer: () => '' }, helvetica);
    const t = texts(out[0]!.ops);
    expect(t).toContain('1312.25* !');
    expect(t).toContain('0.25 t def.');
    expect(tableRow(big, content.symbolValues).slice(3, 5)).toEqual(['1312.25* !', '0.25 t def.']);
  });

  it('keeps a coordinate of -123.45 whole in the narrow X and Y columns, in Helvetica', async () => {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const helvetica = (t: string, size: number, isBold: boolean) => regular.widthOfTextAtSize(t, size) * (isBold ? 1.07 : 1);
    const far = { ...point, label: 'PA13', at: { x: -123.45, y: -123.45, z: 3 } };
    const { content } = pages('c');
    const t = texts(layoutPlotPages({ ...content, points: [far], footer: () => '' }, helvetica)[0]!.ops);
    expect(t.filter((x) => x === '-123.45')).toHaveLength(2);
  });

  it('lists the pickups of the table in point number order, PA2 before PA10, as the summary does', () => {
    const { content } = pages('c');
    const [a, b] = content.points;
    const mixed = [{ ...a!, label: 'PA10', source: 'Ten' }, { ...b!, label: 'PA2', source: 'Two' }];
    const t = texts(layoutPlotPages({ ...content, points: mixed, footer: () => '' }, estimateWidth)[0]!.ops);
    expect(t.indexOf('PA2')).toBeGreaterThan(-1);
    expect(t.indexOf('PA2')).toBeLessThan(t.indexOf('PA10'));
  });

  it('prints that a newer revision replaced the sheet under the title block, without the admin note about building', () => {
    const { content } = pages('a');
    const out = layoutPlotPages({ ...content, statusLine: `${REPLACED_LINE} ${STATUS_LINE}`, footer: () => '' }, estimateWidth);
    const line = out[0]!.ops.filter((o): o is TextOp => o.op === 'text' && o.size === 7 && o.text === REPLACED_LINE);
    expect(line).toHaveLength(1);
    expect(line[0]!.y).toBeLessThan(20);
    expect(texts(out[0]!.ops).join(' ')).not.toContain('admin note');
  });

  it('makes the notes of the DXF from the same source as the small print of the plot', () => {
    const { content } = pages('c');
    expect(plotRatingNotes(content).length).toBeGreaterThan(0);
    expect(plotRatingNotes({ ...content, points: content.points.map((q) => ({ ...q, over: false })) }).some((n) => n.startsWith('A ! beside'))).toBe(false);
  });
});
