// The small print on the last page of every printout. This is fixed text: it must match
// DISCLAIMER.md word for word (small-print.test.ts checks it). Change DISCLAIMER.md and this together,
// and only with the owner's approval.

import { extrasUsed, type RiggingRow } from '../engine/sheet';
import { isIssuedStatus, type Status } from '../files/doc';

/** `bridgeOnly` paragraphs are printed on the rigging summary only when a cable bridge is listed on it. DISCLAIMER.md keeps them all. */
export const SMALL_PRINT: { label: string | null; text: string; bridgeOnly?: boolean }[] = [
  {
    label: null,
    text: 'RigPoint Array is provided as it is, without warranty. It reads a Soundvision report and shows the array and rigging information that report states. It is a reading aid. It does not replace the report, a rigging plan, or assessment by a competent person.',
  },
  {
    label: 'What it shows.',
    text: "Every figure comes from the PDF you give it, in kilograms and metres, except what you type and what the app works out from what you type: cable bridge positions, heights, lengths, tilt, shares and pickup loads. These are marked with a star. Apart from those, the app does not calculate loads or test whether a rig is safe. It prints the rating you type for each pickup symbol beside the load, and flags a pickup when the report's total array weight is over that rating. The flag is a design guide only, not a check of the rig and not a working load limit. Where it cannot read something, it says so.",
  },
  {
    label: 'What you must do.',
    text: "Compare any sheet you rely on with the original Soundvision report and with the equipment's current manufacturer data. Soundvision's own mechanical warnings are passed on as printed. The only warning the app adds is the rating flag, a design guide. A missing warning or flag does not mean a rig is safe.",
  },
  {
    label: 'Weights and loads.',
    text: 'Weights and motor loads are the ones Soundvision states for the design. They do not include cables, bridles, hoists, steel or anything else the report leaves out.',
  },
  {
    label: 'Cable bridges.',
    bridgeOnly: true,
    text: 'Cable bridge pickup loads use simple maths and are a design aid. The app shares the bridge and cable weight you type as a continuous beam over equal spans on rigid supports, then adds any additional weight you type, including cable drop. You must check them. Real loads change with motor trims, stiffness and where the cable sits, so a competent person must check every cable bridge before use.',
  },
  {
    label: 'Trademarks.',
    text: 'Soundvision and L-Acoustics are trademarks of their owners. This project is independent and is not made, approved or supported by them.',
  },
];

/**
 * The small print on the rigging plot page, in the owner's approved words. small-print.test.ts holds the literal text.
 * The page carries the ordinary small print on the last page as well. Change this only with the owner's approval.
 */
export const PLOT_SMALL_PRINT =
  "This plot is drawn from the Soundvision report and from what you type in the app. It shows array positions, pickups and loads as the report states them, and cable bridges as typed, with their pickup positions, heights, tilt and loads worked out from that. It does not include shackles, slings, bridles, spreaders, motors or any other rigging component. Marker symbols show the planned rating written for each symbol. The plot prints that rating beside the load and flags a pickup when the report's total array weight is over it, as a design guide only, not a check of the rig and not a working load limit. Use this plot as a visual guide when developing the final rigging plot, check the scale bar against a ruler, and check every figure against the Soundvision report. It is a design aid, not a definitive CAD drawing.";

/**
 * The sentence the owner chose for a page that holds a value typed or changed in the app: such a value ends in a star, and every
 * other value is the report's. It follows the approved words and is printed only when a starred value is on the page.
 */
export const TYPED_VALUES_SENTENCE = 'All values are from Soundvision unless marked *, which is a value typed or changed in the app.';

/**
 * What the notes about ratings need of one pickup: the name to call it by, the value written for its symbol and what that reads as, the
 * report's total array weight it was compared with, whether it is over, and whether nobody typed the value (it is the one Settings starts with).
 */
export interface RatedPickup {
  name: string;
  symbol: string;
  ratingKg: number | null;
  arrayKg: number | null;
  over: boolean;
  isDefault: boolean;
}

