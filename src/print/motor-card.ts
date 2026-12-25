// The motor patch card: every point of the rigging summary with its control channel, feeder and way, on a pocket card of its own.
// It is a CardContent, so the screen, the print view, the PDF and the images draw it as they draw an array card.

import { bridgeTable, cableBridges } from '../engine/cable-bridges';
import { cleanMotor, type MotorRef } from '../engine/motor-patch';
import { riggingRows } from '../engine/sheet';
import { motorOf } from '../files/motor';
import type { Doc } from '../files/doc';
import { NOT_STATED } from '../ui/format';
import type { SheetModel } from '../ui/sheet-model';
import { cardContext, cardHead, type CardContent } from './card-content';
import { showName } from './panel-header';
import { REPLACED_LINE } from './small-print';
import { extraPointsOf, pointLabelOf, pointRowsOf } from './plot-input';

const COLUMNS = ['Ch', 'Point', 'Description', 'Feeder', 'Way'];
const WIDTHS_MM = { Ch: 11, Point: 11, Feeder: 12, Way: 12 };

/** Text order in which 2 comes before 10 and A2 before A10. */
const byChannel = new Intl.Collator('en-GB', { numeric: true, sensitivity: 'base' });

/** Every point of the summary as its point name, description and patch, in the order the summary's tables list them. */
function patchPoints(doc: Doc, model: SheetModel, sources: ReadonlySet<number>): { ref: MotorRef; point: string; description: string }[] {
  const arrays = riggingRows(model.sources, sources, () => null, pointLabelOf(model, doc.job.prefixPa)).map((r) => ({
    ref: { kind: 'array', index: r.arrayIndex, side: r.side } as MotorRef,
    point: r.point,
    description: r.location === 'Single' ? r.source : `${r.source}, ${r.location}`,
  }));
  // A custom point is known by its notes; a cable pick by the pickups it is made from.
  const extras = extraPointsOf(doc, model);
  const extraRows = pointRowsOf(doc, model);
  const points = extras.map((e, i) => {
    const row = extraRows[i] ?? [];
    const notes = e.ref.kind === 'custom' ? (doc.customPoints[e.ref.i]?.notes.trim() ?? '') : '';
    return { ref: e.ref, point: row[0] ?? '', description: notes || (row[1] ?? '') };
  });
  // The bridge's name alone: its table cell goes on with the size and tilt.
  const table = bridgeTable(cableBridges(doc.cableBridges, doc.job.prefixCb), doc.symbolValues);
  // Every pickup of a bridge has the bridge's name, so each says which pickup it is, as the Cable bridges box counts them.
  const bridges = (table.refs ?? []).map((ref, i) => {
    const name = (table.rows[i]?.[1] ?? '').split(',')[0] ?? '';
    const which = ref.kind === 'bridge' ? `, pickup ${ref.pickup + 1} of ${doc.cableBridges[ref.i]?.pickups.length ?? 0}` : '';
    return { ref, point: table.rows[i]?.[0] ?? '', description: `${name}${which}` };
  });
  return [...arrays, ...points, ...bridges];
}

/**
 * The motor patch card, or none with the Settings tick off or no point to list. Points with no channel come last, in point order.
 * It is one card however long: a list too tall for a quarter page takes a long column, as a tall array card does (planPages).
 */
export function motorCards(doc: Doc, model: SheetModel, sources: ReadonlySet<number>): CardContent[] {
  if (!doc.job.motorShow) return [];
  const rows = patchPoints(doc, model, sources)
    .map((p) => ({ ...p, motor: cleanMotor(motorOf(doc, p.ref)) }))
    // sort is stable, so blank channels and equal ones keep the point order.
    .sort((a, b) => Number(!a.motor.channel) - Number(!b.motor.channel) || byChannel.compare(a.motor.channel ?? '', b.motor.channel ?? ''))
    .map((p) => [p.motor.channel ?? NOT_STATED, p.point || NOT_STATED, p.description, p.motor.feeder, p.motor.way]);
  if (rows.length === 0) return [];
  return [
    {
      title: 'Motor patch',
      ...cardHead(cardContext(doc, showName(doc))),
      zAxisZero: null,
      replacedNote: doc.replaced ? REPLACED_LINE : null,
      note: null,
      facts: [],
      fixations: [],
      fixationColumns: [],
      warnings: [],
      columns: COLUMNS,
      rows,
      widthsMm: WIDTHS_MM,
      ampPrefix: '',
      cartShade: rows.map(() => false),
      key: '',
      panflexNote: null,
    },
  ];
}
