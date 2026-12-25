import { describe, expect, it } from 'vitest';
import { estimateWidth } from './array-image';
import { planPages } from './layout';
import { layoutPocketCard, ptToPx } from './pdf-layout';
import { newCableBridge } from '../engine/cable-bridges';
import { newCustomPoint } from '../engine/extra-points';
import type { MotorRef } from '../engine/motor-patch';
import { docToFile, openFileText, serialiseDoc } from '../files/array-file-io';
import { newDoc, withCableBridges, withCustomPoints, type Doc } from '../files/doc';
import { motorOf, withMotor } from '../files/motor';
import { readPdfItems } from '../files/pdf-items';
import { parseFixture } from '../testing/fixtures';
import { sheetModel } from '../ui/sheet-model';
import { patchChip } from './card-content';
import { motorCards } from './motor-card';
import { renderPdf } from './pdf-export';

const NOW = new Date(2026, 9, 23, 9, 0);

function sample(): Doc {
  let d = newDoc(parseFixture('a'), 'a.pdf');
  d = { ...d, job: { ...d.job, motorShow: true } };
  d = withCustomPoints(d, [{ ...newCustomPoint(), x: '1', y: '2', notes: 'Cable run' }]);
  return withCableBridges(d, [{ ...newCableBridge(), x: '-5', y: '8', length: '10', z2: '2', weight: '100' }]);
}
const side = (d: Doc, i: number) => d.result.report.sources[i]!.pickups[0]!.which;
const front = (d: Doc, i: number): MotorRef => ({ kind: 'array', index: i, side: side(d, i) });
const cards = (d: Doc) => {
  const model = sheetModel(d, false);
  return motorCards(d, model, model.printedSources);
};

describe('the motor patch card', () => {
  it('lists every point by control channel, numbers by value, and blank channels last in point order', () => {
    let d = sample();
    d = withMotor(d, front(d, 0), 'channel', '10');
    d = withMotor(d, { kind: 'bridge', i: 0, pickup: 1, twin: false }, 'channel', '2');
    d = withMotor(d, { kind: 'custom', i: 0 }, 'channel', 'A1');
    d = withMotor(d, front(d, 0), 'feeder', 'MC1');
    const [card, ...more] = cards(d);
    expect(more).toEqual([]);
    expect(card!.title).toBe('Motor patch');
    expect(card!.columns).toEqual(['Ch', 'Point', 'Description', 'Feeder', 'Way']);
    expect(card!.rows.slice(0, 3).map((r) => r.slice(0, 3))).toEqual([
      ['2', 'CB2', 'Bridge A, pickup 2 of 2'],
      ['10', 'PA1', 'KARA II L Main'],
      ['A1', 'C1', 'Cable run'],
    ]);
    expect(card!.rows[1]!.slice(3)).toEqual(['MC1', '']);
    expect(card!.rows.slice(3).map((r) => r[0])).toEqual(card!.rows.slice(3).map(() => '–'));
    expect(card!.rows.slice(3).map((r) => r[1])).toEqual(['PA2', 'PA3', 'PA4', 'CB1']);
  });

  it('gives an empty Ch box on the summary a place to write, and leaves a typed channel plain', () => {
    expect(patchChip('Ch', '')).toEqual(patchChip('Feeder', ''));
    expect(patchChip('Ch', '3')).toBeNull();
  });

  it('has no card with the tick off', () => {
    const d = sample();
    expect(cards({ ...d, job: { ...d.job, motorShow: false } })).toEqual([]);
  });

  it('keeps a long list on one card, which takes a long column at full size once it outgrows a quarter page', () => {
    let d = sample();
    d = withCustomPoints(d, Array.from({ length: 30 }, (_, i) => ({ ...newCustomPoint(), x: String(i), y: '2' })));
    const all = cards(d);
    expect(all.map((c) => c.title)).toEqual(['Motor patch']);
    expect(all[0]!.rows).toHaveLength(36);
    const heightPx = ptToPx(layoutPocketCard(all[0]!, estimateWidth).height);
    const plan = planPages([{ item: all[0]!, heightPx }]);
    expect(plan.map((p) => p.kind)).toEqual(['long']);
    expect(plan[0]!.cards[0]!.scale).toBe(1);
  });

  it('is printed in the PDF after the array cards', async () => {
    let d = sample();
    d = withMotor(d, front(d, 0), 'channel', 'ZQ1');
    const items = await readPdfItems((await renderPdf({ doc: d, model: sheetModel(d, false), footer: '', checks: 0 })).slice());
    const title = items.find((i) => i.text === 'Motor patch');
    expect(title).toBeDefined();
    expect(items.some((i) => i.page === title!.page && i.text === 'ZQ1')).toBe(true);
  });
});

describe('the control channel', () => {
  it('is not copied to the mirror as it is typed, while the feeder is', () => {
    let d = sample();
    d = { ...d, job: { ...d.job, mirrorAuto: true } };
    d = withMotor(d, front(d, 0), 'channel', '7');
    d = withMotor(d, front(d, 0), 'feeder', 'MC1');
    expect(motorOf(d, front(d, 1))).toEqual({ feeder: 'MC1', way: '' });
    expect(motorOf(d, front(d, 0)).channel).toBe('7');
  });

  it('is kept through save and open, and a version 33 file opens without one', () => {
    let d = sample();
    d = withMotor(d, front(d, 0), 'channel', '12');
    d = withMotor(d, { kind: 'custom', i: 0 }, 'channel', '13');
    const open = openFileText(serialiseDoc(d, '0.1.0', NOW), null).doc;
    expect(motorOf(open, front(d, 0)).channel).toBe('12');
    expect(motorOf(open, { kind: 'custom', i: 0 }).channel).toBe('13');
    const old = docToFile(sample(), '0.1.0', NOW) as unknown as { format: string };
    old.format = 'arraysheet/33';
    expect(motorOf(openFileText(JSON.stringify(old), null).doc, front(d, 0)).channel).toBeUndefined();
  });
});