/** Printed wherever a flag can appear or a typed weight is on the page: the absence of a flag is not a pass, and what the person typed is not in the comparison. */
export const RATING_STANDING_SENTENCE = 'No flag does not mean the pickup is within its rating. Typed weights are not counted.';

/** The rigging summary has the room to print OVER with the figure compared in brackets, in kilograms like its Load column. */
export const SUMMARY_RATING_SENTENCE = "OVER beside a load means the report's total array weight, shown in brackets in kilograms, is over the rating written for that pickup's symbol.";

/** The plot has no room for a word in its Load column, so a ! stands beside the load and the sentence gives the figures compared. */
export const plotRatingSentence = (groups: string): string => `A ! beside a load means the report's total array weight is over the rating written for that pickup's symbol: ${groups}.`;

/** The word after a rating nobody typed: written in full on the summary, shortened on the plot's narrow column. */
export const SUMMARY_DEFAULT_SENTENCE = 'default after a rating means nobody typed it: it is the value Settings starts with.';
export const PLOT_DEFAULT_SENTENCE = 'def. after a rating means nobody typed it: it is the value Settings starts with.';

/** The pickups the report gives no array weight for are named, because they cannot be compared. */
export const noArrayWeightSentence = (names: readonly string[]): string => `No array weight in the report: ${names.join(', ')}. Not compared.`;

/** The rating of a symbol could not be read: the values typed for it are named, and what is read is said. Printed on the rigging summary only. */
export const unreadableRatingSentence = (symbols: readonly string[]): string =>
  `No rating flag for a symbol written as ${symbols.map((t) => `"${t}"`).join(', ')}: a rating is read only as a number followed by t or kg, such as 1 t or 500 kg.`;

/** The flagged pickups grouped by the figures they were compared on, "PA1, PA2 (array 1014.9 kg, rating 1 t)", in the order they first appear. */
function overGroups(over: readonly RatedPickup[]): string {
  const groups = new Map<string, string[]>();
  for (const p of over) {
    const key = `array ${p.arrayKg} kg, rating ${p.symbol}`;
    groups.set(key, [...(groups.get(key) ?? []), p.name]);
  }
  return [...groups].map(([figures, names]) => `${names.join(', ')} (${figures})`).join('; ');
}

/**
 * The notes about ratings under the plot's table or the summary's tables, the same wording from one place: what the flag compared, when
 * a pickup is over; that no flag is not a pass and that typed weights are not counted, when a flag could appear or a weight is typed;
 * the pickups the report gives no array weight for; what "default" means, when one is shown; and on the summary the symbols that cannot be read.
 */
export function ratingNotes(pickups: readonly RatedPickup[], where: 'summary' | 'plot', typedWeights: boolean): string[] {
  const readable = pickups.filter((p) => p.ratingKg !== null);
  const over = pickups.filter((p) => p.over);
  const unstated = readable.filter((p) => p.arrayKg === null);
  const unreadable = [...new Set(pickups.filter((p) => p.symbol !== '' && p.ratingKg === null).map((p) => p.symbol))];
  return [
    ...(over.length > 0 ? [where === 'plot' ? plotRatingSentence(overGroups(over)) : SUMMARY_RATING_SENTENCE] : []),
    ...(readable.length > 0 || typedWeights ? [RATING_STANDING_SENTENCE] : []),
    ...(unstated.length > 0 ? [noArrayWeightSentence(unstated.map((p) => p.name))] : []),
    ...(readable.some((p) => p.isDefault) ? [where === 'plot' ? PLOT_DEFAULT_SENTENCE : SUMMARY_DEFAULT_SENTENCE] : []),
    ...(where === 'summary' && unreadable.length > 0 ? [unreadableRatingSentence(unreadable)] : []),
  ];
}

/** The notes about ratings under the summary's tables. A typed weight is on the page when the summary lists additional weights. */
export const summaryRatingNotes = (rows: readonly RiggingRow[]): string[] => ratingNotes(ratedRows(rows), 'summary', extrasUsed(rows));

