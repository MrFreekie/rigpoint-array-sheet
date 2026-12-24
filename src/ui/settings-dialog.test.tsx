import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { newDoc, withCartSizes, withDeleted, type Doc } from './document';
import { reportTypes, SettingsDialog } from './SettingsDialog';
import { sheetModel } from './sheet-model';

const noop = () => {};
const docOf = (name: 'a' | 'b' | 'c' | 'e'): Doc => newDoc(parseFixture(name), `${name}.pdf`);
const html = (d: Doc, locked = false, showMirrors = false) =>
  renderToStaticMarkup(
    <SettingsDialog doc={d} model={sheetModel(d, showMirrors)} locked={locked} onJob={noop} onCartSizes={noop} onSymbolValue={noop} onSymbolValuesReset={noop} showMirrors={showMirrors} onShowMirrors={noop} onClose={noop} />,
  );

describe('Settings', () => {
  it('folds into five sections, in order, with only Cards open to start with', () => {
    const out = html(docOf('a'));
    const headings = [...out.matchAll(/<details[^>]*><summary><h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1]);
    expect(headings).toEqual(['Cards', 'Patching', 'Mirrored arrays', 'Rigging plot', 'Logo']);
    const open = [...out.matchAll(/<details[^>]*open=""[^>]*><summary><h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1]);
    expect(open).toEqual(['Cards']);
  });

  it('opens the rigging plot section too when two label prefixes clash, so the warning is in view', () => {
    const d = docOf('a');
    const out = html({ ...d, job: { ...d.job, prefixCp: 'pa' } });
    expect(out).toMatch(/<details[^>]*open=""[^>]*><summary><h3[^>]*>Rigging plot<\/h3>/);
  });

  it('holds the side labels tick, and no longer the venue, the Origin (P0) note or the ground offset', () => {
    const out = html(docOf('a'));
    expect(out).toContain('Show side labels on the rigging plot');
    expect(out).not.toContain('data-testid="venue-panel"');
    expect(out).not.toContain('Import venue');
    expect(out).not.toContain('Origin (P0)');
    expect(out).not.toContain('Ground offset for every array');
  });

  it('has a box for the label prefix of each kind of point, with the usual value, and warns, without blocking, when two kinds share one', () => {
    const d = docOf('a');
    const out = html(d);
    for (const name of ['Array pickups', 'Auto cable picks', 'Cable bridges', 'Custom points']) expect(out).toContain(`>${name}</label>`);
    for (const v of ['PA', 'CP', 'CB', 'C']) expect(out).toContain(`value="${v}"`);
    expect(out).not.toContain('kept as typed');
    expect(out).not.toContain('prefix-warning');
    const same = html({ ...d, job: { ...d.job, prefixCp: 'pa' } });
    expect(same).toContain('data-testid="prefix-warning"');
    expect(same).toContain('Array pickups and Auto cable picks use the same prefix, so their labels can repeat.');
    expect(same).toContain('role="status"');
  });

  it('has a Show CL on the plot tick in the plot group, ticked for a new file and cleared when the file says off', () => {
    const out = html(docOf('a'));
    expect(out).toMatch(/<input type="checkbox"[^>]*checked=""[^>]*><span>Show CL on the plot/);
    expect(out).not.toContain('with CL at both ends');
    expect(out.indexOf('Show CL on the plot')).toBeGreaterThan(out.indexOf('>Rigging plot</h3>'));
    const d = docOf('a');
    expect(html({ ...d, job: { ...d.job, showCl: false } })).toMatch(/<input type="checkbox"(?![^>]*checked)[^>]*><span>Show CL on the plot/);
  });

  it('has an Amp IP prefix group with a tick, off, and a box that holds 192.168. and takes up to 16 characters', () => {
    const out = html(docOf('a'));
    expect(out).toContain('>Patching</h3>');
    expect(out).toContain('Show the Amp IP prefix on the cards');
    expect(out).toMatch(/<input type="checkbox"(?![^>]*checked)[^>]*><span>Show the Amp IP prefix on the cards/);
    expect(out).toContain('>Amp IP prefix</label>');
    expect(out).toMatch(/<input[^>]*maxLength="16"[^>]*value="192\.168\."/);
    const d = docOf('a');
    const on = html({ ...d, job: { ...d.job, ampIpPrefixShow: true, ampIpPrefix: '192.168.1.' } });
    expect(on).toMatch(/<input type="checkbox"[^>]*checked=""[^>]*><span>Show the Amp IP prefix on the cards/);
    expect(on).toContain('value="192.168.1."');
    expect(on).not.toContain('aria-invalid="true"');
  });

  it('offers the mirrored arrays tick when the report has mirror images, and says so when it has none', () => {
    expect(html(docOf('a'))).toContain('Show the 9 mirrored arrays too (exact mirror images are hidden)');
    expect(html(docOf('a'), false, true)).toContain('checked=""');
    const d = newDoc({ ...parseFixture('a'), report: { ...parseFixture('a').report, sources: parseFixture('a').report.sources.slice(0, 1) } }, 'one.pdf');
    expect(html(d)).toContain('no exact mirror images');
  });

  it('lists one boxes per cart field for each type in the report, in report order, with the saved size', () => {
    const d = docOf('c');
    expect(reportTypes(sheetModel(d, false))).toEqual(['K1', 'KS28', 'KS28_C', 'K2', 'KARA II', 'A15 FOCUS', 'X15 HiQ']);
    const out = html(d);
    for (const t of ['K1', 'KS28', 'KS28_C', 'K2', 'KARA II', 'A15 FOCUS', 'X15 HiQ']) expect(out).toContain(`>${t}</label>`);
    expect(out).toMatch(/id="[^"]+"[^>]*value="4"/);
    expect(out).toContain('placeholder="one block"');
  });

  it('does not list a saved type the report does not have', () => {
    const d = withCartSizes(docOf('a'), [{ type: 'K2', size: 4 }, { type: 'KARA II', size: 3 }]);
    const out = html(d);
    expect(out).not.toContain('not in this report');
    expect(out).not.toContain('>K2<');
  });

  it('leaves out a type whose only arrays are deleted', () => {
    let d = docOf('b');
    expect(reportTypes(sheetModel(d, false))).toContain('SB18');
    d.result.report.sources.forEach((s, i) => {
      if (s.cabinets.some((c) => c.type === 'SB18')) d = withDeleted(d, i, true);
    });
    expect(reportTypes(sheetModel(d, false))).not.toContain('SB18');
  });

  it('has a Symbols section with one field for each of the four shapes, holding the usual values', () => {
    const out = html(docOf('a'));
    expect(out).toContain('>Symbols</h4>');
    for (const [shape, value] of [['square with a cross', '2 t'], ['circle with a cross', '1 t'], ['triangle with a cross', '0.5 t'], ['diamond with a cross', '0.25 t']] as const) {
      expect(out).toContain(`Symbol, ${shape}`);
      expect(out).toContain(`value="${value}"`);
    }
    expect(out.match(/class="symbol-icon"/g)).toHaveLength(4);
    expect(out).toContain('maxLength="12"');
    expect(out).toContain('Reset the symbols to the usual values');
  });

  it('shows the values the person set, and not the usual ones', () => {
    const d = { ...docOf('a'), symbolValues: { two: '2.5 t', one: '1.5 t', half: '0.4 t', quarter: '0.2 t' } };
    const out = html(d);
    for (const v of ['2.5 t', '1.5 t', '0.4 t', '0.2 t']) expect(out).toContain(`value="${v}"`);
    expect(out).not.toContain('value="0.25 t"');
  });

  it('has a Reset to the usual sizes button', () => {
    expect(html(docOf('a'))).toContain('Reset to the usual sizes');
  });

  it('switches off every field and button that changes the file when the file is read-only', () => {
    const d = docOf('a');
    const fields = new Set(reportTypes(sheetModel(d, false)).map((t) => t.toLowerCase())).size;
    const out = html(d, true);
    // The reset buttons for the cart sizes and the symbols are disabled too.
    const buttons = out.match(/<button[^>]*disabled=""[^>]*>[^<]*</g) ?? [];
    expect(buttons.map((b) => b.replace(/<[^>]*>/g, '').replace('<', ''))).toEqual(expect.arrayContaining(['Reset to the usual sizes']));
    const inputs = out.match(/<input[^>]*disabled=""/g) ?? [];
    // Every size field (the report's types), the four symbol fields, the four label prefixes, the grid size, the side labels tick, the Show CL tick, the logo picture, the Amp IP and Output tick, the Amp IP prefix tick and box, and the copy to mirror tick. The mirrors tick stays on: it is a view choice.
    expect(inputs.length).toBe(fields + 4 + 4 + 1 + 1 + 1 + 1 + 1 + 2 + 1 + 1);
    expect(out).toMatch(/<input[^>]*disabled=""[^>]*maxLength="16"[^>]*value="192\.168\."/);
    expect(out).not.toMatch(/<input type="checkbox"(?![^>]*disabled)[^>]*>(?=<span>Show the Amp IP prefix)/);
    expect(out).not.toMatch(/<input type="checkbox"(?![^>]*disabled)[^>]*>(?=<span>Show Amp IP and Output)/);
    expect(out).not.toMatch(/<input type="checkbox"(?![^>]*disabled)[^>]*>(?=<span>Show side labels)/);
    expect(out).not.toMatch(/<input type="checkbox"(?![^>]*disabled)[^>]*>(?=<span>Show CL on the plot)/);
  });
});
