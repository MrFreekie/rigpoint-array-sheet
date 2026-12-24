// What the person is working on: a report read from a PDF, plus what they typed on top of it.
// The report itself is never edited. Everything it states is shown as printed.

import { cleanMotor, trackMotors, type ArrayMotors } from '../engine/motor-patch';
import { isNegativeLoad, missingColumn } from '../engine/messages';
import { needsAngleColumn } from '../engine/parse';
import { autoBreaks, cartCounts, cartRows, defaultCartSizes, forcedBreaks, groupsOf, normaliseBreaks, sizeFor, toggleBreak, trackCarts, type CartCount, type CartSize } from '../engine/carts';
import { matchByName } from '../engine/compare';
import { droppedWeightsText, movedWeightsText, settleMirrorWeights } from '../engine/mirror-weights';
import { findMirrors } from '../engine/symmetry';
import { GRID_DEFAULT_M } from '../engine/grid';
import { PREFIXES_DEFAULT } from '../engine/prefixes';
import { EMPTY_EXTRA, trackExtras, type ExtraText } from '../engine/extra-weight';
import type { CableBridge } from '../engine/cable-bridges';
import { trackCablePicks, type CablePick, type CustomPoint } from '../engine/extra-points';
import { cleanSymbolValue, defaultPair, defaultSymbolValues, isDefaultPair, SHAPES, sameSymbolValues, symbolValue, trackMarkers, type Marker, type MarkerPair, type PickupSide, type Shape, type SymbolValues } from '../engine/markers';
import { AMP_PREFIX_DEFAULT, cleanPatchRows, fitPatch, patchUsed, trackPatches, typedPatchField, type PatchField, type PatchRow } from '../engine/patch';
import type { ParseResult, Problem } from '../engine/types';
import type { Underlay } from '../engine/underlay';

export const STATUSES = ['draft', 'issued'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  draft: 'Draft',
  issued: 'Issued',
};

export interface Job {
  show: string;
  /** Where the show is. Soundvision reports do not state it, so it is typed. */
  venue: string;
  engineer: string;
  company: string;
  /** Where heights are measured from, e.g. "Arena floor". Text only; the number is the build level offset. */
  zAxisZero: string;
  /** What the Soundvision origin (P0) is, e.g. "DSE" or "Iron Line". Text only; the rigging plot prints it. */
  origin: string;
  /** Whether the rigging plot names the sides (House left, House right, Stage, Audience). Off suits a show in the round. */
  sideLabels: boolean;
  /** The spacing of the grid lines on the rigging plot, in metres. */
  gridM: number;
  /** Notes about the whole show, for the crew. Printed on the rigging summary. */
  notes: string;
  /** The date of the show as YYYY-MM-DD, or blank. Printed UK style wherever the show and venue are. */
  showDate: string;
  /** The address of the hosted copy of the PDF, or blank. Printed under the notes as a link and a QR code. */
  cloudUrl: string;
  /** What the labels of each kind of point start with: PA1, CP1, CB1, and C1 for a custom point with no name. Never blank. */
  prefixPa: string;
  prefixCp: string;
  prefixCb: string;
  prefixCustom: string;
  /** True when the printed cards put the Amp IP prefix, in small type, before each Amp IP. Off unless ticked in Settings. */
  /** Whether the rigging plot marks the line X = 0 with CL, and the key says so. */
  showCl: boolean;
  /** The optional X axis of the plot (src/engine/x-axis.ts): shown or not, its Y as typed, its name, and whether it is the origin for X and Y. */
  xAxisShow: boolean;
  xAxisY: string;
  xAxisLabel: string;
  xAxisOrigin: boolean;
  /** True when each change on a card is also written to its exact mirror (src/files/mirror-copy.ts). */
  mirrorAuto: boolean;
  /** Whether the rigging summary has the motor Feeder and Way columns. Off unless ticked in Settings. */
  motorShow: boolean;
  /** Whether the cards have the Amp IP and Output columns. */
  ampShow: boolean;
  ampIpPrefixShow: boolean;
  /** The prefix of the Amp IPs, typed in Settings and saved in the file: 192.168. unless changed. It prints only when shown and not blank. */
  ampIpPrefix: string;
  /** The custom logo as a PNG data address, or blank. */
  logo: string;
}

