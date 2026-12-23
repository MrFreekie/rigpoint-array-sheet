// Renders components to HTML on the server and checks what a person would read.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ratingFlags, ratingLookup } from '../engine/markers';
import { arrayWeights, flySheetColumn, riggingFixations, riggingRows } from '../engine/sheet';
import type { Problem } from '../engine/types';
import { parseFixture } from '../testing/fixtures';
import { App } from './App';
import { ArrayCard } from './ArrayCard';
import { ProblemsPanel, ReadOkChip } from './ProblemsPanel';
import { PlotSvg } from '../print/PlotSvg';
import { plotContent } from '../print/plot-input';
import { layoutPlotPages, PRINT_PALETTE, SCREEN_PALETTE } from '../print/plot-layout';
import { estimateWidth } from '../print/array-image';
import { RiggingPlotPreview, PLOT_DEVELOPMENT_NOTE } from './RiggingPlotPreview';
import { ORIGIN_MAX } from '../schema/array-file';
import { newDoc, withOnPlot, type Doc } from './document';
import { sheetModel } from './sheet-model';
import { RiggingSummary } from './RiggingSummary';

const a = parseFixture('a').report.sources;
const b = parseFixture('b').report.sources;
const byName = (list: typeof a, name: string) => list.find((s) => s.name === name)!;

const card = (name: string, list = a, extra: Partial<Parameters<typeof ArrayCard>[0]> = {}) =>
  renderToStaticMarkup(
    <ArrayCard column={flySheetColumn(byName(list, name))} weights={arrayWeights(byName(list, name).weights.total, [])} offsetText="" offsetBad={false} onOffset={() => {}} titleText="" reportName={name} onTitle={() => {}} note="" onNote={() => {}} printed onPrinted={() => {}} onPlot onOnPlot={() => {}} markers={{ front: { shape: 'one' }, rear: { shape: 'one' } }} onMarker={() => {}} extras={{ front: '', rear: '' }} onExtra={() => {}} depth="" onDepth={() => {}} symbolValues={{ two: '2 t', one: '1 t', half: '0.5 t', quarter: '0.25 t' }} ampShow patch={[]} onPatch={() => {}} carts={{ breaks: [], manual: false, groups: [flySheetColumn(byName(list, name)).rows.length], counts: [], forced: [] }} onCartBreak={() => {}} onCartReset={() => {}} startEditing {...extra} />,
  );

