// What one array's card says, as plain data. The printed pocket card and the PNG export both draw from
// this, so they show the same thing as each other and as the screen.

import { cartsText, systemCarts, type CartCount } from '../engine/carts';
import { TYPED_MARK } from '../engine/extra-weight';
import { cleanPatch, isPatchColumn, isPatchDigit, PATCH_COLOURS, PATCH_COLUMNS, type PatchColour } from '../engine/patch';
import type { ArrayWeights } from '../engine/sheet';
import { enclosureLabel, pickupName } from '../engine/types';
import { approvalOf } from '../files/approval';
import { isIssuedStatus, type Doc, type Status } from '../files/doc';
import { showDateText } from '../files/show-date';
import { identity, statusText, venueText, zAxisZeroLine } from './panel-header';
import { MISSING_FIGURE_SENTENCE, REPLACED_LINE, STATUS_LINE } from './small-print';
import { degrees, kg, metres, NOT_STATED, num } from '../ui/format';
import type { SheetEntry, SheetModel } from '../ui/sheet-model';

/** What a card needs of a pickup to name it and show its position. */
type CardPickup = { which: 'front' | 'rear'; side?: 'left' | 'right' | undefined; position: number | string };

export interface CardContext {
  show: string;
  venue: string;
  status: Status;
  revision: string;
  /** The date of the revision as YYYY-MM-DD, or blank. cardContext always fills it. */
  revisionDate?: string;
  zAxisZero: string;
  /** True when a newer revision replaced this one. */
  replaced?: boolean;
  /** The show date as YYYY-MM-DD, or blank. */
  showDate?: string;
  /** "Approved by ..." as typed, or blank. Printed after the status. */
  approval?: string;
}

/** What every card of a sheet is given of the show, the same for the screen, the print view, the PDF and the images. */
export const cardContext = (doc: Pick<Doc, 'job' | 'status' | 'revision' | 'revisionDate' | 'replaced' | 'approvedBy' | 'approvedOn'>): CardContext => ({
  ...identity(doc),
  zAxisZero: doc.job.zAxisZero,
  showDate: doc.job.showDate,
  approval: approvalOf(doc),
});

export interface CardContent {
  title: string;
  /** Group and configuration. */
  subtitle: string;
  /** Show, venue, date and status, so a card on its own is still traceable. */
  context: string;
  /** "Soundvision Z zero: " and the typed text, on a line of its own so it is shown in full. Null when none is typed, and when no offset is in use, as the key then names it. */
  zAxisZero: string | null;
  /** That a newer revision replaced this one, on a line of its own, or null. */
  replacedNote: string | null;
  /** The line an Issued sheet prints in its own words under the title block, at the size of the other notes, or null for a Draft. */
  statusNote: string | null;
  /** "Also mirrored with: " and the name of the other array, when this card stands for a mirror image or is one. */
  mirrorNote: string | null;
  /** "Soundvision name: " and the name in the report, only when the person gave the array a title of their own. */
  reportNameNote: string | null;
  /** What the person wrote for the crew, trimmed, with its line breaks. Null when blank. */
  note: string | null;
  facts: [label: string, value: string][];
  /** One row per fixation: name, X, Y, Z as the report prints them. Empty when the report states none. */
  fixations: string[][];
  warnings: { severity: string; title: string; message: string }[];
  columns: string[];
  rows: string[][];
  /** One flag for each row of the table: true when the row is in a shaded cart. All false when the array is one block. */
  cartShade: boolean[];
  /** The key under the table: what a star means, what heights are measured above, and what the build level offset is. */
  key: string;
  /** The footnote under the key: what a dash means. */
  footnote: string;
}

/** What a star on a card means. */
export const STAR_KEY = `${TYPED_MARK} marks a figure typed in the app.`;

/** What the fixation names are, on a card that has a fixation table: the report's own, with no side the app can name. */
export const FIXATION_KEY = 'Fr, Fl, Rr and Rl are the fixation names in the Soundvision report. The app does not say which side they are seen from.';

