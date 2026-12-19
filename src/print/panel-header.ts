// The identity at the top of every pocket panel. Folded to A6, a panel is all you hold, so it must say
// whose it is: the app, the show, the Soundvision project, who made it and which revision it is.

import { approvalOf, clipApproval } from '../files/approval';
import { STATUS_LABELS, type Doc, type Status } from '../files/doc';
import { showDateText } from '../files/show-date';

/** The status as every page prints it: "Draft", or "Issued Rev B". */
export const statusText = (status: Status, revision: string): string => `${STATUS_LABELS[status]}${revision ? ` Rev ${revision}` : ''}`;

export interface PanelHeader {
  /** e.g. "Draft Rev B". */
  status: string;
  /** "Approved by ..." with the date, as typed, or blank. Printed beside the status, to the right of the details. */
  approval: string;
  /** The show and venue, or the Soundvision project when neither was typed. */
  title: string;
  /** Show date, project (if it is not already the title), engineer and company, with the empty ones left out. */
  details: string;
  /** "Z-axis zero: ..." or blank. Never part of `details`, so it is never cut short: a pocket card carries it on a line of its own, and the tuning sheet too. */
  zero: string;
}

/** The Z-axis zero as a line of its own, or blank when none is typed. */
export const zAxisZeroLine = (text: string): string => (text.trim() === '' ? '' : `Z-axis zero: ${text.trim()}`);

/** The most of a panel's header line the approval may take. The details at its left are cut to the rest. */
const APPROVAL_SHARE = 0.7;

/**
 * The approval as a panel header or the tuning sheet prints it on a line `widthPt` wide at `size` points: whole when it fits in its
 * share of the line, else with the name cut and the date kept. `measure` gives the width of a text in points. The print view and the PDF both use it.
 */
export function fitApproval(approval: string, widthPt: number, measure: (text: string) => number): string {
  return approval === '' ? '' : clipApproval(approval, (t) => measure(t) <= widthPt * APPROVAL_SHARE);
}

/** The status with the approval after it, as the line under the heading of the rigging summary carries it. */
export const statusWithApproval = (header: Pick<PanelHeader, 'status' | 'approval'>): string => [header.status, header.approval].filter(Boolean).join(' · ');

export function projectName(doc: Doc): string {
  return (doc.result.report.document.fileName ?? '').replace(/\.xmlp$/i, '').trim();
}

export function panelHeader(doc: Doc): PanelHeader {
  const project = projectName(doc);
  const title = [doc.job.show.trim(), doc.job.venue.trim()].filter(Boolean).join(' · ') || project || doc.sourceName;
  return {
    status: statusText(doc.status, doc.revision),
    approval: approvalOf(doc),
    title,
    details: [showDateText(doc.job.showDate), project !== title ? project : '', doc.job.engineer.trim(), doc.job.company.trim()].filter(Boolean).join(' · '),
    zero: zAxisZeroLine(doc.job.zAxisZero),
  };
}
