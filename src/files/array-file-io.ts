// Turning a document into a saved file and back. Opening is strict: the text is untrusted until
// it has passed the size limit, the format check, any upgrade steps and the schema.

import { cleanMotor, motorUsed, type ArrayMotors, type Motor } from '../engine/motor-patch';
import { isShowDate } from './show-date';
import { cloudUrlOf } from './cloud-url';
import { BRIDGE_FIELD, savedAzimuth, savedCoord, savedLength, savedWidth } from '../engine/cable-bridges';
import { canonicalDepth } from '../engine/depth';
import { canonicalExtra, type ExtraText } from '../engine/extra-weight';
import { canonicalCoord } from '../engine/extra-points';
import { defaultPair, isDefaultPair, SHAPES, symbolValue, type MarkerPair, type SymbolValues } from '../engine/markers';
import { ampIpOf, cleanPatchRows, fitPatch, patchUsed, type PatchRow } from '../engine/patch';
import { enclosureLabel, pickupWord } from '../engine/types';
import { packEdges, unpackEdges, type Underlay } from '../engine/underlay';
import { ArrayFileSchema, FORMAT, type ArrayFile } from '../schema/array-file';
import { formatIssues } from '../schema/errors';
import { cartsOf, editKey, statusLocks, type Doc } from './doc';
import { MAX_FILE_BYTES } from './limits';
import { FileError, migrate } from './migrations';
import { mendOlderFile } from './older-files';

/** The patches of a point as the file holds them: cleaned, and left out when nothing is typed. */
const savedMotorsOf = (motor: Motor | undefined, twin?: Motor): { motor?: Motor; twin_motor?: Motor } => ({ ...(motorUsed(motor) ? { motor: cleanMotor(motor) } : {}), ...(motorUsed(twin) ? { twin_motor: cleanMotor(twin) } : {}) });

/** The patches of a saved point as the document holds them: left out when nothing was typed. */
/** A patch as the file holds it. */
type FileMotor = { feeder: string; way: string; channel?: string | undefined };
const motorsIn = (motor: FileMotor | undefined, twin?: FileMotor): { motor?: Motor; twinMotor?: Motor } => ({ ...(motorUsed(motor) ? { motor: cleanMotor(motor) } : {}), ...(motorUsed(twin) ? { twinMotor: cleanMotor(twin) } : {}) });

/** One line: a control character, a tab pasted into a box for one, is saved as a space, so the file always opens. */
// eslint-disable-next-line no-control-regex
const oneLine = (t: string): string => t.replace(/[\u0000-\u001f\u007f]/g, ' ');
/** Notes keep their line breaks and lose every other control character the same way. */
// eslint-disable-next-line no-control-regex
const noteLines = (t: string): string => t.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ');

