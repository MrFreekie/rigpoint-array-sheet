// Additional weight: a figure the person types for a pickup, in kilograms, for something the report does not include (a
// bridle, a hoist, a lighting bar). It is the only sum the app makes. The report's own figures are never changed: the
// typed weight is added to a pickup's motor load and to its array's stated total, and always shown as a separate item.
// All sums are made in whole hundredths of a kilogram, so no figure is ever printed as 589.8000001.

import { matchByName } from './compare';
import { ADDITIONAL_WEIGHT_LIMIT, overSoft, type BoxLimit } from './typed-limits';
import { judgeFigure, readFigure, type FigureShape, type TypedState } from './typed-number';
import { pickupWord, type PickupWord, type Report } from './types';

/** The largest additional weight for one pickup, in kilograms. */
export const EXTRA_WEIGHT_MAX_KG = ADDITIONAL_WEIGHT_LIMIT.hard;

/** What is typed for the two pickups of one array, as text. Blank means none. */
export interface ExtraText {
  front: string;
  rear: string;
}

export const EMPTY_EXTRA: ExtraText = { front: '', rear: '' };

const EXTRA_SHAPE: FigureShape = { signed: false, ints: 6, decimals: 2 };
const inExtraLimit = (n: number): boolean => n <= EXTRA_WEIGHT_MAX_KG;

/** What may still become a weight while it is being written: digits, then a point, then at most 2 decimals. */
export function isTypingExtra(text: string): boolean {
  return /^\d{0,6}(\.\d{0,2})?$/.test(text);
}

/** The typed text of one pickup as a number of kilograms, or null for blank. Null too for text that is not a weight or is above the maximum. */
export function parseExtra(text: string): number | null {
  const n = readFigure(text, EXTRA_SHAPE);
  return n !== null && inExtraLimit(n) ? n : null;
}

/** What a weight box holds under a limit: blank, a weight, a weight over the soft limit, a start of one, text that is not a weight, or a number above the maximum. */
export const weightChecker =
  (limit: BoxLimit) =>
  (text: string): TypedState =>
    judgeFigure(text, EXTRA_SHAPE, inExtraLimit, isTypingExtra, overSoft(limit));

/** What an additional weight box holds. */
export const checkExtra = weightChecker(ADDITIONAL_WEIGHT_LIMIT);

/** True when the text is blank or a weight: at most 6 whole digits and 2 decimals, not above the maximum. */
export function isValidExtra(text: string): boolean {
  return text.trim() === '' || parseExtra(text) !== null;
}

/** The text saved in the file: blank for no weight and for one that cannot be used, else the weight written plainly (7 not 007). */
export function canonicalExtra(text: string): string {
  const n = parseExtra(text);
  return n === null ? '' : String(n);
}

const hundredths = (kg: number): number => Math.round(kg * 100);

/** The sum of kilograms, exact to the hundredth. */
export function sumKg(...values: readonly number[]): number {
  return values.reduce((acc, v) => acc + hundredths(v), 0) / 100;
}

/** a plus b when both are known; null when either is not. */
export function addKg(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : sumKg(a, b);
}

/** A weight as the pages print it: plainly, to at most two decimals. */
/** The star that ends a value typed or changed in the app, so the page can say every other value is the report's. */
export const TYPED_MARK = '*';

export const kgText = (kg: number): string => String(Math.round(kg * 100) / 100);

/** What follows from Update from PDF: the weights that carry over, by position in the new report, and the ones that cannot. */
interface TrackedExtras {
  kept: Record<number, ExtraText>;
  reset: { array: string; side: PickupWord; weight: string }[];
}

/**
 * Update from PDF keeps a typed weight when the array of the same name still has the same pickup, the front or the rear one
 * with the same position number. One it cannot follow is dropped and listed, so the person can be told.
 */
export function trackExtras(saved: Report, next: Report, extras: Readonly<Record<number, ExtraText>>): TrackedExtras {
  const map = matchByName(saved, next);
  const kept: Record<number, ExtraText> = {};
  const reset: TrackedExtras['reset'] = [];
  for (const [key, pair] of Object.entries(extras)) {
    const i = Number(key);
    const old = saved.sources[i];
    const j = map.get(i);
    const now = j === undefined ? undefined : next.sources[j];
    const out: ExtraText = { front: '', rear: '' };
    for (const side of ['front', 'rear'] as const) {
      const text = pair[side];
      if (text.trim() === '') continue;
      const used = parseExtra(text) !== null;
      const was = old?.pickups.find((p) => p.which === side);
      const is = now?.pickups.find((p) => p.which === side);
      if (was && is && was.position === is.position && was.side === is.side && was.pullback === is.pullback) out[side] = text;
      else if (used) reset.push({ array: old?.name ?? '', side: was ? pickupWord(was) : side, weight: text });
    }
    if (j !== undefined && (out.front !== '' || out.rear !== '')) kept[j] = out;
  }
  return { kept, reset };
}
