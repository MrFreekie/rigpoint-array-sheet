// What format 28 changed in the data of a file saved before it, written once so that the upgrade step (migrations.ts) and the notes the
// person reads (older-files.ts) cannot disagree. Every function reads a file that may be of any older version, or damaged, and
// changes nothing it cannot read.
//
// The build level offset is typed for each array only. Before, a default for every array stood in for an array with none of its own.
// A weight typed once applies to both sides of a mirrored pair, whether or not the mirror is shown.

import { settleMirrorWeights, type WeightMove } from '../engine/mirror-weights';
import { findMirrors } from '../engine/symmetry';
import { OFFSET_LIMIT } from '../engine/typed-limits';
import type { ArraySource } from '../engine/types';
import { MAX_SOURCES } from './limits';

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The report's sources, or undefined when the file does not hold a list of them. */
function sourcesOf(file: Loose): ArraySource[] | undefined {
  const report = file['report'];
  const sources = isObject(report) ? report['sources'] : undefined;
  return Array.isArray(sources) ? (sources as ArraySource[]) : undefined;
}

/** The positions of the arrays the file has deleted. */
function deletedOf(file: Loose): Set<number> {
  const deleted = Array.isArray(file['deleted']) ? file['deleted'] : [];
  return new Set(deleted.flatMap((d, i) => (d === true ? [i] : [])));
}

/**
 * The mirrored pairs of the report as the sheet found them: each array to show, to its mirror image. Deleted arrays are left out of
 * pairing, as the sheet leaves them out. A report that cannot be read has none, and nothing is paired.
 */
function mirrorPairsOf(file: Loose): Map<number, number> {
  const sources = sourcesOf(file);
  // The check of the file comes after the upgrade, so a hostile file must not be allowed to make the pairing slow.
  if (!sources || sources.length > MAX_SOURCES) return new Map();
  const gone = deletedOf(file);
  try {
    return findMirrors(sources, gone);
  } catch {
    return new Map();
  }
}

// The reader of a build level offset before the plain-digit rule, frozen as it was: a comma for the point, a trailing "m" or "metres",
// any number of decimals. It is used only to read what an older file holds, and is never to be changed.
const METRES_WORD = /\s*(?:m|metres?|meters?)$/i;

/**
 * The longest text of an offset that the earlier reader is asked to read. A real figure, with its unit, is far shorter, and the word
 * pattern above backtracks over every space of a long run of them, so a longer text is never read: it is left as typed and opens red.
 */
const READ_MAX = 20;

function readBefore28(text: string): string {
  if (text.length > READ_MAX) return text;
  let t = text.trim().replace(/−/g, '-');
  const figure = t.replace(METRES_WORD, '').trimEnd();
  if (figure !== '' && figure !== '-') t = figure;
  if ((t.match(/[.,]/g) ?? []).length === 1) t = t.replace(',', '.');
  return t;
}

/** The metres an older file's offset text reads as, or null when it is not a number. Blank is 0. */
function figureBefore28(text: string): number | null {
  if (text.length > READ_MAX) return null;
  const t = readBefore28(text);
  if (t === '') return 0;
  return /^-?\d+(?:\.\d+)?$/.test(t) ? Number(t) : null;
}

/** What the plain-digit rule takes for an offset: digits and a point, at most 4 whole digits and 2 decimals, a minus allowed. */
const PLAIN_OFFSET = /^-?\d{1,4}(\.\d{1,2})?$/;

export interface OffsetChanges {
  /** The offsets of the file as the new format holds them, or what the file held when it was not a list of text. */
  offsets: unknown;
  /** The text of the offset for every array that was blank and has taken it. */
  copiedFrom: string;
  /** How many arrays took it. Arrays the file has deleted took it too, and are not counted, as no one sees them. */
  copied: number;
  /** How many offsets were rewritten as a plain figure (1,5 is 1.5, 0.3 m is 0.3). */
  rewritten: number;
  /** How many offsets had more than two decimals and were rounded to two (0.125 is 0.13). */
  rounded: number;
  /** How many offsets stay as typed because no one can read them: they open red. */
  unreadable: number;
  /** The offsets of arrays the file has not deleted that were over the limit of the box, and so are blank now: the array and what was typed. */
  blanked: { name: string; text: string }[];
}

/** What an array of an older file is called on its sheet: the title typed for it, else the name in the report. */
function arrayNameOf(file: Loose, i: number): string {
  const titles = file['titles'];
  const title = Array.isArray(titles) && typeof titles[i] === 'string' ? titles[i].trim() : '';
  const name = sourcesOf(file)?.[i]?.name;
  return title || (typeof name === 'string' ? name : `Array ${i + 1}`);
}

