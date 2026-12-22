// What the rigging plot draws for a document: the arrays chosen for printing and their numbered pickups.

import { parseDepthM } from '../engine/depth';
import { SHAPES, symbolValue, type PickupSide, type SymbolValues } from '../engine/markers';
import { numberPickups, plotArrays } from '../engine/plot';
import { prefixesOf } from '../engine/prefixes';
import { depthOf, markerOf, plotShown, type Doc } from '../files/doc';
import { choicesFrom, extraFromFor, extraKgFor, ratingOfFor, type SheetModel } from '../ui/sheet-model';
import { addKg } from '../engine/extra-weight';
import { arrayWeights, mirrorWeightNotes, type PointLabel } from '../engine/sheet';
import { identity, revisionText, statusText } from './panel-header';
import { riggingSubtitle } from './pdf-layout';
import { placedLayers } from '../engine/underlay';
import { parseCoord, pointTableRows } from '../engine/extra-points';
import { NOT_STATED } from '../ui/format';
import type { PlotInput } from './plot-layout';
import { originShift, shiftY, xAxisOf } from '../engine/x-axis';
import { approvalOf } from '../files/approval';
import { statusLineOf } from './small-print';
import { cloudUrlOf } from '../files/cloud-url';
import { qrMatrix } from './qr';
import { extraPoints, type ExtraPoint } from '../engine/extra-points';
import { cableBridges, placedBridges } from '../engine/cable-bridges';

type PlotContent = Omit<PlotInput, 'footer'>;

/** What the printout draws: the plot, unless Print rigging plot is off or no array is on it. The screen preview and the DXF use plotContent. */
export function plotForPrint(doc: Doc, model: SheetModel): PlotContent | null {
  return model.printsPlot ? plotContent(doc, model) : null;
}

/**
 * The rigging point number (PA1, PA2 ...) of each pickup on the plot, for the rigging summary: the same arrays and the same
 * numbering as plotContent, so the two always agree. A pickup of an array that is not on the plot has no number (blank).
 */
export function pointLabelOf(model: SheetModel, prefix?: string): PointLabel {
  const { drawn } = plotArrays(model.sources, model.plottedSources);
  const labels = new Map(numberPickups(drawn, undefined, undefined, prefix).map((p) => [`${p.arrayIndex}:${p.which}`, p.label]));
  return (arrayIndex, side) => labels.get(`${arrayIndex}:${side}`) ?? '';
}

/**
 * The cable picks and custom points of the document, placed against the same numbered pickups as the plot, for the plot and for
 * the rigging summary. A cable pick whose array is not on the plot is not placed.
 */
export function extraPointsOf(doc: Doc, model: SheetModel): ExtraPoint[] {
  if (doc.cablePicks.length === 0 && doc.customPoints.length === 0) return [];
  const { drawn } = plotArrays(model.sources, model.plottedSources, (i) => parseDepthM(depthOf(doc, i)));
  return extraPoints(doc.cablePicks, doc.customPoints, numberPickups(drawn, undefined, undefined, doc.job.prefixPa), model.sources, prefixesOf(doc.job));
}

/**
 * The rows of the rigging summary's table of cable picks and custom points, with the labels the arrays and the cable bridges use so
 * that a repeated label is flagged. The screen, the print view and the PDF use these rows.
 */
export function pointRowsOf(doc: Doc, model: SheetModel): string[][] {
  const extras = extraPointsOf(doc, model);
  if (extras.length === 0) return [];
  const { drawn } = plotArrays(model.sources, model.plottedSources);
  const others = [...numberPickups(drawn, undefined, undefined, doc.job.prefixPa).map((p) => p.label), ...cableBridges(doc.cableBridges, doc.job.prefixCb).flatMap((b) => b.pickups.map((p) => p.label))];
  // Y as printed, from the added axis when it is the origin.
  const shift = originShift(xAxisOf(doc.job));
  const shown = shift === 0 ? extras : extras.map((e) => (e.at ? { ...e, at: { ...e.at, y: shiftY(e.at.y, shift) } } : e));
  return pointTableRows(shown, doc.symbolValues, NOT_STATED, others);
}