/**
 * The key printed under the table of a card, the same on the screen, the print view, the PDF and the images. It says which level the
 * heights are measured from, so the two are never read as one: the build level when an offset is in use, and otherwise the Soundvision
 * origin, named by the Z zero the person typed.
 */
export function cardKey(offsetInUse: boolean, zeroText: string, hasFixations = false): string {
  const heights = offsetInUse
    ? 'Heights are from the build level: the Soundvision height less the build level offset.'
    : `Heights are from the Soundvision origin: ${zeroText.trim() || 'not stated'}. No build level offset.`;
  return [STAR_KEY, heights, ...(hasFixations ? [FIXATION_KEY] : [])].join(' ');
}

/** The footnote printed on every card: what a dash stands for. */
export const CARD_FOOTNOTE = MISSING_FIGURE_SENTENCE;

/**
 * The weight row of a card, one line that always shows the three weights: the array weight as the report states it, the additional
 * weight typed for its pickups (0 when none, starred when typed) and their total (starred when an additional weight is in it). The
 * screen card and every printed card use it. The star follows the figure and comes before the unit, as it does on the plot (424.2* kg).
 */
export function weightFacts(w: ArrayWeights): [label: string, value: string][] {
  const star = w.typed ? TYPED_MARK : '';
  const total = w.total === null ? NOT_STATED : `${w.total}${star} kg`;
  return [['Weight', `${kg(w.array)} + ${w.additional}${star} kg additional = ${total} total`]];
}

/**
 * The carts row of a card: the carts of this array by model ("3 K2 carts", "2 K2 carts plus 1 KS28 cart"), for the models that have a size in Settings, and the size of each cart when there is more than one. None when no model has one.
 * Counts this array only, so a card that stands for a mirror pair still says its own. None for an array with no enclosure table. The
 * screen card and every printed card use it.
 */
export function cartFacts(counts: readonly CartCount[], groups: readonly number[] = []): [label: string, value: string][] {
  // The shading that marks each cart is lost on a black and white copy, so the split is written beside the count: "5 KARA II carts (3 + 3 + 3 + 3 + 3)".
  // An array of a model with no size, cut by hand, has no count to give, so the split stands alone.
  if (counts.length === 0) return groups.length > 1 ? [['Carts', groups.join(' + ')]] : [];
  const split = groups.length > 1 ? ` (${groups.join(' + ')})` : '';
  return [['Carts', `${cartsText(counts, ' plus ')}${split}`]];
}

/**
 * The line that gives the carts of the whole system: "Carts in the system: 6 KARA carts, 4 K2 carts. Includes mirrored arrays." It counts
 * every array that is not deleted, whatever is chosen for printing, and a card that stands for a mirror pair counts twice, because both
 * sides are built. The second sentence is there when the report has a pair. Null when there are no carts. The summary, on screen and on
 * paper, and the screen above the cards all use it.
 */
export function systemCartsLine(model: SheetModel): string | null {
  const counts = systemCarts(model.entries.map((e) => ({ counts: e.carts.counts, copies: e.mirrorIndex === undefined ? 1 : 2 })));
  return counts.length === 0 ? null : `Carts in the system: ${cartsText(counts)}.${model.mirrorPairs > 0 ? ' Includes mirrored arrays.' : ''}`;
}

/**
 * The plain line under a card's title that names its mirror image. When the card stands for the pair, or is the mirror image of an array
 * that is shown, and an additional weight is typed, the line adds that the weight applies to both sides. Null when the array has no
 * mirror shown with it.
 */
export function mirrorNoteText(coversMirror: string | undefined, mirrorOf: string | undefined, sharedWeight: boolean): string | null {
  const other = coversMirror ?? mirrorOf;
  return other ? `Also mirrored with: ${other}${sharedWeight ? '. The additional weight applies to both sides.' : ''}` : null;
}

/** Heading of the fixation block and its columns. X, Y and Z are the report's own, from the Soundvision origin, with no build level offset taken off. */
export const FIXATION_COLUMNS = ['Fixations from Soundvision origin', 'X (m)', 'Y (m)', 'Z (m)'];

