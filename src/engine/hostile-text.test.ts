// Text from a file the app did not make can be very long. These checks give each reader 100,000 dots and 80,000 spaces, the sort of run
// that makes a pattern with nested repeats take minutes, and expect an answer at once.

import { describe, expect, it } from 'vitest';
import { safeName } from '../files/file-name';
import { capReportText, GROUPS_MAX, LINE_TEXT_MAX, REPORT_TEXT_MAX } from './report-text';
import { parseSoundvision } from './parse';
import { layerOf, parseVenue } from './underlay';
import type { TextItem } from './types';

const DOTS = '.'.repeat(100_000);
const SPACES = ' '.repeat(80_000);
const HOSTILE = [`${DOTS}${SPACES}x`, `${SPACES}${DOTS}`, `${'1'.repeat(100_000)}${SPACES}`, `${DOTS}${SPACES}`];
/** What a quick answer is, with a wide margin for a slow machine: the unguarded patterns need minutes. */
const QUICK_MS = 2000;

function quickly<T>(run: () => T): T {
  const start = performance.now();
  const out = run();
  expect(performance.now() - start).toBeLessThan(QUICK_MS);
  return out;
}

describe('very long text from a file', () => {
  it('is cut before the file name patterns see it', () => {
    for (const t of HOSTILE) {
      const name = quickly(() => safeName(t));
      expect(name.length).toBeLessThanOrEqual(80);
    }
    expect(safeName(`${DOTS}${SPACES}`)).toBe('Array sheet');
    expect(safeName('  Main stage...  ')).toBe('Main stage');
  });

  it('is cut before the venue layer pattern sees it', () => {
    for (const t of HOSTILE) expect(quickly(() => layerOf(t)).length).toBeLessThanOrEqual(80);
    expect(layerOf('Wall 01')).toBe('Wall');
    const venue = (label: string) => `"; LengthUnit","m"\n"Label","${label}"\n1,2,0\n3,4,0\n`;
    for (const t of HOSTILE) quickly(() => parseVenue(venue(t)));
    // A line of ordinary length is still read.
    expect(parseVenue(venue('Wall 01')).ok).toBe(true);
  });

  it('is cut before the report patterns see it, in every line a report is read from', () => {
    const lines = ['Version: ', 'Author: ', 'Date: ', 'File name: ', 'Distance unit: ', 'Weight unit: ', '1. Group: ', 'Delay: ', 'Autofilter ', '1. Source: ', 'Position: ', 'Zoom Factor (ratio): '];
    for (const t of HOSTILE) {
      const items: TextItem[] = lines.map((l, n) => ({ page: 1, x: 72, y: 780 - n * 14, text: `${l}${t}` }));
      const result = quickly(() => parseSoundvision(items));
      expect(result.problems.every((p) => p.message.length < 5000)).toBe(true);
    }
  });

  it('is cut to the lengths a real report keeps, and says so', () => {
    const base = parseSoundvision([{ page: 1, x: 72, y: 780, text: 'Version: 1' }]);
    const long = 'x'.repeat(5000);
    const capped = capReportText({
      ...base,
      report: {
        document: { ...base.report.document, version: long, fileName: long },
        sources: [{ ...(sourceOf(base)), name: long, groups: Array.from({ length: GROUPS_MAX + 50 }, () => long) }],
      },
      problems: [{ level: 'check', source: long, message: long.repeat(3) }],
    });
    expect(capped.report.document.version).toHaveLength(REPORT_TEXT_MAX);
    expect(capped.report.sources[0]?.name).toHaveLength(REPORT_TEXT_MAX);
    expect(capped.report.sources[0]?.groups).toHaveLength(GROUPS_MAX);
    expect(capped.problems[0]?.message.length).toBeLessThanOrEqual(2000);
    expect(capped.problems.at(-1)?.message).toContain('was very long');
    // Nothing cut, nothing said, and the very same result back.
    expect(capReportText(base)).toBe(base);
    expect(LINE_TEXT_MAX).toBeGreaterThan(REPORT_TEXT_MAX);
  });
});

function sourceOf(base: ReturnType<typeof parseSoundvision>) {
  return {
    number: 1,
    name: 'A',
    groups: [],
    configuration: null,
    orientation: null,
    mounting: null,
    bumper: null,
    motors: null,
    pickups: [],
    position: null,
    site: null,
    azimuth: null,
    dimensions: null,
    bottomElevation: null,
    topSite: null,
    bottomSite: null,
    weights: { total: null, enclosures: null, frontMotorLoad: null, rearMotorLoad: null },
    cabinets: [],
    warnings: [],
    ...(base.report.sources[0] ?? {}),
  };
}
