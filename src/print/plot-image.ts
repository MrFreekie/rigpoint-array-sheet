// The rigging plot as one PNG: the plot pages, laid out again for the download with the export footer and the DRAFT mark of a Draft,
// drawn as the screen draws them, made into pictures and painted on a canvas, one under the other.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlotSvg } from './PlotSvg';
import { PLOT_H_MM, PLOT_W_MM, SCREEN_PALETTE, type PlotPage } from './plot-layout';

/** Pixels to the millimetre: 8 makes the 284 mm plot about 2270 pixels wide, sharp enough to zoom. */
export const PX_PER_MM = 8;

/** One plot page as the text of a standalone SVG picture. */
export const plotPageSvg = (page: PlotPage): string => renderToStaticMarkup(createElement(PlotSvg, { page, palette: SCREEN_PALETTE, pxPerMm: PX_PER_MM }));

function load(page: PlotPage): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The rigging plot image could not be made.'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(plotPageSvg(page))}`;
  });
}

/** The plot pages, in order, as one PNG on white. */
export async function plotImageBlob(pages: readonly PlotPage[]): Promise<Blob> {
  if (pages.length === 0) throw new Error('There is no rigging plot to save.');
  const images = await Promise.all(pages.map(load));
  const w = PLOT_W_MM * PX_PER_MM;
  const h = PLOT_H_MM * PX_PER_MM;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h * images.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The rigging plot image could not be made.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  images.forEach((img, i) => ctx.drawImage(img, 0, i * h, w, h));
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The rigging plot image could not be made.'))), 'image/png'));
}
