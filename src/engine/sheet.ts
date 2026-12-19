// What the fly sheet and rigging summary show for each array.
// Almost everything is copied from the report. The two heights are the exception: the owner's
// fly sheet subtracts a ground offset (the floor level the heights are measured from) from the
// report's heights. That subtraction, rounded to the 0.01 m the report prints, is the only sum here.

import { addKg, kgText, sumKg, TYPED_MARK } from './extra-weight';
import { panflexLabel, type PanflexLabel } from './panflex';
import { readTyped } from './typed-number';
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
  panflex: PanflexLabel | null;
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
  /** Position Z minus the ground offset. */
  topHeight: number | null;
  /** Bottom elevation minus the ground offset. */
  bottomHeight: number | null;
  topSite: number | null;
  bottomSite: number | null;
  azimuth: number | null;
  bumper: string | null;
  motors: number | null;
  pickups: Pickup[];
  /** The fixation positions as the report prints them, with no ground offset taken off. Empty when it states none. */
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
      panflex: panflexLabel(c.panflex, x),
      panflexPrinted: c.panflex,
    })),
    warnings: source.warnings,
  };
}

export interface RiggingRow {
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
}

/**
 * One row per pickup of every flown array, in report order. Give `include` (positions in the report)
 * to list only some of the arrays.
 */
export function riggingRows(
  sources: readonly ArraySource[],
  include?: ReadonlySet<number>,
  extraOf: ExtraKg = () => null,
  pointOf: PointLabel = () => '',
  extraFromOf: ExtraFrom = () => null,
): RiggingRow[] {
  const rows: RiggingRow[] = [];
  for (const [index, s] of sources.entries()) {
    if (include && !include.has(index)) continue;
    const arrayHasExtra = s.pickups.some((p) => extraOf(index, p.which) !== null);
    const extraFrom = arrayHasExtra ? extraFromOf(index) : null;
    for (const p of s.pickups) {
      const single = s.pickups.length === 1;
      rows.push({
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
      });
    }
  }
  return rows;
}

/** The rigging point number (PA1 ...) of a pickup of the array at this position in the report, or blank when it has none. */
export type PointLabel = (arrayIndex: number, side: 'front' | 'rear') => string;

/** The additional weight typed for a pickup of the array at this position in the report, or null for none. */
type ExtraKg = (arrayIndex: number, side: 'front' | 'rear') => number | null;

/** The name of the array whose typed weight the array at this position in the report takes as its own, or null when it has its own. */
export type ExtraFrom = (arrayIndex: number) => string | null;

/** The weights of one array on the rigging summary: what the report states, what was typed, and what they make together. */
export interface RiggingWeight {
  source: string;
  /** The total weight of the array as the report states it, or null when it does not. */
  total: number | null;
  /** The sum of the additional weights typed for its pickups, or null when none was typed. */
  extra: number | null;
  /** The motor loads of its pickups plus the additional weights, or null when none was typed or a pickup has no load stated. */
  pickupSum: number | null;
  /** The name of the array whose typed weight this array takes, when it is a mirror image that a card stands for. Null otherwise. */
  extraFrom: string | null;
}

/**
 * One entry for each array that has a pickup, in report order: its stated total weight and, when additional weights were
 * typed, their sum and the pickups' loads plus that sum. `include` works as for riggingRows.
 */
export function riggingWeights(sources: readonly ArraySource[], include?: ReadonlySet<number>, extraOf: ExtraKg = () => null, extraFromOf: ExtraFrom = () => null): RiggingWeight[] {
  const out: RiggingWeight[] = [];
  for (const [index, s] of sources.entries()) {
    if (include && !include.has(index)) continue;
    if (s.pickups.length === 0) continue;
    const extras = s.pickups.map((p) => extraOf(index, p.which)).filter((v): v is number => v !== null);
    const loads = s.pickups.map((p) => (p.which === 'front' ? s.weights.frontMotorLoad : s.weights.rearMotorLoad));
    const extra = extras.length > 0 ? sumKg(...extras) : null;
    const pickupSum = extra === null || loads.some((l) => l === null) ? null : addKg(sumKg(...(loads as number[])), extra);
    out.push({ source: s.name, total: s.weights.total, extra, pickupSum, extraFrom: extra === null ? null : extraFromOf(index) });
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
  used ? ['Array', 'Soundvision Array Weight (kg)', 'Additional weight (kg)', 'Total (kg)'] : ['Array', 'Soundvision Array Weight (kg)'];
export const weightTableWidthsMm = (used: boolean): number[] => (used ? [40, 58, 44, 50] : [120, 72]);

/** The rows of the array weights table. The total is the report's figure, always shown as its own item. `dash` stands for a figure that is not stated. */
export function weightTableRows(weights: readonly RiggingWeight[], used: boolean, dash: string): string[][] {
  return weights.map((w) => {
    const total = w.total === null ? dash : kgText(w.total);
    if (!used) return [w.source, total];
    if (w.extra === null) return [w.source, total, 'none', total];
    return [weightArrayName(w.source, w.extraFrom), total, `${kgText(w.extra)}${TYPED_MARK}`, w.pickupSum === null ? dash : `${kgText(w.pickupSum)}${TYPED_MARK}`];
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
 * One row per fixation of every array that states them, in report order, with the numbers as printed (no ground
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

/** A ground offset typed by the user: blank means 0, anything that is not a number is rejected. A comma is a decimal point, and "m" may follow. */
export function parseOffset(text: string): number | null {
  const t = readTyped(text, 'm');
  if (t === '') return 0;
  return /^-?\d+(?:\.\d+)?$/.test(t) ? Number(t) : null;
}
