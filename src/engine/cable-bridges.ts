// Cable bridges: a bridge the person types for the rigging plot, carrying cable runs between array pickups. It is not a
// lighting or video truss. A bridge has two ends, a number of pickups spread evenly between them, a typed weight for the
// bridge and its cable, and for each pickup an additional weight that includes the cable drop.
//
// The one load this file works out is the share of the typed bridge and cable weight that each pickup takes. It is simple
// maths and a guide only: the bridge is taken as a continuous beam with equal spans on rigid supports (the three-moment
// equations), then each pickup's own additional weight is added. The result is shown with a star, never added to an
// array's load or total, and the person checks it. Z is geometry only: a height at the first end and a rise to the second
// end, so a tilt can be shown. It never changes a load.

import { canonicalCoord, isTypingCoord, parseCoord, POINT_NAME_MAX } from './extra-points';
import { kgText, parseExtra, sumKg, TYPED_MARK } from './extra-weight';
import type { Shape } from './markers';
import type { Pt2 } from './plot';

/** The most bridges a file may hold, and the most pickups on one. */
export const CABLE_BRIDGES_MAX = 20;
export const BRIDGE_PICKUPS_MAX = 50;
export const BRIDGE_PICKUPS_MIN = 2;
/** Pickups are never closer than this along the plan, in metres. */
export const BRIDGE_SPACING_MIN_M = 1;
/** What a pickup name may be as long as: the same as a custom point's. */
export const BRIDGE_NAME_MAX = POINT_NAME_MAX;

/** What a new bridge starts with, and what a blank azimuth or width means: a bridge 3 m long, running towards +X, 0.3 m wide. */
export const BRIDGE_LENGTH_DEFAULT = '3';
export const BRIDGE_AZIMUTH_DEFAULT = '90';
export const BRIDGE_WIDTH_DEFAULT = '0.3';
const BRIDGE_AZIMUTH_DEFAULT_DEG = 90;
const BRIDGE_WIDTH_DEFAULT_M = 0.3;
export const BRIDGE_LENGTH_MAX_M = 100;
export const BRIDGE_WIDTH_MIN_M = 0.2;
export const BRIDGE_WIDTH_MAX_M = 5;

/** The longest text a typed figure may be saved as. A figure that is not a number stays as typed, so it reopens as it was. */
export const BRIDGE_FIGURE_MAX = 12;

/** The names of a bridge's fields, as the box shows them and as a message about a saved file names them. */
export const BRIDGE_FIELD = {
  x: 'Point 1 X (m)',
  y: 'Point 1 Y (m)',
  z1: 'Point 1 Z height (m)',
  length: 'Length (m)',
  azimuth: 'Azimuth (degrees)',
  width: 'Width (m)',
  z2: 'Point 2 Z offset (m)',
  weight: 'Bridge and cable weight (kg)',
  shape: 'Symbol',
  mirror: 'Mirror',
  pickups: 'Pickups',
  name: 'Pickup name',
  extra: 'Additional weight, including cable drop (kg)',
} as const;

const CABLE_BRIDGE_SHAPE: Shape = 'half';

export interface BridgePickup {
  /** The label on the plot. Blank ones are numbered TP1, TP2 ... across the whole show. */
  name: string;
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

export const newBridgePickup = (): BridgePickup => ({ name: '', extra: '' });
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

const plain = (text: string): string => text.trim().replace(/−/g, '-').replace(',', '.');

function parseIn(text: string, shape: RegExp, ok: (n: number) => boolean): number | null {
  const t = plain(text);
  if (!shape.test(t)) return null;
  const n = Number(t);
  return ok(n) ? (Object.is(n, -0) ? 0 : n) : null;
}

/** The length in metres: above 0 and up to 100, at most 2 decimals. Null for blank or anything else. */
export const parseLength = (text: string): number | null => parseIn(text, /^\d{1,3}(\.\d{1,2})?$/, (n) => n > 0 && n <= BRIDGE_LENGTH_MAX_M);
/** The azimuth in degrees: from -360 to 360, at most 1 decimal. */
export const parseAzimuth = (text: string): number | null => parseIn(text, /^-?\d{1,3}(\.\d)?$/, (n) => Math.abs(n) <= 360);
/** The width in metres: from 0.2 to 5, at most 2 decimals. */
export const parseWidth = (text: string): number | null => parseIn(text, /^\d(\.\d{1,2})?$/, (n) => n >= BRIDGE_WIDTH_MIN_M && n <= BRIDGE_WIDTH_MAX_M);

export const isValidLength = (text: string): boolean => text.trim() === '' || parseLength(text) !== null;
export const isValidAzimuth = (text: string): boolean => text.trim() === '' || parseAzimuth(text) !== null;
export const isValidWidth = (text: string): boolean => text.trim() === '' || parseWidth(text) !== null;

/** What the person may type while writing each figure. X, Y and the two Z figures are typed as any coordinate is. */
export const isTypingLength = (text: string): boolean => /^\d{0,3}([.,]\d{0,2})?$/.test(text);
export const isTypingAzimuth = (text: string): boolean => /^[-−]?\d{0,3}([.,]\d?)?$/.test(text);
export const isTypingWidth = (text: string): boolean => /^\d?([.,]\d{0,2})?$/.test(text);
export const isTypingBridgeCoord = isTypingCoord;

const canon = (n: number | null): string => (n === null ? '' : String(n));

/**
 * The text a figure is saved as: written plainly when it is a number, and exactly as typed (trimmed) when it is not, so a figure
 * that is wrong reopens as wrong, and the bridge is not placed in either case, and is not quietly turned into the default.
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
  /** TP1, TP2 ... by place in the show, or the typed name. */
  label: string;
  /** The place in the series of TP numbers, which a typed name does not give up. */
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
 * The bridges in the order they were added, each followed by its twin when ticked. The pickups are numbered TP1, TP2 ... in one
 * series across the show, bridge by bridge. A typed name takes the place of its number without renumbering any other pickup.
 * A bridge that cannot be placed keeps its numbers and its loads, and has no position.
 */
export function cableBridges(list: readonly CableBridge[]): BridgePlot[] {
  const out: BridgePlot[] = [];
  let slot = 0;
  let letterNo = 0;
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
          label: twin ? `TP${slot}` : p.name.trim() || `TP${slot}`,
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
    out.push(build(false));
    if (b.mirror) out.push(build(true));
  });
  return out;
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

