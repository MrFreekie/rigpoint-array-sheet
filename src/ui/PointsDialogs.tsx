// Cable picks and custom points: two pop-outs opened from the plot controls under the plot preview, on the same Dialog as
// Venue. A change shows on the plot at once. In a read-only file they open to be looked at and change nothing.

import { useId } from 'react';
import { checkExtra } from '../engine/extra-weight';
import { ADDITIONAL_WEIGHT_LIMIT, COORD_XY_LIMIT, COORD_Z_LIMIT } from '../engine/typed-limits';
import {
  CABLE_PICKS_MAX,
  cleanPointText,
  CUSTOM_POINTS_MAX,
  checkCoord,
  checkCoordZ,
  lineChoices,
  newCablePick,
  newCustomPoint,
  notPlacedText,
  parseRefKey,
  POINT_NAME_MAX,
  POINT_NOTES_MAX,
  refKey,
  type CablePick,
  type CustomPoint,
  type ExtraPoint,
} from '../engine/extra-points';
import { SHAPE_NAME, SHAPES, symbolValue, type Shape, type SymbolValues } from '../engine/markers';
import type { PlotPoint } from '../engine/plot';
import { originShift, shiftY, type XAxis } from '../engine/x-axis';
import { Dialog } from './Dialog';
import { ShiftedInput } from './ShiftedInput';
import { TypedInput } from './TypedInput';

/** The label of a button that opens one of the boxes: its name, then how many points it holds. */
export const pointsButtonLabel = (name: string, count: number): string => (count === 0 ? name : `${name}: ${count}`);

const WEIGHT_HINT = 'Shown on the plot and the rigging summary only. Never added to any load or total.';

export function SymbolSelect({ label, value, values, disabled, onChange }: { label: string; value: Shape; values: Readonly<SymbolValues>; disabled: boolean; onChange: (s: Shape) => void }) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Shape)}>
      {SHAPES.map((shape) => (
        <option key={shape} value={shape}>
          {`${symbolValue(values, shape)}, ${SHAPE_NAME[shape]}`}
        </option>
      ))}
    </select>
  );
}

const where = (p: ExtraPoint | undefined, shift: number): string => (!p ? '' : p.at ? `X ${p.at.x.toFixed(2)} m, Y ${shiftY(p.at.y, shift).toFixed(2)} m` : notPlacedText(p));

interface CableProps {
  picks: readonly CablePick[];
  /** The numbered pickups on the plot, for the drop-downs. */
  points: readonly PlotPoint[];
  /** Where each pick lands, in the plot's order: a pick, then its mirror when ticked. */
  placed: readonly ExtraPoint[];
  /** The cable picks prefix of Settings, for a pick that is not on the plot. */
  prefix?: string;
  /** The added X axis: as the origin, Y is shown from it. */
  xAxis?: XAxis | null;
  symbolValues: Readonly<SymbolValues>;
  locked: boolean;
  onChange: (picks: CablePick[]) => void;
  onClose: () => void;
}

