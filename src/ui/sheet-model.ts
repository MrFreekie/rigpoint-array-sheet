// Which arrays the fly sheet shows and with what offset. The screen cards, the print sheet and the
// image export all use this one model, so they can never disagree.

import { parseExtra } from '../engine/extra-weight';
import type { PickupSide } from '../engine/markers';
import type { PatchRow } from '../engine/patch';
import { flySheetColumn, type FlySheetColumn } from '../engine/sheet';
import { findMirrors, isMirror } from '../engine/symmetry';
import type { ArraySource } from '../engine/types';
import { cartShade } from '../engine/carts';
import { cartsOf, extraOf, patchOf, deletedList, displayName, effectiveOffset, isDeleted, isOnPlot, isPrinted, plotPrintChosen, type Doc, type EffectiveOffset } from './document';

export interface SheetEntry {
  /** Position of the array in the report. */
  index: number;
  column: FlySheetColumn;
  offset: EffectiveOffset;
  /** Set when this card stands for a pair: the mirror image that is not shown separately. */
  coversMirror?: string | undefined;
  /** Position in the report of that mirror image. */
  mirrorIndex?: number | undefined;
  /** True when the person chose this array for printing. */
  print: boolean;
  /** True when the person has this array on the rigging plot. Independent of printing the card. */
  plot: boolean;
  /** Set when this card is the mirror image of another array that is also shown. */
  mirrorOf?: string | undefined;
  /** The name the report gives the array, which can differ from the title shown. */
  reportName: string;
  /** True when the person gave the array a title of their own. */
  renamed: boolean;
  /** What the person wrote for the crew, or blank. */
  note: string;
  /** This array's own cable patch, one row for each enclosure. A card that stands for a mirror pair shows this one only. */
  patch: PatchRow[];
  /** This array's carts: where the breaks are, whether they were cut by hand, and the size of each. A card that stands for a mirror pair shows this array's only. */
  carts: { breaks: number[]; manual: boolean; groups: number[]; forced: number[]; shade: boolean[] };
}

export interface SheetModel {
  entries: SheetEntry[];
  /** Number of mirrored pairs found. */
  mirrorPairs: number;
  /** Mirror images left out of the sheet because their partner stands for them. */
  hidden: { name: string; mirrorOf: string }[];
  /** True when any offset in use is not a number, so heights cannot be shown. */
  badOffsets: boolean;
  /** Arrays chosen for printing, and the mirror images they stand for. Positions in the report. */
  printedSources: Set<number>;
  /** True when only the rigging plot and the rigging summary are printed. The summary still lists the arrays chosen for printing. */
  cardsOff: boolean;
  /** The arrays whose pocket cards the print view and the PDF put on paper: those chosen for printing, none when cardsOff. */
  printedCards: SheetEntry[];
  /** Arrays on the rigging plot, and the mirror images they stand for. Positions in the report. The plot ignores what is chosen for printing. */
  plottedSources: Set<number>;
  /** True when some array is on the rigging plot. Without one there is no plot, and Print rigging plot cannot be ticked. */
  hasPlot: boolean;
  /** True when the rigging plot is printed: some array is on it and Print rigging plot is ticked. */
  printsPlot: boolean;
  /** The arrays of the report at the same positions, each with the title shown in place of its name. Deleted ones are included. */
  sources: ArraySource[];
  /** Positions in the report of the arrays that are not deleted. Every reader of arrays goes through this. */
  live: Set<number>;
  /** The arrays the person deleted, by position, with the name they had. They can be restored. */
  deletedList: { index: number; name: string }[];
}

/**
 * @param cardsOff the person chose to print only the rigging plot and the rigging summary. A session choice, not saved in the file.
 */
