// The identity at the top of every pocket panel. Folded to A6, a panel is all you hold, so it must say
// whose it is: the app, the show, the Soundvision project, who made it and which revision it is.

import { approvalOf, clipApproval, NO_REVISION } from '../files/approval';
import { STATUS_LABELS, type Doc, type Status } from '../files/doc';
import { showDateText } from '../files/show-date';
import { REPLACED_LINE } from './small-print';

/**
 * What every output says of the sheet, as the minimum: the show, the venue, the status, the revision and the date of the revision.
 * The panel header, the card, the rigging summary, the plot, the DXF notes and the tuning sheet all take it from here.
 */
export interface Identity {
  show: string;
  venue: string;
  status: Status;
  /** As typed, or blank. */
  revision: string;
  /** The date the revision was made as YYYY-MM-DD, or blank. Set when a new revision is created. */
  revisionDate: string;
  /** True when a newer revision replaced this one: every output says so. */
  replaced: boolean;
}

export function identity(doc: Pick<Doc, 'job' | 'status' | 'revision' | 'revisionDate' | 'replaced'>): Identity {
  return { show: doc.job.show.trim(), venue: doc.job.venue.trim(), status: doc.status, revision: doc.revision.trim(), revisionDate: doc.revisionDate, replaced: doc.replaced };
}

/** The revision as typed with its date, "Rev B" or "Rev B, 23/10/2026". Blank when there is no revision. */
export const revisionText = (id: Pick<Identity, 'revision' | 'revisionDate'>): string =>
  id.revision === '' ? '' : [id.revision, showDateText(id.revisionDate)].filter(Boolean).join(', ');

/** The venue as every output prints it: "Venue: <typed>", or "Venue not typed". Soundvision does not state a venue, so no project name stands in its place. */
export const venueText = (venue: string): string => (venue.trim() === '' ? 'Venue not typed' : `Venue: ${venue.trim()}`);

/**
 * The status as every page prints it: "Draft", "Issued Rev B" or "Issued Rev B, 23/10/2026". An Issued sheet with no revision says
 * "Issued No revision", so the gap is printed. A Draft with none is just "Draft".
 */
export const statusText = (id: Pick<Identity, 'status' | 'revision' | 'revisionDate'>): string =>
  `${STATUS_LABELS[id.status]}${id.revision ? ` ${revisionText(id)}` : id.status === 'issued' ? ` ${NO_REVISION}` : ''}`;

/**
 * The status as a printed card carries it: the same as `statusText`, except that a Draft does not print the word, because the large
 * DRAFT mark on the card already says so. A Draft keeps its revision and date ("Rev B"), and a Draft with none prints nothing.
 */
export const cardStatusText = (id: Pick<Identity, 'status' | 'revision' | 'revisionDate'>): string =>
  id.status === 'draft' ? revisionText(id) : statusText(id);

/**
 * The date a printed card carries beside the show and the venue: the show date when one is typed, else the revision date, said to be
 * that, so it is never read as the date of the show, else that no date is typed. The date of the revision also stays beside the revision.
 */
export function identityDate(showDate: string, revisionDate: string): string {
  const shown = showDateText(showDate);
  if (shown) return shown;
  const revised = showDateText(revisionDate);
  return revised ? `Revision date ${revised}` : 'Date not typed';
}

export interface PanelHeader {
  /** e.g. "Draft Rev B". On a pocket card a Draft is only its revision ("Rev B"), or blank (`cardStatusText`). */
  status: string;
  /** "Approved by ..." with the date, as typed, or blank. Printed beside the status, to the right of the details. */
  approval: string;
  /** The show (the Soundvision project when none was typed), then the venue as "Venue: <typed>" or "Venue not typed". */
  title: string;
  /** Show date, project (if it is not already the title), engineer and company, with the empty ones left out. */
  details: string;
  /** "Soundvision Z zero: ..." or blank. Never part of `details`, so it is never cut short: a pocket card carries it on a line of its own, and the tuning sheet too. */
  zero: string;
  /** "This revision was replaced by a newer one." when it was, else blank. A line of its own like the Soundvision Z zero, so it is shown in full. */
  replaced?: string;
}

/** The Soundvision Z zero as a line of its own, or blank when none is typed. */
export const zAxisZeroLine = (text: string): string => (text.trim() === '' ? '' : `Soundvision Z zero: ${text.trim()}`);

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

/** The line that says a newer revision replaced this one, or blank. */
export const replacedLine = (doc: Pick<Doc, 'replaced'>): string => (doc.replaced ? REPLACED_LINE : '');

/** The show as a panel header names it: the one typed, else the Soundvision project, else the PDF's own name. */
export const showName = (doc: Doc): string => identity(doc).show || projectName(doc) || doc.sourceName;

/**
 * The header of a panel. The Soundvision project name, which is the report's file name, is in the details line, unless `withProject` is
 * false, as on the pocket cards, which carry no file name. The title still falls back to it when no show is typed.
 */
export function panelHeader(doc: Doc, withProject = true): PanelHeader {
  const project = projectName(doc);
  const id = identity(doc);
  const show = showName(doc);
  const title = `${show} · ${venueText(id.venue)}`;
  return {
    status: statusText(id),
    approval: approvalOf(doc),
    title,
    details: [showDateText(doc.job.showDate), withProject && project !== show ? project : '', doc.job.engineer.trim(), doc.job.company.trim()].filter(Boolean).join(' · '),
    zero: zAxisZeroLine(doc.job.zAxisZero),
    replaced: replacedLine(doc),
  };
}

/** The header of a pocket card: the identity at the top, then the details with no date and no file name, since the identity has the date. */
export interface CardHeader extends PanelHeader {
  /** The show, the venue and the date, three parts that stay whole, set bold in up to two lines. */
  identity: string[];
}

export function cardHeader(doc: Doc): CardHeader {
  const head = panelHeader(doc, false);
  const id = identity(doc);
  return {
    ...head,
    status: cardStatusText(id),
    identity: [showName(doc), venueText(id.venue), identityDate(doc.job.showDate, doc.revisionDate)],
    details: [doc.job.engineer.trim(), doc.job.company.trim()].filter(Boolean).join(' · '),
  };
}
