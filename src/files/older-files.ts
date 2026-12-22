// A file from an older version was written under looser rules than the ones a file is held to now. Opening it must not fail on
// something the app itself once let the person type or read, so the text that no longer passes is mended first, and the person is told.

import { PATCH_MAX } from '../engine/patch';
import { capReportText } from '../engine/report-text';
import type { ParseResult } from '../engine/types';
import { FORMAT_VERSION } from '../schema/array-file';
import { isCloudUrl } from './cloud-url';
import { droppedWeightsText, movedWeightsText } from '../engine/mirror-weights';
import { offsetsFor28, weightsFor28 } from './from-27';

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_NOT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/g;

/** What was mended in a file, for the person to read. */
export interface Mended {
  file: unknown;
  /** One sentence for each kind of change, none when the file needed nothing. */
  notes: string[];
}

/**
 * The file of a version before the current one with its text brought up to the present rules: a control character in a line of text is
 * a space, a long piece of report text is cut, a cloud link that is not a web address the app accepts is blank, and a name typed for a
 * pickup of a cable bridge, which the labels no longer take, is counted, and a feeder or a way longer than the limit is left blank. Files of the current version, and anything that is not a file,
 * are returned as they are.
 */
export function mendOlderFile(raw: unknown, unsavedCopy = false): Mended {
  const version = isObject(raw) && typeof raw['format'] === 'string' ? /^arraysheet\/(\d+)$/.exec(raw['format']) : null;
  if (!isObject(raw) || !version || Number(version[1]) >= FORMAT_VERSION) return { file: raw, notes: [] };
  const notes: string[] = [];
  let spaced = false;
  const line = (v: unknown): unknown => {
    if (typeof v !== 'string') return v;
    const out = v.replace(CONTROL, ' ');
    if (out !== v) spaced = true;
    return out;
  };
  const note = (v: unknown): unknown => {
    if (typeof v !== 'string') return v;
    const out = v.replace(CONTROL_NOT_NEWLINE, ' ');
    if (out !== v) spaced = true;
    return out;
  };
  const file: Loose = { ...raw };
  const each = (v: unknown, fn: (x: unknown) => unknown): unknown => (Array.isArray(v) ? v.map(fn) : v);
  /** Mends a key the file has, and never adds one it lacks, so the steps that upgrade it still see what the file held. */
  const mend = (target: Loose, key: string, fn: (x: unknown) => unknown) => {
    if (key in target) target[key] = fn(target[key]);
  };
  if (isObject(file['job'])) {
    const job: Loose = { ...file['job'] };
    for (const key of ['show', 'venue', 'engineer', 'company', 'z_axis_zero', 'default_offset', 'origin']) mend(job, key, line);
    mend(job, 'notes', note);
    const link = job['cloud_url'];
    if (typeof link === 'string' && link !== '' && !isCloudUrl(link)) {
      notes.push(`The cloud link in this file, ${link.replace(CONTROL, ' ').slice(0, 40)}, is not a web address this app accepts, so it has been left blank.`);
      job['cloud_url'] = '';
    }
    file['job'] = job;
  }
  mend(file, 'source_name', line);
  mend(file, 'app_version', line);
  mend(file, 'offsets', (v) => each(v, line));
  mend(file, 'titles', (v) => each(v, line));
  mend(file, 'notes', (v) => each(v, note));
  // A feeder or a way is short text. One that is too long is left blank, never cut, because half a cable number on paper would mislead.
  const longPatch: string[] = [];
  const patchText = (v: unknown): unknown => {
    if (typeof v !== 'string') return v;
    const out = (line(v) as string).trim();
    if (out.length <= PATCH_MAX) return out;
    longPatch.push(out);
    return '';
  };
  mend(file, 'patch', (v) => each(v, (rows) => each(rows, (row) => (isObject(row) ? { ...row, feeder: patchText(row['feeder']), way: patchText(row['way']) } : row))));
  if (isObject(file['underlay']) && Array.isArray(file['underlay']['layers'])) {
    file['underlay'] = { ...file['underlay'], layers: file['underlay']['layers'].map((l: unknown) => (isObject(l) ? { ...l, name: line(l['name']) } : l)) };
  }
  // The text of the report, and the problems listed with it, are held to the lengths a real report keeps.
  let cut = false;
  if (isObject(file['report']) && Array.isArray(file['problems'])) {
    try {
      const given = { report: file['report'], problems: file['problems'] } as unknown as ParseResult;
      const capped = capReportText(given);
      // The very same result comes back when there was nothing to cut or mend.
      if (capped !== given) {
        file['report'] = capped.report;
        file['problems'] = capped.problems;
        cut = true;
      }
    } catch {
      // Not a report that can be read: it is left for the checks of the file to describe.
    }
  }
  const names = Array.isArray(file['cable_bridges'])
    ? file['cable_bridges'].reduce<number>((n, b) => n + (isObject(b) && Array.isArray(b['pickups']) ? b['pickups'].filter((p) => isObject(p) && typeof p['name'] === 'string' && p['name'].trim() !== '').length : 0), 0)
    : 0;
  // The notes about the statuses, offsets and weights belong to the step to format 28. A file of that format or later has nothing of them to say.
  if (Number(version[1]) < 28) notes.push(...formatChangeNotes(file, unsavedCopy));
  if (longPatch.length > 0) {
    const locked = !unsavedCopy && (file['status'] === 'approved' || file['status'] === 'issued' || file['status'] === 'superseded');
    notes.push(`${longPatch.length === 1 ? 'A feeder or way' : `${longPatch.length} feeders or ways`} in this file ${longPatch.length === 1 ? 'is' : 'are'} longer than ${PATCH_MAX} characters (${longPatch[0]?.slice(0, 20)}), so ${longPatch.length === 1 ? 'it has' : 'they have'} been left blank. ${locked ? 'Create a new revision, then type it again.' : 'Type it again.'}`);
  }
  if (spaced) notes.push('A line break or other control character in the text of this file was replaced with a space.');
  if (cut) notes.push('Some text of the report in this file was very long, or had control characters, and has been cut or mended. Check the names against the report.');
  if (names > 0) notes.push(`${names === 1 ? 'The name' : `${names} names`} typed for ${names === 1 ? 'a cable bridge pickup' : 'cable bridge pickups'} ${names === 1 ? 'is' : 'are'} not kept. Pickups are now labelled with the Cable bridges prefix and a number, set in Settings.`);
  return { file, notes };
}

