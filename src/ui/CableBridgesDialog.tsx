// Cable bridges: a pop-out opened from the plot controls under the plot preview, on the same Dialog as Venue and Cable picks.
// A change shows on the plot at once. In a read-only file it opens to be looked at and changes nothing.

import { useId } from 'react';
import {
  BRIDGE_FIELD,
  bridgeLoadText,
  BRIDGE_NAME_MAX,
  BRIDGE_PICKUPS_MIN,
  BRIDGE_WIDTH_DEFAULT,
  BRIDGE_AZIMUTH_DEFAULT,
  bridgeNotPlacedText,
  bridgeSizeText,
  CABLE_BRIDGES_MAX,
  isTypingAzimuth,
  isTypingBridgeCoord,
  isTypingLength,
  isTypingWidth,
  isValidAzimuth,
  isValidLength,
  isValidWidth,
  maxPickups,
  newCableBridge,
  repeatedLabels,
  shareText,
  withPickupAdded,
  withPickupRemoved,
  type BridgePlot,
  type CableBridge,
} from '../engine/cable-bridges';
import { cleanPointText, isValidCoord } from '../engine/extra-points';
import { isTypingExtra, isValidExtra, TYPED_MARK } from '../engine/extra-weight';
import type { SymbolValues } from '../engine/markers';
import { Dialog } from './Dialog';
import { SymbolSelect } from './PointsDialogs';

/** The words under the list: the loads are a guide from simple maths, and the person checks them. */
export const BRIDGE_HINT =
  "Pickup loads are a guide: simple maths shares the bridge and cable weight as a continuous beam over equal spans on rigid supports, then adds any additional weight, including cable drop. This is a design aid. Check every figure before use. A bridge load is never added to an array's load or total.";

interface Props {
  bridges: readonly CableBridge[];
  /** The bridges as the plot shows them, each followed by its mirror when ticked. */
  placed: readonly BridgePlot[];
  symbolValues: Readonly<SymbolValues>;
  /** The other labels on the plot (the array pickups, cable picks and custom points), to warn when a typed name repeats one. */
  otherLabels?: readonly string[];
  locked: boolean;
  onChange: (bridges: CableBridge[]) => void;
  onClose: () => void;
}

/** The line under a bridge's figures: what its length and tilt come to, or why it is not on the plot. */
function whereText(own: BridgePlot | undefined, twin: BridgePlot | undefined): string {
  if (!own) return '';
  const size = bridgeSizeText(own);
  const spacing = own.spacing === null ? '' : `, spacing ${own.spacing.toFixed(2)} m`;
  const first = size ? `Length ${size}${spacing}` : '';
  const why = bridgeNotPlacedText(own.notPlaced);
  return [[first, why].filter(Boolean).join('. '), twin ? `${twin.label} is its mirror` : ''].filter(Boolean).join('. ');
}

