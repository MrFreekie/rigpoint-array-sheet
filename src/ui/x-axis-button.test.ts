import { describe, expect, it } from 'vitest';
import { EMPTY_JOB } from '../files/doc';
import { xAxisButtonLabel, xAxisNote } from './XAxisDialog';

const job = (y: string, origin = true) => ({ ...EMPTY_JOB, xAxisShow: true, xAxisOrigin: origin, xAxisY: y });
const NOTE = 'The X axis has no usable Y, so it is not the origin: X and Y are counted from the Soundvision origin.';

describe('the X axis button', () => {
  it('says origin only while the axis is in use as the origin', () => {
    expect(xAxisButtonLabel(job('4.5'))).toBe('X axis: origin');
    expect(xAxisNote(job('4.5'))).toBeNull();
    for (const y of ['', '4,5']) {
      expect(xAxisButtonLabel(job(y))).toBe('X axis: not drawn');
      expect(xAxisNote(job(y))).toBe(NOTE);
    }
  });

  it('has no note when the axis is not asked to be the origin', () => {
    expect(xAxisButtonLabel(job('', false))).toBe('X axis: not drawn');
    expect(xAxisNote(job('', false))).toBeNull();
    expect(xAxisNote(EMPTY_JOB)).toBeNull();
  });
});
