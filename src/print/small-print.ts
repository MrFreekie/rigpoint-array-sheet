// The small print on the last page of every printout. This is fixed text: it must match
// DISCLAIMER.md word for word (small-print.test.ts checks it). Change DISCLAIMER.md and this together,
// and only with the owner's approval.

/** `bridgeOnly` paragraphs are printed on the rigging summary only when a cable bridge is listed on it. DISCLAIMER.md keeps them all. */
export const SMALL_PRINT: { label: string | null; text: string; bridgeOnly?: boolean }[] = [
  {
    label: null,
    text: 'RigPoint Array is provided as it is, without warranty. It reads a Soundvision report and shows the array and rigging information that report states. It is a reading aid. It does not replace the report, a rigging plan, or assessment by a competent person.',
  },
  {
    label: 'What it shows.',
    text: 'Every figure comes from the PDF you give it, in kilograms and metres, except what you type and what the app works out from what you type: cable bridge positions, heights, lengths, tilt, shares and pickup loads. These are marked with a star. Apart from those, the app does not calculate loads, check ratings or test whether a rig is safe. Where it cannot read something, it says so.',
  },
  {
    label: 'What you must do.',
    text: "Compare any sheet you rely on with the original Soundvision report and with the equipment's current manufacturer data. Soundvision's own mechanical warnings are passed on as printed, and the app adds none of its own. A missing warning does not mean a rig is safe.",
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
  'This plot is drawn from the Soundvision report and from what you type in the app. It shows array positions, pickups and loads as the report states them, and cable bridges as typed, with their pickup positions, heights, tilt and loads worked out from that. It does not include shackles, slings, bridles, spreaders, motors or any other rigging component. Marker symbols show a nominal rating and are a guide only. Use this plot as a visual guide when developing the final rigging plot, check the scale bar against a ruler, and check every figure against the Soundvision report. It is a design aid, not a definitive CAD drawing.';

/**
 * The sentence the owner chose for a page that holds a value typed or changed in the app: such a value ends in a star, and every
 * other value is the report's. It follows the approved words and is printed only when a starred value is on the page.
 */
export const TYPED_VALUES_SENTENCE = 'All values are from Soundvision unless marked *, which is a value typed or changed in the app.';

/**
 * The sentence for a page that carries a cable bridge: its pickup loads are worked out with simple maths and the person checks
 * them. It is printed only when a bridge is on the page, on the plot, in the summary's footnotes and in the DXF notes.
 */
export const BRIDGE_GUIDE_SENTENCE =
  'On a cable bridge, a * also marks a figure worked out in the app from what you type: its positions, heights, length, tilt, shares and guide loads. The guide loads are not a rating or a working load limit. They come from simple maths that shares an even bridge weight as a continuous beam over equal spans on rigid supports, and tilt never changes a share. This is a design aid: check every figure before use.';

/** The paragraphs of the small print the rigging summary prints: all of them, and the one about cable bridges only when one is listed. */
export const smallPrintFor = (bridgeListed: boolean): typeof SMALL_PRINT => SMALL_PRINT.filter((p) => !p.bridgeOnly || bridgeListed);

export { TYPED_MARK } from '../engine/extra-weight';

/** The small print of the plot page: the approved words, then the sentence about stars when a starred value is on the page, then a sentence for each mirror image that takes the weight typed for its partner. */
export const plotSmallPrint = (typedValuesUsed: boolean, bridgeOnPage = false, mirrorWeights: readonly string[] = []): string =>
  [PLOT_SMALL_PRINT, ...(typedValuesUsed ? [TYPED_VALUES_SENTENCE] : []), ...mirrorWeights, ...(bridgeOnPage ? [BRIDGE_GUIDE_SENTENCE] : [])].join(' ');
