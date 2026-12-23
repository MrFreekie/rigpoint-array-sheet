// Extra rigging points the person adds to the rigging plot: cable picks and custom points.
//
// A cable pick (CP1, CP2 ...) is placed where two lines cross. Each line comes from the plot's own pickups: a pair (the front
// and rear pickup of one array) gives the line through the two, and a single pickup gives the line through it along its
// array's azimuth. The pick is saved by the pickups it was made from, so it follows the arrays when the report is updated.
// A custom point is typed: a name, an X and a Y. Both carry a symbol, a typed weight and a note.
//
// The crossing is a position on the plan, from X and Y only. Nothing here works out a load: a typed weight is shown beside
// its point and never added to anything.

import type { Motor, MotorRef } from './motor-patch';
import { matchByName, type Change } from './compare';
import { isValidExtra, kgText, parseExtra, TYPED_MARK } from './extra-weight';
import { symbolValue, type Shape } from './markers';
import type { PlotPoint, Pt2 } from './plot';
import { PREFIXES_DEFAULT, type Prefixes } from './prefixes';
import type { ArraySource, Report } from './types';
import { COORD_XY_LIMIT, COORD_Z_LIMIT, overSoft } from './typed-limits';
import { judgeFigure, readFigure, type FigureShape, type TypedState } from './typed-number';

/** The most cable picks and custom points a file may hold. */
export const CABLE_PICKS_MAX = 40;
export const CUSTOM_POINTS_MAX = 60;
/** The longest name of a custom point and the longest note of either. */
export const POINT_NAME_MAX = 16;
export const POINT_NOTES_MAX = 60;
/** The farthest a custom point may lie from the origin along X or Y, in metres. */
export const POINT_COORD_MAX_M = COORD_XY_LIMIT.hard;

/** The symbol a new cable pick and a new custom point start with: half a tonne, and one tonne. */
const CABLE_PICK_SHAPE: Shape = 'half';
const CUSTOM_POINT_SHAPE: Shape = 'one';

/** Which pickups of one array a line comes from: both (the line through them) or one (the line along the array's azimuth). */
type LinePickup = 'front' | 'rear' | 'pair';

export interface LineRef {
  /** Position of the array in the report. */
  array: number;
  pickup: LinePickup;
}

export interface CablePick {
  /** The motor patch of the pick, and of its mirror twin. */
  motor?: Motor;
  twinMotor?: Motor;
  /** The two lines, or null for one not chosen yet or that could not follow an update. */
  a: LineRef | null;
  b: LineRef | null;
  shape: Shape;
  /** Kilograms as typed. Blank for none. */
  weight: string;
  /** Also place the same pick on the other side of the plan, X turned to minus X, as its own number. */
  mirror: boolean;
  notes: string;
}

export interface CustomPoint {
  motor?: Motor;
  /** The label on the plot. Blank ones are numbered C1, C2 ... */
  name: string;
  /** Metres as typed. */
  x: string;
  y: string;
  /** The height in metres as typed, or blank for none. Only the DXF and the tables show it; it changes no weight. */
  z: string;
  shape: Shape;
  weight: string;
  notes: string;
}

export const newCablePick = (): CablePick => ({ a: null, b: null, shape: CABLE_PICK_SHAPE, weight: '', mirror: false, notes: '' });
export const newCustomPoint = (): CustomPoint => ({ name: '', x: '', y: '', z: '', shape: CUSTOM_POINT_SHAPE, weight: '', notes: '' });

const COORD_SHAPE: FigureShape = { signed: true, ints: 4, decimals: 2 };
const inCoordLimit = (n: number): boolean => Math.abs(n) <= POINT_COORD_MAX_M;

/** A coordinate as typed: a number of metres, with a minus for the other side, at most 2 decimals. Null for blank or anything else. */
export function parseCoord(text: string): number | null {
  const n = readFigure(text, COORD_SHAPE);
  return n !== null && inCoordLimit(n) ? n : null;
}

/** What an X or Y box holds: blank, a coordinate, one over the soft limit, a start of one, text that is not one, or a number outside the limit. */
export const checkCoord = (text: string): TypedState => judgeFigure(text, COORD_SHAPE, inCoordLimit, isTypingCoord, overSoft(COORD_XY_LIMIT));

/** What a Z box holds. The same as an X or Y box, with its own soft limit. */
export const checkCoordZ = (text: string): TypedState => judgeFigure(text, COORD_SHAPE, inCoordLimit, isTypingCoord, overSoft(COORD_Z_LIMIT));

export const isValidCoord = (text: string): boolean => text.trim() === '' || parseCoord(text) !== null;

