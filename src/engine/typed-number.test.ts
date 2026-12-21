import { describe, expect, it } from 'vitest';
import { checkCartSize, parseCartSize } from './carts';
import { checkDepth, parseDepthM } from './depth';
import { checkCoord, parseCoord } from './extra-points';
import { checkExtra, parseExtra } from './extra-weight';
import { checkGrid, parseGridM } from './grid';
import { checkAzimuth, checkLength, checkWidth, parseAzimuth, parseLength, parseWidth } from './cable-bridges';
import { checkOffset, parseOffset } from './sheet';
import { judgeFigure, readFigure, readTyped, typedMessage } from './typed-number';

/** Every text a box must refuse: the comma, a unit, a thousands separator, an exponent, a stray sign and a bare point. */
const REFUSED = ['12,5', '12.5 kg', '12.5kg', '1,250', '1.250', '1e3', '1E3', '12.5.1', '--5', '+5', '0x10', '12 5', '٣', 'abc', 'm', '12.', '.5', '.'];

describe('readTyped', () => {
  it('trims and turns the Unicode minus into a hyphen, and changes nothing else', () => {
    expect(readTyped('  12.5 ')).toBe('12.5');
    expect(readTyped('−2.5')).toBe('-2.5');
    expect(readTyped('\t-5\n')).toBe('-5');
  });

  it('leaves a comma and a unit where they are, so the box refuses them', () => {
    expect(readTyped('12,5')).toBe('12,5');
    expect(readTyped('12.5 kg')).toBe('12.5 kg');
    expect(readTyped('1,250.5')).toBe('1,250.5');
  });
});

describe('readFigure', () => {
  const shape = { signed: true, ints: 3, decimals: 2 };

  it('reads plain digits and a point', () => {
    expect(readFigure('12.5', shape)).toBe(12.5);
    expect(readFigure(' 7 ', shape)).toBe(7);
    expect(readFigure('−2.5', shape)).toBe(-2.5);
    expect(readFigure('007', shape)).toBe(7);
  });

  it('never reads a negative zero', () => {
    expect(Object.is(readFigure('-0', shape), 0)).toBe(true);
  });

  it('refuses too many whole digits, too many decimals and a minus where there is none', () => {
    expect(readFigure('1234', shape)).toBeNull();
    expect(readFigure('1.234', shape)).toBeNull();
    expect(readFigure('-5', { ...shape, signed: false })).toBeNull();
    expect(readFigure('2.5', { signed: false, ints: 2, decimals: 0 })).toBeNull();
  });
});

describe('judgeFigure', () => {
  const shape = { signed: false, ints: 2, decimals: 1 };
  const inLimit = (n: number): boolean => n > 0 && n <= 20;
  const typing = (t: string): boolean => /^\d{0,2}(\.\d?)?$/.test(t);
  const judge = (t: string) => judgeFigure(t, shape, inLimit, typing);

  it('says blank, ok, partial, unreadable and outside', () => {
    expect(judge('')).toBe('blank');
    expect(judge('   ')).toBe('blank');
    expect(judge('12.5')).toBe('ok');
    expect(judge('12.')).toBe('partial');
    expect(judge('.')).toBe('partial');
    expect(judge('12,5')).toBe('unreadable');
    expect(judge('1.25')).toBe('unreadable');
    expect(judge('21')).toBe('outside');
    expect(judge('0')).toBe('outside');
    expect(judge('150')).toBe('outside');
  });

  it('says soft for a figure that can be used and is over the soft limit, and only then', () => {
    const soft = (t: string) => judgeFigure(t, shape, inLimit, typing, (n) => n > 10);
    expect(soft('10')).toBe('ok');
    expect(soft('10.1')).toBe('soft');
    expect(soft('20')).toBe('soft');
    expect(soft('21')).toBe('outside');
    expect(soft('1,5')).toBe('unreadable');
    expect(soft('')).toBe('blank');
  });
});

describe('typedMessage', () => {
  const o = { unit: 'kg' as const, example: '12.5', limit: '0 to 100000 kg', then: 'This box counts as blank.' };

  it('quotes exactly what was typed', () => {
    expect(typedMessage('unreadable', '12,5', o)).toBe('"12,5" cannot be used. Type digits and a point only, in kilograms, such as 12.5. This box counts as blank.');
    expect(typedMessage('unreadable', '  a very long text that is typed 1234567890  ', o)).toContain('"  a very long text that is typed 1234567890  "');
  });

  it('says outside the limit, with the limit', () => {
    expect(typedMessage('outside', '100001', o)).toBe('"100001" is outside the limit (0 to 100000 kg). This box counts as blank.');
  });

  it('says a figure has too many decimals, with the number the box takes, rather than asking for digits and a point', () => {
    expect(typedMessage('unreadable', '12.345', o)).toBe('"12.345" has too many decimals. Two decimals at most, such as 0.3 or 12.25, in kilograms. This box counts as blank.');
    expect(typedMessage('unreadable', '-0.125', { ...o, unit: 'm' })).toContain('Two decimals at most, such as 0.3 or 12.25, in metres.');
    expect(typedMessage('unreadable', '90.55', { ...o, unit: 'deg', decimals: 1 })).toContain('One decimal at most, such as 0.3 or 12.5, in degrees.');
    // Not a figure that is right but long: a comma, a unit and a second point keep the message they had.
    expect(typedMessage('unreadable', '12,50', o)).toContain('cannot be used. Type digits and a point only');
    expect(typedMessage('unreadable', '1.2.3', o)).toContain('cannot be used. Type digits and a point only');
  });

  it('asks to finish a figure that was left unfinished', () => {
    for (const t of ['12.', '-', '.', '-12.']) expect(typedMessage('unreadable', t, o)).toBe(`"${t}" is not finished. Finish the number, for example 12.5. This box counts as blank.`);
    expect(typedMessage('unreadable', '.5', o)).toContain('cannot be used');
  });

  it('asks for digits only for a whole number', () => {
    expect(typedMessage('unreadable', '4x', { ...o, unit: 'whole', example: '4' })).toContain('Type digits only, such as 4.');
  });
});