export function docToFile(doc: Doc, appVersion: string, now: Date): ArrayFile {
  const count = doc.result.report.sources.length;
  return {
    format: FORMAT,
    app_version: appVersion,
    saved_at: now.toISOString(),
    status: doc.status,
    revision: oneLine(doc.revision),
    revision_date: doc.revisionDate,
    replaced: doc.replaced,
    approved_by: oneLine(doc.approvedBy),
    approved_on: doc.approvedOn,
    source_name: oneLine(doc.sourceName),
    job: {
      show: oneLine(doc.job.show),
      venue: oneLine(doc.job.venue),
      engineer: oneLine(doc.job.engineer),
      company: oneLine(doc.job.company),
      z_axis_zero: oneLine(doc.job.zAxisZero),
      origin: oneLine(doc.job.origin),
      side_labels: doc.job.sideLabels,
      grid_m: doc.job.gridM,
      notes: noteLines(doc.job.notes),
      show_date: doc.job.showDate,
      // Text that is not a web address is not saved: the file refuses it.
      cloud_url: cloudUrlOf(doc.job),
      prefix_pa: doc.job.prefixPa,
      prefix_cp: doc.job.prefixCp,
      prefix_cb: doc.job.prefixCb,
      prefix_custom: doc.job.prefixCustom,
      mirror_auto: doc.job.mirrorAuto,
      motor_show: doc.job.motorShow,
      amp_show: doc.job.ampShow,
      amp_ip_prefix_show: doc.job.ampIpPrefixShow,
      amp_ip_prefix: oneLine(doc.job.ampIpPrefix),
      show_cl: doc.job.showCl,
      x_axis_show: doc.job.xAxisShow,
      x_axis_y: canonicalCoord(doc.job.xAxisY),
      x_axis_label: doc.job.xAxisLabel,
      x_axis_origin: doc.job.xAxisOrigin,
      logo: doc.job.logo,
    },
    offsets: Array.from({ length: count }, (_, i) => oneLine(doc.offsets[i] ?? '')),
    print: Array.from({ length: count }, (_, i) => !doc.noPrint[i]),
    plot: Array.from({ length: count }, (_, i) => !doc.noPlot[i]),
    print_plot: !doc.plotPrintOff,
    show_position: doc.plotShow.position,
    show_outlines: doc.plotShow.outlines,
    titles: Array.from({ length: count }, (_, i) => oneLine(doc.titles[i] ?? '')),
    notes: Array.from({ length: count }, (_, i) => noteLines(doc.notes[i] ?? '')),
    deleted: Array.from({ length: count }, (_, i) => doc.deleted[i] === true),
    markers: Array.from({ length: count }, (_, i) => {
      const pair = doc.markers[i] ?? defaultPair();
      return { front: { ...pair.front }, rear: { ...pair.rear } };
    }),
    extra_weight: Array.from({ length: count }, (_, i) => ({ front: canonicalExtra(doc.extras[i]?.front ?? ''), rear: canonicalExtra(doc.extras[i]?.rear ?? '') })),
    max_depth_m: Array.from({ length: count }, (_, i) => canonicalDepth(doc.depths[i] ?? '')),
    motor_patch: Array.from({ length: count }, (_, i) => ({ front: cleanMotor(doc.motors[i]?.front), rear: cleanMotor(doc.motors[i]?.rear) })),
    patch: Array.from({ length: count }, (_, i) => cleanPatchRows(fitPatch(doc.patches[i], doc.result.report.sources[i]?.cabinets.length ?? 0))),
    symbol_values: { two: symbolValue(doc.symbolValues, 'two'), one: symbolValue(doc.symbolValues, 'one'), half: symbolValue(doc.symbolValues, 'half'), quarter: symbolValue(doc.symbolValues, 'quarter') },
    cart_sizes: doc.cartSizes.map((c) => ({ type: c.type, size: c.size })),
    carts: Array.from({ length: count }, (_, i) => {
      const c = cartsOf(doc, i);
      return c.manual ? { manual: true, breaks: c.breaks } : { manual: false, breaks: [] };
    }),
    underlay: doc.underlay
      ? { layers: doc.underlay.layers.map((l) => ({ name: oneLine(l.name), hidden: l.hidden, shades: l.shades.map((sh) => ({ step: sh.step, edges: packEdges(sh.edges) })) })), offset_y: canonicalCoord(doc.underlay.offsetY) }
      : null,
    cable_picks: doc.cablePicks.map((p) => ({ ...savedMotorsOf(p.motor, p.twinMotor), a: p.a ? { ...p.a } : null, b: p.b ? { ...p.b } : null, shape: p.shape, weight: canonicalExtra(p.weight), mirror: p.mirror, notes: p.notes })),
    custom_points: doc.customPoints.map((p) => ({ ...savedMotorsOf(p.motor), name: p.name, x: canonicalCoord(p.x), y: canonicalCoord(p.y), z: canonicalCoord(p.z), shape: p.shape, weight: canonicalExtra(p.weight), notes: p.notes })),
    cable_bridges: doc.cableBridges.map((b) => ({
      x: savedCoord(b.x),
      y: savedCoord(b.y),
      z1: savedCoord(b.z1),
      length: savedLength(b.length),
      azimuth: savedAzimuth(b.azimuth),
      width: savedWidth(b.width),
      z2: savedCoord(b.z2),
      weight: canonicalExtra(b.weight),
      shape: b.shape,
      mirror: b.mirror,
      pickups: b.pickups.map((p) => ({ ...savedMotorsOf(p.motor, p.twinMotor), extra: canonicalExtra(p.extra) })),
    })),
    report: doc.result.report,
    problems: doc.result.problems,
  };
}

/**
 * The typed number boxes that hold text the file cannot keep (red boxes), named as the person sees them. A save writes each of them
 * blank, and the notice says so. A build level offset and the figures of a cable bridge are not among them: they are saved as typed, because a
 * blank would drop the block that hides the heights, or place the bridge with a default nobody typed.
 */