/**
 * The labels that stand for more than one point on the plot: a typed name that is the same as another pickup label of a bridge, or as
 * any label in `others` (the array pickups and the other extra points). Two points with one label cannot be told apart on the page.
 */
export function repeatedLabels(bridges: readonly BridgePlot[], others: readonly string[] = []): Set<string> {
  const seen = new Set<string>(others);
  const repeated = new Set<string>();
  for (const label of bridges.flatMap((b) => b.pickups.map((p) => p.label))) {
    if (seen.has(label)) repeated.add(label);
    seen.add(label);
  }
  return repeated;
}

/** A load as the pages print it: whole kilograms. The figure kept is to the hundredth. */
export const bridgeLoadText = (load: number): string => String(Math.round(load));

/**
 * The bridge's length and tilt as one line of words, e.g. "6.02 m, tilt 5.7 degrees". Blank when it has no length. On a page each
 * figure ends in a star, as it is worked out from what was typed.
 */
export function bridgeSizeText(b: Pick<BridgePlot, 'length' | 'length3d' | 'rise' | 'tilt'>, star = ''): string {
  if (b.length === null) return '';
  const len = (b.length3d ?? Math.round(Math.hypot(b.length, b.rise) * 100) / 100).toFixed(2);
  return b.rise === 0 ? `${len}${star} m` : `${len}${star} m, tilt ${b.tilt.toFixed(1)}${star} degrees`;
}

/** The share as a percentage to one decimal, with a star: it is worked out from the typed weight. */
export const shareText = (share: number): string => `${(share * 100).toFixed(1)}%${TYPED_MARK}`;

/** The heading of the rigging summary's table of cable bridges. */
export const BRIDGE_TABLE_TITLE = 'Cable bridges and pickups';

export interface BridgeTable {
  columns: string[];
  /** Column widths in mm on the 192 mm rigging page. */
  widthsMm: number[];
  /** The left aligned columns: Bridge. Every other column is centred. */
  leftColumns: number[];
  rows: string[][];
}

/**
 * The table of the rigging summary: one row for each pickup, in the order of the plot. The Additional column is there only when
 * one is typed. Loads, X, Y and Z end in a star, as each is typed or worked out from what was typed. A bridge that is not placed
 * has dashes for X, Y and Z and says why in its Bridge cell. Screen, print and PDF all use this.
 */
export function bridgeTable(bridges: readonly BridgePlot[], dash: string): BridgeTable {
  const extras = bridges.some((b) => b.pickups.some((p) => p.extra !== null));
  const columns = ['Point', 'Bridge', 'Share', ...(extras ? ['Additional (kg)'] : []), 'Load (kg)', 'X (m)', 'Y (m)', 'Z (m)'];
  const widthsMm = extras ? [14, 68, 16, 26, 17, 17, 17, 17] : [16, 72, 20, 24, 20, 20, 20];
  const rows = bridges.flatMap((b) => {
    const what = b.notPlaced ? bridgeNotPlacedText(b.notPlaced).replace(/^Not/, 'not') : bridgeSizeText(b, TYPED_MARK);
    const cell = [b.label, what].filter(Boolean).join(', ');
    return b.pickups.map((p) => [
      p.label,
      cell,
      shareText(p.share),
      ...(extras ? [p.extra === null ? dash : `${kgText(p.extra)}${TYPED_MARK}`] : []),
      p.load === null ? dash : `${bridgeLoadText(p.load)}${TYPED_MARK}`,
      p.at ? `${p.at.x.toFixed(2)}${TYPED_MARK}` : dash,
      p.at ? `${p.at.y.toFixed(2)}${TYPED_MARK}` : dash,
      p.z === null ? dash : `${p.z.toFixed(2)}${TYPED_MARK}`,
    ]);
  });
  return { columns, widthsMm, leftColumns: [1], rows };
}