/** Null when no array on the plot can be drawn, in which case there is nothing to show. */
export function plotContent(doc: Doc, model: SheetModel): PlotContent | null {
  const { drawn, notDrawn } = plotArrays(model.sources, model.plottedSources, (i) => parseDepthM(depthOf(doc, i)));
  if (drawn.length === 0) return null;
  // A mirror image that a card stands for has no choice of its own: it takes its pickup's symbol from that card.
  const from = choicesFrom(model);
  const symbolOf = (arrayIndex: number, side: PickupSide) => {
    const at = from(arrayIndex, side);
    return markerOf(doc, at.index, at.side);
  };
  // An additional weight typed for a pickup is added to its motor load, and the array's total weight is its stated array weight plus what was typed, in whole hundredths.
  const extraOf = extraKgFor(doc, model);
  // A pickup is flagged when the report's own total array weight is over the rating of its symbol, before anything typed is added.
  const ratingOf = ratingOfFor(doc, model);
  const points = numberPickups(drawn, undefined, symbolOf, doc.job.prefixPa).map((p) => {
    const extra = extraOf(p.arrayIndex, p.which);
    const r = ratingOf(p.arrayIndex, p.which);
    const rated = r === null ? p : { ...p, ...(r.over ? { over: true } : {}), rating: { text: r.symbol, kg: r.ratingKg, arrayKg: r.arrayKg, isDefault: r.isDefault } };
    return extra === null ? rated : { ...rated, load: addKg(p.load, extra), typed: true };
  });
  const arrays = drawn.map((a) => {
    const weights = arrayWeights(a.totalWeight, a.pickups.map((p) => extraOf(a.index, p.which)));
    return !weights.typed || weights.total === null ? a : { ...a, totalWeight: weights.total, typedTotal: true };
  });
  const extraFrom = extraFromFor(model);
  const mirrorWeights = mirrorWeightNotes(arrays.map((a) => ({ source: a.name, extraFrom: a.pickups.some((p) => extraOf(a.index, p.which) !== null) ? extraFrom(a.index) : null })));
  const extras = extraPoints(doc.cablePicks, doc.customPoints, points, model.sources, prefixesOf(doc.job));
  const bridges = cableBridges(doc.cableBridges, doc.job.prefixCb);
  // Anything typed in the app, or worked out from what was typed, ends in a star on the page, so the page says so.
  const typedValues = drawn.some((a) => a.pickups.some((p) => extraOf(a.index, p.which) !== null)) || extras.some((e) => e.at !== null) || placedBridges(bridges).length > 0;
  return {
    arrays,
    points,
    extras,
    bridges,
    typedValues,
    mirrorWeights,
    notDrawn,
    origin: doc.job.origin,
    sideLabels: doc.job.sideLabels,
    showCl: doc.job.showCl,
    xAxis: xAxisOf(doc.job),
    gridM: doc.job.gridM,
    showPosition: plotShown(doc).position,
    showOutlines: plotShown(doc).outlines,
    symbolValues: Object.fromEntries(SHAPES.map((shape) => [shape, symbolValue(doc.symbolValues, shape)])) as SymbolValues,
    venue: placedLayers(doc.underlay),
    venueMoveY: parseCoord(doc.underlay?.offsetY ?? '') ?? 0,
    ...(doc.underlay ? { venueLayers: { on: placedLayers(doc.underlay).map((l) => l.name), total: doc.underlay.layers.length } } : {}),
    subtitle: riggingSubtitle(doc.job),
    details: plotDetails(doc),
    approval: approvalOf(doc),
    logo: doc.job.logo,
    ...cloudOf(doc),
    status: statusText(identity(doc)),
    draft: doc.status === 'draft',
    ...statusLineFor(doc),
  };
}

/** The printed line for an Issued sheet, or nothing for any other status. */
function statusLineFor(doc: Doc): Pick<PlotInput, 'statusLine'> {
  const line = statusLineOf(doc);
  return line ? { statusLine: line } : {};
}

function cloudOf(doc: Doc): Pick<PlotInput, 'cloud'> {
  const url = cloudUrlOf(doc.job);
  return url ? { cloud: { url, qr: qrMatrix(url) } } : {};
}

/** Company, system engineer and revision as the plot prints them. */
function plotDetails(doc: Doc): string {
  const company = doc.job.company.trim();
  const engineer = doc.job.engineer.trim();
  const revision = revisionText(identity(doc));
  return [company && `Company: ${company}`, engineer && `System engineer: ${engineer}`, revision && `Revision: ${revision}`].filter(Boolean).join(' · ');
}
