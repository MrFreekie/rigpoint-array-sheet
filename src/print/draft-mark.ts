/**
 * How dark the DRAFT mark is on every output: black at 27%, which reads as a mid-light grey on a photocopy, a fax-quality scan or a phone photo.
 * The mark sits under the figures on paper and the plot, and over them as a see-through grey in the images, so no figure is hidden.
 */
export const DRAFT_COVER = 0.27;
/** The same grey as an opaque colour, for the outputs that draw the mark first. */
export const DRAFT_GREY = '#bababa';
/** The same grey as black with see-through, for the outputs that draw the mark last. */
export const DRAFT_RGBA = `rgba(0,0,0,${DRAFT_COVER})`;
/** The same grey as a PDF channel value. */
export const DRAFT_PDF_CHANNEL = 1 - DRAFT_COVER;
