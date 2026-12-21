// The printed small print is the owner's approved disclaimer. These tests keep the two copies identical.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLOT_DEFAULT_SENTENCE, PLOT_SMALL_PRINT, plotRatingSentence, plotSmallPrint, RATING_STANDING_SENTENCE, ratedRows, ratingNotes, REPLACED_LINE, SMALL_PRINT, STATUS_LINE, statusLineOf, SUMMARY_DEFAULT_SENTENCE, SUMMARY_RATING_SENTENCE, noArrayWeightSentence, unreadableRatingSentence } from './small-print';

const file = readFileSync(new URL('../../DISCLAIMER.md', import.meta.url), 'utf8');
const paragraphs = file
  .split(/\n\s*\n/)
  .map((p) => p.trim())
  .filter((p) => p && !p.startsWith('# '));

describe('small print', () => {
  it('has one paragraph for each paragraph of DISCLAIMER.md, in the same order', () => {
    expect(SMALL_PRINT).toHaveLength(paragraphs.length);
  });

  it('matches DISCLAIMER.md word for word', () => {
    SMALL_PRINT.forEach((p, i) => {
      const printed = p.label ? `**${p.label}** ${p.text}` : p.text;
      expect(printed).toBe(paragraphs[i]);
    });
  });

  it('is no longer marked as a draft', () => {
    expect(file).not.toMatch(/draft/i);
  });
});

describe('rigging plot small print', () => {
  it("is the owner's approved text, word for word", () => {
    expect(PLOT_SMALL_PRINT).toBe(
      "This plot is drawn from the Soundvision report and from what you type in the app. It shows array positions, pickups and loads as the report states them, and cable bridges as typed, with their pickup positions, heights, tilt and loads worked out from that. It does not include shackles, slings, bridles, spreaders, motors or any other rigging component. Marker symbols show the planned rating written for each symbol. The plot prints that rating beside the load and flags a pickup when the report's total array weight is over it, as a design guide only, not a check of the rig and not a working load limit. Use this plot as a visual guide when developing the final rigging plot, check the scale bar against a ruler, and check every figure against the Soundvision report. It is a design aid, not a definitive CAD drawing.",
    );
  });
});

describe('the status line of an Issued sheet', () => {
  it('is the owner\'s words, in plain prose, and is not part of the disclaimer', () => {
    expect(STATUS_LINE).toBe(
      'This is an admin note that the design is good to build and no changes should be made. The approval may come from the production manager, the venue rigger or another department.',
    );
    expect(STATUS_LINE).not.toMatch(/[\u2013\u2014]/);
    expect(file).not.toContain('admin note');
  });

  it('is printed for Issued, and never for a Draft', () => {
    expect(statusLineOf({ status: 'issued', replaced: false })).toBe(STATUS_LINE);
    expect(statusLineOf({ status: 'draft', replaced: false })).toBe('');
  });

  it('says first that a newer revision replaced the sheet, when it did', () => {
    expect(REPLACED_LINE).toBe('This revision was replaced by a newer one.');
    expect(statusLineOf({ status: 'issued', replaced: true })).toBe(`${REPLACED_LINE} ${STATUS_LINE}`);
    expect(statusLineOf({ status: 'draft', replaced: true })).toBe(REPLACED_LINE);
  });

  it('is no longer in the small print of the plot: the plot prints it as a line of its own, under the title block', () => {
    expect(plotSmallPrint(false)).toBe(PLOT_SMALL_PRINT);
    expect(plotSmallPrint(true, true, ['A mirror note.'], ['A rating note.'])).not.toContain('admin note');
  });
});

