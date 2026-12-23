// The pickup symbols of the rigging plot: four shapes, picked for each pickup. Each shape has a value written for it, such
// as "1 t", set once for the whole job in Settings. A symbol is a guide only. The one comparison made with it is the rating flag:
// the report's own array weight against the rating written for a pickup's symbol. Nothing here works out a load.

import { matchByName } from './compare';
import { pickupWord, type ArraySource, type PickupWord, type Report } from './types';

/** The four symbols: 2 ton, 1 ton (the default), half ton and quarter ton. Metric tonnes. */
export const SHAPES = ['two', 'one', 'half', 'quarter'] as const;
export type Shape = (typeof SHAPES)[number];

/** The value written for each symbol until the person changes it in Settings, in metric tonnes. */
export const DEFAULT_SYMBOL_VALUES: Readonly<Record<Shape, string>> = { two: '2 t', one: '1 t', half: '0.5 t', quarter: '0.25 t' };
/** What each shape looks like, for the picker and the legend. */
export const SHAPE_NAME: Record<Shape, string> = {
  two: 'square with a cross',
  one: 'circle with a cross',
  half: 'triangle with a cross',
  quarter: 'diamond with a cross',
};

/** The longest value for a symbol. */
export const SYMBOL_VALUE_MAX = 12;

/** The value written for each of the four shapes. Set once for the job. */
export type SymbolValues = Record<Shape, string>;

export const defaultSymbolValues = (): SymbolValues => ({ ...DEFAULT_SYMBOL_VALUES });

/** A value is one line of plain text, at most SYMBOL_VALUE_MAX characters. */
export function cleanSymbolValue(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, SYMBOL_VALUE_MAX);
}

/** The value of a shape. A blank one falls back to the default. */
export function symbolValue(values: Readonly<Record<Shape, string>>, shape: Shape): string {
  return cleanSymbolValue(values[shape]).trim() || DEFAULT_SYMBOL_VALUES[shape];
}

/** True when the value written for a shape is the one Settings starts with, so nobody typed it. */
export const isDefaultSymbolValue = (values: Readonly<Record<Shape, string>>, shape: Shape): boolean => symbolValue(values, shape) === DEFAULT_SYMBOL_VALUES[shape];

export const sameSymbolValues = (a: Readonly<Record<Shape, string>>, b: Readonly<Record<Shape, string>>): boolean =>
  SHAPES.every((shape) => symbolValue(a, shape) === symbolValue(b, shape));

/**
 * The rating written for a symbol, in kilograms. It is read in two forms only, "N t" (metric tonnes) and "N kg", where N may have
 * a point decimal, ignoring case and the space. Any other text, a rating of 0 and a blank give null: no rating.
 */
export function ratingKg(text: string): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(t|kg)$/i.exec(text.trim());
  if (!m) return null;
  const n = Number(m[1]);
  // A tonne is 1000 kg, rounded to the gram so that 1.1 t is 1100 kg and not 1100.0000000000002.
  const kg = (m[2] ?? '').toLowerCase() === 't' ? Math.round(n * 1e6) / 1e3 : n;
  return kg > 0 ? kg : null;
}

/** What the rating comparison finds for one pickup. */
export interface RatingFlag {
  /** Position in the report of the array. */
  arrayIndex: number;
  which: PickupSide;
  /** The value written for the pickup's symbol, as typed in Settings. */
  symbol: string;
  /** The rating that value reads as, or null when it cannot be read. */
  ratingKg: number | null;
  /** True when the report's total array weight is over the rating. Never true without a rating and a stated total. */
  over: boolean;
  /** The report's total array weight, the figure compared with the rating, or null when the report does not state it. Typed weights are not in it. */
  arrayKg: number | null;
  /** True when the value is the one Settings starts with and nobody typed it, so the page says "default" beside it. */
  isDefault: boolean;
}

/** The value written for the symbol of a pickup of the array at this position in the report. */
export type SymbolOf = (arrayIndex: number, side: PickupSide) => string;

/**
 * One entry for each pickup of each array, in report order: the value written for its symbol, the rating that reads as, and
 * whether the report's own total array weight is over it. A design guide only. Additional weights typed in the app are not
 * counted, and an unreadable value gives no flag.
 */
export function ratingFlags(sources: readonly ArraySource[], symbolOf: SymbolOf, isDefaultOf: (arrayIndex: number, side: PickupSide) => boolean = () => false): RatingFlag[] {
  return sources.flatMap((s, arrayIndex) =>
    s.pickups.map((p) => {
      const symbol = symbolOf(arrayIndex, p.which);
      const rating = ratingKg(symbol);
      return { arrayIndex, which: p.which, symbol, ratingKg: rating, over: rating !== null && s.weights.total !== null && s.weights.total > rating, arrayKg: s.weights.total, isDefault: isDefaultOf(arrayIndex, p.which) };
    }),
  );
}

