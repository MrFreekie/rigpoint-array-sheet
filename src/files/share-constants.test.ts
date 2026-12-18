import { describe, expect, it } from 'vitest';
import { SHARE_NAME_FALLBACK, SHARE_NAME_MAX, shareNameFromHeader, shareNameToHeader } from './share-constants';

describe('the name kept with a shared file', () => {
  it('is percent-encoded, and read back as it was', () => {
    const header = shareNameToHeader('Main stage (rev B) é.arraysheet.json');
    expect(header).toBe('Main%20stage%20(rev%20B)%20%C3%A9.arraysheet.json');
    expect(shareNameFromHeader(header)).toBe('Main stage (rev B) é.arraysheet.json');
  });

  it('is cut to a sensible length', () => {
    expect(shareNameFromHeader(shareNameToHeader('a'.repeat(5000)))).toHaveLength(SHARE_NAME_MAX);
  });

  it('falls back to a plain name for a lone surrogate, which cannot be encoded, instead of failing the share', () => {
    expect(() => encodeURIComponent('bad\ud800.pdf')).toThrow(URIError);
    expect(shareNameToHeader('bad\ud800.pdf')).toBe(SHARE_NAME_FALLBACK);
  });

  it('falls back when the header is missing, blank or not valid percent-encoding', () => {
    expect(shareNameFromHeader(null)).toBe(SHARE_NAME_FALLBACK);
    expect(shareNameFromHeader('')).toBe(SHARE_NAME_FALLBACK);
    expect(shareNameFromHeader('%E0%A4%A')).toBe(SHARE_NAME_FALLBACK);
    expect(shareNameFromHeader('%ED%A0%80')).toBe(SHARE_NAME_FALLBACK);
  });
});
