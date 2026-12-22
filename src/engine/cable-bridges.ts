// Cable bridges: a bridge the person types for the rigging plot, carrying cable runs between array pickups. It is not a
// lighting or video truss. A bridge has two ends, a number of pickups spread evenly between them, a typed weight for the
// bridge and its cable, and for each pickup an additional weight that includes the cable drop.
//
// The one load this file works out is the share of the typed bridge and cable weight that each pickup takes. It is simple
// maths and a guide only: the bridge is taken as a continuous beam with equal spans on rigid supports (the three-moment
// equations), then each pickup's own additional weight is added. The result is shown with a star, never added to an
// array's load or total, and the person checks it. Z is geometry only: a height at the first end and a rise to the second
// end, so a tilt can be shown. It never changes a load.

import type { Motor, MotorRef } from './motor-patch';
import { shiftY } from './x-axis';
import type { Change } from './compare';
import { canonicalCoord, checkCoord, checkCoordZ, parseCoord } from './extra-points';
import { BRIDGE_WEIGHT_LIMIT } from './typed-limits';
import { judgeFigure, readFigure, type FigureShape, type TypedState } from './typed-number';
import { kgText, parseExtra, sumKg, TYPED_MARK, weightChecker } from './extra-weight';
import { symbolValue, type Shape, type SymbolValues } from './markers';
import type { Pt2 } from './plot';
import { PREFIXES_DEFAULT } from './prefixes';

/** The most bridges a file may hold, and the most pickups on one. */
export const CABLE_BRIDGES_MAX = 20;
export const BRIDGE_PICKUPS_MAX = 50;
export const BRIDGE_PICKUPS_MIN = 2;
/** Pickups are never closer than this along the plan, in metres. */
export const BRIDGE_SPACING_MIN_M = 1;

/** What a new bridge starts with, and what a blank azimuth or width means: a bridge 3 m long, running towards +X, 0.3 m wide. */
export const BRIDGE_LENGTH_DEFAULT = '3';
export const BRIDGE_AZIMUTH_DEFAULT = '90';
export const BRIDGE_WIDTH_DEFAULT = '0.3';
const BRIDGE_AZIMUTH_DEFAULT_DEG = 90;
const BRIDGE_WIDTH_DEFAULT_M = 0.3;
export const BRIDGE_LENGTH_MAX_M = 100;
export const BRIDGE_WIDTH_MIN_M = 0.2;
export const BRIDGE_WIDTH_MAX_M = 5;

/** The longest text a figure of a bridge may be, in its box and in a file. A figure that cannot be used is saved as typed, so it reopens as wrong. */
export const BRIDGE_FIGURE_MAX = 12;

/** The names of a bridge's fields, as the box shows them and as a message about a saved file names them. */
export const BRIDGE_FIELD = {
  x: 'Point 1 X (m)',
  y: 'Point 1 Y (m)',
  z1: 'Point 1 Z height (m)',
  length: 'Length (m)',
  azimuth: 'Azimuth (degrees)',
  width: 'Width (m)',
  z2: 'Point 2 rise above point 1 (m)',
  weight: 'Bridge and cable run weight (kg)',
  shape: 'Symbol',
  mirror: 'Mirror',
  pickups: 'Pickups',
  extra: 'Additional weight (kg)',
} as const;

const CABLE_BRIDGE_SHAPE: Shape = 'half';

export interface BridgePickup {
  /** The motor patch of the pickup, and of the same pickup on the mirror twin. */
  motor?: Motor;
  twinMotor?: Motor;
  /** Additional weight in kilograms as typed, including cable drop. Blank for none. */
  extra: string;
}

export interface CableBridge {
  /** Metres as typed: where the first end of the bridge is. */
  x: string;
  y: string;
  /** Height of the first end in metres. Blank is 0. */
  z1: string;
  /** Length along the plan in metres. */
  length: string;
  /** Compass-like, degrees clockwise from +Y, as an array's azimuth. */
  azimuth: string;
  /** Width of the outline in metres. */
  width: string;
  /** How far the second end sits above the first, in metres. Blank is 0. */
  z2: string;
  /** The bridge and cable weight in kilograms as typed. Blank means the loads are not stated. */
  weight: string;
  shape: Shape;
  /** Also place the same bridge on the other side of the plan, X turned to minus X and the azimuth turned over. */
  mirror: boolean;
  pickups: BridgePickup[];
}

