// Settings: the choices that apply to the whole job rather than to one card. The cart sizes, the side labels, the value written
// for each plot symbol, and whether the exact mirror images are shown. Each keeps its saved behaviour and is switched off in a read-only
// file. The Origin (P0) note and the venue sit under the rigging plot preview.

import { useId, useState } from 'react';
import { checkCartSize, defaultCartSizes, parseCartSize, sizeFor, type CartSize } from '../engine/carts';
import { checkGrid, GRID_DEFAULT_M, GRID_MAX_M, GRID_MIN_M, gridText, parseGridM } from '../engine/grid';
import { AMP_PREFIX_DEFAULT, AMP_PREFIX_MAX, isValidAmpPrefix } from '../engine/patch';
import { isTypingPrefix, isValidPrefix, PREFIX_MAX, PREFIXES_DEFAULT, prefixesOf, sharedPrefixes } from '../engine/prefixes';
import { cleanSymbolValue, DEFAULT_SYMBOL_VALUES, SHAPE_NAME, SHAPES, SYMBOL_VALUE_MAX, symbolValue, type Shape } from '../engine/markers';
import { CART_SIZE_LIMIT, GRID_LIMIT } from '../engine/typed-limits';
import { Dialog } from './Dialog';
import type { Doc, Job } from './document';
import type { SheetModel } from './sheet-model';
import { SymbolIcon } from './SymbolIcon';
import { LogoField } from './LogoField';
import { TypedInput } from './TypedInput';
import { checkCoord, cleanPointText } from '../engine/extra-points';
import { AXIS_LABEL_DEFAULT, AXIS_LABEL_MAX } from '../engine/x-axis';
import { COORD_XY_LIMIT } from '../engine/typed-limits';

interface Props {
  doc: Doc;
  model: SheetModel;
  locked: boolean;
  onJob: (patch: Partial<Job>) => void;
  onCartSizes: (sizes: CartSize[]) => void;
  onSymbolValue: (shape: Shape, text: string) => void;
  onSymbolValuesReset: () => void;
  showMirrors: boolean;
  onShowMirrors: (show: boolean) => void;
  onClose: () => void;
}

/** The types of enclosure in the arrays that are not deleted, in the order the report lists them, each once (ignoring case). */
export function reportTypes(model: SheetModel): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  model.sources.forEach((s, i) => {
    if (!model.live.has(i)) return;
    for (const c of s.cabinets) {
      const type = c.type.trim();
      const key = type.toLowerCase();
      if (type !== '' && !seen.has(key)) {
        seen.add(key);
        out.push(type);
      }
    }
  });
  return out;
}

/**
 * One type's boxes per cart. Blank means the type is not cut into carts. Digits only, from 1 to 24: anything else stays in the box,
 * red, with the message, and the type is not cut into carts until it is fixed. The red text lasts as long as Settings is open.
 */
function SizeField({ type, size, disabled, onSize }: { type: string; size: number | undefined; disabled: boolean; onSize: (size: number | undefined) => void }) {
  const id = useId();
  const [text, setText] = useState(size === undefined ? '' : String(size));
  // When the size changes from outside (Reset to the usual sizes), show it. Adjusting state while rendering, not in an effect.
  // A size this box set itself is the one its text reads as, and the text stays as typed.
  const [seen, setSeen] = useState(size);
  if (size !== seen) {
    setSeen(size);
    if (size !== (parseCartSize(text) ?? undefined)) setText(size === undefined ? '' : String(size));
  }
  return (
    <div className="settings-size">
      <label htmlFor={id}>
        {type}
      </label>
      <TypedInput
        id={id}
        inputMode="numeric"
        value={text}
        disabled={disabled}
        placeholder="one block"
        autoComplete="off"
        unit="whole"
        check={checkCartSize}
        example="4"
        limit={CART_SIZE_LIMIT.limitText}
        consequence="This type is not cut into carts until it is fixed."
        onText={(next) => {
          setText(next);
          onSize(parseCartSize(next) ?? undefined);
        }}
      />
    </div>
  );
}

