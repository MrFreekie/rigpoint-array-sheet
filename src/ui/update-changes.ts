// What Update from PDF would do to a file, listed for the person to read before they agree, and the update itself. The list holds the
// differences in the report, what the person typed that cannot follow, the exact mirror pairs the update splits or forms, and the
// auto cable picks that move. An array that went and an array that came with the same enclosures can be treated as one, which the
// person chooses for each pair: the typed items then follow it by a rename, before anything is matched by name.

import { originShift, shiftY, xAxisOf } from '../engine/x-axis';
import { compareReports, matchByName, type Change } from '../engine/compare';
import { cablePickChanges } from '../engine/extra-points';
import { trackExtras } from '../engine/extra-weight';
import { symbolValue, trackMarkers } from '../engine/markers';
import { trackMotors } from '../engine/motor-patch';
import { trackPatches, patchUsed } from '../engine/patch';
import { trackCarts } from '../engine/carts';
import { withBridgeChanges } from '../engine/cable-bridges';
import { findMirrors } from '../engine/symmetry';
import { pickupWord, type ParseResult, type Report } from '../engine/types';
import { carriedDoc, deletedList, displayName, engineerFor, extraOf, patchOf, settleDocWeights, type Doc } from './document';
import { extraPointsOf } from '../print/plot-input';
import { sheetModel } from './sheet-model';

/** An array that is gone from the new PDF and one that came with the same enclosures, which the person may say are the same array renamed. */
export interface RenamePair {
  /** Position in the saved report of the array that went. */
  from: number;
  /** Position in the new report of the array that came. */
  to: number;
  fromName: string;
  toName: string;
}

const typesOf = (s: Report['sources'][number]): string => s.cabinets.map((c) => c.type).join('|');

/**
 * The pairs offered: each array of the file with no array of its name in the new PDF, taken in order with an array of the new PDF
 * that no saved array matches and that holds the same enclosure models in the same count. An array the file deleted is not offered.
 */
export function offeredRenames(doc: Doc, fresh: ParseResult): RenamePair[] {
  const saved = doc.result.report;
  const map = matchByName(saved, fresh.report);
  const gone = new Set(deletedList(doc));
  const taken = new Set(map.values());
  const spare = fresh.report.sources.flatMap((s, to) => (taken.has(to) || s.cabinets.length === 0 ? [] : [to]));
  const pairs: RenamePair[] = [];
  saved.sources.forEach((s, from) => {
    if (map.has(from) || gone.has(from) || s.cabinets.length === 0) return;
    const at = spare.findIndex((to) => typesOf(fresh.report.sources[to] as Report['sources'][number]) === typesOf(s));
    if (at === -1) return;
    const [to] = spare.splice(at, 1) as [number];
    pairs.push({ from, to, fromName: s.name, toName: (fresh.report.sources[to] as Report['sources'][number]).name });
  });
  return pairs;
}

/** The document with the arrays of the chosen pairs named as the new PDF names them, so that everything that follows an array by its name follows it. */
function renamed(doc: Doc, chosen: readonly RenamePair[]): Doc {
  if (chosen.length === 0) return doc;
  const names = new Map(chosen.map((p) => [p.from, p.toName]));
  const sources = doc.result.report.sources.map((s, i) => (names.has(i) ? { ...s, name: names.get(i) as string } : s));
  return { ...doc, result: { ...doc.result, report: { ...doc.result.report, sources } } };
}

/** The word for the second pickup of an array: rear, or right or pullback when the report names it so. */
function rearWord(doc: Doc, i: number): string {
  const p = doc.result.report.sources[i]?.pickups.find((q) => q.which === 'rear');
  return pickupWord(p ?? { which: 'rear' });
}

