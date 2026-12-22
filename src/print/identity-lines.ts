// The identity at the top of a printed card, broken into lines. The print view and the PDF both draw these lines, so they break in the
// same places, and the card image takes them at its own size.

import { clipToWidth, wrap, type Measure } from './array-image';
import type { CardHeader } from './panel-header';

/** The sizes the identity of a pocket panel is tried at, in points, largest first. Three rows of it and the details line fill the header. */
export const IDENTITY_SIZES = [8, 7] as const;
/** Line height of the identity, as a multiple of its size. */
export const IDENTITY_LEADING = 1.15;
/** The gap under the identity before the details line, in points. */
export const IDENTITY_GAP_PT = 1;
/** The status beside the identity, in points, and the letter spacing the print view gives it (0.04 em). */
const STATUS_SIZE = 6;
const STATUS_SPACING = 0.04 * STATUS_SIZE;

/**
 * The segments (show, venue, date), each set bold on a row of its own, the first row no wider than `firstMax`, which leaves room beside
 * the status. A segment wider than its row breaks at its spaces, so this gives more rows than segments only when one does not fit.
 */
export function identityLines(segments: readonly string[], size: number, firstMax: number, max: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const segment of segments.filter(Boolean)) lines.push(...wrap(segment, size, true, lines.length === 0 ? firstMax : max, measure));
  return lines;
}

/**
 * The largest size at which every segment of the identity of a pocket panel stands whole on its row, with the rows. The header holds
 * the rows and no more, so at the smallest size a segment that is still too wide is cut with an ellipsis.
 */
export function fitIdentity(segments: readonly string[], firstMax: number, max: number, measure: Measure): { size: number; lines: string[] } {
  const shown = segments.filter(Boolean);
  for (const size of IDENTITY_SIZES) {
    const lines = identityLines(shown, size, firstMax, max, measure);
    if (lines.length === shown.length) return { size, lines };
  }
  const size = IDENTITY_SIZES[IDENTITY_SIZES.length - 1] as number;
  return { size, lines: shown.map((segment, i) => clipToWidth(segment, size, true, i === 0 ? firstMax : max, measure)) };
}

/** The identity of a card header laid out for a header `widthPt` wide, the first line sharing its row with the status. */
export function headerIdentity(header: CardHeader, widthPt: number, measure: Measure): { size: number; lines: string[] } {
  const status = header.status.toUpperCase();
  // A card with no status (a Draft with no revision) lets the identity take the whole width.
  if (status === '') return fitIdentity(header.identity, widthPt, widthPt, measure);
  const statusW = measure(status, STATUS_SIZE, true) + status.length * STATUS_SPACING;
  return fitIdentity(header.identity, widthPt - statusW - 6, widthPt, measure);
}
