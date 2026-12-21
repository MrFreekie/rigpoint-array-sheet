import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc } from '../ui/document';
import { sheetModel } from '../ui/sheet-model';
import { estimateWidth } from './array-image';
import { pageFooterText } from './footer';
import { PX_PER_MM, plotPageSvg } from './plot-image';
import { plotContent } from './plot-input';
import { layoutPlotPages, PLOT_H_MM, PLOT_W_MM } from './plot-layout';

/** The plot pages laid out again for the download, as the Save image button does: with the export footer. */
function laid(status: 'draft' | 'issued') {
  const doc = newDoc(parseFixture('a'), 'a.pdf');
  doc.status = status;
  doc.job.origin = 'DSE';
  const content = plotContent(doc, sheetModel(doc, false))!;
  return layoutPlotPages({ ...content, footer: (i) => pageFooterText('Exported 20/12/2026 10:00', 2, i + 1, 1) }, estimateWidth);
}

describe('the plot as a picture', () => {
  it('is a standalone SVG of the right size, with the export footer and no screen footer left blank', () => {
    const svg = plotPageSvg(laid('draft')[0]!);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain(`width="${PLOT_W_MM * PX_PER_MM}"`);
    expect(svg).toContain(`height="${PLOT_H_MM * PX_PER_MM}"`);
    expect(svg).not.toContain('style=');
    expect(svg).toContain('Exported 20/12/2026 10:00 · 2 to check against the PDF · Page 1 of 1');
  });

  it('carries the DRAFT mark, turned about its own centre, for a Draft only', () => {
    const draft = plotPageSvg(laid('draft')[0]!);
    expect(draft).toContain('>DRAFT</text>');
    expect(draft).toContain(`transform="rotate(-35 ${PLOT_W_MM / 2} ${PLOT_H_MM / 2})"`);
    expect(plotPageSvg(laid('issued')[0]!)).not.toContain('>DRAFT</text>');
  });
});