export const newBridgePickup = (): BridgePickup => ({ extra: '' });
export const newCableBridge = (): CableBridge => ({
  x: '',
  y: '',
  z1: '',
  length: BRIDGE_LENGTH_DEFAULT,
  azimuth: BRIDGE_AZIMUTH_DEFAULT,
  width: BRIDGE_WIDTH_DEFAULT,
  z2: '',
  weight: '',
  shape: CABLE_BRIDGE_SHAPE,
  mirror: false,
  pickups: [newBridgePickup(), newBridgePickup()],
});

const LENGTH_SHAPE: FigureShape = { signed: false, ints: 3, decimals: 2 };
const AZIMUTH_SHAPE: FigureShape = { signed: true, ints: 3, decimals: 1 };
const WIDTH_SHAPE: FigureShape = { signed: false, ints: 1, decimals: 2 };
const inLengthLimit = (n: number): boolean => n > 0 && n <= BRIDGE_LENGTH_MAX_M;
const inAzimuthLimit = (n: number): boolean => Math.abs(n) <= 360;
const inWidthLimit = (n: number): boolean => n >= BRIDGE_WIDTH_MIN_M && n <= BRIDGE_WIDTH_MAX_M;

/** What may still become each figure while it is being written. X, Y and the two Z figures are typed as any coordinate is. */
export const isTypingLength = (text: string): boolean => /^\d{0,3}(\.\d{0,2})?$/.test(text);
export const isTypingAzimuth = (text: string): boolean => /^-?\d{0,3}(\.\d?)?$/.test(text);
export const isTypingWidth = (text: string): boolean => /^\d?(\.\d{0,2})?$/.test(text);

/** The length in metres: above 0 and up to 100, at most 2 decimals. Null for blank or anything else. */
export const parseLength = (text: string): number | null => {
  const n = readFigure(text, LENGTH_SHAPE);
  return n !== null && inLengthLimit(n) ? n : null;
};
/** The azimuth in degrees: from -360 to 360, at most 1 decimal. */
export const parseAzimuth = (text: string): number | null => {
  const n = readFigure(text, AZIMUTH_SHAPE);
  return n !== null && inAzimuthLimit(n) ? n : null;
};
/** The width in metres: from 0.2 to 5, at most 2 decimals. */
export const parseWidth = (text: string): number | null => {
  const n = readFigure(text, WIDTH_SHAPE);
  return n !== null && inWidthLimit(n) ? n : null;
};

/** What each box holds: blank, a figure, a start of one, text that is not one, or a number outside its limit. */
export const checkLength = (text: string): TypedState => judgeFigure(text, LENGTH_SHAPE, inLengthLimit, isTypingLength);
export const checkAzimuth = (text: string): TypedState => judgeFigure(text, AZIMUTH_SHAPE, inAzimuthLimit, isTypingAzimuth);
export const checkWidth = (text: string): TypedState => judgeFigure(text, WIDTH_SHAPE, inWidthLimit, isTypingWidth);
export const checkBridgeCoord = checkCoord;
export const checkBridgeHeight = checkCoordZ;
/** What the weight box of a bridge and its cable run holds: as any weight, with the soft limit of a bridge. */
export const checkBridgeWeight = weightChecker(BRIDGE_WEIGHT_LIMIT);

/** The limits each box states when a figure is outside them. */
export const LENGTH_LIMIT_TEXT = `above 0 and up to ${BRIDGE_LENGTH_MAX_M} m`;
export const AZIMUTH_LIMIT_TEXT = '-360 to 360 degrees';
export const WIDTH_LIMIT_TEXT = `${BRIDGE_WIDTH_MIN_M} to ${BRIDGE_WIDTH_MAX_M} m`;

