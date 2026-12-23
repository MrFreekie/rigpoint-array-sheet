import { Fragment, useId, useState } from 'react';
import { cartShade, groupsText } from '../engine/carts';
import { checkOffset, type ArrayWeights, type FlySheetColumn } from '../engine/sheet';
import { checkDepth } from '../engine/depth';
import { checkExtra, type ExtraText } from '../engine/extra-weight';
import { ADDITIONAL_WEIGHT_LIMIT, DEPTH_LIMIT, OFFSET_LIMIT } from '../engine/typed-limits';
import { SHAPE_NAME, SHAPES, symbolValue, type Marker, type MarkerPair, type PickupSide, type Shape, type SymbolValues } from '../engine/markers';
import { AMP_IP_TYPING_MAX, AMP_OUTPUTS, ampIpMessage, checkAmpIp, cleanAmpIp, cleanPatch, hasNoWay, isAmpOutput, isPatchDigit, PATCH_COLOURS, PATCH_MAX, typedAmpIp, typedPatch, type AmpOutput, type PatchField, type PatchRow, type PatchValue } from '../engine/patch';
import { enclosureLabel, pickupWord } from '../engine/types';
import type { CartsOf } from '../files/doc';
import { zAxisZeroLine } from '../print/panel-header';
import { originShift, shiftY, type XAxis } from '../engine/x-axis';
import { cardKey, panflexLines, panflexNoteFor, fixationColumns, cartFacts, fixationName, frameFacts, mirrorNoteText, motorLoadLabels, warningText, weightFacts } from '../print/card-content';
import { NOTES_MAX, TITLE_MAX } from '../schema/array-file';
import { Dialog } from './Dialog';
import { TypedInput } from './TypedInput';
import { plain } from './plain';
import { degrees, kg, metres, num } from './format';

interface Props {
  column: FlySheetColumn;
  /** The array weight, the additional weight typed for this array and the total. */
  weights: ArrayWeights;
  /** What the person typed for this array's own build level offset. */
  offsetText: string;
  offsetBad: boolean;
  /** Whether this array is chosen for printing, and how to change that. */
  printed: boolean;
  onPrinted: (printed: boolean) => void;
  /** Whether this array is on the rigging plot, and how to change that. A card that stands for a mirror pair decides for both. */
  onPlot: boolean;
  onOnPlot: (on: boolean) => void;
  /** Saves this array as a PNG image. Not offered when the heights cannot be shown. */
  onImage?: (() => void) | undefined;
  /** Send the card's image to another app, where the browser can. */
  onShare?: (() => void) | undefined;
  /** True for a read-only file: the offset cannot be changed. */
  locked?: boolean | undefined;
  /** Set when this card stands for a pair: the name of the mirror image that is not shown separately. */
  coversMirror?: string | undefined;
  /** Set when this card is the mirror image of another array that is also shown. Its additional weight is the one typed on that array. */
  mirrorOf?: string | undefined;
  /** The other array of the pair this card is in, whether or not the mirror image is shown. A weight typed on the array shown applies to both. */
  pairedWith?: string | undefined;
  /** Copies what is typed on this card to its exact mirror. Given only when there is one and the file can change. */
  onCopyMirror?: (() => void) | undefined;
  onOffset: (text: string) => void;
  /** The title the person typed for this card, or blank to use the name in the report. */
  titleText: string;
  /** The name the report gives the array. */
  reportName: string;
  /** The Z zero typed for the show, as the text of the note that says what the Soundvision origin is. Blank when none is typed. */
  zAxisZero?: string | undefined;
  /** True when a build level offset is in use for this array, so the heights are from the build level. False when they are from the Soundvision origin. */
  offsetInUse?: boolean;
  onTitle: (text: string) => void;
  /** What the person wrote for the crew. */
  note: string;
  onNote: (text: string) => void;
  /** The plot symbol of each pickup, and how to change one. A read-only file keeps a change for this session only. */
  markers: MarkerPair;
  onMarker: (side: PickupSide, marker: Marker) => void;
  /** The additional weight typed for each pickup, in kilograms as text, and how to change one. A read-only file cannot change them. */
  extras: ExtraText;
  onExtra: (side: PickupSide, text: string) => void;
  /** The pickup to max depth typed for this array, as text. */
  depth: string;
  onDepth: (text: string) => void;
  /** The value written for each symbol, set in Settings, for the names in the list of symbols. */
  symbolValues: Readonly<SymbolValues>;
  /** The feeder, way, Amp IP and Output of each enclosure row, and how to change one. Read-only files cannot change. */
  patch: PatchRow[];
  onPatch: (row: number, field: PatchField, value: string) => void;
  /** The Amp IP prefix the printed cards put before each Amp IP, or blank when Settings does not tick it. The screen says so under the table and in each box's tooltip. */
  ampPrefix?: string;
  /** Whether Settings shows the Amp IP and Output columns. What is typed in them is kept when they are hidden. */
  ampShow?: boolean;
  /** The added X axis of the plot, or null. As the origin it moves the Y of the fixations. */
  xAxis?: XAxis | null;
  /** The carts of this array, and how to change them. A read-only file shows them but cannot change them. */
  carts: CartsOf;
  onCartBreak: (row: number) => void;
  onCartReset: () => void;
  /** Deletes this array. Not offered on a read-only file. */
  onDelete?: (() => void) | undefined;
  /** Starts with the edit pop-out open. Only the tests use it. */
  startEditing?: boolean | undefined;
}

