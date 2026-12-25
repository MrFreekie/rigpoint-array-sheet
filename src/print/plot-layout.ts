// The rigging plot page as drawing steps, in millimetres on a landscape A4 printable area (284 by 198 mm). Pure, so
// the print view, the on-screen preview and the PDF draw the same thing. The page is printed turned a quarter turn
// anticlockwise onto the portrait sheet; the renderers do that turn, nothing here knows about it.

import { clipApproval } from '../files/approval';
import { logoFit } from '../files/logo';
import { bridgeLoadText, placedBridges, type BridgePlot } from '../engine/cable-bridges';
import { GRID_DEFAULT_M, gridText } from '../engine/grid';
import { type ExtraPoint } from '../engine/extra-points';
import { kgText } from '../engine/extra-weight';
import { markerPrims, SHAPES, symbolValue, type Shape, type SymbolValues } from '../engine/markers';
import { type PlotArray, type PlotPoint, type Pt2 } from '../engine/plot';
import { comparePoints, loadWithMark, OVER_RATING_MARK } from '../engine/sheet';
import { pickupName } from '../engine/types';
import { originShift, shiftY, type XAxis } from '../engine/x-axis';
import { UNDERLAY_STEPS, type UnderlayLayer } from '../engine/underlay';
import { NOT_STATED } from '../ui/format';
import { clipMiddle, clipToWidth, wrap, type Measure } from './array-image';
import { DRAFT_GREY } from './draft-mark';
import { CREDIT_TEXT } from './footer';
import { CLOUD_LINK_HEADING, CLOUD_LINK_LABEL } from '../files/cloud-url';
import { QUIET } from './qr';
import { PT_PER_MM } from './pdf-layout';
import { STATUS_LINE, plotSmallPrint, ratingNotes, TYPED_MARK, type RatedPickup } from './small-print';

export const PLOT_W_MM = 284;
export const PLOT_H_MM = 198;

type PlotColor = 'mark' | 'ink' | 'grey' | 'share' | 'grid' | 'dot' | 'axisX' | 'axisY' | 'under0' | 'under1' | 'under2' | 'under3';

export type PlotOp =
  // `cap` 'round' ends each dash with a round cap, so a dash of length 0 is a round dot.
  | { op: 'line'; x1: number; y1: number; x2: number; y2: number; width: number; color: PlotColor; dash?: number[]; cap?: 'round' }
  // Many separate lines in one colour and weight, as x1, y1, x2, y2 one after another: the venue underlay.
  | { op: 'segs'; pts: number[]; width: number; color: PlotColor }
  | { op: 'image'; x: number; y: number; w: number; h: number; href: string }
  | { op: 'circle'; cx: number; cy: number; r: number; width: number; color: PlotColor; fill: boolean }
  // A text with `rotate` is turned that many degrees anticlockwise as it reads and is centred, across and up, on x, y.
  | { op: 'text'; x: number; y: number; text: string; size: number; bold: boolean; align: 'left' | 'center' | 'right'; color: PlotColor; rotate?: number };

export type PlotPalette = Record<PlotColor, string>;

/**
 * The line between the pickups of an array that share its load is magenta, dark enough (greyscale 66 of 255, against 85 for the grey lines)
 * to print as a dark line on a black and white printer. It is also heavier than the grey lines (0.35 mm against 0.12 to 0.2) and has a
 * dash of its own, long with a short gap, so the weight and the pattern tell it apart where the colour cannot. The spans are short
 * (0.9 m is about 2 mm at 1:400), so the weight does most of that work.
 */
const SHARE_COLOUR = '#a000a0';
/** On screen the axes are red and green and the array Position is red. */
export const SCREEN_PALETTE: PlotPalette = { mark: DRAFT_GREY, ink: '#000000', grey: '#555555', share: SHARE_COLOUR, grid: '#a8a8a8', dot: '#d00000', axisX: '#d00000', axisY: '#0a8a0a', under0: '#8c8c8c', under1: '#a6a6a6', under2: '#c0c0c0', under3: '#d8d8d8' };
/** On paper the axes are black and grey and the dot is black. */
export const PRINT_PALETTE: PlotPalette = { mark: DRAFT_GREY, ink: '#000000', grey: '#555555', share: SHARE_COLOUR, grid: '#a0a0a0', dot: '#000000', axisX: '#000000', axisY: '#555555', under0: '#8c8c8c', under1: '#a6a6a6', under2: '#c0c0c0', under3: '#d8d8d8' };

/** The standard ratios, 1:n, the plot may use. The largest drawing that fits is chosen. */
const STANDARD_RATIOS = [50, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500];
/** A pickup marker is 250 mm across in the real world, but never smaller than this on paper. */
export const MARKER_REAL_M = 0.25;
const MARKER_MIN_MM = 2;
/** Points above this many go on a second page. */
export const PLOT_TABLE_ROWS = 24;
/** A page that continues the table has tables side by side across it, each with this many rows. */
const CONTINUED_ROWS = 40;
const CONTINUED_TABLES = 3;
const CONTINUED_GAP_MM = 6;
/** The room each of those tables has over the table of the first page. It all goes to the Array column, so fewer names take two lines. */
const CONTINUED_EXTRA_MM = (PLOT_W_MM - CONTINUED_GAP_MM * (CONTINUED_TABLES - 1)) / CONTINUED_TABLES - 71;
const CONTINUED_PAGE_ROWS = CONTINUED_ROWS * CONTINUED_TABLES;
/** The closest the grid lines are drawn on paper. */
const GRID_MIN_MM = 1.5;
/** The grid is grey round dots, so it is not read as a venue line, which is solid grey. */
const GRID_LINE_MM = 0.25;
const GRID_DASH = [0, 1.1];
/** More grid lines than this across the frame means the figures are absurd, and no grid is drawn. */
const GRID_STEPS_MAX = 10_000;

export const CHECK_BAR_MM = 100;
export const CHECK_BAR_TEXT = 'This bar is 100 mm long when printed at 100 percent. Measure it to check the scale.';
const DOWNLOAD_NOTE = 'For the right scale, print the file from Download PDF at 100 percent.';

// The page, in millimetres.
const FRAME = { x0: 0, y0: 20, x1: 210, y1: 176 };
/** Where the table and the key beside the plan start. The status line of an Issued sheet runs only as far as the plan, so they stay where they were. */
const COLUMN_TOP = 15;
/** The line of small text above the first table of the plot: the X and Y values are measured from the Soundvision origin. */
const ORIGIN_NOTE_PITCH_MM = 2.4;
const ORIGIN_NOTE_GAP_MM = 1.2;
const COLUMN = { x0: 213, w: 71 };
// Load takes four digits, two decimals, a star and the over rating mark. Symbol takes the value written for it and "def.".
const COLUMN_WIDTHS = [6.5, 12.5, 7.8, 9.4, 10, 8, 8, 8.8];
/** A table with a pullback takes the room its longer word needs in the Pickup column from the Array column. */
const PULLBACK_COLUMN_WIDTHS = COLUMN_WIDTHS.map((w, i) => w + (i === 1 ? -1.6 : i === 2 ? 1.6 : 0));
const columnWidths = (pullback: boolean): readonly number[] => (pullback ? PULLBACK_COLUMN_WIDTHS : COLUMN_WIDTHS);
const COLUMN_HEADS: readonly (readonly string[])[] = [['Point'], ['Array'], ['Pickup'], ['Load kg'], ['Symbol'], ['X (m)'], ['Y (m)'], ['Spacing', '(m)']];
const ROW_MM = 4;
/** The dash-dot of the origin lines across the plan, and of the CL entry of the key that names the one along Y. */
const ORIGIN_DASH = [4, 1, 0.8, 1];
/** The dash-dot-dot of the added X axis, on the plan and in the key, so it is never read as CL or an origin line. */
const AXIS_DASH = [4, 1, 0.8, 1, 0.8, 1];
/** The mark at the ends of the line X = 0, and what the key says it is: only the Soundvision Y axis, never the venue's centre line. */
export const CL_TEXT = 'CL';
export const CL_KEY = 'CL: the Soundvision Y axis (X = 0)';
/** The room kept to the left of the line X = 0 for the mark: the line must be at least this far in from the frame. */
const CL_ROOM_MM = 4;
/** Half the width of the cross that marks the Soundvision origin when the added axis is the origin. */
const SV_CROSS_MM = 2;
/** The dashes of the lines a cable pick is found from. */
const GUIDE_DASH = [1.2, 0.9];
/** The dashes and the weight of the line between the pickups that share an array's load, in the key and on the plot. */
export const SHARE_DASH = [1.6, 0.5];
export const SHARE_LINE_MM = 0.35;
/** The line of a cable bridge's outline: ink, darker than the grey lines between pickups, and dotted (round dots), where an array's is dashed. */
const BRIDGE_LINE_MM = 0.3;
/** The dots of a cable bridge's outline: a dash of no length with a round cap is one dot, as wide as the line, and the gap is the pitch of the dots. */
export const BRIDGE_DOTS = [0, 0.9];
const HEAD_MM = 6;
/** An array name that needs a second line adds this much to its row. */
const TABLE_LINE_MM = 2.1;
const TABLE_PT = 5;
const PAD = { left: 8, right: 26, top: 8, bottom: 9 };
const FOOTER_Y = 192.5;
/** The credit line sits under the page footer, still inside the 198 mm page. */
const CREDIT_Y = 195.4;
/** The QR code of the cloud link, with its quiet zone, at the foot of the side column. */
const CLOUD_BOX_MM = 22;
/** No label is wider than this, so one long name cannot run across the plan. */
const LABEL_MAX_MM = 60;