describe('ArrayCard', () => {
  it('has a box for the additional weight of each pickup, disabled on a read-only file', () => {
    const one = card('KARA II L Main');
    expect(one).toContain('Additional weight (kg)');
    expect(one).not.toContain('Additional weight, front pickup');
    const pair = card('FL KARA II L', b);
    expect(pair).toContain('Additional weight, front pickup (kg)');
    expect(pair).toContain('Additional weight, rear pickup (kg)');
    expect(pair.match(/Optional\. Added to this pickup/g)).toHaveLength(1);
    const field = (html: string) => /<input[^>]*id="[^"]*"[^>]*value="7"[^>]*>/.exec(html)?.[0] ?? '';
    const typed = card('KARA II L Main', a, { extras: { front: '7', rear: '7' } });
    expect(field(typed)).toContain('value="7"');
    expect(field(typed)).not.toContain('disabled');
    expect(field(card('KARA II L Main', a, { extras: { front: '7', rear: '7' }, locked: true }))).toContain('disabled');
  });

  it('turns a number box red with a message that quotes what was typed, from what the box holds', () => {
    const q = (t: string) => t.replace(/"/g, '&quot;');
    for (const typed of ['12,5', '12.5 kg', '1,250', '1e3', '-5']) {
      const html = card('KARA II L Main', a, { extras: { front: typed, rear: '' } });
      expect(html, typed).toContain(q(`"${typed}" cannot be used. Type digits and a point only, in kilograms, such as 12.5. This box counts as blank.`));
      expect(html).toContain('aria-invalid="true"');
      expect(html).toContain('role="alert"');
    }
    expect(card('KARA II L Main', a, { extras: { front: '100001', rear: '' } })).toContain(q('"100001" is outside the limit (0 to 100000 kg). This box counts as blank.'));
    const depth = card('KARA II L Main', a, { depth: '21' });
    expect(depth).toContain(q('"21" is outside the limit (above 0 and up to 20 m). This box counts as blank.'));
    expect(card('KARA II L Main', a, { depth: '1,5' })).toContain(q('"1,5" cannot be used. Type digits and a point only, in metres, such as 1.25.'));
    for (const fine of ['', '12.5', '0', '100000']) {
      const html = card('KARA II L Main', a, { extras: { front: fine, rear: '' } });
      expect(html, fine).not.toContain('cannot be used');
      expect(html).not.toContain('outside the limit');
      expect(html).not.toContain('aria-invalid="true"');
    }
  });

  it('asks for a check beside a figure over the soft limit, which is used: not red, not an alert, tied to the box', () => {
    const soft = (html: string, text: string) => {
      const id = /id="([^"]*-check)"/.exec(html)?.[1];
      expect(id, text).toBeDefined();
      expect(html).toMatch(new RegExp(`aria-describedby="[^"]*${id}`));
      expect(html).toContain(`role="status" class="field-check"`);
      expect(html).toContain(text);
      expect(html).not.toContain('aria-invalid="true"');
      expect(html).not.toContain('role="alert"');
    };
    soft(card('KARA II L Main', a, { extras: { front: '2000.01', rear: '' } }), 'That is more than 2000 kg. Check it is right. It is used.');
    soft(card('KARA II L Main', a, { offsetText: '-20.01' }), 'That is more than 20 m either way. Check it is right. It is used.');
    for (const fine of ['2000', '100', '']) expect(card('KARA II L Main', a, { extras: { front: fine, rear: '' } }), fine).not.toContain('Check it is right');
    expect(card('KARA II L Main', a, { depth: '20' })).not.toContain('Check it is right');
    // Over the hard limit it is red and says it counts as blank, and the soft message is not there as well.
    const hard = card('KARA II L Main', a, { extras: { front: '100001', rear: '' } });
    expect(hard).toContain('aria-invalid="true"');
    expect(hard).not.toContain('Check it is right');
    const offset = card('KARA II L Main', a, { offsetText: '1000.01', offsetBad: true });
    expect(offset).toContain('&quot;1000.01&quot; is outside the limit (-1000 to 1000 m). The heights are hidden until it is fixed.');
    expect(offset).not.toContain('Check it is right');
  });

  it('names the pickups left and right in the Edit box, and on the card, when the report does', () => {
    const plain = byName(b, 'FL KARA II L');
    const sided = { ...plain, pickups: plain.pickups.map((p) => ({ ...p, side: p.which === 'front' ? ('left' as const) : ('right' as const) })) };
    const html = card(sided.name, [sided]);
    for (const text of ['Plot symbol, left pickup', 'Plot symbol, right pickup', 'Additional weight, left pickup (kg)', 'Additional weight, right pickup (kg)', 'Left motor load', 'Right motor load', 'Left ', 'Right ']) expect(html).toContain(text);
    expect(html).toContain('Pickup to max depth (m)');
    for (const text of ['front pickup', 'rear pickup', 'Front motor load', 'Rear motor load', 'Rear pickup to max depth']) expect(html).not.toContain(text);
    expect(card(plain.name, b)).toContain('Rear pickup to max depth (m)');
  });

  it('labels the rows of a stack laid out in columns', () => {
    const html = card('SB28 L', parseFixture('d').report.sources);
    expect(html).toContain('Col #');
    expect(html).toContain('C1 #1');
    expect(html).toContain('C2 #1');
  });

  it('counts the Y of the fixations from the added X axis when it is the origin, and names it', () => {
    const html = card('KARA II 2', parseFixture('e').report.sources, { xAxis: { y: -2, label: 'DSE', origin: true } });
    expect(html).toContain('Fixations, X/Y from DSE');
    expect(html).not.toContain('Fixations from Soundvision origin');
    for (const text of ['>6.6<', '>5.9<', '>-2.84<']) expect(html).toContain(text);
    const shown = card('KARA II 2', parseFixture('e').report.sources, { xAxis: { y: -2, label: 'DSE', origin: false } });
    expect(shown).toContain('Fixations from Soundvision origin');
  });

  it('shows the fixations of a stacked array as the report prints them, under the facts', () => {
    const html = card('KARA II 2', parseFixture('e').report.sources);
    expect(html).toContain('Fixation positions of KARA II 2');
    for (const text of ['Fixations', 'X (m)', 'Y (m)', 'Z (m)', 'Fr', 'Fl', 'Rr', 'Rl', '-2.84', '-2.16', '4.6', '3.9']) expect(html).toContain(text);
    expect(html.indexOf('Azimuth')).toBeLessThan(html.indexOf('Fixations'));
    expect(card('KS28 4', parseFixture('e').report.sources)).not.toContain('Fixations');
    expect(card('KARA II L Main')).not.toContain('Fixations');
  });

  it('draws fixations that share a name, and cuts a very long name', () => {
    const sources = structuredClone(parseFixture('e').report.sources);
    const fill = sources.find((s) => s.name === 'KARA II 2')!;
    fill.fixations = [
      { name: 'Fr', at: { x: 1, y: 2, z: 3 } },
      { name: 'Fr', at: { x: 4, y: 5, z: 6 } },
      { name: 'F'.repeat(60), at: { x: 7, y: 8, z: 9 } },
    ];
    const html = card('KARA II 2', sources);
    expect(html.match(/<th scope="row" class="left" title=/g)).toHaveLength(3);
    expect(html).toContain(`>${'F'.repeat(11)}…</th>`);
  });

  it('shows a flown array as the report states it', () => {
    const html = card('KARA II L Main');
    expect(html).toContain('KARA II L Main');
    expect(html).toContain('MAINS');
    expect(html).toContain('414.2 kg');
    expect(html).toContain('M-BUMP+MBAR hole A / 6');
    expect(html).toContain('Frame/Bar Hole');
    expect(html).not.toContain('Front 6');
    expect(html).toContain('90 On');
    expect(html).not.toContain('Rear motor load');
  });

  it('shows both motor loads for a two-motor array', () => {
    const html = card('FL KARA II L', b);
    expect(html).toContain('182.7 kg');
    expect(html).toContain('52.7 kg');
    expect(html).toContain('Front 16, Rear 0');
  });

  it('puts a word on every Soundvision warning', () => {
    const html = card('SB28 L Front');
    expect(html).toContain('WARNING');
    expect(html).toContain('CAUTION');
    expect(html).toContain('Tipping hazard');
    expect(html).toContain('L-Acoustics recommends securing the array to the ground.');
  });

  it('leaves out the Angle and Panflex columns when the report has none', () => {
    const html = card('X8 2');
    expect(html).not.toContain('>Angle<');
    expect(html).not.toContain('>Panflex<');
  });

  it('lists a stack in report order, top first', () => {
    const html = card('GS KARA II L', b);
    expect(html.indexOf('<th scope="row">6</th>')).toBeLessThan(html.indexOf('<th scope="row">1</th>'));
  });

  it('explains a bad own offset', () => {
    const own = card('X8 2', a, { offsetText: 'x', offsetBad: true });
    expect(own).toContain('&quot;x&quot; cannot be used. Type digits and a point only, in metres, such as 0.3. The heights are hidden until it is fixed.');
    expect(own).toContain('aria-invalid="true"');
    expect(card('X8 2', a, { offsetText: '1,5', offsetBad: true })).toContain('&quot;1,5&quot; cannot be used');
    expect(card('X8 2', a, { offsetText: '0.3' })).not.toContain('cannot be used');
    expect(card('X8 2', a, { offsetText: '' })).not.toContain('cannot be used');
    expect(own).toContain('The build level offset cannot be used, so the heights are hidden.');
    expect(card('X8 2')).not.toContain('field-error');
  });

  it('says Also mirrored with and the name of the other array, and nothing else', () => {
    const covers = card('KARA II L Main', a, { coversMirror: 'KARA II R Main' });
    expect(covers).toContain('Also mirrored with: KARA II R Main');
    expect(covers).not.toContain('exact left-right');
    expect(covers).not.toContain('not shown separately');
    const mirror = card('KARA II R Main', a, { mirrorOf: 'KARA II L Main' });
    expect(mirror).toContain('Also mirrored with: KARA II L Main');
    expect(mirror).not.toContain('tag-mirror');
    expect(mirror).not.toContain('exact left-right');
    expect(card('KARA II L Main')).not.toContain('Also mirrored');
  });

  it('has a print checkbox, ticked when the array is chosen', () => {
    expect(card('X8 2')).toMatch(/<input type="checkbox" checked=""[^>]*\/><span>Print this array<\/span>/);
    const off = card('X8 2', a, { printed: false });
    expect(off).toContain('Print this array');
    expect(off).not.toMatch(/checked=""[^>]*\/><span>Print this array/);
  });

  it('has an Include on rigging plot checkbox beside it, ticked unless the array is left off', () => {
    expect(card('X8 2')).toMatch(/<input type="checkbox" checked=""[^>]*\/><span>Include on rigging plot<\/span>/);
    const off = card('X8 2', a, { onPlot: false });
    expect(off).toContain('Include on rigging plot');
    expect(off).not.toMatch(/checked=""[^>]*\/><span>Include on rigging plot/);
  });

  it('labels the offset field', () => {
    expect(card('X8 2')).toContain('Build level offset (m)');
  });
});

