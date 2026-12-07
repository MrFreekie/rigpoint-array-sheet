import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { estimateWidth, layoutCardImage } from '../print/array-image';
import { cardContent } from '../print/card-content';
import { plotContent } from '../print/plot-input';
import { layoutPlotPages, PLOT_W_MM } from '../print/plot-layout';
import { renderPdf } from '../print/pdf-export';
import { parseFixture } from '../testing/fixtures';
import { pngAddress } from '../testing/make-png';
import { sheetModel } from '../ui/sheet-model';
import { docToFile, openFileText } from './array-file-io';
import { newDoc, updatedDoc } from './doc';
import { fitInside, isValidLogo, logoSize } from './logo';

const logo = pngAddress(300, 100);
const withLogo = () => {
  const doc = newDoc(parseFixture('a'), 'a.pdf');
  doc.job = { ...doc.job, logo };
  return doc;
};

describe('the logo text', () => {
  it('reads the size from the PNG itself', () => {
    expect(logoSize(logo)).toEqual({ w: 300, h: 100 });
    expect(logoSize('data:image/png;base64,AAAA')).toBeNull();
  });

  it('accepts blank or a small PNG, and nothing else', () => {
    expect(isValidLogo('')).toBe(true);
    expect(isValidLogo(logo)).toBe(true);
    expect(isValidLogo(pngAddress(601, 10))).toBe(false);
    expect(isValidLogo(pngAddress(10, 241))).toBe(false);
    expect(isValidLogo('https://example.com/logo.png')).toBe(false);
    expect(isValidLogo(`${logo}"><script>`)).toBe(false);
    expect(isValidLogo(logo + 'A'.repeat(200_000))).toBe(false);
  });

  it('keeps the shape of the picture in a box', () => {
    expect(fitInside({ w: 300, h: 100 }, { w: 40, h: 40 })).toEqual({ w: 40, h: 40 / 3 });
  });
});

describe('the logo in the file', () => {
  const NOW = new Date('2026-01-02T03:04:05Z');

  it('is saved and opened again', () => {
    const text = JSON.stringify(docToFile(withLogo(), '0.1.0', NOW));
    expect(openFileText(text, 'a.arraysheet.json').doc.job.logo).toBe(logo);
  });

  it('stays when the file is updated from a newer PDF', () => {
    expect(updatedDoc(withLogo(), parseFixture('a'), 'new.pdf').job.logo).toBe(logo);
  });

  it('refuses a file whose logo is something else', () => {
    const file = docToFile(withLogo(), '0.1.0', NOW);
    file.job.logo = 'https://example.com/logo.png';
    expect(() => openFileText(JSON.stringify(file), 'a.arraysheet.json')).toThrow(/logo/i);
  });
});

describe('the logo on the outputs', () => {
  it('is left out of the PDF when the picture in a file is damaged', async () => {
    const doc = withLogo();
    doc.job = { ...doc.job, logo: logo.slice(0, 80) };
    expect(isValidLogo(doc.job.logo)).toBe(true);
    const bytes = await renderPdf({ doc, model: sheetModel(doc, false), footer: 'f', checks: 0 });
    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('/Subtype /Image');
  });

  it('is on every plot page, inside the page and clear of the heading lines', () => {
    const doc = withLogo();
    const content = plotContent(doc, sheetModel(doc, false))!;
    for (const page of layoutPlotPages({ ...content, subtitle: 'x'.repeat(500), footer: () => '' }, estimateWidth)) {
      const images = page.ops.filter((o) => o.op === 'image');
      expect(images).toHaveLength(1);
      const at = images[0]!;
      expect(at.x + at.w).toBeLessThan(PLOT_W_MM);
      expect(at.y + at.h).toBeLessThanOrEqual(13);
      const line = page.ops.find((o) => o.op === 'text' && o.text.startsWith('xxx'));
      if (line?.op === 'text') expect(line.x + estimateWidth(line.text, line.size, false) / 2.835).toBeLessThan(at.x);
    }
  });

  it('is on a card image only when there is one', () => {
    const doc = withLogo();
    const entry = sheetModel(doc, false).printedCards[0]!;
    const ctx = { show: '', venue: '', status: doc.status, revision: '', zAxisZero: '', showDate: '' };
    const options = { footer: 'f', draft: false };
    expect(layoutCardImage(cardContent(entry, ctx), { ...options, logo }).images).toHaveLength(1);
    expect(layoutCardImage(cardContent(entry, ctx), options).images).toEqual([]);
  });

  it('is embedded in the PDF without adding a page', async () => {
    const render = (doc: ReturnType<typeof withLogo>) => renderPdf({ doc, model: sheetModel(doc, false), footer: 'f', checks: 0 });
    const plain = await render(newDoc(parseFixture('a'), 'a.pdf'));
    const bytes = await render(withLogo());
    const marked = new TextDecoder('latin1').decode(bytes);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe((await PDFDocument.load(plain)).getPageCount());
    expect(marked).toContain('/Subtype /Image');
    expect(new TextDecoder('latin1').decode(plain)).not.toContain('/Subtype /Image');
  });
});
