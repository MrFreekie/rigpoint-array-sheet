// A file from an older version was written under looser rules than the ones a file is held to now. Opening it must not fail on
// something the app itself once let the person type or read, so the text that no longer passes is mended first, and the person is told.

import { capReportText } from '../engine/report-text';
import type { ParseResult } from '../engine/types';
import { FORMAT_VERSION } from '../schema/array-file';
import { isCloudUrl } from './cloud-url';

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
 * pickup of a cable bridge, which the labels no longer take, is counted. Files of the current version, and anything that is not a file,
 * are returned as they are.
 */
export function mendOlderFile(raw: unknown): Mended {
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
  if (spaced) notes.push('A line break or other control character in the text of this file was replaced with a space.');
  if (cut) notes.push('Some text of the report in this file was very long, or had control characters, and has been cut or mended. Check the names against the report.');
  if (names > 0) notes.push(`${names === 1 ? 'The name' : `${names} names`} typed for ${names === 1 ? 'a cable bridge pickup' : 'cable bridge pickups'} ${names === 1 ? 'is' : 'are'} not kept. Pickups are now labelled with the Cable bridges prefix and a number, set in Settings.`);
  return { file, notes };
}