export const isValidLength = (text: string): boolean => text.trim() === '' || parseLength(text) !== null;
export const isValidAzimuth = (text: string): boolean => text.trim() === '' || parseAzimuth(text) !== null;
export const isValidWidth = (text: string): boolean => text.trim() === '' || parseWidth(text) !== null;

const canon = (n: number | null): string => (n === null ? '' : String(n));

/**
 * The text a figure of the bridge is saved as: written plainly when it can be used, and as typed (trimmed) when it cannot, so a figure
 * that is wrong reopens as wrong and the bridge is not placed in either case. A blank would reopen as the default (a blank azimuth is
 * 90, a blank width 0.3, a blank height 0) and place the bridge with a figure nobody typed. The boxes take no more than
 * BRIDGE_FIGURE_MAX characters, so what is typed always fits the file.
 */
export const savedFigure = (text: string, canonical: (t: string) => string): string => canonical(text) || text.trim();
export const savedCoord = (text: string): string => savedFigure(text, canonicalCoord);
export const canonicalLength = (text: string): string => canon(parseLength(text));
export const canonicalAzimuth = (text: string): string => canon(parseAzimuth(text));
export const canonicalWidth = (text: string): string => canon(parseWidth(text));
export const savedLength = (text: string): string => savedFigure(text, canonicalLength);
export const savedAzimuth = (text: string): string => savedFigure(text, canonicalAzimuth);
export const savedWidth = (text: string): string => savedFigure(text, canonicalWidth);

/**
 * The share of the bridge weight each of n supports takes, as fractions that add to 1, for equal spans on rigid supports.
 * The three-moment equations for one unit of load and one unit of span are M[i-1] + 4 M[i] + M[i+1] = -1/2, with no moment at
 * the ends. They are solved with the Thomas algorithm. A support's reaction is then 1 plus the second difference of the
 * moments (half a span at an end), and its share is that over the number of spans.
 */
export function bridgeShares(n: number): number[] {
  if (n < 2) return n === 1 ? [1] : [];
  const m = new Array<number>(n).fill(0);
  const inner = n - 2;
  if (inner > 0) {
    // Forward sweep over the interior supports, then back substitution.
    const c = new Array<number>(inner).fill(0);
    const d = new Array<number>(inner).fill(0);
    c[0] = 1 / 4;
    d[0] = -1 / 2 / 4;
    for (let i = 1; i < inner; i++) {
      const denom = 4 - (c[i - 1] as number);
      c[i] = 1 / denom;
      d[i] = (-1 / 2 - (d[i - 1] as number)) / denom;
    }
    m[inner] = d[inner - 1] as number;
    for (let i = inner - 1; i >= 1; i--) m[i] = (d[i - 1] as number) - (c[i - 1] as number) * (m[i + 1] as number);
  }
  const spans = n - 1;
  return m.map((_, i) => {
    const left = i === 0 ? 0 : (m[i - 1] as number);
    const right = i === n - 1 ? 0 : (m[i + 1] as number);
    const at = m[i] as number;
    const reaction = i === 0 || i === n - 1 ? 1 / 2 + (i === 0 ? right : left) : 1 + (left - 2 * at + right);
    return reaction / spans;
  });
}

/** The most pickups a bridge of this plan length can take, none closer than a metre along the plan. With no usable length, no more than the two ends. */
export function maxPickups(lengthText: string): number {
  const length = parseLength(lengthText);
  if (length === null) return BRIDGE_PICKUPS_MIN;
  return Math.min(BRIDGE_PICKUPS_MAX, Math.floor(Math.round(length * 100) / (BRIDGE_SPACING_MIN_M * 100)) + 1);
}

/** The bridge with one more pickup: the new one is blank and becomes the last of the interior ones, the ends keep their place. Unchanged at the limit. */
export function withPickupAdded(b: CableBridge): CableBridge {
  if (b.pickups.length + 1 > maxPickups(b.length)) return b;
  return { ...b, pickups: [...b.pickups.slice(0, -1), newBridgePickup(), ...b.pickups.slice(-1)] };
}

