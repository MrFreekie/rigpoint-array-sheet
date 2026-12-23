// The printed sheet: long pages (one or two tall arrays, folded once), then pages of four pocket cards
// (fold the A4 page in half twice for A6 panels), then a rigging summary page. It is laid out off-screen at all times, so the rigging page can be
// measured and scaled, and only becomes visible when printing. The cards are planned from their calculated height.

import { motorTable, type MotorRef } from '../engine/motor-patch';
import { motorOf } from '../files/motor';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { APP_URL } from '../app-info';
import { EXTRA_TABLE_COLUMNS, EXTRA_TABLE_LEFT_COLUMNS, EXTRA_TABLE_TITLE, EXTRA_TABLE_WIDTHS_MM, extraTableRows, extrasUsed, mirrorWeightNotes, pickupTableRows, riggingFixations, riggingRows, riggingWeights, weightTableColumns, weightTableRows, weightTableWidthsMm } from '../engine/sheet';
import type { Doc } from '../files/doc';
import { NOT_STATED } from '../ui/format';
import { extraFromFor, extraKgFor, ratingOfFor, type SheetModel } from '../ui/sheet-model';
import { isNoteColumn } from '../engine/patch';
import { ampIpParts, cardContent, cardContext, factColumns, FIXATION_NUMBER_MM, isLeftColumn, patchChip, warningText, type CardContent, type Fact } from './card-content';
import { CREDIT_TEXT, pageFooterText } from './footer';
import { cardHeader, fitApproval, panelHeader, showName, statusWithApproval, type CardHeader } from './panel-header';
import { headerIdentity } from './identity-lines';
import { RatingCell } from './RatingCell';
import { qrMatrix, qrPath, qrSize } from './qr';
import { CLOUD_LINK_HEADING, CLOUD_LINK_LABEL, cloudUrlOf } from '../files/cloud-url';
import { PlotSvg } from './PlotSvg';
import { originShift, shiftRows, xAxisOf } from '../engine/x-axis';
import { motorCards } from './motor-card';
import { extraPointsOf, plotForPrint, pointLabelOf, pointRowsOf } from './plot-input';
import { BRIDGE_TABLE_TITLE, BRIDGE_WEIGHTS_TITLE, bridgeTable, bridgeWeightTable, cableBridges } from '../engine/cable-bridges';
import { POINT_TABLE_COLUMNS, POINT_TABLE_LEFT_COLUMNS, POINT_TABLE_TITLE, POINT_TABLE_MOTOR_WIDTHS_MM, POINT_TABLE_WIDTHS_MM } from '../engine/extra-points';
import { firstPageRows, layoutPlotPages, plotPageCount, plotRowCount, PRINT_PALETTE } from './plot-layout';
import { smallPrintFor, statusLineOf, summaryRatingNotes } from './small-print';
import { canvasMeasurePt } from './array-image';
import { CARD_W_MM, FULL_H_MM, MIN_FULL_SCALE, PAGE_W_MM, PANEL_LOGO_MM, fitScale, planPages } from './layout';
import {
  RIGGING_FIXATION_COLUMNS,
  RIGGING_FIXATION_WIDTHS_MM,
  RIGGING_PICKUP_COLUMNS,
  RIGGING_PICKUP_MOTOR_WIDTHS_MM, RIGGING_PICKUP_WIDTHS_MM,
  RIGGING_PICKUP_LEFT_COLUMNS,
  RIGGING_PICKUP_ARRAY_COLUMN,
  RIGGING_PICKUP_RATING_COLUMN,
  bridgeCellRuns,
  clipRiggingCell,
  riggingNotes,
  riggingHeadLines,
  riggingFootnotes,
  typedValuesOnSummary,
  layoutPocketCard,
  ptToPx,
  PT_PER_MM,
} from './pdf-layout';

