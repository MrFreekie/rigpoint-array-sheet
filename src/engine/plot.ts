// The geometry behind the rigging plot: where each array marked flown or stacked in the report sits on the plan and which pickup gets which number.
// It reads the report's Position, Spatial dimensions and Azimuth as printed and turns them into a box on the plan.
// Nothing here works out a load, an angle or a height. The one figure it derives is the plan distance between an array's
// front and rear pickups, from their X and Y only.

import { DEFAULT_MARKER, type Marker, type PickupSide } from './markers';
import { PREFIXES_DEFAULT } from './prefixes';
import type { ArraySource, Pickup, Point3 } from './types';

export interface Pt2 {
  x: number;
  y: number;
}

/** Arrays whose Position y differ by no more than this many metres count as one row when numbering. */
const BAND_TOLERANCE_M = 1;

export interface PlotArray {
  /** Position of the array in the report. */
  index: number;
  name: string;
  /** Hung from the rig, or standing on the ground. A stack has no pickups. */
  kind: 'flown' | 'stacked';
  /** The array Position as printed. */
  position: Point3;
  /**
   * Front left, front right, rear right, rear left, as seen looking the way the array points. Null for an array with a pickup
   * whose pickup to max depth has not been typed: the report does not say where the pickup sits in the box, so there is no outline.
   */
  corners: [Pt2, Pt2, Pt2, Pt2] | null;
  pickups: Pickup[];
  frontMotorLoad: number | null;
  rearMotorLoad: number | null;
  totalWeight: number | null;
  /** True when an additional weight typed in the app is part of totalWeight. */
  typedTotal?: boolean;
}

export interface PlotPoint {
  /** PA1, PA2 ... */
  label: string;
  number: number;
  /** Position of the array in the report. */
  arrayIndex: number;
  source: string;
  which: 'front' | 'rear';
  /** Set when the report names the pickup left or right: the table and the key then say Left or Right rather than Front or Rear. */
  side?: 'left' | 'right' | undefined;
  /** Set when the report calls this pickup a pullback. */
  pullback?: true | undefined;
  /** True when the array has only one pickup, so the table says Single rather than Front, Rear, Left or Right. */
  single: boolean;
  /** The pickup position number as the report prints it, or its code, such as EXT, when it is not a number. */
  pickupPosition: number | string;
  at: Point3;
  load: number | null;
  /** True when an additional weight typed in the app is part of load. */
  typed?: boolean;
  /** True when the report's total array weight is over the rating written for this pickup's symbol. The typed weight is not counted. */
  over?: boolean;
  /** What the rating comparison read for this pickup: the value written for its symbol, what that reads as, the array weight it was compared with, and whether nobody typed the value. Absent when no comparison was made. */
  rating?: { text: string; kg: number | null; arrayKg: number | null; isDefault: boolean };
  /** On a front pickup whose array also has a rear one: the plan distance between the two, in metres to 2 decimals. */
  spacing: number | null;
  /** The symbol chosen for this pickup. */
  marker: Marker;
}

/** The distance between two pickups on the plan, from X and Y only (never Z), rounded to 2 decimals. */
export function planSpacing(a: Pt2, b: Pt2): number {
  return Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 100) / 100;
}

/** The plan distance between the front and the rear pickup of an array, the figure the plot's Spacing column and the card print. Null when the array has not both. */
export function pickupSpacing(pickups: readonly { which: 'front' | 'rear'; pullback?: true | undefined; at: Pt2 }[]): number | null {
  const front = pickups.find((p) => p.which === 'front');
  // A pullback is not a rear pickup on the frame, so there is no front to rear spacing to give.
  const rear = pickups.find((p) => p.which === 'rear' && !p.pullback);
  return front && rear ? planSpacing(front.at, rear.at) : null;
}

/**
 * The box of an array on the plan. Position x is the middle of the front edge and Position y is that edge; the box
 * runs rearward from it, turned about the Position by the azimuth, which is read as a compass bearing: clockwise from +Y.
 * Null when the report does not state a position, a size or an azimuth.
 */
export function footprint(s: Pick<ArraySource, 'position' | 'dimensions' | 'azimuth'>): [Pt2, Pt2, Pt2, Pt2] | null {
  const { position, dimensions } = s;
  if (!position || !dimensions || s.azimuth === null) return null;
  const a = (s.azimuth * Math.PI) / 180;
  const across = { x: Math.cos(a), y: -Math.sin(a) };
  const rearward = { x: -Math.sin(a), y: -Math.cos(a) };
  const half = dimensions.x / 2;
  const depth = dimensions.y;
  const at = (w: number, d: number): Pt2 => ({
    x: position.x + across.x * w + rearward.x * d,
    y: position.y + across.y * w + rearward.y * d,
  });
  return [at(-half, 0), at(half, 0), at(half, depth), at(-half, depth)];
}