export interface Doc {
  result: ParseResult;
  /** Name of the PDF the report came from. */
  sourceName: string;
  job: Job;
  /** Build level offset typed for one array, by position in the report, in metres, as typed. Blank means none, unless its mirror has one. */
  offsets: Record<number, string>;
  /** A card title typed for one array, by position in the report. Blank means use the name in the report. */
  titles: Record<number, string>;
  /** A note for the crew typed for one array, by position in the report. */
  notes: Record<number, string>;
  /** Arrays the person deleted, by position in the report. Their data stays in the file, so they can be restored. */
  deleted: Record<number, boolean>;
  status: Status;
  /** Free text, such as "Rev 3" or "Option 2", up to 20 characters. Blank for the first issue. */
  revision: string;
  /** The date the revision was created as YYYY-MM-DD, or blank. Set when Create new revision runs, and never changed by hand. */
  revisionDate: string;
  /** True on a file that was Superseded before there were two statuses. It prints a line saying a newer revision replaced it. Only a new revision clears it. */
  replaced: boolean;
  /** Who the person who made the sheet says approved it, or blank. Typed, never checked, and not a rigging approval. */
  approvedBy: string;
  /** The date of that approval as YYYY-MM-DD, or blank. */
  approvedOn: string;
  /** Name of the file this was last saved to or opened from, or null if it has never been saved. */
  fileName: string | null;
  /** What the document looked like when it was last saved or opened. Null if it never was. */
  savedKey: string | null;
  /**
   * True for a file that was opened, or saved, as Issued. Such a file is read-only.
   * Choosing Issued on a draft does not lock it until it is saved, so it can still be saved.
   */
  locked: boolean;
  /** Arrays the person chose not to print, by position in the report. Saved in the file. */
  noPrint: Record<number, boolean>;
  /**
   * The same choices while the file is read-only. A read-only file cannot change, but the person may
   * still pick what to print this time. Never saved. Null when there is nothing to override.
   */
  printOverride: Record<number, boolean> | null;
  /** Arrays the person left off the rigging plot, by position in the report. Saved in the file. */
  noPlot: Record<number, boolean>;
  /** The same choices while the file is read-only. Never saved. Null when there is nothing to override. */
  plotOverride: Record<number, boolean> | null;
  /** True when the person turned Print rigging plot off. Saved in the file. */
  plotPrintOff: boolean;
  /** The same choice while the file is read-only: true for off. Never saved. Null when there is nothing to override. */
  plotPrintOverride: boolean | null;
  /** Whether the rigging plot shows the Position dots and the array outlines. Saved in the file. */
  plotShow: PlotShow;
  /** The same choices while the file is read-only. Never saved. Null when there is nothing to override. */
  plotShowOverride: PlotShow | null;
  /** The plot symbol chosen for the front and rear pickup of an array, by position in the report. Arrays not listed use the default. Saved in the file. */
  markers: Record<number, MarkerPair>;
  /** Always null now: a read-only file cannot change a symbol, because the symbol sets the rating flag. Kept so an older autosave still opens. */
  markerOverride: Record<number, MarkerPair> | null;
  /**
   * The additional weight typed for the front and rear pickup of an array, by position in the report, as text (blank means
   * none). Arrays not listed have none. Content, so a read-only file cannot change it. Saved in the file.
   */
  extras: Record<number, ExtraText>;
  /**
   * The pickup to max depth typed for an array that has a pickup, in metres, by position in the report, as text (blank means
   * none). The outline of such an array is drawn only when it is set. Content, so a read-only file cannot change it. Saved in the file.
   */
  depths: Record<number, string>;
  /** The value written for each of the four plot symbols, such as "1 t". One for the whole job. Saved in the file. */
  symbolValues: SymbolValues;
  /**
   * The cable patch of an array, by position in the report: one feeder and way for each enclosure row. Arrays not listed have
   * nothing set. Notes only. Saved in the file.
   */
  patches: Record<number, PatchRow[]>;
  /** The motor patch of array pickups, by position in the report. Picks, custom points and bridge pickups carry their own. */
  motors: Record<number, ArrayMotors>;
  /** The venue drawn grey under the rigging plot, as plan lines, or null when none was imported. Saved in the file. */
  underlay: Underlay | null;
  /** How many enclosures of each type make a cart. Automatic arrays are cut from this. Saved in the file. */
  cartSizes: CartSize[];
  /** The carts of an array the person cut by hand, by position in the report: the index of the first row of every cart after the first. Arrays not listed are automatic. Saved in the file. */
  carts: Record<number, number[]>;
  /** Cable picks added to the rigging plot, in the order they were added. Content, so a read-only file cannot change them. Saved in the file. */
  cablePicks: CablePick[];
  /** Custom points typed for the rigging plot, in the order they were added. Content, so a read-only file cannot change them. Saved in the file. */
  customPoints: CustomPoint[];
  /** Cable bridges typed for the rigging plot, in the order they were added. Content, so a read-only file cannot change them. Saved in the file. */
  cableBridges: CableBridge[];
}