/** What the person typed for an array, as short phrases, for the list of what an update would lose. */
function typedItemsOf(doc: Doc, i: number): string[] {
  const title = doc.titles[i]?.trim() ?? '';
  const note = doc.notes[i]?.trim() ?? '';
  const offset = doc.offsets[i]?.trim() ?? '';
  const extra = extraOf(doc, i, 'front').trim();
  const extraRear = extraOf(doc, i, 'rear').trim();
  const weight = [extra === '' ? '' : `front ${extra} kg`, extraRear === '' ? '' : `${rearWord(doc, i)} ${extraRear} kg`].filter(Boolean).join(', ');
  const marker = doc.markers[i];
  const depth = doc.depths[i]?.trim() ?? '';
  return [
    title === '' ? '' : `title "${title}"`,
    note === '' ? '' : 'note',
    offset === '' ? '' : `build level offset ${offset} m`,
    weight === '' ? '' : `additional weight (${weight})`,
    patchUsed(patchOf(doc, i)) ? 'cable patch (feeder, way, Amp IP and output)' : '',
    marker === undefined ? '' : 'plot symbols',
    depth === '' ? '' : `pickup depth ${depth} m`,
    doc.carts[i] === undefined ? '' : 'carts set by hand',
  ].filter(Boolean);
}

/** Each array that is not in the new PDF and has typed items, with what is lost with it. The person otherwise finds out when it is too late. */
function lostItems(doc: Doc, fresh: Report): Change[] {
  const map = matchByName(doc.result.report, fresh);
  const gone = new Set(deletedList(doc));
  return doc.result.report.sources.flatMap((s, i) => {
    if (map.has(i) || gone.has(i)) return [];
    const items = typedItemsOf(doc, i);
    if (items.length === 0) return [];
    const title = doc.titles[i]?.trim();
    return [
      {
        kind: 'changed' as const,
        array: s.name,
        ...(title && title !== s.name ? { shownAs: title } : {}),
        what: 'Typed items',
        saved: items.join(', '),
        now: 'lost, because the new PDF has no array of this name',
      },
    ];
  });
}

/** The exact mirror pairs of a report as names, the array shown first. A deleted array is still in its pair: restoring it forms nothing new. */
function pairNames(sources: Report['sources']): [string, string][] {
  return [...findMirrors(sources, new Set())].map(([a, b]) => [(sources[a] as Report['sources'][number]).name, (sources[b] as Report['sources'][number]).name]);
}

/** The pairs the update splits and the pairs it forms, and what becomes of a weight typed for a pair. */
function mirrorChanges(doc: Doc, fresh: ParseResult): Change[] {
  const out: Change[] = [];
  const before = pairNames(doc.result.report.sources);
  const after = pairNames(fresh.report.sources);
  const key = ([a, b]: [string, string]) => `${a}\n${b}`;
  const nowKeys = new Set(after.map(key));
  const beforeKeys = new Set(before.map(key));
  const names = new Set(fresh.report.sources.map((s) => s.name));
  const index = new Map(doc.result.report.sources.map((s, i) => [s.name, i]));
  for (const pair of before) {
    if (nowKeys.has(key(pair)) || !names.has(pair[0]) || !names.has(pair[1])) continue;
    const at = index.get(pair[0]);
    const weight = at === undefined ? '' : [extraOf(doc, at, 'front').trim() === '' ? '' : `front ${extraOf(doc, at, 'front').trim()} kg`, extraOf(doc, at, 'rear').trim() === '' ? '' : `${rearWord(doc, at)} ${extraOf(doc, at, 'rear').trim()} kg`].filter(Boolean).join(', ');
    out.push({
      kind: 'changed',
      array: pair[0],
      what: 'Exact mirror pair',
      saved: `one card with ${pair[1]}`,
      now: `no longer a pair in the new PDF, so each gets its own card${weight === '' ? '' : `. The additional weight typed for the pair (${weight}) stays with ${pair[0]} only, and ${pair[1]} has none`}`,
    });
  }
  for (const pair of after) {
    if (beforeKeys.has(key(pair))) continue;
    out.push({ kind: 'changed', array: pair[0], what: 'Exact mirror pair', saved: 'its own card', now: `a pair with ${pair[1]} in the new PDF, so one card shows both` });
  }
  return out;
}

/** The additional weights an update moves or drops when it forms a pair, in the words the update itself will give. */
function weightChanges(doc: Doc, fresh: ParseResult, sourceName: string): Change[] {
  const notice = settleDocWeights(carriedDoc(doc, fresh, sourceName)).notice;
  return notice === '' ? [] : [{ kind: 'changed', array: null, what: 'Additional weights on mirror images', saved: null, now: notice }];
}