export interface PlotInput {
  arrays: readonly PlotArray[];
  points: readonly PlotPoint[];
  /** Cable picks and custom points. Those with no position are not drawn and not in the plot's table. */
  extras?: readonly ExtraPoint[];
  /** Cable bridges. Those with no position are not drawn and not in the plot's table. */
  bridges?: readonly BridgePlot[];
  /** Arrays left out because the report lacks a position, size or azimuth. */
  notDrawn: readonly string[];
  /** The layers of the venue that are on, drawn grey under everything else. They never change the scale or the page. */
  venue?: readonly UnderlayLayer[];
  /** The note typed as Origin (P0), e.g. "DSE". */
  origin: string;
  /** Name the sides of the plan (House left, House right, Stage, Audience). Off for a show in the round. */
  sideLabels: boolean;
  /** Mark the line X = 0, the Soundvision Y axis, with CL at both ends, and name it in the key. On when left out. */
  showCl?: boolean;
  /** The optional X axis, or null for none. As the origin, it moves every Y that is printed, never where anything is drawn. */
  xAxis?: XAxis | null;
  /** The spacing of the grid lines in metres. 10 when left out. It never changes the scale or the page. */
  gridM?: number;
  /** Draw the Position dot of every array. On when left out. Hiding it moves nothing else. */
  showPosition?: boolean;
  /** Draw the outline of every array. On when left out. Hiding it moves nothing else. */
  showOutlines?: boolean;
  /** True when any figure on the plot was typed or changed in the app and ends in a star. Adds one sentence to the small print. */
  typedValues?: boolean;
  /** The one sentence (mirrorWeightNotes) said when an array on the plot takes the additional weight typed for the array it mirrors. Added to the small print. */
  mirrorWeights?: readonly string[];
  /** How far the person moved the venue along Y, in metres, or 0. Said in the key when a venue is drawn. */
  venueMoveY?: number;
  /** The names of the venue layers that are on and how many layers the file holds. Said in the key when a venue is drawn. */
  venueLayers?: { on: readonly string[]; total: number };
  /** The value written for each of the four symbols, such as "1 t". */
  symbolValues: Readonly<SymbolValues>;
  /** The line under the heading: show, venue and Soundvision Z zero. */
  subtitle: string;
  /** The second line under the heading: company, system engineer and revision, with the empty ones left out. */
  details?: string;
  /** "Approved by ..." as typed, or blank. Drawn at the right of the second line, and never cut short by what stands before it. */
  approval?: string;
  /** The custom logo, drawn at the top of every page, or blank. */
  logo?: string;
  /** The cloud link and the squares of its QR code, drawn at the foot of the side column. Left out when the show has none. */
  cloud?: { url: string; qr: boolean[][] };
  /** e.g. "Draft Rev B". */
  status: string;
  /** True for a Draft: a large DRAFT mark is drawn under every page. */
  draft?: boolean;
  /** The line an Issued sheet prints in the small print of the plot, or blank. */
  statusLine?: string;
  /** The footer for page n of the plot pages, counting from 0. */
  footer: (page: number) => string;
}

/** One line of text on the plan, for a writer that draws the plan at full size. x is the left edge and y the top, in paper millimetres. */
interface PlotPlanText {
  kind: 'pickup' | 'array' | 'bridge' | 'origin' | 'side' | 'axis';
  text: string;
  bold: boolean;
  x: number;
  y: number;
  size: number;
}

/** How the plan was laid out, so another writer can place the same labels on the same geometry at another size. */
export interface PlotPlan {
  ratio: number;
  /** Paper millimetres per metre of the real world. */
  mmPerM: number;
  /** Where the origin lies on the page, in paper millimetres. */
  ox: number;
  oy: number;
  frame: { x0: number; y0: number; x1: number; y1: number };
  texts: PlotPlanText[];
  /** The leader lines of the labels, in paper millimetres. */
  leaders: [Pt2, Pt2][];
  /** Position in the report of the arrays and pickups (by number) that were drawn; the rest did not fit. */
  keptArrays: number[];
  keptPoints: number[];
}

export interface PlotPage {
  ops: PlotOp[];
  /** Areas that open a web address in the downloaded PDF, in paper millimetres. */
  links?: { x: number; y: number; w: number; h: number; url: string }[];
  /** Set on the first page only. */
  plan?: PlotPlan;
  /** The scale as 1:n. Zero on a page that continues the table. */
  ratio: number;
  /** True when the drawing does not fit even at the smallest scale, or the side column runs out of room. */
  overflow: boolean;
}

export function chooseRatio(widthM: number, heightM: number, availWMm: number, availHMm: number): { ratio: number; fits: boolean } {
  const need = Math.max(widthM / availWMm, heightM / availHMm) * 1000;
  const ratio = STANDARD_RATIOS.find((r) => r >= need);
  return ratio === undefined ? { ratio: STANDARD_RATIOS[STANDARD_RATIOS.length - 1] ?? 2500, fits: false } : { ratio, fits: true };
}

export const markerSizeMm = (ratio: number) => Math.max(MARKER_MIN_MM, (MARKER_REAL_M * 1000) / ratio);

/** The Position dot is 0.55 mm in radius at 1:150 and shrinks with the scale, never below 0.3 mm, so it stays small against small boxes. */
export const dotRadiusMm = (ratio: number) => Math.min(0.55, Math.max(0.3, (0.55 * 150) / ratio));

/** The longest round length that is at most `maxMm` long at this scale, in metres. */
export function scaleBarMetres(mmPerM: number, maxMm: number): number {
  const choices = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  let best = choices[0] ?? 1;
  for (const c of choices) if (c * mmPerM <= maxMm) best = c;
  return best;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlap = (a: Rect, b: Rect, gap = 0.3) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;
const rectAround = (x: number, y: number, r: number): Rect => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

interface LabelRequest {
  anchor: Rect;
  lines: { text: string; bold: boolean }[];
  /** Occupied rects this label is allowed to cover (its own array). */
  ignore?: Rect[];
  /** Draws the label closer to the anchor than the usual gap. */
  gap?: number;
}

interface PlacedLabel {
  box: Rect;
  lines: LabelRequest['lines'];
  /** Where the leader line starts and ends, or null when the label sits against its anchor. */
  leader: [Pt2, Pt2] | null;
  /** What the spot chosen costs in clashes and leader length; zero is a clean spot. */
  cost: number;
}

/** How many shuffled orders are tried for the array labels, after the ordered ones. */
const SHUFFLES = 6;

const LABEL_PT = 5.5;
const LINE_MM = (LABEL_PT / PT_PER_MM) * 1.18;

interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Origin lines and leader lines get stricter treatment than array edges. */
  kind?: 'origin' | 'leader';
}

