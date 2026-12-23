// The motor patch: a feeder and a way typed against each pickup of the rigging summary. Notes only, as the cable patch of the cards is:
// nothing counts them, checks them or works anything out from them.

import { matchByName } from './compare';
import { cleanPatch, typedPatch } from './patch';
import { pickupWord, type PickupWord, type Report } from './types';

export interface Motor {
  feeder: string;
  way: string;
  /** The motor control channel, or left out. The motor patch card is ordered by it, and it is never copied to a mirror. */
  channel?: string;
}
export type MotorField = keyof Motor;
type Side = 'front' | 'rear';
/** The motor patch of one array, by pickup. */
export type ArrayMotors = Partial<Record<Side, Motor>>;

/** Which pickup of the summary a feeder and way belong to. A mirror twin of a cable pick or a bridge has its own. */
export type MotorRef =
  | { kind: 'array'; index: number; side: Side }
  | { kind: 'pick'; i: number; twin: boolean }
  | { kind: 'custom'; i: number }
  | { kind: 'bridge'; i: number; pickup: number; twin: boolean };

export const NO_MOTOR: Readonly<Motor> = { feeder: '', way: '' };

/** True when a feeder or a way is typed. */
export const motorUsed = <T extends { feeder: string; way: string; channel?: string | undefined }>(m: T | undefined): m is T => m !== undefined && (m.feeder.trim() !== '' || m.way.trim() !== '' || (m.channel ?? '').trim() !== '');

export const cleanMotor = (m: { feeder: string; way: string; channel?: string | undefined } | undefined): Motor => {
  const channel = cleanPatch(m?.channel ?? '');
  return { feeder: cleanPatch(m?.feeder ?? ''), way: cleanPatch(m?.way ?? ''), ...(channel ? { channel } : {}) };
};

/** The patch with one box typed in, or undefined when both are now empty, so an emptied row is the same as one never typed. */
export function typedMotor(m: Motor | undefined, field: MotorField, value: string): Motor | undefined {
  const next = { ...NO_MOTOR, ...m, [field]: typedPatch(value) };
  if (!next.channel) delete next.channel;
  return next.feeder === '' && next.way === '' && !next.channel ? undefined : next;
}

/** An array's patch with one pickup's replaced, or taken away when `next` is undefined. Undefined when neither pickup has one left. */
export function withSide(pair: ArrayMotors | undefined, side: Side, next: Motor | undefined): ArrayMotors | undefined {
  const front = side === 'front' ? next : pair?.front;
  const rear = side === 'rear' ? next : pair?.rear;
  return front || rear ? { ...(front ? { front } : {}), ...(rear ? { rear } : {}) } : undefined;
}

/** The patches of every array with one array's replaced, or taken away when `pair` is undefined. */
export function withArray(motors: Readonly<Record<number, ArrayMotors>>, index: number, pair: ArrayMotors | undefined): Record<number, ArrayMotors> {
  const rest = Object.fromEntries(Object.entries(motors).filter(([i]) => Number(i) !== index)) as Record<number, ArrayMotors>;
  return pair ? { ...rest, [index]: pair } : rest;
}

/** The three columns the patch adds at the end of a table of the summary. */
export const MOTOR_COLUMNS = ['Ch', 'Feeder', 'Way'] as const;
/** The width of each on the 192 mm rigging page. */
const MOTOR_WIDTHS_MM = [11, 14, 14];

/**
 * A table's heads, widths and rows with the patch columns at the end. `motors` follows the order of `rows`. `narrowMm` is the table's
 * own widths for its other columns when it carries the patch, set by hand so that headings and reasons still fit: 153 mm in all.
 */
export function motorTable(columns: readonly string[], narrowMm: readonly number[], rows: readonly (readonly string[])[], motors: readonly (Motor | undefined)[]) {
  return {
    columns: [...columns, ...MOTOR_COLUMNS],
    widthsMm: [...narrowMm, ...MOTOR_WIDTHS_MM],
    rows: rows.map((r, i) => {
      const m = cleanMotor(motors[i]);
      return [...r, m.channel ?? '', m.feeder, m.way];
    }),
  };
}

/** What follows from Update from PDF: the motor patches that carry over, by position in the new report, and the ones that cannot. */
interface TrackedMotors {
  kept: Record<number, ArrayMotors>;
  reset: { array: string; side: PickupWord }[];
}

/** A motor patch follows the array of the same name while it has the same pickup, the front or the rear one with the same position number. */
export function trackMotors(saved: Report, next: Report, motors: Readonly<Record<number, ArrayMotors>>): TrackedMotors {
  const map = matchByName(saved, next);
  const kept: Record<number, ArrayMotors> = {};
  const reset: TrackedMotors['reset'] = [];
  for (const [key, pair] of Object.entries(motors)) {
    const i = Number(key);
    const old = saved.sources[i];
    const j = map.get(i);
    const now = j === undefined ? undefined : next.sources[j];
    const out: ArrayMotors = {};
    for (const side of ['front', 'rear'] as const) {
      const m = pair[side];
      if (!motorUsed(m)) continue;
      const was = old?.pickups.find((p) => p.which === side);
      const is = now?.pickups.find((p) => p.which === side);
      if (was && is && was.position === is.position && was.side === is.side && was.pullback === is.pullback) out[side] = m;
      else reset.push({ array: old?.name ?? '', side: was ? pickupWord(was) : side });
    }
    if (j !== undefined && (out.front || out.rear)) kept[j] = out;
  }
  return { kept, reset };
}
