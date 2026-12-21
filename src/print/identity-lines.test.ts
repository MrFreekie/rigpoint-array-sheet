import { describe, expect, it } from 'vitest';
import { estimateWidth } from './array-image';
import { fitIdentity, headerIdentity, identityLines, IDENTITY_LINES_SMALLEST } from './identity-lines';
import type { CardHeader } from './panel-header';

const header = (identity: string[], status = 'Draft'): CardHeader => ({ status, approval: '', title: '', details: '', zero: '', replaced: '', identity });
const WIDTH_PT = 93 * (72 / 25.4) - 8;

describe('the identity of a pocket card', () => {
  it('keeps the show, venue and date on one line, joined by a dot, when they fit', () => {
    expect(identityLines(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 10, 400, 400, estimateWidth)).toEqual(['Main stage · Venue: Grand Hall · 23/10/2026']);
  });

  it('starts a new line before a part that would not fit, so no part is split', () => {
    const lines = identityLines(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 10, 90, 160, estimateWidth);
    expect(lines.join(' · ').replace(/ · /g, '|')).toContain('Venue: Grand Hall');
    expect(lines.every((l) => l.length > 0)).toBe(true);
    expect(lines.flatMap((l) => l.split(' · '))).toEqual(['Main stage', 'Venue: Grand Hall', '23/10/2026']);
  });

  it('breaks a part that is wider than a line at its spaces, and never cuts it with an ellipsis', () => {
    const long = 'A very long show name that goes on and on past the width of one line of the header';
    const lines = identityLines([long, 'Venue not typed', 'Date not typed'], 10, 120, 200, estimateWidth);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ').replace(/ · /g, ' ')).toContain('goes on and on');
    expect(lines.join('')).not.toContain('…');
  });

  it('leaves out a part that is blank', () => {
    expect(identityLines(['Main stage', '', 'Date not typed'], 10, 400, 400, estimateWidth)).toEqual(['Main stage · Date not typed']);
  });

  it('takes the largest size that fits two lines, and three lines only at the smallest size', () => {
    expect(fitIdentity(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 400, 400, estimateWidth).size).toBe(10);
    const tight = fitIdentity(['A fairly long show name', 'Venue: A fairly long venue', 'Revision date 23/10/2026'], 260, 280, estimateWidth);
    expect(tight.lines.length).toBeLessThanOrEqual(2);
    expect(tight.size).toBeLessThan(10);
    const crowded = fitIdentity(['W'.repeat(60), 'W'.repeat(60), 'W'.repeat(60)], 150, 180, estimateWidth);
    expect(crowded.size).toBe(7);
    expect(crowded.lines.length).toBeLessThanOrEqual(IDENTITY_LINES_SMALLEST);
  });

  it('leaves room on the first line for the status', () => {
    const wide = headerIdentity(header(['Main stage', 'Venue: Grand Hall', '23/10/2026'], 'Issued Rev B, 23/10/2026'), WIDTH_PT, estimateWidth);
    const none = headerIdentity(header(['Main stage', 'Venue: Grand Hall', '23/10/2026'], ''), WIDTH_PT, estimateWidth);
    expect(wide.lines.length).toBeGreaterThanOrEqual(none.lines.length);
    expect(none.size).toBeGreaterThanOrEqual(wide.size);
  });
});
