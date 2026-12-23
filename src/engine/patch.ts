// The cable patch plan: for each enclosure row of an array, a feeder (a multicore, loom or bundle cable number), a way, an Amp IP and an
// amp Output, each a short piece of text or a choice. It is notes only. Nothing here counts feeders or ways, checks them against anything,
// warns about a repeat or a gap, or works out a load or a length. A single digit of a feeder or a way also shows as a colour chip, the
// resistor code, so it can be read across a stage. The Amp IP is a loose device number (1 to 254, or two of them joined by a point), not
// a checked network address.

import { matchByName } from './compare';
import type { Report } from './types';

/** The longest feeder or way, in characters. A value of this length such as MC12-3 or LOOM12 fits the Feeder and Way columns of a pocket card at 7 pt; a run of the widest capitals does not and is cut with an ellipsis. */
export const PATCH_MAX = 6;

/** The ten digits that have a colour chip, in the order of the resistor code. */
export const PATCH_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;
export type PatchDigit = (typeof PATCH_DIGITS)[number];
/** A feeder or a way as typed: up to PATCH_MAX characters, or blank for nothing typed. */
export type PatchValue = string;

/** True when `text` is one of the ten digits that have a colour chip. */
export const isPatchDigit = (text: string): text is PatchDigit => (PATCH_DIGITS as readonly string[]).includes(text);

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;

