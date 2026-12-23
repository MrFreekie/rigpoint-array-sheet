// What the fly sheet and rigging summary show for each array.
// Almost everything is copied from the report. The two heights are the exception: the owner's
// fly sheet subtracts a build level offset (the floor level the heights are measured from) from the
// report's heights. That subtraction, rounded to the 0.01 m the report prints, is the only sum here.

import { addKg, kgText, sumKg, TYPED_MARK } from './extra-weight';
import type { RatingOf } from './markers';
import { panflexLabel, type PanflexLabel } from './panflex';
import { OFFSET_LIMIT, overSoft } from './typed-limits';
import { judgeFigure, readFigure, readTyped, type FigureShape, type TypedState } from './typed-number';
import { pickupName, type ArraySource, type Fixation, type Pickup, type PickupWord, type SoundvisionWarning } from './types';

interface SheetRow {
  number: number;
  /** The column of a ground stack laid out in columns, or null. */
  column: number | null;
  /** The row of a ground stack laid out in rows, or null. */
  row: number | null;
  type: string;
  angle: number | null;
  site: number | null;
  panflex: (PanflexLabel | null)[];
  /** The Panflex value as the PDF prints it, for when no label could be made. */
  panflexPrinted: string | null;
}

export interface FlySheetColumn {
  name: string;
  /** The innermost Soundvision group, or null when the report has no groups. */
  group: string | null;
  configuration: string | null;
  mounting: 'flown' | 'stacked' | null;
  totalWeight: number | null;
  frontMotorLoad: number | null;
  rearMotorLoad: number | null;
  groundOffset: number;
  /** Position Z minus the build level offset. */
  topHeight: number | null;
  /** Bottom elevation minus the build level offset. */
  bottomHeight: number | null;
  topSite: number | null;
  bottomSite: number | null;
  azimuth: number | null;
  bumper: string | null;
  motors: number | null;
  pickups: Pickup[];
  /** The fixation positions as the report prints them, with no build level offset taken off. Empty when it states none. */
  fixations: Fixation[];
  position: ArraySource['position'];
  rows: SheetRow[];
  warnings: SoundvisionWarning[];
}

const hundredths = (n: number) => Math.round(n * 100) / 100;

export function minus(value: number | null, offset: number): number | null {
  return value === null ? null : hundredths(value - offset);
}

export function flySheetColumn(source: ArraySource, groundOffset = 0): FlySheetColumn {
  const x = source.position?.x ?? null;
  return {
    name: source.name,
    group: source.groups[source.groups.length - 1] ?? null,
    configuration: source.configuration,
    mounting: source.mounting,
    totalWeight: source.weights.total,
    frontMotorLoad: source.weights.frontMotorLoad,
    rearMotorLoad: source.weights.rearMotorLoad,
    groundOffset,
    topHeight: minus(source.position?.z ?? null, groundOffset),
    bottomHeight: minus(source.bottomElevation, groundOffset),
    topSite: source.topSite,
    bottomSite: source.bottomSite,
    azimuth: source.azimuth,
    bumper: source.bumper,
    motors: source.motors,
    pickups: source.pickups,
    fixations: source.fixations ?? [],
    position: source.position,
    rows: source.cabinets.map((c) => ({
      number: c.number,
      column: c.column ?? null,
      row: c.row ?? null,
      type: c.type,
      angle: c.angle,
      site: c.site,
      // One label for each pair the report prints: an enclosure with two or four Panflex sections takes that many lines.
      panflex: c.panflex === null ? [] : c.panflex.split(' | ').map((pair) => panflexLabel(pair, x)),
      panflexPrinted: c.panflex,
    })),
    warnings: source.warnings,
  };
}

export interface RiggingRow {
  /** The array's position in the report and which of its pickups this is, where its motor patch is kept. */
  arrayIndex: number;
  side: 'front' | 'rear';
  /** The rigging point number as the rigging plot numbers it (PA1, PA2 ...), or blank when the array is not on the plot. */
  point: string;
  source: string;
  /** 'Single' when the array has only one pickup, so it is not read as the front of a pair. Left and Right when the report names the pickups so. */
  location: Capitalize<PickupWord> | 'Single';
  /** The pickup position number as the report prints it, or its code, such as EXT, when it is not a number. */
  pickupPosition: number | string;
  x: number;
  y: number;
  z: number;
  /** The motor load for this pickup as the report states it, or null when the report does not state one. */
  load: number | null;
  /** The additional weight typed for this pickup, in kilograms, or null for none. The report's load is never changed by it. */
  extra: number | null;
  /** True when any pickup of this pickup's array has an additional weight typed, so its rows are listed with the additions. */
  arrayHasExtra: boolean;
  /** The name of the array whose typed weight this array takes, when it is a mirror image that a card stands for. Null otherwise. */
  extraFrom: string | null;
  /** The value written in Settings for this pickup's symbol, such as "1 t", or blank when no rating was looked up. */
  symbol: string;
  /** The rating that value reads as, in kilograms, or null when it cannot be read. */
  ratingKg: number | null;
  /** True when the report's total array weight is over the rating. Never true without a rating. */
  over: boolean;
  /** The report's total array weight, the figure compared with the rating, or null when the report does not state it. */
  arrayKg: number | null;
  /** True when the value written for the symbol is the one Settings starts with and nobody typed it. */
  ratingDefault: boolean;
}