export function CableBridgesDialog({ bridges, placed, symbolValues, otherLabels = [], locked, onChange, onClose }: Props) {
  const id = useId();
  const repeated = repeatedLabels(placed, otherLabels);
  const set = (i: number, patch: Partial<CableBridge>) => onChange(bridges.map((b, k) => (k === i ? { ...b, ...patch } : b)));
  const setPickup = (i: number, k: number, patch: Partial<CableBridge['pickups'][number]>) =>
    set(i, { pickups: (bridges[i] as CableBridge).pickups.map((p, n) => (n === k ? { ...p, ...patch } : p)) });
  return (
    <Dialog title="Cable bridges" onClose={onClose} className="points-dialog">
      <p className="muted">
        A cable bridge carries cable runs between array pickups. Type where its first end is, its length and azimuth, and the weight of
        the bridge and its cable. The pickups are spread evenly along it, no closer than a metre on the plan. Z only sets heights and a
        tilt.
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
          const coord = (key: 'x' | 'y' | 'z1' | 'z2', name: string) => (
            <label className="field" htmlFor={`${id}-${key}${i}`}>
              <span>{name}</span>
              <input
                id={`${id}-${key}${i}`}
                type="text"
                inputMode="decimal"
                value={b[key]}
                disabled={locked}
                aria-invalid={!isValidCoord(b[key])}
                onChange={(e) => {
                  if (isTypingBridgeCoord(e.target.value)) set(i, { [key]: e.target.value });
                }}
              />
            </label>
          );
          const figure = (key: 'length' | 'azimuth' | 'width', name: string, typing: (t: string) => boolean, valid: (t: string) => boolean, placeholder: string) => (
            <label className="field" htmlFor={`${id}-${key}${i}`}>
              <span>{name}</span>
              <input
                id={`${id}-${key}${i}`}
                type="text"
                inputMode="decimal"
                value={b[key]}
                placeholder={placeholder}
                disabled={locked}
                aria-invalid={!valid(b[key])}
                onChange={(e) => {
                  if (typing(e.target.value)) set(i, { [key]: e.target.value });
                }}
              />
            </label>
          );
          return (
            <fieldset key={i} className="points-item" data-testid="cable-bridge">
              <legend>{label}</legend>
              <p className="muted" data-testid="cable-bridge-where">
                {whereText(own, twin)}
              </p>
              <div className="points-grid">
                {coord('x', BRIDGE_FIELD.x)}
                {coord('y', BRIDGE_FIELD.y)}
                {coord('z1', BRIDGE_FIELD.z1)}
                {figure('length', BRIDGE_FIELD.length, isTypingLength, isValidLength, '3')}
                {figure('azimuth', BRIDGE_FIELD.azimuth, isTypingAzimuth, isValidAzimuth, BRIDGE_AZIMUTH_DEFAULT)}
                {figure('width', BRIDGE_FIELD.width, isTypingWidth, isValidWidth, BRIDGE_WIDTH_DEFAULT)}
                {coord('z2', BRIDGE_FIELD.z2)}
                <label className="field" htmlFor={`${id}-w${i}`}>
                  <span>{BRIDGE_FIELD.weight}</span>
                  <input
                    id={`${id}-w${i}`}
                    type="text"
                    inputMode="decimal"
                    value={b.weight}
                    disabled={locked}
                    aria-invalid={!isValidExtra(b.weight)}
                    onChange={(e) => {
                      if (isTypingExtra(e.target.value)) set(i, { weight: e.target.value });
                    }}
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
                      <th scope="col">{BRIDGE_FIELD.name}</th>
                      <th scope="col">{BRIDGE_FIELD.extra}</th>
                      <th scope="col">Share</th>
                      <th scope="col">Load (kg)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.pickups.map((p, k) => {
                      const shown = own?.pickups[k];
                      return (
                        <tr key={k}>
                          <td>
                            <input
                              type="text"
                              aria-label={`Name, pickup ${k + 1}`}
                              value={p.name}
                              placeholder={shown ? `TP${shown.slot}` : 'TP#'}
                              disabled={locked}
                              maxLength={BRIDGE_NAME_MAX}
                              onChange={(e) => setPickup(i, k, { name: cleanPointText(e.target.value, BRIDGE_NAME_MAX) })}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`${BRIDGE_FIELD.extra}, pickup ${k + 1}`}
                              value={p.extra}
                              disabled={locked}
                              aria-invalid={!isValidExtra(p.extra)}
                              onChange={(e) => {
                                if (isTypingExtra(e.target.value)) setPickup(i, k, { extra: e.target.value });
                              }}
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
              {clashes.length > 0 ? (
                <p className="field-error" role="status" data-testid="bridge-label-warning">
                  {clashes.length === 1 ? `The label ${clashes[0]} is used for more than one point on the plot.` : `The labels ${clashes.join(', ')} are each used for more than one point on the plot.`} Change a name so they can be told apart.
                </p>
              ) : null}
              <div className="points-row-actions">
                <span className="dialog-actions">
                  <button type="button" className="button" data-testid="add-bridge-pickup" disabled={locked || n >= maxPickups(b.length)} onClick={() => set(i, withPickupAdded(b))}>
                    Add pickup
                  </button>
                  <button type="button" className="button" data-testid="remove-bridge-pickup" disabled={locked || n <= BRIDGE_PICKUPS_MIN} onClick={() => set(i, withPickupRemoved(b))}>
                    Remove pickup
                  </button>
                </span>
                <label className="check-field">
                  <input type="checkbox" data-testid="bridge-mirror" checked={b.mirror} disabled={locked} onChange={(e) => set(i, { mirror: e.target.checked })} />
                  <span>Mirror, also place it at minus X</span>
                </label>
                <button type="button" className="button" data-testid="remove-cable-bridge" disabled={locked} onClick={() => onChange(bridges.filter((_, k) => k !== i))}>
                  Remove {label}
                </button>
              </div>
            </fieldset>
          );
        })}
      </div>
      <p className="muted" data-testid="cable-bridge-hint">
        {BRIDGE_HINT}
      </p>
      <div className="dialog-actions">
        <button type="button" className="button" data-testid="add-cable-bridge" disabled={locked || bridges.length >= CABLE_BRIDGES_MAX} onClick={() => onChange([...bridges, newCableBridge()])}>
          Add cable bridge
        </button>
        <button type="button" className="button primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