/** Whether two segments cross (touching at an end does not count). */
function segmentsCross(a: Seg, b: Seg): boolean {
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d1 = d(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const d2 = d(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const d3 = d(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const d4 = d(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

/** Whether a segment passes through a rectangle (Liang-Barsky). */
function segmentHitsRect(sg: Seg, r: Rect): boolean {
  // Wholly to one side: most segments are, and this is far cheaper than the clipping below.
  if ((sg.x1 < r.x0 && sg.x2 < r.x0) || (sg.x1 > r.x1 && sg.x2 > r.x1) || (sg.y1 < r.y0 && sg.y2 < r.y0) || (sg.y1 > r.y1 && sg.y2 > r.y1)) return false;
  let t0 = 0;
  let t1 = 1;
  const dx = sg.x2 - sg.x1;
  const dy = sg.y2 - sg.y1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, sg.x1 - r.x0) && clip(dx, r.x1 - sg.x1) && clip(-dy, sg.y1 - r.y0) && clip(dy, r.y1 - sg.y1);
}

const inflate = (r: Rect, g: number): Rect => ({ x0: r.x0 - g, y0: r.y0 - g, x1: r.x1 + g, y1: r.y1 + g });

/** Directions tried at each distance: sides first, then slid sideways, then the corners. */
const DIRECTIONS = ['R', 'L', 'T', 'B', 'RU', 'RD', 'LU', 'LD', 'TR', 'TL', 'BR', 'BL'] as const;
/** The rects that are labels, so a leader may start under a marker or box but not through another label. */
const placedLabels = new WeakSet<Rect>();
const DISTANCES = [0, 2, 4, 6, 8, 11, 14, 18, 23, 29, 36, 44, 54, 66];

/**
 * Each label takes the first spot, nearest and tidiest first, where it covers no marker, label or line (the origin
 * lines, array edges and front to rear lines count as lines). Further out it gets a leader line, which must not cross
 * anything either. If every spot clashes, the one with the fewest clashes is used. Placed labels and leaders become
 * obstacles for the next ones.
 */
function placeLabels(requests: readonly LabelRequest[], occupied: Rect[], soft: ReadonlySet<Rect>, segments: Seg[], bounds: Rect, measure: Measure): PlacedLabel[] {
  const out: PlacedLabel[] = [];
  for (const request of requests) {
    const req = { ...request, lines: request.lines.map((l) => ({ ...l, text: clipToWidth(l.text, LABEL_PT, l.bold, LABEL_MAX_MM * PT_PER_MM, measure) })) };
    const w = Math.max(...req.lines.map((l) => measure(l.text, LABEL_PT, l.bold))) / PT_PER_MM + 0.8;
    const h = req.lines.length * LINE_MM + 0.4;
    const a = req.anchor;
    const cx = (a.x0 + a.x1) / 2;
    const cy = (a.y0 + a.y1) / 2;
    const gap = req.gap ?? 0.6;
    const at = (x0: number, y0: number): Rect => ({ x0, y0, x1: x0 + w, y1: y0 + h });
    const spot = (dir: (typeof DIRECTIONS)[number], d: number): Rect => {
      switch (dir) {
        case 'R': return at(a.x1 + d, cy - h / 2);
        case 'L': return at(a.x0 - d - w, cy - h / 2);
        case 'T': return at(cx - w / 2, a.y0 - d - h);
        case 'B': return at(cx - w / 2, a.y1 + d);
        case 'RU': return at(a.x1 + d, cy - h);
        case 'RD': return at(a.x1 + d, cy);
        case 'LU': return at(a.x0 - d - w, cy - h);
        case 'LD': return at(a.x0 - d - w, cy);
        case 'TR': return at(a.x1 + d, a.y0 - d - h);
        case 'TL': return at(a.x0 - d - w, a.y0 - d - h);
        case 'BR': return at(a.x1 + d, a.y1 + d);
        default: return at(a.x0 - d - w, a.y1 + d);
      }
    };
    const candidates: { box: Rect; far: boolean }[] = [];
    for (const dist of DISTANCES) for (const dir of DIRECTIONS) candidates.push({ box: spot(dir, dist === 0 ? gap : gap + dist), far: dist > 0 });
    const inBounds = (r: Rect) => r.x0 >= bounds.x0 && r.y0 >= bounds.y0 && r.x1 <= bounds.x1 && r.y1 <= bounds.y1;
    const leaderFor = (r: Rect): Seg => ({ x1: cx, y1: cy, x2: Math.min(Math.max(cx, r.x0), r.x1), y2: Math.min(Math.max(cy, r.y0), r.y1) });
    /** What a spot costs, or Infinity as soon as it is no better than `limit`: nothing below takes cost off again, so it cannot win. */
    const clashes = (c: { box: Rect; far: boolean }, limit: number): number => {
      // Covering another label or marker is worst, crossing a line next, sitting in an array's bounding box (which a turned box over-states) least.
      let n = 0;
      for (const o of occupied) {
        if (!overlap(c.box, o) || req.ignore?.includes(o)) continue;
        n += soft.has(o) ? 1 : 30;
        if (n >= limit) return Infinity;
      }
      const padded = inflate(c.box, 0.25);
      for (const sg of segments) {
        if (!segmentHitsRect(sg, padded)) continue;
        n += sg.kind === 'leader' ? 9 : sg.kind === 'origin' ? 12 : 3;
        if (n >= limit) return Infinity;
      }
      if (c.far) {
        const l = leaderFor(c.box);
        const startsIn = (o: Rect) => cx >= o.x0 && cx <= o.x1 && cy >= o.y0 && cy <= o.y1;
        for (const o of occupied) {
          if (!segmentHitsRect(l, o) || soft.has(o) || o === a || req.ignore?.includes(o) || startsIn(o) || (!placedLabels.has(o) && overlap(a, o, 0))) continue;
          n += 9;
          if (n >= limit) return Infinity;
        }
        for (const sg of segments) {
          if ((sg.kind !== 'origin' && sg.kind !== 'leader') || !segmentsCross(l, sg)) continue;
          n += 4;
          if (n >= limit) return Infinity;
        }
        // Between equals, the shorter leader wins.
        n += Math.hypot(l.x2 - l.x1, l.y2 - l.y1) * 0.01;
      }
      return n;
    };
    const fits = candidates.filter((c) => inBounds(c.box));
    let best: { box: Rect; far: boolean } | undefined;
    let bestCost = Infinity;
    for (const c of fits) {
      const cost = clashes(c, bestCost);
      if (cost < bestCost) {
        best = c;
        bestCost = cost;
        if (cost === 0) break;
      }
    }
    // Nothing fits in the frame at all: nudge the first spot back in.
    let chosen: Rect;
    let far: boolean;
    if (best) {
      chosen = best.box;
      far = best.far;
    } else {
      const b = (candidates[0] as { box: Rect }).box;
      const dx = Math.max(0, bounds.x0 - b.x0) - Math.max(0, b.x1 - bounds.x1);
      const dy = Math.max(0, bounds.y0 - b.y0) - Math.max(0, b.y1 - bounds.y1);
      chosen = { x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy };
      far = true;
    }
    occupied.push(chosen);
    placedLabels.add(chosen);
    let leaderLine: [Pt2, Pt2] | null = null;
    if (far) {
      const l = leaderFor(chosen);
      leaderLine = [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }];
      segments.push({ ...l, kind: 'leader' });
    }
    out.push({ box: chosen, lines: req.lines, leader: leaderLine, cost: best ? bestCost : 1000 });
  }
  return out;
}

const text = (x: number, y: number, t: string, size: number, o: { bold?: boolean; align?: 'left' | 'center' | 'right'; color?: PlotColor } = {}): PlotOp => ({
  op: 'text',
  x,
  y,
  text: t,
  size,
  bold: o.bold ?? false,
  align: o.align ?? 'left',
  color: o.color ?? 'ink',
});
const line = (x1: number, y1: number, x2: number, y2: number, width: number, color: PlotColor = 'ink', dash?: number[], cap?: 'round'): PlotOp =>
  dash ? { op: 'line', x1, y1, x2, y2, width, color, dash, ...(cap ? { cap } : {}) } : { op: 'line', x1, y1, x2, y2, width, color };

/** A pickup symbol of overall width `d`, centred on the pickup. Grey when it carries typed text. */
function marker(ops: PlotOp[], shape: Shape, x: number, y: number, d: number, color: PlotColor = 'ink', width = 0.22) {
  for (const m of markerPrims(shape, d)) {
    if (m.kind === 'circle') ops.push({ op: 'circle', cx: x + m.cx, cy: y - m.cy, r: m.r, width, color, fill: false });
    else ops.push(line(x + m.x1, y - m.y1, x + m.x2, y - m.y2, width, color));
  }
}

function arrow(ops: PlotOp[], x1: number, y1: number, x2: number, y2: number, color: PlotColor) {
  ops.push(line(x1, y1, x2, y2, 0.45, color));
  const a = Math.atan2(y2 - y1, x2 - x1);
  for (const s of [-1, 1]) ops.push(line(x2, y2, x2 - 2.2 * Math.cos(a + s * 0.45), y2 - 2.2 * Math.sin(a + s * 0.45), 0.45, color));
}

/** The room for the logo, and how far its right edge sits from the page's, clear of the status and the scale. */
const LOGO_BOX_MM = { w: 40, h: 13 };
const LOGO_RIGHT_MM = 34;

/** The line under the plot heading, cut to the width of the line but never in its Soundvision Z zero: the show and venue give way first. */
function clipSubtitle(subtitle: string, width: number, measure: Measure): string {
  const at = subtitle.lastIndexOf(' · Soundvision Z zero: ');
  if (at < 0 || measure(subtitle, 8, false) <= width) return clipToWidth(subtitle, 8, false, width, measure);
  const tail = subtitle.slice(at);
  const room = width - measure(tail, 8, false);
  return room > 0 ? `${clipToWidth(subtitle.slice(0, at), 8, false, room, measure)}${tail}` : clipToWidth(subtitle, 8, false, width, measure);
}

const headerOps = (input: PlotInput, title: string, ratio: number, measure: Measure): PlotOp[] => {
  const ops: PlotOp[] = [text(0, 0, title, 14, { bold: true })];
  const logo = logoFit(input.logo, LOGO_BOX_MM);
  if (logo) ops.push({ op: 'image', x: PLOT_W_MM - LOGO_RIGHT_MM - logo.w, y: 0, w: logo.w, h: logo.h, href: input.logo as string });
  const lineW = (logo ? PLOT_W_MM - LOGO_RIGHT_MM - logo.w - 3 : PLOT_W_MM) * PT_PER_MM;
  if (input.subtitle) ops.push(text(0, 7.3, clipSubtitle(input.subtitle, lineW, measure), 8));
  const approval = input.approval ? clipApproval(input.approval, (t) => measure(t, 7, false) <= lineW * 0.6) : '';
  if (input.details) ops.push(text(0, 11.1, clipToWidth(input.details, 7, false, lineW - (approval ? measure(approval, 7, false) + 2 * PT_PER_MM : 0), measure), 7));
  if (approval) ops.push(text(lineW / PT_PER_MM, 11.1, approval, 7, { align: 'right' }));
  // The status line of an Issued sheet, in its own words at the size of the details, under the title block, as wide as the plan: at most two lines.
  const statusLine = plotStatusLine(input);
  if (statusLine) wrap(statusLine, 7, false, FRAME.x1 * PT_PER_MM, measure).slice(0, 2).forEach((line, i) => ops.push(text(0, 14.9 + i * 2.6, line, 7)));
  ops.push(text(PLOT_W_MM, 0.4, input.status.toUpperCase(), 6, { bold: true, align: 'right' }));
  ops.push(text(PLOT_W_MM, 3.8, ratio > 0 ? `Plan view, scale 1:${ratio}` : 'Plan view', 6, { align: 'right' }));
  return ops;
};

/** The large DRAFT mark of a Draft, across the middle of the page and under everything else. Every page of the plot carries it, on screen, in print, in the PDF and in the image. */
export const DRAFT_MARK = { text: 'DRAFT', size: 130, angle: 35 };
const draftOps = (input: Pick<PlotInput, 'draft'>): PlotOp[] =>
  input.draft ? [{ op: 'text', x: PLOT_W_MM / 2, y: PLOT_H_MM / 2, text: DRAFT_MARK.text, size: DRAFT_MARK.size, bold: true, align: 'center', color: 'mark', rotate: DRAFT_MARK.angle }] : [];

function footerOps(input: PlotInput, page: number, measure: Measure): PlotOp[] {
  const t = clipToWidth(input.footer(page), 6, false, PLOT_W_MM * PT_PER_MM, measure);
  return [text(PLOT_W_MM / 2, FOOTER_Y, t, 6, { align: 'center' }), text(PLOT_W_MM / 2, CREDIT_Y, CREDIT_TEXT, 5, { align: 'center', color: 'grey' })];
}

/** The table rows as strings. */
export function tableRow(p: PlotPoint, values: Readonly<SymbolValues>, shift = 0): string[] {
  const symbol = symbolValue(values, p.marker.shape);
  return [p.label, p.source, p.single ? 'Single' : pickupName(p), loadWithMark(p.load === null ? NOT_STATED : `${p.load}${p.typed ? TYPED_MARK : ''}`, p.over === true, OVER_RATING_MARK), p.rating?.isDefault === true ? `${symbol} ${DEFAULT_RATING_SHORT}` : symbol, p.at.x.toFixed(2), shiftY(p.at.y, shift).toFixed(2), p.spacing === null ? '' : p.spacing.toFixed(2)];
}

/** What the plot's narrow Symbol column prints after a rating nobody typed. The summary writes "default". */
export const DEFAULT_RATING_SHORT = 'def.';

type Placed = ExtraPoint & { at: Pt2 };

/** The cable picks and custom points that have a position, in order. */
export const placedExtras = (input: Pick<PlotInput, 'extras'>): Placed[] => (input.extras ?? []).filter((p): p is Placed => p.at !== null);

/** What the Array column of the plot's table says of a cable pick: short, so it stays on one row of that narrow column. */
export const CABLE_PICK_ROW_TEXT = 'Cable pick';

/** A cable pick or custom point as a row of the plot's table: the Array column says which it is and Load is its typed weight. */
function extraTableRow(p: Placed, values: Readonly<SymbolValues>, shift: number): string[] {
  const kind = p.kind === 'cable' ? CABLE_PICK_ROW_TEXT : p.z == null ? 'Custom point' : `Custom point Z ${p.z.toFixed(2)}${TYPED_MARK} m`;
  return [p.label, kind, '', p.weight === null ? '' : `${kgText(p.weight)}${TYPED_MARK}`, symbolValue(values, p.shape), `${p.at.x.toFixed(2)}${TYPED_MARK}`, `${shiftY(p.at.y, shift).toFixed(2)}${TYPED_MARK}`, ''];
}

type PlacedBridge = BridgePlot & { ends: [Pt2, Pt2]; corners: [Pt2, Pt2, Pt2, Pt2] };

/** The cable bridges that have a position, in order. */
const placedBridgesAll = (input: Pick<PlotInput, 'bridges'>): PlacedBridge[] => placedBridges(input.bridges ?? []) as PlacedBridge[];

/**
 * The cable bridges the plot draws: those with a position and, when the plot cannot fit even at the smallest scale, only those
 * whose corners all lie in the frame, as for the arrays. The table, the key, the small print, the DXF and the plan all follow this list.
 */
export function placedBridgesOf(input: Omit<PlotInput, 'footer'>): PlacedBridge[] {
  const all = placedBridgesAll(input);
  if (all.length === 0) return all;
  const { fits, inside } = fitOf(input);
  return fits ? all : all.filter((b) => b.corners.every((c) => inside(c.x, c.y)));
}

/** The names of the placed cable bridges left off a plot that cannot fit. */
export function bridgesOffPage(input: Omit<PlotInput, 'footer'>): string[] {
  const kept = new Set(placedBridgesOf(input));
  return placedBridgesAll(input).filter((b) => !kept.has(b)).map((b) => b.label);
}

/** The rows of the plot's table for one cable bridge: a row for each pickup, the Array column saying which bridge. Spacing is the plan distance between neighbouring pickups, on the first row of the bridge only, as an array's is. */
function bridgeTableRows(b: PlacedBridge, values: Readonly<SymbolValues>, shift: number): string[][] {
  return b.pickups.map((p, k) => {
    const at = p.at as Pt2;
    return [p.label, b.label, '', p.load === null ? '' : `${bridgeLoadText(p.load)}${TYPED_MARK}`, symbolValue(values, b.shape), `${at.x.toFixed(2)}${TYPED_MARK}`, `${shiftY(at.y, shift).toFixed(2)}${TYPED_MARK}`, k > 0 || b.spacing === null ? '' : `${b.spacing.toFixed(2)}${TYPED_MARK}`];
  });
}

/** How many rows the plot's table has: the pickups, then the cable picks and custom points that are drawn, then the cable bridge pickups. */
export const plotRowCount = (input: Omit<PlotInput, 'footer'>): number =>
  input.points.length + placedExtras(input).length + placedBridgesOf(input).reduce((sum, b) => sum + b.pickups.length, 0);

interface TableLine {
  cells: string[];
  /** The text of the Array column, which may take two lines. */
  name: string;
}

/** The array name on at most two lines, cut in the middle of the second if it is still too long. */
export function tableNameLines(name: string, measure: Measure, widths: readonly number[] = COLUMN_WIDTHS): string[] {
  const max = (widths[1] ?? 0) - 1.2;
  const lines = wrap(name, TABLE_PT, false, max * PT_PER_MM, measure);
  if (lines.length <= 2) return lines.length > 0 ? lines : [''];
  return [lines[0] as string, clipMiddle(lines.slice(1).join(' '), TABLE_PT, false, max * PT_PER_MM, measure)];
}

function tableOps(rows: readonly TableLine[], x0: number, y0: number, measure: Measure, extra = 0): { ops: PlotOp[]; bottom: number } {
  const ops: PlotOp[] = [];
  const widths = columnWidths(rows.some((r) => r.cells[2] === 'Pullback')).map((w, i) => (i === 1 ? w + extra : w));
  const xs = widths.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? x0) + w], [x0]);
  const right = (i: number) => i >= 3;
  const cell = (i: number, t: string, y: number, bold: boolean) => {
    const w = (widths[i] ?? 0) - 1.2;
    const clipped = clipToWidth(t, TABLE_PT, bold, w * PT_PER_MM, measure);
    ops.push(text(right(i) ? (xs[i + 1] ?? 0) - 0.6 : (xs[i] ?? 0) + 0.6, y + 0.9, clipped, TABLE_PT, { bold, align: right(i) ? 'right' : 'left' }));
  };
  let y = y0;
  COLUMN_HEADS.forEach((h, i) => h.forEach((t, k) => cell(i, t, y + k * TABLE_LINE_MM, true)));
  y += HEAD_MM;
  ops.push(line(x0, y, x0 + COLUMN.w + extra, y, 0.3, 'ink'));
  for (const p of rows) {
    const names = tableNameLines(p.name, measure, widths);
    p.cells.forEach((t, i) => {
      if (i !== 1) cell(i, t, y, i === 0);
    });
    names.forEach((n, k) => ops.push(text((xs[1] ?? 0) + 0.6, y + 0.9 + k * TABLE_LINE_MM, n, TABLE_PT)));
    y += ROW_MM + (names.length - 1) * TABLE_LINE_MM;
    ops.push(line(x0, y, x0 + COLUMN.w + extra, y, 0.15, 'grey'));
  }
  return { ops, bottom: y };
}