function Facts({ rows }: { rows: readonly Fact[] }) {
  return (
    <dl className="pc-facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A cell of a summary table: a feeder or way that is a single digit, or blank, as the chip of the cards, and anything else as it is. */
function MotorOr({ column, text }: { column: string | undefined; text: string }) {
  const chip = patchChip(column ?? '', text);
  return chip ? (
    <span className={`pc-chip${chip.outline ? ' pc-chip-outlined' : ''}${text === '' ? ' pc-chip-empty' : ''}`} style={{ backgroundColor: chip.fill, color: chip.text }}>
      {text}
    </span>
  ) : (
    <>{text}</>
  );
}

function CardView({ content }: { content: CardContent }) {
  const facts = factColumns(content.facts);
  // The Amp IP prefix is set in smaller type before an Amp IP, when both fit the column. Measured as the PDF measures, so they agree.
  const ampWidthPt = ((content.widthsMm['Amp IP'] ?? 0) * 72) / 25.4;
  const measure = content.ampPrefix === '' ? null : canvasMeasurePt();
  return (
    <div className="pc">
      <h3 className="pc-title">{content.title}</h3>
      {content.zAxisZero ? <p className="pc-mirror">{content.zAxisZero}</p> : null}
      {content.replacedNote ? <p className="pc-mirror">{content.replacedNote}</p> : null}
      {content.note ? (
        <p className="pc-note">
          <strong>Note:</strong> {content.note}
        </p>
      ) : null}
      {content.warnings.length > 0 ? (
        <ul className="pc-warnings">
          {content.warnings.map((w, i) => (
            <li key={i}>
              <strong>{w.severity}</strong> {warningText(w)}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="pc-facts-block">
        {facts.left.length > 0 ? (
          <div className="pc-facts-halves">
            <Facts rows={facts.left} />
            {facts.right.length > 0 ? <Facts rows={facts.right} /> : null}
          </div>
        ) : null}
        {facts.full.length > 0 ? <Facts rows={facts.full} /> : null}
      </div>
      {content.fixations.length > 0 ? (
        <table className="pc-fix">
          <colgroup>
            {content.fixationColumns.map((c, i) => (
              <col key={c} style={i === 0 ? undefined : { width: `${FIXATION_NUMBER_MM}mm` }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {content.fixationColumns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {content.fixations.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <table className="pc-table">
        <colgroup>
          {content.columns.map((c) => (
            <col key={c} style={isLeftColumn(c) ? undefined : { width: `${content.widthsMm[c] ?? 0}mm` }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {content.columns.map((c) => (
              <th key={c} className={isLeftColumn(c) ? 'pc-left' : undefined}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {content.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => {
                const column = content.columns[j] ?? '';
                const chip = patchChip(column, cell);
                const parts = measure && column === 'Amp IP' && cell !== '' ? ampIpParts(cell, content.ampPrefix, ampWidthPt, 7, measure) : null;
                return (
                  <td
                    key={j}
                    className={[j === 0 ? 'pc-no' : isLeftColumn(column) ? 'pc-left' : isNoteColumn(column) ? 'pc-patch' : '', content.cartShade[i] ? 'pc-cart' : ''].filter(Boolean).join(' ') || undefined}
                  >
                    {chip ? (
                      <span className={`pc-chip${chip.outline ? ' pc-chip-outlined' : ''}${cell === '' ? ' pc-chip-empty' : ''}`} style={{ backgroundColor: chip.fill, color: chip.text }}>
                        {cell}
                      </span>
                    ) : parts?.prefix ? (
                      <>
                        <span className="pc-prefix">{parts.prefix}</span>
                        {cell}
                      </>
                    ) : cell.includes('\n') ? (
                      cell.split('\n').map((line, k) => (
                        <span key={k} className="pc-line">
                          {line}
                        </span>
                      ))
                    ) : (
                      cell
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {content.key ? <p className="pc-key">{content.key}</p> : null}
      {content.panflexNote ? <p className="pc-key">{content.panflexNote}</p> : null}
    </div>
  );
}

/** Who this panel is for. On every pocket panel, so a folded card still says whose it is. */
function PanelHead({ header, logo }: { header: CardHeader; logo: string }) {
  // The approval is cut to its share of the line with the date kept, and the identity is broken into its lines, here and not by the
  // stylesheet, as the PDF does.
  const measure = canvasMeasurePt();
  const widthPt = (CARD_W_MM - (logo ? PANEL_LOGO_MM.w + 2 : 0)) * PT_PER_MM;
  const approval = fitApproval(header.approval, widthPt, (t) => measure(t, 6, false));
  const identity = headerIdentity(header, widthPt, measure);
  return (
    <div className={logo ? 'as-panel-head as-panel-head-logo' : 'as-panel-head'}>
      {logo ? <img className="as-panel-logo" src={logo} alt="" /> : null}
      <p className="as-panel-top">
        <span className="as-panel-identity" style={{ fontSize: `${identity.size}pt` }}>
          {identity.lines.map((line, i) => (
            <span key={i} className="as-panel-line">
              {line}
            </span>
          ))}
        </span>
        {header.status ? <span className="as-panel-status">{header.status}</span> : null}
      </p>
      {header.details || header.approval ? (
        <p className="as-panel-meta">
          <span className="as-panel-details">{header.details}</span>
          {approval ? <span className="as-panel-approval">{approval}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

interface Props {
  doc: Doc;
  model: SheetModel;
  /** Footer text; each page adds its own "Page n of N". */
  footer: string;
  /** The footer of the pocket cards, which carry no file name. The footer when not given. */
  cardFooter?: string;
  /** Number of items to check against the PDF, added to each page footer when above zero. */
  checks: number;
  /** Called when something is too tall for its page even at the smallest scale, saying which: an array in a long column, or the rigging summary. */
  onOverflow?: (overflow: PrintOverflow) => void;
}

export interface PrintOverflow {
  arrays: boolean;
  summary: boolean;
}

export function PrintSheet({ doc, model, footer, cardFooter = footer, checks, onOverflow }: Props) {
  const { job, status, revision, revisionDate, replaced, approvedBy, approvedOn } = doc;
  const show = showName(doc);
  const ctx = useMemo(() => cardContext({ job, status, revision, revisionDate, replaced, approvedBy, approvedOn }, show), [job, status, revision, revisionDate, replaced, approvedBy, approvedOn, show]);
  // The array cards, then the motor patch cards, whose index below zero keeps them apart from any array.
  const contents = useMemo(
    () => [...model.printedCards.map((e) => ({ index: e.index, content: cardContent(e, ctx) })), ...(model.cardsOff ? [] : motorCards(doc, model, model.printedSources)).map((content, n) => ({ index: -1 - n, content }))],
    [doc, model, ctx],
  );
  const extraOf = useMemo(() => extraKgFor(doc, model), [doc, model]);
  const ratingOf = useMemo(() => ratingOfFor(doc, model), [doc, model]);
  const xAxis = useMemo(() => xAxisOf(doc.job), [doc.job]);
  const rigging = useMemo(() => shiftRows(riggingRows(model.sources, model.printedSources, extraOf, pointLabelOf(model, doc.job.prefixPa), extraFromFor(model), ratingOf), originShift(xAxis)), [model, extraOf, doc.job.prefixPa, ratingOf, xAxis]);
  const weights = useMemo(() => riggingWeights(model.sources, model.printedSources, extraOf, extraFromFor(model)), [model, extraOf]);
  const extrasOn = extrasUsed(rigging);
  const fixations = useMemo(() => shiftRows(riggingFixations(model.sources, model.printedSources), originShift(xAxis)), [model.sources, model.printedSources, xAxis]);
  const pointRows = useMemo(() => pointRowsOf(doc, model), [doc, model]);
  const bridgePlots = useMemo(() => cableBridges(doc.cableBridges, doc.job.prefixCb), [doc.cableBridges, doc.job.prefixCb]);
  const bridgeRows = useMemo(() => bridgeTable(bridgePlots, doc.symbolValues, originShift(xAxisOf(doc.job))), [bridgePlots, doc.symbolValues, doc.job]);
  const bridgeWeights = useMemo(() => bridgeWeightTable(bridgePlots), [bridgePlots]);
  const showNotes = riggingNotes(doc.job);
  const statusLine = statusLineOf(doc);
  // The motor patch at the end of the three tables of pickups, when Settings has it on. The PDF adds the same columns.
  const motorOn = doc.job.motorShow;
  const pickupBody = pickupTableRows(rigging, NOT_STATED);
  const patchedTable = (columns: readonly string[], widthsMm: readonly number[], rows: readonly (readonly string[])[], refs: readonly MotorRef[], narrowMm: readonly number[]) =>
    motorOn ? motorTable(columns, narrowMm, rows, refs.map((ref) => motorOf(doc, ref))) : { columns: [...columns], widthsMm: [...widthsMm], rows: rows.map((r) => [...r]) };
  const pickupT = patchedTable(RIGGING_PICKUP_COLUMNS, RIGGING_PICKUP_WIDTHS_MM, pickupBody, rigging.map((r): MotorRef => ({ kind: 'array', index: r.arrayIndex, side: r.side })), RIGGING_PICKUP_MOTOR_WIDTHS_MM);
  const pointT = patchedTable(POINT_TABLE_COLUMNS, POINT_TABLE_WIDTHS_MM, pointRows, extraPointsOf(doc, model).map((e) => e.ref), POINT_TABLE_MOTOR_WIDTHS_MM);
  const bridgeT = patchedTable(bridgeRows.columns, bridgeRows.widthsMm, bridgeRows.rows, bridgeRows.refs ?? [], bridgeRows.motorWidthsMm ?? bridgeRows.widthsMm);
  // Names too long for their column are cut with an ellipsis, by the same rule as the PDF.
  const rigMeasure = useMemo(() => canvasMeasurePt(), []);
  const cell = (text: string, column: number, widthsMm: number[], size = 8) => clipRiggingCell(text, widthsMm[column] ?? 0, false, rigMeasure, size);
  // A Bridge cell with a note at its end, such as "mirror of Bridge A", sets the note smaller and in grey. The PDF cuts the two runs by the same rule.
  const bridgeCell = (text: string, note: string, widthsMm: number[]) => {
    const runs = bridgeCellRuns(text, note, widthsMm[1] ?? 0, rigMeasure);
    return (
      <>
        {runs.main}
        <span className="bridge-note">{runs.note}</span>
      </>
    );
  };
  const cloudUrl = cloudUrlOf(doc.job);
  const cloud = useMemo(() => {
    if (!cloudUrl) return null;
    const matrix = qrMatrix(cloudUrl);
    return { url: cloudUrl, path: qrPath(matrix), size: qrSize(matrix) };
  }, [cloudUrl]);
  const qr = useMemo(() => {
    const matrix = qrMatrix(APP_URL);
    return { path: qrPath(matrix), size: qrSize(matrix) };
  }, []);

  // The cards are planned from the height layoutPocketCard calculates, the same call the PDF makes, so the print
  // view and Download PDF put every array on the same page at the same scale. Only the rigging page is measured.
  const riggingRef = useRef<HTMLDivElement>(null);
  const [riggingHeight, setRiggingHeight] = useState(0);

  useLayoutEffect(() => {
    const el = riggingRef.current;
    if (!el) return;
    const measure = () => {
      // While printing the measuring copy is hidden and its height would read as zero. Keep what was measured.
      if (el.offsetHeight === 0) return;
      setRiggingHeight(el.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rigging, fixations, pointRows, bridgeRows, bridgeWeights]);

  const sized = useMemo(() => {
    const measure = canvasMeasurePt();
    return contents.map((c) => ({ item: c, heightPx: ptToPx(layoutPocketCard(c.content, measure).height) }));
  }, [contents]);
  const plan = useMemo(() => planPages(sized), [sized]);
  const riggingFit = fitScale(riggingHeight, FULL_H_MM, MIN_FULL_SCALE);
  const arraysOverflow = plan.some((p) => p.kind === 'long' && p.cards.some((c) => c.overflow));
  const summaryOverflow = riggingFit.overflow;
  useEffect(() => onOverflow?.({ arrays: arraysOverflow, summary: summaryOverflow }), [arraysOverflow, summaryOverflow, onOverflow]);

  const plotData = useMemo(() => plotForPrint(doc, model), [doc, model]);
  const plotCount = plotData ? plotPageCount(plotRowCount(plotData), firstPageRows(plotData, rigMeasure)) : 0;
  const total = plan.length + plotCount + 1;
  const draft = doc.status === 'draft';
  const footerText = (n: number) => pageFooterText(footer, checks, n, total);
  const cardFooterText = (n: number) => pageFooterText(cardFooter, checks, n, total);
  // The plot is laid out from the same steps the PDF draws, so the two cannot disagree.
  const plotPages = useMemo(
    () => (plotData ? layoutPlotPages({ ...plotData, footer: (i) => pageFooterText(footer, checks, plan.length + i + 1, total) }, canvasMeasurePt()) : []),
    [plotData, footer, checks, plan.length, total],
  );
  const pageFooter = (n: number) => <p className="as-footer">{footerText(n)}</p>;
  // The pocket cards carry no file name, so the header leaves out the Soundvision project name.
  const header = useMemo(() => cardHeader(doc), [doc]);
  const watermark = draft ? (
    <div className="as-watermark" aria-hidden="true">
      DRAFT
    </div>
  ) : null;
  // Folded into pocket cards, a page-wide word would be cut across the panels. Every panel carries its own.
  const panelWatermark = draft ? (
    <div className="as-watermark as-watermark-panel" aria-hidden="true">
      DRAFT
    </div>
  ) : null;

  // A pocket panel or a long column: header, card, footer, and its own DRAFT mark.
  const panel = (c: { item: { index: number; content: CardContent }; scale: number }, pageNo: number) => {
    const heightPx = sized.find((s) => s.item.index === c.item.index)?.heightPx ?? 0;
    return (
      <div key={c.item.index} className="as-cell" data-testid="print-card">
        {panelWatermark}
        <PanelHead header={header} logo={doc.job.logo} />
        <div className="as-cell-body">
          <div className="as-fit" data-planned-height={heightPx.toFixed(2)} style={{ width: `${CARD_W_MM}mm`, transform: c.scale < 1 ? `scale(${c.scale})` : undefined }}>
            <CardView content={c.item.content} />
          </div>
        </div>
        <p className="as-panel-footer">
          <span>{cardFooterText(pageNo)}</span>
          <span className="as-panel-credit">{CREDIT_TEXT}</span>
        </p>
      </div>
    );
  };

  const riggingTable = (
    <div className="as-rigging">
      <div className="as-rigging-head">
        <div>
          <h2>Rigging summary</h2>
          {riggingHeadLines(doc.job, statusWithApproval(panelHeader(doc))).map((line, i) => (
            <p key={i} className="as-rigging-sub">
              {line}
            </p>
          ))}
          {statusLine ? (
            <p className="as-rigging-status" data-testid="print-status-line">
              {statusLine}
            </p>
          ) : null}
        </div>
      </div>
      {rigging.length === 0 ? (
        <p className="as-rigging-note">No flown array in this report has a pickup position.</p>
      ) : (
        <>
          <p className="as-rigging-heading">Soundvision Array Pickup Points</p>
          <table className="as-table" data-testid="print-pickups">
            <colgroup>
              {pickupT.widthsMm.map((w, i) => (
                <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {pickupT.columns.map((h, i) => (
                  <th key={h} className={RIGGING_PICKUP_LEFT_COLUMNS.includes(i) ? undefined : 'n'}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pickupT.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} className={RIGGING_PICKUP_LEFT_COLUMNS.includes(k) ? undefined : 'n'}>
                      {k === RIGGING_PICKUP_ARRAY_COLUMN ? cell(v, k, pickupT.widthsMm, 7) : k === RIGGING_PICKUP_RATING_COLUMN ? <RatingCell text={v} /> : <MotorOr column={pickupT.columns[k]} text={v} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {extrasOn ? (
        <>
          <p className="as-rigging-heading">{EXTRA_TABLE_TITLE}</p>
          <table className="as-table as-table-second" data-testid="print-extra-weights">
            <colgroup>
              {EXTRA_TABLE_WIDTHS_MM.map((w, i) => (
                <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {EXTRA_TABLE_COLUMNS.map((h, i) => (
                  <th key={h} className={EXTRA_TABLE_LEFT_COLUMNS.includes(i) ? undefined : 'n'}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {extraTableRows(rigging, NOT_STATED).map((r, i) => (
                <tr key={i}>
                  <td className="n">{r[0]}</td>
                  <td>{cell(r[1] ?? '', 1, EXTRA_TABLE_WIDTHS_MM, 7)}</td>
                  <td>{r[2]}</td>
                  {r.slice(3).map((v, k) => (
                    <td key={k} className="n">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {pointRows.length > 0 ? (
        <>
          <p className="as-rigging-heading">{POINT_TABLE_TITLE}</p>
          <table className="as-table as-table-second" data-testid="print-extra-points">
            <colgroup>
              {pointT.widthsMm.map((w, i) => (
                <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {pointT.columns.map((h, i) => (
                  <th key={h} className={POINT_TABLE_LEFT_COLUMNS.includes(i) ? undefined : 'n'}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pointT.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} className={POINT_TABLE_LEFT_COLUMNS.includes(k) ? undefined : 'n'}>
                      <MotorOr column={pointT.columns[k]} text={cell(v, k, pointT.widthsMm, 7)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {bridgeRows.rows.length > 0 ? (
        <>
          <p className="as-rigging-heading">{BRIDGE_TABLE_TITLE}</p>
          <table className="as-table as-table-second" data-testid="print-cable-bridges">
            <colgroup>
              {bridgeT.widthsMm.map((w, i) => (
                <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {bridgeT.columns.map((h, i) => (
                  <th key={h} className={bridgeRows.leftColumns.includes(i) ? undefined : 'n'}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bridgeT.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} className={bridgeRows.leftColumns.includes(k) ? undefined : 'n'}>
                      {k === 1 && bridgeRows.notes?.[i] ? bridgeCell(v, bridgeRows.notes[i], bridgeT.widthsMm) : <MotorOr column={bridgeT.columns[k]} text={cell(v, k, bridgeT.widthsMm, 7)} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {weights.length > 0 ? (
        <>
          <p className="as-rigging-heading">Array weights</p>
          <table className="as-table as-table-second" data-testid="print-array-weights">
            <colgroup>
              {weightTableWidthsMm(extrasOn).map((w, i) => (
                <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {weightTableColumns(extrasOn).map((h, i) => (
                  <th key={h} className={i >= 1 ? 'n' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weightTableRows(weights, extrasOn, NOT_STATED).map((r, i) => (
                <tr key={i}>
                  <td>{cell(r[0] ?? '', 0, weightTableWidthsMm(extrasOn), 7)}</td>
                  {r.slice(1).map((v, k) => (
                    <td key={k} className="n">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {bridgeWeights.rows.length > 0 ? (
        <>
          <p className="as-rigging-heading">{BRIDGE_WEIGHTS_TITLE}</p>
          <table className="as-table as-table-second" data-testid="print-bridge-weights">
            <colgroup>
              {bridgeWeights.widthsMm.map((w, i) => (
                <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {bridgeWeights.columns.map((h, i) => (
                  <th key={h} className={bridgeWeights.leftColumns.includes(i) ? undefined : 'n'}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bridgeWeights.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} className={bridgeWeights.leftColumns.includes(k) ? undefined : 'n'}>
                      {cell(v, k, bridgeWeights.widthsMm, 7)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {fixations.length > 0 ? (
        <table className="as-table as-table-second" data-testid="print-fixations">
          <colgroup>
            {RIGGING_FIXATION_WIDTHS_MM.map((w, i) => (
              <col key={i} style={{ width: `${(w / 192) * 100}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {RIGGING_FIXATION_COLUMNS.map((h, i) => (
                <th key={h} className={i >= 2 ? 'n' : undefined}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fixations.map((f, i) => (
              <tr key={i}>
                <td>{cell(f.source, 0, RIGGING_FIXATION_WIDTHS_MM, 7)}</td>
                <td>{cell(f.name, 1, RIGGING_FIXATION_WIDTHS_MM, 7)}</td>
                <td className="n">{f.x}</td>
                <td className="n">{f.y}</td>
                <td className="n">{f.z}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div className="as-rigging-foot" data-testid="print-footnotes">
        {riggingFootnotes(typedValuesOnSummary(rigging, pointRows, bridgeRows.rows), bridgeRows.rows.length > 0, mirrorWeightNotes(rigging), summaryRatingNotes(rigging), xAxis).map((t) => (
          <p key={t}>{t}</p>
        ))}
      </div>
      {showNotes ? (
        <>
          <p className="as-rigging-heading">Notes</p>
          <p className="as-rigging-notes" data-testid="print-show-notes">
            {showNotes}
          </p>
        </>
      ) : null}
      {cloud ? (
        <div className="as-cloud-block">
          <p className="as-rigging-heading">{CLOUD_LINK_HEADING}</p>
          <div className="as-cloud" data-testid="print-cloud-link">
            <a href={cloud.url} className="as-cloud-qr">
              <svg viewBox={`0 0 ${cloud.size} ${cloud.size}`} width="22mm" height="22mm" role="img" aria-label={`QR code for ${cloud.url}`}>
                <rect width={cloud.size} height={cloud.size} fill="#fff" />
                <path d={cloud.path} fill="#000" />
              </svg>
            </a>
            <div>
              <p className="as-cloud-label">{CLOUD_LINK_LABEL}</p>
              <p className="as-cloud-url">
                <a href={cloud.url}>{cloud.url}</a>
              </p>
            </div>
          </div>
        </div>
      ) : null}
      <div className="as-small-print" data-testid="print-small-print">
        {smallPrintFor(bridgeRows.rows.length > 0).map((p, i) => (
          <p key={i}>
            {p.label ? <strong>{p.label} </strong> : null}
            {p.text}
          </p>
        ))}
      </div>
      <div className="as-qr as-qr-bottom" data-testid="print-qr">
        <svg viewBox={`0 0 ${qr.size} ${qr.size}`} width="30mm" height="30mm" role="img" aria-label={`QR code for ${APP_URL}`}>
          <rect width={qr.size} height={qr.size} fill="#fff" />
          <path d={qr.path} fill="#000" />
        </svg>
        <p>
          RigPoint Array Sheet
          <br />
          {APP_URL}
        </p>
      </div>
    </div>
  );

  return (
    <div className="print-root" aria-hidden="true" data-testid="print-sheet">
      <div className="as-measure" style={{ width: `${PAGE_W_MM - 6}mm` }}>
        <div ref={riggingRef}>{riggingTable}</div>
      </div>

      {plan.map((p, n) => (
        <section key={n} className={`as-page${p.kind === 'long' && p.cards.some((c) => c.overflow) ? ' as-page-overflow' : ''}`} data-testid="print-page">
          {p.kind === 'grid' ? (
            <div className="as-grid">
              {p.cards.map((c) => panel(c, n + 1))}
            </div>
          ) : (
            <div className="as-long">
              {p.cards.map((c) => panel(c, n + 1))}
            </div>
          )}
        </section>
      ))}

      {plotPages.map((p, i) => (
        <section key={`plot${i}`} className="as-page as-plot-page" data-testid="print-page">
          <PlotSvg page={p} palette={PRINT_PALETTE} rotated testId="print-plot" />
        </section>
      ))}

      {(
        <section className={`as-page${riggingFit.overflow ? ' as-page-overflow' : ''}`} data-testid="print-page">
          {watermark}
          <div className="as-full as-rigging-page">
            <div className="as-fit" style={{ width: `${PAGE_W_MM - 6}mm`, transform: riggingFit.scale < 1 ? `scale(${riggingFit.scale})` : undefined }}>
              {riggingTable}
            </div>
          </div>
          {pageFooter(total)}
        </section>
      )}
    </div>
  );
}
