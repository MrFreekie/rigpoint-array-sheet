import { MOTOR_COLUMNS, type Motor, type MotorField, type MotorRef } from '../engine/motor-patch';
import { PatchInput } from './ArrayCard';
import type { XAxis } from '../engine/x-axis';
import { EXTRA_TABLE_COLUMNS, EXTRA_TABLE_LEFT_COLUMNS, EXTRA_TABLE_TITLE, extraTableRows, extrasUsed, mirrorWeightNotes, pickupTableRows, weightTableColumns, weightTableRows, type FixationRow, type RiggingRow, type RiggingWeight } from '../engine/sheet';
import { POINT_TABLE_COLUMNS, POINT_TABLE_LEFT_COLUMNS, POINT_TABLE_TITLE } from '../engine/extra-points';
import { BRIDGE_TABLE_TITLE, BRIDGE_WEIGHTS_TITLE, splitBridgeNote, type BridgeTable } from '../engine/cable-bridges';
import { RIGGING_PICKUP_COLUMNS, RIGGING_PICKUP_LEFT_COLUMNS, RIGGING_PICKUP_RATING_COLUMN } from '../print/pdf-layout';
import { RatingCell } from '../print/RatingCell';
import { summaryRatingNotes } from '../print/small-print';
import { NOT_STATED } from './format';

/** The motor patch of the summary: what each pickup has, and how a box is typed. Left out when Settings has it off. */
export interface MotorPatchProps {
  of: (ref: MotorRef) => Motor;
  onChange: (ref: MotorRef, field: MotorField, value: string) => void;
  locked: boolean;
}

