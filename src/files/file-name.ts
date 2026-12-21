import { isShowDate } from './show-date';

// Suggested names for saved files, e.g. "2026-11-15 - Main stage - Example Theatre (Rev B 2026-11-20).arraysheet.json".

const FILE_SUFFIX = '.arraysheet.json';

/** Removes characters that Windows, macOS or Linux would not accept in a file name. Blank when nothing is left. */
function cleanName(text: string, max: number): string {
  // Cut first, with room for what is stripped: the patterns below slow down badly on a very long run of dots or spaces.
  const cleaned = Array.from(text.slice(0, max * 4))
    .map((ch) => (ch.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(ch) ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, max)
    .trim();
  return cleaned;
}

/** Removes characters that Windows, macOS or Linux would not accept in a file name, and names a file with nothing left "Array sheet". */
export function safeName(text: string, max = 80): string {
  return cleanName(text, max) || 'Array sheet';
}

/** A card image: the show, the array and, when the sheet has a revision, the revision with its date, as the other exports are named. */
export function suggestedImageName(show: string, array: string, revision = '', dated?: string): string {
  return `${safeName(show.replace(/\.xmlp$/i, ''))} - ${safeName(array)}${revisionSuffix(revision, dated)}.png`;
}

/** The longest name a saved file is suggested with, before its revision and extension. */
const NAME_MAX = 160;

/** Today as YYYY-MM-DD, in the person's own time zone. */
export function localDateText(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The date a file name carries after the revision: the revision date when the sheet has one, else today's. */
export function nameDate(revisionDate: string, now: Date = new Date()): string {
  return isShowDate(revisionDate) ? revisionDate : localDateText(now);
}

/**
 * The name a document is saved under, before the revision: the show date as YYYY-MM-DD, the show name and the venue, each left
 * out when blank, joined by " - ". `fallback` stands in for a blank show name.
 */
export function fileTitle(job: { show: string; venue: string; showDate: string }, fallback: string): string {
  const parts = [isShowDate(job.showDate) ? job.showDate : '', job.show.trim() || fallback, job.venue.trim()].map((t) => t.replace(/\.xmlp$/i, '').trim());
  return parts
    .filter((t) => t !== '')
    .map((t) => safeName(t))
    .join(' - ');
}

/** The revision as it follows the name, as typed: " (Rev C 2026-11-15)" with its date, or " - Rev C" when no day is given. */
function revisionSuffix(revision: string, dated?: string): string {
  // A revision made only of characters a file name cannot hold leaves nothing to add.
  const typed = cleanName(revision, 80);
  if (typed === '') return '';
  return dated ? ` (${typed} ${dated})` : ` - ${typed}`;
}

const baseOf = (title: string) => safeName(title.replace(/\.xmlp$/i, ''), NAME_MAX);

export function suggestedPdfName(title: string, revision: string, dated?: string): string {
  return `${baseOf(title)}${revisionSuffix(revision, dated)}.pdf`;
}

export function suggestedFileName(title: string, revision: string, dated?: string): string {
  return `${baseOf(title)}${revisionSuffix(revision, dated)}${FILE_SUFFIX}`;
}

export function suggestedDxfName(title: string, revision: string, dated?: string): string {
  return `${baseOf(title)}${revisionSuffix(revision, dated)}.dxf`;
}

/** The rigging plot as a PNG: the name, the revision and "Rigging plot". */
export function suggestedPlotImageName(title: string, revision: string, dated?: string): string {
  return `${baseOf(title)}${revisionSuffix(revision, dated)} - Rigging plot.png`;
}

/** The rigging plot and the rigging summary as a PDF: the name, the revision and "Rigging plot". */
export function suggestedPlotPdfName(title: string, revision: string, dated?: string): string {
  return `${baseOf(title)}${revisionSuffix(revision, dated)} - Rigging plot.pdf`;
}

/** The tuning sheet: the name, the revision and "Tuning sheet", as a PDF or a PNG. */
export function suggestedTuningName(title: string, revision: string, extension: 'pdf' | 'png', dated?: string): string {
  return `${baseOf(title)}${revisionSuffix(revision, dated)} - Tuning sheet.${extension}`;
}
