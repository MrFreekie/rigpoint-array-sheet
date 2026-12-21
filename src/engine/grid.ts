// The spacing of the grid on the rigging plot. Typed in Settings, in metres, and kept in the file.

import { GRID_LIMIT } from './typed-limits';
import { judgeFigure, readFigure, type FigureShape, type TypedState } from './typed-number';

export const GRID_DEFAULT_M = 10;
export const GRID_MIN_M = GRID_LIMIT.floor ?? 1;
export const GRID_MAX_M = GRID_LIMIT.hard;

const GRID_SHAPE: FigureShape = { signed: false, ints: 3, decimals: 2 };
const inGridLimit = (n: number): boolean => n >= GRID_MIN_M && n <= GRID_MAX_M;

/** What may still become a grid size while it is being written: digits, then a point, then at most 2 decimals. */
export const isTypingGrid = (text: string): boolean => /^\d{0,3}(\.\d{0,2})?$/.test(text);

/** A grid size typed in Settings: a number of metres from 1 to 100, to 2 decimals. Null for anything else. */
export function parseGridM(text: string): number | null {
  const n = readFigure(text, GRID_SHAPE);
  return n !== null && inGridLimit(n) ? n : null;
}

/** What the grid box holds: blank, a size, a start of one, text that is not a size, or a number outside the limit. */
export const checkGrid = (text: string): TypedState => judgeFigure(text, GRID_SHAPE, inGridLimit, isTypingGrid);

/** The size as written on the plot and in Settings, without a trailing .0. */
export function gridText(m: number): string {
  return String(Number(m.toFixed(2)));
}