/**
 * What the upgrade to format 28 did to the file, in a sentence each, read from the file as it was before the upgrade: the status, the
 * build level offsets and the additional weights of mirrored pairs. The same functions do the upgrade (from-27.ts), so a note is
 * never raised for something that did not change, nor left out when it did.
 */
function formatChangeNotes(file: Loose, unsavedCopy: boolean): string[] {
  const notes: string[] = [];
  const status = file['status'];
  // A safety copy that is restored has not been saved, so it is not read-only yet: it becomes read-only when the person saves it.
  const readOnly = unsavedCopy ? 'It becomes read-only when you save it.' : 'Issued files are read-only: create a new revision to change it.';
  if (status === 'approved') notes.push(`${unsavedCopy ? 'This copy' : 'This file'} was saved as Approved. A sheet that is good to build is now Issued, so it has opened as Issued. ${readOnly}`);
  else if (status === 'issued') notes.push(`${unsavedCopy ? 'This copy' : 'This file'} was saved as Issued. Issued files are now read-only, so ${unsavedCopy ? 'it becomes read-only when you save it' : 'it has opened read-only. Create a new revision to change it'}.`);
  else if (status === 'superseded') notes.push(`${unsavedCopy ? 'This copy' : 'This file'} was saved as Superseded. There is no Superseded status now, so it has opened as Issued, with a printed line saying that a newer revision replaced it. ${readOnly}`);
  const locked = !unsavedCopy && (status === 'approved' || status === 'issued' || status === 'superseded');
  const offsets = offsetsFor28(file);
  if (offsets.copied > 0) {
    notes.push(`The ground offset for every array, ${offsets.copiedFrom.replace(CONTROL, ' ').slice(0, 20)}, has been copied to the ${offsets.copied === 1 ? 'array' : `${offsets.copied} arrays`} that had none of its own. The offset is now called the build level offset and is typed for each array only.`);
  }
  if (offsets.rewritten > 0) {
    notes.push(`${offsets.rewritten === 1 ? 'A build level offset' : `${offsets.rewritten} build level offsets`} typed with a comma or a unit ${offsets.rewritten === 1 ? 'was' : 'were'} rewritten as ${offsets.rewritten === 1 ? 'a plain figure' : 'plain figures'}. The heights are the same.`);
  }
  if (offsets.rounded > 0) {
    notes.push(`${offsets.rounded === 1 ? 'A build level offset' : `${offsets.rounded} build level offsets`} had more than two decimals, which a box now holds no longer. ${offsets.rounded === 1 ? 'It was' : 'They were'} rounded to two decimals, so ${offsets.rounded === 1 ? 'a height' : 'heights'} may differ by up to 0.005 m.`);
  }
  if (offsets.blanked.length > 0) {
    const listed = offsets.blanked.slice(0, 5).map((b) => `${b.name} (typed ${b.text.replace(CONTROL, ' ').slice(0, 20)})`).join(', ');
    const more = offsets.blanked.length > 5 ? `, and ${offsets.blanked.length - 5} more` : '';
    const count = offsets.blanked.length;
    notes.push(`${count === 1 ? 'A build level offset was' : `${count} build level offsets were`} over 1000 m, which a box now refuses, so ${count === 1 ? 'it has' : 'they have'} been left blank and the heights show from the Soundvision origin: ${listed}${more}. ${locked ? 'Create a new revision, then type a figure again in the Edit box if the array is built at a level.' : 'Type a figure again in the Edit box if the array is built at a level.'}`);
  }
  if (offsets.unreadable > 0) {
    notes.push(`${offsets.unreadable === 1 ? 'A build level offset' : `${offsets.unreadable} build level offsets`} cannot be read under the rule of plain digits and a point, with at most two decimals, so ${offsets.unreadable === 1 ? 'its box is' : 'their boxes are'} red and the heights are hidden. ${locked ? 'Create a new revision, then type it again in the Edit box.' : 'Type it again in the Edit box.'}`);
  }
  const weights = weightsFor28(file);
  if (weights.moved.length > 0) notes.push(movedWeightsText(weights.moved));
  if (weights.dropped.length > 0) notes.push(droppedWeightsText(weights.dropped));
  return notes;
}