export function blankedOnSave(doc: Doc): string[] {
  const out: string[] = [];
  const lost = (text: string, canonical: (t: string) => string): boolean => text.trim() !== '' && canonical(text) === '';
  const sources = doc.result.report.sources;
  for (const [key, pair] of Object.entries(doc.extras)) {
    const i = Number(key);
    const s = sources[i];
    for (const which of ['front', 'rear'] as const) {
      const p = s?.pickups.find((q) => q.which === which);
      if (lost(pair[which], canonicalExtra)) out.push(`${s?.name ?? `Array ${i + 1}`}: additional weight${s && s.pickups.length > 1 ? ` (${pickupWord(p ?? { which })})` : ''}`);
    }
  }
  for (const [key, text] of Object.entries(doc.depths)) {
    if (lost(text, canonicalDepth)) out.push(`${sources[Number(key)]?.name ?? `Array ${Number(key) + 1}`}: pickup to max depth`);
  }
  for (const [key, rows] of Object.entries(doc.patches)) {
    const i = Number(key);
    rows.forEach((r, n) => {
      if (lost(r.ip, ampIpOf)) out.push(`${sources[i]?.name ?? `Array ${i + 1}`}: Amp IP, enclosure ${sources[i]?.cabinets[n] ? enclosureLabel(sources[i].cabinets[n]) : n + 1}`);
    });
  }
  if (doc.underlay && lost(doc.underlay.offsetY, canonicalCoord)) out.push('Venue: move along Y');
  if (lost(doc.job.xAxisY, canonicalCoord)) out.push('Settings: X axis Y');
  doc.cablePicks.forEach((p, i) => {
    if (lost(p.weight, canonicalExtra)) out.push(`Auto cable pick ${i + 1}: weight`);
  });
  doc.customPoints.forEach((p, i) => {
    if (lost(p.x, canonicalCoord)) out.push(`Custom point ${i + 1}: X`);
    if (lost(p.y, canonicalCoord)) out.push(`Custom point ${i + 1}: Y`);
    if (lost(p.z, canonicalCoord)) out.push(`Custom point ${i + 1}: Z height`);
    if (lost(p.weight, canonicalExtra)) out.push(`Custom point ${i + 1}: weight`);
  });
  doc.cableBridges.forEach((b, i) => {
    const name = `Cable bridge ${i + 1}`;
    // The figures of the bridge are saved as typed, so they reopen red and the bridge stays not placed. Only its weights are saved blank.
    if (lost(b.weight, canonicalExtra)) out.push(`${name}: ${BRIDGE_FIELD.weight}`);
    b.pickups.forEach((p, k) => {
      if (lost(p.extra, canonicalExtra)) out.push(`${name}: ${BRIDGE_FIELD.extra}, pickup ${k + 1}`);
    });
  });
  return out;
}

/** The sentence a save notice adds when boxes were saved blank, or nothing. */
export function blankedNote(names: readonly string[]): string {
  return names.length === 0 ? '' : ` ${names.length === 1 ? 'This box was' : 'These boxes were'} red, so ${names.length === 1 ? 'it was' : 'they were'} saved blank: ${names.join('; ')}.`;
}

/**
 * Why a sheet could not be written as a file that opens again, in plain English, or null when it can. The saved file is held to the
 * same schema as an opened one, so a sheet that would be refused on opening is never written.
 */
export function saveProblem(doc: Doc, appVersion: string, now: Date = new Date()): string | null {
  const problem = fileProblem(docToFile(doc, appVersion, now));
  return problem === null ? null : `It would not open again. ${problem}`;
}

/** The first problems the schema finds in a file about to be written, or null. A show date, approval date or revision date that is not real is dropped when a file is opened, so it is not one. */
function fileProblem(file: ArrayFile): string | null {
  const dated = file.job.show_date !== '' && !isShowDate(file.job.show_date) ? { ...file, job: { ...file.job, show_date: '' } } : file;
  const approved = dated.approved_on !== '' && !isShowDate(dated.approved_on) ? { ...dated, approved_on: '' } : dated;
  const opened = approved.revision_date !== '' && !isShowDate(approved.revision_date) ? { ...approved, revision_date: '' } : approved;
  const checked = ArrayFileSchema.safeParse(opened);
  return checked.success ? null : formatIssues(checked.error).join(' ');
}