describe('ProblemsPanel', () => {
  it('says READ OK in the header chip, and shows no banner, when nothing was found', () => {
    expect(renderToStaticMarkup(<ProblemsPanel problems={[]} ok />)).toBe('');
    const chip = renderToStaticMarkup(<ReadOkChip />);
    expect(chip).toContain('READ OK');
    expect(chip).toContain('understood');
  });

  it('lists checks with the array name and the word CHECK', () => {
    const problems: Problem[] = [{ level: 'check', source: 'KARA II L Main', message: 'A line was not understood.' }];
    const html = renderToStaticMarkup(<ProblemsPanel problems={problems} ok />);
    expect(html).toContain('1 thing to check against the PDF');
    expect(html).toContain('CHECK');
    expect(html).toContain('KARA II L Main: ');
    expect(html).toContain('role="status"');
  });

  it('is an alert and says the sheet is not shown when there is an error', () => {
    const problems: Problem[] = [
      { level: 'check', source: null, message: 'Minor.' },
      { level: 'error', source: null, message: 'Units are wrong.' },
    ];
    const html = renderToStaticMarkup(<ProblemsPanel problems={problems} ok={false} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('This report cannot be relied on');
    expect(html).toContain('The sheet is not shown');
    expect(html.indexOf('ERROR')).toBeLessThan(html.indexOf('CHECK'));
  });
});

describe('RiggingSummary', () => {
  it('has no line about the carts of the system', () => {
    expect(renderToStaticMarkup(<RiggingSummary rows={riggingRows(b)} />)).not.toContain('Carts in the system');
  });

  it('lists each pickup with its position and load', () => {
    const html = renderToStaticMarkup(<RiggingSummary rows={riggingRows(b)} />);
    expect(html).toContain('FL KARA II L');
    expect(html).toContain('>Front<');
    expect(html).toContain('>Rear<');
    expect(html).toContain('182.7');
    expect(html).toContain('3.08');
  });

  it('no longer carries the show notes, which have their own panel below the summary', () => {
    const html = renderToStaticMarkup(<RiggingSummary rows={riggingRows(b)} />);
    expect(html).not.toContain('show-notes');
    expect(html).not.toContain('Notes:');
  });

  it('names only pickups in its line when the report states no fixations, and shows no fixation table', () => {
    const html = renderToStaticMarkup(<RiggingSummary rows={riggingRows(b)} fixations={riggingFixations(b)} />);
    expect(html).not.toContain('rigging-fixations');
  });

  it('lists the fixations of report E under the pickups, with the line that covers both', () => {
    const e = parseFixture('e').report.sources;
    const html = renderToStaticMarkup(<RiggingSummary rows={riggingRows(e)} fixations={riggingFixations(e)} />);
    expect(html).toContain('rigging-fixations');
    expect(html).toContain('>Fixation<');
    expect(html).toContain('<td>Fr</td><td class="n">-2.84</td><td class="n">4.6</td><td class="n">1</td>');
    expect(html.match(/<td>Fr<\/td>/g)).toHaveLength(riggingFixations(e).filter((f) => f.name === 'Fr').length);
    expect(html.indexOf('Pickup positions')).toBeLessThan(html.indexOf('Fixation positions'));
  });

  it('shows the rating beside the load, with a red warning sign in the rating of a pickup over it, and no sentence about it', () => {
    const c = parseFixture('c').report.sources;
    const rows = riggingRows(c, undefined, undefined, undefined, undefined, ratingLookup(ratingFlags(c, () => '1 t')));
    const over = rows.filter((r) => r.over);
    const html = renderToStaticMarkup(<RiggingSummary rows={rows} />);
    expect(html).toContain('>Rating (symbol, Settings)</th>');
    expect(html.match(/<span class="rating-over"[^>]*><svg class="rating-sign"/g)).toHaveLength(over.length);
    expect(html).toContain(`<td class="n">${over[0]!.load}</td>`);
    expect(html).not.toContain('OVER');
    expect(html).not.toContain('rigging-rating-note');
    const none = renderToStaticMarkup(<RiggingSummary rows={riggingRows(c, undefined, undefined, undefined, undefined, ratingLookup(ratingFlags(c, () => '100 t')))} />);
    expect(none).not.toContain('rating-over');
    expect(none).toContain('<td class="n">100 t</td>');
  });

  it('says plainly that a symbol it cannot read gives no flag', () => {
    const c = parseFixture('c').report.sources;
    const html = renderToStaticMarkup(<RiggingSummary rows={riggingRows(c, undefined, undefined, undefined, undefined, ratingLookup(ratingFlags(c, () => 'SWL')))} />);
    expect(html).toContain('No rating flag for a symbol written as &quot;SWL&quot;');
    expect(html).not.toContain('rating-over');
  });

  it('says so when there is nothing to list', () => {
    expect(renderToStaticMarkup(<RiggingSummary rows={[]} />)).toContain('No flown array in this report has a pickup position');
  });
});

describe('App', () => {
  it('starts on the open-a-report screen and promises nothing it does not do', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('Open a Soundvision report');
    expect(html).toContain('it does not calculate loads or test whether a rig is safe');
    // The rating sentences are the owner's approved ones, as the small print has them, and nothing says the app checks ratings.
    expect(html).toContain('It prints the rating you type for each pickup symbol beside the load, and flags a pickup when the report&#x27;s total array weight is over that rating.');
    expect(html).toContain('The flag is a design guide only, not a check of the rig and not a working load limit.');
    expect(html).not.toContain('check ratings');
    expect(html).toContain('Nothing is uploaded');
  });
});