/** The flag of a pickup, looked up by its array's position in the report and its side. A pickup the flags do not hold has none. */
export type RatingOf = (arrayIndex: number, side: PickupSide) => RatingFlag | null;

export function ratingLookup(flags: readonly RatingFlag[]): RatingOf {
  const byPickup = new Map(flags.map((f) => [`${f.arrayIndex}:${f.which}`, f]));
  return (arrayIndex, side) => byPickup.get(`${arrayIndex}:${side}`) ?? null;
}

export interface Marker {
  shape: Shape;
}

/** The choice for the front and the rear pickup of one array. A single pickup uses the one that matches its side. */
export interface MarkerPair {
  front: Marker;
  rear: Marker;
}

export type PickupSide = keyof MarkerPair;

export const DEFAULT_MARKER: Marker = { shape: 'one' };

export const defaultPair = (): MarkerPair => ({ front: { ...DEFAULT_MARKER }, rear: { ...DEFAULT_MARKER } });

export const isDefaultMarker = (m: Marker): boolean => m.shape === DEFAULT_MARKER.shape;
export const isDefaultPair = (p: MarkerPair): boolean => isDefaultMarker(p.front) && isDefaultMarker(p.rear);

interface MarkerLine {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
interface MarkerCircle {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
}
type MarkerPrim = MarkerLine | MarkerCircle;

/**
 * The strokes of a symbol of overall width `size`, centred on (0, 0) with y up. The caller moves them to the pickup
 * and turns y over where its own y runs down.
 */
export function markerPrims(shape: Shape, size: number): MarkerPrim[] {
  const r = size / 2;
  const line = (x1: number, y1: number, x2: number, y2: number): MarkerLine => ({ kind: 'line', x1, y1, x2, y2 });
  const polygon = (pts: [number, number][]): MarkerLine[] =>
    pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length] as [number, number];
      return line(p[0], p[1], q[0], q[1]);
    });
  switch (shape) {
    case 'two':
      return [...polygon([[-r, -r], [r, -r], [r, r], [-r, r]]), line(-r, 0, r, 0), line(0, -r, 0, r)];
    case 'one':
      return [{ kind: 'circle', cx: 0, cy: 0, r }, line(-r, 0, r, 0), line(0, -r, 0, r)];
    case 'half':
      // The side edges run from the apex (0, r) to the base corners (+-r, -0.8r), so at y = 0 the triangle is r / 1.8 either side.
      return [...polygon([[0, r], [r, -0.8 * r], [-r, -0.8 * r]]), line(0, r, 0, -0.8 * r), line(-r / 1.8, 0, r / 1.8, 0)];
    default:
      return [...polygon([[0, r], [r, 0], [0, -r], [-r, 0]]), line(-r, 0, r, 0), line(0, -r, 0, r)];
  }
}

/** What follows from Update from PDF: the choices that carry over, by position in the new report, and the ones that cannot. */
interface TrackedMarkers {
  kept: Record<number, MarkerPair>;
  reset: { array: string; side: PickupWord; shape: Shape }[];
}

/**
 * Update from PDF keeps a symbol when the array of the same name still has the same pickup, the front or the rear one with
 * the same position number. A symbol it cannot follow goes back to the default and is listed, so the person can be told.
 */
export function trackMarkers(saved: Report, next: Report, markers: Readonly<Record<number, MarkerPair>>): TrackedMarkers {
  const map = matchByName(saved, next);
  const kept: Record<number, MarkerPair> = {};
  const reset: TrackedMarkers['reset'] = [];
  for (const [key, pair] of Object.entries(markers)) {
    const i = Number(key);
    const old = saved.sources[i];
    const j = map.get(i);
    const now = j === undefined ? undefined : next.sources[j];
    const out = defaultPair();
    for (const side of ['front', 'rear'] as const) {
      const m = pair[side];
      if (isDefaultMarker(m)) continue;
      const was = old?.pickups.find((p) => p.which === side);
      const is = now?.pickups.find((p) => p.which === side);
      if (was && is && was.position === is.position && was.side === is.side && was.pullback === is.pullback) out[side] = { ...m };
      else reset.push({ array: old?.name ?? '', side: was ? pickupWord(was) : side, shape: m.shape });
    }
    if (j !== undefined && !isDefaultPair(out)) kept[j] = out;
  }
  return { kept, reset };
}
