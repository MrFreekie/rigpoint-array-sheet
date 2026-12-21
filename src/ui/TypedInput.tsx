import { useId, useState, type InputHTMLAttributes } from 'react';
import { typedMessage, type TypedState, type TypedUnit } from '../engine/typed-number';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type' | 'value'> {
  value: string;
  /** The unit of the figure. The label shows it, and the person never types it. */
  unit: TypedUnit;
  /** What the box holds, as the engine's check functions say. */
  check: (text: string) => TypedState;
  /** A short example of a figure the box takes, for the message. */
  example: string;
  /** How many decimals the box takes, for the message when a figure has too many. Two unless it says otherwise. */
  decimals?: number;
  /** What the box takes, for the message when a figure is outside it, such as "0 to 100000 kg". */
  limit: string;
  /** What the box says beside a figure that is used but over its soft limit. Blank for a box with none. */
  soft?: string | null;
  /** What the sheet does with a box it cannot use, finishing the message. Blank unless the box says otherwise. */
  consequence?: string;
  onText: (text: string) => void;
}

/**
 * A box for a figure: plain digits and a point, in the unit the label states. What is typed goes on to the document exactly as
 * typed, so the box never changes a figure. Text that cannot be used, or a figure outside the limit, turns the box red and the
 * message says what was typed and what the sheet does instead. Both come from what the box holds, not from a flag of its own, so
 * the message stays after the person leaves the box and until a figure that can be used is typed. A figure over the soft limit is
 * used: the box stays as it is, and a message that is not red stays beside it, so the person can check the figure. A start that may
 * still become a figure (a lone minus, 12.) is not judged until the person leaves the box.
 */
export function TypedInput({ value, unit, check, example, limit, decimals, soft = null, consequence = 'This box counts as blank.', onText, onBlur, onFocus, ...rest }: Props) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const judged = check(value);
  const state = judged === 'partial' ? (focused ? 'ok' : 'unreadable') : judged;
  const refused = state === 'unreadable' || state === 'outside' ? state : null;
  const checkText = state === 'soft' ? soft : null;
  return (
    <>
      <input
        maxLength={20}
        {...rest}
        type="text"
        value={value}
        aria-invalid={refused !== null}
        aria-describedby={[rest['aria-describedby'], refused === null ? null : `${id}-refused`, checkText === null ? null : `${id}-check`].filter(Boolean).join(' ') || undefined}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onChange={(e) => onText(e.target.value)}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
      />
      {refused === null ? null : (
        <span id={`${id}-refused`} role="alert" className="field-error">
          {typedMessage(refused, value, { unit, example, limit, then: consequence, ...(decimals === undefined ? {} : { decimals }) })}
        </span>
      )}
      {checkText === null ? null : (
        <span id={`${id}-check`} role="status" className="field-check" data-testid="check-this-figure">
          {checkText}
        </span>
      )}
    </>
  );
}
