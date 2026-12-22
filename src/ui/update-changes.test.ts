import { describe, expect, it } from 'vitest';
import { newCablePick } from '../engine/extra-points';
import { withCablePicks, withExtra, withNote, withDeleted, withPatch, withTitle } from '../files/doc';
import { parseFixture } from '../testing/fixtures';
import type { ParseResult } from '../engine/types';
import { newDoc, type Doc } from './document';
import { offeredRenames, updateChanges, updatedFrom } from './update-changes';

const docA = () => newDoc(parseFixture('a'), 'a.pdf');
/** A build level offset typed for one array. */
const withOffset = (doc: Doc, index: number, text: string): Doc => ({ ...doc, offsets: { ...doc.offsets, [index]: text } });
const indexOf = (r: ParseResult, name: string) => r.report.sources.findIndex((s) => s.name === name);

/** A copy of the fixture changed by `edit`, as a newer PDF of the same show would be. */
function newer(name: 'a' | 'e', edit: (r: ParseResult) => void): ParseResult {
  const r = structuredClone(parseFixture(name));
  edit(r);
  return r;
}

describe('what Update from PDF lists', () => {
  it('names the typed items lost with an array the new PDF does not have, and nothing for one that has no typed item', () => {
    let doc = withTitle(docA(), 0, 'Main left');
    doc = withNote(doc, 0, 'Check the pins');
    doc = withOffset(doc, 0, '1.5');
    doc = withExtra(doc, 0, 'front', '25');
    const fresh = newer('a', (r) => {
      r.report.sources = r.report.sources.filter((s) => s.name !== 'KARA II L Main' && s.name !== 'X8 2');
    });
    const lost = updateChanges(doc, fresh, 'new.pdf').filter((c) => c.what === 'Typed items');
    expect(lost).toEqual([
      {
        kind: 'changed',
        array: 'KARA II L Main',
        shownAs: 'Main left',
        what: 'Typed items',
        saved: 'title "Main left", note, build level offset 1.5 m, additional weight (front 25 kg)',
        now: 'lost, because the new PDF has no array of this name',
      },
    ]);
  });

  it('names an Amp IP or an Output typed for an array the new PDF does not have as part of its cable patch', () => {
    const doc = withPatch(docA(), 0, 0, 'ip', '1.12');
    const fresh = newer('a', (r) => {
      r.report.sources = r.report.sources.filter((s) => s.name !== 'KARA II L Main');
    });
    expect(updateChanges(doc, fresh, 'new.pdf').filter((c) => c.what === 'Typed items').map((c) => c.saved)).toEqual(['cable patch (feeder, way, Amp IP and output)']);
  });

  it('adds how far a position or an azimuth moved to the was and now line', () => {
    const fresh = newer('a', (r) => {
      const s = r.report.sources[2]!;
      s.position = { ...s.position!, x: s.position!.x + 0.25, z: s.position!.z - 0.4 };
      s.azimuth = (s.azimuth ?? 0) + 10;
    });
    const changes = updateChanges(docA(), fresh, 'new.pdf').filter((c) => c.difference !== undefined);
    expect(changes.map((c) => [c.what, c.difference])).toEqual([
      ['Position X, Y, Z', 'X +0.25 m, Z -0.40 m'],
      ['Azimuth', '+10 deg'],
    ]);
    expect(changes.every((c) => c.array === 'KARA II L Out')).toBe(true);
  });

  it('turns an azimuth the short way round', () => {
    const fresh = newer('a', (r) => {
      r.report.sources[3]!.azimuth = 175;
    });
    expect(updateChanges(docA(), fresh, 'new.pdf').find((c) => c.what === 'Azimuth')?.difference).toBe('-160 deg');
  });

  it('says when an update splits an exact mirror pair, and what becomes of the weight typed for it', () => {
    const doc = withExtra(docA(), 0, 'front', '40');
    const fresh = newer('a', (r) => {
      r.report.sources[1]!.weights.total = (r.report.sources[1]!.weights.total ?? 0) + 25;
    });
    const split = updateChanges(doc, fresh, 'new.pdf').find((c) => c.what === 'Exact mirror pair');
    expect(split).toMatchObject({
      array: 'KARA II L Main',
      saved: 'one card with KARA II R Main',
      now: 'no longer a pair in the new PDF, so each gets its own card. The additional weight typed for the pair (front 40 kg) stays with KARA II L Main only, and KARA II R Main has none',
    });
  });

  it('says when an update forms a new pair', () => {
    const odd = newer('a', (r) => {
      r.report.sources[1]!.weights.total = (r.report.sources[1]!.weights.total ?? 0) + 25;
    });
    const doc = newDoc(odd, 'a.pdf');
    const formed = updateChanges(doc, parseFixture('a'), 'new.pdf').find((c) => c.what === 'Exact mirror pair');
    expect(formed).toMatchObject({ array: 'KARA II L Main', saved: 'its own card', now: 'a pair with KARA II R Main in the new PDF, so one card shows both' });
  });

  it('lists an auto cable pick that moves, with where it was and where it stands now', () => {
    const base = newDoc(parseFixture('e'), 'e.pdf');
    const a = indexOf(base.result, 'YZ Sym of YZ Sym of Left');
    const b = indexOf(base.result, 'Copy of YZ Sym of Left');
    const doc = withCablePicks(base, [{ ...newCablePick(), a: { array: a, pickup: 'pair' }, b: { array: b, pickup: 'pair' } }]);
    const fresh = newer('e', (r) => {
      for (const p of r.report.sources[a]!.pickups) p.at = { ...p.at, x: p.at.x + 1 };
    });
    const moved = updateChanges(doc, fresh, 'new.pdf').filter((c) => c.what === 'Auto cable pick CP1 position');
    expect(moved).toHaveLength(1);
    expect(moved[0]!.saved).toMatch(/^-?[\d.]+, -?[\d.]+$/);
    expect(moved[0]!.now).not.toBe(moved[0]!.saved);
    expect(moved[0]!.difference).toMatch(/^(X|Y) [+-]\d+\.\d\d m/);
  });

  it('lists nothing for a PDF that matches the file', () => {
    expect(updateChanges(docA(), parseFixture('a'), 'a.pdf')).toEqual([]);
  });
});