/**
 * The offsets of a file for format 28. A blank offset takes the one that was typed for every array, unless the array's mirror has its
 * own, which the array used before and uses now, so no height changes. Text the plain-digit rule refuses and the earlier reader read
 * becomes a plain figure, and one with more than two decimals is rounded to two, so the heights are never hidden and printing is never
 * blocked on a file that cannot be edited. A figure over the limit of the box (1000 m) is blank, so the heights show from the Soundvision
 * origin and nothing opens red that cannot be mended on a read-only file; the arrays and the figures are listed in the notes. Text no one can read stays as typed and opens red.
 */
export function offsetsFor28(file: Loose): OffsetChanges {
  const typed = file['offsets'];
  const job = file['job'];
  const fallback = isObject(job) && typeof job['default_offset'] === 'string' ? job['default_offset'] : '';
  const unchanged: OffsetChanges = { offsets: typed, copiedFrom: '', copied: 0, rewritten: 0, rounded: 0, unreadable: 0, blanked: [] };
  if (!Array.isArray(typed) || !typed.every((t) => typeof t === 'string')) return unchanged;
  const own = typed as string[];
  const pairs = mirrorPairsOf(file);
  const gone = deletedOf(file);
  const partner = new Map<number, number>();
  for (const [shown, mirror] of pairs) {
    partner.set(shown, mirror);
    partner.set(mirror, shown);
  }
  let copied = 0;
  let rewritten = 0;
  let rounded = 0;
  let unreadable = 0;
  let defaultRounded = false;
  const blanked: OffsetChanges['blanked'] = [];
  const offsets = own.map((text, i) => {
    let t = text;
    let taken = false;
    if (t.trim() === '') {
      const other = partner.get(i);
      if (fallback.trim() === '' || (other !== undefined && (own[other] ?? '').trim() !== '')) return '';
      t = fallback;
      taken = true;
    }
    const figure = figureBefore28(t);
    // Over the limit of the box: the box would open red and a read-only file could not mend it, so it is blank.
    if (figure !== null && Math.abs(figure) > OFFSET_LIMIT.hard) {
      if (!gone.has(i)) blanked.push({ name: arrayNameOf(file, i), text: t.trim() });
      return '';
    }
    if (taken && !gone.has(i)) copied++;
    if (PLAIN_OFFSET.test(t.trim())) return t;
    // toFixed rounds the exact figure, so a tie goes away from zero on either side of it, and -0 is written as 0.
    const plain = figure === null ? '' : String(Number(figure.toFixed(2)));
    if (figure !== null && PLAIN_OFFSET.test(plain)) {
      // A default copied to many arrays is one figure copied to many places, counted by the copy note. Rewriting it changes no height, so only
      // an offset the person typed is counted as a rewrite, and a rounding of the default is counted once, however many arrays took it.
      if (!gone.has(i)) {
        if (Number(plain) !== figure && (!taken || !defaultRounded)) {
          rounded++;
          if (taken) defaultRounded = true;
        } else if (Number(plain) === figure && !taken) rewritten++;
      }
      return plain;
    }
    if (!gone.has(i)) unreadable++;
    return t;
  });
  return { offsets, copiedFrom: fallback.trim(), copied, rewritten, rounded, unreadable, blanked };
}

export interface WeightChanges {
  /** The additional weights of the file as the new format holds them, or what the file held when it was not a list of pairs of text. */
  extra_weight: unknown;
  /** The weights typed on a mirror image that moved to the array shown. */
  moved: WeightMove[];
  /** The names of the mirror images whose typed weight was dropped, because the array shown had a different one. */
  dropped: string[];
}

/**
 * The additional weights of a file for format 28. A weight is typed once for a pair of mirror images, on the array that is shown
 * (settleMirrorWeights, which the sheet also runs when an array is restored or a newer PDF is read).
 */
export function weightsFor28(file: Loose): WeightChanges {
  const held = file['extra_weight'];
  const unchanged: WeightChanges = { extra_weight: held, moved: [], dropped: [] };
  const sources = sourcesOf(file);
  const isPair = (v: unknown): v is { front: string; rear: string } => isObject(v) && typeof v['front'] === 'string' && typeof v['rear'] === 'string';
  if (!sources || !Array.isArray(held) || held.length !== sources.length || !held.every(isPair)) return unchanged;
  const settled = settleMirrorWeights(sources, mirrorPairsOf(file), held);
  return { extra_weight: settled.weights, moved: settled.moved, dropped: settled.dropped };
}