/** Cut to `PATCH_MAX` characters without leaving half of a character that takes two. */
const cut = (text: string): string => {
  const out = text.slice(0, PATCH_MAX);
  const last = out.charCodeAt(out.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? out.slice(0, -1) : out;
};

/** A feeder or a way as it is being typed: no control characters, no space at the start, at most PATCH_MAX characters. A space at the end stays so the next character can follow it. */
export const typedPatch = (text: string): string => cut(text.replace(CONTROL, '').replace(/^\s+/, ''));

/** A feeder or a way as it is kept, printed and saved: what is typed with no space at either end. */
export const cleanPatch = (text: string): string => cut(text.replace(CONTROL, '').trim()).trim();

/** The outputs of an amp that a row can be set to, in the order the box lists them. A blank means none chosen. */
export const AMP_OUTPUTS = ['A', 'B', 'C', 'D', 'AB', 'CD', 'ABC', 'BCD', 'ABCD'] as const;
export type AmpOutput = (typeof AMP_OUTPUTS)[number] | '';

/** True when `text` is blank or one of the outputs. */
export const isAmpOutput = (text: string): text is AmpOutput => text === '' || (AMP_OUTPUTS as readonly string[]).includes(text);

/** The most characters of an Amp IP as it is typed, so a pasted full address stays whole and shows red, and the most that is saved. */
export const AMP_IP_TYPING_MAX = 15;
export const AMP_IP_MAX = 7;
/** The lowest and the highest figure of either part of an Amp IP. */
export const AMP_IP_LOW = 1;
export const AMP_IP_HIGH = 254;

/** The most characters of the prefix printed before an Amp IP, and the characters it may hold. */
export const AMP_PREFIX_MAX = 16;
const AMP_PREFIX_TEXT = /^[A-Za-z0-9.:-]*$/;
/** True when `text` can be the prefix: up to 16 letters, digits, points, hyphens and colons, or blank. */
export const isValidAmpPrefix = (text: string): boolean => text.length <= AMP_PREFIX_MAX && AMP_PREFIX_TEXT.test(text);
/** The usual prefix, and the figure of a show that has none set. */
export const AMP_PREFIX_DEFAULT = '192.168.';

/** An Amp IP as it is being typed: no control characters, no space at the start, at most AMP_IP_TYPING_MAX characters. */
export const typedAmpIp = (text: string): string => text.replace(CONTROL, '').replace(/^\s+/, '').slice(0, AMP_IP_TYPING_MAX);

/** An Amp IP as it is kept: what is typed with no space at either end. */
export const cleanAmpIp = (text: string): string => text.replace(CONTROL, '').trim().slice(0, AMP_IP_TYPING_MAX);

const AMP_IP_SHAPE = /^\d{1,3}(\.\d{1,3})?$/;
const inRange = (part: string): boolean => Number(part) >= AMP_IP_LOW && Number(part) <= AMP_IP_HIGH;

/**
 * What an Amp IP box holds. 'blank' for nothing, 'ok' for a figure that is used: one part or two joined by a point, each 1 to 254, with
 * leading zeros allowed and printed as typed. 'partial' for a start such as 12. that may still become one (judged only when the box is
 * left). Anything else is 'refused', and the box counts as blank. No subnet, duplicate or gap is checked: it is a loose device number.
 */
export function checkAmpIp(text: string): 'blank' | 'ok' | 'partial' | 'refused' {
  const t = text.trim();
  if (t === '') return 'blank';
  if (/^\d{1,3}\.$/.test(t)) return inRange(t.slice(0, -1)) ? 'partial' : 'refused';
  return AMP_IP_SHAPE.test(t) && t.split('.').every(inRange) ? 'ok' : 'refused';
}

/** True when the text is blank or an Amp IP that is used. */
export const isValidAmpIp = (text: string): boolean => {
  const state = checkAmpIp(text);
  return state === 'blank' || state === 'ok';
};

/** The Amp IP that counts: what is typed when it is used, blank when it is blank or refused. */
export const ampIpOf = (text: string): string => (checkAmpIp(text) === 'ok' ? text.trim() : '');

/** The sentence beside an Amp IP the sheet cannot use, which says what it does instead. */
export function ampIpMessage(label: string, text: string): string {
  return `${label}: "${text.trim()}" cannot be used. Type a number from ${AMP_IP_LOW} to ${AMP_IP_HIGH}, or two joined by a point, such as 12 or 1.12. This box counts as blank.`;
}

/** The enclosure row of the cable patch: the feeder, the way, the Amp IP as typed and the amp Output. */
export interface PatchRow {
  feeder: PatchValue;
  way: PatchValue;
  /** The Amp IP as typed. A refused one stays here, red, and counts as blank everywhere else and in the saved file. */
  ip: string;
  output: AmpOutput;
}

export type PatchField = keyof PatchRow;

/** What a box of one field holds, as it is kept while it is being typed. An output that is not in the list is none. */
export function typedPatchField(field: PatchField, text: string): string {
  if (field === 'ip') return typedAmpIp(text);
  if (field === 'output') return isAmpOutput(text) ? text : '';
  return typedPatch(text);
}

/** The rows as they are kept, printed and saved. A refused Amp IP is saved blank. */
export const cleanPatchRows = (rows: readonly PatchRow[]): PatchRow[] =>
  rows.map((r) => ({ feeder: cleanPatch(r.feeder), way: cleanPatch(r.way), ip: ampIpOf(r.ip), output: isAmpOutput(r.output) ? r.output : '' }));

const EMPTY_PATCH_ROW: PatchRow = { feeder: '', way: '', ip: '', output: '' };

/** True when a row has a feeder, a way, an Amp IP that is used or an output. */
const patchRowUsed = (r: PatchRow): boolean => cleanPatch(r.feeder) !== '' || cleanPatch(r.way) !== '' || ampIpOf(r.ip) !== '' || r.output !== '';

/** True when any row of a patch has a feeder, a way, an Amp IP that is used or an output. */
export const patchUsed = (rows: readonly PatchRow[]): boolean => rows.some(patchRowUsed);

/** True when any row of a patch has an Amp IP that is used or an output: the two columns print only then. */
export const ampUsed = (rows: readonly PatchRow[]): boolean => rows.some((r) => ampIpOf(r.ip) !== '' || r.output !== '');

/** The colour of a digit: the chip behind it, the text on the chip, and an outline for a chip that would vanish on white paper. */
export interface PatchColour {
  name: string;
  fill: string;
  text: string;
  outline: string | null;
}

/**
 * The resistor colour code. The shades are chosen so that, ordered from dark to light by printer luma, the ten chips rise in
 * steps of at least 20 out of 255, which keeps them apart in a black and white print, and so that the digit on every chip is
 * easy to read. docs/development.md has the figures and a test holds them.
 */
export const PATCH_COLOURS: Record<PatchDigit, PatchColour> = {
  '1': { name: 'brown', fill: '#3f1d08', text: '#ffffff', outline: null },
  '2': { name: 'red', fill: '#ec4444', text: '#000000', outline: null },
  '3': { name: 'orange', fill: '#ffa640', text: '#000000', outline: null },
  '4': { name: 'yellow', fill: '#fff040', text: '#000000', outline: null },
  '5': { name: 'green', fill: '#40c050', text: '#000000', outline: null },
  '6': { name: 'blue', fill: '#1840c0', text: '#ffffff', outline: null },
  '7': { name: 'violet', fill: '#8438c8', text: '#ffffff', outline: null },
  '8': { name: 'grey', fill: '#cccccc', text: '#000000', outline: null },
  '9': { name: 'white', fill: '#ffffff', text: '#000000', outline: '#000000' },
  '0': { name: 'black', fill: '#000000', text: '#ffffff', outline: null },
};

/** The luma a black and white printer is taken to give a colour, 0 to 255: 0.299 R + 0.587 G + 0.114 B. */
export function printerLuma(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

/** The digits ordered from the darkest chip to the lightest. */
export const PATCH_LUMA_ORDER: readonly PatchDigit[] = ['0', '1', '6', '7', '2', '5', '3', '8', '4', '9'];

/** A saved patch fitted to `rows` enclosures: short lists are padded with blanks, long ones cut. Used only for display. */
export function fitPatch(patch: readonly PatchRow[] | undefined, rows: number): PatchRow[] {
  return Array.from({ length: rows }, (_, i) => ({ ...EMPTY_PATCH_ROW, ...patch?.[i] }));
}

/** The column titles of the two patch columns, on the screen card, the print view, the PDF and the PNG. They are the ones with a colour chip and a pencil box. */
export const PATCH_COLUMNS = ['Feeder', 'Way'] as const;
export const isPatchColumn = (title: string): boolean => (PATCH_COLUMNS as readonly string[]).includes(title);

/**
 * True for an array of L Series enclosures only (L1, L1D, L2, L2D), which take a feeder and no way (owner's ruling, 2026-12-23). Its
 * table has no Way column. A way already in the file is kept, never printed.
 */
export const hasNoWay = (types: readonly string[]): boolean => types.length > 0 && types.every((t) => NO_WAY_TYPE.test(t));
const NO_WAY_TYPE = /^L[12]D?$/;

/** The titles of the Amp IP and Output columns. The printed cards show them only when something is typed in either. */
export const AMP_COLUMNS = ['Amp IP', 'Output'] as const;
/** True for every column of typed notes: Feeder, Way, Amp IP and Output. A cell of one is cut, never wrapped. */
export const isNoteColumn = (title: string): boolean => isPatchColumn(title) || (AMP_COLUMNS as readonly string[]).includes(title);

/** What follows from Update from PDF: the patches that carry over, by position in the new report, and the ones that cannot. */
interface TrackedPatches {
  kept: Record<number, PatchRow[]>;
  reset: { array: string; rows: number; wasRows: number; nowRows: number }[];
}

/**
 * Update from PDF keeps an array's patch, row for row, when the array of the same name still has the same number of
 * enclosures. When the count differs the rows cannot be matched with any confidence, so that array's patch is cleared and
 * listed. An array that has no patch set, or that the new PDF no longer has, is not listed.
 */
export function trackPatches(saved: Report, next: Report, patches: Readonly<Record<number, readonly PatchRow[]>>): TrackedPatches {
  const map = matchByName(saved, next);
  const kept: Record<number, PatchRow[]> = {};
  const reset: TrackedPatches['reset'] = [];
  for (const [key, rows] of Object.entries(patches)) {
    const i = Number(key);
    const j = map.get(i);
    if (j === undefined || !patchUsed(rows)) continue;
    const was = saved.sources[i]?.cabinets.length ?? 0;
    const now = next.sources[j]?.cabinets.length ?? 0;
    if (was === now) kept[j] = fitPatch(rows, now);
    else reset.push({ array: saved.sources[i]?.name ?? '', rows: rows.filter(patchRowUsed).length, wasRows: was, nowRows: now });
  }
  return { kept, reset };
}