const gap = (a: { x: number; y: number }, b: { x: number; y: number }): string => {
  const parts = [
    Math.abs(b.x - a.x) < 0.005 ? '' : `X ${b.x - a.x < 0 ? '-' : '+'}${Math.abs(b.x - a.x).toFixed(2)} m`,
    Math.abs(b.y - a.y) < 0.005 ? '' : `Y ${b.y - a.y < 0 ? '-' : '+'}${Math.abs(b.y - a.y).toFixed(2)} m`,
  ];
  return parts.filter(Boolean).join(', ');
};

/** The auto cable picks that stand somewhere else once the update is made, each with where it was and where it will be. */
function pickMoves(doc: Doc, fresh: ParseResult, sourceName: string): Change[] {
  if (doc.cablePicks.length === 0) return [];
  const was = extraPointsOf(doc, sheetModel(doc, false));
  const next = settleDocWeights(carriedDoc(doc, fresh, sourceName)).doc;
  const now = extraPointsOf(next, sheetModel(next, false));
  const out: Change[] = [];
  const shift = originShift(xAxisOf(doc.job));
  for (const p of was) {
    const q = now.find((e) => e.kind === 'cable' && e.label === p.label);
    if (p.kind !== 'cable' || !p.at || !q?.at) continue;
    const difference = gap(p.at, q.at);
    if (difference === '') continue;
    out.push({ kind: 'changed', array: null, what: `Auto cable pick ${p.label} position`, saved: `${p.at.x}, ${shiftY(p.at.y, shift)}`, now: `${q.at.x}, ${shiftY(q.at.y, shift)}`, difference });
  }
  return out;
}

/**
 * Everything the update would change, for the person to read: the differences in the report, what the person typed that cannot
 * follow, the mirror pairs it splits or forms, and the auto cable picks that move. `chosen` are the pairs the person said are the
 * same array under a new name, so their typed items follow and are not listed as lost.
 */
export function updateChanges(doc: Doc, fresh: ParseResult, sourceName: string, chosen: readonly RenamePair[] = []): Change[] {
  const d = renamed(doc, chosen);
  const reportChanges = compareReports(
    d.result.report,
    fresh.report,
    new Set(deletedList(d)),
    d.titles,
    trackMarkers(d.result.report, fresh.report, d.markers).reset.map((r) => ({ array: r.array, side: r.side, value: symbolValue(d.symbolValues, r.shape), fallback: symbolValue(d.symbolValues, 'one') })),
    trackPatches(d.result.report, fresh.report, d.patches).reset,
    trackCarts(d.result.report, fresh.report, d.carts).reset,
    trackExtras(d.result.report, fresh.report, d.extras).reset,
  ).concat(cablePickChanges(d.result.report, fresh.report, d.cablePicks, d.job.prefixCp));
  const engineer = engineerFor(d.job.engineer, fresh);
  const filled: Change[] = engineer === d.job.engineer ? [] : [{ kind: 'changed', array: null, what: 'System engineer', saved: 'not typed', now: `${engineer}, from the report author` }];
  if (reportChanges.length === 0) return filled;
  const lostMotors: Change[] = trackMotors(d.result.report, fresh.report, d.motors).reset.map((r) => ({ kind: 'changed', array: r.array || null, what: `Motor patch, ${r.side} pickup`, saved: 'typed', now: 'cleared, because the new PDF has no such pickup for this array' }));
  const extra = [...filled, ...lostMotors, ...lostItems(d, fresh.report), ...mirrorChanges(d, fresh), ...weightChanges(d, fresh, sourceName), ...pickMoves(d, fresh, sourceName)];
  // The cable bridges are kept as typed. They are listed with a difference in the report, and are not one themselves.
  // What the person typed that is lost, the pairs and the picks come first: the dialog lists the first 60 and these must not be among the rest.
  return withBridgeChanges([...extra, ...reportChanges], d.cableBridges);
}

/** The document updated from the new PDF, with the chosen pairs treated as the same array. A read-only file is returned as it is: it must be given a new revision first. */
export function updatedFrom(doc: Doc, fresh: ParseResult, sourceName: string, chosen: readonly RenamePair[] = []): { doc: Doc; notice: string } {
  if (doc.locked) return { doc, notice: '' };
  const settled = settleDocWeights(carriedDoc(renamed(doc, chosen), fresh, sourceName));
  const treated = chosen.map((p) => `${displayName(doc, p.from)} is now ${p.toName}`);
  return { doc: settled.doc, notice: [treated.length === 0 ? '' : `${treated.join('; ')}.`, settled.notice].filter(Boolean).join(' ') };
}
