// Zod schema for the report the engine returns. Anything that reads a stored report
// (later phases: saved files, autosave) validates it here first, as untrusted input.

import { z } from 'zod';
import { AUTOFILTER_MAX, LF_POLAR_MAX, PICKUP_CODE_MAX, TUNING_FIGURE_MAX, TUNING_GROUP_MAX } from '../engine/parse';
import { CABINET_TEXT_MAX, GROUP_NAME_MAX, GROUPS_MAX, PROBLEM_MESSAGE_MAX, REPORT_TEXT_MAX, WARNING_MESSAGE_MAX, WARNING_TITLE_MAX } from '../engine/report-text';
import type { ParseResult } from '../engine/types';

const num = () => z.number({ error: 'must be a number' }).finite({ error: 'must be a finite number' });
/** Text of a report is cut to a length a real report never reaches, at import and here, so every report that is read can be saved. */
const bounded = (max: number) =>
  z
    .string({ error: 'must be text' })
    .max(max, { error: `is longer than ${max} characters` })
    // eslint-disable-next-line no-control-regex
    .refine((t) => !/[\u0000-\u001f\u007f]/.test(t), { error: 'cannot hold line breaks or control characters' });

const Point3Schema = z.object({ x: num(), y: num(), z: num() });

const NUMBER_TEXT = /^-?\d+(?:\.\d+)?$/;

/** A figure copied as the PDF prints it: a number as text, or null. */
const figure = () =>
  z
    .string({ error: 'must be text' })
    .max(TUNING_FIGURE_MAX, { error: 'is too long' })
    .regex(NUMBER_TEXT, { error: 'must be a number' })
    .nullable();

const TuningSchema = z.object({
  autofilter: z
    .string({ error: 'must be text' })
    .max(AUTOFILTER_MAX, { error: 'is too long' })
    // eslint-disable-next-line no-control-regex
    .refine((t) => !/[\u0000-\u001f\u007f]/.test(t), { error: 'cannot hold control characters' })
    .nullable(),
  lfContourFrequency: figure(),
  lfContourGain: figure(),
  lfPolar: z
    .string({ error: 'must be text' })
    .max(LF_POLAR_MAX, { error: 'is too long' })
    // eslint-disable-next-line no-control-regex
    .refine((t) => !/[\u0000-\u001f\u007f]/.test(t), { error: 'cannot hold control characters' })
    .nullable()
    .optional(),
  zoom: figure(),
  delay: figure(),
  gain: figure(),
  groups: z.array(z.object({ group: z.string({ error: 'must be text' }).max(TUNING_GROUP_MAX, { error: 'is too long' }), delay: figure(), gain: figure() }), {
    error: 'must be a list',
  }),
});

const CabinetSchema = z.object({
  number: z.number({ error: 'Enclosure number must be a number' }).int({ error: 'Enclosure number must be a whole number' }).positive({ error: 'Enclosure number must be 1 or more' }),
  column: z.number({ error: 'Enclosure column must be a number' }).int({ error: 'Enclosure column must be a whole number' }).positive({ error: 'Enclosure column must be 1 or more' }).optional(),
  row: z.number({ error: 'Enclosure row must be a number' }).int({ error: 'Enclosure row must be a whole number' }).positive({ error: 'Enclosure row must be 1 or more' }).optional(),
  type: bounded(CABINET_TEXT_MAX),
  angle: num().nullable(),
  site: num().nullable(),
  topZ: num().nullable(),
  bottomZ: num().nullable(),
  panflex: bounded(CABINET_TEXT_MAX).nullable(),
});

const WarningSchema = z.object({
  severity: bounded(REPORT_TEXT_MAX),
  title: bounded(WARNING_TITLE_MAX),
  message: bounded(WARNING_MESSAGE_MAX),
});