/** The text of the saved file. Throws a FileError, and writes nothing, for a sheet that would not open again. */
export function serialiseDoc(doc: Doc, appVersion: string, now: Date = new Date()): string {
  const file = docToFile(doc, appVersion, now);
  const problem = fileProblem(file);
  if (problem !== null) throw new FileError(`This sheet cannot be saved, because the file would not open again. ${problem}`);
  return `${JSON.stringify(file, null, 2)}\n`;
}

interface OpenedFile {
  doc: Doc;
  /** When the file was saved, as the file states. */
  savedAt: string;
  /** Something the file held that could not be used, for the person to read. Null when there is nothing. */
  warning: string | null;
}

/**
 * Earlier copies of the app could save a show date that is not a date, such as one with a five digit year. Such a file
 * opens with the date left blank rather than not at all. The date of an approval and the date of a revision are treated the same
 * way. Returns the text that was taken out of each, or null.
 */
function dropBadDates(file: unknown): { show: string | null; approved: string | null; revision: string | null } {
  const top = file as { job?: { show_date?: unknown }; approved_on?: unknown; revision_date?: unknown } | null;
  const job = top?.job;
  const show = job?.show_date;
  const approved = top?.approved_on;
  const revision = top?.revision_date;
  const out = { show: null as string | null, approved: null as string | null, revision: null as string | null };
  if (job && typeof show === 'string' && show !== '' && !isShowDate(show)) {
    job.show_date = '';
    out.show = show;
  }
  if (top && typeof approved === 'string' && approved !== '' && !isShowDate(approved)) {
    top.approved_on = '';
    out.approved = approved;
  }
  if (top && typeof revision === 'string' && revision !== '' && !isShowDate(revision)) {
    top.revision_date = '';
    out.revision = revision;
  }
  return out;
}