/** What the rigging plot draws besides the pickups: the Position dot of every array, and the outline of every array. */
export interface PlotShow {
  position: boolean;
  outlines: boolean;
}

/** What a new document's rigging plot shows: the array outlines, without the Position dots. */
const SHOW_NEW: PlotShow = { position: false, outlines: true };

export const EMPTY_JOB: Job = { show: '', venue: '', engineer: '', company: '', zAxisZero: '', origin: '', sideLabels: true, gridM: GRID_DEFAULT_M, notes: '', showDate: '', cloudUrl: '', prefixPa: PREFIXES_DEFAULT.pa, prefixCp: PREFIXES_DEFAULT.cp, prefixCb: PREFIXES_DEFAULT.cb, prefixCustom: PREFIXES_DEFAULT.custom, showCl: true, xAxisShow: false, xAxisY: '', xAxisLabel: '', xAxisOrigin: false, mirrorAuto: false, motorShow: false, ampShow: false, ampIpPrefixShow: false, ampIpPrefix: AMP_PREFIX_DEFAULT, logo: '' };

/** The System engineer as typed, or the report's author when the box is empty. */
export function engineerFor(typed: string, result: ParseResult): string {
  if (typed.trim() !== '') return typed;
  // eslint-disable-next-line no-control-regex
  return (result.report.document.author ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() || typed;
}

export function newDoc(result: ParseResult, sourceName: string): Doc {
  return {
    result,
    sourceName,
    job: { ...EMPTY_JOB, engineer: engineerFor('', result) },
    offsets: {},
    titles: {},
    notes: {},
    deleted: {},
    status: 'draft',
    revision: '',
    revisionDate: '',
    replaced: false,
    approvedBy: '',
    approvedOn: '',
    fileName: null,
    savedKey: null,
    locked: false,
    noPrint: {},
    printOverride: null,
    noPlot: {},
    plotOverride: null,
    plotPrintOff: false,
    plotPrintOverride: null,
    plotShow: { ...SHOW_NEW },
    plotShowOverride: null,
    markers: {},
    markerOverride: null,
    extras: {},
    depths: {},
    symbolValues: defaultSymbolValues(),
    patches: {},
    motors: {},
    underlay: null,
    cartSizes: defaultCartSizes(),
    carts: {},
    cablePicks: [],
    customPoints: [],
    cableBridges: [],
  };
}

/** Issued files are read-only once saved: a change needs a new revision. */
export function statusLocks(status: Status): boolean {
  return status === 'issued';
}

/** True for the status that means good to build, no changes. */
export const isIssuedStatus = (status: Status): boolean => status === 'issued';

export function isLocked(doc: Doc): boolean {
  return doc.locked;
}

/** True when `cur` is still the report that `snapshot` was taken from, so a late save result belongs to it. */
export function sameDocument(cur: Doc, snapshot: Doc): boolean {
  return cur.result === snapshot.result && cur.sourceName === snapshot.sourceName;
}

/**
 * True when the file handle a save returned still belongs to `cur`. It does not if another document was opened
 * meanwhile, or if the status went back from Issued to Draft while the file was
 * written: that file is read-only, so the next Save must ask where.
 */
export function keepsHandle(cur: Doc, snapshot: Doc): boolean {
  return sameDocument(cur, snapshot) && (!statusLocks(snapshot.status) || statusLocks(cur.status));
}

/**
 * The document after a save wrote `key` to `name`. Anything changed since stays unsaved. A different document
 * is returned as it was. The lock is applied only while the status still locks, as it did when saved.
 */
export function markSaved(cur: Doc, snapshot: Doc, name: string, key: string): Doc {
  if (!sameDocument(cur, snapshot)) return cur;
  return { ...cur, fileName: name, savedKey: key, locked: statusLocks(snapshot.status) && statusLocks(cur.status) ? true : cur.locked };
}

/** A string that changes whenever anything worth saving changes. */
export function editKey(doc: Doc): string {
  const offsets = Object.entries(doc.offsets)
    .filter(([, text]) => text.trim() !== '')
    .sort(([a], [b]) => Number(a) - Number(b));
  const skipped = Object.entries(doc.noPrint)
    .filter(([, skip]) => skip)
    .map(([i]) => Number(i))
    .sort((a, b) => a - b);
  const offPlot = Object.entries(doc.noPlot)
    .filter(([, skip]) => skip)
    .map(([i]) => Number(i))
    .sort((a, b) => a - b);
  const typed = (r: Record<number, string>) =>
    Object.entries(r)
      .filter(([, text]) => text.trim() !== '')
      .sort(([a], [b]) => Number(a) - Number(b));
  return JSON.stringify([doc.job, offsets, doc.status, doc.revision, doc.revisionDate, doc.replaced, doc.approvedBy, doc.approvedOn, doc.sourceName, doc.result, skipped, typed(doc.titles), typed(doc.notes), deletedList(doc), savedMarkers(doc), SHAPES.map((shape) => symbolValue(doc.symbolValues, shape)), savedExtras(doc), typed(doc.depths), savedPatches(doc), savedMotors(doc), doc.underlay, doc.cartSizes, savedCarts(doc), offPlot, doc.plotPrintOff, doc.plotShow.position, doc.plotShow.outlines, doc.cablePicks, doc.customPoints, doc.cableBridges]);
}

/** The plot symbols that are not the default, by position, in order. Only what is saved counts, not a read-only file's override. */
function savedMarkers(doc: Doc): [number, MarkerPair][] {
  return Object.entries(doc.markers)
    .filter(([, pair]) => !isDefaultPair(pair))
    .map(([i, pair]): [number, MarkerPair] => [Number(i), pair])
    .sort((a, b) => a[0] - b[0]);
}

/** The additional weights that are set, by position, in order. */
function savedExtras(doc: Doc): [number, ExtraText][] {
  return Object.entries(doc.extras)
    .filter(([, e]) => e.front.trim() !== '' || e.rear.trim() !== '')
    .map(([i, e]): [number, ExtraText] => [Number(i), e])
    .sort((a, b) => a[0] - b[0]);
}

/** The motor patches of array pickups, cleaned, in order of array. */
function savedMotors(doc: Doc): [number, unknown][] {
  return Object.entries(doc.motors).map(([i, m]): [number, unknown] => [Number(i), [cleanMotor(m.front), cleanMotor(m.rear)]]);
}

/** The cable patches that have something set, by position, in order. Only what is saved counts, not a read-only file's override. */
function savedPatches(doc: Doc): [number, PatchRow[]][] {
  return Object.entries(doc.patches)
    .filter(([, rows]) => patchUsed(rows))
    .map(([i, rows]): [number, PatchRow[]] => [Number(i), cleanPatchRows(rows)])
    .sort((a, b) => a[0] - b[0]);
}

/** The hand cut carts, by position, in order. */
function savedCarts(doc: Doc): [number, number[]][] {
  return Object.entries(doc.carts)
    .map(([i, breaks]): [number, number[]] => [Number(i), breaks])
    .sort((a, b) => a[0] - b[0]);
}

/** The carts of one array as the card shows them: where the breaks are, whether the person cut them, and the size of each cart. */
export interface CartsOf {
  breaks: number[];
  manual: boolean;
  groups: number[];
  /** The carts by model, for the models that have a size in Settings. A model with no size is not counted. */
  counts: CartCount[];
  /** The breaks no one can remove: where the type or the stack column changes. */
  forced: number[];
}

export function cartsOf(doc: Doc, index: number): CartsOf {
  const source = doc.result.report.sources[index];
  const rows = cartRows(source?.cabinets ?? []);
  const forced = forcedBreaks(rows);
  const stored = doc.carts[index];
  const manual = stored !== undefined;
  const breaks = manual ? normaliseBreaks(stored, forced, rows.length) : autoBreaks(rows, (type) => sizeFor(doc.cartSizes, type), source?.mounting ?? null);
  return { breaks, manual, groups: groupsOf(breaks, rows.length), counts: cartCounts(rows, breaks, doc.cartSizes), forced };
}

/** Add or remove the break before row `row` of an array. The array becomes hand cut. A read-only file cannot change. */
export function withCartBreak(doc: Doc, index: number, row: number): Doc {
  const rows = doc.result.report.sources[index]?.cabinets.length ?? 0;
  if (doc.locked || row < 1 || row >= rows) return doc;
  const c = cartsOf(doc, index);
  return { ...doc, carts: { ...doc.carts, [index]: toggleBreak(c.breaks, row, c.forced, rows) } };
}

/** Put an array back to automatic carts. */
export function withCartReset(doc: Doc, index: number): Doc {
  if (doc.locked || doc.carts[index] === undefined) return doc;
  return { ...doc, carts: Object.fromEntries(Object.entries(doc.carts).filter(([i]) => Number(i) !== index)) };
}

/** Replace the table of cart sizes. A read-only file cannot change. */
export function withCartSizes(doc: Doc, sizes: CartSize[]): Doc {
  return doc.locked ? doc : { ...doc, cartSizes: sizes };
}

/** The value written for a plot symbol. */
export function symbolValueOf(doc: Doc, shape: Shape): string {
  return symbolValue(doc.symbolValues, shape);
}

/** Set the value written for one plot symbol. A blank value goes back to the usual one. A read-only file cannot change. */
export function withSymbolValue(doc: Doc, shape: Shape, text: string): Doc {
  if (doc.locked) return doc;
  const value = cleanSymbolValue(text).trim() || defaultSymbolValues()[shape];
  return { ...doc, symbolValues: { ...doc.symbolValues, [shape]: value } };
}

/** Put the values of all four plot symbols back to the usual ones. A read-only file cannot change. */
export function withSymbolValuesReset(doc: Doc): Doc {
  return doc.locked || sameSymbolValues(doc.symbolValues, defaultSymbolValues()) ? doc : { ...doc, symbolValues: defaultSymbolValues() };
}

/** The cable patch of an array, one row for each enclosure. */
export function patchOf(doc: Doc, index: number): PatchRow[] {
  return fitPatch(doc.patches[index], doc.result.report.sources[index]?.cabinets.length ?? 0);
}

/** Set the feeder, the way, the Amp IP or the output of one enclosure row, as typed: a space at the end stays until the file is saved, and the text is cut to the limit of its field. A read-only file cannot change, so it comes back as it was. */
export function withPatch(doc: Doc, index: number, row: number, field: PatchField, value: string): Doc {
  const rows = doc.result.report.sources[index]?.cabinets.length ?? 0;
  if (doc.locked || row < 0 || row >= rows) return doc;
  const next = fitPatch(doc.patches[index], rows);
  next[row] = { ...(next[row] as PatchRow), [field]: typedPatchField(field, value) };
  return { ...doc, patches: { ...doc.patches, [index]: next } };
}

/** The additional weight typed for one pickup side of an array, as text. Blank when none. */
export function extraOf(doc: Doc, index: number, side: PickupSide): string {
  return doc.extras[index]?.[side] ?? '';
}

/** Type the additional weight of one pickup side. A read-only file cannot change it, as with a note. */
export function withExtra(doc: Doc, index: number, side: PickupSide, text: string): Doc {
  if (doc.locked) return doc;
  const now = { ...(doc.extras[index] ?? EMPTY_EXTRA), [side]: text };
  const rest = Object.fromEntries(Object.entries(doc.extras).filter(([i]) => Number(i) !== index));
  const empty = now.front.trim() === '' && now.rear.trim() === '';
  return { ...doc, extras: empty ? rest : { ...rest, [index]: now } };
}

/** Type the build level offset of one array. A read-only file cannot change it. */
export function withOffset(doc: Doc, index: number, text: string): Doc {
  return doc.locked ? doc : { ...doc, offsets: { ...doc.offsets, [index]: text } };
}

/** The pickup to max depth typed for an array, as text. Blank when none. */
export function depthOf(doc: Doc, index: number): string {
  return doc.depths[index] ?? '';
}

/** Type the pickup to max depth of an array. A read-only file cannot change it, as with a note. Blank removes it. */
export function withDepth(doc: Doc, index: number, text: string): Doc {
  if (doc.locked) return doc;
  const rest = Object.fromEntries(Object.entries(doc.depths).filter(([i]) => Number(i) !== index));
  return { ...doc, depths: text.trim() === '' ? rest : { ...rest, [index]: text } };
}

/** The plot symbol of one pickup side of an array. It sets the rating the plot and the summary print, so a read-only file always shows the saved one. */
export function markerOf(doc: Doc, index: number, side: PickupSide): Marker {
  return doc.markers[index]?.[side] ?? defaultPair()[side];
}

/** Choose the plot symbol of one pickup side. A read-only file cannot change it: the symbol sets the rating flag, so it is content, not a print choice. */
export function withMarker(doc: Doc, index: number, side: PickupSide, marker: Marker): Doc {
  if (doc.locked) return doc;
  return { ...doc, markers: { ...doc.markers, [index]: { ...(doc.markers[index] ?? defaultPair()), [side]: marker } }, markerOverride: null };
}

/** Replace the list of cable picks. A read-only file cannot change. */
export function withCablePicks(doc: Doc, picks: CablePick[]): Doc {
  return doc.locked ? doc : { ...doc, cablePicks: picks };
}

/** Replace the list of custom points. A read-only file cannot change. */
export function withCustomPoints(doc: Doc, points: CustomPoint[]): Doc {
  return doc.locked ? doc : { ...doc, customPoints: points };
}

/** Replace the list of cable bridges. A read-only file cannot change. */
export function withCableBridges(doc: Doc, bridges: CableBridge[]): Doc {
  return doc.locked ? doc : { ...doc, cableBridges: bridges };
}

/** Import a venue, or remove it with null. Replacing one starts with every layer on. A read-only file cannot change. */
export function withUnderlay(doc: Doc, underlay: Underlay | null): Doc {
  return doc.locked ? doc : { ...doc, underlay };
}

/** Show or hide one layer of the venue. A read-only file cannot change. */
export function withLayerHidden(doc: Doc, name: string, hidden: boolean): Doc {
  if (doc.locked || !doc.underlay) return doc;
  return { ...doc, underlay: { ...doc.underlay, layers: doc.underlay.layers.map((l) => (l.name === name ? { ...l, hidden } : l)) } };
}

/** Positions in the report of the deleted arrays, in order. */
export function deletedList(doc: Doc): number[] {
  return Object.entries(doc.deleted)
    .filter(([, gone]) => gone)
    .map(([i]) => Number(i))
    .sort((a, b) => a - b);
}

/** True when the array at this position was deleted. */
export function isDeleted(doc: Doc, index: number): boolean {
  return doc.deleted[index] === true;
}

/**
 * A weight is typed once for a pair of mirror images, on the array shown. Deleting an array breaks a pair, so a weight can be typed on
 * the other array, and restoring the first makes the pair again. This moves such a weight to the array shown (the same step as the
 * upgrade of an older file), and says what it moved or dropped. The document is the same one when nothing moved.
 */
export function settleDocWeights(doc: Doc): { doc: Doc; notice: string } {
  const sources = doc.result.report.sources;
  const held = sources.map((_, i) => ({ front: doc.extras[i]?.front ?? '', rear: doc.extras[i]?.rear ?? '' }));
  const settled = settleMirrorWeights(sources, findMirrors(sources, new Set(deletedList(doc))), held);
  if (settled.moved.length === 0 && settled.dropped.length === 0) return { doc, notice: '' };
  const extras: Record<number, ExtraText> = {};
  settled.weights.forEach((w, i) => {
    if (w.front !== '' || w.rear !== '') extras[i] = { ...EMPTY_EXTRA, ...w };
  });
  return { doc: { ...doc, extras }, notice: [movedWeightsText(settled.moved), droppedWeightsText(settled.dropped)].filter(Boolean).join(' ') };
}

/** Delete or restore an array. A read-only file cannot change, so it comes back as it was. A restored array settles the weights of its mirror pair. */
export function withDeleted(doc: Doc, index: number, gone: boolean): Doc {
  if (doc.locked) return doc;
  const next = { ...doc, deleted: { ...doc.deleted, [index]: gone } };
  return gone ? next : settleDocWeights(next).doc;
}

/**
 * Type the revision. The first revision typed on a file with no revision date stamps today's date as the revision date, and the date
 * is never changed after that: only Create new revision sets a new one. A read-only file cannot change.
 */
export function withRevision(doc: Doc, revision: string, today: string): Doc {
  if (doc.locked) return doc;
  return { ...doc, revision, revisionDate: doc.revisionDate === '' && revision.trim() !== '' ? today : doc.revisionDate };
}

/** An Issued sheet saved with no revision date gets today's, once, so the file and its outputs carry a date. Any other document is the same one. */
export function withIssuedDate(doc: Doc, today: string): Doc {
  return isIssuedStatus(doc.status) && doc.revisionDate === '' ? { ...doc, revisionDate: today } : doc;
}

/** Set the card title of an array. Blank goes back to the name in the report. */
export function withTitle(doc: Doc, index: number, title: string): Doc {
  return doc.locked ? doc : { ...doc, titles: { ...doc.titles, [index]: title } };
}

/** Set the note of an array. */
export function withNote(doc: Doc, index: number, note: string): Doc {
  return doc.locked ? doc : { ...doc, notes: { ...doc.notes, [index]: note } };
}

/** What an array is called on the sheet: the title typed for it, else the name in the report. */
export function displayName(doc: Doc, index: number): string {
  const typed = doc.titles[index]?.trim();
  return typed ? typed : (doc.result.report.sources[index]?.name ?? '');
}

/**
 * The document after Update from PDF. Everything the person typed stays with the array of the same name: build level offset,
 * print choice, title and note. Arrays that were deleted come back if the new PDF has them, with the new PDF's data.
 */
export function updatedDoc(doc: Doc, fresh: ParseResult, sourceName: string): Doc {
  return settleDocWeights(carriedDoc(doc, fresh, sourceName)).doc;
}

/** The document after Update from PDF, before the weights of mirror pairs are settled: the report may order the arrays differently. */
export function carriedDoc(doc: Doc, fresh: ParseResult, sourceName: string): Doc {
  const map = matchByName(doc.result.report, fresh.report);
  const carry = <T>(from: Record<number, T>, keep: (v: T) => boolean): Record<number, T> => {
    const out: Record<number, T> = {};
    for (const [i, v] of Object.entries(from)) {
      const j = map.get(Number(i));
      if (j !== undefined && keep(v)) out[j] = v;
    }
    return out;
  };
  return {
    ...doc,
    result: fresh,
    sourceName,
    job: { ...doc.job, engineer: engineerFor(doc.job.engineer, fresh) },
    offsets: carry(doc.offsets, () => true),
    titles: carry(doc.titles, () => true),
    notes: carry(doc.notes, () => true),
    noPrint: carry(doc.noPrint, (skip) => skip),
    noPlot: carry(doc.noPlot, (skip) => skip),
    plotOverride: null,
    plotPrintOverride: null,
    deleted: {},
    printOverride: null,
    markers: trackMarkers(doc.result.report, fresh.report, doc.markers).kept,
    markerOverride: null,
    extras: trackExtras(doc.result.report, fresh.report, doc.extras).kept,
    depths: carry(doc.depths, (t) => t.trim() !== ''),
    patches: trackPatches(doc.result.report, fresh.report, doc.patches).kept,
    motors: trackMotors(doc.result.report, fresh.report, doc.motors).kept,
    carts: trackCarts(doc.result.report, fresh.report, doc.carts).kept,
    cablePicks: trackCablePicks(doc.result.report, fresh.report, doc.cablePicks, doc.job.prefixCp).kept,
  };
}

/**
 * The problems found reading the PDF, without the checks that concern only deleted arrays. An error always stays, because it
 * means the report cannot be relied on. A check stays if any array of that name is still there, or it names no array.
 * A negative load is left out when the array's card already carries a warning from Soundvision. A missing Angle column is left
 * out when the app would no longer raise it, because a file saved by an earlier copy keeps the checks found then.
 */
export function visibleProblems(doc: Doc): Problem[] {
  const names = doc.result.report.sources.map((s, i) => ({ source: s, gone: isDeleted(doc, i) }));
  return doc.result.problems.filter((p) => {
    if (p.level !== 'check' || !p.source) return true;
    const same = names.filter((n) => n.source.name === p.source);
    if (same.length === 0) return true;
    const warned = (s: (typeof same)[number]['source']) => s.warnings.length > 0 || !((s.weights.frontMotorLoad ?? 0) < 0 || (s.weights.rearMotorLoad ?? 0) < 0);
    if (isNegativeLoad(p.message) && same.every((n) => warned(n.source))) return false;
    if (p.message === missingColumn('Angle') && !same.some((n) => needsAngleColumn(n.source))) return false;
    return same.some((n) => !n.gone);
  });
}

/** The arrays of the report that have not been deleted, as positions in the report. */
export function liveIndexes(doc: Doc): number[] {
  return doc.result.report.sources.flatMap((_, i) => (isDeleted(doc, i) ? [] : [i]));
}

/** True when the array at this position is chosen for printing. */
export function isPrinted(doc: Doc, index: number): boolean {
  return !(doc.printOverride ?? doc.noPrint)[index];
}

/** Choose, or unchoose, an array for printing. A read-only file keeps the choice for this session only. */
export function withPrinted(doc: Doc, index: number, printed: boolean): Doc {
  if (doc.locked) return { ...doc, printOverride: { ...(doc.printOverride ?? doc.noPrint), [index]: !printed } };
  return { ...doc, noPrint: { ...doc.noPrint, [index]: !printed }, printOverride: null };
}

/** True when the array at this position is on the rigging plot. Every array is until the person leaves it off. */
export function isOnPlot(doc: Doc, index: number): boolean {
  return !(doc.plotOverride ?? doc.noPlot)[index];
}

/** Put an array on the rigging plot, or take it off. A read-only file keeps the choice for this session only. */
export function withOnPlot(doc: Doc, index: number, on: boolean): Doc {
  if (doc.locked) return { ...doc, plotOverride: { ...(doc.plotOverride ?? doc.noPlot), [index]: !on } };
  return { ...doc, noPlot: { ...doc.noPlot, [index]: !on }, plotOverride: null };
}

/** True when the person has Print rigging plot ticked. The sheet model adds that some array must be on the plot. */
export function plotPrintChosen(doc: Doc): boolean {
  return !(doc.plotPrintOverride ?? doc.plotPrintOff);
}

/** Turn Print rigging plot on or off. A read-only file keeps the choice for this session only. */
export function withPlotPrinted(doc: Doc, printed: boolean): Doc {
  if (doc.locked) return { ...doc, plotPrintOverride: !printed };
  return { ...doc, plotPrintOff: !printed, plotPrintOverride: null };
}

/** What the rigging plot shows now: the saved choice, or this session's choice on a read-only file. */
export function plotShown(doc: Doc): PlotShow {
  return doc.plotShowOverride ?? doc.plotShow;
}

/** Show or hide the Position dots and the array outlines. A read-only file keeps the choice for this session only. */
export function withPlotShow(doc: Doc, patch: Partial<PlotShow>): Doc {
  const next = { ...plotShown(doc), ...patch };
  if (doc.locked) return { ...doc, plotShowOverride: next };
  return { ...doc, plotShow: next, plotShowOverride: null };
}

/** True when the document has never been saved, or has changed since it was. */
export function isDirty(doc: Doc): boolean {
  return doc.savedKey !== editKey(doc);
}

/** True when an Issued sheet would leave the app from a file that is not saved as it stands. A Draft is never held back. */
export function issuedUnsaved(doc: Doc): boolean {
  return isIssuedStatus(doc.status) && isDirty(doc);
}
