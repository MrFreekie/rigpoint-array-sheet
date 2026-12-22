import { describe, expect, it } from 'vitest';
import { parseFixture } from '../testing/fixtures';
import { AMP_OUTPUTS, ampIpMessage, ampIpOf, ampUsed, checkAmpIp, cleanAmpIp, cleanPatch, cleanPatchRows, fitPatch, isAmpOutput, isNoteColumn, isPatchColumn, isPatchDigit, isValidAmpPrefix, typedAmpIp, typedPatchField, PATCH_COLOURS, PATCH_DIGITS, PATCH_LUMA_ORDER, PATCH_MAX, patchUsed, printerLuma, trackPatches, typedPatch, type PatchDigit, type PatchRow } from './patch';
import type { Report } from './types';

/** A row of the patch with nothing typed, with what a test sets. */
const row = (set: Partial<PatchRow> = {}): PatchRow => ({ feeder: '', way: '', ip: '', output: '', ...set });

/** Relative luminance as WCAG defines it, from a #rrggbb colour. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('patch digits', () => {
  it('are 1 to 9 and then 0, and only a single digit has a colour chip', () => {
    expect([...PATCH_DIGITS]).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
    for (const v of PATCH_DIGITS) expect(isPatchDigit(v)).toBe(true);
    for (const v of ['', '10', ' 1', 'a', '-', 'constructor', '__proto__']) expect(isPatchDigit(v)).toBe(false);
  });
});

describe('a feeder or a way as text', () => {
  it('holds up to six characters', () => {
    expect(PATCH_MAX).toBe(6);
    expect(cleanPatch('L12-04')).toBe('L12-04');
    expect(cleanPatch('Loom 3')).toBe('Loom 3');
    expect(cleanPatch('ABCDEFGH')).toBe('ABCDEF');
    expect(typedPatch('ABCDEFGH')).toBe('ABCDEF');
  });

  it('keeps no space at the start or the end, and no control character', () => {
    expect(cleanPatch('  A1  ')).toBe('A1');
    expect(cleanPatch('   ')).toBe('');
    expect(cleanPatch('A\n1\t2\u0000')).toBe('A12');
    expect(cleanPatch('  ABCDEF')).toBe('ABCDEF');
    expect(cleanPatch('AB    CD')).toBe('AB');
  });

  it('keeps a space at the end while it is being typed, so the next character can follow it', () => {
    expect(typedPatch('A ')).toBe('A ');
    expect(typedPatch('  A')).toBe('A');
    expect(typedPatch('   ')).toBe('');
    expect(typedPatch('A\nB')).toBe('AB');
  });

  it('never leaves half of a character that takes two places', () => {
    expect(cleanPatch('ABCDE\u{1F3A4}')).toBe('ABCDE');
    expect(typedPatch('ABCDE\u{1F3A4}')).toBe('ABCDE');
  });

  it('counts a row as used only when something is left after cleaning', () => {
    expect(patchUsed([row({ feeder: ' ' })])).toBe(false);
    expect(patchUsed([row({ feeder: ' A ' })])).toBe(true);
    expect(cleanPatchRows([row({ feeder: ' A ', way: 'B  ' })])).toEqual([row({ feeder: 'A', way: 'B' })]);
  });
});

describe('patch colours', () => {
  it('follow the resistor code', () => {
    expect(PATCH_DIGITS.map((d) => PATCH_COLOURS[d].name)).toEqual(['brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white', 'black']);
  });

  it('are ten different chips', () => {
    expect(new Set(PATCH_DIGITS.map((d) => PATCH_COLOURS[d].fill)).size).toBe(10);
  });

  it('rise from dark to light in the order black, brown, blue, violet, red, green, orange, grey, yellow, white, in steps of at least 20 out of 255', () => {
    const lumas = PATCH_LUMA_ORDER.map((d) => printerLuma(PATCH_COLOURS[d].fill));
    expect([...PATCH_LUMA_ORDER].sort().join('')).toBe([...PATCH_DIGITS].sort().join(''));
    for (let i = 0; i + 1 < lumas.length; i++) {
      expect((lumas[i + 1] as number) - (lumas[i] as number), `${PATCH_COLOURS[PATCH_LUMA_ORDER[i] as PatchDigit].name} to ${PATCH_COLOURS[PATCH_LUMA_ORDER[i + 1] as PatchDigit].name}`).toBeGreaterThanOrEqual(20);
    }
  });

  it('keep the digit readable on its chip', () => {
    for (const d of PATCH_DIGITS) expect(contrast(PATCH_COLOURS[d].fill, PATCH_COLOURS[d].text), PATCH_COLOURS[d].name).toBeGreaterThanOrEqual(4.5);
  });

  it('outline the white chip and no other, with a dark line', () => {
    for (const d of PATCH_DIGITS) {
      const c = PATCH_COLOURS[d];
      if (c.name === 'white') expect(contrast(c.outline as string, '#ffffff')).toBeGreaterThanOrEqual(10);
      else expect(c.outline).toBeNull();
    }
  });
});

describe('fitPatch and patchUsed', () => {
  it('pads a short list with blanks and cuts a long one', () => {
    const rows: PatchRow[] = [row({ feeder: '1', way: '2' })];
    expect(fitPatch(rows, 3)).toEqual([row({ feeder: '1', way: '2' }), row(), row()]);
    expect(fitPatch([...rows, ...rows], 1)).toHaveLength(1);
    expect(fitPatch(undefined, 2)).toHaveLength(2);
    expect(patchUsed(fitPatch(undefined, 2))).toBe(false);
    expect(patchUsed([row({ way: '0' })])).toBe(true);
  });
});

describe('trackPatches (Update from PDF)', () => {
  const report = (): Report => parseFixture('a').report;
  const mark = (rows: number, at: number): PatchRow[] => fitPatch([], rows).map((r, i) => (i === at ? row({ feeder: '2', way: '3' }) : r));

  it('keeps a patch row for row when the array has the same name and the same number of enclosures', () => {
    const saved = report();
    const next = structuredClone(saved);
    const n = saved.sources[0]?.cabinets.length ?? 0;
    const out = trackPatches(saved, next, { 0: mark(n, 1) });
    expect(out.reset).toEqual([]);
    expect(out.kept[0]?.[1]).toEqual(row({ feeder: '2', way: '3' }));
    expect(out.kept[0]).toHaveLength(n);
  });

  it('follows the array to its new position by name', () => {
    const saved = report();
    const next = structuredClone(saved);
    next.sources.reverse();
    const n = saved.sources[0]?.cabinets.length ?? 0;
    const out = trackPatches(saved, next, { 0: mark(n, 0) });
    expect(Object.keys(out.kept)).toEqual([String(next.sources.length - 1)]);
  });

  it('clears the patch and lists the array when the enclosure count differs', () => {
    const saved = report();
    const next = structuredClone(saved);
    const n = saved.sources[0]?.cabinets.length ?? 0;
    next.sources[0]?.cabinets.pop();
    const out = trackPatches(saved, next, { 0: mark(n, 0) });
    expect(out.kept).toEqual({});
    expect(out.reset).toEqual([{ array: saved.sources[0]?.name, rows: 1, wasRows: n, nowRows: n - 1 }]);
  });

  it('says nothing about an array with no patch set, or one the new PDF no longer has', () => {
    const saved = report();
    const next = structuredClone(saved);
    const n = saved.sources[0]?.cabinets.length ?? 0;
    const out = trackPatches(saved, next, { 0: fitPatch([], n) });
    expect(out).toEqual({ kept: {}, reset: [] });
    next.sources.shift();
    expect(trackPatches(saved, next, { 0: mark(n, 0) })).toEqual({ kept: {}, reset: [] });
  });
});

describe('an Amp IP', () => {
  it.each(['1', '12', '254', '007', '012', '1.1', '1.12', '254.254', '007.010', '123.100', ' 12 '])('accepts %j', (text) => {
    expect(checkAmpIp(text)).toBe('ok');
    expect(ampIpOf(text)).toBe(text.trim());
  });

  it.each(['0', '255', '1.0', '0.1', '1.255', '1..2', '1.2.3', '192.168.1.12', '12 3', '1,2', 'a', '-1', '1e1', '+1', '0000', '1234', '12.5.', '.5', '1.', '٣'])(
    'refuses or holds back %j',
    (text) => {
      expect(['refused', 'partial']).toContain(checkAmpIp(text));
      if (checkAmpIp(text) === 'refused') expect(ampIpOf(text)).toBe('');
    },
  );

  it('holds a start such as 12. back as partial, and refuses it when its first part is out of range', () => {
    expect(checkAmpIp('12.')).toBe('partial');
    expect(checkAmpIp('300.')).toBe('refused');
    expect(ampIpOf('12.')).toBe('');
  });

  it('is blank for nothing or spaces, and a blank is used', () => {
    expect(checkAmpIp('')).toBe('blank');
    expect(checkAmpIp('   ')).toBe('blank');
  });

  it('keeps the text as typed while typing, up to 15 characters, with no control characters or leading space', () => {
    expect(typedAmpIp(' 1\t2')).toBe('12');
    expect(typedAmpIp('192.168.100.1234567')).toBe('192.168.100.123');
    expect(cleanAmpIp(' 12 ')).toBe('12');
  });

  it('says what happened and what the sheet does', () => {
    expect(ampIpMessage('Amp IP, enclosure 3', '300')).toBe('Amp IP, enclosure 3: "300" cannot be used. Type a number from 1 to 254, or two joined by a point, such as 12 or 1.12. This box counts as blank.');
    expect(ampIpMessage('Amp IP', ' 192.168.1.12 ')).toContain('"192.168.1.12" cannot be used');
  });
});

describe('an Output', () => {
  it('lists A, B, C, D, AB, CD, ABC, BCD and ABCD, in that order', () => {
    expect([...AMP_OUTPUTS]).toEqual(['A', 'B', 'C', 'D', 'AB', 'CD', 'ABC', 'BCD', 'ABCD']);
  });

  it('accepts blank and every one, and nothing else', () => {
    for (const o of ['', ...AMP_OUTPUTS]) expect(isAmpOutput(o)).toBe(true);
    for (const o of ['a', 'E', 'AC', 'BC', 'DCBA', ' A', 'A ', 'ABCDE']) expect(isAmpOutput(o)).toBe(false);
  });

  it('is kept as one of the list when it is typed, and blank when it is not', () => {
    expect(typedPatchField('output', 'AB')).toBe('AB');
    expect(typedPatchField('output', 'AC')).toBe('');
    expect(typedPatchField('ip', ' 1.12 ')).toBe('1.12 ');
    expect(typedPatchField('feeder', 'ABCDEFGH')).toBe('ABCDEF');
  });
});

describe('the patch with an Amp IP and an Output', () => {
  it('counts a row as used when only an Amp IP, or only an Output, is set, and not for a refused Amp IP', () => {
    expect(patchUsed([row({ ip: '12' })])).toBe(true);
    expect(patchUsed([row({ output: 'ABCD' })])).toBe(true);
    expect(patchUsed([row({ ip: '300' })])).toBe(false);
    expect(ampUsed([row({ feeder: '1', way: '2' })])).toBe(false);
    expect(ampUsed([row({ ip: '1.12' })])).toBe(true);
    expect(ampUsed([row({ output: 'A' })])).toBe(true);
    expect(ampUsed([row({ ip: '300' })])).toBe(false);
  });

  it('keeps every field when it cleans the rows, and a refused Amp IP is blank', () => {
    expect(cleanPatchRows([row({ feeder: ' F ', way: ' 3', ip: ' 1.12 ', output: 'CD' }), row({ ip: '300', output: 'BCD' })])).toEqual([
      row({ feeder: 'F', way: '3', ip: '1.12', output: 'CD' }),
      row({ output: 'BCD' }),
    ]);
  });

  it('pads a short list with rows that have every field', () => {
    expect(fitPatch([row({ ip: '5', output: 'A' })], 2)).toEqual([row({ ip: '5', output: 'A' }), row()]);
  });

  it('is told apart: Feeder and Way are patch columns, and all four are note columns', () => {
    for (const c of ['Feeder', 'Way']) expect([isPatchColumn(c), isNoteColumn(c)]).toEqual([true, true]);
    for (const c of ['Amp IP', 'Output']) expect([isPatchColumn(c), isNoteColumn(c)]).toEqual([false, true]);
    for (const c of ['#', 'Type', 'Panflex', 'Angle']) expect(isNoteColumn(c)).toBe(false);
  });

  it('keeps an Amp IP and an Output through Update from PDF, row for row, and clears them with the rest when the count differs', () => {
    const saved = parseFixture('a').report;
    const n = saved.sources[0]?.cabinets.length ?? 0;
    const rows = fitPatch([], n).map((r, i) => (i === 1 ? row({ ip: '1.12', output: 'AB' }) : r));
    expect(trackPatches(saved, structuredClone(saved), { 0: rows }).kept[0]?.[1]).toEqual(row({ ip: '1.12', output: 'AB' }));
    const next = structuredClone(saved);
    next.sources[0]?.cabinets.pop();
    const out = trackPatches(saved, next, { 0: rows });
    expect(out.kept).toEqual({});
    expect(out.reset).toEqual([{ array: saved.sources[0]?.name, rows: 1, wasRows: n, nowRows: n - 1 }]);
  });
});

describe('the Amp IP prefix', () => {
  it.each(['', '192.168.', '192.168.1.', '10.', 'AMP-', 'ab:12', '0123456789abcdef'])('accepts %j', (t) => expect(isValidAmpPrefix(t)).toBe(true));
  it.each(['0123456789abcdefg', 'a b', 'a/b', '192,168.', 'é', 'a\n'])('refuses %j', (t) => expect(isValidAmpPrefix(t)).toBe(false));
});