/**
 * The order the pickups are listed in on the summary, the plot table and the PDF: by point number, PA1, PA2 ... PA10 (a number counts
 * as a number, not as text), with the pickups of an array that is not on the plot, which have no number, after them. Equal numbers keep
 * the order of the report.
 */
export function comparePoints(a: string, b: string): number {
  if (a === b) return 0;
  if (a === '') return 1;
  if (b === '') return -1;
  const split = (t: string) => /^(\D*)(\d+)(.*)$/.exec(t);
  const [ma, mb] = [split(a), split(b)];
  if (ma && mb && ma[1] === mb[1]) return Number(ma[2]) - Number(mb[2]) || (ma[3] ?? '').localeCompare(mb[3] ?? '');
  return a.localeCompare(b);
}

/**
 * One row per pickup of every flown array, sorted by point number (`comparePoints`), the pickups of an array in report order after
 * that. Give `include` (positions in the report) to list only some of the arrays.
 */
export function riggingRows(
  sources: readonly ArraySource[],
  include?: ReadonlySet<number>,
  extraOf: ExtraKg = () => null,
  pointOf: PointLabel = () => '',
  extraFromOf: ExtraFrom = () => null,
  ratingOf: RatingOf = () => null,
): RiggingRow[] {
  const rows: RiggingRow[] = [];
  for (const [index, s] of sources.entries()) {
    if (include && !include.has(index)) continue;
    const arrayHasExtra = s.pickups.some((p) => extraOf(index, p.which) !== null);
    const extraFrom = arrayHasExtra ? extraFromOf(index) : null;
    for (const p of s.pickups) {
      const single = s.pickups.length === 1;
      const rating = ratingOf(index, p.which);
      rows.push({
        arrayIndex: index,
        side: p.which,
        point: pointOf(index, p.which),
        source: s.name,
        location: single ? 'Single' : pickupName(p),
        pickupPosition: p.position,
        x: p.at.x,
        y: p.at.y,
        z: p.at.z,
        load: p.which === 'front' ? s.weights.frontMotorLoad : s.weights.rearMotorLoad,
        extra: extraOf(index, p.which),
        arrayHasExtra,
        extraFrom,
        symbol: rating?.symbol ?? '',
        ratingKg: rating?.ratingKg ?? null,
        over: rating?.over ?? false,
        arrayKg: rating?.arrayKg ?? null,
        ratingDefault: rating?.isDefault ?? false,
      });
    }
  }
  return rows.sort((a, b) => comparePoints(a.point, b.point));
}

/** The mark printed beside the load of a pickup on the plot when the report's total array weight is over its rating. A character and not a colour, so it reads on a black and white print, and short enough for the plot's narrow Load column. */
export const OVER_RATING_MARK = '!';

/** A load as printed, with the mark beside it when its pickup is over its rating. */
export const loadWithMark = (load: string, over: boolean, mark: string): string => (over ? `${load} ${mark}` : load);

/**
 * The warning sign that starts the rating cell of the summary when the report's total array weight is over the rating. The screen, the
 * print view and the PDF each draw it as a red triangle with an exclamation mark, since a standard PDF font has no such character,
 * and take it off the text.
 */
export const OVER_RATING_SIGN = '\u26A0';

/** The text of a rating cell with the sign taken off, and whether it had one. */
export const splitRatingSign = (cell: string): { over: boolean; text: string } =>
  cell.startsWith(`${OVER_RATING_SIGN} `) ? { over: true, text: cell.slice(OVER_RATING_SIGN.length + 1) } : { over: false, text: cell };

/**
 * The rating cell of the summary: the value written for the symbol, or a dash when the pickup has no symbol, and the warning sign in
 * front of it when the report's total array weight is over the rating. A value nobody typed prints as it is, with no word after it.
 */