/** The pickups of the summary as the notes about ratings see them. A pickup of an array that is not on the plot has no number, so it is called by its array and its place. */
export const ratedRows = (rows: readonly Pick<RiggingRow, 'point' | 'source' | 'location' | 'symbol' | 'ratingKg' | 'arrayKg' | 'over' | 'ratingDefault'>[]): RatedPickup[] =>
  rows.filter((r) => r.symbol !== '').map((r) => ({ name: r.point || `${r.source} ${r.location.toLowerCase()}`, symbol: r.symbol, ratingKg: r.ratingKg, arrayKg: r.arrayKg, over: r.over, isDefault: r.ratingDefault }));

/** The footnote for a page or card that prints a dash for a missing figure, or leaves a cell blank. */
export const MISSING_FIGURE_SENTENCE = 'A dash means the report did not state it or the app could not read it.';

/** The same footnote for the tuning sheet, which leaves a missing figure blank. */
export const MISSING_TUNING_SENTENCE = 'A blank cell means the report did not state it or the app could not read it.';

/** What the tuning sheet leaves out, so a blank is not taken for a setting of nothing. */
export const TUNING_NOT_READ_SENTENCE = 'FIR and air compensation are not read by the app. Take them from the Soundvision report.';

/** The key to the smaller grey lines of the tuning sheet, printed only when a row has one. */
export const TUNING_GROUP_KEY = 'A smaller line is the delay or gain of the Soundvision group named.';

/**
 * The sentence for a page that carries a cable bridge: its pickup loads are worked out with simple maths and the person checks
 * them. It is printed only when a bridge is on the page, on the plot, in the summary's footnotes and in the DXF notes.
 */
export const BRIDGE_GUIDE_SENTENCE =
  'On a cable bridge, a * also marks a figure worked out in the app from what you type: its positions, heights, length, tilt, shares and guide loads. The guide loads are not a rating or a working load limit. They come from simple maths that shares an even bridge weight as a continuous beam over equal spans on rigid supports, and tilt never changes a share. This is a design aid: check every figure before use.';

/** The paragraphs of the small print the rigging summary prints: all of them, and the one about cable bridges only when one is listed. */
export const smallPrintFor = (bridgeListed: boolean): typeof SMALL_PRINT => SMALL_PRINT.filter((p) => !p.bridgeOnly || bridgeListed);

export { TYPED_MARK } from '../engine/extra-weight';

/**
 * The line an Issued sheet prints on its own, at the normal size, under the title block of the rigging plot, the rigging summary and
 * every card, in the owner's own words: it is an admin note that the design is good to build, and who the approval may come from.
 * It is not part of SMALL_PRINT, which DISCLAIMER.md repeats.
 */
export const STATUS_LINE =
  'This is an admin note that the design is good to build and no changes should be made. The approval may come from the production manager, the venue rigger or another department.';

/** Printed on every output of a file that was Superseded before there were two statuses, wherever the status shows. */
export const REPLACED_LINE = 'This revision was replaced by a newer one.';

/** The status line for a sheet: that a newer revision replaced it when it was, then the line of an Issued sheet. Blank for a Draft. */
export const statusLineOf = (doc: { status: Status; replaced: boolean }): string =>
  [doc.replaced ? REPLACED_LINE : '', isIssuedStatus(doc.status) ? STATUS_LINE : ''].filter(Boolean).join(' ');

/** The small print of the plot page: the approved words, then the sentence about stars when a starred value is on the page, then the notes about ratings, then a sentence for each mirror image that takes the weight typed for its partner, then the one about cable bridges. */
export const plotSmallPrint = (typedValuesUsed: boolean, bridgeOnPage = false, mirrorWeights: readonly string[] = [], ratings: readonly string[] = []): string =>
  [PLOT_SMALL_PRINT, ...(typedValuesUsed ? [TYPED_VALUES_SENTENCE] : []), ...ratings, ...mirrorWeights, ...(bridgeOnPage ? [BRIDGE_GUIDE_SENTENCE] : [])].join(' ');
