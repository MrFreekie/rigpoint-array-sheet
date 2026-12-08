import { describe, expect, it } from 'vitest';
import { newDoc } from '../files/doc';
import { parseFixture } from '../testing/fixtures';
import { sheetModel } from '../ui/sheet-model';
import { plotContent } from './plot-input';
import { firstPageRows, layoutPlotPages, PLOT_TABLE_ROWS, plotPageCount, plotRowCount, type PlotInput } from './plot-layout';

const measure = (t: string, size: number) => t.length * size * 0.5;
const URL = 'https://example.com/show';

function input(cloudUrl: string, name: 'a' | 'e' = 'a'): PlotInput {
  const doc = newDoc(parseFixture(name), `${name}.pdf`);
  doc.job.cloudUrl = cloudUrl;
  return { ...plotContent(doc, sheetModel(doc, false))!, footer: () => '' };
}
const textsOf = (i: PlotInput) => layoutPlotPages(i, measure)[0]!.ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));

describe('the cloud link on the rigging plot', () => {
  it('is drawn at the bottom right of the first page, with areas that open it', () => {
    const page = layoutPlotPages(input(URL), measure)[0]!;
    expect(textsOf(input(URL))).toEqual(expect.arrayContaining(['Cloud Link', URL]));
    expect(page.links).toHaveLength(2);
    for (const l of page.links!) {
      expect(l.url).toBe(URL);
      expect(l.x).toBeGreaterThanOrEqual(214);
      expect(l.x + l.w).toBeLessThanOrEqual(284.01);
      expect(l.y).toBeGreaterThan(145);
      expect(l.y + l.h).toBeLessThan(178);
    }
    expect(page.overflow).toBe(false);
  });

  it('breaks a long address over lines without losing any of it', () => {
    const long = `https://example.com/${'a'.repeat(80)}`;
    const t = textsOf(input(long));
    expect(t.join('')).toContain(long);
    expect(t).not.toContain(long);
  });

  it('is left out when there is no link or the text is not a web address', () => {
    for (const url of ['', 'not a link']) {
      expect(textsOf(input(url))).not.toContain('Cloud Link');
      expect(layoutPlotPages(input(url), measure)[0]!.links).toBeUndefined();
      expect(firstPageRows(input(url), measure)).toBe(PLOT_TABLE_ROWS);
    }
  });

  it('moves rows of a long table to the next page to make room, and the page count agrees', () => {
    const base = input(URL, 'e');
    const points = Array.from({ length: 30 }, (_, i) => ({ ...base.points[i % base.points.length]!, label: `PA${i + 1}` }));
    const long = { ...base, points };
    const rows = firstPageRows(long, measure);
    expect(rows).toBeLessThan(PLOT_TABLE_ROWS);
    const pages = layoutPlotPages(long, measure);
    expect(pages).toHaveLength(plotPageCount(plotRowCount(long), rows));
    expect(pages[0]!.overflow).toBe(false);
    const all = pages.flatMap((p) => p.ops.flatMap((o) => (o.op === 'text' ? [o.text] : [])));
    for (const p of points) expect(all).toContain(p.label);
  });
});