const SMALL_LINE_MM = (5 / PT_PER_MM) * 1.2;

/**
 * The sentence above the first table: the X and Y of the pickups are measured from the Soundvision origin, named by the Origin (P0) note
 * typed for the plot, as the label at the origin names it. With no note typed it ends there.
 */
export function originNoteText(origin: string, axis?: XAxis | null): string {
  if (axis?.origin) return `X/Y are measured from ${axis.label}.`;
  const typed = origin.trim();
  return typed ? `The X/Y values are measured from Soundvision origin: ${typed}` : 'The X/Y values are measured from Soundvision origin.';
}

function originNoteLines(input: Pick<PlotInput, 'origin' | 'xAxis'>, measure: Measure): string[] {
  return wrap(originNoteText(input.origin, input.xAxis), 5, false, COLUMN.w * PT_PER_MM, measure);
}

/** Where the first table starts: under the sentence above it. The tables of the pages that continue it start where they always did. */
function firstTableTop(input: Pick<PlotInput, 'origin' | 'xAxis'>, measure: Measure): number {
  return COLUMN_TOP + originNoteLines(input, measure).length * ORIGIN_NOTE_PITCH_MM + ORIGIN_NOTE_GAP_MM;
}

/** The names of the layers that are on are listed when there are few of them and they are short. */
const LAYER_NAMES_MAX = 3;
const LAYER_NAMES_CHARS = 60;

/**
 * What the DXF notes say about the venue drawn under the plot: a design and visual guide for the crew, the
 * Soundvision origin governs, which layers are on, the move when there is one, and the shade. Step 0, the lowest part of
 * the venue, is the darkest grey. The one source of this text for every output.
 */
export function venueNote(input: Pick<PlotInput, 'venueMoveY' | 'venueLayers'>): string {
  const moveY = input.venueMoveY ?? 0;
  const layers = input.venueLayers;
  const names = layers && layers.on.length <= LAYER_NAMES_MAX && layers.on.join(', ').length <= LAYER_NAMES_CHARS ? `: ${layers.on.join(', ')}` : '';
  return [
    'Venue lines are a design and visual guide for crew on site.',
    'The Soundvision origin governs.',
    ...(layers ? [`${layers.on.length} of ${layers.total} ${layers.total === 1 ? 'layer' : 'layers'} on${names}.`] : []),
    ...(moveY === 0 ? [] : [`Venue moved ${moveY > 0 ? '+' : ''}${moveY} m along Y.`]),
    'Shade follows height, darker is lower.',
    'Not a clearance drawing.',
  ].join(' ');
}

/** The notes about ratings for the plot's small print and the DXF notes: from the pickups the plot lists, one source for both. */
export function plotRatingNotes(input: Pick<PlotInput, 'points'>): string[] {
  const rated: RatedPickup[] = input.points.flatMap((p) => (p.rating ? [{ name: p.label, symbol: p.rating.text, ratingKg: p.rating.kg, arrayKg: p.rating.arrayKg, over: p.over === true, isDefault: p.rating.isDefault }] : []));
  return ratingNotes(rated, 'plot');
}

function smallPrint(input: Omit<PlotInput, 'footer'>, measure: Measure): { lines: string[]; top: number } {
  const lines = wrap(plotSmallPrint(input.typedValues === true, placedBridgesOf(input).length > 0, input.mirrorWeights, plotRatingNotes(input)), 5, false, COLUMN.w * PT_PER_MM, measure);
  return { lines, top: PLOT_H_MM - 6 - lines.length * SMALL_LINE_MM - 1 };
}

const cloudTop = (smallTop: number) => smallTop - CLOUD_BOX_MM - 1.5;

function tableLinesOf(input: PlotInput): TableLine[] {
  const shift = originShift(input.xAxis);
  return [
    // The pickups in point number order, as on the summary, so PA10 comes after PA9 whatever the order on the plan.
    ...[...input.points].sort((p, q) => comparePoints(p.label, q.label)).map((p) => ({ cells: tableRow(p, input.symbolValues, shift), name: p.source })),
    // Every placed point is in the table, like every pickup, even one outside a plot that cannot fit, so the page count agrees.
    ...placedExtras(input).map((p) => {
      const cells = extraTableRow(p, input.symbolValues, shift);
      return { cells, name: cells[1] as string };
    }),
    ...placedBridgesOf(input).flatMap((b) => bridgeTableRows(b, input.symbolValues, shift).map((cells) => ({ cells, name: b.label }))),
  ];
}

/** The key under the table is two columns inside the side column: the pickup symbols and the entries flow down the first, then the second. */
const KEY_COLUMN_GAP_MM = 2;
const KEY_COLUMN_W_MM = (COLUMN.w - KEY_COLUMN_GAP_MM) / 2;
/** The width of a swatch and the room before its label. */
const KEY_SWATCH_MM = 6;
const KEY_LABEL_GAP_MM = 2;
/** A one line entry, the pitch of the lines of one that wraps, the heading, and the pickup symbols block (its heading and four rows). */
const KEY_ROW_MM = 4;
const KEY_LINE_MM = 2.4;
const KEY_HEAD_MM = 4.2;
/** Stands for a space that must not break a line of a key label. */
const KEY_HELD = '\uE000';
const KEY_SYMBOLS_MM = KEY_ROW_MM * (1 + SHAPES.length);

export type KeyId = 'outline' | 'noPickup' | 'position' | 'stack' | 'share' | 'guides' | 'bridge' | 'cl' | 'xaxis' | 'grid';

/** What the key says of the added axis: its name, and that it is where Y is 0 when it is the origin. */
export const axisKey = (axis: XAxis): string => (axis.origin ? `${axis.label}: Y = 0` : axis.label);

/** The title over the column of pickup symbol counts in the key. */
export const KEY_COUNT_TITLE = 'Qty';

