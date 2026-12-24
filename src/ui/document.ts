// Helpers the interface uses on top of the document model in src/files/doc.ts.

import { parseOffset } from '../engine/sheet';
import type { Doc } from '../files/doc';
import { fileTitle as fileTitleOf } from '../files/file-name';

export {
  cartsOf,
  deletedList,
  displayName,
  editKey,
  EMPTY_JOB,
  extraOf,
  isDeleted,
  isDirty,
  issuedUnsaved,
  isLocked,
  isOnPlot,
  isPrinted,
  liveIndexes,
  markerOf,
  engineerFor,
  newDoc,
  patchOf,
  plotPrintChosen,
  plotShown,
  withOnPlot,
  withPatch,
  withPlotPrinted,
  withPlotShow,
  withCablePicks,
  withCableBridges,
  withCustomPoints,
  STATUS_LABELS,
  STATUSES,
  updatedDoc,
  carriedDoc,
  settleDocWeights,
  visibleProblems,
  withCartBreak,
  withCartReset,
  withCartSizes,
  withDeleted,
  withExtra,
  withDepth,
  depthOf,
  withLayerHidden,
  withUnderlay,
  withMarker,
  withNote,
  withOffset,
  withPrinted,
  withSymbolValue,
  withSymbolValuesReset,
  withTitle,
  withRevision,
  withIssuedDate,
} from '../files/doc';
export type { Doc, Job, PlotShow, Status } from '../files/doc';

export interface EffectiveOffset {
  /** The offset to use, or null when what was typed is not a number. */
  value: number | null;
  /** Set when the text typed for the array is the one that is wrong, for the error message. */
  badField: 'array' | null;
}

/**
 * The build level offset for one array: its own if typed, else its mirror's (the mirror is what is shown on the sheet when the pair
 * is collapsed), else none, which is 0. A text that cannot be read is no offset at all: the value is null, and the heights are hidden.
 */
export function effectiveOffset(doc: Doc, index: number, mirrorIndex?: number): EffectiveOffset {
  const typed = (i: number | undefined) => (i === undefined ? '' : (doc.offsets[i] ?? ''));
  const own = typed(index).trim() !== '' ? typed(index) : typed(mirrorIndex);
  const value = parseOffset(own);
  return { value, badField: value === null ? 'array' : null };
}

/** The name a saved file is suggested with: show date, show name and venue. */
export function fileTitle(doc: Doc): string {
  return fileTitleOf(doc.job, showTitle(doc));
}

export function showTitle(doc: Doc): string {
  return doc.job.show.trim() || doc.result.report.document.fileName || doc.sourceName;
}