describe('what the small print says about ratings', () => {
  it('says the app prints the typed rating beside the load and flags a pickup, as a design guide only, in the disclaimer, the summary and the plot', () => {
    const shows = SMALL_PRINT.find((p) => p.label === 'What it shows.')!.text;
    expect(shows).toContain("It prints the rating you type for each pickup symbol beside the load, and flags a pickup when the report's total array weight is over that rating.");
    expect(shows).toContain('The flag is a design guide only, not a check of the rig and not a working load limit.');
    expect(shows).not.toContain('check ratings');
    expect(file).toContain(shows);
    expect(PLOT_SMALL_PRINT).toContain("The plot prints that rating beside the load and flags a pickup when the report's total array weight is over it, as a design guide only, not a check of the rig and not a working load limit.");
  });

  it('is plain prose with no dashes', () => {
    const sentences = [...SMALL_PRINT.map((p) => p.text), PLOT_SMALL_PRINT, plotRatingSentence('PA1 (array 1014.9 kg, rating 1 t)'), SUMMARY_RATING_SENTENCE, RATING_STANDING_SENTENCE, PLOT_DEFAULT_SENTENCE, SUMMARY_DEFAULT_SENTENCE, noArrayWeightSentence(['PA3', 'PA4']), unreadableRatingSentence(['SWL'])];
    for (const t of sentences) expect(t).not.toMatch(/[\u2013\u2014]| - /);
  });

  it('says what the flag compared and what no flag means, in the same words on the plot and the summary', () => {
    expect(SUMMARY_RATING_SENTENCE).toBe("OVER beside a load means the report's total array weight, shown in brackets in kilograms, is over the rating written for that pickup's symbol.");
    expect(plotRatingSentence('PA1 (array 1014.9 kg, rating 1 t)')).toBe("A ! beside a load means the report's total array weight is over the rating written for that pickup's symbol: PA1 (array 1014.9 kg, rating 1 t).");
    expect(RATING_STANDING_SENTENCE).toBe('No flag does not mean the pickup is within its rating. Typed weights are not counted.');
    expect(noArrayWeightSentence(['PA3', 'PA4'])).toBe('No array weight in the report: PA3, PA4. Not compared.');
    expect(SUMMARY_DEFAULT_SENTENCE).toBe('default after a rating means nobody typed it: it is the value Settings starts with.');
    expect(PLOT_DEFAULT_SENTENCE).toBe('def. after a rating means nobody typed it: it is the value Settings starts with.');
  });

  it('puts the notes about ratings after the sentence about stars on the plot, before the mirror and bridge sentences', () => {
    expect(plotSmallPrint(false, false, [], ['R1.'])).toBe(`${PLOT_SMALL_PRINT} R1.`);
    expect(plotSmallPrint(true, false, ['M.'], ['R1.', 'R2.'])).toMatch(/marked \*, which is a value typed or changed in the app\. R1\. R2\. M\.$/);
  });

  it('gives the notes about ratings only for what is on the page, and names the symbols it cannot read on the summary only', () => {
    const row = { name: 'PA1', symbol: '1 t', ratingKg: 1000, arrayKg: 800, over: false, isDefault: false };
    expect(ratingNotes([row], 'summary', false)).toEqual([RATING_STANDING_SENTENCE]);
    expect(ratingNotes([{ ...row, over: true, arrayKg: 1200 }], 'summary', false)).toEqual([SUMMARY_RATING_SENTENCE, RATING_STANDING_SENTENCE]);
    const swl = { ...row, name: 'PA2', symbol: 'SWL', ratingKg: null };
    expect(ratingNotes([row, swl, swl, { ...swl, symbol: '2 tonne' }], 'summary', false)).toEqual([
      RATING_STANDING_SENTENCE,
      'No rating flag for a symbol written as "SWL", "2 tonne": a rating is read only as a number followed by t or kg, such as 1 t or 500 kg.',
    ]);
    // Nothing can be flagged, so only a typed weight needs the standing line.
    expect(ratingNotes([swl], 'summary', false)).toEqual([unreadableRatingSentence(['SWL'])]);
    expect(ratingNotes([swl], 'plot', true)).toEqual([RATING_STANDING_SENTENCE]);
    expect(ratingNotes([{ ...row, arrayKg: null }, { ...row, name: 'PA2', arrayKg: null }], 'plot', false)).toEqual([RATING_STANDING_SENTENCE, 'No array weight in the report: PA1, PA2. Not compared.']);
    expect(ratingNotes([{ ...row, isDefault: true }], 'plot', false)).toEqual([RATING_STANDING_SENTENCE, PLOT_DEFAULT_SENTENCE]);
    expect(ratingNotes([{ ...row, isDefault: true }], 'summary', false)).toEqual([RATING_STANDING_SENTENCE, SUMMARY_DEFAULT_SENTENCE]);
  });

  it('says nothing about a pickup whose rating was never looked up', () => {
    expect(ratedRows([{ point: 'PA1', source: 'A', location: 'Front', symbol: '', ratingKg: null, arrayKg: 800, over: false, ratingDefault: false }])).toEqual([]);
  });
});
