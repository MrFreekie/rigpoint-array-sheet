// One-click PDF: the same sheet as the print view, made on this device with pdf-lib and downloaded.
// Long pages first (one or two tall arrays, folded once), then four pocket cards to an A4 page (fold it
// twice for A6 panels), then the rigging plot (a landscape drawing turned onto the sheet), then the rigging summary page.
// Text uses the PDF's built-in Helvetica, so nothing is fetched and no font is embedded.

import { motorOf } from '../files/motor';
import type { PDFImage } from 'pdf-lib';
import { fitInside, logoSize, type Size } from '../files/logo';
import { PANEL_LOGO_MM } from './layout';
import { PDFDocument, PDFString, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { APP_URL } from '../app-info';
import { cloudUrlOf } from '../files/cloud-url';
import { riggingFixations, riggingRows, riggingWeights } from '../engine/sheet';
import type { Doc } from '../files/doc';
import { extraFromFor, extraKgFor, ratingOfFor, type SheetModel } from '../ui/sheet-model';
import type { DrawOp, Measure } from './array-image';
import { cardContent, cardContext } from './card-content';
import { motorCards } from './motor-card';
import { DRAFT_COVER, DRAFT_PDF_CHANNEL } from './draft-mark';
import { headerIdentity, IDENTITY_GAP_PT, IDENTITY_LEADING } from './identity-lines';
import { CREDIT_TEXT, pageFooterText } from './footer';
import {
  CELL_PAD_MM,
  CELL_PAD_Y_MM,
  FOOTER_MM,
  fitScale,
  FULL_H_MM,
  MIN_FULL_SCALE,
  PAGE_H_MM,
  PAGE_W_MM,
  PANEL_FOOTER_MM,
  PANEL_HEADER_MM,
  planPages,
} from './layout';
import { cardHeader, fitApproval, panelHeader, showName, statusWithApproval, type CardHeader } from './panel-header';
import { PT_PER_MM, layoutPocketCard, layoutRiggingPage, ptToPx, riggingHeadLines, riggingNotes, typedValuesOnSummary, type Laid } from './pdf-layout';
import { originShift, shiftRows, xAxisOf } from '../engine/x-axis';
import { extraPointsOf, plotForPrint, pointLabelOf, pointRowsOf } from './plot-input';
import { bridgeTable, bridgeWeightTable, cableBridges } from '../engine/cable-bridges';
import { drawPlotOps, plotRect } from './plot-pdf';
import { firstPageRows, layoutPlotPages, plotPageCount, plotRowCount, PRINT_PALETTE } from './plot-layout';
import { qrMatrix } from './qr';
import { statusLineOf } from './small-print';
import { wrap } from './array-image';

const MARGIN_MM = 6;
const A4 = { w: 595.28, h: 841.89 };
const mm = (n: number) => n * PT_PER_MM;

interface PdfInput {
  doc: Doc;
  model: SheetModel;
  /** Footer text without the page number, e.g. from printFooter. */
  footer: string;
  /** The footer of the pocket cards, which carry no file name. The footer when not given. */
  cardFooter?: string;
  /** Number of items to check against the source PDF, added to each footer when above zero. */
  checks: number;
}

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

interface PanelContext {
  fonts: Fonts;
  safe: (t: string) => string;
  measure: Measure;
  header: CardHeader;
  draft: boolean;
  logo: PanelLogo | null;
}

function hex(color: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return rgb(0, 0, 0);
  const n = parseInt(m[1] as string, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Helvetica holds the Western European characters. Anything else would stop the file being made, so it becomes "?". */
export function encodable(font: PDFFont): (text: string) => string {
  const known = new Set(font.getCharacterSet());
  return (text) =>
    Array.from(text)
      .map((ch) => (known.has(ch.codePointAt(0) ?? -1) ? ch : '?'))
      .join('');
}

/**
 * Draws laid-out steps on a page. `left` and `top` are the card's top left corner in points from the top
 * left of the page; `scale` shrinks the whole card.
 */
export function drawOps(page: PDFPage, fonts: Fonts, safe: (t: string) => string, ops: readonly DrawOp[], left: number, top: number, scale: number, pageH = A4.h) {
  const X = (x: number) => left + x * scale;
  const Y = (y: number) => pageH - (top + y * scale);
  for (const o of ops) {
    if (o.op === 'rect') {
      page.drawRectangle({
        x: X(o.x),
        y: Y(o.y + o.h),
        width: o.w * scale,
        height: o.h * scale,
        ...(o.fill ? { color: hex(o.fill) } : {}),
        ...(o.stroke ? { borderColor: hex(o.stroke), borderWidth: o.lineWidth * scale } : {}),
      });
    } else if (o.op === 'line') {
      page.drawLine({ start: { x: X(o.x1), y: Y(o.y1) }, end: { x: X(o.x2), y: Y(o.y2) }, thickness: o.width * scale, color: hex(o.color) });
    } else {
      const font = o.bold ? fonts.bold : fonts.regular;
      const text = safe(o.text);
      const size = o.size * scale;
      const w = font.widthOfTextAtSize(text, size);
      const x = o.align === 'left' ? X(o.x) : o.align === 'right' ? X(o.x) - w : X(o.x) - w / 2;
      // Text is placed by its top edge; PDF places it by its baseline.
      page.drawText(text, { x, y: Y(o.y) - size * 0.8, size, font, color: hex(o.color) });
    }
  }
}

/**
 * A grey word set at an angle across a box. Marks a draft. Drawn before the figures, as an opaque grey, so none is hidden; or, with
 * `seeThrough`, drawn after them as black at the same strength, so it lies over a shaded cart and a line without hiding any of them.
 */
export function drawWatermark(page: PDFPage, font: PDFFont, left: number, top: number, w: number, h: number, size: number, pageH = A4.h, seeThrough = false) {
  const text = 'DRAFT';
  const angle = (35 * Math.PI) / 180;
  const tw = font.widthOfTextAtSize(text, size);
  // Rotating about the start point, so place that point where the centred, rotated word will land.
  const cx = left + w / 2;
  const cy = pageH - (top + h / 2);
  const hx = tw / 2;
  const hy = size * 0.35;
  page.drawText(text, {
    x: cx - (hx * Math.cos(angle) - hy * Math.sin(angle)),
    y: cy - (hx * Math.sin(angle) + hy * Math.cos(angle)),
    size,
    font,
    ...(seeThrough ? { color: rgb(0, 0, 0), opacity: DRAFT_COVER } : { color: rgb(DRAFT_PDF_CHANNEL, DRAFT_PDF_CHANNEL, DRAFT_PDF_CHANNEL) }),
    rotate: degrees(35),
  });
}

interface PanelLogo {
  image: PDFImage;
  size: Size;
}

function drawPanelHead(page: PDFPage, fonts: Fonts, safe: (t: string) => string, header: CardHeader, left: number, top: number, full: number, logo: PanelLogo | null) {
  // The logo stands at the right of the header, and the text stops short of it.
  const size = logo ? fitInside(logo.size, { w: mm(PANEL_LOGO_MM.w), h: mm(PANEL_LOGO_MM.h) }) : null;
  if (logo && size) page.drawImage(logo.image, { x: left + full - size.w, y: A4.h - top - size.h, width: size.w, height: size.h });
  // The whole box is kept clear whatever the shape of the logo, as the print stylesheet does.
  const width = size ? full - mm(PANEL_LOGO_MM.w + 2) : full;
  const status = header.status.toUpperCase();
  const measure: Measure = (t, s, bold) => (bold ? fonts.bold : fonts.regular).widthOfTextAtSize(safe(t), s);
  // The identity, bold and large, in whole lines. The status shares its first line, baseline to baseline, as the print view sets it.
  const identity = headerIdentity(header, width, measure);
  const lineH = identity.size * IDENTITY_LEADING;
  const ops: DrawOp[] = status ? [{ op: 'text', x: width, y: 0.92 * identity.size - 0.8 * 6, text: status, size: 6, bold: true, align: 'right', color: '#000000' }] : [];
  identity.lines.forEach((line, i) => ops.push({ op: 'text', x: 0, y: i * lineH + 0.12 * identity.size, text: line, size: identity.size, bold: true, align: 'left', color: '#000000' }));
  const detailsY = identity.lines.length * lineH + IDENTITY_GAP_PT + 0.12 * 6;
  // The approval stands at the right of the details line, and the details are cut to the room it leaves.
  const approval = fitApproval(header.approval, width, (t) => fonts.regular.widthOfTextAtSize(safe(t), 6));
  const approvalW = approval ? fonts.regular.widthOfTextAtSize(safe(approval), 6) : 0;
  if (header.details) ops.push({ op: 'text', x: 0, y: detailsY, text: clip(header.details, fonts.regular, safe, 6, width - (approval ? approvalW + 6 : 0)), size: 6, bold: false, align: 'left', color: '#000000' });
  if (approval) ops.push({ op: 'text', x: width, y: detailsY, text: approval, size: 6, bold: false, align: 'right', color: '#000000' });
  ops.push({ op: 'line', x1: 0, y1: mm(PANEL_HEADER_MM) - 1, x2: full, y2: mm(PANEL_HEADER_MM) - 1, width: 0.85, color: '#000000' });
  drawOps(page, fonts, safe, ops, left, top, 1);
}

/** One line only: cut with an ellipsis if it is too wide. */
function clip(text: string, font: PDFFont, safe: (t: string) => string, size: number, max: number): string {
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(safe(t), size) > max) t = `${t.slice(0, -2).trimEnd()}…`;
  return t;
}

function drawPanelFooter(page: PDFPage, fonts: Fonts, safe: (t: string) => string, measure: Measure, text: string, left: number, top: number, width: number) {
  const ops: DrawOp[] = [{ op: 'line', x1: 0, y1: 0, x2: width, y2: 0, width: 0.55, color: '#777777' }];
  const lines = wrap(text, 5, false, width, measure).slice(0, 2);
  lines.forEach((line, i) => ops.push({ op: 'text', x: width / 2, y: 2 + i * 6, text: line, size: 5, bold: false, align: 'center', color: '#000000' }));
  ops.push({ op: 'text', x: width / 2, y: 4 + lines.length * 6, text: CREDIT_TEXT, size: 5, bold: false, align: 'center', color: '#000000' });
  drawOps(page, fonts, safe, ops, left, top, 1);
}

const FOLD_STYLE = { thickness: 0.7, color: rgb(0.47, 0.47, 0.47), dashArray: [4, 3] };

/** One dashed line down the centre of the printable area, where a long page folds. */
function dashedCentre(page: PDFPage) {
  const x = mm(MARGIN_MM) + mm(PAGE_W_MM) / 2;
  const top = A4.h - mm(MARGIN_MM);
  page.drawLine({ start: { x, y: top }, end: { x, y: top - mm(PAGE_H_MM) }, ...FOLD_STYLE });
}

function dashedCross(page: PDFPage) {
  const style = FOLD_STYLE;
  const left = mm(MARGIN_MM);
  const top = mm(MARGIN_MM);
  const w = mm(PAGE_W_MM);
  const h = mm(PAGE_H_MM);
  page.drawLine({ start: { x: left + w / 2, y: A4.h - top }, end: { x: left + w / 2, y: A4.h - top - h }, ...style });
  page.drawLine({ start: { x: left, y: A4.h - top - h / 2 }, end: { x: left + w, y: A4.h - top - h / 2 }, ...style });
}

/**
 * One panel, pocket or long: header, card and footer, inside a box of `w` by `h` points, and the DRAFT mark over them. The mark is
 * see-through (as in the images) so it lies over the shading of the carts and no figure is hidden.
 */
function drawPanel(page: PDFPage, ctx: PanelContext, left: number, top: number, w: number, h: number, item: Laid, scale: number, footer: string) {
  const pad = mm(CELL_PAD_MM);
  const padY = mm(CELL_PAD_Y_MM);
  drawPanelHead(page, ctx.fonts, ctx.safe, ctx.header, left + pad, top + padY, w - 2 * pad, ctx.logo);
  drawOps(page, ctx.fonts, ctx.safe, item.ops, left + pad, top + padY + mm(PANEL_HEADER_MM) + 1, scale);
  drawPanelFooter(page, ctx.fonts, ctx.safe, ctx.measure, footer, left + pad, top + h - padY - mm(PANEL_FOOTER_MM), w - 2 * pad);
  if (ctx.draft) drawWatermark(page, ctx.fonts.bold, left, top, w, h, 44, A4.h, true);
}

export async function renderPdf(input: PdfInput): Promise<Uint8Array> {
  const { doc, model, footer, cardFooter = footer, checks } = input;
  const pdf = await PDFDocument.create();
  pdf.setTitle(panelHeader(doc).title);
  pdf.setCreator('RigPoint Array Sheet');
  pdf.setProducer('RigPoint Array Sheet');
  pdf.setSubject('Soundvision array sheet');
  const fonts: Fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  const safe = encodable(fonts.regular);
  const measure: Measure = (t, size, bold) => (bold ? fonts.bold : fonts.regular).widthOfTextAtSize(safe(t), size);

  // The pocket cards carry no file name, so the header leaves out the Soundvision project name.
  const header = cardHeader(doc);
  // Embedded once and drawn on every panel and plot page.
  const size = logoSize(doc.job.logo);
  // A damaged picture in an opened file is left out; it must not stop the PDF.
  const image = size ? await pdf.embedPng(doc.job.logo).catch(() => null) : null;
  const logo = size && image ? { image, size } : null;
  const ctx = cardContext(doc, showName(doc));
  const cards = [...model.printedCards.map((e) => cardContent(e, ctx)), ...(model.cardsOff ? [] : motorCards(doc, model, model.printedSources))]
    .map((content) => ({ item: layoutPocketCard(content, measure) }))
    .map((c) => ({ item: c.item, heightPx: ptToPx(c.item.height) }));
  const plan = planPages(cards);
  const plotData = plotForPrint(doc, model);
  const plotCount = plotData ? plotPageCount(plotRowCount(plotData), firstPageRows(plotData, measure)) : 0;
  const total = plan.length + plotCount + 1;
  const draft = doc.status === 'draft';
  const footerFor = (n: number) => pageFooterText(footer, checks, n, total);
  const cardFooterFor = (n: number) => pageFooterText(cardFooter, checks, n, total);

  const margin = mm(MARGIN_MM);
  const pageW = mm(PAGE_W_MM);
  const cellW = pageW / 2;
  const cellH = mm(PAGE_H_MM) / 2;
  const pad = mm(CELL_PAD_MM);
  const panelCtx: PanelContext = { fonts, safe, measure, header, draft, logo };

  plan.forEach((p, n) => {
    const page = pdf.addPage([A4.w, A4.h]);
    if (p.kind === 'grid') {
      dashedCross(page);
      p.cards.forEach((c, i) => {
        drawPanel(page, panelCtx, margin + (i % 2) * cellW, margin + Math.floor(i / 2) * cellH, cellW, cellH, c.item as Laid, c.scale, cardFooterFor(n + 1));
      });
    } else {
      dashedCentre(page);
      p.cards.forEach((c, i) => {
        drawPanel(page, panelCtx, margin + i * cellW, margin, cellW, mm(PAGE_H_MM), c.item as Laid, c.scale, cardFooterFor(n + 1));
      });
    }
  });

  // The rigging plot, turned onto the portrait sheet, before the rigging summary.
  if (plotData) {
    const pages = layoutPlotPages({ ...plotData, footer: (i) => footerFor(plan.length + i + 1) }, measure);
    for (const plotPage of pages) {
      const page = pdf.addPage([A4.w, A4.h]);
      // The plot's DRAFT mark is one of its own steps, so it is drawn with the rest.
      drawPlotOps(page, fonts, safe, plotPage.ops, PRINT_PALETTE, logo?.image ?? null);
      // The plot is turned onto the page, so each area is turned with it.
      for (const l of plotPage.links ?? []) addLink(pdf, page, plotRect(l), l.url);
    }
  }

  // The rigging summary page, last.
  const xAxis = xAxisOf(doc.job);
    const summaryRows = shiftRows(riggingRows(model.sources, model.printedSources, extraKgFor(doc, model), pointLabelOf(model, doc.job.prefixPa), extraFromFor(model), ratingOfFor(doc, model)), originShift(xAxis));
  const summaryPoints = pointRowsOf(doc, model);
  const summaryBridgePlots = cableBridges(doc.cableBridges, doc.job.prefixCb);
  const summaryBridges = bridgeTable(summaryBridgePlots, doc.symbolValues, originShift(xAxisOf(doc.job)));
  const summaryBridgeWeights = bridgeWeightTable(summaryBridgePlots);
  const summaryHead = riggingHeadLines(doc.job, statusWithApproval(panelHeader(doc)));
  const rigging = layoutRiggingPage(
    {
      rows: summaryRows,
      weights: riggingWeights(model.sources, model.printedSources, extraKgFor(doc, model), extraFromFor(model)),
      fixations: shiftRows(riggingFixations(model.sources, model.printedSources), originShift(xAxis)),
      xAxis,
      points: summaryPoints,
      ...(doc.job.motorShow
        ? { motors: { pickups: summaryRows.map((r) => motorOf(doc, { kind: 'array', index: r.arrayIndex, side: r.side })), points: extraPointsOf(doc, model).map((e) => motorOf(doc, e.ref)), bridges: (summaryBridges.refs ?? []).map((ref) => motorOf(doc, ref)) } }
        : {}),
      bridges: summaryBridges,
      bridgeWeights: summaryBridgeWeights,
      subtitle: summaryHead[0] ?? '',
      subtitleMore: summaryHead.slice(1),
      typedValues: typedValuesOnSummary(summaryRows, summaryPoints, summaryBridges.rows),
      statusLine: statusLineOf(doc),
      notes: riggingNotes(doc.job),
      qr: qrMatrix(APP_URL),
      qrUrl: APP_URL,
      ...(cloudUrlOf(doc.job) ? { cloud: { url: cloudUrlOf(doc.job), qr: qrMatrix(cloudUrlOf(doc.job)) } } : {}),
    },
    measure,
  );
  const last = pdf.addPage([A4.w, A4.h]);
  const fit = fitScale(ptToPx(rigging.height), FULL_H_MM, MIN_FULL_SCALE);
  drawOps(last, fonts, safe, rigging.ops, margin + pad, margin + pad, fit.scale);
  // The mark goes on last, see-through, so the grey of the table headings does not hide it and no figure is hidden by it.
  if (draft) drawWatermark(last, fonts.bold, margin, margin, pageW, mm(PAGE_H_MM), 90, A4.h, true);
  // The cloud link is clickable: the QR code and the address each open it.
  for (const l of rigging.links ?? []) {
    const x = margin + pad + l.x * fit.scale;
    const top = margin + pad + l.y * fit.scale;
    addLink(pdf, last, [x, A4.h - top - l.h * fit.scale, x + l.w * fit.scale, A4.h - top], l.url);
  }
  drawPageFooter(last, fonts, safe, footerFor(total));

  return pdf.save();
}

/** The address with the characters that end or escape a PDF string percent-encoded, so the link still opens the same page. */
export const linkTarget = (url: string): string => url.replace(/[\\()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

/** An area of a page that opens a web address, as left, bottom, right, top in points. */
export function addLink(pdf: PDFDocument, page: PDFPage, rect: number[], url: string) {
  const annot = pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(linkTarget(url)) } });
  page.node.addAnnot(pdf.context.register(annot));
}

/** The footer along the foot of the rigging page, centred, on one line. */
function drawPageFooter(page: PDFPage, f: Fonts, s: (t: string) => string, text: string) {
  const size = 6;
  const width = mm(PAGE_W_MM);
  const clipped = s(clip(text, f.regular, s, size, width));
  const w = f.regular.widthOfTextAtSize(clipped, size);
  // A few points above the bottom edge of the printable area, inside the strip kept for it.
  page.drawText(clipped, { x: mm(MARGIN_MM) + (width - w) / 2, y: A4.h - mm(MARGIN_MM) - mm(PAGE_H_MM) + mm(FOOTER_MM) / 2 - size / 2 + 2, size, font: f.regular, color: rgb(0, 0, 0) });
}
