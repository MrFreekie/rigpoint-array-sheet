/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-dynamic-delete -- these tests poke arbitrary JSON into a saved file */
// Format 31: the optional X axis of the plot, and what it does to every X/Y figure when it is the origin.

import { describe, expect, it } from 'vitest';
import { riggingFixations, riggingRows } from '../engine/sheet';
import { originShift, shiftRows, shiftY, typedShown, typedStored, xAxisOf } from '../engine/x-axis';
import { openFileText, serialiseDoc } from '../files/array-file-io';
import { editKey, newDoc, type Doc, type Job } from '../files/doc';
import { parseVenue } from '../engine/underlay';
import { parseFixture } from '../testing/fixtures';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth } from './array-image';
import { cardContent, cardContext } from './card-content';
import { riggingFootnotes } from './pdf-layout';
import { plotDxf } from './plot-dxf';
import { plotContent, pointRowsOf } from './plot-input';
import { layoutPlotPages, type PlotOp } from './plot-layout';

const NOW = new Date('2026-12-22T10:30:00.000Z');
const AXIS: Partial<Job> = { xAxisShow: true, xAxisY: '4.5', xAxisLabel: 'DSE', xAxisOrigin: true };
const NO_AXIS: Partial<Job> = { xAxisShow: false };

function docWith(job: Partial<Job>, name: 'a' | 'c' = 'a'): Doc {
  const doc = newDoc(parseFixture(name), `${name}.pdf`);
  doc.job = { ...doc.job, origin: 'centre of the stage edge', ...job };
  doc.plotShow = { position: true, outlines: true };
  doc.result.report.sources.forEach((src, i) => {
    if (src.pickups.length > 0) doc.depths[i] = '1.5';
  });
  doc.customPoints = [{ name: 'FOH', x: '1', y: '10', z: '', shape: 'one', weight: '', notes: '' }];
  return doc;
}

const content = (doc: Doc) => plotContent(doc, sheetModel(doc, false))!;
const texts = (doc: Doc): string[] => layoutPlotPages({ ...content(doc), footer: () => '' }, estimateWidth).flatMap((p) => p.ops.flatMap((o: PlotOp) => (o.op === 'text' ? [o.text] : [])));
const dxf = (doc: Doc): string => plotDxf({ ...content(doc), footer: () => '' }, estimateWidth)!;
/** The Y (group 20) of every circle on a DXF layer. */
function circleYs(text: string, layer: string): number[] {
  const l = text.split('\r\n');
  const out: number[] = [];
  for (let i = 0; i + 1 < l.length; i += 2) {
    if (l[i] !== '0' || l[i + 1] !== 'CIRCLE') continue;
    const e: Record<string, string> = {};
    for (let k = i + 2; k + 1 < l.length && l[k] !== '0'; k += 2) e[l[k]!] = l[k + 1]!;
    if (e['8'] === layer) out.push(Number(e['20']));
  }
  return out;
}

describe('the axis itself', () => {
  it('is none when off, blank or unreadable, and moves figures only as the origin', () => {
    expect(xAxisOf(docWith({}).job)).toBeNull();
    for (const xAxisY of ['', 'abc', '1,5', '1.234']) expect(xAxisOf(docWith({ ...AXIS, xAxisY }).job), xAxisY).toBeNull();
    expect(xAxisOf(docWith({ ...AXIS, xAxisLabel: '  ' }).job)).toEqual({ y: 4.5, label: 'X axis', origin: true });
    expect(originShift(xAxisOf(docWith({ ...AXIS, xAxisOrigin: false }).job))).toBe(0);
    expect(shiftY(4.5, 4.5)).toBe(0);
    expect(Object.is(shiftY(-0.0001, -0.0001), 0)).toBe(true);
    expect(shiftY(1.234, 1)).toBe(0.234);
  });

  it('shows a stored Y from the origin in use and stores what is typed back, leaving other text alone', () => {
    expect(typedShown('10', 4.5)).toBe('5.5');
    expect(typedStored('5.5', 4.5)).toBe('10');
    expect(typedStored('-4.5', 4.5)).toBe('0');
    for (const t of ['', '-', '1.', 'abc', '1,5']) {
      expect(typedStored(t, 4.5), t).toBe(t);
      expect(typedShown(t, 4.5), t).toBe(t);
    }
    expect(typedStored('10', 0)).toBe('10');
  });
});

describe('the saved file', () => {
  it('saves the four settings, brings them back and counts them as a change', () => {
    const doc = docWith(AXIS);
    const saved: any = JSON.parse(serialiseDoc(doc, '0.1.0', NOW));
    expect(saved.format).toBe('arraysheet/35');
    expect(saved.job).toMatchObject({ x_axis_show: true, x_axis_y: '4.5', x_axis_label: 'DSE', x_axis_origin: true });
    expect(openFileText(JSON.stringify(saved), null).doc.job).toMatchObject(AXIS);
    expect(editKey(doc)).not.toBe(editKey(docWith({})));
  });

  it('opens a version 30 file with no axis, and refuses a bad or newer one', () => {
    const saved: any = JSON.parse(serialiseDoc(docWith(AXIS), '0.1.0', NOW));
    const old = structuredClone(saved);
    old.format = 'arraysheet/30';
    for (const k of ['x_axis_show', 'x_axis_y', 'x_axis_label', 'x_axis_origin']) delete old.job[k];
    const opened = openFileText(JSON.stringify(old), null);
    expect(opened.warning).toBeNull();
    expect(opened.doc.job).toMatchObject({ xAxisShow: false, xAxisY: '', xAxisLabel: '', xAxisOrigin: false });
    const bad = (change: (f: any) => void, message: RegExp) => {
      const f = structuredClone(saved);
      change(f);
      expect(() => openFileText(JSON.stringify(f), null)).toThrow(message);
    };
    bad((f) => (f.job.x_axis_y = '1,5'), /X axis Y must be a figure/);
    bad((f) => (f.job.x_axis_label = 'x'.repeat(21)), /X axis label/);
    bad((f) => (f.job.x_axis_origin = 'yes'), /origin must be true or false/);
    bad((f) => (f.format = 'arraysheet/36'), /newer version/);
  });
});

