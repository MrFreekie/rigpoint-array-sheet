// Two Panflex pairs that differ have no label, so the card prints the report's text, which needs a wider column.

import { describe, expect, it } from 'vitest';
import { CARD_TABLE_WIDTHS_MM, cardTableWidthsMm } from './card-content';

const COLUMNS = ['#', 'Type', 'Panflex', 'Angle', 'Feeder', 'Way'];

describe('the Panflex column of a card', () => {
  it('is widened to hold two pairs printed as stated', () => {
    // "35/45 | 55/35" in 7 pt Helvetica is a little over 14 mm.
    expect(cardTableWidthsMm(COLUMNS, '', [['#1', 'L1', '35/45 | 55/35', '', '', '']]).Panflex).toBeGreaterThanOrEqual(16);
  });

  it('keeps its width for a label', () => {
    expect(cardTableWidthsMm(COLUMNS, '', [['#1', 'L1', '110 Off', '', '', '']]).Panflex).toBe(CARD_TABLE_WIDTHS_MM.Panflex);
  });
});
