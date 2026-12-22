import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Change } from '../engine/compare';
import { parseFixture } from '../testing/fixtures';
import { CompareDialog } from './CompareDialog';
import { newDoc } from './document';
import { JobForm } from './JobForm';
import { NotesPanel } from './NotesPanel';

const doc = () => newDoc(parseFixture('a'), 'a.pdf');
const noop = () => {};

describe('JobForm status and revision', () => {
  it('offers every status and explains the lock', () => {
    const html = renderToStaticMarkup(<JobForm doc={doc()} locked={false} onJob={noop} onStatus={noop} onRevision={noop} onApproval={noop} />);
    for (const label of ['Draft', 'Issued']) expect(html).toContain(`>${label}</option>`);
    expect(html).not.toContain('Approved</option>');
    expect(html).not.toContain('Superseded</option>');
    expect(html).toContain('An Issued file is read-only.');
    expect(html).toContain('Free text, up to 20 characters, such as Rev 3 or Option 2.');
    expect(html).not.toContain('disabled');
  });

  it('disables every field of a locked file', () => {
    const html = renderToStaticMarkup(<JobForm doc={doc()} locked onJob={noop} onStatus={noop} onRevision={noop} onApproval={noop} />);
    // The origin note, the side labels and the ground offset moved out of this form, and the show notes have their own panel.
    expect(html.match(/disabled=""/g)).toHaveLength(10);
  });

  it('offers a name and a date for the approval, and says the status is not a rigging approval', () => {
    const d = doc();
    d.approvedBy = 'Sam Example';
    d.approvedOn = '2026-10-23';
    const html = renderToStaticMarkup(<JobForm doc={d} locked={false} onJob={noop} onStatus={noop} onRevision={noop} onApproval={noop} />);
    expect(html).toContain('Approved by (person or department)');
    expect(html).toContain('value="Sam Example"');
    expect(html).toContain('maxLength="60"');
    expect(html).toContain('value="2026-10-23"');
    expect(html).toContain('The status is set by whoever made the sheet and is not a rigging approval.');
  });

  it('shows the revision that was typed', () => {
    const d = doc();
    d.revision = 'Rev B';
    expect(renderToStaticMarkup(<JobForm doc={d} locked={false} onJob={noop} onStatus={noop} onRevision={noop} onApproval={noop} />)).toContain('value="Rev B"');
    expect(renderToStaticMarkup(<JobForm doc={d} locked={false} onJob={noop} onStatus={noop} onRevision={noop} onApproval={noop} />)).toContain('maxLength="20"');
  });
});

describe('CompareDialog', () => {
  const changes: Change[] = [
    { kind: 'changed', array: 'KARA II L Main', what: 'Total weight', saved: '414.2', now: '420' },
    { kind: 'added', array: 'New array', what: 'Array', saved: null, now: 'in the new PDF' },
    { kind: 'removed', array: 'Old array', what: 'Array', saved: 'in the saved file', now: null },
    { kind: 'restored', array: 'Gone array', what: 'Array', saved: 'deleted in this file', now: 'in the new PDF, so it comes back' },
    { kind: 'changed', array: null, what: 'Report date', saved: '2026/10/21', now: '2026/10/22' },
  ];
  const html = renderToStaticMarkup(<CompareDialog changes={changes} sourceName="new.pdf" onUpdate={noop} onKeep={noop} />);

  it('says what differs, with a word for each kind of change', () => {
    expect(html).toContain('new.pdf differs from this file in 5 places');
    for (const word of ['CHANGED', 'ADDED', 'REMOVED', 'RESTORED']) expect(html).toContain(word);
    expect(html).toContain('KARA II L Main: ');
    expect(html).toContain('was <q>414.2</q>, now <q>420</q>');
  });

  it('offers to update or keep as saved', () => {
    expect(html).toContain('Update from new PDF');
    expect(html).toContain('Keep as saved');
  });

  it('says it keeps what was typed', () => {
    expect(html).toContain('Your show details, build level offsets, titles, notes, plot symbols, additional weights and cable patches (feeder, way, Amp IP and output) are kept');
    expect(html).toContain('An array you deleted comes back if the new PDF has it');
  });

  it('tells a position or azimuth that moved by how far, and offers each renamed array as a tick box that starts unticked', () => {
    const moved: Change[] = [{ kind: 'changed', array: 'A', what: 'Azimuth', saved: '0', now: '10', difference: '+10 deg' }];
    const offered = [{ from: 3, to: 5, fromName: 'Old left', toName: 'New left' }];
    const out = renderToStaticMarkup(<CompareDialog changes={moved} sourceName="n.pdf" offered={offered} chosen={[]} onChoose={noop} onUpdate={noop} onKeep={noop} />);
    expect(out).toContain('was <q>0</q>, now <q>10</q> (+10 deg)');
    expect(out).toContain('data-testid="rename-offer"');
    expect(out).toMatch(/<input type="checkbox"\/?>? ?(?:[^>]*)\/?> Treat Old left as New left/);
    expect(out).not.toMatch(/checked/);
    const ticked = renderToStaticMarkup(<CompareDialog changes={moved} sourceName="n.pdf" offered={offered} chosen={[3]} onChoose={noop} onUpdate={noop} onKeep={noop} />);
    expect(ticked).toMatch(/checked/);
    expect(html).not.toContain('rename-offer');
  });

  it('lists at most 60 differences and says how many more', () => {
    const many: Change[] = Array.from({ length: 75 }, (_, i) => ({ kind: 'changed', array: 'A', what: `Item ${i}`, saved: '1', now: '2' }));
    const big = renderToStaticMarkup(<CompareDialog changes={many} sourceName="n.pdf" onUpdate={noop} onKeep={noop} />);
    expect(big.match(/<li>/g)).toHaveLength(60);
    expect(big).toContain('and 15 more');
  });
});

describe('NotesPanel', () => {
  it('has its own Notes heading, a labelled box and a count, and is not part of the show details', () => {
    const d = doc();
    d.job = { ...d.job, notes: 'Load in at 08:00.' };
    const html = renderToStaticMarkup(<NotesPanel doc={d} locked={false} onJob={noop} />);
    expect(html).toContain('<h2 id="show-notes-heading">Notes</h2>');
    expect(html).toContain('Load in at 08:00.');
    expect(html).toContain('17 of 500 characters');
    expect(html).not.toContain('disabled');
    expect(renderToStaticMarkup(<JobForm doc={d} locked={false} onJob={noop} onStatus={noop} onRevision={noop} onApproval={noop} />)).not.toContain('Load in at 08:00.');
  });

  it('is read-only on a locked file', () => {
    expect(renderToStaticMarkup(<NotesPanel doc={doc()} locked onJob={noop} />)).toContain('disabled=""');
  });
});
