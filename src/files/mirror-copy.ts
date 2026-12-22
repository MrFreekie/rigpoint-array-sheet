// Copy what was typed on one array of an exact mirror pair to the other: feeder, way, output, plot symbols, pickup to max depth
// and build level offset. The Amp IP, title, note and carts stay their own, and an additional weight is already shared.

import { parseDepthM } from '../engine/depth';
import { isDefaultMarker, type PickupSide } from '../engine/markers';
import { swapsSides } from '../engine/mirror-weights';
import { typedMotor, withArray, withSide, type MotorField } from '../engine/motor-patch';
import type { PatchField } from '../engine/patch';
import { parseOffset } from '../engine/sheet';
import { findMirrors } from '../engine/symmetry';
import { deletedList, depthOf, markerOf, patchOf, withDepth, withMarker, withOffset, withPatch, type Doc } from './doc';

const PATCH_COPIED = ['feeder', 'way', 'output'] as const satisfies readonly PatchField[];

/** The other array of the exact mirror pair `index` is in, or null. A deleted array has no partner. */
export function mirrorPartner(doc: Doc, index: number): number | null {
  for (const [a, b] of findMirrors(doc.result.report.sources, new Set(deletedList(doc)))) {
    if (a === index) return b;
    if (b === index) return a;
  }
  return null;
}

/** The pickup of the partner that stands where `side` does: front and rear change places when the report names them left and right. */
function partnerSide(doc: Doc, index: number, partner: number, side: PickupSide): PickupSide {
  const a = doc.result.report.sources[index];
  const b = doc.result.report.sources[partner];
  if (!a || !b || swapsSides(a, b) !== true) return side;
  return side === 'front' ? 'rear' : 'front';
}

/**
 * Copy the card of `index` to its mirror, replacing what is there. An empty box, a symbol left at the usual one and a refused figure
 * copy nothing, so they never wipe what the mirror has. `to` is the array written to, or null when there was nothing to copy.
 */
export function copyToMirror(doc: Doc, index: number): { doc: Doc; to: number | null } {
  const to = mirrorPartner(doc, index);
  if (to === null || doc.locked) return { doc, to: null };
  let next = doc;
  let copied = false;
  patchOf(doc, index).forEach((row, n) => {
    for (const field of PATCH_COPIED) {
      if (row[field].trim() === '') continue;
      next = withPatch(next, to, n, field, row[field]);
      copied = true;
    }
  });
  for (const side of ['front', 'rear'] as const) {
    const marker = markerOf(doc, index, side);
    if (isDefaultMarker(marker)) continue;
    next = withMarker(next, to, partnerSide(doc, index, to, side), marker);
    copied = true;
  }
  const depth = depthOf(doc, index);
  if (depth.trim() !== '' && parseDepthM(depth) !== null) {
    next = withDepth(next, to, depth);
    copied = true;
  }
  const offset = doc.offsets[index] ?? '';
  if (offset.trim() !== '' && parseOffset(offset) !== null) {
    next = withOffset(next, to, offset);
    copied = true;
  }
  return copied ? { doc: next, to } : { doc, to: null };
}

export type MirrorChange = { kind: 'patch'; row: number; field: PatchField } | { kind: 'marker'; side: PickupSide } | { kind: 'depth' } | { kind: 'offset' } | { kind: 'motor'; side: PickupSide; field: MotorField };

/** With the Settings tick on, write one change just made on `index` to its mirror, blank or not. Otherwise the document comes back as it was. */
export function mirrorChange(doc: Doc, index: number, change: MirrorChange): Doc {
  if (!doc.job.mirrorAuto || doc.locked) return doc;
  if (change.kind === 'patch' && !(PATCH_COPIED as readonly PatchField[]).includes(change.field)) return doc;
  const to = mirrorPartner(doc, index);
  if (to === null) return doc;
  if (change.kind === 'patch') return withPatch(doc, to, change.row, change.field, patchOf(doc, index)[change.row]?.[change.field] ?? '');
  if (change.kind === 'marker') return withMarker(doc, to, partnerSide(doc, index, to, change.side), markerOf(doc, index, change.side));
  if (change.kind === 'motor') {
    const side = partnerSide(doc, index, to, change.side);
    const next = typedMotor(doc.motors[to]?.[side], change.field, doc.motors[index]?.[change.side]?.[change.field] ?? '');
    return { ...doc, motors: withArray(doc.motors, to, withSide(doc.motors[to], side, next)) };
  }
  if (change.kind === 'depth') return withDepth(doc, to, depthOf(doc, index));
  return withOffset(doc, to, doc.offsets[index] ?? '');
}
