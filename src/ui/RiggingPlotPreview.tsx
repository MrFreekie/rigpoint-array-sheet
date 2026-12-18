import { useId, useMemo, useRef, useState } from 'react';
import { localDateText, suggestedDxfName, suggestedPlotImageName } from '../files/file-name';
import { downloadBlob } from '../files/download';
import { canvasMeasurePt, estimateWidth } from '../print/array-image';
import { PlotSvg } from '../print/PlotSvg';
import { DXF_MIME, DXF_UNITS_NOTE, plotDxf } from '../print/plot-dxf';
import { plotContent } from '../print/plot-input';
import { layoutPlotPages, SCREEN_PALETTE } from '../print/plot-layout';
import { ORIGIN_MAX } from '../schema/array-file';
import type { Underlay } from '../engine/underlay';
import { effectiveOffset, fileTitle, plotShown, type Doc, type Job, type PlotShow } from './document';
import type { SheetModel } from './sheet-model';
import { VenueDialog, venueButtonLabel } from './VenueDialog';
import { CablePicksDialog, CustomPointsDialog, pointsButtonLabel } from './PointsDialogs';
import type { CablePick, CustomPoint } from '../engine/extra-points';
import { cableBridges, type CableBridge } from '../engine/cable-bridges';
import { CableBridgesDialog } from './CableBridgesDialog';

export const PLOT_DEVELOPMENT_NOTE = 'The rigging plot is under development and may include errors. Check it against the Soundvision report.';

const measure = () => (typeof document === 'undefined' ? estimateWidth : canvasMeasurePt());

/** The rigging plot as it will print, for the arrays on the plot, with the controls that belong to it under it. */
interface Props {
  doc: Doc;
  model: SheetModel;
  locked: boolean;
  onJob: (patch: Partial<Job>) => void;
  onPlotPrinted: (printed: boolean) => void;
  onPlotShow: (patch: Partial<PlotShow>) => void;
  onUnderlay: (underlay: Underlay | null) => void;
  onLayer: (name: string, hidden: boolean) => void;
  onCablePicks: (picks: CablePick[]) => void;
  onCustomPoints: (points: CustomPoint[]) => void;
  onCableBridges: (bridges: CableBridge[]) => void;
  /** Print the rigging plot and the rigging summary without the array cards (the print window also saves as PDF). Null when nothing can be printed. */
  onPrintPlot: (() => void) | null;
  onDownloadPlotPdf: (() => void) | null;
}

