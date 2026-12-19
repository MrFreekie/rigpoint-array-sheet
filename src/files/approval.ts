// Who approved the sheet and when. Both are typed by the person who made it and kept in the file beside the status. They are a
// record of what that person entered. The app does not check them and they are not a rigging approval.

import { showDateText } from './show-date';

/** The longest name the file accepts in "Approved by". */
export const APPROVED_BY_MAX = 60;

/** The statuses that carry the approval: a Draft never does. Superseded keeps it, as a record of who approved the file then. */
const SHOWS_APPROVAL = new Set(['issued', 'approved', 'superseded']);

/**
 * The approval line of a file, or blank. A Draft never prints one, whatever is typed: the name and date stay in the file and in the
 * boxes, and show again when the status is Issued, Approved or Superseded. Every output takes the line from here.
 */
export function approvalOf(doc: { status: string; approvedBy: string; approvedOn: string }): string {
  return SHOWS_APPROVAL.has(doc.status) ? approvalText(doc.approvedBy, doc.approvedOn) : '';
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