export function ArrayCard({ column: c, weights, offsetText, offsetBad, onOffset, coversMirror, mirrorOf, pairedWith, onCopyMirror, zAxisZero, offsetInUse = false, locked, onImage, onShare, printed, onPrinted, onPlot, onOnPlot, onDelete, titleText, reportName, onTitle, note, onNote, markers, onMarker, extras, onExtra, depth, onDepth, symbolValues, patch, onPatch, ampPrefix = '', ampShow = false, xAxis, carts, onCartBreak, onCartReset, startEditing }: Props) {
  const id = useId();
  const [editing, setEditing] = useState(startEditing === true);
  // The row whose Amp IP box has the focus: a start such as 12. is not judged until the person leaves the box.
  const [ampFocus, setAmpFocus] = useState<number | null>(null);
  const hasColumns = c.rows.some((r) => r.column !== null);
  const hasStackRows = c.rows.some((r) => r.row !== null);
  const hasAngles = c.rows.some((r) => r.angle !== null);
  const hasPanflex = c.rows.some((r) => r.panflexPrinted !== null);
  const noWay = hasNoWay(c.rows.map((r) => r.type));
  // Every other cart is banded on screen as it is shaded in print, counted from the top, the first one plain.
  const shade = cartShade(carts.breaks, c.rows.length);
  // The refused Amp IPs, one line each, listed under the table. A start such as 12. waits until the person leaves its box.
  const ampProblems = (ampShow ? c.rows : []).flatMap((r, n) => {
    const state = checkAmpIp(patch[n]?.ip ?? '');
    return state === 'refused' || (state === 'partial' && ampFocus !== n) ? [{ row: n, message: ampIpMessage(`Amp IP, enclosure ${enclosureLabel(r)}`, patch[n]?.ip ?? '') }] : [];
  });

  return (
    <article className="card" aria-labelledby={`${id}-name`}>
      <header className="card-head">
        <div className="card-title-row">
          <h3 id={`${id}-name`}>{c.name}</h3>
          <div className="card-tools">
            <button type="button" className="button icon-button" onClick={() => setEditing(true)} aria-label={`Edit ${c.name}`} title="Edit this card">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                <path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zM20.7 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor" />
              </svg>
            </button>
            {onCopyMirror ? (
              <button type="button" className="button" onClick={onCopyMirror} aria-label={`Copy ${c.name} to its mirror, ${pairedWith}`} title={`Copy feeder, way, output, symbols, depth and offset to ${pairedWith}`}>
                Copy to mirror
              </button>
            ) : null}
            {onImage ? (
              <button type="button" className="button" onClick={onImage} aria-label={`Save ${c.name} as an image`}>
                Save image
              </button>
            ) : null}
            {onShare ? (
              <button type="button" className="button" onClick={onShare} aria-label={`Share ${c.name} as an image`}>
                Share
              </button>
            ) : null}
            {onDelete ? (
              <button type="button" className="button icon-button delete-button" onClick={onDelete} aria-label={`Delete ${c.name}`} title="Delete array">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                  <path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor" />
                </svg>
              </button>
            ) : null}
          </div>
        </div>
        <p className="card-sub">
          {c.group ? <span className="chip">{c.group}</span> : null} {c.configuration ?? 'configuration not stated'}
        </p>
        {coversMirror || mirrorOf ? (
          <p className="mirror-note" data-testid="mirror-note">
            {mirrorNoteText(coversMirror, mirrorOf, weights.typed)}
          </p>
        ) : null}
        {titleText.trim() !== '' ? (
          <p className="mirror-note" data-testid="report-name-note">
            {`Soundvision name: ${reportName}`}
          </p>
        ) : null}
        {offsetInUse && zAxisZero?.trim() ? (
          <p className="mirror-note" data-testid="z-axis-zero-note">
            {zAxisZeroLine(zAxisZero)}
          </p>
        ) : null}
      </header>

      <div className="card-toggles">
        <label className="check-field print-check">
          <input type="checkbox" checked={printed} onChange={(e) => onPrinted(e.target.checked)} />
          <span>Print this array</span>
        </label>
        <label className="check-field print-check">
          <input type="checkbox" checked={onPlot} onChange={(e) => onOnPlot(e.target.checked)} />
          <span>Include on rigging plot</span>
        </label>
      </div>

      {c.warnings.length > 0 ? (
        <ul className="warnings" aria-label={`Soundvision warnings for ${c.name}`}>
          {c.warnings.map((w, i) => (
            <li key={i} className={w.severity === 'WARNING' ? 'warning-high' : 'warning-low'}>
              <span className="tag tag-warning">{w.severity}</span> {warningText(w)}
            </li>
          ))}
        </ul>
      ) : null}

      <dl className="facts">
        {weightFacts(weights).map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
        {c.motors !== null ? (
          <>
            <dt>{motorLoadLabels(c.pickups)[0]}</dt>
            <dd>{kg(c.frontMotorLoad)}</dd>
            {c.motors > 1 || c.rearMotorLoad !== null ? (
              <>
                <dt>{motorLoadLabels(c.pickups)[1]}</dt>
                <dd>{kg(c.rearMotorLoad)}</dd>
              </>
            ) : null}
          </>
        ) : null}
        <dt>Top height</dt>
        <dd data-testid="top-height">{metres(c.topHeight)}</dd>
        <dt>Bottom height</dt>
        <dd data-testid="bottom-height">{metres(c.bottomHeight)}</dd>
        <dt>Top site</dt>
        <dd>{degrees(c.topSite)}</dd>
        <dt>Azimuth</dt>
        <dd>{degrees(c.azimuth)}</dd>
        {frameFacts(c.bumper, c.pickups).map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
        {cartFacts(carts.counts).map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd data-testid="carts-count">{value}</dd>
          </Fragment>
        ))}
      </dl>

      {c.fixations.length > 0 ? (
        <div className="table-wrap fixations">
          <table className="card-table">
            <caption className="visually-hidden">Fixation positions of {c.name}, as listed in the report</caption>
            <thead>
              <tr>
                {fixationColumns(xAxis).map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.fixations.map((f, i) => (
                <tr key={i}>
                  <th scope="row" className="left" title={f.name}>
                    {fixationName(f.name)}
                  </th>
                  <td className="n">{f.at.x}</td>
                  <td className="n">{shiftY(f.at.y, originShift(xAxis))}</td>
                  <td className="n">{f.at.z}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {offsetBad ? (
        <p className="field-error" role="alert">
          The build level offset cannot be used, so the heights are hidden. Open Edit to fix it.
        </p>
      ) : null}

      {c.rows.length === 0 ? (
        <p className="muted">No enclosure table was found for this array.</p>
      ) : (
        <>
        <CartControls carts={carts} locked={locked === true} onReset={onCartReset} />
        <div className="table-wrap">
          <table className="card-table">
            <caption className="visually-hidden">Enclosures of {c.name}, as listed in the report</caption>
            <thead>
              <tr>
                <th scope="col" className="cart-strip">
                  <span className="visually-hidden">Cart break</span>
                </th>
                <th scope="col">{hasColumns ? 'Col #' : hasStackRows ? 'Row #' : '#'}</th>
                <th scope="col" className="left">Type</th>
                {hasPanflex ? <th scope="col">Panflex</th> : null}
                {hasAngles ? <th scope="col">Angle</th> : null}
                <th scope="col">Feeder</th>
                {noWay ? null : <th scope="col">Way</th>}
                {ampShow ? (
                  <>
                    <th scope="col">Amp IP</th>
                    <th scope="col">Output</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {c.rows.map((r, n) => {
                const banded = shade[n] === true;
                const band = banded ? ' cart-band' : '';
                const starts = n > 0 && carts.breaks.includes(n);
                const forced = starts && carts.forced.includes(n);
                const previous = c.rows[n - 1];
                return (
                <tr key={enclosureLabel(r)} className={starts ? 'cart-start' : undefined} data-testid="enclosure-row">
                  <td className={`cart-strip${band}`}>
                    {n === 0 ? null : forced ? (
                      <span className="cart-forced" title="The type changes here, so a new cart starts">
                        <span className="visually-hidden">A new cart starts here, because the type changes</span>
                      </span>
                    ) : locked === true ? (
                      starts ? (
                        <span className="cart-forced">
                          <span className="visually-hidden">A new cart starts here</span>
                        </span>
                      ) : null
                    ) : (
                      <button
                        type="button"
                        className="cart-break"
                        aria-pressed={starts}
                        aria-label={`Cart break between enclosures ${previous ? enclosureLabel(previous) : ''} and ${enclosureLabel(r)}`}
                        onClick={() => onCartBreak(n)}
                      />
                    )}
                  </td>
                  <th scope="row" className={band.trim() || undefined}>{enclosureLabel(r)}</th>
                  <td className={`left${band}`}>{r.type}</td>
                  {hasPanflex ? (
                    <td className={`n${band}`} title={r.panflexPrinted ? `Report: ${r.panflexPrinted}` : undefined}>
                      {panflexLines(r, ' (side not known)').map((line, k) => (
                        <span key={k} className="panflex-line">
                          {line}
                        </span>
                      ))}
                    </td>
                  ) : null}
                  {hasAngles ? <td className={`n${band}`}>{num(r.angle)}</td> : null}
                  {(noWay ? (['feeder'] as const) : (['feeder', 'way'] as const)).map((field) => (
                    <td key={field} className={`patch-cell${band}`}>
                      <PatchInput
                        label={`${field === 'feeder' ? 'Feeder' : 'Way'}, enclosure ${enclosureLabel(r)} of ${c.name}`}
                        value={patch[n]?.[field] ?? ''}
                        disabled={locked === true}
                        onChange={(v) => onPatch(n, field, v)}
                      />
                    </td>
                  ))}
                  {ampShow ? (
                    <>
                    <td className={`patch-cell${band}`}>
                      <AmpIpInput
                        label={`Amp IP, enclosure ${enclosureLabel(r)} of ${c.name}`}
                        value={patch[n]?.ip ?? ''}
                        prefix={ampPrefix}
                        focused={ampFocus === n}
                        disabled={locked === true}
                        onFocus={() => setAmpFocus(n)}
                        onBlur={() => setAmpFocus((f) => (f === n ? null : f))}
                        onChange={(v) => onPatch(n, 'ip', v)}
                      />
                    </td>
                    <td className={`patch-cell${band}`}>
                      <OutputSelect label={`Output, enclosure ${enclosureLabel(r)} of ${c.name}`} value={patch[n]?.output ?? ''} disabled={locked === true} onChange={(v) => onPatch(n, 'output', v)} />
                    </td>
                    </>
                  ) : null}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {ampProblems.length === 0 ? null : (
          <ul className="amp-ip-errors" data-testid="amp-ip-errors">
            {ampProblems.map((p) => (
              <li key={p.row} className="field-error" role="alert">
                {p.message}
              </li>
            ))}
          </ul>
        )}
        </>
      )}
      <p className="card-key muted" data-testid="card-key">
        {cardKey(offsetInUse, zAxisZero ?? '', c.fixations.length > 0)}
      </p>
      {panflexNoteFor(c.rows) ? (
        <p className="card-key muted" data-testid="card-panflex-note">
          {panflexNoteFor(c.rows)}
        </p>
      ) : null}
      {editing ? (
        <Dialog title={`Edit ${c.name}`} onClose={() => setEditing(false)}>
          <label className="field title-field">
            <span>Card title</span>
            <input
              type="text"
              value={titleText}
              maxLength={TITLE_MAX}
              disabled={locked === true}
              // A title is one line of plain text. The file refuses control characters, so they are dropped as they are typed.
              onChange={(e) => onTitle(plain(e.target.value, false))}
              placeholder={reportName}
              autoComplete="off"
            />
          </label>

          <label className="field note-field">
            <span>Notes for the crew</span>
            <textarea
              value={note}
              maxLength={NOTES_MAX}
              rows={3}
              disabled={locked === true}
              // Line breaks stay; any other control character is dropped.
              onChange={(e) => onNote(plain(e.target.value, true))}
              aria-describedby={`${id}-note-count`}
            />
            <span id={`${id}-note-count`} className="muted">
              {note.length} of {NOTES_MAX} characters.
            </span>
          </label>

          {c.pickups.map((p) => (
            <SymbolField
              key={p.which}
              label={c.pickups.length > 1 ? `Plot symbol, ${pickupWord(p)} pickup` : 'Plot symbol'}
              marker={markers[p.which]}
              values={symbolValues}
              disabled={locked === true}
              onChange={(m) => onMarker(p.which, m)}
            />
          ))}

          {c.pickups.map((p, k) => (
            <ExtraWeightField
              key={p.which}
              hint={k === 0}
              pairedWith={pairedWith}
              heldBy={mirrorOf}
              label={c.pickups.length > 1 ? `Additional weight, ${pickupWord(p)} pickup (kg)` : 'Additional weight (kg)'}
              value={extras[p.which]}
              disabled={locked === true || mirrorOf !== undefined}
              onChange={(t) => onExtra(p.which, t)}
            />
          ))}

          {c.pickups.length > 0 ? <DepthField label={c.pickups.length > 1 && c.pickups.every((p) => p.side === undefined && !p.pullback) ? 'Rear pickup to max depth (m)' : c.pickups.some((p) => p.pullback) ? 'Front pickup to max depth (m)' : 'Pickup to max depth (m)'} value={depth} disabled={locked === true} onChange={onDepth} /> : null}

          <label className="field offset-field">
            <span>Build level offset (m)</span>
            <TypedInput
              inputMode="decimal"
              value={offsetText}
              disabled={locked === true}
              onText={onOffset}
              placeholder="0"
              autoComplete="off"
              unit="m"
              check={checkOffset}
              example="0.3"
              limit={OFFSET_LIMIT.limitText}
              soft={OFFSET_LIMIT.softText}
              consequence="The heights are hidden until it is fixed."
            />
            <span className="field-hint">Taken off the report heights of this array. Blank means none: the heights are the report's own. A mirror image with none takes its partner's.</span>
          </label>

          <div className="dialog-actions">
            <button type="button" className="button primary" onClick={() => setEditing(false)}>
              Done
            </button>
          </div>
        </Dialog>
      ) : null}
    </article>
  );
}

/** The additional weight of one pickup, typed in kilograms. It is added to the pickup's load and the array's total, and shown as its own item. */
function ExtraWeightField({ label, value, disabled, onChange, hint, pairedWith, heldBy }: { label: string; value: string; disabled: boolean; onChange: (text: string) => void; hint: boolean; pairedWith: string | undefined; heldBy: string | undefined }) {
  const id = useId();
  return (
    <label className="field extra-field" htmlFor={id}>
      <span>{label}</span>
      <TypedInput
        id={id}
        inputMode="decimal"
        value={value}
        disabled={disabled}
        // Plain digits and a point, at most two decimals. A figure that cannot be used is red and counts as blank.
        unit="kg"
        check={checkExtra}
        example="12.5"
        limit={ADDITIONAL_WEIGHT_LIMIT.limitText}
        soft={ADDITIONAL_WEIGHT_LIMIT.softText}
        onText={onChange}
        aria-describedby={[hint ? `${id}-help` : '', pairedWith ? `${id}-mirror` : ''].filter(Boolean).join(' ') || undefined}
      />
      {hint ? (
        <span id={`${id}-help`} className="muted">
          Optional. Added to this pickup's load and to the array's total weight on the plot and the rigging summary, where it is also listed on its own. The card shows the report's array weight only.
        </span>
      ) : null}
      {pairedWith ? (
        <span id={`${id}-mirror`} className="muted" data-testid="extra-mirror-hint">
          {heldBy ? (value.trim() === '' ? `Type it on ${heldBy}. It applies to both sides.` : `Typed on ${heldBy}. It applies to both sides.`) : `Also applies to the mirrored array: ${pairedWith}`}
        </span>
      ) : null}
    </label>
  );
}

/**
 * The distance from the pickup (the rear one when there are two) to the rear of the array, which Soundvision shows but the report
 * does not carry. The plot draws the outline of an array with a pickup only when it is typed.
 */
function DepthField({ label, value, disabled, onChange }: { label: string; value: string; disabled: boolean; onChange: (text: string) => void }) {
  const id = useId();
  return (
    <label className="field depth-field" htmlFor={id}>
      <span>{label}</span>
      <TypedInput
        id={id}
        inputMode="decimal"
        value={value}
        disabled={disabled}
        autoComplete="off"
        unit="m"
        check={checkDepth}
        example="1.25"
        limit={DEPTH_LIMIT.limitText}
        onText={onChange}
        aria-describedby={`${id}-help`}
      />
      <span id={`${id}-help`} className="muted">
        Shown in Soundvision but not in the report.
      </span>
    </label>
  );
}

/** The symbol of one pickup on the rigging plot: one of the four shapes, each named with the value written for it in Settings. */
function SymbolField({ label, marker, values, disabled, onChange }: { label: string; marker: Marker; values: Readonly<SymbolValues>; disabled: boolean; onChange: (m: Marker) => void }) {
  const id = useId();
  return (
    <fieldset className="field symbol-field">
      <legend>{label}</legend>
      <label htmlFor={`${id}-shape`} className="visually-hidden">
        {label}: shape
      </label>
      <select id={`${id}-shape`} value={marker.shape} disabled={disabled} onChange={(e) => onChange({ shape: e.target.value as Shape })}>
        {SHAPES.map((shape) => (
          <option key={shape} value={shape}>
            {`${symbolValue(values, shape)}, ${SHAPE_NAME[shape]}`}
          </option>
        ))}
      </select>
    </fieldset>
  );
}

/**
 * One feeder or way: a short piece of text, up to PATCH_MAX characters. A single digit is coloured as the printed chip is. It is notes
 * only, so nothing is checked or counted. A space at the end is dropped when the box is left.
 */
export function PatchInput({ label, value, disabled, onChange, plain = false }: { label: string; value: PatchValue; disabled: boolean; onChange: (v: PatchValue) => void; plain?: boolean }) {
  const digit = cleanPatch(value);
  const colour = !plain && isPatchDigit(digit) ? PATCH_COLOURS[digit] : null;
  return (
    <input
      type="text"
      className="patch-input"
      aria-label={label}
      value={value}
      disabled={disabled}
      maxLength={PATCH_MAX}
      // Text, not digits: a cable number such as MC12-3 is as likely as a single way digit.
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      onChange={(e) => onChange(typedPatch(e.target.value))}
      onBlur={() => {
        if (cleanPatch(value) !== value) onChange(cleanPatch(value));
      }}
      style={colour ? { backgroundColor: colour.fill, color: colour.text, borderColor: colour.outline ?? colour.fill } : undefined}
      title={colour?.name}
    />
  );
}

/**
 * The Amp IP of one enclosure: a loose device number, 1 to 254 or two of them joined by a point, such as 12 or 1.12. It is notes only, so
 * nothing is checked against a network. What is typed stays in the box. Text the sheet cannot use turns the box red and counts as blank; a
 * start such as 12. is judged only when the box is left. The message is listed under the table, where a cell has no room for it.
 */
function AmpIpInput({ label, value, prefix, focused, disabled, onFocus, onBlur, onChange }: { label: string; value: string; prefix: string; focused: boolean; disabled: boolean; onFocus: () => void; onBlur: () => void; onChange: (v: string) => void }) {
  const state = checkAmpIp(value);
  const red = state === 'refused' || (state === 'partial' && !focused);
  return (
    <input
      type="text"
      className="patch-input amp-ip-input"
      aria-label={label}
      aria-invalid={red}
      value={value}
      disabled={disabled}
      maxLength={AMP_IP_TYPING_MAX}
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      title={state === 'ok' ? `${prefix}${value.trim()}` : undefined}
      onFocus={onFocus}
      onChange={(e) => onChange(typedAmpIp(e.target.value))}
      onBlur={() => {
        onBlur();
        if (cleanAmpIp(value) !== value) onChange(cleanAmpIp(value));
      }}
    />
  );
}

/** The output of an amp for one enclosure: blank, or one of A, B, C, D, AB, CD, ABC, BCD and ABCD. A blank shows no text. */
function OutputSelect({ label, value, disabled, onChange }: { label: string; value: AmpOutput; disabled: boolean; onChange: (v: AmpOutput) => void }) {
  return (
    <select className="patch-input amp-output" aria-label={label} value={value} disabled={disabled} onChange={(e) => isAmpOutput(e.target.value) && onChange(e.target.value)}>
      <option value="" />
      {AMP_OUTPUTS.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

/** The carts of one array: what they are now, and a way back to automatic while they are set by hand. The sizes live in Settings. */
function CartControls({ carts, locked, onReset }: { carts: CartsOf; locked: boolean; onReset: () => void }) {
  return (
    <div className="carts-field" data-testid="carts">
      <p className="carts-summary" data-testid="carts-summary">
        {`Carts: ${groupsText(carts.groups)}${carts.manual ? ', set by hand' : ''}`}
      </p>
      {locked || !carts.manual ? null : (
        <button type="button" className="button" onClick={onReset}>
          Back to carts set by the app
        </button>
      )}
    </div>
  );
}