interface PlotArrays {
  drawn: PlotArray[];
  /** Names of arrays the plot cannot draw because the report lacks a position, a size or an azimuth. */
  notDrawn: string[];
}

/**
 * The outline of an array that has a pickup, from the pickup to max depth typed for it: the rear edge lies that far behind the
 * pickup (the rear one when there are two), along the array, and the front edge lies the report's depth in front of the rear
 * edge. The width is centred on Position x as for any array. Null when the array has no pickup or the report lacks a size or an azimuth.
 */
export function pickupOutline(s: Pick<ArraySource, 'position' | 'dimensions' | 'azimuth' | 'pickups'>, depthM: number): [Pt2, Pt2, Pt2, Pt2] | null {
  const { position, dimensions } = s;
  const ref = s.pickups.find((p) => p.which === 'rear' && !p.pullback) ?? s.pickups.find((p) => p.which === 'front') ?? s.pickups[0];
  if (!position || !dimensions || s.azimuth === null || !ref) return null;
  const a = (s.azimuth * Math.PI) / 180;
  const rearward = { x: -Math.sin(a), y: -Math.cos(a) };
  const along = (ref.at.x - position.x) * rearward.x + (ref.at.y - position.y) * rearward.y;
  const front = along + depthM - dimensions.y;
  return footprint({ position: { ...position, x: position.x + rearward.x * front, y: position.y + rearward.y * front }, dimensions, azimuth: s.azimuth });
}

/**
 * The arrays the report marks as flown or stacked (an array with no pickup is not necessarily hung), in report order. `include`
 * limits them to some positions in the report. An array with a pickup is outlined from its pickup to max depth (`depthOf`, in
 * metres, or null when none is typed); every other array stands with Position as the middle of its front edge.
 */
export function plotArrays(sources: readonly ArraySource[], include?: ReadonlySet<number>, depthOf: (index: number) => number | null = () => null): PlotArrays {
  const drawn: PlotArray[] = [];
  const notDrawn: string[] = [];
  sources.forEach((s, index) => {
    if (include && !include.has(index)) return;
    const box = footprint(s);
    if (!box || !s.position) {
      notDrawn.push(s.name);
      return;
    }
    const depth = depthOf(index);
    const corners = s.pickups.length === 0 ? box : depth === null ? null : pickupOutline(s, depth);
    drawn.push({
      index,
      name: s.name,
      kind: s.mounting === 'stacked' ? 'stacked' : 'flown',
      position: s.position,
      corners,
      pickups: s.pickups,
      frontMotorLoad: s.weights.frontMotorLoad,
      rearMotorLoad: s.weights.rearMotorLoad,
      totalWeight: s.weights.total,
    });
  });
  return { drawn, notDrawn };
}

/**
 * Numbers the pickups PA1, PA2 ... (the prefix is typed in Settings). Arrays go in rows by Position y from the highest (nearest the audience) to the lowest,
 * a row being arrays within `toleranceM` of the first one in it. Inside a row the highest x (house left) comes first.
 * An array's front pickup has the lower number. Arrays with no pickup are not numbered.
 */
export function numberPickups(
  arrays: readonly PlotArray[],
  toleranceM = BAND_TOLERANCE_M,
  markerOf: (arrayIndex: number, side: PickupSide) => Marker = () => DEFAULT_MARKER,
  prefix = PREFIXES_DEFAULT.pa,
): PlotPoint[] {
  const withPickups = arrays.filter((a) => a.pickups.length > 0).sort((a, b) => b.position.y - a.position.y);
  const bands: PlotArray[][] = [];
  let anchor = Number.NaN;
  for (const a of withPickups) {
    if (bands.length > 0 && anchor - a.position.y <= toleranceM) {
      bands[bands.length - 1]?.push(a);
    } else {
      bands.push([a]);
      anchor = a.position.y;
    }
  }
  const points: PlotPoint[] = [];
  for (const band of bands) {
    for (const a of band.sort((p, q) => q.position.x - p.position.x)) {
      const ordered = [...a.pickups].sort((p, q) => (p.which === q.which ? 0 : p.which === 'front' ? -1 : 1));
      const front = ordered.find((p) => p.which === 'front');
      for (const p of ordered) {
        const number = points.length + 1;
        const marker = markerOf(a.index, p.which);
        points.push({
          label: `${prefix}${number}`,
          number,
          arrayIndex: a.index,
          source: a.name,
          which: p.which,
          ...(p.side === undefined ? {} : { side: p.side }),
          ...(p.pullback ? { pullback: p.pullback } : {}),
          single: ordered.length === 1,
          pickupPosition: p.position,
          at: p.at,
          load: p.which === 'front' ? a.frontMotorLoad : a.rearMotorLoad,
          spacing: p === front ? pickupSpacing(a.pickups) : null,
          marker,
        });
      }
    }
  }
  return points;
}