describe('rigging plot', () => {
  const doc = newDoc(parseFixture('c'), 'c.pdf');
  const page = layoutPlotPages({ ...plotContent(doc, sheetModel(doc, false))!, footer: () => 'footer' }, estimateWidth)[0]!;

  it('draws the page as plain SVG, with the screen colours on screen and a quarter turn in print', () => {
    const screen = renderToStaticMarkup(<PlotSvg page={page} palette={SCREEN_PALETTE} />);
    expect(screen).toContain('viewBox="0 0 284 198"');
    expect(screen).toContain('stroke="#d00000"');
    expect(screen).not.toContain('foreignObject');
    const print = renderToStaticMarkup(<PlotSvg page={page} palette={PRINT_PALETTE} rotated />);
    expect(print).toContain('viewBox="0 0 198 284"');
    expect(print).toContain('matrix(0 -1 1 0 0 284)');
    expect(print).not.toContain('#d00000');
    expect(print).not.toContain('#0a8a0a');
  });

  it('shows the under development note above the plot', () => {
    const html = renderToStaticMarkup(<RiggingPlotPreview doc={doc} model={sheetModel(doc, false)} locked={false} onJob={() => {}} onPlotPrinted={() => {}} onPlotShow={() => {}} onUnderlay={() => {}} onLayer={() => {}} onCablePicks={() => {}} onCustomPoints={() => {}} onCableBridges={() => {}} plotExport={{ footer: () => '', checks: 0, confirm: () => true }} onPrintPlot={null} onDownloadPlotPdf={null} />);
    expect(html).toContain(PLOT_DEVELOPMENT_NOTE);
    expect(html).toContain('data-testid="plot-svg"');
  });
});

