import { useState, type ComponentProps } from 'react';
import { typedShown, typedStored } from '../engine/x-axis';
import { TypedInput } from './TypedInput';

type Props = ComponentProps<typeof TypedInput> & {
  /** How far the origin in use lies from the Soundvision origin along this box, or 0. */
  shift: number;
};

/**
 * A figure box that shows and takes a Y from the added X axis while the file keeps the Soundvision figure. What was typed is kept
 * as typed for as long as it still stands for the stored figure, so "1.0" on the way to "1.05" is not tidied to "1".
 */
export function ShiftedInput({ shift, value, onText, check, limit, ...rest }: Props) {
  const [draft, setDraft] = useState<{ typed: string; stored: string; shift: number } | null>(null);
  if (shift === 0) return <TypedInput {...rest} value={value} onText={onText} check={check} limit={limit} />;
  const typed = draft !== null && draft.stored === value && draft.shift === shift ? draft.typed : typedShown(value, shift);
  return (
    <TypedInput
      {...rest}
      value={typed}
      // Judged as what will be stored, so the limit is the file's. The range quoted is the one the person types in.
      check={(t) => check(typedStored(t, shift))}
      limit={`${(-9999 - shift).toFixed(2)} to ${(9999 - shift).toFixed(2)} m`}
      onText={(t) => {
        const stored = typedStored(t, shift);
        setDraft({ typed: t, stored, shift });
        onText(stored);
      }}
    />
  );
}
