// Cable bridges: a pop-out opened from the plot controls under the plot preview, on the same Dialog as Venue and Cable picks.
// A change shows on the plot at once. In a read-only file it opens to be looked at and changes nothing.

import { useId, useState } from 'react';
import {
  BRIDGE_FIELD,
  BRIDGE_FIGURE_MAX,
  bridgeLoadText,
  BRIDGE_PICKUPS_MIN,
  BRIDGE_WIDTH_DEFAULT,
  BRIDGE_AZIMUTH_DEFAULT,
  bridgeNotPlacedText,
  bridgeSizeText,
  CABLE_BRIDGES_MAX,
  AZIMUTH_LIMIT_TEXT,
  checkAzimuth,
  checkBridgeCoord,
  checkBridgeHeight,
  checkBridgeWeight,
  checkLength,
  checkWidth,
  LENGTH_LIMIT_TEXT,
  WIDTH_LIMIT_TEXT,
  maxPickups,
  parseLength,
  newCableBridge,
  repeatedLabels,
  shareText,
  withPickupAdded,
  withPickupRemoved,
  withPickupsFitted,
  type BridgePlot,
  type CableBridge,
} from '../engine/cable-bridges';
import { checkExtra, parseExtra, TYPED_MARK } from '../engine/extra-weight';
import type { SymbolValues } from '../engine/markers';
import { ADDITIONAL_WEIGHT_LIMIT, BRIDGE_WEIGHT_LIMIT, COORD_XY_LIMIT, COORD_Z_LIMIT } from '../engine/typed-limits';
import { originShift, type XAxis } from '../engine/x-axis';
import { Dialog } from './Dialog';
import { ShiftedInput } from './ShiftedInput';
import { TypedInput } from './TypedInput';
import { SymbolSelect } from './PointsDialogs';

/** What a bridge figure that cannot be used does to the bridge: it is never read as another figure. */
const NOT_PLACED = 'The bridge is not placed until it is fixed.';

/** The words under each bridge's pickups: the loads are a guide, not a rating, and the person checks them. */
export const BRIDGE_HINT =
  "Pickup loads are a guide, not a rating or a working load limit. Simple maths shares the bridge and cable run weight as an even weight, as a continuous beam over equal spans on rigid supports, and tilt never changes a share. A * marks a figure worked out from what you typed. This is a design aid. Check every figure before use. A bridge load is never added to an array's load or total.";

/** Said once at the top of the box, and again in the user guide: the order of the letters and the datum of the heights. */
const BRIDGE_INTRO =
  'A cable bridge carries cable runs between array pickups. Type where its first end is, its length and azimuth, and the weight of the bridge with its cable run. The pickups are spread evenly along it, no closer than a metre on the plan. Bridges are lettered A, B, C in the order of this list, and a mirror takes the next letter. Heights are the Z heights you typed, with no build level offset taken off. Point 2 is point 1 plus the rise, so Z only sets heights and a tilt.';

interface Props {
  bridges: readonly CableBridge[];
  /** The bridges as the plot shows them, each followed by its mirror when ticked. */
  placed: readonly BridgePlot[];
  symbolValues: Readonly<SymbolValues>;
  /** The other labels on the plot (the array pickups, cable picks and custom points), to warn when a prefix gives a label that one of them has. */
  otherLabels?: readonly string[];
  /** The added X axis: as the origin, the Y box shows and takes figures from it. */
  xAxis?: XAxis | null;
  locked: boolean;
  onChange: (bridges: CableBridge[]) => void;
  onClose: () => void;
}

/** The line under a bridge's figures: what its length and tilt come to, or why it is not on the plot. */
function whereText(own: BridgePlot | undefined, twin: BridgePlot | undefined): string {
  if (!own) return '';
  const size = bridgeSizeText(own, '', true);
  const spacing = own.spacing === null ? '' : `, spacing ${own.spacing.toFixed(2)} m`;
  const first = size ? `Length: ${size}${spacing}` : '';
  const heights = size && own.heightTyped ? `Point 1 height ${own.heights[0].toFixed(2)} m, point 2 height ${own.heights[1].toFixed(2)} m` : size ? 'Heights not typed' : '';
  const why = bridgeNotPlacedText(own.notPlaced);
  return [first, heights, why, twin ? `${twin.label} is its mirror` : ''].filter(Boolean).join('. ');
}

