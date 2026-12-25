import { useMemo, useState } from 'react';
import { nameDate, suggestedDxfName, suggestedPlotImageName } from '../files/file-name';
import { downloadBlob } from '../files/download';
import { canvasMeasurePt, estimateWidth } from '../print/array-image';
import { PlotSvg } from '../print/PlotSvg';
import { DXF_MIME, DXF_UNITS_NOTE, plotDxf } from '../print/plot-dxf';
import { plotContent } from '../print/plot-input';
import { pageFooterText } from '../print/footer';
import { layoutPlotPages, SCREEN_PALETTE } from '../print/plot-layout';
import { ORIGIN_MAX } from '../schema/array-file';
import type { Underlay } from '../engine/underlay';
import { fileTitle, plotShown, type Doc, type Job, type PlotShow } from './document';
import type { SheetModel } from './sheet-model';
import { VenueDialog, venueButtonLabel } from './VenueDialog';
import { XAxisDialog, xAxisButtonLabel, xAxisNote } from './XAxisDialog';
import { CablePicksDialog, CustomPointsDialog, pointsButtonLabel } from './PointsDialogs';
import type { CablePick, CustomPoint } from '../engine/extra-points';
import { cableBridges, type CableBridge } from '../engine/cable-bridges';
import { CableBridgesDialog } from './CableBridgesDialog';
import { xAxisOf } from '../engine/x-axis';

export const PLOT_DEVELOPMENT_NOTE = 'The rigging plot is under development and may include errors. Check it against the Soundvision report.';

const measure = () => (typeof document === 'undefined' ? estimateWidth : canvasMeasurePt());

/** What the plot's downloads need of the app: the export footer, how many items need checking, and the question asked before an Issued sheet from an unsaved file leaves. */
export interface PlotExport {
  footer: () => string;
  checks: number;
  /** Asks, naming what is being made, and says whether to go on. */
  confirm: (what: string) => boolean;
}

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
  plotExport: PlotExport;
  /** Print the rigging plot and the rigging summary without the array cards (the print window also saves as PDF). Null when nothing can be printed. */
  onPrintPlot: (() => void) | null;
  onDownloadPlotPdf: (() => void) | null;
}

export function RiggingPlotPreview({ doc, model, locked, onJob, onPlotPrinted, onPlotShow, onUnderlay, onLayer, onCablePicks, onCustomPoints, onCableBridges, plotExport, onPrintPlot, onDownloadPlotPdf }: Props) {
  const [error, setError] = useState<string | null>(null);
  // Whether the DXF carries the venue. A choice for this download, not saved.
  const [venueInDxf, setVenueInDxf] = useState(false);
  const [venueOpen, setVenueOpen] = useState(false);
  const [open, setOpen] = useState<'cable' | 'custom' | 'bridge' | 'xaxis' | null>(null);
  const content = useMemo(() => plotContent(doc, model), [doc, model]);
  const pages = useMemo(() => (content ? layoutPlotPages({ ...content, footer: () => '' }, measure()) : []), [content]);
  const placed = content?.extras ?? [];
  // From the bridges alone, so they list and number even when no array is on the plot. The button counts them as the plot and the table do, a mirror twin included.
  const bridgePlots = useMemo(() => cableBridges(doc.cableBridges, doc.job.prefixCb), [doc.cableBridges, doc.job.prefixCb]);
  const otherLabels = useMemo(() => [...(content?.points ?? []).map((p) => p.label), ...(content?.extras ?? []).map((p) => p.label)], [content]);

  async function onSaveImage() {
    if (!plotExport.confirm('the image')) return;
    setError(null);
    try {
      // Laid out again for the download, with the export footer on each page, as the PDF is.
      const content = plotContent(doc, model);
      const footer = plotExport.footer();
      const laid = content ? layoutPlotPages({ ...content, footer: (i) => pageFooterText(footer, plotExport.checks, i + 1, pages.length) }, measure()) : [];
      const { plotImageBlob } = await import('../print/plot-image');
      downloadBlob(suggestedPlotImageName(fileTitle(doc), doc.revision, nameDate(doc.revisionDate)), await plotImageBlob(laid));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The rigging plot image could not be made.');
    }
  }

  function onDownloadDxf() {
    if (!plotExport.confirm('the DXF')) return;
    setError(null);
    try {
      const content = plotContent(doc, model);
      const text = content ? plotDxf({ ...content, footer: () => '' }, measure(), { venue: venueInDxf }) : null;
      if (text === null) return;
      downloadBlob(suggestedDxfName(fileTitle(doc), doc.revision, nameDate(doc.revisionDate)), new Blob([text], { type: DXF_MIME }));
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
        <div>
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
          <span>Soundvision Origin (P0)</span>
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
          <span>Soundvision Z zero</span>
          <input
            type="text"
            value={doc.job.zAxisZero}
            disabled={locked}
            onChange={(e) => onJob({ zAxisZero: e.target.value })}
            placeholder="e.g. Arena floor"
            autoComplete="off"
          />
          <span className="field-hint">What the Soundvision height zero is. Printed on the cards and the rigging summary.</span>
        </label>
        <div className="plot-venue">
          <button type="button" className="button" data-testid="venue-button" onClick={() => setVenueOpen(true)}>
            {venueButtonLabel(doc.underlay)}
          </button>
          <button type="button" className="button" data-testid="x-axis-button" onClick={() => setOpen('xaxis')}>
            {xAxisButtonLabel(doc.job)}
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
        {xAxisNote(doc.job) ? (
          <p className="field-error" role="status" data-testid="x-axis-note">
            {xAxisNote(doc.job)}
          </p>
        ) : null}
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
            title={onPrintPlot === null ? 'Fix the problems with the report or the build level offsets first' : 'Print the rigging plot and the rigging summary without the array cards'}
          >
            Print rigging plot and summary
          </button>
          <button
            type="button"
            className="button"
            data-testid="download-plot-pdf-button"
            disabled={onDownloadPlotPdf === null}
            onClick={() => onDownloadPlotPdf?.()}
            title={onDownloadPlotPdf === null ? 'Fix the problems with the report or the build level offsets first' : 'Download the rigging plot and the rigging summary as a PDF, without the array cards'}
          >
            Download rigging plot PDF
          </button>
        </div>
        {error ? <p role="alert">{error}</p> : null}
      </div>
      {open === 'cable' ? (
        <CablePicksDialog picks={doc.cablePicks} points={content?.points ?? []} placed={placed} prefix={doc.job.prefixCp} xAxis={xAxisOf(doc.job)} symbolValues={doc.symbolValues} locked={locked} onChange={onCablePicks} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'custom' ? (
        <CustomPointsDialog xAxis={xAxisOf(doc.job)} points={doc.customPoints} placed={placed} otherLabels={[...(content?.points ?? []).map((p) => p.label), ...bridgePlots.flatMap((b) => b.pickups.map((p) => p.label))]} symbolValues={doc.symbolValues} locked={locked} onChange={onCustomPoints} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'bridge' ? (
        <CableBridgesDialog xAxis={xAxisOf(doc.job)} bridges={doc.cableBridges} placed={bridgePlots} symbolValues={doc.symbolValues} otherLabels={otherLabels} locked={locked} onChange={onCableBridges} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'xaxis' ? <XAxisDialog job={doc.job} locked={locked} onJob={onJob} onClose={() => setOpen(null)} /> : null}
      {venueOpen ? <VenueDialog underlay={doc.underlay} locked={locked} onUnderlay={onUnderlay} onLayer={onLayer} onClose={() => setVenueOpen(false)} /> : null}
    </section>
  );
}