describe('every output agrees', () => {
  const off = docWith(NO_AXIS);
  const on = docWith(AXIS);

  it('numbers the pickups the same and prints each Y less the axis Y', () => {
    const a = content(off);
    const b = content(on);
    expect(b.points.map((p) => [p.label, p.source, p.at.y])).toEqual(a.points.map((p) => [p.label, p.source, p.at.y]));
    const first = a.points[0]!;
    expect(texts(off)).toContain(first.at.y.toFixed(2));
    expect(texts(on)).toContain((first.at.y - 4.5).toFixed(2));
    expect(pointRowsOf(off, sheetModel(off, false))[0]).toContain('10.00*');
    expect(pointRowsOf(on, sheetModel(on, false))[0]).toContain('5.50*');
    const model = sheetModel(on, false);
    const rows = riggingRows(model.sources);
    expect(shiftRows(rows, 4.5).map((r) => r.y)).toEqual(rows.map((r) => shiftY(r.y, 4.5)));
  });

  it('says where the figures are measured from on the plot, key and summary', () => {
    const plot = texts(on).join(' ');
    expect(plot).toContain('X/Y are measured from DSE.');
    expect(plot).not.toContain('Soundvision Y =');
    expect(plot).toContain('DSE: Y = 0');
    expect(plot).toContain('Soundvision origin: centre of the stage edge');
    expect(texts(off).join(' ')).not.toContain('DSE');
    const shown = texts(docWith({ ...AXIS, xAxisOrigin: false })).join(' ');
    expect(shown).toContain('The X/Y values are measured from Soundvision origin');
    expect(shown).not.toContain('Y = 0');
    expect(riggingFootnotes(false, false, [], [], xAxisOf(on.job))[0]).toBe('X and Y are measured from DSE. Z is from the Soundvision origin, with no build level offset taken off. In the pickup table Z is the pickup Z.');
    expect(riggingFootnotes(false)[0]).toContain('X, Y and Z are measured from the Soundvision origin');
  });

  it('moves the DXF by the axis Y and says so', () => {
    const before = circleYs(dxf(off), 'POSITIONS');
    expect(before.length).toBeGreaterThan(0);
    expect(circleYs(dxf(on), 'POSITIONS')).toEqual(before.map((y) => y - 4500));
    expect(dxf(on).replace(/\r\n1\r\n/g, ' ')).toContain('The origin 0,0 is on DSE');
    expect(dxf(on)).toContain('TYPED_X_AXIS');
    expect(dxf(off)).not.toContain('TYPED_X_AXIS');
  });

  it('leaves the venue where it is on the plot and moves it with everything else in the DXF', () => {
    const venue = parseVenue('"; LengthUnit","m"\n"Label","Wall 01"\n1,2,0\n3,4,0\n');
    expect(venue.ok).toBe(true);
    const underlay = { ...(venue.ok ? venue.underlay : { layers: [] }), offsetY: '' };
    const still = { ...off, underlay };
    const moved = { ...on, underlay };
    const greys = (d: Doc) => layoutPlotPages({ ...content(d), footer: () => '' }, estimateWidth)[0]!.ops.filter((o) => o.op === 'segs' && o.color.startsWith('under'));
    // The axis at 4.5 m lies inside the extent of the arrays, so the page is laid out the same and the venue with it.
    expect(greys(still).length).toBeGreaterThan(0);
    expect(greys(moved)).toEqual(greys(still));
    const venueYs = (d: Doc): number[] => {
      const l = plotDxf({ ...content(d), footer: () => '' }, estimateWidth, { venue: true })!.split('\r\n');
      const out: number[] = [];
      for (let i = 0; i + 1 < l.length; i += 2) {
        if (l[i] !== '8' || !l[i + 1]!.startsWith('VENUE_')) continue;
        for (let k = i + 2; k + 1 < l.length && l[k] !== '0'; k += 2) if (l[k] === '20' || l[k] === '21') out.push(Number(l[k + 1]));
      }
      return out;
    };
    expect(venueYs(still).length).toBeGreaterThan(0);
    expect(venueYs(moved)).toEqual(venueYs(still).map((y) => y - 4500));
  });

  it('moves the fixations on the card and names the origin in their heading', () => {
    // None of the two fixtures states fixations, so one is added to the first array.
    const doc = docWith(AXIS);
    doc.result.report.sources[0]!.fixations = [{ name: 'Fr', at: { x: 1.2, y: 6.75, z: 8 } }];
    const card = (d: Doc) =>
      sheetModel(d, false)
        .entries.map((e) => cardContent(e, cardContext(d)))
        .find((c) => c.fixations.length > 0)!;
    const moved = card(doc);
    const still = card({ ...doc, job: { ...doc.job, ...NO_AXIS } });
    expect(moved.fixationColumns[0]).toBe('Fixations, X/Y from DSE');
    expect(still.fixationColumns[0]).toBe('Fixations from Soundvision origin');
    expect(still.fixations[0]?.[2]).toBe('6.75');
    expect(moved.fixations[0]?.[2]).toBe('2.25');
    expect(shiftRows(riggingFixations(doc.result.report.sources), 4.5)[0]?.y).toBe(2.25);
  });
});
