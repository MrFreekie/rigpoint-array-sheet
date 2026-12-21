// The identity at the top of a printed card, broken into lines. The print view and the PDF both draw these lines, so they break in the
// same places, and the card image takes them at its own size.

import { wrap, type Measure } from './array-image';
import type { CardHeader } from './panel-header';

/** The sizes the identity of a pocket panel is tried at, in points, largest first. */
export const IDENTITY_SIZES = [10, 9, 8, 7] as const;
/** The lines the header of a pocket panel holds at the larger sizes. The smallest size holds one more. */
export const IDENTITY_LINES = 2;
export const IDENTITY_LINES_SMALLEST = 3;
/** Line height of the identity, as a multiple of its size. */
export const IDENTITY_LEADING = 1.15;
/** The gap under the identity before the details line, in points. */
export const IDENTITY_GAP_PT = 1;
/** The status beside the identity, in points, and the letter spacing the print view gives it (0.04 em). */
const STATUS_SIZE = 6;
const STATUS_SPACING = 0.04 * STATUS_SIZE;
const SEPARATOR = ' · ';

/**
 * The segments (show, venue, date) set bold in lines no wider than `max`, the first no wider than `firstMax`, which leaves room beside the
 * status. A segment stays whole on a line when it can, so the venue and the date are never split, and one wider than a line breaks at its spaces.
 */
export function identityLines(segments: readonly string[], size: number, firstMax: number, max: number, measure: Measure): string[] {
  const room = (line: number) => (line === 0 ? firstMax : max);
  const lines: string[] = [];
  let current = '';
  for (const segment of segments.filter(Boolean)) {
    const joined = current ? `${current}${SEPARATOR}${segment}` : segment;
    if (measure(joined, size, true) <= room(lines.length)) {
      current = joined;
      continue;
    }
    if (current) lines.push(current);
    if (measure(segment, size, true) <= room(lines.length)) {
      current = segment;
      continue;
    }
    const broken = wrap(segment, size, true, lines.length === 0 ? firstMax : max, measure);
    lines.push(...broken.slice(0, -1));
    current = broken[broken.length - 1] ?? '';
  }
  if (current) lines.push(current);
  return lines;
}

/** The largest size at which the identity of a pocket panel fits its lines, with the lines. At the smallest size it takes one line more. */
export function fitIdentity(segments: readonly string[], firstMax: number, max: number, measure: Measure): { size: number; lines: string[] } {
  for (const size of IDENTITY_SIZES) {
    const lines = identityLines(segments, size, firstMax, max, measure);
    if (lines.length <= IDENTITY_LINES) return { size, lines };
  }
  const size = IDENTITY_SIZES[IDENTITY_SIZES.length - 1] as number;
  return { size, lines: identityLines(segments, size, firstMax, max, measure).slice(0, IDENTITY_LINES_SMALLEST) };
}

/** The identity of a card header laid out for a header `widthPt` wide, the first line sharing its row with the status. */
export function headerIdentity(header: CardHeader, widthPt: number, measure: Measure): { size: number; lines: string[] } {
  const status = header.status.toUpperCase();
  const statusW = measure(status, STATUS_SIZE, true) + status.length * STATUS_SPACING;
  return fitIdentity(header.identity, widthPt - statusW - 6, widthPt, measure);
}