export function RiggingSummary({ motor, pointRefs = [], rows, weights = [], fixations = [], points = [], bridges, bridgeWeights, xAxis }: {
  motor?: MotorPatchProps | undefined;
  /** Where the motor patch of each row of `points` is kept. */
  pointRefs?: readonly MotorRef[];
  /** The added X axis: as the origin, the Y figures given here are already counted from it, and a line says so. */
  xAxis?: XAxis | null; rows: readonly RiggingRow[]; weights?: readonly RiggingWeight[]; fixations?: readonly FixationRow[]; points?: readonly string[][]; bridges?: BridgeTable; bridgeWeights?: BridgeTable }) {
  const used = extrasUsed(rows);
  return (
    <section className="panel" aria-labelledby="rigging-heading">
      <h2 id="rigging-heading">Rigging summary</h2>
      {xAxis?.origin ? (
        <p className="muted" data-testid="rigging-origin-note">
          X and Y are measured from {xAxis.label}. Z is from the Soundvision origin.
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="muted">No flown array in this report has a pickup position.</p>
      ) : (
        <div className="table-wrap" data-testid="rigging-pickups">
          <table>
            <caption>Soundvision Array Pickup Points</caption>
            <thead>
              <tr>
                {RIGGING_PICKUP_COLUMNS.map((h, i) => (
                  <th key={h} scope="col" className={RIGGING_PICKUP_LEFT_COLUMNS.includes(i) ? undefined : 'n'}>
                    {h}
                  </th>
                ))}
                <MotorHeads motor={motor} />
              </tr>
            </thead>
            <tbody>
              {pickupTableRows(rows, NOT_STATED).map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) =>
                    k === 1 ? (
                      <th key={k} scope="row">{v}</th>
                    ) : (
                      <td key={k} className={RIGGING_PICKUP_LEFT_COLUMNS.includes(k) ? undefined : 'n'}>
                        {k === RIGGING_PICKUP_RATING_COLUMN ? <RatingCell text={v} /> : v}
                      </td>
                    ),
                  )}
                  <MotorCells motor={motor} at={rows[i] ? { kind: 'array', index: rows[i].arrayIndex, side: rows[i].side } : undefined} label={`${r[1]} ${r[2]}`} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {used ? (
        <div className="table-wrap" data-testid="rigging-extra-weights">
          <table>
            <caption>{EXTRA_TABLE_TITLE}</caption>
            <thead>
              <tr>
                {EXTRA_TABLE_COLUMNS.map((h, i) => (
                  <th key={h} scope="col" className={EXTRA_TABLE_LEFT_COLUMNS.includes(i) ? undefined : 'n'}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {extraTableRows(rows, NOT_STATED).map((r, i) => (
                <tr key={i}>
                  <td className="n">{r[0]}</td>
                  <th scope="row">{r[1]}</th>
                  <td>{r[2]}</td>
                  {r.slice(3).map((v, k) => (
                    <td key={k} className="n">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {mirrorWeightNotes(rows).map((t) => (
            <p key={t} className="muted" data-testid="rigging-mirror-weight-note">
              {t}
            </p>
          ))}
        </div>
      ) : null}
      {points.length > 0 ? (
        <div className="table-wrap" data-testid="rigging-extra-points">
          <table>
            <caption>{POINT_TABLE_TITLE}</caption>
            <thead>
              <tr>
                {POINT_TABLE_COLUMNS.map((h, i) => (
                  <th key={h} scope="col" className={POINT_TABLE_LEFT_COLUMNS.includes(i) ? undefined : 'n'}>
                    {h}
                  </th>
                ))}
                <MotorHeads motor={motor} />
              </tr>
            </thead>
            <tbody>
              {points.map((r, i) => (
                <tr key={i}>
                  <th scope="row" className="n">{r[0]}</th>
                  {r.slice(1).map((v, k) => (
                    <td key={k} className={POINT_TABLE_LEFT_COLUMNS.includes(k + 1) ? undefined : 'n'}>
                      {v}
                    </td>
                  ))}
                  <MotorCells motor={motor} at={pointRefs[i]} label={r[0] ?? ''} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {bridges && bridges.rows.length > 0 ? (
        <div className="table-wrap" data-testid="rigging-cable-bridges">
          <table>
            <caption>{BRIDGE_TABLE_TITLE}</caption>
            <thead>
              <tr>
                {bridges.columns.map((h, i) => (
                  <th key={h} scope="col" className={bridges.leftColumns.includes(i) ? undefined : 'n'}>
                    {h}
                  </th>
                ))}
                <MotorHeads motor={motor} />
              </tr>
            </thead>
            <tbody>
              {bridges.rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row" className="n">{r[0]}</th>
                  {r.slice(1).map((v, k) => (
                    <td key={k} className={bridges.leftColumns.includes(k + 1) ? undefined : 'n'}>
                      {k === 0 ? <BridgeCell cell={v} note={bridges.notes?.[i]} /> : v}
                    </td>
                  ))}
                  <MotorCells motor={motor} at={bridges.refs?.[i]} label={r[0] ?? ''} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {weights.length > 0 ? (
        <div className="table-wrap" data-testid="rigging-array-weights">
          <table>
            <caption>Array weights</caption>
            <thead>
              <tr>
                {weightTableColumns(used).map((h, i) => (
                  <th key={h} scope="col" className={i >= 1 ? 'n' : undefined}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weightTableRows(weights, used, NOT_STATED).map((r, i) => (
                <tr key={i}>
                  <th scope="row">{r[0]}</th>
                  {r.slice(1).map((v, k) => (
                    <td key={k} className="n">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {bridgeWeights && bridgeWeights.rows.length > 0 ? (
        <div className="table-wrap" data-testid="rigging-bridge-weights">
          <table>
            <caption>{BRIDGE_WEIGHTS_TITLE}</caption>
            <thead>
              <tr>
                {bridgeWeights.columns.map((h, i) => (
                  <th key={h} scope="col" className={bridgeWeights.leftColumns.includes(i) ? undefined : 'n'}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bridgeWeights.rows.map((r, i) => (
                <tr key={i}>
                  <th scope="row">{r[0]}</th>
                  {r.slice(1).map((v, k) => (
                    <td key={k} className="n">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {fixations.length > 0 ? (
        <div className="table-wrap" data-testid="rigging-fixations">
          <table>
            <caption className="visually-hidden">Fixation positions, as listed in the report</caption>
            <thead>
              <tr>
                <th scope="col">Array</th>
                <th scope="col">Fixation</th>
                <th scope="col" className="n">X (m)</th>
                <th scope="col" className="n">Y (m)</th>
                <th scope="col" className="n">Z (m)</th>
              </tr>
            </thead>
            <tbody>
              {fixations.map((f, i) => (
                <tr key={i}>
                  <th scope="row">{f.source}</th>
                  <td>{f.name}</td>
                  <td className="n">{f.x}</td>
                  <td className="n">{f.y}</td>
                  <td className="n">{f.z}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {summaryRatingNotes(rows).map((t) => (
        <p key={t} className="muted" data-testid="rigging-rating-note">
          {t}
        </p>
      ))}
    </section>
  );
}

const MotorHeads = ({ motor }: { motor: MotorPatchProps | undefined }) =>
  motor ? (
    <>
      {MOTOR_COLUMNS.map((h) => (
        <th key={h} scope="col" className="n">
          {h}
        </th>
      ))}
    </>
  ) : null;

/** The boxes of one pickup's motor patch: the control channel, then feeder and way, coloured for a single digit as on the cards. */
function MotorCells({ motor, at, label }: { motor: MotorPatchProps | undefined; at: MotorRef | undefined; label: string }) {
  if (!motor || !at) return null;
  const value = motor.of(at);
  return (
    <>
      {(['channel', 'feeder', 'way'] as const).map((field) => (
        <td key={field} className="patch-cell">
          <PatchInput label={`Motor ${field}, ${label}`} value={value[field] ?? ''} plain={field === 'channel'} disabled={motor.locked} onChange={(v) => motor.onChange(at, field, v)} />
        </td>
      ))}
    </>
  );
}

/** The Bridge cell: the bridge's name and size as usual, and any note at its end ("mirror of Bridge A") smaller and in grey. */
function BridgeCell({ cell, note }: { cell: string; note: string | undefined }) {
  const parts = splitBridgeNote(cell, note);
  return parts.note ? (
    <>
      {parts.main}
      <span className="bridge-note">{parts.note}</span>
    </>
  ) : (
    <>{cell}</>
  );
}
