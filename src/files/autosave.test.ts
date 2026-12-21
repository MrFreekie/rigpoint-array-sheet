import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { readAutosave as read, writeAutosave, type AutosaveRecord, type AutosaveStore, type Restorable } from './autosave';
import { newDoc } from './doc';

function memoryStore(): AutosaveStore & { record: AutosaveRecord | undefined } {
  const store = {
    record: undefined as AutosaveRecord | undefined,
    get: async () => store.record,
    set: async (r: AutosaveRecord) => {
      store.record = r;
    },
    clear: async () => {
      store.record = undefined;
    },
  };
  return store;
}

/** The kept copy as something to offer back, or null for none. A copy that could not be read fails the test. */
const readAutosave = async (store: AutosaveStore): Promise<Restorable | null> => {
  const r = await read(store);
  if (r && 'unreadable' in r) throw new Error(`unreadable: ${r.unreadable}`);
  return r;
};

describe('a safety copy of a version 27 file', () => {
  it('opens unlocked and says it becomes read-only when saved', async () => {
    const store = memoryStore();
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    await writeAutosave(store, doc, '0.1.0');
    const f = JSON.parse(store.record!.text) as Record<string, unknown>;
    f['format'] = 'arraysheet/27';
    f['status'] = 'approved';
    f['job'] = { ...(f['job'] as object), default_offset: '' };
    delete f['revision_date'];
    delete f['replaced'];
    store.record = { ...store.record!, text: JSON.stringify(f) };
    const back = await readAutosave(store);
    expect(back?.doc.status).toBe('issued');
    expect(back?.doc.locked).toBe(false);
    expect(back?.warning).toMatch(/This copy was saved as Approved.*It becomes read-only when you save it\./);
    expect(back?.warning).not.toMatch(/has opened read-only|create a new revision/i);
  });
});

describe('autosave', () => {
  it('gives nothing back when nothing was kept', async () => {
    expect(await readAutosave(memoryStore())).toBeNull();
  });

  it('keeps a copy and offers it back as unsaved work', async () => {
    const store = memoryStore();
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.job.show = 'Main stage';
    doc.offsets[2] = '0.5';
    doc.fileName = 'Main stage.arraysheet.json';
    await writeAutosave(store, doc, '0.1.0', new Date('2026-10-22T09:00:00.000Z'));

    const back = await readAutosave(store);
    expect(back?.savedAt).toBe('2026-10-22T09:00:00.000Z');
    expect(back?.doc.job.show).toBe('Main stage');
    expect(back?.doc.offsets).toEqual({ 2: '0.5' });
    expect(back?.doc.fileName).toBe('Main stage.arraysheet.json');
    expect(back?.doc.savedKey).toBeNull();
  });

  it('keeps a red box blank, as a save does, and says which box when the copy is restored', async () => {
    const store = memoryStore();
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    const i = doc.result.report.sources.findIndex((src) => src.name === 'KARA II L Main');
    doc.extras[i] = { front: '12,5', rear: '' };
    doc.depths[i] = '1.5';
    await writeAutosave(store, doc, '0.1.0');
    expect(store.record?.blanked).toEqual(['KARA II L Main: additional weight']);
    const back = await readAutosave(store);
    expect(back?.doc.extras).toEqual({});
    expect(back?.doc.depths).toEqual({ [i]: '1.5' });
    expect(back?.warning).toBe('The safety copy held this red box blank: KARA II L Main: additional weight.');
    // A copy with nothing red, or one kept before the names were stored, restores with nothing to say.
    doc.extras[i] = { front: '12.5', rear: '' };
    await writeAutosave(store, doc, '0.1.0');
    expect(store.record?.blanked).toBeUndefined();
    expect((await readAutosave(store))?.warning).toBeNull();
  });

  it('replaces the earlier copy as the person keeps working', async () => {
    const store = memoryStore();
    const doc = newDoc(parseFixture('b'), 'b.pdf');
    await writeAutosave(store, doc, '0.1.0');
    doc.job.company = 'Acme';
    await writeAutosave(store, doc, '0.1.0');
    expect((await readAutosave(store))?.doc.job.company).toBe('Acme');
  });

  it('checks a kept copy like any opened file, and says so, keeping it, when one fails', async () => {
    const store = memoryStore();
    const bad = { text: '{"format":"arraysheet/3","status":"nope"}', fileName: null };
    store.record = bad;
    const back = await read(store);
    expect(back).toEqual({ unreadable: expect.stringContaining('could not be opened') });
    expect(store.record).toBe(bad);
  });

  it('does not write a copy that would not open again, and says why, leaving the earlier copy alone', async () => {
    const store = memoryStore();
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    expect(await writeAutosave(store, doc, '0.1.0')).toBeNull();
    const kept = store.record;
    doc.job = { ...doc.job, prefixPa: '' };
    const why = await writeAutosave(store, doc, '0.1.0');
    expect(why).toContain('would not open again');
    expect(why).toContain('Array pickups prefix');
    expect(store.record).toBe(kept);
  });

  it('says when the browser would not keep the copy', async () => {
    const store = { ...memoryStore(), set: async () => false };
    expect(await writeAutosave(store, newDoc(parseFixture('a'), 'a.pdf'), '0.1.0')).toContain('could not keep a safety copy');
  });

  it('says what it had to leave out of a kept copy', async () => {
    const store = memoryStore();
    const doc = newDoc(parseFixture('a'), 'a.pdf');
    doc.job.showDate = '20266-01-01';
    await writeAutosave(store, doc, '0.1.0');
    const back = await readAutosave(store);
    expect(back?.doc.job.showDate).toBe('');
    expect(back?.warning).toContain('show date');
  });

  it('can be cleared', async () => {
    const store = memoryStore();
    await writeAutosave(store, newDoc(parseFixture('a'), 'a.pdf'), '0.1.0');
    await store.clear();
    expect(await readAutosave(store)).toBeNull();
  });
});