/**
 * The bridge with its last interior pickups taken off until the plan spacing is a metre or more, the ends and the other interior
 * pickups kept in order. Unchanged when the length is blank or not a number, so a half-typed length takes nothing away. `removed` is how
 * many went and `extras` how many of them had an additional weight typed.
 */
export function withPickupsFitted(b: CableBridge): { bridge: CableBridge; removed: number; extras: number } {
  if (parseLength(b.length) === null) return { bridge: b, removed: 0, extras: 0 };
  const keep = Math.max(BRIDGE_PICKUPS_MIN, maxPickups(b.length));
  const n = b.pickups.length;
  if (n <= keep) return { bridge: b, removed: 0, extras: 0 };
  const gone = b.pickups.slice(keep - 1, n - 1);
  return {
    bridge: { ...b, pickups: [...b.pickups.slice(0, keep - 1), ...b.pickups.slice(-1)] },
    removed: gone.length,
    extras: gone.filter((p) => parseExtra(p.extra) !== null).length,
  };
}

/** The bridge without its last interior pickup. Unchanged at two. */
export function withPickupRemoved(b: CableBridge): CableBridge {
  if (b.pickups.length <= BRIDGE_PICKUPS_MIN) return b;
  return { ...b, pickups: [...b.pickups.slice(0, -2), ...b.pickups.slice(-1)] };
}

/** Why a bridge has no place on the plot. */
export type BridgeNotPlaced =
  | 'no position'
  | 'bad position'
  | 'no length'
  | 'bad length'
  | 'bad azimuth'
  | 'bad width'
  | 'bad height'
  | 'bad rise'
  | 'too close';

export interface BridgePickupPlot {
  /** The cable bridge prefix and the pickup's number in the series, CB1, CB2 ... */
  label: string;
  /** The place in the series of numbers across the whole show. */
  slot: number;
  /** Null when the bridge is not placed. */
  at: Pt2 | null;
  /** Height in metres, null when the bridge is not placed. */
  z: number | null;
  /** The fraction of the bridge weight this pickup takes. */
  share: number;
  /** The additional weight typed for it, in kilograms. */
  extra: number | null;
  /** The share of the bridge weight plus the additional weight, or null when no bridge weight is typed. Not rounded. */
  load: number | null;
}

/** A bridge as the plot and the summary show it. */
export interface BridgePlot {
  /** Position of the bridge in the list, for the twin as well. */
  source: number;
  twin: boolean;
  /** A, B, C ... by order, the twin taking the next one. */
  letter: string;
  /** The label of the bridge this one is the mirror of, null for a bridge that was typed. */
  mirrorOf: string | null;
  /** True when a Z height or a rise was typed, so the heights are the person's and not the starting 0. */
  heightTyped: boolean;
  /** Bridge A. */
  label: string;
  shape: Shape;
  /** The bridge and cable weight in kilograms, or null for none typed. */
  weight: number | null;
  /** Width of the outline in metres. */
  width: number;
  /** Length along the plan, null when not typed. */
  length: number | null;
  /** Length along the bridge, with the rise: the same as length when the rise is nothing. Null when no length is typed. */
  length3d: number | null;
  /** Degrees above the plan, 0 when level. */
  tilt: number;
  /** Rise of the second end over the first, in metres. */
  rise: number;
  /** Plan distance between neighbouring pickups, null when no length is typed. */
  spacing: number | null;
  /** The two ends, null when not placed. */
  ends: [Pt2, Pt2] | null;
  /** The outline: first end left, first end right, second end right, second end left. Null when not placed. */
  corners: [Pt2, Pt2, Pt2, Pt2] | null;
  /** The height of the first end and of the second, in metres. */
  heights: [number, number];
  pickups: BridgePickupPlot[];
  notPlaced?: BridgeNotPlaced;
}

const centi = (v: number): number => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};

/** A, B ... Z, then AA, AB ... as a spreadsheet counts, for the most a file may hold. */
export function bridgeLetter(index: number): string {
  const here = String.fromCharCode(65 + (index % 26));
  return index < 26 ? here : `${bridgeLetter(Math.floor(index / 26) - 1)}${here}`;
}