export const summaryRatingCell = (r: Pick<RiggingRow, 'symbol' | 'over' | 'arrayKg'>, dash: string): string => {
  if (r.symbol === '') return dash;
  return r.over && r.arrayKg !== null ? `${OVER_RATING_SIGN} ${r.symbol}` : r.symbol;
};

/**
 * The rows of the rigging summary's table of pickups, the same on the screen, in print and in the PDF: the report's figures as printed, the load, and the value written for the pickup's symbol with a warning sign in front when its pickup is over its rating. `dash` stands for a figure that is not stated.
 */
export function pickupTableRows(rows: readonly RiggingRow[], dash: string): string[][] {
  return rows.map((r) => [r.point, r.source, r.location, String(r.pickupPosition), String(r.x), String(r.y), String(r.z), r.load === null ? dash : String(r.load), summaryRatingCell(r, dash)]);
}

/** The rigging point number (PA1 ...) of a pickup of the array at this position in the report, or blank when it has none. */
export type PointLabel = (arrayIndex: number, side: 'front' | 'rear') => string;

/** The additional weight typed for a pickup of the array at this position in the report, or null for none. */
type ExtraKg = (arrayIndex: number, side: 'front' | 'rear') => number | null;

/** The name of the array whose typed weight the array at this position in the report takes as its own, or null when it has its own. */
export type ExtraFrom = (arrayIndex: number) => string | null;

/** The three weights of one array: the card shows the array weight, and the plot and the rigging summary show all three. */
export interface ArrayWeights {
  /** The array weight as the report states it, or null when it does not. */
  array: number | null;
  /** The sum of the additional weights typed for its pickups, 0 when none was typed. */
  additional: number;
  /** True when any pickup has an additional weight typed, even one of 0. The additional weight and the total then carry a star. */
  typed: boolean;
  /** The array weight plus the additional weight, or null when the report states no array weight. The report's own figure is never changed. */
  total: number | null;
}

/**
 * The one place the weight of an array is made, so the card, the print view, the PDF, the images, the plot and the summary agree.
 * The total is the report's array weight plus what was typed, never the sum of the motor loads, which need not add up to it.
 * `extras` holds the additional weight typed for each pickup of the array, null for a pickup with none.
 */
export function arrayWeights(array: number | null, extras: readonly (number | null)[]): ArrayWeights {
  const typedKg = extras.filter((v): v is number => v !== null);
  const additional = sumKg(...typedKg);
  // With nothing typed the total is the report's own figure, as the plot and the summary print it, and not that figure rounded to hundredths.
  const typed = typedKg.length > 0;
  return { array, additional, typed, total: array === null ? null : typed ? addKg(array, additional) : array };
}

/** The weights of one array on the rigging summary: what the report states, what was typed, and what they make together. */
export interface RiggingWeight extends ArrayWeights {
  source: string;
  /** The name of the array whose typed weight this array takes, when it is a mirror image that a card stands for. Null otherwise. */
  extraFrom: string | null;
}

/**
 * One entry for each array that has a pickup, in report order: its stated array weight, the additional weight typed for its
 * pickups, and the two added together. `include` works as for riggingRows.
 */
export function riggingWeights(sources: readonly ArraySource[], include?: ReadonlySet<number>, extraOf: ExtraKg = () => null, extraFromOf: ExtraFrom = () => null): RiggingWeight[] {
  const out: RiggingWeight[] = [];
  for (const [index, s] of sources.entries()) {
    if (include && !include.has(index)) continue;
    if (s.pickups.length === 0) continue;
    const weights = arrayWeights(s.weights.total, s.pickups.map((p) => extraOf(index, p.which)));
    out.push({ ...weights, source: s.name, extraFrom: weights.typed ? extraFromOf(index) : null });
  }
  return out;
}

/** The columns of the table that lists the additional weights, the only table that shows a typed figure beside the report's. */
export const EXTRA_TABLE_COLUMNS = ['Point', 'Array', 'Pickup', 'Report load (kg)', 'Additional (kg)', 'Pickup total (kg)'];
/** The heading of that table. */
export const EXTRA_TABLE_TITLE = 'Rigging Point Static Loads';
/** The columns of that table that are left aligned: Array and Pickup. Every other column is centred. */
export const EXTRA_TABLE_LEFT_COLUMNS = [1, 2];
/** Column widths in mm on the 192 mm rigging page, for the table above. */
export const EXTRA_TABLE_WIDTHS_MM = [14, 60, 20, 30, 30, 38];

/** What follows the name of an array whose row carries a weight typed for the array it mirrors. */
export const MIRROR_WEIGHT_MARK = ' (mirror)';

