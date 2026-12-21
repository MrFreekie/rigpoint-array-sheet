// Pickup to max depth: how far the rear of an array lies behind its pickup, in metres. Soundvision shows it but the report does
// not carry it, so the person types it for each array that has a pickup. With it the array's outline can be drawn: its rear edge
// is this far behind the pickup (the rear pickup when there are two), and its front edge is the report's depth in front of that.

import { DEPTH_LIMIT } from './typed-limits';
import { judgeFigure, readFigure, type FigureShape, type TypedState } from './typed-number';

/** The largest pickup to max depth the app accepts, in metres. */
export const DEPTH_MAX_M = DEPTH_LIMIT.hard;

const DEPTH_SHAPE: FigureShape = { signed: false, ints: 2, decimals: 2 };
const inDepthLimit = (n: number): boolean => n > 0 && n <= DEPTH_MAX_M;

/** The typed text as metres, or null for blank and for text that is not a depth above zero, to 2 decimals, up to the maximum. */
export function parseDepthM(text: string): number | null {
  const n = readFigure(text, DEPTH_SHAPE);
  return n !== null && inDepthLimit(n) ? n : null;
}

/** What a depth box holds: blank, a depth, a start of one, text that is not a depth, or a number outside the limit. */
export const checkDepth = (text: string): TypedState => judgeFigure(text, DEPTH_SHAPE, inDepthLimit, isTypingDepth);

/** True when the text is blank or a depth. */
export function isValidDepth(text: string): boolean {
  return text.trim() === '' || parseDepthM(text) !== null;
}

/** What may still become a depth while it is being written: digits, then a point, then at most 2 decimals. */
export function isTypingDepth(text: string): boolean {
  return /^\d{0,2}(\.\d{0,2})?$/.test(text);
}

/** The text saved in the file: blank for no depth and for one that cannot be used, else the depth written plainly (1.5 not 1.50). */
export function canonicalDepth(text: string): string {
  const n = parseDepthM(text);
  return n === null ? '' : String(n);
}