/**
 * The bridges in the order they were added, each followed by its twin when ticked. The pickups are labelled with the cable bridge
 * prefix of Settings and a number, CB1, CB2 ... , the numbers in one series across the show, bridge by bridge. The twin has the same prefix.
 * A bridge that cannot be placed keeps its numbers and its loads, and has no position.
 */
export function cableBridges(list: readonly CableBridge[], prefix: string = PREFIXES_DEFAULT.cb): BridgePlot[] {
  const out: BridgePlot[] = [];
  let slot = 0;
  let letterNo = 0;
  let ownLabel = '';
  list.forEach((b, source) => {
    const build = (twin: boolean): BridgePlot => {
      const letter = bridgeLetter(letterNo++);
      const n = b.pickups.length;
      const x = parseCoord(b.x);
      const y = parseCoord(b.y);
      const length = parseLength(b.length);
      const azimuth = parseAzimuth(b.azimuth);
      const widthTyped = parseWidth(b.width);
      const height = parseCoord(b.z1);
      const riseTyped = parseCoord(b.z2);
      // A blank azimuth, width, height or offset reads as its starting value. One that is typed and wrong is never read as that.
      const az = azimuth ?? BRIDGE_AZIMUTH_DEFAULT_DEG;
      const width = widthTyped ?? BRIDGE_WIDTH_DEFAULT_M;
      const z1 = height ?? 0;
      const rise = riseTyped ?? 0;
      const weight = parseExtra(b.weight);
      const shares = bridgeShares(n);
      const wrong = (text: string, value: number | null): boolean => text.trim() !== '' && value === null;
      let reason: BridgeNotPlaced | undefined;
      if (wrong(b.x, x) || wrong(b.y, y)) reason = 'bad position';
      else if (x === null || y === null) reason = 'no position';
      else if (b.length.trim() === '') reason = 'no length';
      else if (length === null) reason = 'bad length';
      else if (wrong(b.azimuth, azimuth)) reason = 'bad azimuth';
      else if (wrong(b.width, widthTyped)) reason = 'bad width';
      else if (wrong(b.z1, height)) reason = 'bad height';
      else if (wrong(b.z2, riseTyped)) reason = 'bad rise';
      else if (Math.round(length * 100) < BRIDGE_SPACING_MIN_M * 100 * (n - 1)) reason = 'too close';
      // The twin is turned over the Y axis: X turns to minus X and the azimuth to its negative.
      const x1 = x === null ? null : twin ? -x : x;
      const a = ((twin ? -az : az) * Math.PI) / 180;
      const dir = { x: Math.sin(a), y: Math.cos(a) };
      const across = { x: Math.cos(a), y: -Math.sin(a) };
      const from = !reason && x1 !== null && y !== null && length !== null ? { x: x1, y, length } : null;
      const at = (t: number): Pt2 | null => (from ? { x: centi(from.x + t * from.length * dir.x), y: centi(from.y + t * from.length * dir.y) } : null);
      const ends = from ? ([at(0) as Pt2, at(1) as Pt2] as [Pt2, Pt2]) : null;
      const half = width / 2;
      const corner = (p: Pt2, side: 1 | -1): Pt2 => ({ x: centi(p.x + side * half * across.x), y: centi(p.y + side * half * across.y) });
      const corners = ends ? ([corner(ends[0], 1), corner(ends[0], -1), corner(ends[1], -1), corner(ends[1], 1)] as [Pt2, Pt2, Pt2, Pt2]) : null;
      const pickups = b.pickups.map((p, k): BridgePickupPlot => {
        slot++;
        const t = n > 1 ? k / (n - 1) : 0;
        const extra = parseExtra(p.extra);
        const share = shares[k] as number;
        return {
          label: `${prefix}${slot}`,
          slot,
          at: at(t),
          z: from ? centi(z1 + t * rise) : null,
          share,
          extra,
          load: weight === null ? null : sumKg(share * weight, extra ?? 0),
        };
      });
      return {
        source,
        twin,
        letter,
        mirrorOf: twin ? ownLabel : null,
        heightTyped: b.z1.trim() !== '' || b.z2.trim() !== '',
        label: `Bridge ${letter}`,
        shape: b.shape,
        weight,
        width,
        length,
        length3d: length === null ? null : centi(Math.hypot(length, rise)),
        tilt: length === null ? 0 : Math.round((Math.atan2(rise, length) * 180 * 10) / Math.PI) / 10,
        rise,
        spacing: length === null ? null : centi(length / Math.max(1, n - 1)),
        ends,
        corners,
        heights: [z1, z1 + rise],
        pickups,
        ...(reason ? { notPlaced: reason } : {}),
      };
    };
    const own = build(false);
    ownLabel = own.label;
    out.push(own);
    if (b.mirror) out.push(build(true));
  });
  return out;
}

