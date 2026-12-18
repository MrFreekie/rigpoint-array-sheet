import { describe, expect, it } from 'vitest';
import { isTypingPrefix, isValidPrefix, PREFIX_MAX, PREFIXES_DEFAULT, prefixesOf, sharedPrefixes } from './prefixes';

describe('the label prefixes', () => {
  it('start as PA, CP, CB and C', () => {
    expect(PREFIXES_DEFAULT).toEqual({ pa: 'PA', cp: 'CP', cb: 'CB', custom: 'C' });
    expect(prefixesOf({ prefixPa: 'A', prefixCp: 'B', prefixCb: 'C', prefixCustom: 'D' })).toEqual({ pa: 'A', cp: 'B', cb: 'C', custom: 'D' });
  });

  it('are 1 to 4 letters or digits, kept as typed', () => {
    expect(PREFIX_MAX).toBe(4);
    for (const ok of ['P', 'pa', 'PA2', 'Ab1z', '0']) expect(isValidPrefix(ok)).toBe(true);
    for (const bad of ['', ' ', 'PAPAP', 'P A', 'P-1', 'P\n', 'é', '\u0000']) expect(isValidPrefix(bad)).toBe(false);
    expect(isTypingPrefix('')).toBe(true);
    expect(isTypingPrefix('ab12')).toBe(true);
    expect(isTypingPrefix('ab123')).toBe(false);
    expect(isTypingPrefix('a b')).toBe(false);
  });

  it('say which kinds share one, ignoring case, and say nothing when each has its own', () => {
    expect(sharedPrefixes(PREFIXES_DEFAULT)).toEqual([]);
    expect(sharedPrefixes({ pa: 'X', cp: 'x', cb: 'CB', custom: 'C' })).toEqual(['Array pickups and Auto cable picks']);
    expect(sharedPrefixes({ pa: 'X', cp: 'X', cb: 'x', custom: 'C' })).toEqual(['Array pickups, Auto cable picks and Cable bridges']);
    expect(sharedPrefixes({ pa: 'X', cp: 'X', cb: 'Y', custom: 'y' })).toEqual(['Array pickups and Auto cable picks', 'Cable bridges and Custom points']);
  });
});
