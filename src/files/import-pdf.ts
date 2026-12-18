// Soundvision PDF in, validated report out. The one entry point the interface will use.

import { parseSoundvision } from '../engine/parse';
import { capReportText } from '../engine/report-text';
import type { ParseResult } from '../engine/types';
import { formatIssues } from '../schema/errors';
import { ParseResultSchema } from '../schema/report';
import { readPdfItems } from './pdf-items';

class ImportError extends Error {}

export async function importPdf(data: Uint8Array): Promise<ParseResult> {
  const items = await readPdfItems(data);
  // Text from the PDF is cut to the lengths a real report keeps, so a report that is read can always be saved.
  const result = capReportText(parseSoundvision(items));
  const checked = ParseResultSchema.safeParse(result);
  if (!checked.success) {
    throw new ImportError(`The report was read but the result was not valid. ${formatIssues(checked.error).join(' ')}`);
  }
  return result;
}
