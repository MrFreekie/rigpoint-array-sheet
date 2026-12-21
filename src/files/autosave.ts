// A safety net, not a save. While there are unsaved changes, a copy is kept in this browser
// (IndexedDB) so a crash or an accidental close can be recovered from. It is replaced as the person
// works and removed when they save to a file, start again or decline to restore it.

import { del, get, set } from 'idb-keyval';
import type { Doc } from './doc';
import { blankedOnSave, openFileText, serialiseDoc } from './array-file-io';

export interface AutosaveRecord {
  /** The document as a saved-file text. */
  text: string;
  /** The name of the file it was opened from, if any. */
  fileName: string | null;
  /** The red number boxes the copy holds blank, as a save would, named for the person. Absent in a copy made before this was kept. */
  blanked?: string[];
}

export interface AutosaveStore {
  get(): Promise<AutosaveRecord | undefined>;
  /** Resolves false when the browser would not keep the copy (no room, or no storage). */
  set(record: AutosaveRecord): Promise<unknown>;
  clear(): Promise<void>;
}

const KEY = 'rigpoint-array-sheet:autosave';

/** IndexedDB can be missing or refuse to open (private windows, blocked site data): every call is safe to fail. */
export const browserStore: AutosaveStore = {
  async get() {
    try {
      const value: unknown = await get(KEY);
      if (typeof value !== 'object' || value === null) return undefined;
      const r = value as Partial<AutosaveRecord>;
      if (typeof r.text !== 'string') return undefined;
      const blanked = Array.isArray(r.blanked) ? r.blanked.filter((n): n is string => typeof n === 'string') : [];
      return { text: r.text, fileName: typeof r.fileName === 'string' ? r.fileName : null, ...(blanked.length > 0 ? { blanked } : {}) };
    } catch {
      return undefined;
    }
  },
  async set(record) {
    try {
      await set(KEY, record);
      return true;
    } catch {
      // No safety net in this browser (or no room for a big venue); saving to a file still works.
      return false;
    }
  },
  async clear() {
    try {
      await del(KEY);
    } catch {
      // Nothing to clear.
    }
  },
};

/**
 * Null when the copy was kept, otherwise why it was not, for the person to read: the browser refused it, or the sheet is not one
 * that would open again (a copy that cannot be read back is never written over the one that can).
 */
export async function writeAutosave(store: AutosaveStore, doc: Doc, appVersion: string, now: Date = new Date()): Promise<string | null> {
  let text: string;
  try {
    text = serialiseDoc(doc, appVersion, now);
  } catch (e) {
    return e instanceof Error ? e.message : 'The safety copy could not be written.';
  }
  const blanked = blankedOnSave(doc);
  return (await store.set({ text, fileName: doc.fileName, ...(blanked.length > 0 ? { blanked } : {}) })) === false ? 'This browser could not keep a safety copy, so save the file to keep your work.' : null;
}

export interface Restorable {
  doc: Doc;
  savedAt: string;
  /** What the copy held that could not be used, to show once it is restored. */
  warning: string | null;
}

/** A kept copy that could not be read, with why. It is left where it is, and the person is told. */
export interface Unreadable {
  unreadable: string;
}

/** The kept copy, checked like any opened file. A copy that fails the check is not offered, and not thrown away: the person is told. */
export async function readAutosave(store: AutosaveStore): Promise<Restorable | Unreadable | null> {
  const record = await store.get();
  if (!record) return null;
  try {
    const { doc, savedAt, warning } = openFileText(record.text, record.fileName, true);
    // A restored copy has not been saved to a file, so it counts as unsaved.
    doc.savedKey = null;
    doc.locked = false;
    // The copy holds a red box blank, as a saved file does, so the person is told which once the copy is restored.
    const blanked = record.blanked ?? [];
    const note = blanked.length === 0 ? null : `The safety copy held ${blanked.length === 1 ? 'this red box' : 'these red boxes'} blank: ${blanked.join('; ')}.`;
    return { doc, savedAt, warning: [warning, note].filter((t): t is string => t !== null && t !== '').join(' ') || null };
  } catch (e) {
    return { unreadable: e instanceof Error ? e.message : 'It could not be read.' };
  }
}
