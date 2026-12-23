// Read and write the motor patch of any pickup of the summary. Array pickups are kept by array and side on the document, the others on
// the cable pick, custom point or bridge pickup they belong to, so a value follows its point and not its number.

import { NO_MOTOR, typedMotor, withArray, withSide, type Motor, type MotorField, type MotorRef } from '../engine/motor-patch';
import type { BridgePickup } from '../engine/cable-bridges';
import { mirrorChange } from './mirror-copy';
import type { Doc } from './doc';

const own = (twin: boolean) => (twin ? 'twinMotor' : 'motor');

export function motorOf(doc: Doc, ref: MotorRef): Motor {
  switch (ref.kind) {
    case 'array':
      return doc.motors[ref.index]?.[ref.side] ?? NO_MOTOR;
    case 'pick':
      return doc.cablePicks[ref.i]?.[own(ref.twin)] ?? NO_MOTOR;
    case 'custom':
      return doc.customPoints[ref.i]?.motor ?? NO_MOTOR;
    case 'bridge':
      return doc.cableBridges[ref.i]?.pickups[ref.pickup]?.[own(ref.twin)] ?? NO_MOTOR;
  }
}

/** `thing` with its patch under `key` replaced, and the key taken away when both boxes are empty. */
function patched<T extends { motor?: Motor; twinMotor?: Motor }>(thing: T, key: 'motor' | 'twinMotor', field: MotorField, value: string): T {
  const next = typedMotor(thing[key], field, value);
  const rest = Object.fromEntries(Object.entries(thing).filter(([k]) => k !== key));
  return (next ? { ...rest, [key]: next } : rest) as T;
}

/** Type one box of a motor patch, as typed. A read-only file cannot change. With the mirror tick on, an array pickup is written to its mirror too. */
export function withMotor(doc: Doc, ref: MotorRef, field: MotorField, value: string): Doc {
  if (doc.locked) return doc;
  switch (ref.kind) {
    case 'array': {
      const pair = doc.motors[ref.index];
      const motors = withArray(doc.motors, ref.index, withSide(pair, ref.side, typedMotor(pair?.[ref.side], field, value)));
      // Each motor has its own control channel, so it is never copied across.
      return field === 'channel' ? { ...doc, motors } : mirrorChange({ ...doc, motors }, ref.index, { kind: 'motor', side: ref.side, field });
    }
    case 'pick':
      return { ...doc, cablePicks: doc.cablePicks.map((p, i) => (i === ref.i ? patched(p, own(ref.twin), field, value) : p)) };
    case 'custom':
      return { ...doc, customPoints: doc.customPoints.map((p, i) => (i === ref.i ? patched(p, 'motor', field, value) : p)) };
    case 'bridge': {
      // With the mirror tick on, the twin of a mirrored bridge takes the feeder and way of the matching pickup, as an array does.
      const both = doc.job.mirrorAuto && field !== 'channel' && doc.cableBridges[ref.i]?.mirror === true;
      const typed = (p: BridgePickup) => {
        const next = patched(p, own(ref.twin), field, value);
        return both ? patched(next, own(!ref.twin), field, value) : next;
      };
      return { ...doc, cableBridges: doc.cableBridges.map((b, i) => (i === ref.i ? { ...b, pickups: b.pickups.map((p, k) => (k === ref.pickup ? typed(p) : p)) } : b)) };
    }
  }
}