/** Longest fixation name drawn in full. The report's are two letters; a longer one is cut so it stays in its column and the row keeps its height. */
const FIXATION_NAME_MAX = 12;

/**
 * Widths of the columns of the enclosure table of a pocket card, in mm, on the card's 93 mm. The Type column takes whatever
 * these leave, at least 35 mm in the widest table. Feeder and Way hold six characters at 7 pt, such as MC12-3 and LOOM12 (a test measures them in Helvetica). The print view, the PDF and the PNG all use this one map (the PNG scales it), so they agree on where each column
 * sits and on how much room Type has.
 */
export const CARD_TABLE_WIDTHS_MM: Readonly<Record<string, number>> = { '#': 6, 'Col #': 12, 'Row #': 12, Panflex: 11, Angle: 9, Feeder: 12, Way: 12 };
/** Width of each of the X, Y and Z columns of the fixation block, in mm. */
export const FIXATION_NUMBER_MM = 14;

/** The chip behind a feeder or way that is a single digit: 3.4 mm wide and 8.4 pt high, with a 0.2 mm outline when its colour has one. */
export const PATCH_CHIP = { widthMm: 3.4, heightPt: 8.4, outlineMm: 0.2 };

/** The look of a blank cell of a patch column: an empty box with a thin black outline, so a person can write in it in pencil. */
const EMPTY_PATCH_BOX: PatchColour = { name: 'empty', fill: '#ffffff', text: '#000000', outline: '#000000' };

/** The chip of a cell of a patch column: its colour when it is a single digit, the empty pencil box when it is blank, and null for text and for every other column. Text is drawn plain. */
export function patchChip(column: string, cell: string): PatchColour | null {
  if (!isPatchColumn(column)) return null;
  if (cell === '') return EMPTY_PATCH_BOX;
  return isPatchDigit(cell) ? PATCH_COLOURS[cell] : null;
}

/** True when a column of the enclosure table is set left. Every other value is centred. */
export const isLeftColumn = (column: string): boolean => column === 'Type';

export function fixationName(name: string): string {
  return name.length > FIXATION_NAME_MAX ? `${name.slice(0, FIXATION_NAME_MAX - 1)}…` : name;
}

/** One Soundvision warning as a sentence, the same on the screen card, the print preview, the PNG and the PDF. */
export function warningText(w: { title: string; message: string }): string {
  if (!w.message) return w.title;
  return w.title.endsWith('.') ? `${w.title} ${w.message}` : `${w.title}. ${w.message}`;
}

/**
 * The pickup row of a card, the same on the screen card, the print view, the PNG and the PDF. An array with one pickup shows
 * the position number as its frame and bar hole; with two, each pickup is named front or rear, or left or right when the report
 * names them so.
 */
function pickupFact(pickups: readonly CardPickup[]): [label: string, value: string] {
  if (pickups.length === 0) return ['Pickups', NOT_STATED];
  if (pickups.length === 1) return ['Frame/Bar Hole', String(pickups[0]?.position)];
  return ['Pickups', pickups.map((p) => `${pickupName(p)} ${p.position}`).join(', ')];
}

/** The labels of the front and the rear motor load: Left and Right when the report names the pickups so. */
export function motorLoadLabels(pickups: readonly CardPickup[]): [front: string, rear: string] {
  return pickups.some((p) => p.side !== undefined) ? ['Left motor load', 'Right motor load'] : ['Front motor load', 'Rear motor load'];
}

/**
 * The frame and pickup rows of a card, the same on the screen card, the print view, the PNG and the PDF. An array with one pickup
 * has one row, the frame and the position number as its bar hole, joined with a slash like its label. Otherwise the frame and the
 * pickups are separate rows.
 */