describe('treating an array that went and an array that came as one', () => {
  const renamedFresh = () =>
    newer('a', (r) => {
      r.report.sources[0]!.name = 'KARA II L Main v2';
    });
  const typed = () => withExtra(withOffset(withNote(withTitle(docA(), 0, 'Main left'), 0, 'Check the pins'), 0, '1.5'), 0, 'front', '25');

  it('offers each pair with the same enclosure models and count, and not an array that was deleted or has other models', () => {
    const doc = typed();
    expect(offeredRenames(doc, renamedFresh())).toEqual([{ from: 0, to: 0, fromName: 'KARA II L Main', toName: 'KARA II L Main v2' }]);
    const other = newer('a', (r) => {
      r.report.sources[0]!.name = 'KARA II L Main v2';
      r.report.sources[0]!.cabinets = r.report.sources[0]!.cabinets.slice(1);
    });
    expect(offeredRenames(doc, other)).toEqual([]);
    expect(offeredRenames({ ...doc, deleted: { 0: true } }, renamedFresh())).toEqual([]);
  });

  it('carries the typed items to the new array by a rename when chosen, and leaves them behind when not', () => {
    const doc = typed();
    const fresh = renamedFresh();
    const [pair] = offeredRenames(doc, fresh);
    const kept = updatedFrom(doc, fresh, 'new.pdf', [pair!]);
    expect(kept.doc.titles[0]).toBe('Main left');
    expect(kept.doc.notes[0]).toBe('Check the pins');
    expect(kept.doc.offsets[0]).toBe('1.5');
    expect(kept.doc.extras[0]?.front).toBe('25');
    expect(kept.notice).toContain('Main left is now KARA II L Main v2.');
    const left = updatedFrom(doc, fresh, 'new.pdf', []);
    expect(left.doc.titles[0]).toBeUndefined();
    expect(left.doc.extras[0]).toBeUndefined();
  });

  it('lists the array as the same one, figure by figure, not as removed and added, when chosen', () => {
    const doc = typed();
    const fresh = renamedFresh();
    const [pair] = offeredRenames(doc, fresh);
    const before = updateChanges(doc, fresh, 'new.pdf');
    expect(before.some((c) => c.kind === 'removed' && c.what === 'Array')).toBe(true);
    expect(before.some((c) => c.what === 'Typed items')).toBe(true);
    const after = updateChanges(doc, fresh, 'new.pdf', [pair!]);
    expect(after.some((c) => c.what === 'Array')).toBe(false);
    expect(after.some((c) => c.what === 'Typed items')).toBe(false);
  });

  it('is never done to a read-only file, which must be given a new revision first', () => {
    const doc: Doc = { ...typed(), locked: true };
    const fresh = renamedFresh();
    const [pair] = offeredRenames(doc, fresh);
    const out = updatedFrom(doc, fresh, 'new.pdf', [pair!]);
    expect(out.doc).toBe(doc);
    expect(out.notice).toBe('');
  });
});

describe('an array the file deleted', () => {
  it('forms no pair when the update brings it back, as the pair was in the report already', () => {
    const doc = withDeleted(newDoc(parseFixture('a'), 'a.pdf'), indexOf(parseFixture('a'), 'KARA II L Main'), true);
    expect(updateChanges(doc, parseFixture('a'), 'new.pdf').filter((c) => c.what === 'Exact mirror pair')).toEqual([]);
  });
});