/** The entry for the Update from PDF list when there are cable bridges: they do not follow the report, so the person is told to check them. */
export function cableBridgeChanges(bridges: readonly CableBridge[]): Change[] {
  if (bridges.length === 0) return [];
  // A mirror twin counts as a bridge, as it does on the button and in the tables.
  const n = bridges.reduce((sum, b) => sum + (b.mirror ? 2 : 1), 0);
  return [{ kind: 'changed', array: null, what: 'Cable bridges', saved: `${n}`, now: `${n} cable bridge${n === 1 ? '' : 's'} kept as typed, check ${n === 1 ? 'it' : 'them'} against the new report` }];
}

/**
 * The Update from PDF list with the cable bridges note added, but only when the new report differs: bridges kept as typed are not,
 * by themselves, a difference, so an unchanged report still matches the file and opens nothing.
 */
export function withBridgeChanges(changes: readonly Change[], bridges: readonly CableBridge[]): Change[] {
  return changes.length === 0 ? [] : [...changes, ...cableBridgeChanges(bridges)];
}

/** The bridges that have a position, which the plot draws. */
export const placedBridges = (list: readonly BridgePlot[]): BridgePlot[] => list.filter((b) => b.ends !== null);

/** Why a bridge is not on the plot, as the summary and the dialog say it. */
export function bridgeNotPlacedText(reason: BridgeNotPlaced | undefined): string {
  switch (reason) {
    case 'no position':
      return 'Not placed: type X and Y';
    case 'bad position':
      return 'Not placed: check X and Y';
    case 'no length':
      return 'Not placed: type the length';
    case 'bad length':
      return 'Not placed: check the length';
    case 'bad azimuth':
      return 'Not placed: check the azimuth';
    case 'bad width':
      return 'Not placed: check the width';
    case 'bad height':
      return 'Not placed: check the Z height';
    case 'bad rise':
      return 'Not placed: check the Z offset';
    case 'too close':
      return 'Not placed: pickups under 1 m apart';
    default:
      return '';
  }
}

/** The reason as the rigging summary prints it, under a marker that cannot be missed. */
export const bridgeOffPlotText = (reason: BridgeNotPlaced | undefined): string => `NOT ON PLOT: ${bridgeNotPlacedText(reason).replace(/^Not placed: /, '')}`;

/**
 * The labels that stand for more than one point on the plot: a bridge label that is the same, ignoring case, as another (a prefix
 * ending in a digit can) or as any label in `others` (the array pickups, the cable picks and the custom points). Two points with one
 * label cannot be told apart on the page.
 */
export function repeatedLabels(bridges: readonly BridgePlot[], others: readonly string[] = []): Set<string> {
  const seen = new Set<string>(others.map((l) => l.toLowerCase()));
  const repeated = new Set<string>();
  for (const label of bridges.flatMap((b) => b.pickups.map((p) => p.label))) {
    if (seen.has(label.toLowerCase())) repeated.add(label);
    seen.add(label.toLowerCase());
  }
  return repeated;
}

/** A load as the pages print it: whole kilograms. The figure kept is to the hundredth. */
export const bridgeLoadText = (load: number): string => String(Math.round(load));

