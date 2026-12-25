// The optional X axis of the rigging plot: shown or not, its Y, its name and whether X and Y are counted from it. A pop-out opened
// from the plot controls under the plot preview, on the same Dialog as Settings. In a read-only file it opens to be looked at.

import { useId } from 'react';
import { TypedInput } from './TypedInput';
import { checkCoord, cleanPointText } from '../engine/extra-points';
import { AXIS_LABEL_DEFAULT, AXIS_LABEL_MAX, xAxisOf } from '../engine/x-axis';
import { COORD_XY_LIMIT } from '../engine/typed-limits';
import type { Job } from './document';
import { Dialog } from './Dialog';

/** The label of the button that opens the box: says when the line is on the plot, and when it is the origin. */
export function xAxisButtonLabel(job: Job): string {
  if (!job.xAxisShow) return 'X axis';
  const axis = xAxisOf(job);
  if (!axis) return 'X axis: not drawn';
  return axis.origin ? 'X axis: origin' : 'X axis: on';
}

/** Said beside the button when the axis is asked to be the origin and cannot be, so nobody reads Y as counted from it. */
export const xAxisNote = (job: Job): string | null =>
  job.xAxisShow && job.xAxisOrigin && !xAxisOf(job) ? 'The X axis has no usable Y, so it is not the origin: X and Y are counted from the Soundvision origin.' : null;

export function XAxisDialog({ job, locked, onJob, onClose }: { job: Job; locked: boolean; onJob: (patch: Partial<Job>) => void; onClose: () => void }) {
  return (
    <Dialog title="X axis" onClose={onClose}>
      <XAxisFields job={job} disabled={locked} onJob={onJob} />
      <div className="dialog-actions">
        <button type="button" className="button primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function XAxisFields({ job, disabled, onJob }: { job: Job; disabled: boolean; onJob: (patch: Partial<Job>) => void }) {
  const id = useId();
  const off = disabled || !job.xAxisShow;
  return (
    <div className="field">
      <label className="check-field">
        <input type="checkbox" checked={job.xAxisShow} disabled={disabled} onChange={(e) => onJob({ xAxisShow: e.target.checked })} />
        <span>Show an X axis</span>
      </label>
      <span className="field-hint">A line across the plot, parallel to the Soundvision X axis, such as a downstage edge.</span>
      <label htmlFor={`${id}-y`}>Y from the Soundvision origin (m)</label>
      <TypedInput
        id={`${id}-y`}
        inputMode="decimal"
        value={job.xAxisY}
        disabled={off}
        autoComplete="off"
        unit="m"
        check={checkCoord}
        example="4.5"
        limit={COORD_XY_LIMIT.limitText}
        soft={COORD_XY_LIMIT.softText}
        consequence="No X axis is drawn until it is fixed."
        onText={(xAxisY) => onJob({ xAxisY })}
      />
      <span className="field-hint">Plus is towards the audience, minus away from it.</span>
      <label htmlFor={`${id}-label`}>X axis label</label>
      <input id={`${id}-label`} type="text" value={job.xAxisLabel} placeholder={AXIS_LABEL_DEFAULT} maxLength={AXIS_LABEL_MAX} disabled={off} autoComplete="off" onChange={(e) => onJob({ xAxisLabel: cleanPointText(e.target.value, AXIS_LABEL_MAX) })} />
      <label className="check-field">
        <input type="checkbox" checked={job.xAxisOrigin} disabled={off} onChange={(e) => onJob({ xAxisOrigin: e.target.checked })} />
        <span>Use it as the origin for X and Y</span>
      </label>
      <span className="field-hint">The plot, rigging summary, card fixations, DXF and the Y boxes then count Y from this line. X is still measured from CL.</span>
    </div>
  );
}
