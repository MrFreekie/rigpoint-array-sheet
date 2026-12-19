import { describe, expect, it } from 'vitest';
import { parseCoord } from './extra-points';
import { isTypingExtra, parseExtra } from './extra-weight';
import { parseDepthM } from './depth';
import { parseGridM } from './grid';
import { figureBeforePartialUnit, looksGrouped, readTyped } from './typed-number';

describe('readTyped', () => {
  it('reads a comma as a decimal point', () => {
    expect(readTyped('12,5')).toBe('12.5');
    expect(readTyped('12,')).toBe('12.');
    expect(readTyped(',5')).toBe('.5');
  });

  it('leaves a text with more than one separator alone, so it is refused and never read as another figure', () => {
    expect(readTyped('1,250.5')).toBe('1,250.5');
    expect(readTyped('1,2,3')).toBe('1,2,3');
    expect(readTyped('1.250,5')).toBe('1.250,5');
  });

  it('takes the unit of the box off the end, with or without a space, in any case', () => {
    expect(readTyped('12,5kg', 'kg')).toBe('12.5');
    expect(readTyped('12.5 KG', 'kg')).toBe('12.5');
    expect(readTyped('12 kilograms', 'kg')).toBe('12');
    expect(readTyped('2,5 m', 'm')).toBe('2.5');
    expect(readTyped('2.5metres', 'm')).toBe('2.5');
    expect(readTyped('90°', 'deg')).toBe('90');
    expect(readTyped('-45 deg', 'deg')).toBe('-45');
  });

  it('keeps a unit that is not the box\'s, so the box refuses it', () => {
    expect(readTyped('12 m', 'kg')).toBe('12 m');
    expect(readTyped('12 kg', 'm')).toBe('12 kg');
    expect(readTyped('12 kg')).toBe('12 kg');
  });

  it('leaves a unit with no figure before it whole, so it is refused and never read as a blank', () => {
    expect(readTyped('m', 'm')).toBe('m');
    expect(readTyped(' kg ', 'kg')).toBe('kg');
    expect(readTyped('-m', 'm')).toBe('-m');
    expect(readTyped('metres', 'm')).toBe('metres');
  });

  it('trims and writes the minus sign as a hyphen', () => {
    expect(readTyped('  −1,5 ', 'm')).toBe('-1.5');
  });
});

describe('a weight pasted or typed with a comma or a unit', () => {
  const kept = (raw: string) => {
    const read = readTyped(raw, 'kg');
    return isTypingExtra(read) ? read : null;
  };

  it('is the figure that was written, never ten times it', () => {
    expect(kept('12,5')).toBe('12.5');
    expect(kept('12,5kg')).toBe('12.5');
    expect(kept('12,')).toBe('12.');
    expect(parseExtra(kept('12,5kg') ?? '')).toBe(12.5);
  });

  it('is refused when it cannot be read as one figure in kilograms', () => {
    for (const raw of ['1,250', '12 m', '12abc', 'abc', '1,2,3']) expect(kept(raw), raw).toBeNull();
  });
});

describe('the other number boxes read a comma as a point too', () => {
  it('reads depths, grid sizes and coordinates the same way', () => {
    expect(parseDepthM('1,25')).toBe(1.25);
    expect(parseGridM('2,5')).toBe(2.5);
    expect(parseCoord('−3,5')).toBe(-3.5);
    expect(parseCoord('1,2,3')).toBeNull();
  });
});

describe('figureBeforePartialUnit', () => {
  it('gives the figure of a text that ends in the start of the unit, which may still become a figure with its unit', () => {
    expect(figureBeforePartialUnit('12.5k', 'kg')).toBe('12.5');
    expect(figureBeforePartialUnit('12,5 kilogr', 'kg')).toBe('12,5');
    expect(figureBeforePartialUnit('3 met', 'm')).toBe('3');
    expect(figureBeforePartialUnit('45 de', 'deg')).toBe('45');
  });

  it('gives null for anything else', () => {
    expect(figureBeforePartialUnit('12.5', 'kg')).toBeNull();
    expect(figureBeforePartialUnit('12 x', 'kg')).toBeNull();
    expect(figureBeforePartialUnit('12 m', 'kg')).toBeNull();
    expect(figureBeforePartialUnit('k', 'kg')).toBeNull();
    expect(figureBeforePartialUnit('12 mm', 'm')).toBeNull();
  });
});

describe('looksGrouped', () => {
  it('spots a figure written with a thousands separator, which no box reads as a decimal', () => {
    expect(looksGrouped('1.200')).toBe(true);
    expect(looksGrouped('1,200')).toBe(true);
    expect(looksGrouped('1,250.5')).toBe(true);
    expect(looksGrouped('1.20')).toBe(false);
    expect(looksGrouped('120')).toBe(false);
    expect(looksGrouped('x')).toBe(false);
  });
});
