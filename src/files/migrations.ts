// Each saved-file version has a step that upgrades it to the next. A file from a newer version of
// the app is refused, because it may hold things this version would silently lose.

import { defaultSymbolValues } from '../engine/markers';
import { FORMAT_NAME, FORMAT_VERSION } from '../schema/array-file';
import { offsetsFor28, weightsFor28 } from './from-27';

export class FileError extends Error {}

type Migration = (file: Record<string, unknown>) => Record<string, unknown>;

/** The report's sources, one for each array, or undefined when the file does not hold a list of them. */
function sourcesOf(file: Record<string, unknown>): unknown[] | undefined {
  const report = file['report'];
  const sources = typeof report === 'object' && report !== null ? (report as { sources?: unknown }).sources : undefined;
  return Array.isArray(sources) ? sources : undefined;
}

/** Key is the version a step upgrades from. */
export const MIGRATIONS: Record<number, Migration> = {
  // Version 2 added the choice of which arrays to print. A version 1 file printed them all.
  1: (file) => {
    return { ...file, print: (sourcesOf(file) ?? []).map(() => true) };
  },
  // Version 3 added the venue. Earlier files had none.
  2: (file) => {
    const job = file['job'];
    return typeof job === 'object' && job !== null && !Array.isArray(job) ? { ...file, job: { ...job, venue: '' } } : file;
  },
  // Version 4 added the optional column of an enclosure row (ground stacks laid out in columns).
  // Nothing in an older file changes; the step makes older copies of the app refuse every version 4 file, with or without columns.
  3: (file) => file,
  // Version 5 added the optional fixation positions of a stacked array. Nothing in an older file changes; the step makes
  // older copies of the app refuse every version 5 file, so they cannot open one with fixations and drop them.
  4: (file) => file,
  // Version 6 added the origin note (P0) and the side labels choice for the rigging plot. Earlier files had a blank note
  // and showed the side labels. An older copy of the app would
  // drop the note when it saved, so it refuses version 6 files.
  5: (file) => {
    const job = file['job'];
    return typeof job === 'object' && job !== null && !Array.isArray(job) ? { ...file, job: { ...job, origin: '', side_labels: true } } : file;
  },
  // Version 7 added a card title and a note for each array, the arrays the person deleted, and the notes and date of the show.
  // An older copy of the app would drop them when it saved, and bring deleted arrays back, so it refuses version 7 files.
  6: (file) => {
    const count = sourcesOf(file)?.length ?? 0;
    const job = file['job'];
    return {
      ...file,
      ...(typeof job === 'object' && job !== null && !Array.isArray(job) ? { job: { ...job, notes: '', show_date: '' } } : {}),
      titles: Array.from({ length: count }, () => ''),
      notes: Array.from({ length: count }, () => ''),
      deleted: Array.from({ length: count }, () => false),
    };
  },
  // Version 8 added the plot symbol of each pickup. Earlier files had the 1 ton symbol everywhere. An older copy of the app
  // would drop the choices when it saved, so it refuses version 8 files.
  7: (file) => {
    const count = sourcesOf(file)?.length ?? 0;
    return { ...file, markers: Array.from({ length: count }, () => ({ front: { shape: 'one', text: '' }, rear: { shape: 'one', text: '' } })) };
  },
  // Version 9 added the venue underlay of the rigging plot. Earlier files had none. An older copy of the app would drop it
  // when it saved, so it refuses version 9 files.
  8: (file) => ({ ...file, underlay: null }),
  // Version 10 added the cable patch: a feeder and a way for each enclosure row of each array. Earlier files had none, so
  // every row starts blank. An older copy of the app would drop the patch when it saved, so it refuses version 10 files.
  9: (file) => {
    const rows = (source: unknown): number => {
      const cabinets = typeof source === 'object' && source !== null ? (source as { cabinets?: unknown }).cabinets : undefined;
      return Array.isArray(cabinets) ? cabinets.length : 0;
    };
    return { ...file, patch: (sourcesOf(file) ?? []).map((s) => Array.from({ length: rows(s) }, () => ({ feeder: '', way: '' }))) };
  },
  // Version 11 added carts: the groups of enclosures an array is built from, cut from a size for each type of enclosure, or by
  // hand. Earlier files start with the usual sizes and every array automatic. An older copy of the app would drop the sizes and
  // any hand cut carts when it saved, so it refuses version 11 files.
  10: (file) => {
    return {
      ...file,
      // The sizes version 11 started with, kept as they were: a later default does not change an upgraded file.
      cart_sizes: [
        { type: 'K2', size: 4 },
        { type: 'KARA II', size: 3 },
        { type: 'KARA', size: 3 },
      ],
      carts: (sourcesOf(file) ?? []).map(() => ({ manual: false, breaks: [] })),
    };
  },
  // Version 12 added the optional row of an enclosure row (ground stacks laid out in rows, "R2 #1"). Nothing in an older file
  // changes; the step makes older copies of the app refuse every version 12 file, so they cannot open one with rows and drop them.
  11: (file) => file,
  // Version 13 added the choice of which arrays are on the rigging plot, and whether the plot prints. Earlier files had every
  // array on the plot and printed it. An older copy of the app would drop the choices when it saved, so it refuses version 13 files.
  12: (file) => {
    return { ...file, plot: (sourcesOf(file) ?? []).map(() => true), print_plot: true };
  },
  // Version 14 moved the value written for each plot symbol (such as "1 t") to Settings, one value for each of the four shapes
  // for the whole job. Earlier files could type a value on a single pickup: that text is dropped and every symbol starts with
  // its usual value. An older copy of the app would drop the values when it saved, so it refuses version 14 files.
  13: (file) => {
    const markers = file['markers'];
    const shapeOf = (side: unknown): { shape: unknown } => ({ shape: typeof side === 'object' && side !== null ? (side as { shape?: unknown }).shape : undefined });
    return {
      ...file,
      ...(Array.isArray(markers)
        ? {
            markers: markers.map((pair) => {
              const p = typeof pair === 'object' && pair !== null ? (pair as { front?: unknown; rear?: unknown }) : {};
              return { front: shapeOf(p.front), rear: shapeOf(p.rear) };
            }),
          }
        : {}),
      symbol_values: defaultSymbolValues(),
    };
  },
  // Version 15 added the choices to show the Position dots and the array outlines on the rigging plot. Earlier files showed both.
  // An older copy of the app would drop the choices when it saved, so it refuses version 15 files.
  14: (file) => ({ ...file, show_position: true, show_outlines: true }),
  // Version 16 added an additional weight, typed in kilograms, for each pickup. Earlier files had none. An older copy of the
  // app would drop the weights when it saved, so it refuses version 16 files.
  15: (file) => {
    return { ...file, extra_weight: (sourcesOf(file) ?? []).map(() => ({ front: '', rear: '' })) };
  },
  // Version 17 added the tuning the report states for each array (delay, gain, Autofilter, LF Contour, zoom and the
  // delay and gain of its groups), kept inside the report. A file from before has none, and the app shows that it was
  // saved before it read tuning. Nothing in an older file changes; the step makes older copies of the app refuse every
  // version 17 file, because they would drop the tuning when they saved.
  16: (file) => file,
  // Version 18 added the grid size of the rigging plot, in metres. Earlier files drew a 10 m grid. An older copy of the app
  // would drop the size when it saved, so it refuses version 18 files.
  17: (file) => {
    const job = file['job'];
    return typeof job === 'object' && job !== null && !Array.isArray(job) ? { ...file, job: { ...job, grid_m: 10 } } : file;
  },
  // Version 19 added the pickup to max depth, typed in metres for each array, which the outline of an array with a pickup is
  // drawn from. Earlier files had none, so those arrays have no outline until it is typed. An older copy of the app would drop
  // the depths when it saved, so it refuses version 19 files.
  18: (file) => {
    return { ...file, max_depth_m: (sourcesOf(file) ?? []).map(() => '') };
  },
  // Version 20 added the cloud link, the address of the hosted PDF, printed under the notes as a link and a QR code. Earlier
  // files had none. An older copy of the app would drop the address when it saved, so it refuses version 20 files.
  19: (file) => {
    const job = file['job'];
    return typeof job === 'object' && job !== null && !Array.isArray(job) ? { ...file, job: { ...job, cloud_url: '' } } : file;
  },
  // Version 21 added the side of a pickup (left or right) and a pickup position that is a code such as EXT, kept inside the
  // report for an array whose report names its pickups left and right. A file from before has neither. Nothing in an older file
  // changes; the step makes older copies of the app refuse every version 21 file, because they would drop the sides when they saved.
  20: (file) => file,
  // Version 22 added cable picks and custom points, extra rigging points drawn on the plot and listed in the rigging summary.
  // Earlier files had none. An older copy of the app would drop them when it saved, so it refuses version 22 files.
  21: (file) => ({ ...file, cable_picks: [], custom_points: [] }),
  // Version 23 added the custom logo. Earlier files had none. An older copy of the app would drop the logo when it saved,
  // so it refuses version 23 files.
  22: (file) => {
    const job = file['job'];
    return typeof job === 'object' && job !== null && !Array.isArray(job) ? { ...file, job: { ...job, logo: '' } } : file;
  },
  // Version 24 added the Y offset of the venue. Earlier files drew the venue where its own file put it. An older copy of the
  // app would drop the offset when it saved, so it refuses version 24 files.
  23: (file) => {
    const underlay = file['underlay'];
    return typeof underlay === 'object' && underlay !== null && !Array.isArray(underlay) ? { ...file, underlay: { ...underlay, offset_y: '' } } : file;
  },
  // Version 25 added cable bridges, typed for the rigging plot: two ends, pickups spread between them and a bridge weight shared over
  // the pickups as a guide. Earlier files had none. An older copy of the app would drop them when it saved, so it refuses version 25 files.
  24: (file) => ({ ...file, cable_bridges: [] }),
  // Version 26 added the label prefix of each kind of point, typed once for the show (PA, CP, CB, and C for a custom point with no
  // name), and a height for a custom point. Earlier files used those letters and had no heights. A name typed for a cable bridge
  // pickup in version 25 is dropped, because the labels now come from the prefix. An older copy of the app would lose the prefixes
  // and heights when it saved, so it refuses version 26 files.
  25: (file) => {
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    const job = file['job'];
    const list = file['cable_bridges'];
    const points = file['custom_points'];
    return {
      ...file,
      ...(isObject(job) ? { job: { ...job, prefix_pa: 'PA', prefix_cp: 'CP', prefix_cb: 'CB', prefix_custom: 'C' } } : {}),
      ...(Array.isArray(list)
        ? { cable_bridges: list.map((b: unknown) => (isObject(b) ? { ...b, pickups: Array.isArray(b['pickups']) ? b['pickups'].map((p: unknown) => (isObject(p) ? { extra: p['extra'] } : p)) : b['pickups'] } : b)) }
        : {}),
      ...(Array.isArray(points) ? { custom_points: points.map((p: unknown) => (isObject(p) ? { ...p, z: '' } : p)) } : {}),
    };
  },
  // Version 27 added a name and a date for "Approved by", typed beside the status. Earlier files had none. An older copy of the app
  // would drop them when it saved, so it refuses version 27 files.
  26: (file) => ({ ...file, approved_by: '', approved_on: '' }),
  // Version 28 has two statuses, Draft and Issued, a revision that is free text with its own date, a build level offset typed for each
  // array only, and one additional weight for both sides of a mirrored pair. Approved and Superseded files become Issued, and an Issued
  // file opens read-only. A revision letter gains "Rev " (B is Rev B). The date of a revision was never kept, so it is blank. The
  // offset typed for every array is copied to each array with none of its own, unless the array's mirror has one, so no height changes
  // (from-27.ts). Older copies of the app would read a status or a revision they do not know, so they refuse version 28 files.
  27: (file) => {
    const status = file['status'];
    const revision = file['revision'];
    const job = file['job'];
    const offsets = offsetsFor28(file);
    const weights = weightsFor28(file);
    const rest = typeof job === 'object' && job !== null && !Array.isArray(job) ? { ...job } : undefined;
    if (rest) delete (rest as Record<string, unknown>)['default_offset'];
    return {
      ...file,
      status: status === 'approved' || status === 'superseded' ? 'issued' : status,
      revision: typeof revision === 'string' && revision !== '' ? `Rev ${revision}` : revision,
      revision_date: '',
      // A Superseded file opens as Issued and prints a line saying a newer revision replaced it.
      replaced: status === 'superseded',
      ...(rest ? { job: rest } : {}),
      ...('offsets' in file ? { offsets: offsets.offsets } : {}),
      ...('extra_weight' in file ? { extra_weight: weights.extra_weight } : {}),
    };
  },
  // Version 29 added an Amp IP and an Output for each enclosure row of the cable patch, and the prefix that can print before an Amp IP
  // (off, 192.168. when ticked). Earlier files had none, so every row starts blank and the prefix is off. An older copy of the app would
  // drop them when it saved, so it refuses version 29 files.
  28: (file) => {
    const job = file['job'];
    const patch = file['patch'];
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    return {
      ...file,
      ...(isObject(job) ? { job: { ...job, amp_ip_prefix_show: false, amp_ip_prefix: '192.168.', show_cl: true } } : {}),
      ...(Array.isArray(patch) ? { patch: patch.map((rows: unknown) => (Array.isArray(rows) ? rows.map((r: unknown) => (isObject(r) ? { ...r, ip: '', output: '' } : r)) : rows)) } : {}),
    };
  },
  // 30 added the Settings tick that shows the Amp IP and Output columns, off for a new sheet. A file with something typed in either
  // had them printed, so it opens with the tick on.
  29: (f) => {
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    const job = f['job'];
    const patch = f['patch'];
    const typed = (v: unknown) => typeof v === 'string' && v.trim() !== '';
    const used = Array.isArray(patch) && patch.some((rows: unknown) => Array.isArray(rows) && rows.some((r: unknown) => isObject(r) && (typed(r['ip']) || typed(r['output']))));
    return { ...f, ...(isObject(job) ? { job: { ...job, amp_show: used } } : {}) };
  },
  // 31 added the optional X axis of the plot: shown or not, its Y, its name and whether it is the origin. Off for every earlier file.
  30: (file) => {
    const job = file['job'];
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    return { ...file, ...(isObject(job) ? { job: { ...job, x_axis_show: false, x_axis_y: '', x_axis_label: '', x_axis_origin: false } } : {}) };
  },
  // 32 added the Settings tick that writes each change to the exact mirror. Off for every earlier file.
  31: (file) => {
    const job = file['job'];
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    return { ...file, ...(isObject(job) ? { job: { ...job, mirror_auto: false } } : {}) };
  },
  // 33 added the motor patch of the rigging summary: the Settings tick, off, and a blank feeder and way for every pickup.
  32: (file) => {
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    const blank = () => ({ feeder: '', way: '' });
    const job = file['job'];
    const report = file['report'];
    const sources = isObject(report) && Array.isArray(report['sources']) ? report['sources'] : [];
    return {
      ...file,
      ...(isObject(job) ? { job: { ...job, motor_show: false } } : {}),
      ...(isObject(report) && Array.isArray(report['sources']) ? { motor_patch: sources.map(() => ({ front: blank(), rear: blank() })) } : {}),
    };
  },
  // 34 added the control channel of a motor patch, written only when one is typed, so an older file needs nothing.
  33: (file) => file,
  // 35 added the pullback mark of a pickup, written only for a pickup the report calls a pullback, so an older file needs nothing.
  34: (file) => file,
  // 36 added the LF polar pattern of the tuning, written only when the report states one. A file from before has not had it read,
  // which null says, so the tuning sheet can tell the person why the column is blank.
  35: (file) => {
    const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
    const report = file['report'];
    if (!isObject(report) || !Array.isArray(report['sources'])) return file;
    const sources = report['sources'].map((s: unknown) => (isObject(s) && isObject(s['tuning']) ? { ...s, tuning: { ...s['tuning'], lfPolar: null } } : s));
    return { ...file, report: { ...report, sources } };
  },
  // 37 gave a null LF polar pattern that meaning. A version 36 file has none to add: whether its pattern was read cannot be told.
  36: (file) => file,
};

export function migrate(
  raw: unknown,
  current = FORMAT_VERSION,
  steps: Record<number, Migration> = MIGRATIONS,
): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new FileError('This is not a RigPoint Array Sheet file.');
  }
  let file: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  const m = /^arraysheet\/(\d+)$/.exec(typeof file['format'] === 'string' ? file['format'] : '');
  if (!m) throw new FileError(`This is not a RigPoint Array Sheet file. It does not say its format is "${FORMAT_NAME}/${current}".`);
  let version = Number(m[1]);
  if (version > current) {
    throw new FileError('This file was saved by a newer version of the app. Update the app, then open it again.');
  }
  while (version < current) {
    const step = steps[version];
    if (!step) throw new FileError(`This file is version ${version} and cannot be upgraded.`);
    file = { ...step(file) };
    version++;
    file['format'] = `${FORMAT_NAME}/${version}`;
  }
  return file;
}
