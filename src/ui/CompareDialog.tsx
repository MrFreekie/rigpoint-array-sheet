import type { Change } from '../engine/compare';
import { Dialog } from './Dialog';
import type { RenamePair } from './update-changes';

const SHOWN = 60;

const WORD = { changed: 'CHANGED', added: 'ADDED', removed: 'REMOVED', restored: 'RESTORED' } as const;

/** What a new PDF would change in the file that is open, with the choice to update or keep it as saved. */
export function CompareDialog({
  changes,
  sourceName,
  offered = [],
  chosen = [],
  onChoose = () => undefined,
  onUpdate,
  onKeep,
}: {
  changes: readonly Change[];
  sourceName: string;
  /** Arrays that went and arrays that came with the same enclosures, which the person may say are one array renamed. */
  offered?: readonly RenamePair[];
  /** Positions in the saved report of the pairs chosen. */
  chosen?: readonly number[];
  onChoose?: (from: number, on: boolean) => void;
  onUpdate: () => void;
  onKeep: () => void;
}) {
  const shown = changes.slice(0, SHOWN);
  return (
    <Dialog title="The new PDF is different" onClose={onKeep}>
      <p>
        {sourceName} differs from this file in {changes.length} {changes.length === 1 ? 'place' : 'places'}. Your show details, build level
        offsets, titles, notes, plot symbols, additional weights and cable patches (feeder, way, Amp IP and output) are kept. They stay with an array of the same name, and a symbol stays with the same pickup. A symbol the new PDF cannot follow is listed and goes back to 1 t. An additional weight stays with the same pickup, and one the new PDF cannot follow is listed and dropped. A cable patch stays row for row while the array has the same number of enclosures. If the number differs, that patch is listed and cleared. Carts you cut by hand stay while the array has the same enclosures in the same order. If they differ, that array goes back to carts set by the app and is listed. The table of cart sizes is not touched. An array you deleted comes back if the new PDF has it. What you typed for an array that is not in the new PDF is listed first and is lost, unless you tick the offer to treat it as a renamed array.
      </p>
      {offered.length > 0 ? (
        <fieldset className="field" data-testid="rename-offer">
          <legend>An array may have been renamed</legend>
          <p className="muted">
            An array that is not in the new PDF and one that is new in it hold the same enclosures. If they are the same array under a new name, tick it, and what you typed for the old one (title, note, offset, additional weight, patch, plot symbols, carts) goes to the new one. Leave it unticked to keep them apart.
          </p>
          {offered.map((p) => (
            <label key={p.from} className="check-field">
              <input type="checkbox" checked={chosen.includes(p.from)} onChange={(e) => onChoose(p.from, e.target.checked)} /> Treat {p.fromName} as {p.toName}
            </label>
          ))}
        </fieldset>
      ) : null}
      <ul className="change-list" aria-label="Differences">
        {shown.map((c, i) => (
          <li key={i}>
            <span className={`tag ${c.kind === 'changed' ? 'tag-check' : c.kind === 'added' || c.kind === 'restored' ? 'tag-ok' : 'tag-error'}`}>{WORD[c.kind]}</span>{' '}
            {c.array ? <strong>{c.shownAs ? `${c.array} (shown as ${c.shownAs}): ` : `${c.array}: `}</strong> : null}
            {c.what}
            {c.saved !== null && c.now !== null ? (
              <>
                {' '}
                was <q>{c.saved}</q>, now <q>{c.now}</q>
                {c.difference ? ` (${c.difference})` : null}
              </>
            ) : c.saved !== null ? (
              <>
                {' '}
                (<q>{c.saved}</q>)
              </>
            ) : c.now !== null ? (
              <>
                {' '}
                (<q>{c.now}</q>)
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {changes.length > SHOWN ? <p className="muted">…and {changes.length - SHOWN} more.</p> : null}
      <div className="dialog-actions">
        <button type="button" className="button primary" onClick={onUpdate}>
          Update from new PDF
        </button>
        <button type="button" className="button" onClick={onKeep}>
          Keep as saved
        </button>
      </div>
    </Dialog>
  );
}