export function frameFacts(
  bumper: string | null,
  pickups: readonly CardPickup[],
): [label: string, value: string][] {
  if (pickups.length === 1) {
    const hole = String(pickups[0]?.position);
    return [['Frame/Bar Hole', bumper === null ? hole : `${bumper} / ${hole}`]];
  }
  return [['Frame', bumper ?? NOT_STATED], pickupFact(pickups)];
}

export function cardContent(entry: SheetEntry, ctx: CardContext): CardContent {
  const c = entry.column;

  const facts: CardContent['facts'] = weightFacts(entry.weights);
  if (c.motors !== null) {
    const [frontLoad, rearLoad] = motorLoadLabels(c.pickups);
    facts.push([frontLoad, kg(c.frontMotorLoad)]);
    if (c.motors > 1 || c.rearMotorLoad !== null) facts.push([rearLoad, kg(c.rearMotorLoad)]);
  }
  // The build level offset row is only there when an offset is in use, or when the one typed cannot be read.
  if (entry.offset.value !== 0) facts.push(['Build level offset', entry.offset.value === null ? NOT_STATED : metres(entry.offset.value)]);
  facts.push(
    ['Top height', metres(c.topHeight)],
    ['Bottom height', metres(c.bottomHeight)],
    ['Top site', degrees(c.topSite)],
    ['Azimuth', degrees(c.azimuth)],
    ...frameFacts(c.bumper, c.pickups),
    ...cartFacts(entry.carts.counts, entry.carts.groups),
  );

  const hasAngles = c.rows.some((r) => r.angle !== null);
  const hasPanflex = c.rows.some((r) => r.panflexPrinted !== null);
  const hasColumns = c.rows.some((r) => r.column !== null);
  const hasStackRows = c.rows.some((r) => r.row !== null);
  // The feeder and the way come last. A blank patch is a blank cell, drawn as an empty box, never a dash, because a dash means the
  // report does not state the value. The per enclosure site angle is not on the card.
  const columns = [hasColumns ? 'Col #' : hasStackRows ? 'Row #' : '#', 'Type', ...(hasPanflex ? ['Panflex'] : []), ...(hasAngles ? ['Angle'] : []), ...PATCH_COLUMNS];
  const rows = c.rows.map((r, i) => [
    enclosureLabel(r),
    r.type,
    ...(hasPanflex ? [r.panflex ? `${r.panflex.text}${r.panflex.sideUnknown ? '?' : ''}` : (r.panflexPrinted ?? NOT_STATED)] : []),
    ...(hasAngles ? [num(r.angle)] : []),
    cleanPatch(entry.patch[i]?.feeder ?? ''),
    cleanPatch(entry.patch[i]?.way ?? ''),
  ]);

  const status = statusText({ ...ctx, revisionDate: ctx.revisionDate ?? '' });
  return {
    title: c.name,
    subtitle: [c.group, c.configuration ?? 'configuration not stated'].filter(Boolean).join(' · '),
    context: [ctx.show.trim(), venueText(ctx.venue), showDateText(ctx.showDate ?? ''), status, ctx.approval?.trim() ?? ''].filter(Boolean).join(' · '),
    zAxisZero: entry.offset.value === 0 ? null : zAxisZeroLine(ctx.zAxisZero) || null,
    replacedNote: ctx.replaced ? REPLACED_LINE : null,
    statusNote: isIssuedStatus(ctx.status) ? STATUS_LINE : null,
    reportNameNote: entry.renamed ? `Soundvision name: ${entry.reportName}` : null,
    note: entry.note.trim() === '' ? null : entry.note.trim(),
    mirrorNote: mirrorNoteText(entry.coversMirror, entry.mirrorOf, entry.weights.typed),
    facts,
    fixations: c.fixations.map((f) => [fixationName(f.name), String(f.at.x), String(f.at.y), String(f.at.z)]),
    warnings: c.warnings.map((w) => ({ ...w })),
    columns,
    rows,
    cartShade: c.rows.map((_, i) => entry.carts.shade[i] === true),
    key: cardKey(entry.offset.value !== 0, ctx.zAxisZero, c.fixations.length > 0),
    footnote: CARD_FOOTNOTE,
  };
}
