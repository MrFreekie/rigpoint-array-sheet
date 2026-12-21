import { describe, expect, it } from 'vitest';
import { DRAFT_COVER, DRAFT_GREY, DRAFT_PDF_CHANNEL, DRAFT_RGBA } from './draft-mark';
import { PRINT_PALETTE, SCREEN_PALETTE } from './plot-layout';

describe('the DRAFT mark', () => {
  it('is one grey, about a quarter to a third of black, on every output', () => {
    expect(DRAFT_COVER).toBeGreaterThanOrEqual(0.25);
    expect(DRAFT_COVER).toBeLessThanOrEqual(0.3);
    expect(DRAFT_RGBA).toBe('rgba(0,0,0,0.27)');
    expect(DRAFT_PDF_CHANNEL).toBeCloseTo(0.73, 5);
    const channel = parseInt(DRAFT_GREY.slice(1, 3), 16) / 255;
    expect(channel).toBeCloseTo(DRAFT_PDF_CHANNEL, 1);
    expect(SCREEN_PALETTE.mark).toBe(DRAFT_GREY);
    expect(PRINT_PALETTE.mark).toBe(DRAFT_GREY);
  });

  it('stays lighter than the grey figures it sits under, so they read over it', () => {
    expect(parseInt(DRAFT_GREY.slice(1, 3), 16)).toBeGreaterThan(parseInt(PRINT_PALETTE.grey.slice(1, 3), 16));
  });
});