describe('every box refuses what is not plain digits and a point', () => {
  const parsers: [string, (t: string) => number | null][] = [
    ['additional weight', parseExtra],
    ['pickup depth', parseDepthM],
    ['grid size', parseGridM],
    ['coordinate', parseCoord],
    ['bridge length', parseLength],
    ['bridge azimuth', parseAzimuth],
    ['bridge width', parseWidth],
    ['cart size', parseCartSize],
  ];
  for (const [name, parse] of parsers) {
    it(`${name}: ${REFUSED.join(' | ')}`, () => {
      for (const t of REFUSED) expect(parse(t), `${name} read ${JSON.stringify(t)}`).toBeNull();
    });
  }

  it('the ground offset refuses them too, and a blank one is no offset', () => {
    for (const t of REFUSED) expect(parseOffset(t), `offset read ${JSON.stringify(t)}`).toBeNull();
    expect(parseOffset('')).toBe(0);
    expect(parseOffset('   ')).toBe(0);
  });
});

describe('every box takes a plain figure with a point', () => {
  it('reads 12.5 and the usual figures', () => {
    expect(parseExtra('12.5')).toBe(12.5);
    expect(parseExtra('0')).toBe(0);
    expect(parseExtra('100000')).toBe(100000);
    expect(parseDepthM('1.25')).toBe(1.25);
    expect(parseGridM('12.5')).toBe(12.5);
    expect(parseCoord('-2.5')).toBe(-2.5);
    expect(parseCoord('−2.5')).toBe(-2.5);
    expect(parseLength('2.5')).toBe(2.5);
    expect(parseAzimuth('-45.5')).toBe(-45.5);
    expect(parseWidth('0.3')).toBe(0.3);
    expect(parseCartSize('4')).toBe(4);
    expect(parseOffset('0.3')).toBe(0.3);
    expect(parseOffset('-1.25')).toBe(-1.25);
  });

  it('keeps at most two decimals for weights and metres, and one for an azimuth', () => {
    expect(parseExtra('1.255')).toBeNull();
    expect(parseCoord('1.255')).toBeNull();
    expect(parseOffset('0.125')).toBeNull();
    expect(parseGridM('2.505')).toBeNull();
    expect(parseAzimuth('45.25')).toBeNull();
  });

  it('takes a negative only where the box allows one', () => {
    expect(parseExtra('-5')).toBeNull();
    expect(parseDepthM('-5')).toBeNull();
    expect(parseGridM('-5')).toBeNull();
    expect(parseLength('-5')).toBeNull();
    expect(parseCartSize('-5')).toBeNull();
    expect(parseCoord('-5')).toBe(-5);
    expect(parseOffset('-5')).toBe(-5);
    expect(parseAzimuth('-5')).toBe(-5);
  });
});

describe('a figure outside its limit is outside, never read', () => {
  it('says outside the limit for a plain number that the box does not take', () => {
    expect(checkExtra('100001')).toBe('outside');
    expect(checkExtra('1000000')).toBe('outside');
    expect(parseExtra('100001')).toBeNull();
    expect(checkDepth('0')).toBe('outside');
    expect(checkDepth('21')).toBe('outside');
    expect(checkDepth('150')).toBe('outside');
    expect(checkGrid('0.5')).toBe('outside');
    expect(checkGrid('101')).toBe('outside');
    expect(checkCoord('10000')).toBe('outside');
    expect(checkCoord('-10000')).toBe('outside');
    expect(checkLength('0')).toBe('outside');
    expect(checkLength('101')).toBe('outside');
    expect(checkAzimuth('361')).toBe('outside');
    expect(checkWidth('0.1')).toBe('outside');
    expect(checkWidth('6')).toBe('outside');
    expect(checkCartSize('0')).toBe('outside');
    expect(checkCartSize('25')).toBe('outside');
    expect(checkCartSize('100')).toBe('outside');
  });

  it('says unreadable, not outside, for text that is not a plain number', () => {
    for (const t of ['12,5', '12.5 kg', '1,250', '1.250', '1e3', '-5']) expect(checkExtra(t), t).toBe('unreadable');
    expect(checkCartSize('4.5')).toBe('unreadable');
    expect(checkCartSize('4 boxes')).toBe('unreadable');
  });

  it('waits on a start of a figure and says nothing for a blank one', () => {
    expect(checkExtra('12.')).toBe('partial');
    expect(checkCoord('-')).toBe('partial');
    expect(checkCoord('-2.')).toBe('partial');
    expect(checkOffset('-')).toBe('partial');
    expect(checkOffset('')).toBe('blank');
    expect(checkExtra('')).toBe('blank');
  });

  it('judges a figure that can be used as ok, with the unusual spellings of the minus', () => {
    expect(checkCoord('−2.5')).toBe('ok');
    expect(checkOffset('0.3')).toBe('ok');
    expect(checkOffset('0.125')).toBe('unreadable');
    expect(checkOffset('1,5 m')).toBe('unreadable');
  });
});
