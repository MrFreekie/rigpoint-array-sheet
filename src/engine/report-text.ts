// How much text of a report is kept. A report is read from a file the app did not make, so every piece of text is cut to a length that a
// real report never reaches. The saved file and the import hold the same limits, so a report that is read can always be saved.

import type { ParseResult, Problem } from './types';

/** The longest piece of text read from the PDF, and the longest line made from pieces. */
export const ITEM_TEXT_MAX = 500;
export const LINE_TEXT_MAX = 1000;
/** The longest document field, array name, configuration or bumper text. */
export const REPORT_TEXT_MAX = 200;
/** The most groups an array is kept in, and the longest group name (longer than the tuning keeps, which is 300). */
export const GROUPS_MAX = 100;
export const GROUP_NAME_MAX = 500;
/** The longest enclosure type and Panflex text. */
export const CABINET_TEXT_MAX = 100;
/** The longest warning title and message, and problem message. */
export const WARNING_TITLE_MAX = 300;
export const WARNING_MESSAGE_MAX = 1000;
export const PROBLEM_MESSAGE_MAX = 2000;

/** Line breaks and every other control character, which a report's names and messages never hold. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
const cut = (t: string, max: number): string => (t.length > max ? t.slice(0, max) : t).replace(CONTROL, ' ');

/**
 * The result with every piece of text cut to its limit and any control character in it turned into a space, and one check problem
 * added, saying so, when anything was cut. The result is returned as it came when nothing needed changing.
 */
export function capReportText(result: ParseResult): ParseResult {
  let cutAny = false;
  let changedAny = false;
  const keep = (t: string, max: number): string => {
    if (t.length > max) cutAny = true;
    const out = cut(t, max);
    if (out !== t) changedAny = true;
    return out;
  };
  const keepNull = (t: string | null, max: number): string | null => (t === null ? null : keep(t, max));
  const d = result.report.document;
  const document = {
    version: keepNull(d.version, REPORT_TEXT_MAX),
    author: keepNull(d.author, REPORT_TEXT_MAX),
    date: keepNull(d.date, REPORT_TEXT_MAX),
    fileName: keepNull(d.fileName, REPORT_TEXT_MAX),
    distanceUnit: keepNull(d.distanceUnit, REPORT_TEXT_MAX),
    weightUnit: keepNull(d.weightUnit, REPORT_TEXT_MAX),
  };
  const sources = result.report.sources.map((s) => {
    if (s.groups.length > GROUPS_MAX) cutAny = true;
    return {
      ...s,
      name: keep(s.name, REPORT_TEXT_MAX),
      groups: s.groups.slice(0, GROUPS_MAX).map((g) => keep(g, GROUP_NAME_MAX)),
      configuration: keepNull(s.configuration, REPORT_TEXT_MAX),
      bumper: keepNull(s.bumper, REPORT_TEXT_MAX),
      ...(s.fixations ? { fixations: s.fixations.map((f) => ({ ...f, name: keep(f.name, REPORT_TEXT_MAX) })) } : {}),
      cabinets: s.cabinets.map((c) => ({ ...c, type: keep(c.type, CABINET_TEXT_MAX), panflex: keepNull(c.panflex, CABINET_TEXT_MAX) })),
      warnings: s.warnings.map((w) => ({ ...w, severity: keep(w.severity, REPORT_TEXT_MAX), title: keep(w.title, WARNING_TITLE_MAX), message: keep(w.message, WARNING_MESSAGE_MAX) })),
    };
  });
  const problems: Problem[] = result.problems.map((p) => ({ ...p, source: keepNull(p.source, REPORT_TEXT_MAX), message: keep(p.message, PROBLEM_MESSAGE_MAX) }));
  if (!changedAny && !cutAny) return result;
  if (cutAny) problems.push({ level: 'check', source: null, message: 'Some text in the report was very long, or there were very many groups, and the extra was left out. Check the names and groups against the report.' });
  return { ...result, report: { document, sources }, problems };
}
