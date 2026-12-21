// Reading a number the person types or pastes. One rule for every number box: plain digits and a point, nothing else.
// The unit is fixed by the box and the person never types one. The minus sign may be the Unicode one. A comma, a unit, a
// thousands separator and an exponent are refused. A figure is never turned into a different one: a box that cannot read what
// was typed says so and counts as blank.

/** The units a number box carries. The box shows it beside the figure. 'whole' is a count with no unit and no point. */
export type TypedUnit = 'kg' | 'm' | 'deg' | 'whole';

/** What was typed or pasted, trimmed, with the Unicode minus sign as a hyphen. Nothing else is changed. */
export function readTyped(text: string): string {
  return text.trim().replace(/−/g, '-');
}

/** The form a figure may take: whether a minus is allowed, how many whole digits and how many decimals at most. */
export interface FigureShape {
  signed: boolean;
  ints: number;
  decimals: number;
}

const patternOf = (shape: FigureShape, ints: number): RegExp =>
  new RegExp(`^${shape.signed ? '-?' : ''}\\d{1,${ints}}${shape.decimals > 0 ? `(\\.\\d{1,${shape.decimals}})?` : ''}$`);

/** The most whole digits a figure may have and still count as a number outside its limit, not as text that is not a number. */
const PLAIN_INTS = 15;

/** The figure a text reads as under a shape, or null when the text is not that shape. The limits of the box are not checked here. */
export function readFigure(text: string, shape: FigureShape): number | null {
  const t = readTyped(text);
  if (!patternOf(shape, shape.ints).test(t)) return null;
  const n = Number(t);
  return Object.is(n, -0) ? 0 : n;
}

/**
 * What a box holds, judged for the person: blank, a figure that can be used, a figure that can be used but is over the soft limit
 * of the box (so it is asked to be checked), a start that may still become a figure (a lone minus, 12.), text that cannot be a
 * figure, or a plain number that the box does not take (too large, zero where it must be above zero, too many digits). `typing`
 * says what may still become a figure, and `overSoft` which figures that can be used are to be checked.
 */
export type TypedState = 'blank' | 'ok' | 'soft' | 'partial' | 'unreadable' | 'outside';

export function judgeFigure(
  text: string,
  shape: FigureShape,
  inLimit: (n: number) => boolean,
  typing: (text: string) => boolean,
  overSoft: (n: number) => boolean = () => false,
): TypedState {
  const t = readTyped(text);
  if (t === '') return 'blank';
  const n = readFigure(t, shape);
  if (n !== null && inLimit(n)) return overSoft(n) ? 'soft' : 'ok';
  if (patternOf(shape, PLAIN_INTS).test(t)) return 'outside';
  return typing(t) ? 'partial' : 'unreadable';
}

/** The name of a unit in the message of a box. */
const UNIT_NAME: Record<TypedUnit, string> = { kg: 'kilograms', m: 'metres', deg: 'degrees', whole: 'a whole number' };

const DECIMALS_WORD = ['No decimals', 'One decimal', 'Two decimals'];

/** A start that was left unfinished: a lone minus or point, or a figure ending in a point. */
const UNFINISHED = /^-?(\d+\.|\.)?$/;

/** A figure of plain digits with a point and more decimals than the box takes: right in every way but its length. */
const TOO_MANY_DECIMALS = /^-?\d+\.\d+$/;

/**
 * What the box tells the person about a figure it does not use: the text exactly as typed, why, and what the sheet does instead.
 * A figure with too many decimals and one left unfinished (12. or a lone minus) each have a message of their own, so the person is
 * not told to type digits and a point when that is what was typed. `decimals` is how many the box takes, two unless it says otherwise.
 */
export function typedMessage(state: 'unreadable' | 'outside', typed: string, o: { unit: TypedUnit; example: string; limit: string; then: string; decimals?: number }): string {
  if (state === 'outside') return `"${typed}" is outside the limit (${o.limit}). ${o.then}`;
  const t = readTyped(typed);
  if (o.unit !== 'whole' && t !== '' && UNFINISHED.test(t)) return `"${typed}" is not finished. Finish the number, for example ${o.example}. ${o.then}`;
  const decimals = o.decimals ?? 2;
  if (o.unit !== 'whole' && decimals > 0 && TOO_MANY_DECIMALS.test(t)) {
    const examples = decimals === 1 ? '0.3 or 12.5' : '0.3 or 12.25';
    return `"${typed}" has too many decimals. ${DECIMALS_WORD[decimals] ?? `${decimals} decimals`} at most, such as ${examples}, in ${UNIT_NAME[o.unit]}. ${o.then}`;
  }
  const how = o.unit === 'whole' ? 'digits only' : `digits and a point only, in ${UNIT_NAME[o.unit]}`;
  return `"${typed}" cannot be used. Type ${how}, such as ${o.example}. ${o.then}`;
}
