// The optional X axis the person adds to the rigging plot: a line across, parallel to the Soundvision X axis, at a typed Y, with a
// typed name. It can also be used as the origin for X and Y. The saved file, pickup numbering, cable picks, cable bridges and mirror
// pairing all stay on Soundvision figures: a figure is translated only where it is printed or typed, and everything that does so
// takes the translation from here.

import { readFigure } from './typed-number';

export const AXIS_LABEL_MAX = 20;
export const AXIS_LABEL_DEFAULT = 'X axis';

export interface XAxis {
  /** Where the line crosses the Soundvision Y axis, in metres, plus towards the audience. */
  y: number;
  /** The name typed for it, or the default. */
  label: string;
  /** True when it is also the origin for X and Y. */
  origin: boolean;
}

interface AxisJob {
  xAxisShow: boolean;
  xAxisY: string;
  xAxisLabel: string;
  xAxisOrigin: boolean;
}

const Y_SHAPE = { signed: true, ints: 4, decimals: 2 } as const;

/** The axis of a show, or null when it is off or its Y is blank or cannot be used: then nothing is drawn and no figure changes. */
export function xAxisOf(job: AxisJob): XAxis | null {
  if (!job.xAxisShow) return null;
  const y = readFigure(job.xAxisY, Y_SHAPE);
  return y === null ? null : { y, label: job.xAxisLabel.trim() || AXIS_LABEL_DEFAULT, origin: job.xAxisOrigin };
}

/** How far printed Y figures move: the axis Y when it is the origin, otherwise 0. */
export const originShift = (axis: XAxis | null | undefined): number => (axis?.origin ? axis.y : 0);

/** To a thousandth, so a report figure keeps its decimals, and never a negative zero. */
const tidy = (v: number): number => Math.round(v * 1000) / 1000 + 0;

/** A Soundvision Y as it is printed. */
export const shiftY = (y: number, shift: number): number => (shift === 0 ? y : tidy(y - shift));

/** Rows with a Y, as they are printed. */
export const shiftRows = <T extends { y: number }>(rows: T[], shift: number): T[] => (shift === 0 ? rows : rows.map((r) => ({ ...r, y: shiftY(r.y, shift) })));

/** "DSE (Soundvision Y = 4.50 m)": how every output says where the axis is. */
export const axisWhere = (axis: XAxis): string => `${axis.label} (Soundvision Y = ${axis.y.toFixed(2)} m)`;

/** A figure of plain digits, a point and at most two decimals, with no limit on its size: the limit is judged on what is stored. */
const PLAIN = /^-?\d+(\.\d{1,2})?$/;

const moved = (text: string, by: number): string => (by !== 0 && PLAIN.test(text.trim()) ? String(tidy(Number(text.trim()) + by)) : text);

/** What a Y box shows for a stored figure. Text that is not a figure is shown as it is. */
export const typedShown = (stored: string, shift: number): string => moved(stored, -shift);
/** What is stored for what was typed in a Y box. Text that is not a figure is stored as typed. */
export const typedStored = (typed: string, shift: number): string => moved(typed, shift);