/** What may still become a coordinate while it is being written. */
export const isTypingCoord = (text: string): boolean => /^-?\d{0,4}(\.\d{0,2})?$/.test(text);

/** The text saved in the file: blank, or the coordinate written plainly. */
export function canonicalCoord(text: string): string {
  const n = parseCoord(text);
  return n === null ? '' : String(n);
}

/** One line of plain text: no line breaks or control characters, cut to `max`. */
export function cleanPointText(text: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
}

export const refKey = (r: LineRef): string => `${r.array}:${r.pickup}`;

export function parseRefKey(key: string): LineRef | null {
  const m = /^(\d+):(front|rear|pair)$/.exec(key);
  return m ? { array: Number(m[1]), pickup: m[2] as LinePickup } : null;
}

/** A choice in a cable pick's drop-down. */
interface LineChoice {
  ref: LineRef;
  /** e.g. "PA1 and PA2, 12 K1 6 K2" or "PA5, 9 KARA II (azimuth)". */
  label: string;
}

/** The lines a cable pick can be made from: every pair, then every single pickup, in the plot's numbering. */
export function lineChoices(points: readonly PlotPoint[]): LineChoice[] {
  // A pair is put in the order of its front pickup's number, which the plot gives, not read from the label.
  const pairs: (LineChoice & { number: number })[] = [];
  const singles: LineChoice[] = [];
  const byArray = new Map<number, PlotPoint[]>();
  for (const p of points) byArray.set(p.arrayIndex, [...(byArray.get(p.arrayIndex) ?? []), p]);
  for (const list of byArray.values()) {
    const f = list.find((p) => p.which === 'front');
    const r = list.find((p) => p.which === 'rear');
    if (f && r) pairs.push({ ref: { array: f.arrayIndex, pickup: 'pair' }, label: `${f.label} and ${r.label}, ${f.source}`, number: f.number });
  }
  for (const p of points) singles.push({ ref: { array: p.arrayIndex, pickup: p.which }, label: `${p.label}, ${p.source} (azimuth)` });
  pairs.sort((x, y) => x.number - y.number);
  return [...pairs.map(({ ref, label }) => ({ ref, label })), ...singles];
}

interface Line {
  /** A point on the line and its direction. */
  at: Pt2;
  dir: Pt2;
  /** The pickups the line starts from, for the dashed lines on the plot. */
  from: Pt2[];
  /** How the summary names it: "PA1/PA2" or "PA5 azimuth". */
  name: string;
}

/** Why a cable pick has no place on the plot. */
type NotPlacedReason = 'unset' | 'missing' | 'parallel';

/** The line a choice stands for, or null when its pickups are not on the plot or its array has no azimuth. */
function lineOf(ref: LineRef, points: readonly PlotPoint[], sources: readonly ArraySource[]): Line | null {
  const of = points.filter((p) => p.arrayIndex === ref.array);
  if (ref.pickup === 'pair') {
    const f = of.find((p) => p.which === 'front');
    const r = of.find((p) => p.which === 'rear');
    if (!f || !r) return null;
    const dir = { x: r.at.x - f.at.x, y: r.at.y - f.at.y };
    if (Math.hypot(dir.x, dir.y) < 1e-6) return null;
    return { at: f.at, dir, from: [f.at, r.at], name: `${f.label}/${r.label}` };
  }
  const p = of.find((q) => q.which === ref.pickup);
  const azimuth = sources[ref.array]?.azimuth ?? null;
  if (!p || azimuth === null) return null;
  // The azimuth is a compass bearing, clockwise from +Y, as the array outlines read it.
  const a = (azimuth * Math.PI) / 180;
  return { at: p.at, dir: { x: Math.sin(a), y: Math.cos(a) }, from: [p.at], name: `${p.label} azimuth` };
}

/** Where two lines cross, or null when they are parallel (or the same line). */
export function crossing(a: { at: Pt2; dir: Pt2 }, b: { at: Pt2; dir: Pt2 }): Pt2 | null {
  const la = Math.hypot(a.dir.x, a.dir.y);
  const lb = Math.hypot(b.dir.x, b.dir.y);
  const cross = a.dir.x * b.dir.y - a.dir.y * b.dir.x;
  if (la === 0 || lb === 0 || Math.abs(cross) / (la * lb) < 1e-4) return null;
  const t = ((b.at.x - a.at.x) * b.dir.y - (b.at.y - a.at.y) * b.dir.x) / cross;
  return { x: a.at.x + t * a.dir.x, y: a.at.y + t * a.dir.y };
}

const centi = (v: number): number => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};

