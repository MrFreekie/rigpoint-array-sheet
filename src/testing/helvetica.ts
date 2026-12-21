// Text widths as the PDF measures them, for tests that must show a figure fits its column in the real font. The estimate used
// elsewhere in the tests is wider than Helvetica, so it can cut a text the PDF would keep.

import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { Measure } from '../print/array-image';

/** A measure in points that uses the widths of Helvetica and Helvetica Bold. */
export async function helveticaMeasure(): Promise<Measure> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return (text, size, isBold) => (isBold ? bold : regular).widthOfTextAtSize(text, size);
}