/** The entries of the key, in order, with what each says. One list for the page and for the room the table leaves for the key. */
export function keyEntries(input: Omit<PlotInput, 'footer'>): { id: KeyId; label: string }[] {
  const outlines = input.showOutlines !== false;
  return [
    ...(outlines ? ([{ id: 'outline', label: 'Flown Array Outline' }, { id: 'noPickup', label: 'Array with no pickup' }] as const) : []),
    ...(input.showPosition !== false ? ([{ id: 'position', label: 'Position' }] as const) : []),
    ...(outlines && input.arrays.some((a) => a.kind === 'stacked') ? ([{ id: 'stack', label: 'Stacked array on the ground' }] as const) : []),
    { id: 'share', label: 'Points with shared load' } as const,
    ...(placedExtras(input).some((p) => p.guides.length > 0) ? ([{ id: 'guides', label: 'Lines an auto cable pick is found from' }] as const) : []),
    ...(placedBridgesOf(input).length > 0 ? ([{ id: 'bridge', label: 'Cable bridge outline' }] as const) : []),
    ...(input.showCl !== false ? ([{ id: 'cl', label: CL_KEY }] as const) : []),
    ...(input.xAxis ? [{ id: 'xaxis' as const, label: axisKey(input.xAxis) }] : []),
    { id: 'grid', label: `Grid (${gridText(gridStepAt(input, fitOf(input).s))} m)` } as const,
  ];
}

export type KeyBlock = { kind: 'symbols'; col: 0 | 1; y: number } | { kind: 'entry'; id: KeyId; lines: string[]; col: 0 | 1; y: number };

/**
 * Where the pieces of the key go, y from the top of the entries (under the Key heading): the pickup symbols block first in the first
 * column, then the entries in order, cut where the two columns end at about the same height. A label that is too long for its column
 * wraps. `height` is the whole key, heading included.
 */
export function keyLayout(input: Omit<PlotInput, 'footer'>, measure: Measure): { blocks: KeyBlock[]; height: number } {
  const labelW = (KEY_COLUMN_W_MM - KEY_SWATCH_MM - KEY_LABEL_GAP_MM) * PT_PER_MM;
  const items = [
    { kind: 'symbols' as const, h: KEY_SYMBOLS_MM },
    ...keyEntries(input).map((e) => {
      // A bracketed part stays whole on one line: its spaces are held with a private mark, which counts as a space when measured.
      const held = e.label.replace(/\([^)]*\)/g, (g) => g.replace(/ /g, KEY_HELD));
      const lines = wrap(held, 5, false, labelW, (t, size, bold) => measure(t.replaceAll(KEY_HELD, ' '), size, bold)).map((l) => l.replaceAll(KEY_HELD, ' '));
      return { kind: 'entry' as const, id: e.id, lines, h: KEY_ROW_MM + (lines.length - 1) * KEY_LINE_MM };
    }),
  ];
  const total = (from: number, to: number) => items.slice(from, to).reduce((a, i) => a + i.h, 0);
  // The cut that leaves the shorter tallest column; the symbols block always stays in the first.
  let cut = 1;
  for (let k = 2; k <= items.length; k++) if (Math.max(total(0, k), total(k, items.length)) < Math.max(total(0, cut), total(cut, items.length))) cut = k;
  const heights: [number, number] = [0, 0];
  const blocks = items.map((item, i): KeyBlock => {
    const col = i < cut ? 0 : 1;
    const y = heights[col];
    heights[col] += item.h;
    return item.kind === 'symbols' ? { kind: 'symbols', col, y } : { kind: 'entry', id: item.id, lines: item.lines, col, y };
  });
  return { blocks, height: KEY_HEAD_MM + Math.max(heights[0], heights[1]) };
}

/**
 * How many rows of the table go on the first page. The table stops early enough to leave room for the key and its notes above the
 * small print, which grows with the status line, the venue note, the mirror note and the typed sentence, and, with a cloud link,
 * for the link too. When even one row leaves no room the page reports overflow.
 */
export function firstPageRows(input: Omit<PlotInput, 'footer'>, measure: Measure): number {
  const all = tableLinesOf({ ...input, footer: () => '' });
  // Under the table: a space and the key, which is two columns.
  const under = 4 + keyLayout(input, measure).height;
  const smallTop = smallPrint(input, measure).top;
  const room = (input.cloud ? cloudTop(smallTop) : smallTop) - 1;
  let rows = Math.min(PLOT_TABLE_ROWS, all.length);
  while (rows > 1 && tableOps(all.slice(0, rows), 0, firstTableTop(input, measure), measure).bottom + under > room) rows--;
  return rows < all.length ? rows : PLOT_TABLE_ROWS;
}

/** The cloud link: its QR code on the left, the invitation and the address on the right, both opening it in the PDF. */
function cloudOps(cloud: NonNullable<PlotInput['cloud']>, top: number, measure: Measure): { ops: PlotOp[]; links: NonNullable<PlotPage['links']> } {
  const unit = CLOUD_BOX_MM / (cloud.qr.length + 2 * QUIET);
  const pts: number[] = [];
  cloud.qr.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!row[c]) continue;
      let end = c;
      while (row[end + 1]) end++;
      const y = top + (r + QUIET + 0.5) * unit;
      pts.push(COLUMN.x0 + (c + QUIET) * unit, y, COLUMN.x0 + (end + 1 + QUIET) * unit, y);
      c = end;
    }
  });
  const ops: PlotOp[] = [{ op: 'segs', pts, width: unit, color: 'ink' }];
  const tx = COLUMN.x0 + CLOUD_BOX_MM + 1;
  const width = (COLUMN.x0 + COLUMN.w - tx) * PT_PER_MM;
  let y = top + 2.5;
  ops.push(text(tx, y, CLOUD_LINK_HEADING, 6, { bold: true }));
  y += 3.2;
  for (const t of wrap(CLOUD_LINK_LABEL, 5, false, width, measure)) {
    ops.push(text(tx, y, t, 5));
    y += SMALL_LINE_MM;
  }
  y += 0.8;
  // An address has no spaces, so it is broken wherever the line is full.
  const lines: string[] = [''];
  for (const ch of cloud.url) {
    const last = lines[lines.length - 1] as string;
    if (last !== '' && measure(last + ch, 5, false) > width) lines.push(ch);
    else lines[lines.length - 1] = last + ch;
  }
  const urlTop = y;
  for (const t of lines) {
    ops.push(text(tx, y, t, 5), line(tx, y + 1.9, tx + measure(t, 5, false) / PT_PER_MM, y + 1.9, 0.1, 'ink'));
    y += SMALL_LINE_MM;
  }
  const links = [
    { x: COLUMN.x0, y: top, w: CLOUD_BOX_MM, h: CLOUD_BOX_MM, url: cloud.url },
    { x: tx, y: urlTop, w: width / PT_PER_MM, h: y - urlTop, url: cloud.url },
  ];
  return { ops, links };
}

/** One bounding box of everything that has to be on the plan, in metres. */
function extent(input: Omit<PlotInput, 'footer'>): { x0: number; y0: number; x1: number; y1: number } {
  const xs: number[] = [0];
  const ys: number[] = [0];
  for (const a of input.arrays) {
    for (const c of a.corners ?? []) {
      xs.push(c.x);
      ys.push(c.y);
    }
    xs.push(a.position.x);
    ys.push(a.position.y);
  }
  if (input.xAxis) ys.push(input.xAxis.y);
  for (const p of input.points) {
    xs.push(p.at.x);
    ys.push(p.at.y);
  }
  for (const p of placedExtras(input)) {
    xs.push(p.at.x);
    ys.push(p.at.y);
  }
  for (const b of placedBridgesAll(input)) {
    for (const c of b.corners) {
      xs.push(c.x);
      ys.push(c.y);
    }
  }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

function dashedBox(ops: PlotOp[], pts: Pt2[], solid: boolean) {
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length] as Pt2;
    ops.push(line(p.x, p.y, q.x, q.y, 0.25, 'ink', solid ? undefined : [1.6, 1]));
  });
}

/** The outline of a cable bridge: an ink box drawn as round dots. */
function bridgeBox(ops: PlotOp[], pts: Pt2[]) {
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length] as Pt2;
    ops.push(line(p.x, p.y, q.x, q.y, BRIDGE_LINE_MM, 'ink', BRIDGE_DOTS, 'round'));
  });
}

/** A ground stack: a solid box with its corners joined, so it cannot be mistaken for an array with no pickup. */
function stackBox(ops: PlotOp[], pts: Pt2[]) {
  dashedBox(ops, pts, true);
  const [a, b, c, d] = pts as [Pt2, Pt2, Pt2, Pt2];
  ops.push(line(a.x, a.y, c.x, c.y, 0.15, 'grey'), line(b.x, b.y, d.x, d.y, 0.15, 'grey'));
}

/** The part of a segment inside a rectangle (Liang-Barsky), or null when none of it is. */
function clipSegment(x1: number, y1: number, x2: number, y2: number, r: Rect): [number, number, number, number] | null {
  if ((x1 < r.x0 && x2 < r.x0) || (x1 > r.x1 && x2 > r.x1) || (y1 < r.y0 && y2 < r.y0) || (y1 > r.y1 && y2 > r.y1)) return null;
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const edge = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  if (!edge(-dx, x1 - r.x0) || !edge(dx, r.x1 - x1) || !edge(-dy, y1 - r.y0) || !edge(dy, r.y1 - y1)) return null;
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}

const hundredth = (v: number) => Math.round(v * 100) / 100;
/** The venue's hairlines. */
const VENUE_WIDTH_MM = 0.1;

/** The venue lines inside the frame, one op for each shade of grey. Lines outside the frame are dropped before any op is built. */
function venueOps(layers: readonly UnderlayLayer[] | undefined, X: (x: number) => number, Y: (y: number) => number, frame: Rect): PlotOp[] {
  if (!layers || layers.length === 0) return [];
  const out: PlotOp[] = [];
  for (let step = 0; step < UNDERLAY_STEPS; step++) {
    const pts: number[] = [];
    for (const layer of layers) {
      for (const shade of layer.shades) {
        if (shade.step !== step) continue;
        const e = shade.edges;
        for (let i = 0; i + 3 < e.length; i += 4) {
          const c = clipSegment(X((e[i] as number) / 100), Y((e[i + 1] as number) / 100), X((e[i + 2] as number) / 100), Y((e[i + 3] as number) / 100), frame);
          if (c) pts.push(hundredth(c[0]), hundredth(c[1]), hundredth(c[2]), hundredth(c[3]));
        }
      }
    }
    if (pts.length > 0) out.push({ op: 'segs', pts, width: VENUE_WIDTH_MM, color: `under${step}` as PlotColor });
  }
  return out;
}

/** The grid step drawn at `s` millimetres a metre: the one asked for, doubled up until the lines are not too close on paper. */
function gridStepAt(input: Pick<PlotInput, 'gridM'>, s: number): number {
  const base = input.gridM ?? GRID_DEFAULT_M;
  let grid = base;
  while (grid * s < GRID_MIN_MM) grid += base;
  return grid;
}