/**
 * The bridge's length and tilt as one line of words, blank when it has no length. The short form is for a table cell, for example
 * "plan 6.00 m, along 6.02 m, tilt 5.7°", and the full form for the box: "plan 6.00 m, along bridge 6.02 m, tilt 5.7 degrees from
 * horizontal, up towards point 2". On a page each figure ends in a star, as it is worked out from what was typed.
 */
export function bridgeSizeText(b: Pick<BridgePlot, 'length' | 'length3d' | 'rise' | 'tilt'>, star = '', full = false): string {
  if (b.length === null) return '';
  const plan = `plan ${b.length.toFixed(2)}${star} m`;
  if (b.rise === 0) return plan;
  const along = (b.length3d ?? Math.round(Math.hypot(b.length, b.rise) * 100) / 100).toFixed(2);
  const tilt = Math.abs(b.tilt).toFixed(1);
  if (!full) return `${plan}, along ${along}${star} m, tilt ${tilt}${star}°`;
  return `${plan}, along bridge ${along}${star} m, tilt ${tilt}${star} degrees from horizontal, ${b.rise > 0 ? 'up' : 'down'} towards point 2`;
}

/**
 * What the table of cable bridges and pickups says of a tilted bridge, without its plan length, which the Bridge weights table has in a
 * column of its own: "along 3.06* m, tilt 11.3*°". Blank for a level bridge and one with no length.
 */
export function bridgeTiltText(b: Pick<BridgePlot, 'length' | 'length3d' | 'rise' | 'tilt'>, star = ''): string {
  if (b.length === null || b.rise === 0) return '';
  const along = (b.length3d ?? Math.round(Math.hypot(b.length, b.rise) * 100) / 100).toFixed(2);
  return `along ${along}${star} m, tilt ${Math.abs(b.tilt).toFixed(1)}${star}°`;
}

/** The share as a percentage to one decimal, with a star: it is worked out from the typed weight. */
export const shareText = (share: number): string => `${(share * 100).toFixed(1)}%${TYPED_MARK}`;

/** What the Length cell of a bridge with no length, or not placed, says: the same dash as a figure the report does not state. */
export const NO_LENGTH_TEXT = '–';

/** What a cell says when the bridge weight, or its height, is not typed, so the cell is never just a dash. */
export const NO_WEIGHT_TEXT = 'not typed';
export const NOT_TYPED_TEXT = 'not typed';

/** The size and the grey of the words of a row of the table of cable bridges that are set smaller, such as "mirror of Bridge A". */
export const BRIDGE_NOTE_PT = 6;
export const BRIDGE_NOTE_COLOUR = '#555555';

/** A Bridge cell cut into the part set normally and the note at its end that is set smaller and in grey (blank when there is none). */
export function splitBridgeNote(cell: string, note: string | undefined): { main: string; note: string } {
  return note && cell.endsWith(note) ? { main: cell.slice(0, cell.length - note.length), note } : { main: cell, note: '' };
}

/** The heading of the rigging summary's table of cable bridges. */
export const BRIDGE_TABLE_TITLE = 'Cable bridges and pickups';

export interface BridgeTable {
  /** Where each row's motor patch is kept, for the table of pickups. */
  refs?: MotorRef[];
  columns: string[];
  /** Column widths in mm on the 192 mm rigging page. */
  widthsMm: number[];
  /** The widths when the motor patch takes 28 mm at the end, for the table of pickups. */
  motorWidthsMm?: number[];
  /** The left aligned columns: Bridge. Every other column is centred. */
  leftColumns: number[];
  rows: string[][];
  /**
   * For a table whose Bridge cell ends in words that are set smaller and in grey, the words of each row (blank for none), as the end of
   * the cell's text: "mirror of Bridge A" in "Bridge B, mirror of Bridge A". The screen, the print view and the PDF all split the cell there.
   */
  notes?: string[];
}