export function CableBridgesDialog({ bridges, placed, symbolValues, otherLabels = [], xAxis, locked, onChange, onClose }: Props) {
  const shift = originShift(xAxis);
  const id = useId();
  const repeated = repeatedLabels(placed, otherLabels);
  // What the last shortening of a length took off a bridge, said until the bridge is changed again.
  const [trimmed, setTrimmed] = useState<Record<number, string>>({});
  const set = (i: number, patch: Partial<CableBridge>) => {
    setTrimmed((t) => (i in t ? Object.fromEntries(Object.entries(t).filter(([k]) => Number(k) !== i)) : t));
    onChange(bridges.map((b, k) => (k === i ? { ...b, ...patch } : b)));
  };
  // Pickups too close for a shortened length go when the box is left, never while the length is half typed. A pickup with a weight
  // typed is never taken without asking: if the answer is no, the bridge stays as typed and says it is not placed.
  const fit = (i: number) => {
    const { bridge, removed, extras } = withPickupsFitted(bridges[i] as CableBridge);
    if (removed === 0) return;
    if (extras > 0 && !window.confirm(`The shorter length leaves room for fewer pickups. Remove ${removed} pickup${removed === 1 ? '' : 's'} from the end of ${own(i)}? The additional weight typed for ${extras === 1 ? 'one of them' : `${extras} of them`} will go with ${extras === 1 ? 'it' : 'them'}.`)) return;
    setTrimmed((t) => ({
      ...t,
      [i]: `Removed ${removed} pickup${removed === 1 ? '' : 's'} so that none is under 1 m from the next${extras > 0 ? `; the additional weight typed for ${extras === 1 ? 'one of them' : `${extras} of them`} went with ${extras === 1 ? 'it' : 'them'}` : ''}.`,
    }));
    onChange(bridges.map((b, k) => (k === i ? bridge : b)));
  };
  const own = (i: number) => placed.find((p) => p.source === i && !p.twin)?.label ?? 'the bridge';
  // Close and Escape leave the box without a blur, so the bridges with nothing typed to lose are fitted here. One with a weight
  // typed on a pickup that would go is left as it is, and says in the box, on the plot and in the summary that it is not placed.
  const close = () => {
    if (!locked) {
      const fitted = bridges.map((b) => {
        const f = withPickupsFitted(b);
        return f.extras === 0 ? f.bridge : b;
      });
      if (fitted.some((b, k) => b !== bridges[k])) onChange(fitted);
    }
    onClose();
  };
  const setPickup = (i: number, k: number, patch: Partial<CableBridge['pickups'][number]>) =>
    set(i, { pickups: (bridges[i] as CableBridge).pickups.map((p, n) => (n === k ? { ...p, ...patch } : p)) });
  return (
    <Dialog title="Cable bridges" onClose={close} className="points-dialog">
      <p className="muted">
        {BRIDGE_INTRO}
        {xAxis?.origin ? ` Point 1 Y is measured from ${xAxis.label}.` : ''}
      </p>
      {bridges.length === 0 ? <p className="muted">No cable bridges yet.</p> : null}
      <div className="points-list">
        {bridges.map((b, i) => {
          const own = placed.find((p) => p.source === i && !p.twin);
          const twin = placed.find((p) => p.source === i && p.twin);
          const label = own?.label ?? 'Bridge';
          const n = b.pickups.length;
          // The labels of this bridge and its mirror that more than one point on the plot carries.
          const clashes = [...new Set(placed.filter((p) => p.source === i).flatMap((p) => p.pickups.map((q) => q.label)))].filter((l) => repeated.has(l));
          const coord = (key: 'x' | 'y' | 'z1' | 'z2', name: string) => {
            const height = key === 'z1' || key === 'z2';
            const range = height ? COORD_Z_LIMIT : COORD_XY_LIMIT;
            return (
            <label className="field" htmlFor={`${id}-${key}${i}`}>
              <span>{name}</span>
              <ShiftedInput
                shift={key === 'y' ? shift : 0}
                id={`${id}-${key}${i}`}
                inputMode="decimal"
                value={b[key]}
                disabled={locked}
                maxLength={BRIDGE_FIGURE_MAX}
                unit="m"
                check={height ? checkBridgeHeight : checkBridgeCoord}
                example="12.5"
                limit={range.limitText}
                soft={range.softText}
                consequence={NOT_PLACED}
                onText={(text) => set(i, { [key]: text })}
              />
            </label>
            );
          };
          const figure = (key: 'length' | 'azimuth' | 'width', name: string, check: typeof checkLength, limit: string, blank: string) => (
            <label className="field" htmlFor={`${id}-${key}${i}`}>
              <span>
                {name} <span className="muted">{blank}</span>
              </span>
              <TypedInput
                id={`${id}-${key}${i}`}
                inputMode="decimal"
                value={b[key]}
                disabled={locked}
                maxLength={BRIDGE_FIGURE_MAX}
                unit={key === 'azimuth' ? 'deg' : 'm'}
                decimals={key === 'azimuth' ? 1 : 2}
                check={check}
                example={key === 'azimuth' ? '90' : '2.5'}
                limit={limit}
                consequence={NOT_PLACED}
                onText={(text) => set(i, { [key]: text })}
                onBlur={key === 'length' ? () => fit(i) : undefined}
              />
            </label>
          );
          return (
            <fieldset key={i} className="points-item" data-testid="cable-bridge" aria-describedby={`${id}-where${i}`}>
              <legend>{label}</legend>
              <p className="muted" id={`${id}-where${i}`} role="status" data-testid="cable-bridge-where">
                {whereText(own, twin)}
              </p>
              {trimmed[i] ? (
                <p className="field-error" role="status" data-testid="bridge-trim-note">
                  {trimmed[i]}
                </p>
              ) : null}
              <div className="points-grid">
                {coord('x', BRIDGE_FIELD.x)}
                {coord('y', BRIDGE_FIELD.y)}
                <div className="points-pair">
                  {coord('z1', BRIDGE_FIELD.z1)}
                  {coord('z2', BRIDGE_FIELD.z2)}
                </div>
                {figure('length', BRIDGE_FIELD.length, checkLength, LENGTH_LIMIT_TEXT, '')}
                {figure('azimuth', BRIDGE_FIELD.azimuth, checkAzimuth, AZIMUTH_LIMIT_TEXT, `(blank means ${BRIDGE_AZIMUTH_DEFAULT})`)}
                {figure('width', BRIDGE_FIELD.width, checkWidth, WIDTH_LIMIT_TEXT, `(blank means ${BRIDGE_WIDTH_DEFAULT})`)}
                <label className="field" htmlFor={`${id}-w${i}`}>
                  <span>{BRIDGE_FIELD.weight}</span>
                  <TypedInput
                    id={`${id}-w${i}`}
                    inputMode="decimal"
                    value={b.weight}
                    disabled={locked}
                    unit="kg"
                    check={checkBridgeWeight}
                    example="12.5"
                    limit={BRIDGE_WEIGHT_LIMIT.limitText}
                    soft={BRIDGE_WEIGHT_LIMIT.softText}
                    onText={(text) => set(i, { weight: text })}
                  />
                </label>
                <label className="field">
                  <span>Symbol</span>
                  <SymbolSelect label="Symbol" value={b.shape} values={symbolValues} disabled={locked} onChange={(shape) => set(i, { shape })} />
                </label>
              </div>
              <div className="table-wrap">
                <table className="points-table" data-testid="cable-bridge-pickups">
                  <thead>
                    <tr>
                      <th scope="col">Label</th>
                      <th scope="col">Additional (kg)</th>
                      <th scope="col">Share</th>
                      <th scope="col">Guide load (kg*)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.pickups.map((p, k) => {
                      const shown = own?.pickups[k];
                      return (
                        <tr key={k}>
                          <td data-testid="bridge-label">{shown?.label ?? ''}</td>
                          <td>
                            <TypedInput
                              inputMode="decimal"
                              aria-label={`${BRIDGE_FIELD.extra}, pickup ${k + 1}`}
                              value={p.extra}
                              disabled={locked}
                              unit="kg"
                              check={checkExtra}
                              example="12.5"
                              limit={ADDITIONAL_WEIGHT_LIMIT.limitText}
                              soft={ADDITIONAL_WEIGHT_LIMIT.softText}
                              onText={(text) => setPickup(i, k, { extra: text })}
                            />
                          </td>
                          <td data-testid="bridge-share">{shown ? shareText(shown.share) : ''}</td>
                          <td data-testid="bridge-load">{shown?.load == null ? '' : `${bridgeLoadText(shown.load)}${TYPED_MARK}`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted" data-testid="cable-bridge-extra-help">
                The bridge and cable run weight is the bridge with the cable run along it. Additional weight is only what hangs at that pickup, such as cable drops and hung items, so no cable is counted twice.
              </p>
              {own?.weight == null ? (
                <p className="muted" data-testid="cable-bridge-check">
                  Type a bridge weight to see loads. The weights of every bridge are added up in the Bridge weights table of the rigging summary.
                </p>
              ) : null}
              <p className="muted" data-testid="cable-bridge-hint">
                {BRIDGE_HINT}
              </p>
              {clashes.length > 0 ? (
                <p className="field-error" role="status" data-testid="bridge-label-warning">
                  {clashes.length === 1 ? `The label ${clashes[0]} is used for more than one point on the plot.` : `The labels ${clashes.join(', ')} are each used for more than one point on the plot.`} Change the prefixes in Settings so they can be told apart.
                </p>
              ) : null}
              <div className="points-row-actions">
                <span className="dialog-actions">
                  <button type="button" className="button" data-testid="add-bridge-pickup" disabled={locked || n >= maxPickups(b.length)} onClick={() => set(i, withPickupAdded(b))}>
                    Add pickup
                  </button>
                  <span className="muted" data-testid="bridge-most">
                    {parseLength(b.length) === null ? 'Type a length to add pickups.' : `Most for this length: ${Math.max(BRIDGE_PICKUPS_MIN, maxPickups(b.length))}`}
                  </span>
                  <button
                    type="button"
                    className="button"
                    data-testid="remove-bridge-pickup"
                    disabled={locked || n <= BRIDGE_PICKUPS_MIN}
                    onClick={() => {
                      // The pickup that goes is the last one that is not an end one, and its additional weight goes with it.
                      const gone = own?.pickups[n - 2]?.label ?? 'the pickup';
                      const typed = parseExtra(b.pickups[n - 2]?.extra ?? '') !== null;
                      if (typed && !window.confirm(`Remove ${gone}? The additional weight typed for it will go with it.`)) return;
                      set(i, withPickupRemoved(b));
                    }}
                  >
                    {n > BRIDGE_PICKUPS_MIN ? `Remove pickup ${own?.pickups[n - 2]?.label ?? ''}`.trim() : 'Remove pickup'}
                  </button>
                </span>
                <label className="check-field">
                  <input type="checkbox" data-testid="bridge-mirror" checked={b.mirror} disabled={locked} onChange={(e) => set(i, { mirror: e.target.checked })} />
                  <span>Mirror, also place it at minus X</span>
                </label>
                <button
                  type="button"
                  className="button"
                  data-testid="remove-cable-bridge"
                  disabled={locked}
                  onClick={() => {
                    const typedWeights = b.weight.trim() !== '' || b.pickups.some((p) => parseExtra(p.extra) !== null);
                    if (!window.confirm(`Remove ${label}${twin ? ` and its mirror ${twin.label}` : ''}${typedWeights ? ', with the weights typed for it' : ''}? This cannot be undone here.`)) return;
                    setTrimmed({});
                    onChange(bridges.filter((_, k) => k !== i));
                  }}
                >
                  Remove {label}
                </button>
              </div>
            </fieldset>
          );
        })}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button" data-testid="add-cable-bridge" disabled={locked || bridges.length >= CABLE_BRIDGES_MAX} onClick={() => onChange([...bridges, newCableBridge()])}>
          Add cable bridge
        </button>
        <button type="button" className="button primary" onClick={close}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