/**
 * The value written for one plot symbol, with the shape drawn beside it. A blank field goes back to the usual value when the
 * person leaves it; while they type, a blank is not kept.
 */
function SymbolRow({ shape, value, disabled, onValue }: { shape: Shape; value: string; disabled: boolean; onValue: (text: string) => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  return (
    <div className="settings-size">
      <label htmlFor={id}>
        <SymbolIcon shape={shape} /> <span>Symbol, {SHAPE_NAME[shape]}</span>
      </label>
      <input
        id={id}
        type="text"
        value={text}
        disabled={disabled}
        maxLength={SYMBOL_VALUE_MAX}
        autoComplete="off"
        onChange={(e) => {
          const next = cleanSymbolValue(e.target.value);
          setText(next);
          if (next.trim() !== '') onValue(next);
        }}
        onBlur={() => {
          if (text.trim() === '') {
            onValue('');
            setText(DEFAULT_SYMBOL_VALUES[shape]);
          }
        }}
      />
    </div>
  );
}

/**
 * The grid spacing of the rigging plot in metres. A value that is not a number from 1 to 100 is not kept; a blank field goes
 * back to 10 m when the person leaves it.
 */
/** One label prefix. A prefix is never blank: a box left blank goes back to the value it had. */
function PrefixField({ label, value, usual, disabled, onValue }: { label: string; value: string; usual: string; disabled: boolean; onValue: (prefix: string) => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  const bad = !isValidPrefix(text);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={text}
        disabled={disabled}
        maxLength={PREFIX_MAX}
        aria-invalid={bad}
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          if (!isTypingPrefix(e.target.value)) return;
          setText(e.target.value);
          if (isValidPrefix(e.target.value)) onValue(e.target.value);
        }}
        onBlur={() => {
          if (bad) setText(value);
        }}
      />
      <span id={`${id}-hint`} className={bad ? 'field-error' : 'field-hint'}>
        {bad ? `Type 1 to ${PREFIX_MAX} letters or digits.` : `Usually ${usual}. Up to ${PREFIX_MAX} letters or digits, kept as typed.`}
      </span>
    </div>
  );
}

/**
 * The text printed in small type before each Amp IP on the cards. Up to 16 letters, digits, points, hyphens and colons, or blank; a key
 * that is not one of them is not taken, so the box is never red. A subnet such as 192.168.1. is fine. It is kept in the file.
 */
function AmpPrefixField({ value, disabled, onValue }: { value: string; disabled: boolean; onValue: (prefix: string) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>Amp IP prefix</label>
      <input
        id={id}
        type="text"
        value={value}
        disabled={disabled}
        maxLength={AMP_PREFIX_MAX}
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          if (isValidAmpPrefix(e.target.value)) onValue(e.target.value);
        }}
      />
      <span id={`${id}-hint`} className="field-hint">
        {`Up to ${AMP_PREFIX_MAX} letters, digits, points, hyphens and colons, such as ${AMP_PREFIX_DEFAULT} or the subnet 192.168.1.`}
      </span>
    </div>
  );
}

function GridField({ value, disabled, onValue }: { value: number; disabled: boolean; onValue: (m: number) => void }) {
  const id = useId();
  const [text, setText] = useState(gridText(value));
  // The grid in use is 10 m whenever the box cannot be read, so the text a box set itself is the one its figure reads as.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== (parseGridM(text) ?? GRID_DEFAULT_M)) setText(gridText(value));
  }
  return (
    <div className="field">
      <label htmlFor={id}>Grid size (m)</label>
      <TypedInput
        id={id}
        inputMode="decimal"
        value={text}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        autoComplete="off"
        unit="m"
        check={checkGrid}
        example="10"
        limit={GRID_LIMIT.limitText}
        consequence={`The grid uses ${GRID_DEFAULT_M} m until it is fixed.`}
        onText={(next) => {
          setText(next);
          onValue(parseGridM(next) ?? GRID_DEFAULT_M);
        }}
        onBlur={() => {
          if (text.trim() === '') setText(gridText(GRID_DEFAULT_M));
        }}
      />
      <span id={`${id}-hint`} className="field-hint">
        {`The spacing of the grid lines on the plot, from ${GRID_MIN_M} to ${GRID_MAX_M} m. Usually ${GRID_DEFAULT_M}. It does not change the scale.`}
      </span>
    </div>
  );
}