const ArraySourceSchema = z.object({
  number: z.number({ error: 'Source number must be a number' }).int({ error: 'Source number must be a whole number' }),
  name: bounded(REPORT_TEXT_MAX),
  groups: z.array(bounded(GROUP_NAME_MAX), { error: 'Groups must be a list' }).max(GROUPS_MAX, { error: `An array sits in more than ${GROUPS_MAX} groups` }),
  configuration: bounded(REPORT_TEXT_MAX).nullable(),
  orientation: z.enum(['vertical', 'horizontal'], { error: 'Orientation must be "vertical" or "horizontal"' }).nullable(),
  mounting: z.enum(['flown', 'stacked'], { error: 'Mounting must be "flown" or "stacked"' }).nullable(),
  bumper: bounded(REPORT_TEXT_MAX).nullable(),
  motors: z.number({ error: 'Motors must be a number' }).int({ error: 'Motors must be a whole number' }).nonnegative({ error: 'Motors must not be negative' }).nullable(),
  pickups: z.array(
    z.object({
      which: z.enum(['front', 'rear'], { error: 'Pickup must be "front" or "rear"' }),
      side: z.enum(['left', 'right'], { error: 'Pickup side must be "left" or "right"' }).optional(),
      pullback: z.literal(true, { error: 'Pullback must be true when it is there' }).optional(),
      position: z.union([num(), z.string({ error: 'must be text' }).regex(new RegExp(`^[A-Za-z]{1,${PICKUP_CODE_MAX}}$`), { error: `must be a number or a code of up to ${PICKUP_CODE_MAX} letters` })], { error: `must be a number or a code of up to ${PICKUP_CODE_MAX} letters` }),
      at: Point3Schema,
    }),
    { error: 'Pickups must be a list' },
  ),
  fixationCount: z.number({ error: 'Fixations must be a number' }).int({ error: 'Fixations must be a whole number' }).nonnegative({ error: 'Fixations must not be negative' }).optional(),
  fixations: z.array(z.object({ name: bounded(REPORT_TEXT_MAX), at: Point3Schema }), { error: 'Fixations must be a list' }).optional(),
  position: Point3Schema.nullable(),
  site: num().nullable(),
  azimuth: num().nullable(),
  dimensions: Point3Schema.nullable(),
  bottomElevation: num().nullable(),
  topSite: num().nullable(),
  bottomSite: num().nullable(),
  weights: z.object({
    total: num().nullable(),
    enclosures: num().nullable(),
    frontMotorLoad: num().nullable(),
    rearMotorLoad: num().nullable(),
  }),
  cabinets: z.array(CabinetSchema, { error: 'Enclosures must be a list' }),
  warnings: z.array(WarningSchema, { error: 'Warnings must be a list' }),
  tuning: TuningSchema.optional(),
}).superRefine((source, ctx) => {
  if (source.tuning && source.tuning.groups.length > source.groups.length) {
    ctx.addIssue({ code: 'custom', path: ['tuning', 'groups'], message: 'lists more groups than the array sits in' });
  }
});

export const ReportSchema = z.object({
  document: z.object({
    version: bounded(REPORT_TEXT_MAX).nullable(),
    author: bounded(REPORT_TEXT_MAX).nullable(),
    date: bounded(REPORT_TEXT_MAX).nullable(),
    fileName: bounded(REPORT_TEXT_MAX).nullable(),
    distanceUnit: bounded(REPORT_TEXT_MAX).nullable(),
    weightUnit: bounded(REPORT_TEXT_MAX).nullable(),
  }),
  sources: z.array(ArraySourceSchema, { error: 'Sources must be a list' }),
});

export const ProblemSchema = z.object({
  level: z.enum(['error', 'check'], { error: 'Problem level must be "error" or "check"' }),
  source: bounded(REPORT_TEXT_MAX).nullable(),
  message: bounded(PROBLEM_MESSAGE_MAX),
});

export const ParseResultSchema = z.object({
  report: ReportSchema,
  problems: z.array(ProblemSchema),
  ok: z.boolean({ error: 'ok must be true or false' }),
});

// Compile-time check that the schema and the engine's types describe the same thing.
export const _schemaMatchesTypes: z.ZodType<ParseResult> = ParseResultSchema;
