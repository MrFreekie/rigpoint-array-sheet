// Draws the rigging plot's steps on a portrait PDF page, turned a quarter turn anticlockwise so the page reads
// when it is turned clockwise. The steps are in millimetres on the landscape printable area, 6 mm in from the paper.

import { degrees, LineCapStyle, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { PT_PER_MM } from './pdf-layout';
import { CAP_HEIGHT } from './PlotSvg';
import type { PlotOp, PlotPalette } from './plot-layout';

const MARGIN_MM = 6;

function hex(color: string) {
  const n = parseInt(color.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** An area of the plot, in its millimetres, as left, bottom, right, top on the portrait PDF page in points. */
export function plotRect(a: { x: number; y: number; w: number; h: number }): number[] {
  return [a.y + MARGIN_MM, a.x + MARGIN_MM, a.y + a.h + MARGIN_MM, a.x + a.w + MARGIN_MM].map((v) => v * PT_PER_MM);
}

export function drawPlotOps(page: PDFPage, fonts: { regular: PDFFont; bold: PDFFont }, safe: (t: string) => string, ops: readonly PlotOp[], palette: PlotPalette, logo: PDFImage | null = null) {
  // Landscape (x across, y down) to the portrait page: the landscape top edge is the page's left edge and the landscape left edge is its bottom.
  const PX = (y: number) => (y + MARGIN_MM) * PT_PER_MM;
  const PY = (x: number) => (x + MARGIN_MM) * PT_PER_MM;
  for (const o of ops) {
    if (o.op === 'line') {
      page.drawLine({
        start: { x: PX(o.y1), y: PY(o.x1) },
        end: { x: PX(o.y2), y: PY(o.x2) },
        thickness: o.width * PT_PER_MM,
        color: hex(palette[o.color]),
        ...(o.dash ? { dashArray: o.dash.map((d) => d * PT_PER_MM) } : {}),
        ...(o.cap === 'round' ? { lineCap: LineCapStyle.Round } : {}),
      });
    } else if (o.op === 'segs') {
      const colour = hex(palette[o.color]);
      for (let k = 0; k + 3 < o.pts.length; k += 4) {
        page.drawLine({
          start: { x: PX(o.pts[k + 1] as number), y: PY(o.pts[k] as number) },
          end: { x: PX(o.pts[k + 3] as number), y: PY(o.pts[k + 2] as number) },
          thickness: o.width * PT_PER_MM,
          color: colour,
        });
      }
    } else if (o.op === 'image') {
      // Turned with the page: the anchor is the picture's bottom left corner as the plot reads.
      if (logo) page.drawImage(logo, { x: PX(o.y + o.h), y: PY(o.x), width: o.w * PT_PER_MM, height: o.h * PT_PER_MM, rotate: degrees(90) });
    } else if (o.op === 'circle') {
      const colour = hex(palette[o.color]);
      page.drawCircle({
        x: PX(o.cy),
        y: PY(o.cx),
        size: o.r * PT_PER_MM,
        borderColor: colour,
        borderWidth: o.width * PT_PER_MM,
        ...(o.fill ? { color: colour } : {}),
      });
    } else {
      const font = o.bold ? fonts.bold : fonts.regular;
      const t = safe(o.text);
      const w = font.widthOfTextAtSize(t, o.size) / PT_PER_MM;
      if (o.rotate !== undefined) {
        // Centred on its point and turned about it: work back along the turned text to its start, then turn with the page.
        const a = (o.rotate * Math.PI) / 180;
        const cap = (o.size / PT_PER_MM) * CAP_HEIGHT;
        const sx = o.x - (w / 2) * Math.cos(a) + (cap / 2) * Math.sin(a);
        const sy = o.y + (w / 2) * Math.sin(a) + (cap / 2) * Math.cos(a);
        page.drawText(t, { x: PX(sy), y: PY(sx), size: o.size, font, color: hex(palette[o.color]), rotate: degrees(90 + o.rotate) });
        continue;
      }
      const startX = o.align === 'left' ? o.x : o.align === 'right' ? o.x - w : o.x - w / 2;
      const baseline = o.y + (o.size / PT_PER_MM) * 0.8;
      page.drawText(t, { x: PX(baseline), y: PY(startX), size: o.size, font, color: hex(palette[o.color]), rotate: degrees(90) });
    }
  }
}
