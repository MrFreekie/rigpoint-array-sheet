import { APPROVED_BY_MAX } from '../files/approval';
import { REVISION_MAX } from '../files/revision';
import { showDateText } from '../files/show-date';
import { REPLACED_LINE } from '../print/small-print';
import { plain } from './plain';
import { STATUS_LABELS, STATUSES, type Doc, type Job, type Status } from './document';

interface Props {
  doc: Doc;
  locked: boolean;
  onJob: (patch: Partial<Job>) => void;
  onStatus: (status: Status) => void;
  onRevision: (revision: string) => void;
  onApproval: (patch: { approvedBy?: string; approvedOn?: string }) => void;
}

/** The id of the revision box, so Create new revision can put the cursor in it when the revision has to be typed. */
export const REVISION_INPUT_ID = 'job-revision';

/** The details a printed fly sheet carries that the PDF does not hold. */
export function JobForm({ doc, locked, onJob, onStatus, onRevision, onApproval }: Props) {
  return (
    <section className="panel" aria-labelledby="job-heading">
      <h2 id="job-heading">Show details</h2>
      <div className="form-grid">
        <label className="field">
          <span>Show</span>
          <input type="text" value={doc.job.show} disabled={locked} onChange={(e) => onJob({ show: e.target.value })} autoComplete="off" />
        </label>
        <label className="field">
          <span>Venue</span>
          <input type="text" value={doc.job.venue} disabled={locked} onChange={(e) => onJob({ venue: e.target.value })} autoComplete="off" />
        </label>
        <label className="field">
          <span>Show date</span>
          <input type="date" min="1900-01-01" max="9999-12-31" value={doc.job.showDate} disabled={locked} onChange={(e) => onJob({ showDate: e.target.value })} />
        </label>
        <label className="field">
          <span>System engineer</span>
          <input type="text" value={doc.job.engineer} disabled={locked} onChange={(e) => onJob({ engineer: e.target.value })} autoComplete="off" />
        </label>
        <label className="field">
          <span>Company</span>
          <input type="text" value={doc.job.company} disabled={locked} onChange={(e) => onJob({ company: e.target.value })} autoComplete="off" />
        </label>
        <label className="field span-2">
          <span>Soundvision Z zero</span>
          <input
            type="text"
            value={doc.job.zAxisZero}
            disabled={locked}
            onChange={(e) => onJob({ zAxisZero: e.target.value })}
            placeholder="e.g. Arena floor"
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span>Status</span>
          <select value={doc.status} disabled={locked} onChange={(e) => onStatus(e.target.value as Status)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          {doc.replaced ? (
            <span className="field-hint" data-testid="replaced-note">
              {REPLACED_LINE} It prints on every page, image and DXF until a new revision is created.
            </span>
          ) : null}
        </label>
        <label className="field">
          <span>Revision</span>
          <input
            id={REVISION_INPUT_ID}
            type="text"
            value={doc.revision}
            disabled={locked}
            maxLength={REVISION_MAX}
            onChange={(e) => onRevision(plain(e.target.value, false))}
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span>Revision date</span>
          <input type="text" value={showDateText(doc.revisionDate)} readOnly placeholder="Not set" autoComplete="off" />
        </label>
        <label className="field">
          <span>Approved by</span>
          <input
            type="text"
            value={doc.approvedBy}
            disabled={locked}
            maxLength={APPROVED_BY_MAX}
            onChange={(e) => onApproval({ approvedBy: plain(e.target.value, false) })}
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span>Date approved</span>
          <input type="date" min="1900-01-01" max="9999-12-31" value={doc.approvedOn} disabled={locked} onChange={(e) => onApproval({ approvedOn: e.target.value })} />
        </label>
      </div>
    </section>
  );
}