function XAxisFields({ job, disabled, onJob }: { job: Doc['job']; disabled: boolean; onJob: Props['onJob'] }) {
  const id = useId();
  const off = disabled || !job.xAxisShow;
  return (
    <div className="field" role="group" aria-labelledby={`${id}-head`}>
      <h4 id={`${id}-head`} className="settings-subhead">
        X axis
      </h4>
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

export function SettingsDialog({ doc, model, locked, onJob, onCartSizes, onSymbolValue, onSymbolValuesReset, showMirrors, onShowMirrors, onClose }: Props) {
  const types = reportTypes(model);
  const setSize = (type: string, size: number | undefined) => {
    const key = type.trim().toLowerCase();
    const same = (c: CartSize) => c.type.trim().toLowerCase() === key;
    if (size === undefined) onCartSizes(doc.cartSizes.filter((c) => !same(c)));
    else onCartSizes(doc.cartSizes.some(same) ? doc.cartSizes.map((c) => (same(c) ? { ...c, size } : c)) : [...doc.cartSizes, { type, size }]);
  };
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="settings">
        <section aria-labelledby="settings-cards">
          <h3 id="settings-cards">Cards</h3>
          <p className="field-hint">
            Carts: how many enclosures of each type make a cart. Arrays are cut into carts of this size, from the top for a flown array and from the bottom for a stack, and a
            new cart always starts where the type changes. Leave a type blank to keep it as one block. The cards print every other cart shaded.
          </p>
          <div className="settings-sizes" role="group" aria-label="Boxes per cart, for each type of enclosure">
            {types.map((t) => (
              <SizeField key={t.toLowerCase()} type={t} size={sizeFor(doc.cartSizes, t)} disabled={locked} onSize={(size) => setSize(t, size)} />
            ))}
          </div>
          <p>
            <button type="button" className="button" disabled={locked} onClick={() => onCartSizes(defaultCartSizes())}>
              Reset to the usual sizes
            </button>
          </p>
        </section>

        <section aria-labelledby="settings-mirror">
          <h3 id="settings-mirror">Mirrored arrays</h3>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.mirrorAuto} disabled={locked} onChange={(e) => onJob({ mirrorAuto: e.target.checked })} />
              <span>Copy changes to the mirror as I type</span>
            </label>
            <span className="field-hint">
              Feeder, way, output, plot symbols, pickup to max depth and build level offset. It replaces what the mirror has. Ticking it copies nothing by itself: use Copy to mirror on a card for what is already typed.
            </span>
          </div>
        </section>

        <section aria-labelledby="settings-amp">
          <h3 id="settings-amp">Amp IP and Output</h3>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.ampShow} disabled={locked} onChange={(e) => onJob({ ampShow: e.target.checked })} />
              <span>Show Amp IP and Output on the cards</span>
            </label>
            <span className="field-hint">Adds the two columns to the cards on screen. They print once something is typed in either. Turning this off hides them and keeps what was typed.</span>
          </div>
          <p className="field-hint">
            The Amp IP of an enclosure is a short number typed on its card, such as 12 or 1.12. This text can print in small type before it, so a card reads 192.168.1.12 and the box
            keeps the short form. It is kept in the file. Where a row has no room for it, it is left off that row and the typed number stays whole.
          </p>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.ampIpPrefixShow} disabled={locked || !doc.job.ampShow} onChange={(e) => onJob({ ampIpPrefixShow: e.target.checked })} />
              <span>Show the Amp IP prefix on the cards</span>
            </label>
          </div>
          <AmpPrefixField value={doc.job.ampIpPrefix} disabled={locked || !doc.job.ampShow} onValue={(ampIpPrefix) => onJob({ ampIpPrefix })} />
        </section>

        <section aria-labelledby="settings-plot">
          <h3 id="settings-plot">Rigging plot</h3>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.sideLabels} disabled={locked} onChange={(e) => onJob({ sideLabels: e.target.checked })} />
              <span>Show side labels on the rigging plot</span>
            </label>
            <span className="field-hint">Names House left, House right, Stage and Audience. Turn off for a show in the round.</span>
          </div>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.showCl} disabled={locked} onChange={(e) => onJob({ showCl: e.target.checked })} />
              <span>Show CL on the plot</span>
            </label>
            <span className="field-hint">Marks the Soundvision Y axis (X = 0) with CL at both ends and names it in the key.</span>
          </div>
          <XAxisFields job={doc.job} disabled={locked} onJob={onJob} />
          <GridField value={doc.job.gridM} disabled={locked} onValue={(gridM) => onJob({ gridM })} />
          <div className="field" role="group" aria-labelledby="settings-prefixes">
            <h4 id="settings-prefixes" className="settings-subhead">
              Label prefixes
            </h4>
            <span className="field-hint">The letters in front of the number of each point, on the plot, in the tables, in the DXF and in the PDF.</span>
            <div className="settings-sizes">
              <PrefixField label="Array pickups" value={doc.job.prefixPa} usual={PREFIXES_DEFAULT.pa} disabled={locked} onValue={(prefixPa) => onJob({ prefixPa })} />
              <PrefixField label="Auto cable picks" value={doc.job.prefixCp} usual={PREFIXES_DEFAULT.cp} disabled={locked} onValue={(prefixCp) => onJob({ prefixCp })} />
              <PrefixField label="Cable bridges" value={doc.job.prefixCb} usual={PREFIXES_DEFAULT.cb} disabled={locked} onValue={(prefixCb) => onJob({ prefixCb })} />
              <PrefixField label="Custom points" value={doc.job.prefixCustom} usual={PREFIXES_DEFAULT.custom} disabled={locked} onValue={(prefixCustom) => onJob({ prefixCustom })} />
            </div>
            {sharedPrefixes(prefixesOf(doc.job)).map((s) => (
              <span key={s} className="field-error" role="status" data-testid="prefix-warning">
                {s} use the same prefix, so their labels can repeat. Give each kind its own.
              </span>
            ))}
          </div>
          <div className="field" role="group" aria-labelledby="settings-symbols">
            <h4 id="settings-symbols" className="settings-subhead">
              Symbols
            </h4>
            <span className="field-hint">
              The rating written for each pickup symbol, for example 1.5 t or 500 kg. It is printed beside the load, and these values drive the OVER mark: a pickup is flagged when the report's total array weight is over its rating. A blank field goes back to the starting value.
            </span>
            <div className="settings-sizes">
              {SHAPES.map((shape) => (
                <SymbolRow key={shape} shape={shape} value={symbolValue(doc.symbolValues, shape)} disabled={locked} onValue={(text) => onSymbolValue(shape, text)} />
              ))}
            </div>
            <p>
              <button type="button" className="button" disabled={locked} onClick={onSymbolValuesReset}>
                Reset the symbols to the usual values
              </button>
            </p>
          </div>
        </section>

        <section aria-labelledby="settings-logo">
          <h3 id="settings-logo">Logo</h3>
          <LogoField logo={doc.job.logo} locked={locked} onLogo={(logo) => onJob({ logo })} />
        </section>
        <section aria-labelledby="settings-display">
          <h3 id="settings-display">Display</h3>
          {model.mirrorPairs > 0 ? (
            <label className="check-field">
              <input type="checkbox" checked={showMirrors} onChange={(e) => onShowMirrors(e.target.checked)} />
              <span>
                Show the {model.mirrorPairs} mirrored {model.mirrorPairs === 1 ? 'array' : 'arrays'} too (exact mirror images are hidden)
              </span>
            </label>
          ) : (
            <p className="muted">This report has no exact mirror images, so every array has its own card.</p>
          )}
        </section>
      </div>
      <div className="dialog-actions">
        <button type="button" className="button primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
