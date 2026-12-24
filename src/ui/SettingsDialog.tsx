// Settings: the choices that apply to the whole job rather than to one card. The cart sizes, the side labels, the value written
// for each plot symbol, and whether the exact mirror images are shown. Each keeps its saved behaviour and is switched off in a read-only
// file. The Origin (P0) note and the venue sit under the rigging plot preview.

import { useId, useState, type ReactNode } from 'react';
import { checkCartSize, defaultCartSizes, parseCartSize, sizeFor, type CartSize } from '../engine/carts';
import { checkGrid, GRID_DEFAULT_M, GRID_MAX_M, GRID_MIN_M, gridText, parseGridM } from '../engine/grid';
import { AMP_PREFIX_MAX, isValidAmpPrefix } from '../engine/patch';
import { isTypingPrefix, isValidPrefix, PREFIX_MAX, prefixesOf, sharedPrefixes } from '../engine/prefixes';
import { cleanSymbolValue, DEFAULT_SYMBOL_VALUES, SHAPE_NAME, SHAPES, SYMBOL_VALUE_MAX, symbolValue, type Shape } from '../engine/markers';
import { CART_SIZE_LIMIT, GRID_LIMIT } from '../engine/typed-limits';
import { Dialog } from './Dialog';
import type { Doc, Job } from './document';
import type { SheetModel } from './sheet-model';
import { SymbolIcon } from './SymbolIcon';
import { LogoField } from './LogoField';
import { TypedInput } from './TypedInput';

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
function PrefixField({ label, value, disabled, onValue }: { label: string; value: string; disabled: boolean; onValue: (prefix: string) => void }) {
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
        aria-describedby={bad ? `${id}-hint` : undefined}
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
      {bad ? (
        <span id={`${id}-hint`} className="field-error">
          {`Type 1 to ${PREFIX_MAX} letters or digits.`}
        </span>
      ) : null}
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
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => {
          if (isValidAmpPrefix(e.target.value)) onValue(e.target.value);
        }}
      />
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

/**
 * One folding section of Settings. It is a native details element, so it opens with the keyboard as well. Whether it
 * starts open is settled when Settings opens: typing does not fold or unfold it.
 */
function Section({ title, startOpen = false, children }: { title: string; startOpen?: boolean; children: ReactNode }) {
  const id = useId();
  const [open] = useState(startOpen);
  return (
    <details open={open} aria-labelledby={id}>
      <summary>
        <h3 id={id}>{title}</h3>
      </summary>
      {children}
    </details>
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
        <Section title="Cards" startOpen>
          <p className="field-hint">
            Carts: how many enclosures of each type make a cart.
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
        </Section>

        <Section title="Patching">
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.motorShow} disabled={locked} onChange={(e) => onJob({ motorShow: e.target.checked })} />
              <span>Motor patching in the rigging summary</span>
            </label>
          </div>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.ampShow} disabled={locked} onChange={(e) => onJob({ ampShow: e.target.checked })} />
              <span>Show Amp IP and Output on the cards</span>
            </label>
          </div>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.ampIpPrefixShow} disabled={locked || !doc.job.ampShow} onChange={(e) => onJob({ ampIpPrefixShow: e.target.checked })} />
              <span>Show the Amp IP prefix on the cards</span>
            </label>
          </div>
          <AmpPrefixField value={doc.job.ampIpPrefix} disabled={locked || !doc.job.ampShow} onValue={(ampIpPrefix) => onJob({ ampIpPrefix })} />
        </Section>

        <Section title="Mirrored arrays">
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.mirrorAuto} disabled={locked} onChange={(e) => onJob({ mirrorAuto: e.target.checked })} />
              <span>Copy changes to the mirror as I type</span>
            </label>
          </div>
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
        </Section>

        <Section title="Rigging plot" startOpen={sharedPrefixes(prefixesOf(doc.job)).length > 0}>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.sideLabels} disabled={locked} onChange={(e) => onJob({ sideLabels: e.target.checked })} />
              <span>Show side labels on the rigging plot</span>
            </label>
          </div>
          <div className="field">
            <label className="check-field">
              <input type="checkbox" checked={doc.job.showCl} disabled={locked} onChange={(e) => onJob({ showCl: e.target.checked })} />
              <span>Show CL on the plot</span>
            </label>
          </div>
          <GridField value={doc.job.gridM} disabled={locked} onValue={(gridM) => onJob({ gridM })} />
          <div className="field" role="group" aria-labelledby="settings-prefixes">
            <h4 id="settings-prefixes" className="settings-subhead">
              Label prefixes
            </h4>
            <span className="field-hint">The letters in front of the number of each point, on the plot, in the tables, in the DXF and in the PDF.</span>
            <div className="settings-sizes">
              <PrefixField label="Array pickups" value={doc.job.prefixPa} disabled={locked} onValue={(prefixPa) => onJob({ prefixPa })} />
              <PrefixField label="Auto cable picks" value={doc.job.prefixCp} disabled={locked} onValue={(prefixCp) => onJob({ prefixCp })} />
              <PrefixField label="Cable bridges" value={doc.job.prefixCb} disabled={locked} onValue={(prefixCb) => onJob({ prefixCb })} />
              <PrefixField label="Custom points" value={doc.job.prefixCustom} disabled={locked} onValue={(prefixCustom) => onJob({ prefixCustom })} />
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
        </Section>

        <Section title="Logo">
          <LogoField logo={doc.job.logo} locked={locked} onLogo={(logo) => onJob({ logo })} />
        </Section>
      </div>
      <div className="dialog-actions">
        <button type="button" className="button primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
