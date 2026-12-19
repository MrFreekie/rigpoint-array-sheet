import { useId, useRef, useState, type InputHTMLAttributes } from 'react';
import { figureBeforePartialUnit, looksGrouped, readTyped, type TypedUnit } from '../engine/typed-number';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type' | 'value'> {
  value: string;
  /** The unit of the figure. It may follow what is typed or pasted (12.5 kg) and is taken off. */
  unit: TypedUnit;
  /** True for what may be kept while the figure is being written, as the engine's isTyping functions say. */
  typing: (text: string) => boolean;
  /** A short example of a figure the box takes, for the message. */
  example: string;
  onText: (text: string) => void;
}

const UNIT_NAME: Record<TypedUnit, string> = { kg: 'kilograms', m: 'metres', deg: 'degrees' };

/**
 * A box for a figure. A comma is read as a decimal point and the unit may follow the figure. Text that cannot be read is not
 * kept, and the box says so, with what was refused, until the next change that is kept or the person leaves the box.
 *
 * Two cases are judged with care, because a wrong figure must never be kept without a word. A figure written with a thousands
 * separator (1,250, a comma typed in the run) is refused and the box goes back to what it held before the keys now being typed, since the keys before it (1,2 then
 * 1,25) were already kept as small figures. A unit that is still being typed (12.5 then k, then g) is shown as typed and judged
 * when the box is left.
 */
export function TypedInput({ value, unit, typing, example, onText, onBlur, onFocus, ...rest }: Props) {
  const id = useId();
  const [refused, setRefused] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  // What the box held before the keys now being typed, so a refused figure can put it back (see above).
  const runStart = useRef(value);
  const running = useRef(false);
  const commaTyped = useRef(false);
  return (
    <>
      <input
        {...rest}
        type="text"
        value={draft ?? value}
        aria-describedby={[rest['aria-describedby'], refused === null ? null : `${id}-refused`].filter(Boolean).join(' ') || undefined}
        onFocus={(e) => {
          running.current = false;
          onFocus?.(e);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          const shown = draft ?? value;
          // Keys typed one after another are one run. A paste, or a key that replaces or edits the text, starts another.
          if (!(running.current && raw.length === shown.length + 1 && raw.startsWith(shown))) {
            runStart.current = value;
            commaTyped.current = false;
          }
          running.current = true;
          if (raw.includes(',')) commaTyped.current = true;
          const read = readTyped(raw, unit);
          const figure = figureBeforePartialUnit(raw, unit);
          if (typing(read)) {
            setRefused(null);
            setDraft(null);
            onText(read);
          } else if (figure !== null && typing(readTyped(figure))) {
            setRefused(null);
            setDraft(raw);
          } else {
            setDraft(null);
            setRefused(raw);
            if (commaTyped.current && looksGrouped(read)) onText(runStart.current);
          }
        }}
        onBlur={(e) => {
          // A unit left unfinished is judged now: the box goes back to what it kept, and the message stays to say what was refused.
          running.current = false;
          setRefused(draft);
          setDraft(null);
          onBlur?.(e);
        }}
      />
      {refused === null ? null : (
        <span id={`${id}-refused`} role="alert" className="field-error">
          {`"${refused.slice(0, 20)}" was not kept. Type a number of ${UNIT_NAME[unit]}, such as ${example}.`}
        </span>
      )}
    </>
  );
}
