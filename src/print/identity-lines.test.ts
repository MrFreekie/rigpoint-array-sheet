import { describe, expect, it } from 'vitest';
import { estimateWidth } from './array-image';
import { fitIdentity, headerIdentity, identityLines, IDENTITY_SIZES } from './identity-lines';
import type { CardHeader } from './panel-header';

const header = (identity: string[], status = 'Rev B'): CardHeader => ({ status, approval: '', title: '', details: '', zero: '', replaced: '', identity });
const WIDTH_PT = 93 * (72 / 25.4) - 8;

describe('the identity of a pocket card', () => {
  it('puts the show, the venue and the date on a row each, the date always on the third', () => {
    expect(identityLines(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 8, 400, 400, estimateWidth)).toEqual(['Main stage', 'Venue: Grand Hall', '23/10/2026']);
    expect(fitIdentity(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 400, 400, estimateWidth).lines).toEqual(['Main stage', 'Venue: Grand Hall', '23/10/2026']);
  });

  it('breaks a part that is wider than a row at its spaces, where the image has room for the rows', () => {
    const long = 'A very long show name that goes on and on past the width of one line of the header';
    const lines = identityLines([long, 'Venue not typed', 'Date not typed'], 10, 120, 200, estimateWidth);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.slice(-2)).toEqual(['Venue not typed', 'Date not typed']);
    expect(lines.join('')).not.toContain('…');
  });

  it('leaves out a part that is blank', () => {
    expect(identityLines(['Main stage', '', 'Date not typed'], 10, 400, 400, estimateWidth)).toEqual(['Main stage', 'Date not typed']);
  });

  it('takes the largest size at which every part fits its row, and cuts a part with an ellipsis only at the smallest', () => {
    expect(fitIdentity(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 400, 400, estimateWidth).size).toBe(IDENTITY_SIZES[0]);
    const crowded = fitIdentity(['W'.repeat(60), 'Venue: A fairly long venue', 'Revision date 23/10/2026'], 150, 180, estimateWidth);
    expect(crowded.size).toBe(IDENTITY_SIZES[IDENTITY_SIZES.length - 1]);
    expect(crowded.lines).toHaveLength(3);
    expect(crowded.lines[0]).toContain('…');
    expect(crowded.lines.slice(1)).toEqual(['Venue: A fairly long venue', 'Revision date 23/10/2026']);
  });

  it('leaves room on the first row for the status', () => {
    const segments = ['A fairly long show name here', 'Venue: Grand Hall', '23/10/2026'];
    const wide = headerIdentity(header(segments, 'Issued Rev B, 23/10/2026'), 150, estimateWidth);
    const none = headerIdentity(header(segments, ''), 150, estimateWidth);
    expect(none.size).toBeGreaterThanOrEqual(wide.size);
  });

  it('gives the identity the whole width when there is no status', () => {
    const segments = ['A fairly long show name', 'Venue: A fairly long venue', 'Revision date 23/10/2026'];
    const none = headerIdentity(header(segments, ''), WIDTH_PT, estimateWidth);
    expect(none).toEqual(fitIdentity(segments, WIDTH_PT, WIDTH_PT, estimateWidth));
  });
});