export function sheetModel(doc: Doc, showMirrors: boolean, cardsOff = false): SheetModel {
  const report = doc.result.report.sources;
  const sources = report.map((s, i) => ({ ...s, name: displayName(doc, i) }));
  const gone = new Set(deletedList(doc));
  const live = new Set(report.flatMap((_, i) => (gone.has(i) ? [] : [i])));
  // Only the report decides which arrays are mirror images. What the person typed on an array (title, note, ground
  // offset, patch, carts) never splits a pair: the card shows the shown array's own.
  const mirrors = findMirrors(sources, gone);
  const mirrorToShown = new Map([...mirrors].map(([shown, mirror]) => [mirror, shown]));
  const entries: SheetEntry[] = [];
  const hidden: SheetModel['hidden'] = [];

  sources.forEach((s, i) => {
    if (isDeleted(doc, i)) return;
    const mirror = mirrors.get(i);
    const shown = mirrorToShown.get(i);
    if (!showMirrors && shown !== undefined) {
      hidden.push({ name: s.name, mirrorOf: sources[shown]?.name ?? '' });
      return;
    }
    const offset = effectiveOffset(doc, i, mirror ?? shown);
    const column = flySheetColumn(s, offset.value ?? 0);
    if (offset.value === null) {
      column.topHeight = null;
      column.bottomHeight = null;
    }
    entries.push({
      index: i,
      column,
      offset,
      coversMirror: mirror !== undefined && !showMirrors ? sources[mirror]?.name : undefined,
      mirrorIndex: mirror !== undefined && !showMirrors ? mirror : undefined,
      print: isPrinted(doc, i),
      plot: isOnPlot(doc, i),
      mirrorOf: shown !== undefined ? sources[shown]?.name : undefined,
      reportName: report[i]?.name ?? s.name,
      renamed: s.name !== (report[i]?.name ?? s.name),
      note: doc.notes[i] ?? '',
      patch: patchOf(doc, i),
      carts: ((c) => ({ ...c, shade: cartShade(c.breaks, column.rows.length) }))(cartsOf(doc, i)),
    });
  });

  const printedSources = new Set<number>();
  for (const e of entries) {
    if (!e.print) continue;
    printedSources.add(e.index);
    if (e.mirrorIndex !== undefined) printedSources.add(e.mirrorIndex);
  }
  // A mirror image that a card stands for goes on the plot with that card, like its pickup symbols.
  const plottedSources = new Set<number>();
  for (const e of entries) {
    if (!e.plot) continue;
    plottedSources.add(e.index);
    if (e.mirrorIndex !== undefined) plottedSources.add(e.mirrorIndex);
  }
  return {
    entries,
    mirrorPairs: mirrors.size,
    hidden,
    badOffsets: entries.some((e) => e.offset.value === null),
    printedSources,
    cardsOff,
    printedCards: cardsOff ? [] : entries.filter((e) => e.print),
    plottedSources,
    hasPlot: plottedSources.size > 0,
    printsPlot: plottedSources.size > 0 && plotPrintChosen(doc),
    sources,
    live,
    deletedList: [...gone].map((index) => ({ index, name: report[index]?.name ?? '' })),
  };
}

/**
 * Where a pickup takes its typed choices from: its own array and slot, or, for a mirror image that a card stands for, that card.
 * Across the centre line the pickups the report names left and right swap, so the left pickup of the mirror image copies the right
 * pickup of the card.
 */
export function choicesFrom(model: SheetModel): (arrayIndex: number, side: PickupSide) => { index: number; side: PickupSide } {
  const standsFor = new Map<number, { index: number; swap: boolean }>();
  for (const e of model.entries) {
    if (e.mirrorIndex === undefined) continue;
    const a = model.sources[e.index];
    const b = model.sources[e.mirrorIndex];
    const swap = a !== undefined && b !== undefined && a.pickups.some((p) => p.side !== undefined) && isMirror(a, b);
    standsFor.set(e.mirrorIndex, { index: e.index, swap });
  }
  return (arrayIndex, side) => {
    const from = standsFor.get(arrayIndex);
    if (!from) return { index: arrayIndex, side };
    return { index: from.index, side: from.swap ? (side === 'front' ? 'rear' : 'front') : side };
  };
}

/**
 * The name of the array whose typed additional weight an array takes as its own, or null when it has its own. It is the card's
 * array for a mirror image that the card stands for.
 */
export function extraFromFor(model: SheetModel): (arrayIndex: number) => string | null {
  const from = choicesFrom(model);
  return (arrayIndex) => {
    const at = from(arrayIndex, 'front').index;
    return at === arrayIndex ? null : (model.sources[at]?.name ?? null);
  };
}

/**
 * The additional weight in kilograms typed for a pickup, or null for none. A mirror image that a card stands for has none
 * of its own: it takes the weight of that card, as it takes the card's plot symbol.
 */
export function extraKgFor(doc: Doc, model: SheetModel): (arrayIndex: number, side: PickupSide) => number | null {
  const from = choicesFrom(model);
  return (arrayIndex, side) => {
    const at = from(arrayIndex, side);
    return parseExtra(extraOf(doc, at.index, at.side));
  };
}
