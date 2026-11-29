// A motor load the report states below zero gets a check: that pickup pushes up on the array instead of carrying it.

import { describe, expect, it } from 'vitest';
import { loadItems } from '../testing/fixtures';
import { parseSoundvision } from './parse';

const withLoad = (label: 'Front' | 'Rear', from: string, to: string) =>
  parseSoundvision(loadItems('b').map((i) => (i.text === `${label} motor load: ${from} kg` ? { ...i, text: `${label} motor load: ${to} kg` } : i)));

const negative = (problems: { message: string }[]) => problems.filter((p) => p.message.includes('negative load'));

describe('a negative motor load', () => {
  it('raises no check on a report whose loads are all positive', () => {
    expect(negative(parseSoundvision(loadItems('b')).problems)).toEqual([]);
  });

  it('gives a check for the front or rear pickup, with the load as the report states it, and leaves the figure as it is', () => {
    const front = withLoad('Front', '182.7', '-63.5');
    const checks = negative(front.problems);
    expect(checks.length).toBeGreaterThan(0);
    expect(checks[0]).toMatchObject({ level: 'check' });
    expect(checks[0]?.message).toBe(
      'The report gives the front pickup a negative load of -63.5 kg, so the array pushes up at that pickup. Check the pickup positions in Soundvision before rigging.',
    );
    expect(front.ok).toBe(true);
    expect(front.report.sources.some((s) => s.weights.frontMotorLoad === -63.5)).toBe(true);

    const rear = negative(withLoad('Rear', '52.7', '-5').problems);
    expect(rear.length).toBeGreaterThan(0);
    expect(rear[0]?.message).toContain('the rear pickup a negative load of -5 kg');
  });
});