/** @param fileName the name to show as the file this was opened from, or null when there is none. */
/** `unsavedCopy` is for the safety copy: it is not read-only until the person saves it, so the notes about an older status say so. */
export function openFileText(text: string, fileName: string | null, unsavedCopy = false): OpenedFile {
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES) {
    throw new FileError(`This file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB, which is too big for a RigPoint Array Sheet file.`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new FileError('This file is not a RigPoint Array Sheet file. It could not be read as saved data.');
  }
  // A file of an older version is held to the rules it was written under: what the present ones refuse is mended, and said.
  const mended = mendOlderFile(raw, unsavedCopy);
  const upgraded = migrate(mended.file);
  const badDates = dropBadDates(upgraded);
  const checked = ArrayFileSchema.safeParse(upgraded);
  if (!checked.success) {
    throw new FileError(`This file could not be opened. ${formatIssues(checked.error).join(' ')}`);
  }
  const f = checked.data;
  const offsets: Record<number, string> = {};
  f.offsets.forEach((t, i) => {
    if (t.trim() !== '') offsets[i] = t;
  });
  const noPrint: Record<number, boolean> = {};
  f.print.forEach((printed, i) => {
    if (!printed) noPrint[i] = true;
  });
  const noPlot: Record<number, boolean> = {};
  f.plot.forEach((on, i) => {
    if (!on) noPlot[i] = true;
  });
  const titles: Record<number, string> = {};
  f.titles.forEach((t, i) => {
    if (t.trim() !== '') titles[i] = t;
  });
  const notes: Record<number, string> = {};
  f.notes.forEach((t, i) => {
    if (t.trim() !== '') notes[i] = t;
  });
  const deleted: Record<number, boolean> = {};
  f.deleted.forEach((gone, i) => {
    if (gone) deleted[i] = true;
  });
  const markers: Record<number, MarkerPair> = {};
  f.markers.forEach((pair, i) => {
    if (!isDefaultPair(pair)) markers[i] = pair;
  });
  const extras: Record<number, ExtraText> = {};
  f.extra_weight.forEach((e, i) => {
    if (e.front !== '' || e.rear !== '') extras[i] = { front: e.front, rear: e.rear };
  });
  const depths: Record<number, string> = {};
  f.max_depth_m.forEach((t, i) => {
    if (t !== '') depths[i] = t;
  });
  const motors: Record<number, ArrayMotors> = {};
  f.motor_patch.forEach(({ front, rear }, i) => {
    if (motorUsed(front) || motorUsed(rear)) motors[i] = { ...(motorUsed(front) ? { front: cleanMotor(front) } : {}), ...(motorUsed(rear) ? { rear: cleanMotor(rear) } : {}) };
  });
  const patches: Record<number, PatchRow[]> = {};
  f.patch.forEach((rows, i) => {
    if (patchUsed(rows)) patches[i] = rows;
  });
  const carts: Record<number, number[]> = {};
  f.carts.forEach((c, i) => {
    if (c.manual) carts[i] = c.breaks;
  });
  const underlay: Underlay | null = f.underlay
    ? { layers: f.underlay.layers.map((l) => ({ name: l.name, hidden: l.hidden, shades: l.shades.map((sh) => ({ step: sh.step, edges: unpackEdges(sh.edges) ?? [] })) })), offsetY: f.underlay.offset_y }
    : null;
  const doc: Doc = {
    result: { report: f.report, problems: f.problems, ok: !f.problems.some((p) => p.level === 'error') },
    sourceName: f.source_name,
    job: {
      show: f.job.show,
      venue: f.job.venue,
      engineer: f.job.engineer,
      company: f.job.company,
      zAxisZero: f.job.z_axis_zero,
      origin: f.job.origin,
      sideLabels: f.job.side_labels,
      gridM: f.job.grid_m,
      notes: f.job.notes,
      showDate: f.job.show_date,
      cloudUrl: f.job.cloud_url,
      prefixPa: f.job.prefix_pa,
      prefixCp: f.job.prefix_cp,
      prefixCb: f.job.prefix_cb,
      prefixCustom: f.job.prefix_custom,
      mirrorAuto: f.job.mirror_auto,
      motorShow: f.job.motor_show,
      ampShow: f.job.amp_show,
      ampIpPrefixShow: f.job.amp_ip_prefix_show,
      ampIpPrefix: f.job.amp_ip_prefix,
      showCl: f.job.show_cl,
      xAxisShow: f.job.x_axis_show,
      xAxisY: f.job.x_axis_y,
      xAxisLabel: f.job.x_axis_label,
      xAxisOrigin: f.job.x_axis_origin,
      logo: f.job.logo,
    },
    offsets,
    titles,
    notes,
    deleted,
    status: f.status,
    revision: f.revision,
    revisionDate: f.revision_date,
    replaced: f.replaced,
    approvedBy: f.approved_by,
    approvedOn: f.approved_on,
    fileName,
    savedKey: null,
    locked: statusLocks(f.status),
    noPrint,
    printOverride: null,
    noPlot,
    plotOverride: null,
    plotPrintOff: !f.print_plot,
    plotPrintOverride: null,
    plotShow: { position: f.show_position, outlines: f.show_outlines },
    plotShowOverride: null,
    markers,
    markerOverride: null,
    extras,
    depths,
    symbolValues: Object.fromEntries(SHAPES.map((shape) => [shape, f.symbol_values[shape]])) as SymbolValues,
    patches,
    motors,
    underlay,
    cartSizes: f.cart_sizes.map((c) => ({ type: c.type, size: c.size })),
    carts,
    cablePicks: f.cable_picks.map((p) => ({ ...motorsIn(p.motor, p.twin_motor), a: p.a ? { ...p.a } : null, b: p.b ? { ...p.b } : null, shape: p.shape, weight: p.weight, mirror: p.mirror, notes: p.notes })),
    customPoints: f.custom_points.map(({ motor, ...p }) => ({ ...p, ...motorsIn(motor) })),
    cableBridges: f.cable_bridges.map((b) => ({ ...b, pickups: b.pickups.map(({ motor, twin_motor, ...p }) => ({ ...p, ...motorsIn(motor, twin_motor) })) })),
  };
  doc.savedKey = editKey(doc);
  const warnings = [
    ...(badDates.show === null ? [] : [`The show date in this file, ${badDates.show.slice(0, 20)}, is not a real date, so it has been left blank. ${doc.locked ? 'Start a new revision to enter it.' : 'Enter it again and save.'}`]),
    ...(badDates.approved === null ? [] : [`The approval date in this file, ${badDates.approved.slice(0, 20)}, is not a real date, so it has been left blank. ${doc.locked ? 'Start a new revision to enter it.' : 'Enter it again and save.'}`]),
    ...(badDates.revision === null ? [] : [`The revision date in this file, ${badDates.revision.slice(0, 20)}, is not a real date, so it has been left blank. Create a new revision to set it.`]),
    ...mended.notes,
  ];
  return { doc, savedAt: f.saved_at, warning: warnings.length === 0 ? null : warnings.join(' ') };
}
