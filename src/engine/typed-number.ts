// Reading a number the person types or pastes. One place turns what arrives into the plain form every number box checks:
// a comma is a decimal point, the minus sign is a hyphen, and the unit of the box (kg, m or degrees) may follow the figure.
// Anything else is left as it is, so the box can refuse it and say so. A figure is never turned into a different one.

/** The units a number box may carry after the figure, with the words they are written in. */
export type TypedUnit = 'kg' | 'm' | 'deg';

const UNIT_WORDS: Record<TypedUnit, RegExp> = {
  kg: /\s*(?:kg|kgs|kilograms?)$/i,
  m: /\s*(?:m|metres?|meters?)$/i,
  deg: /\s*(?:°|deg|degrees?)$/i,
};

/**
 * What was typed or pasted, in plain form: trimmed, the unit of the box taken off the end, the minus sign as a hyphen and a single
 * comma as a point. A text with more than one comma or point (1,250.5) is left alone, because it cannot be read as one figure.
 * A unit with no figure before it ("m") is left whole, so it is refused and never read as a blank or a nought.
 */
export function readTyped(text: string, unit?: TypedUnit): string {
  let t = text.trim().replace(/−/g, '-');
  if (unit) {
    const figure = t.replace(UNIT_WORDS[unit], '').trimEnd();
    if (figure !== '' && figure !== '-') t = figure;
  }
  if ((t.match(/[.,]/g) ?? []).length === 1) t = t.replace(',', '.');
  return t;
}

const UNIT_SPELLINGS: Record<TypedUnit, readonly string[]> = {
  kg: ['kg', 'kgs', 'kilogram', 'kilograms'],
  m: ['m', 'metre', 'metres', 'meter', 'meters'],
  deg: ['deg', 'degree', 'degrees'],
};

/**
 * The figure of a text that ends in the start of the unit's name ("12.5k", "3 met"), or null. Such a text may still become a
 * figure with its unit as the next key comes, so a box waits to judge it. A complete unit is not a start: readTyped takes it off.
 */
export function figureBeforePartialUnit(text: string, unit: TypedUnit): string | null {
  const m = /^(.*?)\s*([a-z]+)$/i.exec(text.trim());
  const [, figure = '', word = ''] = m ?? [];
  if (figure === '' || !UNIT_SPELLINGS[unit].some((w) => w.length > word.length && w.startsWith(word.toLowerCase()))) return null;
  return figure;
}

/**
 * True for a text that reads like a figure with a thousands separator (1,250 or 1.250). No box takes three decimals, and a comma
 * is a decimal point here, so such a text is refused: reading 1,250 as 1.25 would be a figure one thousandth of the one meant.
 */
export const looksGrouped = (text: string): boolean => /\d[.,]\d{3}/.test(text);