/** The scale and place of the plan on the page, and whether a point of the world lies inside the frame. */
function fitOf(input: Omit<PlotInput, 'footer'>) {
  const e = extent(input);
  const availW = FRAME.x1 - FRAME.x0 - PAD.left - PAD.right;
  const availH = FRAME.y1 - FRAME.y0 - PAD.top - PAD.bottom;
  const wM = Math.max(e.x1 - e.x0, GRID_DEFAULT_M);
  const hM = Math.max(e.y1 - e.y0, GRID_DEFAULT_M);
  const { ratio, fits } = chooseRatio(wM, hM, availW, availH);
  const s = 1000 / ratio; // millimetres on paper per metre
  const cxAvail = FRAME.x0 + PAD.left + availW / 2;
  const cyAvail = FRAME.y0 + PAD.top + availH / 2;
  const ox = cxAvail - ((e.x0 + e.x1) / 2) * s;
  const oy = cyAvail + ((e.y0 + e.y1) / 2) * s;
  const X = (x: number) => ox + x * s;
  const Y = (y: number) => oy - y * s;
  const bounds: Rect = { x0: FRAME.x0 + 0.8, y0: FRAME.y0 + 0.8, x1: FRAME.x1 - 0.8, y1: FRAME.y1 - 0.8 };
  // When even the smallest scale is too small, what falls outside the frame is left off and named, not drawn over the table.
  const inside = (x: number, y: number) => X(x) >= bounds.x0 && X(x) <= bounds.x1 && Y(y) >= bounds.y0 && Y(y) <= bounds.y1;
  return { ratio, fits, s, ox, oy, X, Y, bounds, inside };
}

/** The status line as the plot page prints it: without the admin note about building, which the rigging summary and the DXF notes keep. */
const plotStatusLine = (input: Pick<PlotInput, 'statusLine'>): string => (input.statusLine ?? '').replace(STATUS_LINE, '').trim();

