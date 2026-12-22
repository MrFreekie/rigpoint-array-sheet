import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bridgeTable, cableBridges, newCableBridge } from '../engine/cable-bridges';
import { newCustomPoint } from '../engine/extra-points';
import type { MotorRef } from '../engine/motor-patch';
import { originShift, shiftRows, xAxisOf } from '../engine/x-axis';
import { riggingRows } from '../engine/sheet';
import { docToFile, openFileText, serialiseDoc } from '../files/array-file-io';
import { newDoc, withCableBridges, withCustomPoints, type Doc } from '../files/doc';
import { motorOf, withMotor } from '../files/motor';
import { readPdfItems } from '../files/pdf-items';
import { parseFixture } from '../testing/fixtures';
import { RiggingSummary } from '../ui/RiggingSummary';
import { pointLabelOf, extraPointsOf, pointRowsOf } from './plot-input';
import { renderPdf } from './pdf-export';
import { PrintSheet } from './PrintSheet';
import { sheetModel } from '../ui/sheet-model';

const NOW = new Date(2026, 9, 23, 9, 0);
/** The parts of a saved file these tests break on purpose. */
interface Loose { format: string; job: { motor_show?: unknown }; motor_patch?: { front: { feeder: string } }[] }

/** Report a with a custom point, a mirrored bridge and the X axis as origin, and a different feeder on six pickups. */
function sample(): { doc: Doc; marks: { ref: MotorRef; feeder: string }[] } {
  let d = newDoc(parseFixture('a'), 'a.pdf');
  d = { ...d, job: { ...d.job, motorShow: true, xAxisShow: true, xAxisY: '3', xAxisLabel: 'DSE', xAxisOrigin: true } };
  d = withCustomPoints(d, [{ ...newCustomPoint(), x: '1', y: '2' }]);
  d = withCableBridges(d, [{ ...newCableBridge(), x: '-5', y: '8', length: '10', z2: '2', weight: '100', mirror: true }]);
  const sources = d.result.report.sources;
  const side = (i: number) => sources[i]!.pickups[0]!.which;
  const refs: MotorRef[] = [
    { kind: 'array', index: 0, side: side(0) },
    { kind: 'array', index: 1, side: side(1) },
    { kind: 'custom', i: 0 },
    { kind: 'bridge', i: 0, pickup: 0, twin: false },
    { kind: 'bridge', i: 0, pickup: 1, twin: false },
    { kind: 'bridge', i: 0, pickup: 1, twin: true },
  ];
  const marks = refs.map((ref, n) => ({ ref, feeder: `ZQ${n}` }));
  for (const m of marks) d = withMotor(d, m.ref, 'feeder', m.feeder);
  return { doc: d, marks };
}

/** The name at the start of the row each marked feeder should be on. */
function pointOf(doc: Doc, ref: MotorRef): string {
  const model = sheetModel(doc, false);
  if (ref.kind === 'array') return riggingRows(model.sources, model.printedSources, () => null, pointLabelOf(model, 'PA')).find((r) => r.arrayIndex === ref.index && r.side === ref.side)!.point;
  if (ref.kind === 'custom') return 'C1';
  if (ref.kind === 'bridge') return `CB${(ref.twin ? 2 : 0) + ref.pickup + 1}`;
  return 'CP1';
}

afterEach(() => vi.unstubAllGlobals());

describe('the motor patch on the rigging summary', () => {
  it('puts each feeder on its own point on screen, in the print view and in the PDF', async () => {
    const { doc, marks } = sample();
    const model = sheetModel(doc, false);
    const shift = originShift(xAxisOf(doc.job));
    const screen = renderToStaticMarkup(
      <RiggingSummary
        rows={shiftRows(riggingRows(model.sources, model.live, () => null, pointLabelOf(model, 'PA')), shift)}
        points={pointRowsOf(doc, model)}
        pointRefs={extraPointsOf(doc, model).map((e) => e.ref)}
        bridges={bridgeTable(cableBridges(doc.cableBridges, 'CB'), doc.symbolValues, shift)}
        motor={{ of: (ref) => motorOf(doc, ref), onChange: () => {}, locked: false }}
      />,
    );
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const print = renderToStaticMarkup(<PrintSheet doc={doc} model={model} footer="" checks={0} />);
    vi.unstubAllGlobals();
    const items = await readPdfItems((await renderPdf({ doc, model, footer: '', checks: 0 })).slice());
    const last = Math.max(...items.map((i) => i.page));
    const summary = items.filter((i) => i.page === last);
    const rowsOf = (html: string) => html.split('<tr').slice(1);
    for (const { ref, feeder } of marks) {
      const point = pointOf(doc, ref);
      for (const html of [screen, print]) {
        const row = rowsOf(html).filter((r) => r.includes(feeder));
        expect(row.length, feeder).toBeGreaterThan(0);
        for (const r of row) expect(r, `${feeder} on ${point}`).toContain(`>${point}<`);
      }
      const at = summary.find((i) => i.text === feeder);
      expect(at, feeder).toBeDefined();
      expect(summary.some((i) => i.text === point && Math.abs(i.y - at!.y) < 2), `${feeder} on ${point} in the PDF`).toBe(true);
    }
  });

  it('keeps the tick and the values through save and open, and refuses a long feeder or a short list', () => {
    const { doc, marks } = sample();
    const open = openFileText(serialiseDoc(doc, '0.1.0', NOW), null).doc;
    expect(open.job.motorShow).toBe(true);
    for (const { ref, feeder } of marks) expect(motorOf(open, ref).feeder).toBe(feeder);
    const file = docToFile(doc, '0.1.0', NOW);
    const bad = (change: (f: Loose) => void, message: RegExp) => {
      const f = structuredClone(file) as unknown as Loose;
      change(f);
      expect(() => openFileText(JSON.stringify(f), null)).toThrow(message);
    };
    bad((f) => (f.motor_patch![0]!.front.feeder = 'ABCDEFG'), /./);
    bad((f) => f.motor_patch!.pop(), /one motor patch for each array/);
    bad((f) => (f.job.motor_show = 'yes'), /Motor patching/);
  });

  it('opens a version 32 file with the tick off and every box blank', () => {
    const file = docToFile(withCableBridges(newDoc(parseFixture('a'), 'a.pdf'), [newCableBridge()]), '0.1.0', NOW) as unknown as Loose;
    delete file.motor_patch;
    delete file.job.motor_show;
    file.format = 'arraysheet/32';
    const open = openFileText(JSON.stringify(file), null).doc;
    expect(open.job.motorShow).toBe(false);
    expect(open.motors).toEqual({});
    expect(open.cableBridges[0]!.pickups.every((p) => p.motor === undefined)).toBe(true);
  });
});