export function RiggingPlotPreview({ doc, model, locked, onJob, onPlotPrinted, onPlotShow, onUnderlay, onLayer, onCablePicks, onCustomPoints, onCableBridges, onPrintPlot, onDownloadPlotPdf }: Props) {
  const framesRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const badDefault = effectiveOffset({ ...doc, offsets: {} }, 0).value === null;
  const [error, setError] = useState<string | null>(null);
  // Whether the DXF carries the venue. A choice for this download, not saved.
  const [venueInDxf, setVenueInDxf] = useState(false);
  const [venueOpen, setVenueOpen] = useState(false);
  const [open, setOpen] = useState<'cable' | 'custom' | 'bridge' | null>(null);
  const content = useMemo(() => plotContent(doc, model), [doc, model]);
  const pages = useMemo(() => (content ? layoutPlotPages({ ...content, footer: () => '' }, measure()) : []), [content]);
  const placed = content?.extras ?? [];
  // From the bridges alone, so they list and number even when no array is on the plot. The button counts them as the plot and the table do, a mirror twin included.
  const bridgePlots = useMemo(() => cableBridges(doc.cableBridges, doc.job.prefixCb), [doc.cableBridges, doc.job.prefixCb]);
  const otherLabels = useMemo(() => [...(content?.points ?? []).map((p) => p.label), ...(content?.extras ?? []).map((p) => p.label)], [content]);

  async function onSaveImage() {
    setError(null);
    try {
      const svgs = Array.from(framesRef.current?.querySelectorAll<SVGSVGElement>('svg') ?? []);
      const { plotImageBlob } = await import('../print/plot-image');
      downloadBlob(suggestedPlotImageName(fileTitle(doc), doc.revision, localDateText()), await plotImageBlob(svgs));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The rigging plot image could not be made.');
    }
  }

  function onDownloadDxf() {
    setError(null);
    try {
      const content = plotContent(doc, model);
      const text = content ? plotDxf({ ...content, footer: () => '' }, measure(), { venue: venueInDxf }) : null;
      if (text === null) return;
      downloadBlob(suggestedDxfName(fileTitle(doc), doc.revision, localDateText()), new Blob([text], { type: DXF_MIME }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The DXF could not be made.');
    }
  }

  return (
    <section className="panel" aria-labelledby="plot-heading" data-testid="plot-preview">
      <h2 id="plot-heading">Rigging plot</h2>
      <p className="muted">{PLOT_DEVELOPMENT_NOTE}</p>
      {pages.length === 0 ? (
        <p className="muted">
          {model.hasPlot
            ? 'No array on the plot has a position, a size and an azimuth in the report, so there is nothing to draw.'
            : 'No array is on the plot. Tick Include on rigging plot on an array card to put it here.'}
        </p>
      ) : (
        <div ref={framesRef}>
          {pages.map((p, i) => (
            // White space around the page on screen only. The plot stays on white in both themes, as it prints.
            <div key={i} className="plot-frame">
              <PlotSvg page={p} palette={SCREEN_PALETTE} testId="plot-svg" label={i === 0 ? 'Rigging plot' : 'Rigging plot, table continued'} />
            </div>
          ))}
        </div>
      )}
      <div className="plot-controls" data-testid="plot-controls">
        <label className="field">
          <span>Origin (P0)</span>
          <input
            type="text"
            value={doc.job.origin}
            disabled={locked}
            maxLength={ORIGIN_MAX}
            onChange={(e) => onJob({ origin: e.target.value })}
            placeholder="e.g. DSE, Iron Line, Arena Centre"
            autoComplete="off"
          />
          <span className="field-hint">Where the Soundvision origin is. Printed on the rigging plot.</span>
        </label>
        <label className="field">
          <span>Ground offset for every array (m)</span>
          <input
            type="text"
            inputMode="decimal"
            value={doc.job.defaultOffset}
            disabled={locked}
            onChange={(e) => onJob({ defaultOffset: e.target.value })}
            aria-invalid={badDefault}
            aria-describedby={hintId}
            placeholder="0"
            autoComplete="off"
          />
          <span id={hintId} className={badDefault ? 'field-error' : 'field-hint'}>
            {badDefault ? 'Enter a number of metres, such as 0.3.' : 'Taken off the report heights. Each array can have its own.'}
          </span>
        </label>
        <div className="plot-venue">
          <button type="button" className="button" data-testid="venue-button" onClick={() => setVenueOpen(true)}>
            {venueButtonLabel(doc.underlay)}
          </button>
          <button type="button" className="button" data-testid="cable-picks-button" onClick={() => setOpen('cable')}>
            {pointsButtonLabel('Auto cable picks', doc.cablePicks.length + doc.cablePicks.filter((p) => p.mirror).length)}
          </button>
          <button type="button" className="button" data-testid="custom-points-button" onClick={() => setOpen('custom')}>
            {pointsButtonLabel('Custom points', doc.customPoints.length)}
          </button>
          <button type="button" className="button" data-testid="cable-bridges-button" onClick={() => setOpen('bridge')}>
            {pointsButtonLabel('Cable bridges', bridgePlots.length)}
          </button>
        </div>
        <label className="check-field">
          <input type="checkbox" checked={plotShown(doc).position} onChange={(e) => onPlotShow({ position: e.target.checked })} />
          <span>Show position</span>
        </label>
        <label className="check-field">
          <input type="checkbox" checked={plotShown(doc).outlines} onChange={(e) => onPlotShow({ outlines: e.target.checked })} />
          <span>Show outlines</span>
        </label>
        <label className="check-field">
          <input type="checkbox" checked={model.printsPlot} disabled={!model.hasPlot} onChange={(e) => onPlotPrinted(e.target.checked)} />
          <span>Print rigging plot</span>
        </label>
        {pages.length > 0 ? (
          <div className="plot-download">
            <button type="button" className="button" data-testid="plot-image-button" onClick={() => void onSaveImage()}>
              Save image
            </button>{' '}
            <button type="button" className="button" onClick={onDownloadDxf}>
              Download DXF
            </button>{' '}
            <span className="muted">{DXF_UNITS_NOTE}</span>
            {doc.underlay ? (
              <label className="check-field">
                <input type="checkbox" checked={venueInDxf} onChange={(e) => setVenueInDxf(e.target.checked)} />
                <span>Include venue in the DXF</span>
              </label>
            ) : null}
          </div>
        ) : null}
        <div className="plot-download">
          <button
            type="button"
            className="button"
            data-testid="print-plot-button"
            disabled={onPrintPlot === null}
            onClick={() => onPrintPlot?.()}
            title={onPrintPlot === null ? 'Fix the problems with the report or the ground offsets first' : 'Print the rigging plot and the rigging summary without the array cards'}
          >
            Print rigging plot and summary
          </button>
          <button
            type="button"
            className="button"
            data-testid="download-plot-pdf-button"
            disabled={onDownloadPlotPdf === null}
            onClick={() => onDownloadPlotPdf?.()}
            title={onDownloadPlotPdf === null ? 'Fix the problems with the report or the ground offsets first' : 'Download the rigging plot and the rigging summary as a PDF, without the array cards'}
          >
            Download rigging plot PDF
          </button>
        </div>
        {error ? <p role="alert">{error}</p> : null}
      </div>
      {open === 'cable' ? (
        <CablePicksDialog picks={doc.cablePicks} points={content?.points ?? []} placed={placed} prefix={doc.job.prefixCp} symbolValues={doc.symbolValues} locked={locked} onChange={onCablePicks} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'custom' ? (
        <CustomPointsDialog points={doc.customPoints} placed={placed} otherLabels={[...(content?.points ?? []).map((p) => p.label), ...bridgePlots.flatMap((b) => b.pickups.map((p) => p.label))]} symbolValues={doc.symbolValues} locked={locked} onChange={onCustomPoints} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'bridge' ? (
        <CableBridgesDialog bridges={doc.cableBridges} placed={bridgePlots} symbolValues={doc.symbolValues} otherLabels={otherLabels} locked={locked} onChange={onCableBridges} onClose={() => setOpen(null)} />
      ) : null}
      {venueOpen ? <VenueDialog underlay={doc.underlay} locked={locked} onUnderlay={onUnderlay} onLayer={onLayer} onClose={() => setVenueOpen(false)} /> : null}
    </section>
  );
}