/** An extra point as the plot and the summary show it. */
export interface ExtraPoint {
  /** Where this point's motor patch is kept. */
  ref: MotorRef;
  /** CP1, CP2 ... for a cable pick; the typed name, or C1, C2 ..., for a custom point (the prefixes are typed in Settings). */
  label: string;
  kind: 'cable' | 'custom';
  /** Null when the point cannot be placed. */
  at: Pt2 | null;
  /** The height typed for a custom point, in metres, or null for none. A cable pick has none. */
  z?: number | null;
  shape: Shape;
  /** Kilograms, or null for none typed. */
  weight: number | null;
  notes: string;
  /** How a cable pick was made, e.g. "PA1/PA2 with PA13/PA14", or "Mirror of CP1". Blank for a custom point. */
  madeFrom: string;
  /** Set when `at` is null. */
  notPlaced?: NotPlacedReason | 'no position';
  /** The dashed lines from the pickups a cable pick was made from to the pick, in metres. */
  guides: [Pt2, Pt2][];
}

/**
 * The cable picks and custom points, in the order they were added, each cable pick followed by its mirror. A cable pick whose
 * pickups are not on the plot, or whose lines do not cross, is listed with no position.
 */
export function extraPoints(picks: readonly CablePick[], customs: readonly CustomPoint[], points: readonly PlotPoint[], sources: readonly ArraySource[], prefixes: Readonly<Prefixes> = PREFIXES_DEFAULT): ExtraPoint[] {
  const out: ExtraPoint[] = [];
  let n = 0;
  for (const [source, pick] of picks.entries()) {
    const label = `${prefixes.cp}${++n}`;
    const weight = parseExtra(pick.weight);
    const la = pick.a ? lineOf(pick.a, points, sources) : null;
    const lb = pick.b ? lineOf(pick.b, points, sources) : null;
    const madeFrom = [la?.name ?? '', lb?.name ?? ''].filter(Boolean).join(' with ');
    let at: Pt2 | null = null;
    let reason: NotPlacedReason | undefined;
    if (!pick.a || !pick.b) reason = 'unset';
    else if (!la || !lb) reason = 'missing';
    else {
      const c = crossing(la, lb);
      if (c) at = { x: centi(c.x), y: centi(c.y) };
      else reason = 'parallel';
    }
    const guides: [Pt2, Pt2][] = at && la && lb ? [...la.from, ...lb.from].map((f): [Pt2, Pt2] => [f, at]) : [];
    out.push({ ref: { kind: 'pick', i: source, twin: false }, label, kind: 'cable', at, shape: pick.shape, weight, notes: pick.notes, madeFrom, guides, ...(reason ? { notPlaced: reason } : {}) });
    if (pick.mirror) {
      const twin = `${prefixes.cp}${++n}`;
      const flip = (p: Pt2): Pt2 => ({ x: centi(-p.x), y: p.y });
      out.push({
        ref: { kind: 'pick', i: source, twin: true },
        label: twin,
        kind: 'cable',
        at: at ? flip(at) : null,
        shape: pick.shape,
        weight,
        notes: pick.notes,
        madeFrom: `Mirror of ${label}`,
        guides: guides.map(([p, q]): [Pt2, Pt2] => [flip(p), flip(q)]),
        ...(reason ? { notPlaced: reason } : {}),
      });
    }
  }
  // Custom points with no name are numbered C1, C2 ... in order, counting the blank ones only.
  let c = 0;
  for (const [source, p] of customs.entries()) {
    const label = p.name.trim() || `${prefixes.custom}${++c}`;
    const x = parseCoord(p.x);
    const y = parseCoord(p.y);
    const at = x !== null && y !== null ? { x, y } : null;
    out.push({ ref: { kind: 'custom', i: source }, label, kind: 'custom', at, z: parseCoord(p.z), shape: p.shape, weight: parseExtra(p.weight), notes: p.notes, madeFrom: '', guides: [], ...(at ? {} : { notPlaced: 'no position' as const }) });
  }
  return out;
}

/** Why a point is not on the plot, as the summary says it. */
export function notPlacedText(p: ExtraPoint): string {
  switch (p.notPlaced) {
    case 'unset':
      return 'Not placed: choose both lines';
    case 'missing':
      return 'Not placed: a pickup it uses is not on the plot';
    case 'parallel':
      return 'Not placed: the lines do not cross';
    case 'no position':
      return 'Not placed: type X and Y';
    default:
      return '';
  }
}