/**
 * The table of the rigging summary: one row for each pickup, in the order of the plot, with the bridge it is on and its load. The load
 * ends in a star, as it is worked out from what was typed. A bridge that is not placed says why in its Bridge cell. The positions,
 * shares and additional weights of the pickups are in the cable bridge box and on the plot, not here. X, Y and Z are
 * where each pickup is, worked out from what was typed, so each ends in a star; Y is counted from the added X axis when `shiftM`
 * says so, a bridge that is not placed shows a dash, and a height nobody typed says so. The Rating column is the value
 * Settings has for the bridge's own symbol, as the table of pickups prints it, with no default word and no warning sign: a bridge load is a
 * guide and is never compared with a rating. Screen, print and PDF all use this.
 */
export function bridgeTable(bridges: readonly BridgePlot[], symbolValues: Readonly<SymbolValues>, shiftM = 0): BridgeTable {
  const columns = ['Point', 'Bridge', 'X (m*)', 'Y (m*)', 'Z (m*)', 'Load (kg*)', 'Rating (symbol, Settings)'];
  const widthsMm = [13, 66, 16, 16, 16, 24, 41];
  const motorWidthsMm = [13, 58, 14, 14, 14, 17, 34];
  const rows = bridges.flatMap((b) => {
    // A mirror says what it is the mirror of and leaves the size to the bridge it copies. One that is not on the plot says so in capitals.
    // The plan length is in the Bridge weights table, so only the tilt of a tilted bridge is left here.
    const mirror = !b.notPlaced && b.mirrorOf ? `mirror of ${b.mirrorOf}` : '';
    const what = b.notPlaced ? bridgeOffPlotText(b.notPlaced) : mirror || bridgeTiltText(b, TYPED_MARK);
    const cell = [b.label, what].filter(Boolean).join(', ');
    const rating = symbolValue(symbolValues, b.shape);
    const figure = (n: number) => `${n.toFixed(2)}${TYPED_MARK}`;
    const where = (p: BridgePickupPlot) => (p.at === null ? [NO_LENGTH_TEXT, NO_LENGTH_TEXT, NO_LENGTH_TEXT] : [figure(p.at.x), figure(shiftY(p.at.y, shiftM)), b.heightTyped && p.z !== null ? figure(p.z) : NOT_TYPED_TEXT]);
    return b.pickups.map((p, k) => ({ ref: { kind: 'bridge', i: b.source, pickup: k, twin: b.twin } as MotorRef, cells: [p.label, cell, ...where(p), p.load === null ? NO_WEIGHT_TEXT : `${bridgeLoadText(p.load)}${TYPED_MARK}`, rating], note: mirror }));
  });
  return { columns, widthsMm, motorWidthsMm, leftColumns: [1], rows: rows.map((r) => r.cells), notes: rows.map((r) => r.note), refs: rows.map((r) => r.ref) };
}

/** The heading of the table of what each bridge weighs, which sits under the Array weights table. */
export const BRIDGE_WEIGHTS_TITLE = 'Bridge weights';

/**
 * The weight of each cable bridge, a mirror twin as its own bridge: the bridge and cable run weight typed, with the number of pickups on
 * it. The figure ends in a star, as it is typed, and a bridge with no weight typed says so. Never added to an array's weight or total.
 */
export function bridgeWeightTable(bridges: readonly BridgePlot[]): BridgeTable {
  const rows = bridges.map((b) => {
    const name = [b.label, b.mirrorOf ? `mirror of ${b.mirrorOf}` : '', b.notPlaced ? 'NOT ON PLOT' : ''].filter(Boolean).join(', ');
    // The plan length, as the bridge box shows it, in metres to two decimals with its star: a dash for a bridge with none or not placed.
    const length = b.notPlaced || b.length === null ? NO_LENGTH_TEXT : `${b.length.toFixed(2)}${TYPED_MARK}`;
    return [name, String(b.pickups.length), length, b.weight === null ? NO_WEIGHT_TEXT : `${kgText(b.weight)}${TYPED_MARK}`];
  });
  return { columns: ['Bridge', 'Pickups', 'Length (m)', 'Bridge and cable run (kg)'], widthsMm: [78, 24, 28, 62], leftColumns: [0], rows };
}
