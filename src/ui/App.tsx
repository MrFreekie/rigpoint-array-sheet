import { copyToMirror, mirrorChange } from '../files/mirror-copy';
import { useEffect, useMemo, useRef, useState, type DragEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { PatchField } from '../engine/patch';
import type { Marker, PickupSide } from '../engine/markers';
import { riggingFixations, riggingRows, riggingWeights } from '../engine/sheet';
import type { ParseResult, Problem } from '../engine/types';
import { blankedNote, blankedOnSave, openFileText, saveProblem, serialiseDoc } from '../files/array-file-io';
import { isShowDate } from '../files/show-date';
import { browserStore, readAutosave, writeAutosave, type Restorable } from '../files/autosave';
import { editKey, isDirty, isLocked, keepsHandle, markSaved, sameDocument, statusLocks } from '../files/doc';
import { downloadBlob } from '../files/download';
import { canShareFiles, shareFile } from '../files/share';
import { localDateText, nameDate, suggestedFileName, suggestedImageName, suggestedPdfName, suggestedPlotPdfName, suggestedTuningName } from '../files/file-name';
import { ensurePermission, fsAccessSupported, pickFileToOpen } from '../files/fs-access';
import { idbStore } from '../files/kv';
import { onLaunchFile } from '../files/launch';
import { MAX_FILE_BYTES } from '../files/limits';
import { addRecent, listRecent, removeRecent, sameHandle, type RecentFile } from '../files/recent';
import { approvalOf, issuedGaps, issuedGapsText } from '../files/approval';
import { nextRevision } from '../files/revision';
import { saveText } from '../files/save-flow';
import { takeSharedFile } from '../files/share-target';
import { cardImageBlob } from '../print/array-image';
import { cardContent, cardContext, systemCartsLine, type CardContent } from '../print/card-content';
import { motorCards } from '../print/motor-card';
import { MotorCard } from './MotorCard';
import { printFooter } from '../print/footer';
import { showName } from '../print/panel-header';
import { PrintSheet, type PrintOverflow } from '../print/PrintSheet';
import { ArrayCard } from './ArrayCard';
import { CompareDialog } from './CompareDialog';
import { FOCUS_RETURN } from './Dialog';
import type { CartSize } from '../engine/carts';
import type { Shape } from '../engine/markers';
import type { Underlay } from '../engine/underlay';
import { fileTitle, issuedUnsaved, newDoc, showTitle, STATUS_LABELS, updatedDoc, visibleProblems, markerOf, withCartBreak, withCartReset, withCartSizes, withDeleted, settleDocWeights, withDepth, depthOf, withExtra, withPatch, withLayerHidden, withMarker, withNote, plotShown, withOnPlot, withPlotPrinted, withPlotShow, withPrinted, withSymbolValue, withSymbolValuesReset, withTitle, withUnderlay, withIssuedDate, withRevision, withCablePicks, withCableBridges, withCustomPoints, withOffset, displayName, type Doc, type Job, type PlotShow, type Status } from './document';
import { JobForm, REVISION_INPUT_ID } from './JobForm';
import { NotesPanel } from './NotesPanel';
import { reportFromFile } from './load-report';
import { ProblemsPanel, ReadOkChip } from './ProblemsPanel';
import { extraPointsOf, pointLabelOf, pointRowsOf } from '../print/plot-input';
import { originShift, shiftRows, xAxisOf } from '../engine/x-axis';
import { bridgeTable, bridgeWeightTable, cableBridges, type CableBridge } from '../engine/cable-bridges';
import type { CablePick, CustomPoint } from '../engine/extra-points';
import { motorOf, withMotor } from '../files/motor';
import type { MotorField, MotorRef } from '../engine/motor-patch';
import { offeredRenames, updateChanges, updatedFrom, type RenamePair } from './update-changes';
import { RecentFilesDialog } from './RecentFilesDialog';
import { RiggingPlotPreview, type PlotExport } from './RiggingPlotPreview';
import { RiggingSummary } from './RiggingSummary';
import { SettingsDialog } from './SettingsDialog';
import { TuningDialog } from './TuningDialog';
import { extraFromFor, extraKgFor, extrasShown, ratingOfFor, sheetModel, type SheetEntry, type SheetModel } from './sheet-model';
import { ThemeButton } from './ThemeButton';
import { UpdatePrompt } from './UpdatePrompt';

const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
const isJson = (file: File) => file.type === 'application/json' || /\.json$/i.test(file.name);

/** The footer of the print view, stamped when it was opened. The pocket cards say only when they were printed. */
const printedFooter = (d: Doc, dirty: boolean, printedAt: Date, cardFooter: boolean): string =>
  printFooter({
    appVersion: __APP_VERSION__,
    soundvisionVersion: d.result.report.document.version,
    fileName: d.fileName,
    defaultName: suggestedFileName(fileTitle(d), d.revision, nameDate(d.revisionDate)),
    dirty,
    printedAt,
    cardFooter,
  });

interface PendingCompare {
  fresh: ParseResult;
  sourceName: string;
  /** The arrays that went and the arrays that came with the same enclosures, which the person may say are the same array renamed. */
  offered: RenamePair[];
  /** Positions in the saved report of the offered pairs the person chose to treat as one. None to begin with. */
  chosen: number[];
}

export function App() {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [restore, setRestore] = useState<Restorable | null>(null);
  // The browser would not keep the safety copy, so the person is told to save to a file.
  const [autosaveFailed, setAutosaveFailed] = useState<string | null>(null);
  const [compare, setCompare] = useState<PendingCompare | null>(null);
  // The pairs the person chose to treat as one array, and the list of differences that follows from the choice.
  const chosenRenames = useMemo(() => (compare ? compare.offered.filter((p) => compare.chosen.includes(p.from)) : []), [compare]);
  const compareChanges = useMemo(() => (doc && compare ? updateChanges(doc, compare.fresh, compare.sourceName, chosenRenames) : []), [doc, compare, chosenRenames]);
  const [showMirrors, setShowMirrors] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [printedAt, setPrintedAt] = useState(() => new Date());
  const [printOverflow, setPrintOverflow] = useState<PrintOverflow>({ arrays: false, summary: false });
  const [handle, setHandle] = useState<FileSystemFileHandle | null>(null);
  const [recent, setRecent] = useState<RecentFile[]>([]);
  const [recentOpen, setRecentOpen] = useState(false);
  /** Positions in the report of the arrays deleted this session, latest last. Never saved: only Undo reads it. */
  const [undoStack, setUndoStack] = useState<number[]>([]);
  const undoButton = useRef<HTMLButtonElement>(null);
  const undoDepth = useRef(0);
  const fsAccess = useMemo(fsAccessSupported, []);
  const openInput = useRef<HTMLInputElement>(null);
  const canShare = useMemo(canShareFiles, []);
  // A file made for sharing that the browser would not send without another tap, and the sheet it was made from.
  const [waiting, setWaiting] = useState<{ file: File; from: Doc | null } | null>(null);
  const docRef = useRef<Doc | null>(null);
  const openRef = useRef<(file: File, handle: FileSystemFileHandle | null, arrived?: 'shared' | 'launched') => void>(() => undefined);
  const updateInput = useRef<HTMLInputElement>(null);

  const dirty = doc !== null && isDirty(doc);
  const locked = doc !== null && isLocked(doc);
  // Set while the rigging plot and the rigging summary print without the array cards. Not saved in the file.
  const [cardsOff, setCardsOff] = useState(false);
  // The header menu on a narrow screen: Open and Save stay in view, the rest wait behind a Menu button.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  /** Closes the menu and, when the Menu button is on screen, puts focus back on it, so a button of the menu that is now hidden is not left holding it. */
  const closeMenu = () => {
    setMenuOpen(false);
    const toggle = menuToggle.current;
    if (toggle && toggle.getClientRects().length > 0) toggle.focus();
  };
  // Escape, or a tap outside the header, closes the open menu wherever the focus is, not only inside the header. The tap is heard when
  // it is complete: closing as the finger goes down shrinks the header and moves the button being tapped out from under it.
  useEffect(() => {
    if (!menuOpen) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    const outside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && !target.closest('.header-actions, .header-menu-toggle')) setMenuOpen(false);
    };
    document.addEventListener('keydown', escape);
    document.addEventListener('click', outside);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('click', outside);
    };
  }, [menuOpen]);
  // Out of date as soon as the sheet changes.
  const toShare = waiting && waiting.from === doc ? waiting.file : null;
  const model = useMemo(() => (doc ? sheetModel(doc, showMirrors, cardsOff) : null), [doc, showMirrors, cardsOff]);
  const motorImages = doc && model ? motorCards(doc, model, model.printedSources) : [];
  const printCount = model ? model.entries.filter((e) => e.print).length : 0;
  const printable = doc !== null && doc.result.ok && model !== null && !model.badOffsets && printCount > 0;
  const problems = useMemo(() => (doc ? visibleProblems(doc) : []), [doc]);
  const checks = problems.filter((p) => p.level === 'check').length;

  // After a delete, put the focus on Undo, so the next key press can take it back.
  useEffect(() => {
    if (undoStack.length > undoDepth.current) undoButton.current?.focus();
    undoDepth.current = undoStack.length;
  }, [undoStack]);

  // Offer back a copy kept from an earlier visit that ended with unsaved changes.
  useEffect(() => {
    void readAutosave(browserStore).then((r) => {
      if (!r) return;
      if ('unreadable' in r) setNotice(`A copy of unsaved changes kept in this browser could not be opened, so it was not offered. ${r.unreadable} It stays there until you make a change or save.`);
      else setRestore(r);
    });
  }, []);

  // Recent files, when the browser can keep file handles.
  useEffect(() => {
    if (fsAccess) void listRecent(idbStore).then(setRecent);
  }, [fsAccess]);

  // A file double-clicked in the installed app (Chrome and Edge), or shared from Android.
  useEffect(() => {
    onLaunchFile((h) => void h.getFile().then((f) => openRef.current(f, h, 'launched')));
    void takeSharedFile().then((shared) => {
      if (!shared) return;
      if ('error' in shared) setError(shared.error);
      else openRef.current(shared.file, null, 'shared');
    });
  }, []);

  // Keep a copy in this browser while there are unsaved changes (a safety net, not a save).
  useEffect(() => {
    if (!doc || restore || !isDirty(doc)) return;
    const timer = setTimeout(() => void writeAutosave(browserStore, doc, __APP_VERSION__).then(setAutosaveFailed), 800);
    return () => clearTimeout(timer);
  }, [doc, restore]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Stamp the time on the sheet just before it prints, however printing was started (button or Ctrl+P).
  useEffect(() => {
    const stamp = () => flushSync(() => setPrintedAt(new Date()));
    window.addEventListener('beforeprint', stamp);
    return () => window.removeEventListener('beforeprint', stamp);
  }, []);

  /** Open the share sheet for a file, and say what happened if it did not go. */
  async function share(file: File) {
    setWaiting(null);
    setNotice(null);
    const outcome = await shareFile(file);
    if (outcome === 'blocked') setWaiting({ file, from: doc });
    if (outcome === 'failed') {
      downloadBlob(file.name, file);
      setNotice(`${file.name} could not be shared, so it was saved instead.`);
    }
  }

  /** The footer of a file made for download or sharing, stamped now. The pocket cards and card images say only when they were exported. */
  const exportFooter = (cardFooter = false) =>
    printFooter({
      appVersion: __APP_VERSION__,
      soundvisionVersion: doc?.result.report.document.version ?? null,
      fileName: doc?.fileName ?? null,
      defaultName: doc ? suggestedFileName(fileTitle(doc), doc.revision, nameDate(doc.revisionDate)) : '',
      dirty,
      printedAt: new Date(),
      verb: 'Exported',
      cardFooter,
    });

  /**
   * True when `what` may leave the app. An Issued sheet from a file that is not saved as it stands asks first, so the paper or the
   * image matches a file that can be opened again. A Draft goes out as it is. Ctrl+P cannot be asked: the footers of the plot and the rigging summary say (not saved).
   */
  function confirmIssued(what: string): boolean {
    if (!doc || !issuedUnsaved(doc)) return true;
    return window.confirm(`This sheet is ${STATUS_LABELS[doc.status]}, but the file is not saved as it stands. Save it first, so that ${what} matches a saved file. Press OK to carry on without saving, or Cancel to go back and save.`);
  }

  /** The image of each array's card, then of any motor patch cards given. */
  const imagesOf = (entries: readonly SheetEntry[], motor: readonly CardContent[] = []) => {
    if (!doc) return [];
    const ctx = cardContext(doc, showName(doc));
    return [...entries.map((e) => ({ name: e.column.name, content: cardContent(e, ctx) })), ...motor.map((content) => ({ name: content.title, content }))];
  };

  async function saveImages(entries: readonly { name: string; content: CardContent }[], send = false) {
    if (!doc || entries.length === 0) return;
    if (!confirmIssued(entries.length === 1 ? 'the image' : 'the images')) return;
    setBusy(true);
    setError(null);
    try {
      const footer = exportFooter(true);
      for (const entry of entries) {
        const blob = await cardImageBlob(entry.content, { footer, draft: doc.status === 'draft', logo: doc.job.logo });
        const name = suggestedImageName(showTitle(doc), entry.name, doc.revision, nameDate(doc.revisionDate));
        // Share sends one card at a time.
        if (send) return await share(new File([blob], name, { type: 'image/png' }));
        downloadBlob(name, blob);
        if (entries.length > 1) await new Promise((r) => setTimeout(r, 250));
      }
      setNotice(
        entries.length === 1
          ? `Downloaded ${entries[0]?.name} as an image.`
          : `Downloaded ${entries.length} images. Your browser may ask whether to allow several downloads.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The images could not be made.');
    } finally {
      setBusy(false);
    }
  }

  /** The PDF in one click: made on this device and downloaded, with no print window. */
  async function onDownloadPdf(plotOnly = false, send = false) {
    if (!doc || !model) return;
    if (plotOnly ? !doc.result.ok : !printable) return;
    // The plot and the summary alone: the cards are left out of the model, as in the print window.
    if (!confirmIssued('the PDF')) return;
    const pdfModel = plotOnly ? sheetModel(doc, showMirrors, true) : model;
    setBusy(true);
    setError(null);
    try {
      const { renderPdf } = await import('../print/pdf-export');
      const bytes = await renderPdf({
        doc,
        model: pdfModel,
        checks,
        footer: exportFooter(),
        cardFooter: exportFooter(true),
      });
      const name = (plotOnly ? suggestedPlotPdfName : suggestedPdfName)(fileTitle(doc), doc.revision, nameDate(doc.revisionDate));
      if (send) {
        await share(new File([bytes as BlobPart], name, { type: 'application/pdf' }));
      } else {
        downloadBlob(name, new Blob([bytes as BlobPart], { type: 'application/pdf' }));
        setNotice(`Downloaded ${name}.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The PDF could not be made.');
    } finally {
      setBusy(false);
    }
  }

  /** The tuning sheet, on its own: a PDF or an image of the table in the Tuning dialog. The main PDF and the cards never hold it. */
  async function saveTuning(kind: 'pdf' | 'png') {
    if (!doc) return;
    if (!confirmIssued('the tuning sheet')) return;
    setBusy(true);
    setError(null);
    try {
      const footer = exportFooter();
      const name = suggestedTuningName(fileTitle(doc), doc.revision, kind, nameDate(doc.revisionDate));
      if (kind === 'pdf') {
        const { renderTuningPdf } = await import('../print/tuning-pdf');
        const bytes = await renderTuningPdf({ doc, footer, checks });
        downloadBlob(name, new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      } else {
        const { tuningImageBlob } = await import('../print/tuning-image');
        downloadBlob(name, await tuningImageBlob(doc, footer));
      }
      setNotice(`Downloaded ${name}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : kind === 'pdf' ? 'The tuning sheet PDF could not be made.' : 'The tuning sheet image could not be made.');
    } finally {
      setBusy(false);
    }
  }

  function onPrint() {
    if (!confirmIssued('the printout')) return;
    flushSync(() => setPrintedAt(new Date()));
    window.print();
  }

  /** The rigging plot and the rigging summary alone: the cards are left out while the print window is open. */
  function onPrintPlot() {
    if (!confirmIssued('the printout')) return;
    flushSync(() => {
      setCardsOff(true);
      setPrintedAt(new Date());
    });
    const done = () => setCardsOff(false);
    window.addEventListener('afterprint', done, { once: true });
    window.print();
  }

  function confirmDiscard(what: string): boolean {
    return !dirty || window.confirm(`The report you have open has unsaved changes. ${what}`);
  }

  async function openFile(file: File | undefined, fileHandle: FileSystemFileHandle | null = null, arrived: 'shared' | 'launched' | null = null) {
    if (!file) return;
    if (!isPdf(file) && !isJson(file)) {
      setError('That is not a PDF or a RigPoint Array Sheet file. Choose a Soundvision report, or a file you saved from this app.');
      return;
    }
    if (arrived) {
      // A file that arrives by itself, from a share or a double-click, never replaces unsaved work or the kept copy unasked.
      const found = restore ?? (await readAutosave(browserStore));
      const kept = found && !('unreadable' in found) ? found : null;
      if (kept || dirty) {
        // eslint-disable-next-line no-control-regex
        const name = file.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
        const lead = arrived === 'shared' ? 'A file was shared' : 'A file was sent to this app';
        const what = kept && !dirty ? ' The unsaved changes kept in this browser are offered back first if you say no.' : ' Your unsaved changes will be replaced.';
        if (!window.confirm(`${lead}: ${name}. Open it?${what}`)) {
          if (kept) setRestore(kept);
          return;
        }
      }
    } else if (!confirmDiscard('Open the other file anyway?')) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (isJson(file)) {
        if (file.size > MAX_FILE_BYTES) throw new Error(`That file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB, which is too big for a RigPoint Array Sheet file.`);
        const opened = openFileText(await file.text(), file.name);
        setDoc(opened.doc);
        setNotice(opened.warning);
        setHandle(fileHandle);
        if (fileHandle) void remember(fileHandle);
      } else {
        const next = newDoc(await reportFromFile(file), file.name);
        // A report the file could not hold, a long list of problems for one, is refused here, not when the person comes to save.
        const problem = saveProblem(next, __APP_VERSION__);
        if (problem) throw new Error(`This report was read, but it is too large or odd to be saved as a RigPoint Array Sheet file, so it was not opened. ${problem}`);
        setDoc(next);
        setHandle(null);
      }
      setCompare(null);
      setUndoStack([]);
      // The opened file replaces whatever the kept copy was for, and the offer must not block autosave.
      setRestore(null);
      void browserStore.clear();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That file could not be read.');
    } finally {
      setBusy(false);
    }
  }

  function remember(h: FileSystemFileHandle) {
    return addRecent(idbStore, h, sameHandle).then(setRecent);
  }

  docRef.current = doc;
  openRef.current = (file, h, arrived) => void openFile(file, h, arrived ?? null);

  /** Open: the browser's own picker where it has one (so Save can write back), a file input elsewhere. */
  async function chooseFile() {
    if (!fsAccess) {
      openInput.current?.click();
      return;
    }
    try {
      const h = await pickFileToOpen();
      if (h) await openFile(await h.getFile(), h);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That file could not be opened.');
    }
  }

  /** Save writes back to the file it came from; Save As (asNew) always asks where. Without the browser feature it downloads. */
  async function onSave(asNew: boolean) {
    if (!doc || locked) return;
    setError(null);
    // Saving it would leave a file with a date that no copy of the app can use.
    if (doc.job.showDate !== '' && !isShowDate(doc.job.showDate)) {
      setNotice(null);
      setError('Show date is not a real date. Correct it or clear it under Show details, then save. Nothing was saved.');
      return;
    }
    // An Issued sheet with no revision or no approver is allowed, but the person is told once, here where the file locks, what the sheet will print.
    const gaps = issuedGapsText(issuedGaps(doc));
    if (gaps && !window.confirm(`This Issued file will be read-only once saved. ${gaps} Press OK to save it anyway, or Cancel to go back and fill the gap.`)) return;
    // An Issued sheet with no revision date gets today's on its first save, and keeps it.
    const snapshot = withIssuedDate(doc, localDateText());
    if (snapshot !== doc) setDoc(snapshot);
    const suggested = suggestedFileName(fileTitle(snapshot), snapshot.revision, nameDate(snapshot.revisionDate));
    try {
      const outcome = await saveText({ text: serialiseDoc(snapshot, __APP_VERSION__), suggestedName: suggested, handle, asNew });
      if (outcome.kind === 'cancelled') return;
      const blanked = blankedNote(blankedOnSave(snapshot));
      if (outcome.kind === 'denied') {
        setError(`The browser did not allow the app to write to ${outcome.name}. Nothing was saved. Try Save As.`);
        return;
      }
      const cur = docRef.current;
      if (!cur || !sameDocument(cur, snapshot)) {
        // Another file was opened while this one was being written: leave the new document alone.
        if (outcome.kind === 'handle') void remember(outcome.handle);
        setNotice(`Saved ${outcome.kind === 'handle' ? 'to' : 'as'} ${outcome.name}.${blanked}`);
        return;
      }
      const key = editKey(snapshot);
      // Anything typed while a picker was open stays unsaved: only what was written counts as saved.
      // A file written as Issued locks the document if its status still says so.
      const lockNow = statusLocks(snapshot.status) && statusLocks(cur.status);
      setDoc((c) => (c ? markSaved(c, snapshot, outcome.name, key) : c));
      void browserStore.clear();
      if (outcome.kind === 'handle') {
        void remember(outcome.handle);
        setHandle(keepsHandle(cur, snapshot) ? outcome.handle : null);
      } else {
        setHandle(null);
      }
      setNotice(
        lockNow
          ? `Saved ${outcome.kind === 'handle' ? 'to' : 'as'} ${outcome.name}. It is ${STATUS_LABELS[snapshot.status].toLowerCase()}, so it is now read-only.${blanked}`
          : outcome.kind === 'handle'
            ? `Saved to ${outcome.name}.${blanked}`
            : `Saved as ${outcome.name}. Your browser puts it in its downloads folder unless it asks where.${blanked}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be saved.');
    }
  }

  async function openRecent(file: RecentFile) {
    try {
      if (!(await ensurePermission(file.handle, 'read'))) {
        setError('The browser did not allow the app to read that file.');
        return;
      }
      const f = await file.handle.getFile();
      setRecentOpen(false);
      await openFile(f, file.handle);
    } catch {
      setError(`${file.name} could not be found any more. It may have been moved or deleted.`);
      setRecent(await removeRecent(idbStore, file.handle, sameHandle));
    }
  }

  function onStatus(status: Status) {
    if (!doc) return;
    if (statusLocks(status) && !window.confirm('Issued files are read-only once saved. To change one later you will need to create a new revision. Continue?')) return;
    setDoc({ ...doc, status });
  }

  function createRevision() {
    if (!doc) return;
    const stepped = nextRevision(doc.revision);
    const revision = stepped ?? doc.revision;
    // The approval belongs to the revision it was typed for, so the new draft starts without one. The date is today's.
    setDoc({ ...doc, status: 'draft', revision, revisionDate: localDateText(), replaced: false, approvedBy: '', approvedOn: '', fileName: null, savedKey: null, locked: false, noPrint: doc.printOverride ?? doc.noPrint, printOverride: null, noPlot: doc.plotOverride ?? doc.noPlot, plotOverride: null, plotPrintOff: doc.plotPrintOverride ?? doc.plotPrintOff, plotPrintOverride: null, plotShow: plotShown(doc), plotShowOverride: null, markers: doc.markerOverride ?? doc.markers, markerOverride: null });
    // A new revision never writes over the file it came from: Save asks where.
    setHandle(null);
    // The refusal that asked for this new revision is answered.
    setError(null);
    if (stepped === null) {
      // The app cannot tell what comes next, so the person types it, in the box that holds the revision.
      setNotice(`A new revision was started as a draft, but the app cannot tell what follows "${doc.revision.slice(0, 20)}". Type the new revision in the Revision box under Show details. It is not saved yet.`);
      window.setTimeout(() => document.getElementById(REVISION_INPUT_ID)?.focus(), 0);
    } else {
      setNotice(`${revision} started as a draft. It is not saved yet. Save it to keep it under its new name.`);
    }
  }

  /** True when the file may be updated from a newer PDF. A locked file is refused, with a message asking for a new revision. */
  function canUpdate(): boolean {
    if (!doc || !locked) return true;
    setNotice(null);
    setError(`${STATUS_LABELS[doc.status]} files are read-only. Create a new revision, then update.`);
    return false;
  }

  async function onUpdateChosen(file: File | undefined) {
    if (!file || !doc || !canUpdate()) return;
    if (!isPdf(file)) {
      setError('That is not a PDF. Choose the newer report exported from Soundvision.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const fresh = await reportFromFile(file);
      if (!fresh.ok) {
        const first = fresh.problems.find((p) => p.level === 'error');
        setError(`The new PDF cannot be relied on, so nothing was changed. ${first?.message ?? ''}`.trim());
        return;
      }
      const problem = saveProblem(updatedDoc(doc, fresh, file.name), __APP_VERSION__);
      if (problem) {
        setError(`The new PDF was read, but the sheet could not be saved with it, so nothing was changed. ${problem}`);
        return;
      }
      if (updateChanges(doc, fresh, file.name).length === 0) setNotice(`${file.name} matches this file. There is nothing to update.`);
      else setCompare({ fresh, sourceName: file.name, offered: offeredRenames(doc, fresh), chosen: [] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That file could not be read.');
    } finally {
      setBusy(false);
    }
  }

  function applyUpdate() {
    if (!doc || !compare) return;
    const settled = updatedFrom(doc, compare.fresh, compare.sourceName, chosenRenames);
    setDoc(settled.doc);
    setUndoStack([]);
    setNotice(`Updated from ${compare.sourceName}. The file has unsaved changes.${settled.notice ? ` ${settled.notice}` : ''}`);
    setCompare(null);
  }

  function startAgain() {
    if (!confirmDiscard('Start again anyway?')) return;
    setDoc(null);
    setUndoStack([]);
    setHandle(null);
    setError(null);
    setNotice(null);
    void browserStore.clear();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void openFile(e.dataTransfer.files[0]);
  }

  const patchJob = (patch: Partial<Job>) => setDoc((d) => (d && !d.locked ? { ...d, job: { ...d.job, ...patch } } : d));
  const setOffset = (index: number, text: string) => setDoc((d) => (d ? mirrorChange(withOffset(d, index, text), index, { kind: 'offset' }) : d));
  const setPrinted = (index: number, printed: boolean) => setDoc((d) => (d ? withPrinted(d, index, printed) : d));
  const setOnPlot = (index: number, on: boolean) => setDoc((d) => (d ? withOnPlot(d, index, on) : d));
  const setPlotPrinted = (printed: boolean) => setDoc((d) => (d ? withPlotPrinted(d, printed) : d));
  const setPlotShow = (patch: Partial<PlotShow>) => setDoc((d) => (d ? withPlotShow(d, patch) : d));
  const setTitle = (index: number, text: string) => setDoc((d) => (d ? withTitle(d, index, text) : d));
  const setNote = (index: number, text: string) => setDoc((d) => (d ? withNote(d, index, text) : d));
  const setUnderlay = (underlay: Underlay | null) => setDoc((d) => (d ? withUnderlay(d, underlay) : d));
  const setCablePicks = (picks: CablePick[]) => setDoc((d) => (d ? withCablePicks(d, picks) : d));
  const setCustomPoints = (points: CustomPoint[]) => setDoc((d) => (d ? withCustomPoints(d, points) : d));
  const setCableBridges = (bridges: CableBridge[]) => setDoc((d) => (d ? withCableBridges(d, bridges) : d));
  const setLayerHidden = (name: string, hidden: boolean) => setDoc((d) => (d ? withLayerHidden(d, name, hidden) : d));
  const setDepth = (index: number, text: string) => setDoc((d) => (d ? mirrorChange(withDepth(d, index, text), index, { kind: 'depth' }) : d));
  const setExtra = (index: number, side: PickupSide, text: string) => setDoc((d) => (d ? withExtra(d, index, side, text) : d));
  const setMarker = (index: number, side: PickupSide, marker: Marker) => setDoc((d) => (d ? mirrorChange(withMarker(d, index, side, marker), index, { kind: 'marker', side }) : d));
  const setCartBreak = (index: number, row: number) => setDoc((d) => (d ? withCartBreak(d, index, row) : d));
  const resetCarts = (index: number) => setDoc((d) => (d ? withCartReset(d, index) : d));
  const setCartSizes = (sizes: CartSize[]) => setDoc((d) => (d ? withCartSizes(d, sizes) : d));
  const setSymbolValue = (shape: Shape, text: string) => setDoc((d) => (d ? withSymbolValue(d, shape, text) : d));
  const resetSymbolValues = () => setDoc((d) => (d ? withSymbolValuesReset(d) : d));
  const setPatch = (index: number, row: number, field: PatchField, value: string) => setDoc((d) => (d ? mirrorChange(withPatch(d, index, row, field, value), index, { kind: 'patch', row, field }) : d));
  const setMotor = (ref: MotorRef, field: MotorField, value: string) => setDoc((d) => (d ? withMotor(d, ref, field, value) : d));
  const copyMirror = (index: number) => {
    if (!doc) return;
    const done = copyToMirror(doc, index);
    if (done.to === null) {
      setNotice(`Nothing was copied: ${displayName(doc, index)} has no feeder, way, output, symbol, depth or offset to copy.`);
      return;
    }
    setDoc(done.doc);
    setNotice(`Copied ${displayName(doc, index)} to ${displayName(doc, done.to)}.`);
  };
  const deleteArray = (index: number) => {
    if (!doc || doc.locked) return;
    setDoc(withDeleted(doc, index, true));
    setUndoStack((s) => [...s, index]);
  };
  const undoDelete = () => {
    const index = undoStack[undoStack.length - 1];
    if (index === undefined) return;
    tellWeightsMoved(index);
    setDoc((d) => (d ? withDeleted(d, index, false) : d));
    setUndoStack((s) => s.slice(0, -1));
  };
  /** Says so when restoring an array moves a weight typed on its mirror image to it. */
  const tellWeightsMoved = (index: number) => {
    const cur = docRef.current;
    if (!cur || cur.locked) return;
    const notice = settleDocWeights({ ...cur, deleted: { ...cur.deleted, [index]: false } }).notice;
    if (notice) setNotice(notice);
  };
  const restoreArray = (index: number) => {
    tellWeightsMoved(index);
    setDoc((d) => (d ? withDeleted(d, index, false) : d));
    setUndoStack((s) => s.filter((i) => i !== index));
  };
  const setRevision = (revision: string) => setDoc((d) => (d ? withRevision(d, revision, localDateText()) : d));
  const setApproval = (patch: { approvedBy?: string; approvedOn?: string }) => setDoc((d) => (d && !d.locked ? { ...d, ...patch } : d));

  return (
    <>
    <div
      className={`app${dragging ? ' dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <header className="app-header">
        <div className="header-top">
          <div className="brand">
          <span className="brand-name">RigPoint</span> <span className="brand-app">Array Sheet</span>
          </div>
          <p className="versions">App {__APP_VERSION__}</p>
        <div className="show-heading">
          <p className="show-title">
            {doc ? showTitle(doc) : 'No report open'}
            {doc ? (
              <span className="status-chip">
                {STATUS_LABELS[doc.status]}
                {doc.revision ? ` · ${doc.revision}` : ''}
              </span>
            ) : null}
            {doc?.result.ok && problems.length === 0 ? <ReadOkChip /> : null}
          </p>
          {doc?.result.ok && doc.result.report.document.fileName ? (
            <p className="project-title" data-testid="project-title">
              Project: {doc.result.report.document.fileName}
            </p>
          ) : null}
          {doc && approvalOf(doc) ? (
            <p className="project-title" data-testid="approval-line">
              {approvalOf(doc)}
            </p>
          ) : null}
          <p className="file-state" role="status">
            {!doc ? (
              <span>Nothing is uploaded or sent anywhere</span>
            ) : dirty ? (
              <span className="unsaved">● Unsaved changes{autosaveFailed ? `. ${autosaveFailed}` : ''}</span>
            ) : locked ? (
              <span>Read-only · {doc.fileName}</span>
            ) : (
              <span>Saved · {doc.fileName}</span>
            )}
          </p>
        </div>
          <button
            type="button"
            className="button header-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="header-menu"
            data-testid="header-menu-toggle"
            ref={menuToggle}
            {...{ [FOCUS_RETURN]: '' }}
            onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
          >
            {menuOpen ? 'Close menu' : 'Menu'}
          </button>
        </div>
        <nav className="header-actions" aria-label="File">
          <div className="header-group header-quick">
          <button type="button" className="button" disabled={busy} onClick={() => void chooseFile()}>
            Open
          </button>
          <button
            type="button"
            className="button primary"
            disabled={!doc || locked || busy}
            onClick={() => void onSave(false)}
            title={handle ? `Save to ${handle.name}` : undefined}
          >
            Save
          </button>
          </div>
          <div
            id="header-menu"
            className={`header-menu${menuOpen ? ' open' : ''}`}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) closeMenu();
            }}
          >
            <div className="header-group">
          <button type="button" className="button" disabled={!doc || busy} onClick={startAgain}>
            New
          </button>
          {fsAccess && recent.length > 0 ? (
            <button type="button" className="button" disabled={busy} onClick={() => setRecentOpen(true)}>
              Recent
            </button>
          ) : null}
          {fsAccess ? (
            <button type="button" className="button" disabled={!doc || locked || busy} onClick={() => void onSave(true)}>
              Save As
            </button>
          ) : null}
          <button
            type="button"
            className="button"
            disabled={!doc || busy}
            onClick={() => {
              if (canUpdate()) updateInput.current?.click();
            }}
            title="Compare a newer Soundvision PDF with this file"
          >
            Update from PDF
          </button>
          {locked ? (
            <button type="button" className="button" disabled={busy} onClick={createRevision}>
              Create new revision
            </button>
          ) : null}
            </div>
            <div className="header-group">
          <button
            type="button"
            className="button"
            disabled={!printable || busy}
            onClick={onPrint}
            title={
              doc && !printable
                ? printCount === 0 && doc.result.ok
                  ? 'Choose at least one array to print'
                  : 'Fix the problems with the report or the build level offsets first'
                : 'Print, or save as PDF from the print window'
            }
          >
            Print / PDF
          </button>
          <button
            type="button"
            className="button"
            disabled={!printable || busy}
            onClick={() => void onDownloadPdf()}
            title={doc && !printable ? 'Fix the problems with the report or the build level offsets, and choose at least one array' : 'Download the PDF without opening the print window'}
          >
            Download PDF
          </button>
          {canShare ? (
            <button
              type="button"
              className="button"
              disabled={!printable || busy}
              onClick={() => void onDownloadPdf(false, true)}
              title={doc && !printable ? 'Fix the problems with the report or the build level offsets, and choose at least one array' : 'Send the PDF to another app'}
            >
              Share PDF
            </button>
          ) : null}
          <button
            type="button"
            className="button"
            disabled={!printable || busy}
            onClick={() => model && void saveImages(imagesOf(model.entries.filter((e) => e.print), motorImages))}
            title={doc && !printable ? 'Fix the problems with the report or the build level offsets, and choose at least one array' : 'Download one image for every array chosen for printing'}
          >
            Download Images ({printCount + motorImages.length})
          </button>
          <button type="button" className="button" disabled={!doc || !doc.result.ok || busy} onClick={() => setTuningOpen(true)} title="Delay, gain and the other tuning the report states for each array">
            Tuning
          </button>
            </div>
            <div className="header-group header-end">
          <button type="button" className="button" disabled={!doc || !doc.result.ok || busy} onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
          <ThemeButton />
            </div>
          </div>
          <input
            ref={openInput}
            type="file"
            accept="application/pdf,.pdf,application/json,.json"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="open-file"
            onChange={(e) => {
              void openFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={updateInput}
            type="file"
            accept="application/pdf,.pdf"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            data-testid="update-file"
            onChange={(e) => {
              void onUpdateChosen(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </nav>
      </header>

      <main className="main">
        <UpdatePrompt dirty={dirty} />
        {restore ? (
          <section className="banner banner-check" aria-labelledby="restore-heading" role="status">
            <h2 id="restore-heading">Restore unsaved changes to {showTitle(restore.doc)}?</h2>
            <p>
              This browser kept a copy from {new Date(restore.savedAt).toLocaleString('en-GB')}. It is a safety net, not a save. Save to a
              file to keep your work.
            </p>
            <p className="banner-actions">
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={() => {
                  setDoc(restore.doc);
                  setUndoStack([]);
                  // The kept copy was never written to a file, so Save must ask where.
                  setHandle(null);
                  setCompare(null);
                  setNotice(restore.warning);
                  setRestore(null);
                }}
              >
                Restore
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  // Only hide the offer once the copy is really gone, so a quick reload cannot find it again.
                  void browserStore.clear().then(() => setRestore(null));
                }}
              >
                Discard
              </button>
            </p>
          </section>
        ) : null}
        {busy ? (
          <p className="banner" role="status">
            Reading the file…
          </p>
        ) : null}
        {error ? (
          <p className="banner banner-error" role="alert">
            <span className="tag tag-error">ERROR</span> {error}
          </p>
        ) : null}
        {toShare ? (
          <section className="banner" role="status">
            <p>{toShare.name} is ready to share.</p>
            <p className="banner-actions">
              <button type="button" className="button primary" onClick={() => void share(toShare)}>
                Share
              </button>
              <button type="button" className="button" onClick={() => setWaiting(null)}>
                Cancel
              </button>
            </p>
          </section>
        ) : null}
        {notice ? (
          <p className="banner toast" role="status">
            {notice}
          </p>
        ) : null}
        {printOverflow.arrays ? (
          <p className="banner banner-check" role="status">
            <span className="tag tag-check">CHECK</span> An array is too tall to print in full, even in a long column. Split it into shorter arrays, or
            check the PDF before relying on it.
          </p>
        ) : null}
        {printOverflow.summary ? (
          <p className="banner banner-check" role="status" data-testid="summary-overflow">
            <span className="tag tag-check">CHECK</span> The rigging summary has too many rows to fit on its page, even at the smallest size. Cut the number of
            pickups, cable bridges or other points it lists, or check the PDF before relying on it.
          </p>
        ) : null}
        {doc && locked ? (
          <p className="banner banner-check" role="status">
            <span className="tag tag-check">READ-ONLY</span> This file is {STATUS_LABELS[doc.status].toLowerCase()}, so it cannot be changed.
            Create a new revision to make changes.
          </p>
        ) : null}

        {!doc ? (
          <section className="empty" aria-labelledby="empty-heading">
            <h1 id="empty-heading">Open a Soundvision report</h1>
            <p>
              Choose the PDF report you exported from Soundvision, or drop it anywhere on this page. The app shows the array and rigging
              information it states, exactly as printed. Apart from a few figures it works out from what you type (heights from your build level offset, an additional weight, an auto cable pick and the cable bridges), it does not calculate loads or test whether a rig is safe. It prints the rating you type for each pickup symbol beside the load, and flags a pickup when the report's total array weight is over that rating. The flag is a design guide only, not a check of the rig and not a working load limit.
            </p>
            <p>You can also open a file you saved from this app. Files are read on this device only. Nothing is uploaded.</p>
            <p>
              <button type="button" className="button primary large" disabled={busy} onClick={() => void chooseFile()}>
                Open
              </button>
            </p>
          </section>
        ) : (
          <Report
            doc={doc}
            model={model}
            problems={problems}
            undoLabel={undoStack.length > 0 ? (doc.result.report.sources[undoStack[undoStack.length - 1] ?? -1]?.name ?? null) : null}
            undoButton={undoButton}
            onDelete={deleteArray}
            onUndo={undoDelete}
            onRestore={restoreArray}
            showMirrors={showMirrors}
            onShowMirrors={setShowMirrors}
            locked={locked}
            busy={busy}
            onJob={patchJob}
            onStatus={onStatus}
            onRevision={setRevision}
            onApproval={setApproval}
            onOffset={setOffset}
            onTitle={setTitle}
            onNote={setNote}
            onMarker={setMarker}
            onExtra={setExtra}
            onDepth={setDepth}
            onPatch={setPatch}
            onMotor={setMotor}
            onCopyMirror={copyMirror}
            onCartBreak={setCartBreak}
            onCartReset={resetCarts}
            onPrinted={setPrinted}
            onOnPlot={setOnPlot}
            onPlotPrinted={setPlotPrinted}
            onPrintPlot={doc.result.ok ? onPrintPlot : null}
            onDownloadPlotPdf={doc.result.ok && !busy ? () => void onDownloadPdf(true) : null}
            onPlotShow={setPlotShow}
            onUnderlay={setUnderlay}
            onLayer={setLayerHidden}
            onCablePicks={setCablePicks}
            onCustomPoints={setCustomPoints}
            onCableBridges={setCableBridges}
            plotExport={{ footer: exportFooter, checks, confirm: confirmIssued }}
            onImage={(entry) => void saveImages(imagesOf([entry]))}
            onMotorImage={(card, send) => void saveImages(imagesOf([], [card]), send)}
            canShareCards={canShare}
            onShare={canShare ? (entry) => void saveImages(imagesOf([entry]), true) : undefined}
          />
        )}
      </main>
      <footer className="app-footer">
        If you found this useful:{' '}
        <a href="https://buymeacoffee.com/fohengineer" target="_blank" rel="noopener noreferrer">buy me a coffee</a>
      </footer>

      {recentOpen ? (
        <RecentFilesDialog
          files={recent}
          onOpen={(f) => void openRecent(f)}
          onRemove={(f) => void removeRecent(idbStore, f.handle, sameHandle).then(setRecent)}
          onClose={() => setRecentOpen(false)}
        />
      ) : null}
      {settingsOpen && doc && model && doc.result.ok ? (
        <SettingsDialog
          doc={doc}
          model={model}
          locked={locked}
          onJob={patchJob}
          onCartSizes={setCartSizes}
          onSymbolValue={setSymbolValue}
          onSymbolValuesReset={resetSymbolValues}
          showMirrors={showMirrors}
          onShowMirrors={setShowMirrors}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
      {tuningOpen && doc && doc.result.ok ? (
        <TuningDialog doc={doc} locked={locked} busy={busy} onPdf={() => void saveTuning('pdf')} onImage={() => void saveTuning('png')} onClose={() => setTuningOpen(false)} />
      ) : null}
      {compare ? (
        <CompareDialog
          changes={compareChanges}
          sourceName={compare.sourceName}
          offered={compare.offered}
          chosen={compare.chosen}
          onChoose={(from, on) => setCompare({ ...compare, chosen: on ? [...compare.chosen, from] : compare.chosen.filter((f) => f !== from) })}
          onUpdate={applyUpdate}
          onKeep={() => setCompare(null)}
        />
      ) : null}
    </div>
    {doc && model && (printable || (cardsOff && doc.result.ok)) ? (
      <PrintSheet
        doc={doc}
        model={model}
        checks={checks}
        footer={printedFooter(doc, dirty, printedAt, false)}
        cardFooter={printedFooter(doc, dirty, printedAt, true)}
        onOverflow={setPrintOverflow}
      />
    ) : null}
    </>
  );
}

interface ReportProps {
  doc: Doc;
  model: SheetModel | null;
  /** The problems to show: the checks that concern only deleted arrays are left out. */
  problems: readonly Problem[];
  /** The name of the array a click on Undo would bring back, or null when there is nothing to undo. */
  undoLabel: string | null;
  undoButton: RefObject<HTMLButtonElement | null>;
  onDelete: (i: number) => void;
  onUndo: () => void;
  onRestore: (i: number) => void;
  showMirrors: boolean;
  onShowMirrors: (show: boolean) => void;
  locked: boolean;
  busy: boolean;
  onJob: (p: Partial<Job>) => void;
  onStatus: (s: Status) => void;
  onRevision: (r: string) => void;
  onApproval: (patch: { approvedBy?: string; approvedOn?: string }) => void;
  onOffset: (i: number, t: string) => void;
  onTitle: (i: number, t: string) => void;
  onNote: (i: number, t: string) => void;
  onMarker: (i: number, side: PickupSide, marker: Marker) => void;
  onExtra: (i: number, side: PickupSide, text: string) => void;
  onDepth: (i: number, text: string) => void;
  onPatch: (i: number, row: number, field: PatchField, value: string) => void;
  onMotor: (ref: MotorRef, field: MotorField, value: string) => void;
  onCopyMirror: (i: number) => void;
  onCartBreak: (i: number, row: number) => void;
  onCartReset: (i: number) => void;
  onPrinted: (i: number, printed: boolean) => void;
  onOnPlot: (i: number, on: boolean) => void;
  onPlotPrinted: (printed: boolean) => void;
  onPrintPlot: (() => void) | null;
  onDownloadPlotPdf: (() => void) | null;
  onPlotShow: (patch: Partial<PlotShow>) => void;
  onUnderlay: (underlay: Underlay | null) => void;
  onLayer: (name: string, hidden: boolean) => void;
  onCablePicks: (picks: CablePick[]) => void;
  onCustomPoints: (points: CustomPoint[]) => void;
  onCableBridges: (bridges: CableBridge[]) => void;
  plotExport: PlotExport;
  onImage: (entry: SheetEntry) => void;
  onShare?: ((entry: SheetEntry) => void) | undefined;
  onMotorImage: (card: CardContent, send?: boolean) => void;
  canShareCards: boolean;
}

function Report({ onMotorImage, canShareCards, doc, model, problems, undoLabel, undoButton, onDelete, onUndo, onRestore, showMirrors, onShowMirrors, locked, onJob, onStatus, onRevision, onApproval, onOffset, onTitle, onNote, onMarker, onExtra, onDepth, onPatch, onMotor, onCopyMirror, onCartBreak, onCartReset, onPrinted, onOnPlot, onPlotPrinted, onPrintPlot, onDownloadPlotPdf, onPlotShow, onUnderlay, onLayer, onCablePicks, onCustomPoints, onCableBridges, plotExport, onImage, onShare }: ReportProps) {
  const { report, ok } = doc.result;
  const printCount = model ? model.entries.filter((e) => e.print).length : 0;
  return (
    <>
      <ProblemsPanel problems={problems} ok={ok} />
      {ok && model ? (
        <>
          <JobForm doc={doc} locked={locked} onJob={onJob} onStatus={onStatus} onRevision={onRevision} onApproval={onApproval} />
          <section aria-labelledby="fly-heading">
            <h2 id="fly-heading" className="section-heading">
              Fly sheet
              <span className="count">
                {model.entries.length} of {model.live.size} arrays shown
              </span>
              <span className="count">
                {report.document.version ? `Soundvision ${report.document.version}. ` : ''}
                {report.document.date ? `Report dated ${report.document.date}.` : ''}
              </span>
            </h2>
            <div className="sheet-tools">
              {model.mirrorPairs > 0 ? (
              <span className="muted tool-note" data-testid="mirrors-line">
                {showMirrors
                  ? `The ${model.mirrorPairs} mirrored ${model.mirrorPairs === 1 ? 'array is' : 'arrays are'} shown too. `
                  : `${model.mirrorPairs} exact mirror ${model.mirrorPairs === 1 ? 'image is' : 'images are'} hidden. `}
                <button type="button" className="button" aria-pressed={showMirrors} onClick={() => onShowMirrors(!showMirrors)}>
                  {showMirrors ? 'Hide them' : 'Show them'}
                </button>
              </span>
            ) : null}
              {systemCartsLine(model) ? (
                <span className="muted tool-note" data-testid="system-carts">
                  {systemCartsLine(model)}
                </span>
              ) : null}
              <span className="muted tool-note" data-testid="print-count">
                {printCount === model.entries.length
                  ? `All ${printCount} arrays shown are chosen for printing and as images.`
                  : `${printCount} of ${model.entries.length} arrays shown are chosen for printing and as images.`}
              </span>
              <button type="button" className="button tool-end" ref={undoButton} disabled={undoLabel === null || locked} onClick={onUndo}>
                {undoLabel === null ? 'Undo delete' : `Undo delete of ${undoLabel}`}
              </button>
            </div>
            {model.deletedList.length > 0 ? (
              <div className="muted source-line" data-testid="deleted-list">
                <p>
                  {model.deletedList.length} deleted. The report still holds {model.deletedList.length === 1 ? 'it' : 'them'}, so
                  {model.deletedList.length === 1 ? ' it' : ' they'} can be restored. {locked ? 'This file is read-only, so nothing can be restored.' : ''}
                </p>
                <ul className="deleted-list">
                  {model.deletedList.map((d) => (
                    <li key={d.index}>
                      {d.name}{' '}
                      <button type="button" className="button" disabled={locked} onClick={() => onRestore(d.index)} aria-label={`Restore ${d.name}`}>
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="card-grid">
              {model.entries.map((entry) => (
                <ArrayCard
                  key={entry.index}
                  column={entry.column}
                  weights={entry.weights}
                  locked={locked}
                  coversMirror={entry.coversMirror}
                  mirrorOf={entry.mirrorOf}
                  pairedWith={entry.pairedWith}
                  onCopyMirror={locked || entry.pairedWith === undefined ? undefined : () => onCopyMirror(entry.index)}
                  zAxisZero={doc.job.zAxisZero}
                  offsetInUse={entry.offset.value !== 0}
                  offsetText={doc.offsets[entry.index] ?? ''}
                  offsetBad={entry.offset.badField === 'array'}
                  onOffset={(t) => onOffset(entry.index, t)}
                  titleText={doc.titles[entry.index] ?? ''}
                  reportName={entry.reportName}
                  onTitle={(t) => onTitle(entry.index, t)}
                  note={doc.notes[entry.index] ?? ''}
                  onNote={(t) => onNote(entry.index, t)}
                  markers={{ front: markerOf(doc, entry.index, 'front'), rear: markerOf(doc, entry.index, 'rear') }}
                  onMarker={(side, m) => onMarker(entry.index, side, m)}
                  extras={extrasShown(doc, model, entry.index)}
                  onExtra={(side, t) => onExtra(entry.index, side, t)}
                  depth={depthOf(doc, entry.index)}
                  onDepth={(t) => onDepth(entry.index, t)}
                  symbolValues={doc.symbolValues}
                  patch={entry.patch}
                  onPatch={(row, field, value) => onPatch(entry.index, row, field, value)}
                  ampShow={doc.job.ampShow}
                  xAxis={xAxisOf(doc.job)}
                  ampPrefix={doc.job.ampIpPrefixShow ? doc.job.ampIpPrefix.trim() : ''}
                  carts={entry.carts}
                  onCartBreak={(row) => onCartBreak(entry.index, row)}
                  onCartReset={() => onCartReset(entry.index)}
                  printed={entry.print}
                  onPrinted={(p) => onPrinted(entry.index, p)}
                  onPlot={entry.plot}
                  onOnPlot={(p) => onOnPlot(entry.index, p)}
                  onImage={entry.offset.value === null ? undefined : () => onImage(entry)}
                  onShare={entry.offset.value === null || !onShare ? undefined : () => onShare(entry)}
                  onDelete={locked ? undefined : () => onDelete(entry.index)}
                />
              ))}
              {motorCards(doc, model, model.printedSources).map((card) => (
                <MotorCard key={card.title} content={card} onImage={() => onMotorImage(card)} onShare={canShareCards ? () => onMotorImage(card, true) : undefined} />
              ))}
            </div>
          </section>
          <RiggingPlotPreview doc={doc} model={model} locked={locked} onJob={onJob} onPlotPrinted={onPlotPrinted} onPlotShow={onPlotShow} onUnderlay={onUnderlay} onLayer={onLayer} onCablePicks={onCablePicks} onCustomPoints={onCustomPoints} onCableBridges={onCableBridges} plotExport={plotExport} onPrintPlot={onPrintPlot} onDownloadPlotPdf={onDownloadPlotPdf} />
          <RiggingSummary rows={shiftRows(riggingRows(model.sources, model.live, extraKgFor(doc, model), pointLabelOf(model, doc.job.prefixPa), extraFromFor(model), ratingOfFor(doc, model)), originShift(xAxisOf(doc.job)))} weights={riggingWeights(model.sources, model.live, extraKgFor(doc, model), extraFromFor(model))} fixations={shiftRows(riggingFixations(model.sources, model.live), originShift(xAxisOf(doc.job)))} points={pointRowsOf(doc, model)} pointRefs={extraPointsOf(doc, model).map((e) => e.ref)} motor={doc.job.motorShow ? { of: (ref) => motorOf(doc, ref), onChange: onMotor, locked } : undefined} bridges={bridgeTable(cableBridges(doc.cableBridges, doc.job.prefixCb), doc.symbolValues, originShift(xAxisOf(doc.job)))} bridgeWeights={bridgeWeightTable(cableBridges(doc.cableBridges, doc.job.prefixCb))} xAxis={xAxisOf(doc.job)} />
          <NotesPanel doc={doc} locked={locked} onJob={onJob} />
        </>
      ) : null}
    </>
  );
}