/** The name of an array in a table of weights: with the mark when its additional weight was typed for the array it mirrors. */
export const weightArrayName = (source: string, extraFrom: string | null): string => (extraFrom === null ? source : `${source}${MIRROR_WEIGHT_MARK}`);

/** The one sentence for a mirror image that takes the weight of its card, under the tables and in the small print of the plot. It stays short however many arrays have it. */
export const MIRROR_WEIGHT_SENTENCE = 'An array that mirrors another takes the additional weight typed for that array.';

/**
 * The sentence for a page where any array takes the additional weight typed for the array it mirrors, or none. A weight typed on
 * a card also applies to the mirror image the card stands for, and nobody should be surprised to find it there.
 */
export function mirrorWeightNotes(arrays: readonly { source: string; extraFrom: string | null }[]): string[] {
  return arrays.some((a) => a.extraFrom !== null) ? [MIRROR_WEIGHT_SENTENCE] : [];
}

/**
 * The rows of the additional weight table: every pickup of an array that has an additional weight, with the report's load,
 * the weight typed (0 for a pickup with none) and the two added together. `dash` stands for a load the report does not state.
 */
export function extraTableRows(rows: readonly RiggingRow[], dash: string): string[][] {
  return rows
    .filter((r) => r.arrayHasExtra)
    .map((r) => [r.point, weightArrayName(r.source, r.extraFrom), r.location, r.load === null ? dash : kgText(r.load), `${kgText(r.extra ?? 0)}${TYPED_MARK}`, r.load === null ? dash : `${kgText(sumKg(r.load, r.extra ?? 0))}${TYPED_MARK}`]);
}

/** The columns of the array weights table. The typed and summed columns appear only when an additional weight is in use. */
export const weightTableColumns = (used: boolean): string[] =>
  used ? ['Array', 'Soundvision Array Weight (kg)', 'Additional weight (kg)', 'Total weight (kg)'] : ['Array', 'Soundvision Array Weight (kg)'];
export const weightTableWidthsMm = (used: boolean): number[] => (used ? [40, 58, 44, 50] : [120, 72]);

/** The rows of the array weights table. The total is the report's array weight plus the additional weight, always shown as its own item. `dash` stands for a figure that is not stated. */
export function weightTableRows(weights: readonly RiggingWeight[], used: boolean, dash: string): string[][] {
  return weights.map((w) => {
    const array = w.array === null ? dash : kgText(w.array);
    if (!used) return [w.source, array];
    if (!w.typed) return [w.source, array, 'none', array];
    return [weightArrayName(w.source, w.extraFrom), array, `${kgText(w.additional)}${TYPED_MARK}`, w.total === null ? dash : `${kgText(w.total)}${TYPED_MARK}`];
  });
}

/** True when any pickup row carries an additional weight, so the page lists them. */
export const extrasUsed = (rows: readonly Pick<RiggingRow, 'extra'>[]): boolean => rows.some((r) => r.extra !== null);

export interface FixationRow {
  source: string;
  /** The fixation name as the report prints it, e.g. Fr. */
  name: string;
  x: number;
  y: number;
  z: number;
}

/**
 * One row per fixation of every array that states them, in report order, with the numbers as printed (no build level
 * offset). `include` works as for riggingRows.
 */
export function riggingFixations(sources: readonly ArraySource[], include?: ReadonlySet<number>): FixationRow[] {
  const rows: FixationRow[] = [];
  for (const [index, s] of sources.entries()) {
    if (include && !include.has(index)) continue;
    for (const f of s.fixations ?? []) rows.push({ source: s.name, name: f.name, x: f.at.x, y: f.at.y, z: f.at.z });
  }
  return rows;
}

const OFFSET_SHAPE: FigureShape = { signed: true, ints: 4, decimals: 2 };

/** What may still become an offset while it is being written. */
export const isTypingOffset = (text: string): boolean => /^-?\d{0,4}(\.\d{0,2})?$/.test(text);

const inOffsetLimit = (n: number): boolean => Math.abs(n) <= OFFSET_LIMIT.hard;

/** A build level offset typed by the user: blank means 0, anything that is not digits and a point, at most 2 decimals, or is over the hard limit, is rejected. */
export function parseOffset(text: string): number | null {
  if (readTyped(text) === '') return 0;
  const n = readFigure(text, OFFSET_SHAPE);
  return n !== null && inOffsetLimit(n) ? n : null;
}

/** What an offset box holds. A blank box is no offset, and is no problem. */
export const checkOffset = (text: string): TypedState => judgeFigure(text, OFFSET_SHAPE, inOffsetLimit, isTypingOffset, overSoft(OFFSET_LIMIT));