export function CablePicksDialog({ picks, points, placed, prefix = 'CP', xAxis, symbolValues, locked, onChange, onClose }: CableProps) {
  const shift = originShift(xAxis);
  const id = useId();
  const choices = lineChoices(points);
  const set = (i: number, patch: Partial<CablePick>) => onChange(picks.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  // The plotted cable picks in order, so each pick finds its own and its mirror's place.
  const cables = placed.filter((p) => p.kind === 'cable');
  const firsts = picks.map((_, i) => picks.slice(0, i).reduce((sum, p) => sum + (p.mirror ? 2 : 1), 0));
  return (
    <Dialog title="Auto cable picks" onClose={onClose} className="points-dialog">
      <p className="muted">
        An auto cable pick sits where two lines cross. Choose a pair of pickups for the line through both, or one pickup for the line
        along its array's azimuth. It follows the arrays when the report is updated.
        {xAxis?.origin ? ` Y is measured from ${xAxis.label}.` : ''}
      </p>
      {picks.length === 0 ? <p className="muted">No auto cable picks yet.</p> : null}
      <div className="points-list">
        {picks.map((pick, i) => {
          const at = firsts[i] ?? 0;
          const own = cables[at];
          const twin = pick.mirror ? cables[at + 1] : undefined;
          const label = own?.label ?? `${prefix}${at + 1}`;
          const lineSelect = (which: 'a' | 'b', name: string) => {
            const ref = pick[which];
            const known = ref === null || choices.some((c) => refKey(c.ref) === refKey(ref));
            return (
              <label className="field">
                <span>{name}</span>
                <select value={ref ? refKey(ref) : ''} disabled={locked} onChange={(e) => set(i, { [which]: parseRefKey(e.target.value) })}>
                  <option value="">Choose pickups</option>
                  {!known && ref ? <option value={refKey(ref)}>Not on the plot</option> : null}
                  {choices.map((c) => (
                    <option key={refKey(c.ref)} value={refKey(c.ref)}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            );
          };
          return (
            <fieldset key={i} className="points-item" data-testid="cable-pick">
              <legend>{label}</legend>
              <p className="muted" data-testid="cable-pick-where">
                {where(own, shift)}
                {twin ? `. ${twin.label}: ${where(twin, shift)}` : ''}
              </p>
              <div className="points-grid">
                {lineSelect('a', 'First line')}
                {lineSelect('b', 'Second line')}
                <label className="field">
                  <span>Symbol</span>
                  <SymbolSelect label="Symbol" value={pick.shape} values={symbolValues} disabled={locked} onChange={(shape) => set(i, { shape })} />
                </label>
                <label className="field" htmlFor={`${id}-w${i}`}>
                  <span>Weight (kg)</span>
                  <TypedInput
                    id={`${id}-w${i}`}
                    inputMode="decimal"
                    value={pick.weight}
                    disabled={locked}
                    unit="kg"
                    check={checkExtra}
                    example="12.5"
                    limit={ADDITIONAL_WEIGHT_LIMIT.limitText}
                    soft={ADDITIONAL_WEIGHT_LIMIT.softText}
                    onText={(text) => set(i, { weight: text })}
                  />
                </label>
                <label className="field points-notes">
                  <span>Notes</span>
                  <input type="text" value={pick.notes} disabled={locked} maxLength={POINT_NOTES_MAX} onChange={(e) => set(i, { notes: cleanPointText(e.target.value, POINT_NOTES_MAX) })} />
                </label>
              </div>
              <div className="points-row-actions">
                <label className="check-field">
                  <input type="checkbox" checked={pick.mirror} disabled={locked} onChange={(e) => set(i, { mirror: e.target.checked })} />
                  <span>Mirror, also place it at minus X</span>
                </label>
                <button type="button" className="button" disabled={locked} onClick={() => onChange(picks.filter((_, k) => k !== i))}>
                  Remove {label}
                </button>
              </div>
            </fieldset>
          );
        })}
      </div>
      <p className="muted">{WEIGHT_HINT}</p>
      <div className="dialog-actions">
        <button type="button" className="button" data-testid="add-cable-pick" disabled={locked || picks.length >= CABLE_PICKS_MAX || choices.length === 0} onClick={() => onChange([...picks, newCablePick()])}>
          Add auto cable pick
        </button>
        <button type="button" className="button primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

interface CustomProps {
  points: readonly CustomPoint[];
  placed: readonly ExtraPoint[];
  /** The labels of the array pickups and the cable bridge pickups on the plot, to warn when a name is the same as one of them. */
  otherLabels?: readonly string[];
  /** The added X axis: as the origin, the Y boxes show and take figures from it. */
  xAxis?: XAxis | null;
  symbolValues: Readonly<SymbolValues>;
  locked: boolean;
  onChange: (points: CustomPoint[]) => void;
  onClose: () => void;
}

export function CustomPointsDialog({ points, placed, otherLabels = [], xAxis, symbolValues, locked, onChange, onClose }: CustomProps) {
  const shift = originShift(xAxis);
  const set = (i: number, patch: Partial<CustomPoint>) => onChange(points.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const customs = placed.filter((p) => p.kind === 'custom');
  // A name that is the same, ignoring case, as another label on the plot cannot be told apart from it on the page. Said, not blocked.
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const clashes = [...new Set(customs.filter((c) => otherLabels.some((l) => same(l, c.label)) || placed.some((q) => q !== c && same(q.label, c.label))).map((c) => c.label))];
  const coord = (i: number, axis: 'x' | 'y' | 'z', value: string) => (
    <ShiftedInput
      shift={axis === 'y' ? shift : 0}
      inputMode="decimal"
      aria-label={axis === 'z' ? `Z height (m), point ${i + 1}` : `${axis.toUpperCase()} (m), point ${i + 1}`}
      value={value}
      disabled={locked}
      unit="m"
      check={axis === 'z' ? checkCoordZ : checkCoord}
      example="12.5"
      limit={(axis === 'z' ? COORD_Z_LIMIT : COORD_XY_LIMIT).limitText}
      soft={(axis === 'z' ? COORD_Z_LIMIT : COORD_XY_LIMIT).softText}
      onText={(text) => set(i, { [axis]: text })}
    />
  );
  return (
    <Dialog title="Custom points" onClose={onClose} className="points-dialog">
      <p className="muted">
        A rigging point of your own, drawn on the plot at the X and Y you type, in metres from {xAxis?.origin ? xAxis.label : 'the Soundvision origin'}. A point with no
        name is labelled with the custom points prefix in Settings and a number, C1, C2 and so on. The Z height is optional: it is
        shown in the tables and the DXF and changes no weight.
      </p>
      {points.length === 0 ? (
        <p className="muted">No custom points yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="points-table" data-testid="custom-points">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">X (m)</th>
                <th scope="col">Y (m)</th>
                <th scope="col">Z (m)</th>
                <th scope="col">Symbol</th>
                <th scope="col">Weight (kg)</th>
                <th scope="col">Notes</th>
                <th scope="col">
                  <span className="visually-hidden">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={i}>
                  <td>
                    <input
                      type="text"
                      aria-label={`Name, point ${i + 1}`}
                      value={p.name}
                      placeholder={customs[i]?.label}
                      disabled={locked}
                      maxLength={POINT_NAME_MAX}
                      onChange={(e) => set(i, { name: cleanPointText(e.target.value, POINT_NAME_MAX) })}
                    />
                  </td>
                  <td>{coord(i, 'x', p.x)}</td>
                  <td>{coord(i, 'y', p.y)}</td>
                  <td>{coord(i, 'z', p.z)}</td>
                  <td>
                    <SymbolSelect label={`Symbol, point ${i + 1}`} value={p.shape} values={symbolValues} disabled={locked} onChange={(shape) => set(i, { shape })} />
                  </td>
                  <td>
                    <TypedInput
                      inputMode="decimal"
                      aria-label={`Weight (kg), point ${i + 1}`}
                      value={p.weight}
                      disabled={locked}
                      unit="kg"
                      check={checkExtra}
                      example="12.5"
                      limit={ADDITIONAL_WEIGHT_LIMIT.limitText}
                    soft={ADDITIONAL_WEIGHT_LIMIT.softText}
                      onText={(text) => set(i, { weight: text })}
                    />
                  </td>
                  <td>
                    <input type="text" aria-label={`Notes, point ${i + 1}`} value={p.notes} disabled={locked} maxLength={POINT_NOTES_MAX} onChange={(e) => set(i, { notes: cleanPointText(e.target.value, POINT_NOTES_MAX) })} />
                  </td>
                  <td>
                    <button type="button" className="button" disabled={locked} onClick={() => onChange(points.filter((_, k) => k !== i))}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">{WEIGHT_HINT}</p>
      {clashes.length > 0 ? (
        <p className="field-error" role="status" data-testid="custom-name-warning">
          {clashes.length === 1 ? `The label ${clashes[0]} is used for more than one point on the plot.` : `The labels ${clashes.join(', ')} are each used for more than one point on the plot.`} Change a name so they can be told apart.
        </p>
      ) : null}
      <div className="dialog-actions">
        <button type="button" className="button" data-testid="add-custom-point" disabled={locked || points.length >= CUSTOM_POINTS_MAX} onClick={() => onChange([...points, newCustomPoint()])}>
          Add custom point
        </button>
        <button type="button" className="button primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