describe('the controls under the rigging plot', () => {
  const preview = (d: Doc, locked = false) =>
    renderToStaticMarkup(<RiggingPlotPreview doc={d} model={sheetModel(d, false)} locked={locked} onJob={() => {}} onPlotPrinted={() => {}} onPlotShow={() => {}} onUnderlay={() => {}} onLayer={() => {}} onCablePicks={() => {}} onCustomPoints={() => {}} onCableBridges={() => {}} plotExport={{ footer: () => '', checks: 0, confirm: () => true }} onPrintPlot={null} onDownloadPlotPdf={null} />);

  it('hold Show position and Show outlines, with only the outlines ticked on a new document, and still switched on for a read-only file', () => {
    const d = newDoc(parseFixture('a'), 'a.pdf');
    const on = preview(d);
    expect(on).toMatch(/<input type="checkbox"(?! checked)[^>]*\/><span>Show position/);
    expect(on).toMatch(/<input type="checkbox" checked=""[^>]*\/><span>Show outlines/);
    const hidden = preview({ ...d, plotShow: { position: false, outlines: false } });
    expect(hidden).toMatch(/<input type="checkbox"(?! checked)[^>]*\/><span>Show position/);
    expect(hidden).toMatch(/<input type="checkbox"(?! checked)[^>]*\/><span>Show outlines/);
    expect(preview(d, true)).not.toMatch(/<input type="checkbox"[^>]*disabled[^>]*\/><span>Show (position|outlines)/);
  });

  it('hold the Origin (P0) note with its limit', () => {
    const d = newDoc(parseFixture('a'), 'a.pdf');
    d.job.origin = 'Iron Line';
    const out = preview(d);
    expect(out).toContain('data-testid="plot-controls"');
    expect(out).toContain('Origin (P0)');
    expect(out).toContain('value="Iron Line"');
    expect(out).toContain(`maxLength="${ORIGIN_MAX}"`);
  });

  it('hold no offset for every array: the build level offset is typed for each array only', () => {
    const d = newDoc(parseFixture('a'), 'a.pdf');
    d.offsets[0] = '0.3';
    const out = preview(d);
    expect(out).not.toContain('Ground offset');
    expect(out).not.toContain('Build level offset');
    expect(out).not.toContain('value="0.3"');
  });

  it('hold a Venue button that opens the venue box, and say what is on', () => {
    const d = newDoc(parseFixture('a'), 'a.pdf');
    const out = preview(d);
    expect(out).toContain('data-testid="venue-button"');
    expect(out).toMatch(/data-testid="venue-button"[^>]*>Venue</);
    expect(out).not.toContain('The side labels are in Settings.');
    expect(out).not.toContain('and the venue under the plot are in Settings');
  });

  it('switch the two fields off on a read-only file, and keep Print rigging plot and Download DXF with them', () => {
    const d = newDoc(parseFixture('a'), 'a.pdf');
    const open = preview(d);
    expect(open).not.toMatch(/disabled=""[^>]*placeholder="e\.g\. DSE/);
    const out = preview(d, true);
    expect(out).toMatch(/<input[^>]*disabled=""[^>]*placeholder="e\.g\. DSE/);
    expect(out).toContain('Print rigging plot');
    expect(out).toContain('Download DXF');
  });

  it('are still there, with Print rigging plot switched off, when no array is on the plot', () => {
    let d = newDoc(parseFixture('a'), 'a.pdf');
    d.result.report.sources.forEach((_, i) => (d = withOnPlot(d, i, false)));
    const out = renderToStaticMarkup(<RiggingPlotPreview doc={d} model={sheetModel(d, true)} locked={false} onJob={() => {}} onPlotPrinted={() => {}} onPlotShow={() => {}} onUnderlay={() => {}} onLayer={() => {}} onCablePicks={() => {}} onCustomPoints={() => {}} onCableBridges={() => {}} plotExport={{ footer: () => '', checks: 0, confirm: () => true }} onPrintPlot={null} onDownloadPlotPdf={null} />);
    expect(out).toContain('No array is on the plot');
    expect(out).toContain('Origin (P0)');
    expect(out).not.toContain('Ground offset');
    expect(out).not.toContain('Build level offset');
    expect(out).toMatch(/disabled=""[^>]*\/><span>Print rigging plot/);
    expect(out).not.toContain('Download DXF');
  });
});

describe('ArrayCard delete button', () => {
  it('is there when the file can be changed, and named for its array', () => {
    const html = card('KARA II L Main', a, { onDelete: () => {} });
    const button = /<button[^>]*delete-button[^>]*>.*?<\/button>/.exec(html)?.[0] ?? '';
    expect(button).toContain('title="Delete array"');
    expect(button).toContain('aria-label="Delete KARA II L Main"');
    expect(button).toContain('<svg');
    expect(button.replace(/<[^>]*>/g, '')).toBe('');
    expect(html.indexOf('delete-button')).toBeLessThan(html.indexOf('class="card-sub"'));
  });

  it('is not offered on a read-only file', () => {
    expect(card('KARA II L Main', a, { locked: true })).not.toContain('Delete array');
  });
});

describe('ArrayCard Way column', () => {
  it('has a Feeder and no Way on an L Series array, and both on any other', () => {
    const column = flySheetColumn(byName(a, 'KARA II L Main'));
    const lSeries = card('KARA II L Main', a, { column: { ...column, rows: column.rows.map((r) => ({ ...r, type: 'L2' })) } });
    expect(lSeries).toContain('>Feeder</th>');
    expect(lSeries).toContain('aria-label="Feeder, enclosure 1 of');
    expect(lSeries).not.toContain('>Way</th>');
    expect(lSeries).not.toContain('aria-label="Way, enclosure');
    const other = card('KARA II L Main');
    expect(other).toContain('>Way</th>');
    expect(other).toContain('aria-label="Way, enclosure 1 of');
  });
});

describe('ArrayCard edit pop-out', () => {
  it('shows a pencil button and none of the entry fields until it is opened', () => {
    const closed = card('KARA II L Main', a, { startEditing: false });
    expect(closed).toContain('aria-label="Edit KARA II L Main"');
    for (const t of ['Card title', 'Notes for the crew', 'Build level offset (m)', 'Additional weight (kg)', 'Plot symbol']) expect(closed).not.toContain(t);
    const open = card('KARA II L Main');
    for (const t of ['Edit KARA II L Main', 'Card title', 'Notes for the crew', 'Build level offset (m)', 'Additional weight (kg)', 'Plot symbol']) expect(open).toContain(t);
  });

  it('keeps a bad ground offset visible on the card while the pop-out is closed', () => {
    expect(card('KARA II L Main', a, { startEditing: false, offsetBad: true })).toContain('Open Edit to fix it');
  });
});

describe('ArrayCard title and notes', () => {
  it('has a card title field with the report name as its placeholder, and a notes box with a count', () => {
    const html = card('KARA II L Main', a, { note: 'Hang at 2 m' });
    expect(html).toContain('Card title');
    expect(html).toContain('placeholder="KARA II L Main"');
    expect(html).toContain('maxLength="60"');
    expect(html).toContain('Notes for the crew');
    expect(html).toContain('maxLength="300"');
    expect(html).toContain('11 of 300 characters');
    expect(html).not.toContain('Soundvision name:');
  });

  it('says what Soundvision calls an array once it has a title of its own', () => {
    const html = card('KARA II L Main', a, { titleText: 'Main left', reportName: 'KARA II L Main' });
    expect(html).toContain('Soundvision name: KARA II L Main');
  });

  it('disables both fields on a read-only file', () => {
    const open = card('KARA II L Main', a);
    const locked = card('KARA II L Main', a, { locked: true });
    // The symbol picker may disable a shape; the text fields and the title and note boxes are free on an open file.
    expect(open.match(/<(input|textarea)[^>]*disabled/g)).toBeNull();
    expect(locked.match(/disabled=""/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});

describe('ArrayCard plot symbol picker', () => {
  const c = parseFixture('c').report.sources;
  const heavy = c.find((s) => s.pickups.length === 2 && (s.weights.total ?? 0) > 1000)!;
  const pick = (extra: Partial<Parameters<typeof ArrayCard>[0]> = {}) => card(heavy.name, c, extra);
  const options = (html: string) => [...(/<dialog[\s\S]*<\/dialog>/.exec(html)?.[0] ?? '').matchAll(/<option value="(\w+)"( disabled="")?( selected="")?[^>]*>([^<]*)</g)].map((m) => ({ value: m[1]!, disabled: !!m[2], text: m[4]! }));

  it('has one picker for a single pickup and one for each of a pair', () => {
    const html = pick();
    expect(html).toContain('Plot symbol, front pickup');
    expect(html).toContain('Plot symbol, rear pickup');
    const single = c.find((s) => s.pickups.length === 1)!;
    const one = card(single.name, c);
    expect(one).toContain('Plot symbol');
    expect(one).not.toContain('Plot symbol, ');
    const stack = card('KS28 4', parseFixture('e').report.sources);
    expect(stack).not.toContain('Plot symbol');
  });

  it('offers the four shapes with their ratings, all of them always, whatever the weight of the array', () => {
    const first = options(pick()).slice(0, 4);
    expect(first.map((o) => o.value)).toEqual(['two', 'one', 'half', 'quarter']);
    expect(first.map((o) => o.disabled)).toEqual([false, false, false, false]);
    expect(first[0]!.text).toContain('2 t, square with a cross');
    expect(first[1]!.text).toContain('1 t, circle with a cross');
    expect(first[1]!.text).not.toContain('below the total weight');
  });

  it('has no field for a typed value on the card, and names each shape with the value set in Settings', () => {
    const html = pick();
    expect(html).not.toContain('Typed value');
    expect(html).not.toContain('typed text');
    expect(html).not.toContain('stated total weight');
    const set = pick({ symbolValues: { two: '2.5 t', one: '1.5 t', half: '0.4 t', quarter: '0.2 t' } });
    const named = options(set).slice(0, 4);
    expect(named.map((o) => o.text)).toEqual(['2.5 t, square with a cross', '1.5 t, circle with a cross', '0.4 t, triangle with a cross', '0.2 t, diamond with a cross']);
    expect(named.map((o) => o.disabled)).toEqual([false, false, false, false]);
  });

  it('cannot be changed on a read-only file, because the symbol sets the rating flag', () => {
    const locked = pick({ locked: true });
    expect(locked.match(/<select[^>]*disabled/g)?.length).toBeGreaterThan(0);
  });
});

describe('ArrayCard cable patch', () => {
  const rows = byName(a, 'KARA II L Main').cabinets.length;
  const patch = Array.from({ length: rows }, (_, i) => (i === 1 ? { feeder: '1', way: 'A4', ip: '', output: '' as const } : { feeder: '', way: '', ip: '', output: '' as const }));

  it('has a Feeder and a Way text box for every enclosure row, after Panflex, holding at most six characters', () => {
    const html = card('KARA II L Main', a);
    expect(html.match(/<input type="text" class="patch-input"/g)).toHaveLength(2 * rows);
    expect(html.match(/class="patch-input"[^>]*maxLength="6"/g)).toHaveLength(2 * rows);
    expect(html.match(/class="patch-input"[^>]*inputMode="text"/g)).toHaveLength(2 * rows);
    expect(html).not.toContain('patch-hint');
    expect(html).not.toContain('Notes only');
    expect(html).not.toContain('patch-select');
    expect(html.indexOf('>Panflex</th>')).toBeLessThan(html.indexOf('>Feeder</th>'));
    expect(html.indexOf('>Feeder</th>')).toBeLessThan(html.indexOf('>Way</th>'));
    expect(html).toContain('aria-label="Feeder, enclosure 2 of KARA II L Main"');
    expect(html).toContain('aria-label="Way, enclosure 2 of KARA II L Main"');
  });

  it('shows a single digit on its colour chip, and any other text on plain white', () => {
    const html = card('KARA II L Main', a, { patch });
    expect(html).toContain('background-color:#3f1d08');
    expect(html).toContain('value="A4"');
    expect(html).not.toContain('background-color:#ec4444');
    const text = card('KARA II L Main', a, { patch: patch.map((r) => ({ ...r, feeder: r.feeder === '1' ? 'L12' : '' })) });
    expect(text).not.toContain('background-color:#3f1d08');
    expect(text).toContain('value="L12"');
  });

  it('is disabled on a read-only file', () => {
    const locked = card('KARA II L Main', a, { locked: true });
    expect(locked.match(/<input type="text" class="patch-input"[^>]*disabled/g)).toHaveLength(2 * rows);
    expect(card('KARA II L Main', a).match(/<input type="text" class="patch-input"[^>]*disabled/g)).toBeNull();
  });

  it('centres every column of the enclosure table except Type', () => {
    const html = card('KARA II L Main', a);
    expect(html).toContain('<table class="card-table">');
    expect(html).toContain('<th scope="col" class="left">Type</th>');
  });
});

describe('ArrayCard Amp IP and Output', () => {
  it('has neither column when Settings does not tick them', () => {
    const html = card('KARA II L Main', a, { ampShow: false, ampPrefix: '192.168.' });
    expect(html).toContain('>Way</th>');
    expect(html).not.toContain('Amp IP');
    expect(html).not.toContain('>Output</th>');
  });

  const rows = byName(a, 'KARA II L Main').cabinets.length;
  const patch = (set: Record<number, Partial<{ ip: string; output: '' | 'A' | 'AB' | 'ABCD' }>>) => Array.from({ length: rows }, (_, i) => ({ feeder: '', way: '', ip: '', output: '' as const, ...set[i] }));
  const q = (t: string) => t.replace(/"/g, '&quot;');

  it('has an Amp IP box and an Output list for every enclosure row, after Way', () => {
    const html = card('KARA II L Main');
    expect(html.indexOf('>Way</th>')).toBeLessThan(html.indexOf('>Amp IP</th>'));
    expect(html.indexOf('>Amp IP</th>')).toBeLessThan(html.indexOf('>Output</th>'));
    expect(html.match(/class="patch-input amp-ip-input"/g)).toHaveLength(rows);
    expect(html.match(/<select class="patch-input amp-output"/g)).toHaveLength(rows);
    expect(html).toContain('aria-label="Amp IP, enclosure 2 of KARA II L Main"');
    expect(html).toContain('aria-label="Output, enclosure 2 of KARA II L Main"');
    expect(html.match(/class="patch-input amp-ip-input"[^>]*maxLength="15"/g)).toHaveLength(rows);
  });

  it('lists blank, A, B, C, D, AB, CD, ABC, BCD and ABCD in that order, the blank showing no text', () => {
    const html = card('KARA II L Main');
    const select = /<select class="patch-input amp-output"[\s\S]*?<\/select>/.exec(html)?.[0] ?? '';
    const options = [...select.matchAll(/<option value="([^"]*)"(?:[^>]*)>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]);
    expect(options).toEqual([['', ''], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D'], ['AB', 'AB'], ['CD', 'CD'], ['ABC', 'ABC'], ['BCD', 'BCD'], ['ABCD', 'ABCD']]);
  });

  it('shows what was typed and chosen', () => {
    const html = card('KARA II L Main', a, { patch: patch({ 1: { ip: '1.12', output: 'AB' } }) });
    expect(html).toContain('value="1.12"');
    expect(html).toMatch(/<option value="AB" selected="">AB<\/option>/);
    expect(html).not.toContain('aria-invalid="true"');
    expect(html).not.toContain('amp-ip-errors');
  });

  it('turns a refused Amp IP red and says so under the table, one line for each, keeping what was typed', () => {
    const html = card('KARA II L Main', a, { patch: patch({ 1: { ip: '300' }, 3: { ip: '192.168.1.12' } }) });
    expect(html.match(/aria-invalid="true"/g)).toHaveLength(2);
    expect(html).toContain('value="300"');
    expect(html).toContain('data-testid="amp-ip-errors"');
    expect(html).toContain(q('Amp IP, enclosure 2: "300" cannot be used. Type a number from 1 to 254, or two joined by a point, such as 12 or 1.12. This box counts as blank.'));
    expect(html).toContain(q('Amp IP, enclosure 4: "192.168.1.12" cannot be used.'));
    expect(html.indexOf('</table>')).toBeLessThan(html.indexOf('data-testid="amp-ip-errors"'));
    expect(html.match(/<li class="field-error" role="alert">/g)).toHaveLength(2);
  });

  it('leaves a start such as 12. alone while the box has focus, and refuses it once it is left (the server render holds no focus)', () => {
    const html = card('KARA II L Main', a, { patch: patch({ 1: { ip: '12.' } }) });
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(q('"12." cannot be used'));
  });

  it('does not repeat the prefix under the table, and shows the full text in the tooltip of an Amp IP that is used', () => {
    const html = card('KARA II L Main', a, { ampPrefix: '192.168.', patch: patch({ 1: { ip: '1.12' } }) });
    expect(html).not.toContain('in small type before each Amp IP');
    expect(html).toContain('title="192.168.1.12"');
  });

  it('is disabled on a read-only file', () => {
    const html = card('KARA II L Main', a, { locked: true });
    expect(html.match(/<input type="text" class="patch-input amp-ip-input"[^>]*disabled/g)).toHaveLength(rows);
    expect(html.match(/<select class="patch-input amp-output"[^>]*disabled/g)).toHaveLength(rows);
  });
});

describe('ArrayCard carts', () => {
  const column = flySheetColumn(byName(a, 'KARA II L Main'));
  const carts = { breaks: [3, 6, 9, 12], manual: false, groups: [3, 3, 3, 3, 3], counts: [{ type: 'KARA II', carts: 5 }], forced: [] as number[] };

  it('says what the carts are, and says so only when you set them by hand, as plain text that does not announce itself', () => {
    const html = card('KARA II L Main', a, { carts });
    expect(html).toContain('Carts: 3 + 3 + 3 + 3 + 3');
    expect(html).not.toContain('set by the app');
    expect(html).not.toContain('aria-live');
    expect(html).not.toMatch(/role="status"[^>]*data-testid="carts-summary"/);
    expect(card('KARA II L Main', a, { carts: { ...carts, manual: true } })).toContain('Carts: 3 + 3 + 3 + 3 + 3, set by hand');
    expect(card('SB28 L Front', a)).toContain('Carts: 1, one block');
  });

  it('counts the carts by model in a row of the facts, from the same breaks', () => {
    const html = card('KARA II L Main', a, { carts });
    expect(html).toContain('<dt>Carts</dt><dd data-testid="carts-count">5x KARA II</dd>');
    expect(card('KARA II L Main', a, { carts: { ...carts, breaks: [5], counts: [{ type: 'KARA II', carts: 2 }] } })).toContain('2x KARA II');
    expect(card('GS KARA II L', b, { carts: { breaks: [4], manual: false, groups: [4, 2], counts: [{ type: 'KARA II', carts: 1 }, { type: 'SB18', carts: 1 }], forced: [4] } })).toContain('1x KARA II &amp; 1x SB18');
  });

  it('has no carts row when no model of the array has a size', () => {
    expect(card('SB28 L Front', a)).not.toContain('carts-count');
    expect(card('SB28 L Front', a)).toContain('Carts: 1, one block');
  });

  it('offers a way back to automatic only while the carts are set by hand, and no size buttons', () => {
    const auto = card('KARA II L Main', a, { carts });
    expect(auto).not.toContain('Back to carts set by the app');
    expect(auto).not.toContain('into carts of');
    expect(auto).not.toContain('Custom cart size');
    expect(auto).not.toContain('Reset to automatic');
    expect(card('KARA II L Main', a, { carts: { ...carts, manual: true } })).toContain('Back to carts set by the app');
  });

  it('has a break button between every pair of rows, pressed where a cart starts, and none above the first row', () => {
    const html = card('KARA II L Main', a, { carts });
    const buttons = html.match(/<button type="button" class="cart-break"[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(column.rows.length - 1);
    expect(buttons.filter((b) => b.includes('aria-pressed="true"'))).toHaveLength(4);
    expect(html).toContain('aria-label="Cart break between enclosures 3 and 4"');
    expect(html).not.toContain('aria-label="Cart break between enclosures  and 1"');
  });

  it('shows no break button where the type changes, only a fixed line', () => {
    const html = card('GS KARA II L', b, { carts: { breaks: [4], manual: false, groups: [4, 2], counts: [], forced: [4] } });
    expect(html).toContain('The type changes here, so a new cart starts');
    expect(html).not.toContain('aria-label="Cart break between enclosures 4 and 5"');
  });

  it('bands every other cart, the Feeder, Way, Amp IP and Output cells included', () => {
    const html = card('KARA II L Main', a, { carts });
    const rows = html.match(/<tr[^>]*data-testid="enclosure-row">.*?<\/tr>/g) ?? [];
    const banded = rows.filter((r) => r.includes('cart-band'));
    expect(banded.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.match(/<td class="patch-cell cart-band"/g)?.length ?? 0).toBe(banded.includes(r) ? 4 : 0);
    expect(html).toContain('<tr class="cart-start" data-testid="enclosure-row">');
  });

  it('shows the carts but no buttons on a read-only file', () => {
    const html = card('KARA II L Main', a, { carts, locked: true });
    expect(html).toContain('Carts: 3 + 3 + 3 + 3 + 3');
    expect(html).not.toContain('class="cart-break"');
    expect(html).not.toContain('Back to carts set by the app');
    expect(html).not.toContain('into carts of');
    expect(html).toContain('A new cart starts here');
  });
});
