import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { plotContent } from '../print/plot-input';
import { sheetModel } from '../ui/sheet-model';
import { depthOf, markerOf, newDoc, patchOf, withDeleted, withDepth, withMarker, withOffset, withPatch, type Doc } from './doc';
import { copyToMirror, mirrorChange, mirrorPartner } from './mirror-copy';

/** The first pair of report `a` that has pickups: its two positions, and a document of it. */
function pair(): { doc: Doc; from: number; to: number } {
  const doc = newDoc(parseFixture('a'), 'a.pdf');
  const [from, to] = [...sheetModel(doc, false).mirrors].find(([i]) => doc.result.report.sources[i]!.pickups.length > 0)!;
  return { doc, from, to };
}

const auto = (d: Doc): Doc => ({ ...d, job: { ...d.job, mirrorAuto: true } });

describe('copy to mirror', () => {
  it('finds the partner from either side, and none once it is deleted', () => {
    const { doc, from, to } = pair();
    expect(mirrorPartner(doc, from)).toBe(to);
    expect(mirrorPartner(doc, to)).toBe(from);
    expect(mirrorPartner(withDeleted(doc, to, true), from)).toBeNull();
  });

  it('copies feeder, way and output cell by cell, and leaves the Amp IPs and filled cells under a blank one alone', () => {
    const { from, to, ...p } = pair();
    let doc = withPatch(p.doc, from, 0, 'feeder', 'F1');
    doc = withPatch(doc, from, 0, 'output', 'AB');
    doc = withPatch(doc, from, 0, 'ip', '1.12');
    doc = withPatch(doc, to, 0, 'ip', '2.12');
    doc = withPatch(doc, to, 0, 'way', '7');
    const done = copyToMirror(doc, from);
    expect(done.to).toBe(to);
    expect(patchOf(done.doc, to)[0]).toEqual({ feeder: 'F1', way: '7', ip: '2.12', output: 'AB' });
  });

  it('copies the depth, the offset and chosen symbols, and keeps what the partner has where the card has nothing', () => {
    const { from, to, ...p } = pair();
    let doc = withDepth(p.doc, from, '0.6');
    doc = withOffset(doc, from, '0.3');
    doc = withMarker(doc, from, 'front', { shape: 'two' });
    doc = withMarker(doc, to, 'rear', { shape: 'half' });
    const done = copyToMirror(doc, from);
    expect(depthOf(done.doc, to)).toBe('0.6');
    expect(done.doc.offsets[to]).toBe('0.3');
    const swapped = doc.result.report.sources[from]!.pickups.some((x) => x.side !== undefined);
    expect(markerOf(done.doc, to, swapped ? 'rear' : 'front')).toEqual({ shape: 'two' });
    // The partner's own choice on the other side stays: the card has the usual symbol there.
    expect(markerOf(copyToMirror(withMarker(p.doc, to, 'rear', { shape: 'half' }), from).doc, to, 'rear')).toEqual({ shape: 'half' });
  });

  it('copies nothing from a card with nothing typed, or with a refused figure, or on a read-only file', () => {
    const { from, ...p } = pair();
    expect(copyToMirror(p.doc, from)).toEqual({ doc: p.doc, to: null });
    expect(copyToMirror(withDepth(withOffset(p.doc, from, '1,5'), from, 'x'), from).to).toBeNull();
    const locked = { ...withDepth(p.doc, from, '0.6'), locked: true };
    expect(copyToMirror(locked, from).doc).toBe(locked);
  });

  it('gives the plot the same outlines and points whether the mirror images are shown or not', () => {
    const { from, ...p } = pair();
    const done = copyToMirror(withMarker(withDepth(p.doc, from, '0.6'), from, 'front', { shape: 'two' }), from).doc;
    expect(plotContent(done, sheetModel(done, false))).toEqual(plotContent(done, sheetModel(done, true)));
  });

  it('writes each change to the partner when auto is on, blanks included, and never the Amp IP', () => {
    const { from, to, ...p } = pair();
    let doc = auto(p.doc);
    doc = mirrorChange(withPatch(doc, from, 0, 'way', '3'), from, { kind: 'patch', row: 0, field: 'way' });
    expect(patchOf(doc, to)[0]!.way).toBe('3');
    doc = mirrorChange(withPatch(doc, from, 0, 'way', ''), from, { kind: 'patch', row: 0, field: 'way' });
    expect(patchOf(doc, to)[0]!.way).toBe('');
    const ip = withPatch(doc, from, 0, 'ip', '1.2');
    expect(mirrorChange(ip, from, { kind: 'patch', row: 0, field: 'ip' })).toBe(ip);
    doc = mirrorChange(withDepth(doc, to, '0.9'), to, { kind: 'depth' });
    expect(depthOf(doc, from)).toBe('0.9');
    const off = withDepth(p.doc, from, '0.6');
    expect(mirrorChange(off, from, { kind: 'depth' })).toBe(off);
  });
});
