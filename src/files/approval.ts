// Who approved the sheet and when. Both are typed by the person who made it and kept in the file beside the status. They are a
// record of what that person entered. The app does not check them and they are not a rigging approval.

import { showDateText } from './show-date';

/** The longest name the file accepts in "Approved by". */
export const APPROVED_BY_MAX = 60;

/** The statuses that carry the approval: a Draft never does. */
const SHOWS_APPROVAL = new Set(['issued']);

/** What every output prints in the status line of an Issued sheet that names no approver. */
export const APPROVER_NOT_STATED = 'Approver not stated';

/** What every output prints where the revision shows on an Issued sheet that has none. */
export const NO_REVISION = 'No revision';

/**
 * The approval line of a file, or blank. A Draft never prints one, whatever is typed: the name and date stay in the file and in the
 * boxes, and show again when the status is Issued. An Issued sheet with no name says "Approver not stated" (with the date, when
 * one is typed), so a gap is printed and never left as a blank. Every output takes the line from here.
 */
export function approvalOf(doc: { status: string; approvedBy: string; approvedOn: string }): string {
  if (!SHOWS_APPROVAL.has(doc.status)) return '';
  if (doc.approvedBy.trim() !== '') return approvalText(doc.approvedBy, doc.approvedOn);
  const date = showDateText(doc.approvedOn);
  return date ? `${APPROVER_NOT_STATED}, ${date}` : APPROVER_NOT_STATED;
}

/** What an Issued sheet lacks: the revision, the approver, or both. A Draft lacks nothing, because it is not good to build. */
export function issuedGaps(doc: { status: string; revision: string; approvedBy: string }): { revision: boolean; approver: boolean } {
  const issued = SHOWS_APPROVAL.has(doc.status);
  return { revision: issued && doc.revision.trim() === '', approver: issued && doc.approvedBy.trim() === '' };
}

/**
 * The sentence the warning before an Issued file is chosen names the gaps with, or blank when there are none. The sheet prints the
 * gap, so the sentence says what it will print.
 */
export function issuedGapsText(gaps: { revision: boolean; approver: boolean }): string {
  if (gaps.revision && gaps.approver) return `No revision is typed and Approved by is blank, so the printed sheet will say "${NO_REVISION}" and "${APPROVER_NOT_STATED}".`;
  if (gaps.revision) return `No revision is typed, so the printed sheet will say "${NO_REVISION}".`;
  if (gaps.approver) return `Approved by is blank, so the printed sheet will say "${APPROVER_NOT_STATED}".`;
  return '';
}

/**
 * The line shortened to what `fits`, by cutting the name and keeping "Approved by" and the date whole: a date cut off by an
 * ellipsis would read as another date. Every page that has too little room for the line goes through here.
 */
export function clipApproval(text: string, fits: (text: string) => boolean): string {
  if (fits(text)) return text;
  const m = /^(Approved by )(.*?)(, \d{2}\/\d{2}\/\d{4})?$/.exec(text);
  if (!m) return text;
  const [, lead = '', full = '', date = ''] = m;
  let name = full;
  while (name.length > 1 && !fits(`${lead}${name.trimEnd()}…${date}`)) name = name.slice(0, -1);
  return `${lead}${name.trimEnd()}…${date}`;
}

/**
 * The line the pages print beside the status: "Approved by Sam Example, 23/10/2026", "Approved by Sam Example" or
 * "Approved 23/10/2026". Blank when neither is typed. A date that is not a real date is left out.
 */
export function approvalText(by: string, on: string): string {
  const name = by.trim();
  const date = showDateText(on);
  if (name && date) return `Approved by ${name}, ${date}`;
  if (name) return `Approved by ${name}`;
  return date ? `Approved ${date}` : '';
}