/** The heading of the rigging summary's table of cable picks and custom points. */
export const POINT_TABLE_TITLE = 'Auto cable picks and custom points';
export const POINT_TABLE_COLUMNS = ['Point', 'Made from', 'Symbol', 'Weight (kg)', 'X (m)', 'Y (m)', 'Z (m)', 'Notes'];
/** The left aligned columns of that table: Made from and Notes. Every other column is centred. */
export const POINT_TABLE_LEFT_COLUMNS = [1, 7];
/** Column widths in mm on the 192 mm rigging page. */
export const POINT_TABLE_WIDTHS_MM = [16, 36, 14, 18, 14, 14, 14, 66];
/** The same columns when the motor patch takes 39 mm at the end. */
export const POINT_TABLE_MOTOR_WIDTHS_MM = [12, 35, 13, 18, 12.5, 12.5, 12.5, 37.5];

/**
 * The rows of that table, in the order of the plot. The weight is shown as typed and is never added to any total. A point with
 * no position has a dash for X and Y and says why in its notes. Z is the height typed for a custom point, a dash for none and for a cable pick.
 */
export function pointTableRows(points: readonly ExtraPoint[], values: Readonly<Record<Shape, string>>, dash: string, others: readonly string[] = []): string[][] {
  // A label the same as another on the plot, ignoring case, is flagged in the notes: the two cannot be told apart on the page.
  const seen = new Map<string, number>();
  for (const l of [...others, ...points.map((p) => p.label)]) seen.set(l.toLowerCase(), (seen.get(l.toLowerCase()) ?? 0) + 1);
  return points.map((p) => [
    p.label,
    p.kind === 'cable' ? p.madeFrom || dash : 'Custom point',
    symbolValue(values, p.shape),
    p.weight === null ? dash : `${kgText(p.weight)}${TYPED_MARK}`,
    p.at ? `${p.at.x.toFixed(2)}${TYPED_MARK}` : dash,
    p.at ? `${p.at.y.toFixed(2)}${TYPED_MARK}` : dash,
    p.z == null ? dash : `${p.z.toFixed(2)}${TYPED_MARK}`,
    [notPlacedText(p), (seen.get(p.label.toLowerCase()) ?? 0) > 1 ? 'Label also used for another point' : '', p.notes.trim()].filter(Boolean).join('. '),
  ]);
}

/** True when the weight typed for a point is blank or a weight, as for an additional weight. */
export const isValidPointWeight = isValidExtra;

/** What follows from Update from PDF: the cable picks with their lines moved to the new report, and the lines that cannot follow. */
interface TrackedPicks {
  kept: CablePick[];
  reset: { pick: string; line: string; array: string }[];
}

/**
 * Update from PDF keeps a line of a cable pick when the array of the same name is in the new report and still has the pickups
 * the line uses. A line it cannot follow is cleared, so the pick shows as not placed until a new line is chosen, and is listed.
 */
export function trackCablePicks(saved: Report, next: Report, picks: readonly CablePick[], cp: string = PREFIXES_DEFAULT.cp): TrackedPicks {
  const map = matchByName(saved, next);
  const reset: TrackedPicks['reset'] = [];
  const follow = (ref: LineRef | null, pick: string): LineRef | null => {
    if (ref === null) return null;
    const old = saved.sources[ref.array];
    const j = map.get(ref.array);
    const now = j === undefined ? undefined : next.sources[j];
    const sides = ref.pickup === 'pair' ? (['front', 'rear'] as const) : [ref.pickup];
    const ok = old && now && sides.every((side) => {
      const was = old.pickups.find((p) => p.which === side);
      const is = now.pickups.find((p) => p.which === side);
      return was && is && was.position === is.position && was.side === is.side && was.pullback === is.pullback;
    });
    if (ok && j !== undefined) return { array: j, pickup: ref.pickup };
    reset.push({ pick, line: ref.pickup === 'pair' ? 'both pickups' : 'one pickup', array: old?.name ?? '' });
    return null;
  };
  let n = 0;
  const kept = picks.map((p) => {
    const label = `${cp}${++n}`;
    if (p.mirror) n++;
    return { ...p, a: follow(p.a, label), b: follow(p.b, label) };
  });
  return { kept, reset };
}

/** The lines of cable picks that Update from PDF cannot follow, as entries of the list of changes the person confirms. */
export function cablePickChanges(saved: Report, next: Report, picks: readonly CablePick[], cp: string = PREFIXES_DEFAULT.cp): Change[] {
  return trackCablePicks(saved, next, picks, cp).reset.map((r) => ({
    kind: 'changed',
    array: r.array || null,
    what: `Auto cable pick ${r.pick}, line from ${r.line}`,
    saved: 'set',
    now: 'cleared, because the new PDF has no such pickup for this array. Choose the line again',
  }));
}