export function layoutPlotPages(input: PlotInput, measure: Measure): PlotPage[] {
  const pages: PlotPage[] = [];

  // ---- The plan ----
  const ops: PlotOp[] = [...draftOps(input)];
  const { ratio, fits, s, ox, oy, X, Y, bounds, inside } = fitOf(input);
  const arrays = fits ? input.arrays : input.arrays.filter((a) => (a.corners ?? []).every((c) => inside(c.x, c.y)) && inside(a.position.x, a.position.y));
  const kept = new Set(arrays.map((a) => a.index));
  const points = fits ? input.points : input.points.filter((p) => kept.has(p.arrayIndex) && inside(p.at.x, p.at.y));
  const offPage = [...input.arrays.filter((a) => !kept.has(a.index)).map((a) => a.name), ...bridgesOffPage(input)];
  const extras = placedExtras(input).filter((p) => fits || inside(p.at.x, p.at.y));
  const bridges = placedBridgesOf(input);
  const tableLines = tableLinesOf(input);
  const firstRows = firstPageRows(input, measure);
  const first = tableLines.slice(0, firstRows);
  const more = tableLines.slice(firstRows);

  ops.push(...headerOps(input, 'Rigging plot', ratio, measure));

  // The venue, under everything else, cut to the frame. It has no say in the scale: that comes from the arrays and the origin.
  ops.push(...venueOps(input.venue, X, Y, FRAME));

  // Grid every gridM metres in world coordinates, counted from the origin, then the frame. Whole steps keep the sums exact.
  // A grid closer than 1.5 mm on paper turns the plan grey, so the step doubles up until it is not; the note names the step drawn.
  const grid = gridStepAt(input, s);
  const shift = originShift(input.xAxis);
  const originMoved = input.xAxis?.origin === true;
  const gridSteps = (lo: number, hi: number): number[] => {
    const out: number[] = [];
    // A place absurdly far from the origin, as only a damaged or edited file can give, gets no grid rather than a loop
    // that cannot end: past 2^50 steps adding one no longer moves k.
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || (hi - lo) / grid > GRID_STEPS_MAX || Math.abs(lo / grid) > 2 ** 50) return out;
    for (let k = Math.ceil(lo / grid); k * grid <= hi; k++) if (k !== 0) out.push(k * grid);
    return out;
  };
  for (const gx of gridSteps((FRAME.x0 - ox) / s, (FRAME.x1 - ox) / s)) ops.push(line(X(gx), FRAME.y0, X(gx), FRAME.y1, GRID_LINE_MM, 'grid', GRID_DASH, 'round'));
  for (const gy of gridSteps((oy - FRAME.y1) / s - shift, (oy - FRAME.y0) / s - shift)) ops.push(line(FRAME.x0, Y(shift + gy), FRAME.x1, Y(shift + gy), GRID_LINE_MM, 'grid', GRID_DASH, 'round'));
  const edge = 0.2;
  ops.push(
    line(FRAME.x0 + edge, FRAME.y0, FRAME.x1, FRAME.y0, 0.4),
    line(FRAME.x1, FRAME.y0, FRAME.x1, FRAME.y1, 0.4),
    line(FRAME.x1, FRAME.y1, FRAME.x0 + edge, FRAME.y1, 0.4),
    line(FRAME.x0 + edge, FRAME.y1, FRAME.x0 + edge, FRAME.y0, 0.4),
  );

  const occupied: Rect[] = [];
  const segments: Seg[] = [];
  const plan: PlotPlan = {
    ratio,
    mmPerM: s,
    ox,
    oy,
    frame: { ...FRAME },
    texts: [],
    leaders: [],
    keptArrays: arrays.map((a) => a.index),
    keptPoints: points.map((p) => p.number),
  };

  // The origin: dash-dot lines across the plan, its note, and the two axes.
  // When the added axis is the origin, the arrows stand on it and the Soundvision origin is only a small cross, not a line across.
  const ox0 = X(0);
  const oy0 = Y(shift);
  if (!originMoved) {
    ops.push(line(FRAME.x0, oy0, FRAME.x1, oy0, 0.25, 'ink', ORIGIN_DASH));
    segments.push({ x1: FRAME.x0, y1: oy0, x2: FRAME.x1, y2: oy0, kind: 'origin' });
  }
  ops.push(line(ox0, FRAME.y0, ox0, FRAME.y1, 0.25, 'ink', ORIGIN_DASH));
  segments.push({ x1: ox0, y1: FRAME.y0, x2: ox0, y2: FRAME.y1, kind: 'origin' });
  const svY = Y(0);
  if (originMoved && svY >= bounds.y0 && svY <= bounds.y1) {
    ops.push(line(ox0 - SV_CROSS_MM, svY, ox0 + SV_CROSS_MM, svY, 0.2, 'grey'), line(ox0, svY - SV_CROSS_MM, ox0, svY + SV_CROSS_MM, 0.2, 'grey'));
    occupied.push(rectAround(ox0, svY, SV_CROSS_MM));
  }
  arrow(ops, ox0, oy0, ox0 + 14, oy0, 'axisX');
  arrow(ops, ox0, oy0, ox0, oy0 - 14, 'axisY');
  ops.push(text(ox0 + 15, oy0 - 3.4, '+X', 6, { bold: true, color: 'axisX' }), text(ox0 + 1.2, oy0 - 18.6, '+Y', 6, { bold: true, color: 'axisY' }));
  plan.texts.push({ kind: 'axis', text: '+X', bold: true, x: ox0 + 15, y: oy0 - 3.4, size: 6 }, { kind: 'axis', text: '+Y', bold: true, x: ox0 + 1.2, y: oy0 - 18.6, size: 6 });
  // The label never names the venue move: that stays in the venue note.
  const originFull = input.origin.trim() ? `Soundvision origin: ${input.origin.trim()}` : originMoved ? 'Soundvision origin' : 'Origin location not typed';
  occupied.push({ x0: ox0, y0: oy0 - 14, x1: ox0 + 18, y1: oy0 + 0.5 }, { x0: ox0 - 0.5, y0: oy0 - 20, x1: ox0 + 4, y1: oy0 });

  // Which way is which.
  const sideSize = 6;
  const sideH = sideSize / PT_PER_MM;
  const centre = (FRAME.x0 + FRAME.x1) / 2;
  // The titles above and below the plan keep clear of the vertical origin line.
  const clear = (t: string) => {
    const half = measure(t, sideSize, true) / PT_PER_MM / 2 + 2;
    return Math.abs(X(0) - centre) < half ? X(0) + half + 1 : centre;
  };
  const sides: [string, number, number, 'left' | 'center' | 'right'][] = [
    ['House left', FRAME.x1 - 1.5, FRAME.y0 + 1.2, 'right'],
    ['House right', FRAME.x0 + 1.5, FRAME.y0 + 1.2, 'left'],
    ['Audience', clear('Audience'), FRAME.y0 + 1.2, 'center'],
    ['Stage', clear('Stage'), FRAME.y1 - sideH - 1.2, 'center'],
  ];
  for (const [t, x, y, align] of input.sideLabels ? sides : []) {
    ops.push(text(x, y, t, sideSize, { bold: true, align, color: 'grey' }));
    const w = measure(t, sideSize, true) / PT_PER_MM;
    const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    plan.texts.push({ kind: 'side', text: t, bold: true, x: x0, y, size: sideSize });
    occupied.push({ x0, y0: y, x1: x0 + w, y1: y + sideH });
  }

  // CL at both ends of the line X = 0, the Soundvision Y axis, to the left of it so the titles above and below the plan, which
  // keep clear of the line on its right, are never touched. It only labels that line: the key says what it is.
  if (input.showCl !== false && ox0 >= FRAME.x0 + CL_ROOM_MM) {
    const clW = measure(CL_TEXT, sideSize, true) / PT_PER_MM;
    for (const y of [FRAME.y0 + 1.2, FRAME.y1 - sideH - 1.2]) {
      ops.push(text(ox0 - 0.8, y, CL_TEXT, sideSize, { bold: true, align: 'right', color: 'axisY' }));
      plan.texts.push({ kind: 'axis', text: CL_TEXT, bold: true, x: ox0 - 0.8 - clW, y, size: sideSize });
      occupied.push({ x0: ox0 - 0.8 - clW, y0: y, x1: ox0, y1: y + sideH });
    }
  }

  // The added X axis: a line across the plan, named above its right hand end.
  const axisY = input.xAxis ? Y(input.xAxis.y) : 0;
  if (input.xAxis && axisY >= bounds.y0 && axisY <= bounds.y1) {
    ops.push(line(FRAME.x0, axisY, FRAME.x1, axisY, 0.25, 'ink', AXIS_DASH));
    segments.push({ x1: FRAME.x0, y1: axisY, x2: FRAME.x1, y2: axisY, kind: 'origin' });
    const nameW = measure(input.xAxis.label, sideSize, true) / PT_PER_MM;
    const nameY = axisY - sideH - 0.6;
    ops.push(text(FRAME.x1 - 1.5, nameY, input.xAxis.label, sideSize, { bold: true, align: 'right' }));
    plan.texts.push({ kind: 'origin', text: input.xAxis.label, bold: true, x: FRAME.x1 - 1.5 - nameW, y: nameY, size: sideSize });
    occupied.push({ x0: FRAME.x1 - 1.5 - nameW, y0: nameY, x1: FRAME.x1 - 1.5, y1: nameY + sideH });
  }

  // Array boxes and their Position dots.
  const d = markerSizeMm(ratio);
  const dotR = dotRadiusMm(ratio);
  const showOutlines = input.showOutlines !== false;
  const showPosition = input.showPosition !== false;
  const boxRects = new Map<number, Rect>();
  // An array with a pickup has no outline until its pickup to max depth is typed; its label then stands by its Position dot.
  const dotRects = new Map<number, Rect>();
  for (const a of arrays) {
    if (a.corners === null) {
      dotRects.set(a.index, rectAround(X(a.position.x), Y(a.position.y), dotR + 0.35));
    } else {
      const pts = a.corners.map((c) => ({ x: X(c.x), y: Y(c.y) }));
      if (showOutlines) {
        if (a.kind === 'stacked') stackBox(ops, pts);
        else dashedBox(ops, pts, a.pickups.length === 0);
      }
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length] as Pt2;
        segments.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
      });
      const rect: Rect = {
        x0: Math.min(...pts.map((p) => p.x)),
        y0: Math.min(...pts.map((p) => p.y)),
        x1: Math.max(...pts.map((p) => p.x)),
        y1: Math.max(...pts.map((p) => p.y)),
      };
      boxRects.set(a.index, rect);
    }
    if (showPosition) ops.push({ op: 'circle', cx: X(a.position.x), cy: Y(a.position.y), r: dotR, width: 0.1, color: 'dot', fill: true });
    occupied.push(rectAround(X(a.position.x), Y(a.position.y), dotR + 0.35));
  }
  const markerRects: Rect[] = [];
  for (const p of points) markerRects.push(rectAround(X(p.at.x), Y(p.at.y), d / 2 + 0.2));
  const extraRects = extras.map((p) => rectAround(X(p.at.x), Y(p.at.y), d / 2 + 0.2));
  markerRects.push(...extraRects);
  // A cable bridge: its outline in grey, a box around it for the labels to keep clear of, and a marker at each pickup.
  const bridgeRects = bridges.map((b): Rect => {
    const pts = b.corners.map((c) => ({ x: X(c.x), y: Y(c.y) }));
    return { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
  });
  const bridgePickups = bridges.flatMap((b, bi) => b.pickups.map((p) => ({ bridge: b, pickup: p, rect: rectAround(X((p.at as Pt2).x), Y((p.at as Pt2).y), d / 2 + 0.2), own: bridgeRects[bi] as Rect })));
  markerRects.push(...bridgePickups.map((p) => p.rect));
  const softRects = new Set<Rect>([...boxRects.values(), ...bridgeRects]);
  for (const r of boxRects.values()) occupied.push(r);
  occupied.push(...bridgeRects);
  occupied.push(...markerRects);

  // The origin note takes the first clear spot beside the origin, below the horizontal line and to the right of the vertical one if it can.
  const originLabel = placeLabels([{ anchor: rectAround(ox0, svY, originMoved ? SV_CROSS_MM : 0.3), lines: [{ text: originFull, bold: false }] }], occupied, softRects, segments, bounds, measure)[0] as PlacedLabel;
  ops.push(text(originLabel.box.x0 + 0.4, originLabel.box.y0 + 0.2, (originLabel.lines[0] as { text: string }).text, LABEL_PT, { color: 'grey' }));
  plan.texts.push({ kind: 'origin', text: (originLabel.lines[0] as { text: string }).text, bold: false, x: originLabel.box.x0 + 0.4, y: originLabel.box.y0 + 0.2, size: LABEL_PT });
  if (originLabel.leader) {
    ops.push(line(originLabel.leader[0].x, originLabel.leader[0].y, originLabel.leader[1].x, originLabel.leader[1].y, 0.12, 'grey'));
    plan.leaders.push(originLabel.leader);
  }

  // Front to rear lines, then the markers on top of them.
  const byArray = new Map<number, PlotPoint[]>();
  for (const p of points) byArray.set(p.arrayIndex, [...(byArray.get(p.arrayIndex) ?? []), p]);
  for (const list of byArray.values()) {
    const f = list.find((p) => p.which === 'front');
    const r = list.find((p) => p.which === 'rear');
    if (f && r) {
      ops.push(line(X(f.at.x), Y(f.at.y), X(r.at.x), Y(r.at.y), SHARE_LINE_MM, 'share', SHARE_DASH));
      segments.push({ x1: X(f.at.x), y1: Y(f.at.y), x2: X(r.at.x), y2: Y(r.at.y) });
    }
  }
  // The faint dashed lines a cable pick was found from: from each pickup it uses to the pick, cut to the frame, as a pickup
  // left off a plot that cannot fit is outside it.
  for (const p of extras) {
    for (const [a, b] of p.guides) {
      const c = clipSegment(X(a.x), Y(a.y), X(b.x), Y(b.y), FRAME);
      if (!c) continue;
      ops.push(line(c[0], c[1], c[2], c[3], 0.12, 'grey', GUIDE_DASH));
      segments.push({ x1: c[0], y1: c[1], x2: c[2], y2: c[3] });
    }
  }
  bridges.forEach((b) => {
    const pts = b.corners.map((c) => ({ x: X(c.x), y: Y(c.y) }));
    bridgeBox(ops, pts);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length] as Pt2;
      segments.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
    });
  });
  for (const p of points) marker(ops, p.marker.shape, X(p.at.x), Y(p.at.y), d);
  for (const p of extras) marker(ops, p.shape, X(p.at.x), Y(p.at.y), d);
  for (const p of bridgePickups) marker(ops, p.bridge.shape, X((p.pickup.at as Pt2).x), Y((p.pickup.at as Pt2).y), d);

  // Labels: pickups first, then the arrays.
  const requests: LabelRequest[] = points.map((p, i) => ({
    anchor: markerRects[i] as Rect,
    ignore: [boxRects.get(p.arrayIndex)].filter((r): r is Rect => !!r),
    lines: [{ text: `${p.label}  ${p.load === null ? 'load not stated' : `${p.load}${p.typed ? TYPED_MARK : ''} kg`}${p.over === true ? ` ${OVER_RATING_MARK}` : ''}${p.pullback ? ' Pullback' : ''}`, bold: true }],
  }));
  extras.forEach((p, i) => requests.push({ anchor: extraRects[i] as Rect, lines: [{ text: p.weight === null ? p.label : `${p.label}  ${kgText(p.weight)}${TYPED_MARK} kg`, bold: true }] }));
  bridgePickups.forEach((p) => {
    const load = p.pickup.load === null ? '' : `  ${bridgeLoadText(p.pickup.load)}${TYPED_MARK} kg`;
    requests.push({ anchor: p.rect, ignore: [p.own], lines: [{ text: `${p.pickup.label}${load}`, bold: true }] });
  });
  const pointLabels = placeLabels(requests, occupied, softRects, segments, bounds, measure);
  const spacings = new Map<number, number>();
  for (const p of points) if (p.which === 'front' && p.spacing !== null) spacings.set(p.arrayIndex, p.spacing);
  // Arrays that are not marked as stacked are labelled first and the stacks, which often stand under them, find room around those.
  const arrayRequest = (a: PlotArray): LabelRequest => {
    // The name, then the stated total weight and the spacing between the pickups when there is one. An array with no pickups,
    // a stack or one whose support is not stated, is labelled with its name alone.
    const lines = [{ text: a.name, bold: true }];
    if (a.totalWeight !== null && a.pickups.length > 0) lines.push({ text: `Total ${a.totalWeight}${a.typedTotal ? TYPED_MARK : ''} kg`, bold: false });
    const spacing = spacings.get(a.index);
    if (spacing !== undefined) lines.push({ text: `Spacing ${spacing.toFixed(2)} m`, bold: false });
    const own = (boxRects.get(a.index) ?? dotRects.get(a.index)) as Rect;
    return { anchor: own, ignore: [own], lines, gap: 1.2 };
  };
  // Each label takes the best spot left by the ones before it, so the order matters in a crowded row. Several orders are
  // tried on copies and the one whose labels clash and trail leaders the least is laid out for real.
  const byPickups = arrays.filter((a) => a.kind === 'flown' && a.pickups.length > 0);
  const stacks = arrays.filter((a) => a.kind === 'stacked');
  const fills = arrays.filter((a) => a.kind === 'flown' && a.pickups.length === 0);
  const fromCentre = (a: PlotArray) => Math.hypot(a.position.x, a.position.y);
  const orders: PlotArray[][] = [
    [...byPickups, ...stacks, ...fills],
    [...arrays],
    [...stacks, ...byPickups, ...fills],
    [...fills, ...stacks, ...byPickups],
    [...byPickups, ...fills, ...stacks],
    [...arrays].sort((p, q) => fromCentre(p) - fromCentre(q)),
    [...arrays].sort((p, q) => fromCentre(q) - fromCentre(p)),
    [...arrays].sort((p, q) => p.position.x - q.position.x),
    [...arrays].sort((p, q) => q.position.x - p.position.x),
  ];
  const total = (order: PlotArray[]) =>
    placeLabels(order.map(arrayRequest), [...occupied], softRects, segments.map((sg) => ({ ...sg })), bounds, measure).reduce((sum, l) => sum + l.cost, 0);
  // Then shuffles from a fixed seed, so the same report always gives the same drawing.
  let seed = 12345;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < SHUFFLES && arrays.length > 2; i++) {
    const order = [...arrays];
    for (let k = order.length - 1; k > 0; k--) {
      const j = Math.floor(next() * (k + 1));
      [order[k], order[j]] = [order[j] as PlotArray, order[k] as PlotArray];
    }
    orders.push(order);
  }
  let bestOrder = orders[0] as PlotArray[];
  let bestTotal = Infinity;
  for (const order of orders) {
    const t = total(order);
    if (t < bestTotal) {
      bestTotal = t;
      bestOrder = order;
    }
    if (t === 0) break;
  }
  const arrayLabels = placeLabels(bestOrder.map(arrayRequest), occupied, softRects, segments, bounds, measure);
  // A cable bridge is named under its pickups' labels: its letter, and which way a tilt runs. A twin is named by its letter alone. Its weight is in the
  // table and the box, not on the plot.
  const bridgeLabels = placeLabels(
    bridges.map((b, i): LabelRequest => {
      const own = bridgeRects[i] as Rect;
      const lines = [{ text: b.label, bold: true }];
      if (b.rise !== 0) lines.push({ text: `Tilt ${Math.abs(b.tilt).toFixed(1)}${TYPED_MARK} deg, ${b.rise > 0 ? 'up' : 'down'} towards ${b.pickups[b.pickups.length - 1]?.label ?? 'the far end'}`, bold: false });
      return { anchor: own, ignore: [own], lines, gap: 1.2 };
    }),
    occupied,
    softRects,
    segments,
    bounds,
    measure,
  );
  const leaders: PlotOp[] = [];
  for (const l of [...pointLabels, ...arrayLabels, ...bridgeLabels]) {
    const kind = pointLabels.includes(l) ? 'pickup' : bridgeLabels.includes(l) ? 'bridge' : 'array';
    l.lines.forEach((t, i) => {
      ops.push(text(l.box.x0 + 0.4, l.box.y0 + 0.2 + i * LINE_MM, t.text, LABEL_PT, { bold: t.bold }));
      plan.texts.push({ kind, text: t.text, bold: t.bold, x: l.box.x0 + 0.4, y: l.box.y0 + 0.2 + i * LINE_MM, size: LABEL_PT });
    });
    if (l.leader) {
      leaders.push(line(l.leader[0].x, l.leader[0].y, l.leader[1].x, l.leader[1].y, 0.12, 'grey'));
      plan.leaders.push(l.leader);
    }
  }
  ops.push(...leaders);

  // Scale bar, check bar and the notes under the plan.
  const barM = scaleBarMetres(s, 60);
  const barMm = barM * s;
  const scaleText = `Scale 1:${ratio}${fits ? '' : ' (does not fit; reduce the arrays drawn)'}`;
  const gridX = Math.max(34, measure(scaleText, 6, true) / PT_PER_MM + 4);
  ops.push(text(0, FRAME.y1 + 1.6, scaleText, 6, { bold: true }));
  ops.push(text(gridX, FRAME.y1 + 1.6, `Grid ${gridText(grid)} m`, 6, { color: 'grey' }));
  const barY = FRAME.y1 + 8;
  ops.push(line(1, barY, 1 + barMm, barY, 0.6), line(1, barY - 1.2, 1, barY + 1.2, 0.3), line(1 + barMm, barY - 1.2, 1 + barMm, barY + 1.2, 0.3));
  ops.push(text(1 + barMm + 2, barY - 1.2, `${barM} m`, 5.5));
  const checkX = 80;
  ops.push(line(checkX, barY, checkX + CHECK_BAR_MM, barY, 0.6), line(checkX, barY - 1.2, checkX, barY + 1.2, 0.3), line(checkX + CHECK_BAR_MM, barY - 1.2, checkX + CHECK_BAR_MM, barY + 1.2, 0.3));
  ops.push(text(checkX, barY + 1.6, CHECK_BAR_TEXT, 5));
  ops.push(text(0, barY + 5.2, DOWNLOAD_NOTE, 5));
  // What was left off, on the row of the scale text, clear of the footer and cut at the frame, short of the column beside the plan.
  const left: string[] = [];
  if (input.notDrawn.length > 0) left.push(`Not drawn, no position, size or azimuth in the report: ${input.notDrawn.join(', ')}`);
  const noOutline = arrays.filter((a) => a.corners === null).map((a) => a.name);
  if (showOutlines && noOutline.length > 0) left.push(`No outline, type Pickup to max depth in Edit: ${noOutline.join(', ')}`);
  if (offPage.length > 0) left.push(`Off the page at this scale: ${offPage.join(', ')}`);
  if (left.length > 0) {
    const noteX = gridX + 24;
    ops.push(text(noteX, FRAME.y1 + 1.8, clipToWidth(left.join('. '), 5, false, (FRAME.x1 - noteX) * PT_PER_MM, measure), 5));
  }

  // ---- The side column: table, legend, small print ----
  // The table says what the X and Y values are measured from, above it.
  originNoteLines(input, measure).forEach((l, i) => ops.push(text(COLUMN.x0, COLUMN_TOP + i * ORIGIN_NOTE_PITCH_MM, l, 5)));
  const tbl = tableOps(first, COLUMN.x0, firstTableTop(input, measure), measure);
  ops.push(...tbl.ops);
  let y = tbl.bottom + 4;
  // The key, in two columns: x is the left of the column being drawn, y the top of the entry.
  const sw = KEY_SWATCH_MM;
  let kx = COLUMN.x0;
  const swatch = () => [{ x: kx, y: y }, { x: kx + sw, y: y }, { x: kx + sw, y: y + 2.4 }, { x: kx, y: y + 2.4 }];
  const swatchLine = (width: number, color: PlotColor, dash: number[]) => ops.push(line(kx, y + 1.2, kx + sw, y + 1.2, width, color, dash));
  const draw: Record<KeyId, () => void> = {
    outline: () => dashedBox(ops, swatch(), false),
    noPickup: () => dashedBox(ops, swatch(), true),
    position: () => ops.push({ op: 'circle', cx: kx + sw / 2, cy: y + 1.2, r: dotR, width: 0.1, color: 'dot', fill: true }),
    stack: () => stackBox(ops, swatch()),
    share: () => swatchLine(SHARE_LINE_MM, 'share', SHARE_DASH),
    guides: () => swatchLine(0.12, 'grey', GUIDE_DASH),
    bridge: () => bridgeBox(ops, swatch()),
    cl: () => swatchLine(0.25, 'ink', ORIGIN_DASH),
    xaxis: () => swatchLine(0.25, 'ink', AXIS_DASH),
    grid: () => ops.push(line(kx, y + 1.2, kx + sw, y + 1.2, GRID_LINE_MM, 'grid', GRID_DASH, 'round')),
  };
  const keyTop = y;
  ops.push(text(COLUMN.x0, y, 'Key', 5.5, { bold: true }));
  const key = keyLayout(input, measure);
  const colX = (col: 0 | 1) => COLUMN.x0 + col * (KEY_COLUMN_W_MM + KEY_COLUMN_GAP_MM);
  // The pickup symbols, each with the value written for it in Settings and how many of the markers drawn on this page use it: the
  // pickups of the arrays (a mirror's twin is a pickup of its own), the auto cable picks, the custom points and the bridge pickups.
  // A plain count, with no sum of loads.
  const drawn = [...points.map((p) => p.marker.shape), ...extras.map((p) => p.shape), ...bridgePickups.map((p) => p.bridge.shape)];
  for (const block of key.blocks) {
    kx = colX(block.col);
    y = keyTop + KEY_HEAD_MM + block.y;
    if (block.kind === 'symbols') {
      ops.push(text(kx, y + 0.2, 'Pickup symbols', 5));
      // The counts sit in their own column just past the heading, near the symbols, under a title of their own.
      const countX = kx + measure('Pickup symbols', 5, false) / PT_PER_MM + 1.5 + measure(KEY_COUNT_TITLE, 5, false) / PT_PER_MM / 2;
      SHAPES.forEach((shape, k) => {
        const rowY = y + KEY_ROW_MM * (k + 1);
        marker(ops, shape, kx + 1.4, rowY + 1.2, 2.4);
        const count = `x ${drawn.filter((s) => s === shape).length}`;
        const countW = measure(count, 5, false) / PT_PER_MM;
        ops.push(text(kx + 3.4, rowY + 0.2, clipToWidth(symbolValue(input.symbolValues, shape), 5, false, (countX - countW / 2 - 0.8 - (kx + 3.4)) * PT_PER_MM, measure), 5));
        ops.push(text(countX, rowY + 0.2, count, 5, { align: 'center' }));
      });
      ops.push(text(countX, y + 0.2, KEY_COUNT_TITLE, 5, { align: 'center' }));
      continue;
    }
    draw[block.id]();
    block.lines.forEach((l, i) => ops.push(text(kx + sw + KEY_LABEL_GAP_MM, y + 0.2 + i * KEY_LINE_MM, l, 5)));
  }
  y = keyTop + key.height;
  const small = smallPrint(input, measure);
  small.lines.forEach((t, i) => ops.push(text(COLUMN.x0, small.top + i * SMALL_LINE_MM, t, 5)));
  const cloud = input.cloud ? cloudOps(input.cloud, cloudTop(small.top), measure) : null;
  if (cloud) ops.push(...cloud.ops);
  const columnOverflow = y > (input.cloud ? cloudTop(small.top) : small.top);

  ops.push(...footerOps(input, 0, measure));
  pages.push({ ops, plan, ratio, overflow: !fits || columnOverflow, ...(cloud ? { links: cloud.links } : {}) });

  // ---- Pages that continue the table ----
  for (let i = 0; i < more.length; i += CONTINUED_PAGE_ROWS) {
    const page = pages.length;
    const cont: PlotOp[] = [...draftOps(input), ...headerOps(input, 'Rigging plot (continued)', 0, measure)];
    // Under the status line of an Issued sheet when there is one, which runs across the top of every page.
    // Read down the first table, then the next to its right.
    for (let t = 0; t < CONTINUED_TABLES; t++) {
      const rows = more.slice(i + t * CONTINUED_ROWS, i + (t + 1) * CONTINUED_ROWS);
      if (rows.length === 0) break;
      const x = t * (COLUMN.w + CONTINUED_EXTRA_MM + CONTINUED_GAP_MM);
      cont.push(...tableOps(rows, x, plotStatusLine(input) ? FRAME.y0 : COLUMN_TOP, measure, CONTINUED_EXTRA_MM).ops);
    }
    cont.push(...footerOps(input, page, measure));
    pages.push({ ops: cont, ratio: 0, overflow: false });
  }
  return pages;
}

/** How many pages the plot takes for this many rows in its table (plotRowCount). */
export function plotPageCount(rows: number, firstRows = PLOT_TABLE_ROWS): number {
  return 1 + Math.ceil(Math.max(0, rows - firstRows) / CONTINUED_PAGE_ROWS);
}
