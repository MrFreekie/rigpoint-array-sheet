// Zod schema for saved files (*.arraysheet.json, format "arraysheet/29").
// Every opened file is untrusted: it is validated here before anything reads it.

import { z } from 'zod';
import { CART_SIZE_MAX, CART_SIZES_MAX, CART_TYPE_MAX } from '../engine/carts';
import { DEPTH_MAX_M, isValidDepth } from '../engine/depth';
import { EXTRA_WEIGHT_MAX_KG, isValidExtra } from '../engine/extra-weight';
import { BRIDGE_FIGURE_MAX, BRIDGE_PICKUPS_MAX, BRIDGE_PICKUPS_MIN, CABLE_BRIDGES_MAX } from '../engine/cable-bridges';
import { AXIS_LABEL_MAX } from '../engine/x-axis';
import { CABLE_PICKS_MAX, CUSTOM_POINTS_MAX, isValidCoord, POINT_COORD_MAX_M, POINT_NAME_MAX, POINT_NOTES_MAX } from '../engine/extra-points';
import { GRID_MAX_M, GRID_MIN_M } from '../engine/grid';
import { SHAPES, SYMBOL_VALUE_MAX } from '../engine/markers';
import { AMP_IP_MAX, AMP_OUTPUTS, AMP_PREFIX_MAX, isValidAmpPrefix, isValidAmpIp, PATCH_MAX } from '../engine/patch';
import { UNDERLAY_MAX_EDGES, UNDERLAY_MAX_LAYERS, UNDERLAY_NAME_MAX, UNDERLAY_STEPS, unpackEdges } from '../engine/underlay';
import { STATUSES } from '../files/doc';
import {
  MAX_CABINETS_PER_SOURCE,
  MAX_FIXATIONS_PER_SOURCE,
  MAX_PICKUPS_PER_SOURCE,
  MAX_PROBLEMS,
  MAX_SOURCES,
  MAX_TEXT_LENGTH,
  MAX_WARNINGS_PER_SOURCE,
} from '../files/limits';
import { APPROVED_BY_MAX } from '../files/approval';
import { REVISION_MAX } from '../files/revision';
import { CLOUD_URL_MAX, isCloudUrl } from '../files/cloud-url';
import { isShowDate } from '../files/show-date';
import { isValidLogo } from '../files/logo';
import { ProblemSchema, ReportSchema } from './report';

export const FORMAT_NAME = 'arraysheet';
export const FORMAT_VERSION = 34;
export const FORMAT = `${FORMAT_NAME}/${FORMAT_VERSION}`;

/** The longest Origin (P0) note the file accepts. */
export const ORIGIN_MAX = 100;
/** The longest card title and the longest note for one array. */
export const TITLE_MAX = 60;
export const NOTES_MAX = 300;
/** The longest note for the whole show. */
export const SHOW_NOTES_MAX = 500;

const MarkerSchema = z.object({
  shape: z.enum(SHAPES, { error: 'A pickup symbol must be one of the four shapes' }),
});

const SymbolValueSchema = z
  .string({ error: 'The value of a symbol must be text' })
  .min(1, { error: 'The value of a symbol cannot be blank' })
  .max(SYMBOL_VALUE_MAX, { error: `The value of a symbol is longer than ${SYMBOL_VALUE_MAX} characters` });

const CartSizeSchema = z.object({
  type: z
    .string({ error: 'A cart size needs the type of enclosure as text' })
    .min(1, { error: 'A cart size needs the type of enclosure' })
    .max(CART_TYPE_MAX, { error: 'The type of a cart size is too long' }),
  size: z
    .number({ error: 'A cart size must be a number' })
    .int({ error: 'A cart size must be a whole number' })
    .min(1, { error: `A cart size must be between 1 and ${CART_SIZE_MAX}` })
    .max(CART_SIZE_MAX, { error: `A cart size must be between 1 and ${CART_SIZE_MAX}` }),
});

const ExtraWeightSchema = z
  .string({ error: 'An additional weight must be text' })
  .refine(isValidExtra, { error: `An additional weight must be blank or a number of kilograms from 0 to ${EXTRA_WEIGHT_MAX_KG} with at most 2 decimals` });

const DepthSchema = z
  .string({ error: 'A pickup to max depth must be text' })
  .refine(isValidDepth, { error: `A pickup to max depth must be blank or a number of metres above 0 and up to ${DEPTH_MAX_M} with at most 2 decimals` });

const CartSchema = z.object({
  manual: z.boolean({ error: 'Carts must be set by hand or automatic' }),
  breaks: z.array(z.number({ error: 'A cart break must be a number' }).int({ error: 'A cart break must be a whole number' }), { error: 'Cart breaks must be a list' }),
});

// A feeder or a way is short text. A space at either end is not kept, so it is trimmed on opening.
const PatchValueSchema = z
  .string({ error: 'A feeder or a way must be text' })
  .max(PATCH_MAX, { error: `A feeder or a way is at most ${PATCH_MAX} characters` })
  // eslint-disable-next-line no-control-regex
  .refine((t) => !/[\u0000-\u001f\u007f]/.test(t), { error: 'A feeder or a way cannot hold line breaks or control characters' })
  .transform((t) => t.trim());
// An Amp IP is blank or a loose device number: 1 to 254, or two of them joined by a point, so at most 7 characters. An output is blank or one of the list.
const AmpIpSchema = z
  .string({ error: 'An Amp IP must be text' })
  .max(AMP_IP_MAX, { error: `An Amp IP is at most ${AMP_IP_MAX} characters` })
  .refine(isValidAmpIp, { error: 'An Amp IP must be blank, a number from 1 to 254, or two of them joined by a point' })
  // eslint-disable-next-line no-control-regex
  .refine((t) => !/[\u0000-\u001f\u007f]/.test(t), { error: 'An Amp IP cannot hold line breaks or control characters' })
  .transform((t) => t.trim());
const AmpOutputSchema = z.enum(['', ...AMP_OUTPUTS], { error: `An output must be blank or one of ${AMP_OUTPUTS.join(', ')}` });
const PatchRowSchema = z.object({ feeder: PatchValueSchema, way: PatchValueSchema, ip: AmpIpSchema, output: AmpOutputSchema });

/** The longest packed line list for one shade of one layer: far more than the line limit needs. */
const PACKED_MAX = 2_000_000;

const UnderlaySchema = z
  .object({
    layers: z.array(
      z.object({
        name: z.string({ error: 'A venue layer name must be text' }).min(1, { error: 'A venue layer needs a name' }).max(UNDERLAY_NAME_MAX, { error: 'A venue layer name is too long' }).refine((t) => !CONTROL.test(t), { error: 'A venue layer name cannot hold line breaks or control characters' }),
        hidden: z.boolean({ error: 'A venue layer must be shown or hidden' }),
        shades: z
          .array(
            z.object({
              step: z.number({ error: 'A venue shade must be a number' }).int({ error: 'A venue shade must be a whole number' }).min(0, { error: 'A venue shade is out of range' }).max(UNDERLAY_STEPS - 1, { error: 'A venue shade is out of range' }),
              edges: z.string({ error: 'Venue lines must be text' }).max(PACKED_MAX, { error: 'The venue lines are too long' }),
            }),
            { error: 'Venue shades must be a list' },
          )
          .max(UNDERLAY_STEPS, { error: 'A venue layer has too many shades' }),
      }),
      { error: 'Venue layers must be a list' },
    ).max(UNDERLAY_MAX_LAYERS, { error: 'The venue has too many layers' }),
    offset_y: z.string({ error: 'The venue Y offset must be text' }).max(8, { error: 'The venue Y offset is too long' }).refine(isValidCoord, { error: 'The venue Y offset must be a figure in metres, or blank' }),
  })
  .nullable();

const LineRefSchema = z
  .object({
    array: z.number({ error: 'An auto cable pick line must name an array by number' }).int({ error: 'An auto cable pick line must name an array by a whole number' }).min(0, { error: 'An auto cable pick line names an array that is not in the report' }),
    pickup: z.enum(['front', 'rear', 'pair'], { error: 'An auto cable pick line must use the front pickup, the rear pickup or the pair' }),
  })
  .nullable();

const PointWeightSchema = z
  .string({ error: 'The weight of a rigging point must be text' })
  .refine(isValidExtra, { error: `The weight of a rigging point must be blank or a number of kilograms from 0 to ${EXTRA_WEIGHT_MAX_KG} with at most 2 decimals` });

const PointNotesSchema = z.string({ error: 'The note of a rigging point must be text' }).max(POINT_NOTES_MAX, { error: `The note of a rigging point is longer than ${POINT_NOTES_MAX} characters` });

const CoordSchema = z
  .string({ error: 'The X and Y of a custom point must be text' })
  .refine(isValidCoord, { error: `The X and Y of a custom point must be blank or a number of metres up to ${POINT_COORD_MAX_M} either way with at most 2 decimals` });

const MotorSchema = z.object({ feeder: PatchValueSchema, way: PatchValueSchema, channel: PatchValueSchema.optional() });

const CablePickSchema = z.object({
  motor: MotorSchema.optional(),
  twin_motor: MotorSchema.optional(),
  a: LineRefSchema,
  b: LineRefSchema,
  shape: z.enum(SHAPES, { error: 'An auto cable pick symbol must be one of the four shapes' }),
  weight: PointWeightSchema,
  mirror: z.boolean({ error: 'The mirror choice of an auto cable pick must be true or false' }),
  notes: PointNotesSchema,
});

const ZSchema = z
  .string({ error: 'The Z height of a custom point must be text' })
  .refine(isValidCoord, { error: `The Z height of a custom point must be blank or a number of metres up to ${POINT_COORD_MAX_M} either way with at most 2 decimals` });

// A prefix is 1 to 4 letters or digits, kept as typed, so a label made from it stays on one line and says what it is.
const PrefixSchema = (what: string) => z.string({ error: `${what} prefix must be text` }).regex(/^[A-Za-z0-9]{1,4}$/, { error: `${what} prefix must be 1 to 4 letters or digits` });

const CustomPointSchema = z.object({
  motor: MotorSchema.optional(),
  name: z.string({ error: 'The name of a custom point must be text' }).max(POINT_NAME_MAX, { error: `The name of a custom point is longer than ${POINT_NAME_MAX} characters` }),
  x: CoordSchema,
  y: CoordSchema,
  z: ZSchema,
  shape: z.enum(SHAPES, { error: 'A custom point symbol must be one of the four shapes' }),
  weight: PointWeightSchema,
  notes: PointNotesSchema,
});

// A bridge's figures are saved as typed, even when they cannot be used, so the file reopens with the same red box and the bridge is not
// placed and says which figure to check. The weights of a bridge keep the strict rule of every other weight and are saved blank when red.
const BridgeFigureSchema = z.string({ error: 'must be text' }).max(BRIDGE_FIGURE_MAX, { error: `is longer than ${BRIDGE_FIGURE_MAX} characters` });

const BridgePickupSchema = z.object({
  motor: MotorSchema.optional(),
  twin_motor: MotorSchema.optional(),
  extra: z.string({ error: 'must be text' }).refine(isValidExtra, { error: `must be blank or a number of kilograms from 0 to ${EXTRA_WEIGHT_MAX_KG} with at most 2 decimals` }),
});

const CableBridgeSchema = z.object({
  x: BridgeFigureSchema,
  y: BridgeFigureSchema,
  z1: BridgeFigureSchema,
  length: BridgeFigureSchema,
  azimuth: BridgeFigureSchema,
  width: BridgeFigureSchema,
  z2: BridgeFigureSchema,
  weight: z.string({ error: 'must be text' }).refine(isValidExtra, { error: `must be blank or a number of kilograms from 0 to ${EXTRA_WEIGHT_MAX_KG} with at most 2 decimals` }),
  shape: z.enum(SHAPES, { error: 'must be one of the four shapes' }),
  mirror: z.boolean({ error: 'must be true or false' }),
  pickups: z
    .array(BridgePickupSchema, { error: 'must be a list' })
    .min(BRIDGE_PICKUPS_MIN, { error: `needs at least ${BRIDGE_PICKUPS_MIN}` })
    .max(BRIDGE_PICKUPS_MAX, { error: `has more than ${BRIDGE_PICKUPS_MAX}` }),
});

/** Line breaks and every other control character: none of them belongs in a name, a figure or a label. Written as escapes, never as the raw bytes. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
/** The same, except that a line break (and no other) may stay: for the notes, which are written over several lines. */
// eslint-disable-next-line no-control-regex
const CONTROL_NOT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/;

/** One line of text of at most `max` characters. The one helper for text in a file: it refuses control characters. */
const text = (what: string, max = 500) =>
  z
    .string({ error: `${what} must be text` })
    .max(max, { error: `${what} is too long` })
    .refine((t) => !CONTROL.test(t), { error: `${what} cannot hold line breaks or control characters` });

/** Notes: text of at most `max` characters that may hold line breaks but no other control character. */
const lines = (what: string, max: number) =>
  z
    .string({ error: `${what} must be text` })
    .max(max, { error: `${what} is too long` })
    .refine((t) => !CONTROL_NOT_NEWLINE.test(t), { error: `${what} cannot hold control characters` });

export const ArrayFileSchema = z
  .object({
    format: z.literal(FORMAT, { error: `File format must be "${FORMAT}"` }),
    app_version: text('App version', 40),
    saved_at: z.iso.datetime({ error: 'Saved at must be a date and time' }),
    status: z.enum(STATUSES, { error: 'Status must be draft or issued' }),
    revision: text('Revision', REVISION_MAX),
    revision_date: text('Revision date', 10).default(''),
    // True only on a file that was Superseded before format 28 had two statuses. It prints a line saying so, and a new revision clears it.
    // Both this and the revision date are blank when a file of format 28 saved earlier, while the format was still being built, lacks them.
    replaced: z.boolean({ error: 'Replaced must be true or false' }).default(false),
    approved_by: text('Approved by', APPROVED_BY_MAX),
    approved_on: text('Approval date', 10),
    source_name: text('Source name', 300),
    job: z.object({
      show: text('Show'),
      venue: text('Venue'),
      engineer: text('Engineer'),
      company: text('Company'),
      z_axis_zero: text('Soundvision Z zero'),
      origin: text('Soundvision Origin (P0)', ORIGIN_MAX),
      side_labels: z.boolean({ error: 'Side labels must be true or false' }),
      grid_m: z.number({ error: 'Grid size must be a number' }).min(GRID_MIN_M, { error: `Grid size must be at least ${GRID_MIN_M} m` }).max(GRID_MAX_M, { error: `Grid size must be at most ${GRID_MAX_M} m` }),
      notes: lines('Show notes', SHOW_NOTES_MAX),
      show_date: text('Show date', 10),
      cloud_url: text('Cloud link', CLOUD_URL_MAX),
      prefix_pa: PrefixSchema('Array pickups'),
      prefix_cp: PrefixSchema('Auto cable picks'),
      prefix_cb: PrefixSchema('Cable bridges'),
      prefix_custom: PrefixSchema('Custom points'),
      mirror_auto: z.boolean({ error: 'Copy changes to the mirror must be true or false' }),
      motor_show: z.boolean({ error: 'Motor patching must be true or false' }),
      amp_show: z.boolean({ error: 'Show Amp IP and Output must be true or false' }),
      amp_ip_prefix_show: z.boolean({ error: 'Show the Amp IP prefix must be true or false' }),
      amp_ip_prefix: z
        .string({ error: 'The Amp IP prefix must be text' })
        .max(AMP_PREFIX_MAX, { error: `The Amp IP prefix is at most ${AMP_PREFIX_MAX} characters` })
        .refine(isValidAmpPrefix, { error: 'The Amp IP prefix can hold only letters, digits, points, hyphens and colons' }),
      show_cl: z.boolean({ error: 'Show CL on the plot must be true or false' }),
      x_axis_show: z.boolean({ error: 'Show an X axis must be true or false' }),
      x_axis_y: z.string({ error: 'The X axis Y must be text' }).max(8, { error: 'The X axis Y is too long' }).refine(isValidCoord, { error: 'The X axis Y must be a figure in metres, or blank' }),
      x_axis_label: text('X axis label', AXIS_LABEL_MAX),
      x_axis_origin: z.boolean({ error: 'Use the X axis as the origin must be true or false' }),
      logo: z.string({ error: 'Logo must be text' }).refine(isValidLogo, { error: 'The logo must be blank or a small PNG picture' }),
    }),
    offsets: z.array(text('Build level offset', 20), { error: 'Offsets must be a list' }),
    print: z.array(z.boolean({ error: 'Print must be true or false' }), { error: 'Print choices must be a list' }),
    titles: z.array(text('Title', TITLE_MAX), { error: 'Titles must be a list' }),
    notes: z.array(lines('Notes', NOTES_MAX), { error: 'Notes must be a list' }),
    deleted: z.array(z.boolean({ error: 'Deleted must be true or false' }), { error: 'Deleted choices must be a list' }),
    plot: z.array(z.boolean({ error: 'Include on the rigging plot must be true or false' }), { error: 'The choices of what is on the rigging plot must be a list' }),
    print_plot: z.boolean({ error: 'Print rigging plot must be true or false' }),
    show_position: z.boolean({ error: 'Show position must be true or false' }),
    show_outlines: z.boolean({ error: 'Show outlines must be true or false' }),
    markers: z.array(z.object({ front: MarkerSchema, rear: MarkerSchema }), { error: 'Pickup symbols must be a list' }),
    symbol_values: z.object({ two: SymbolValueSchema, one: SymbolValueSchema, half: SymbolValueSchema, quarter: SymbolValueSchema }),
    extra_weight: z.array(z.object({ front: ExtraWeightSchema, rear: ExtraWeightSchema }), { error: 'Additional weights must be a list' }),
    max_depth_m: z.array(DepthSchema, { error: 'Pickup to max depths must be a list' }),
    patch: z.array(z.array(PatchRowSchema, { error: 'The cable patch of an array must be a list' }), { error: 'Cable patches must be a list' }),
    motor_patch: z.array(z.object({ front: MotorSchema, rear: MotorSchema }), { error: 'Motor patches must be a list' }),
    cart_sizes: z.array(CartSizeSchema, { error: 'Cart sizes must be a list' }).max(CART_SIZES_MAX, { error: `There are more than ${CART_SIZES_MAX} cart sizes` }),
    carts: z.array(CartSchema, { error: 'Carts must be a list' }),
    underlay: UnderlaySchema,
    cable_picks: z.array(CablePickSchema, { error: 'Auto cable picks must be a list' }).max(CABLE_PICKS_MAX, { error: `There are more than ${CABLE_PICKS_MAX} auto cable picks` }),
    custom_points: z.array(CustomPointSchema, { error: 'Custom points must be a list' }).max(CUSTOM_POINTS_MAX, { error: `There are more than ${CUSTOM_POINTS_MAX} custom points` }),
    cable_bridges: z.array(CableBridgeSchema, { error: 'Cable bridges must be a list' }).max(CABLE_BRIDGES_MAX, { error: `There are more than ${CABLE_BRIDGES_MAX} cable bridges` }),
    report: ReportSchema,
    problems: z.array(ProblemSchema, { error: 'Problems must be a list' }).max(MAX_PROBLEMS, { error: 'There are too many problems listed' }),
  })
  .superRefine((file, ctx) => {
    const { sources } = file.report;
    if (sources.length > MAX_SOURCES) {
      ctx.addIssue({ code: 'custom', path: ['report', 'sources'], message: `There are more than ${MAX_SOURCES} arrays` });
      return;
    }
    if (file.offsets.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['offsets'], message: 'There must be one build level offset for each array' });
    }
    if (file.print.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['print'], message: 'There must be one print choice for each array' });
    }
    if (file.titles.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['titles'], message: 'There must be one title for each array' });
    }
    if (file.notes.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['notes'], message: 'There must be one note for each array' });
    }
    if (file.deleted.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['deleted'], message: 'There must be one deleted choice for each array' });
    }
    if (file.plot.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['plot'], message: 'There must be one rigging plot choice for each array' });
    }
    if (file.markers.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['markers'], message: 'There must be one pair of pickup symbols for each array' });
    }
    if (file.max_depth_m.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['max_depth_m'], message: 'There must be one pickup to max depth for each array' });
    }
    if (file.extra_weight.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['extra_weight'], message: 'There must be one pair of additional weights for each array' });
    }
    if (file.motor_patch.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['motor_patch'], message: 'There must be one motor patch for each array' });
    }
    if (file.patch.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['patch'], message: 'There must be one cable patch for each array' });
    } else {
      file.patch.forEach((rows, i) => {
        const count = sources[i]?.cabinets.length ?? 0;
        if (rows.length !== count) ctx.addIssue({ code: 'custom', path: ['patch', i], message: `The cable patch of array ${i + 1} must have one feeder and way for each of its ${count} enclosures` });
      });
    }
    const seenTypes = new Set<string>();
    file.cart_sizes.forEach((c, i) => {
      const key = c.type.trim().toLowerCase();
      // eslint-disable-next-line no-control-regex
      if (c.type.trim() === '' || /[\u0000-\u001f\u007f]/.test(c.type)) ctx.addIssue({ code: 'custom', path: ['cart_sizes', i, 'type'], message: 'The type of a cart size cannot be blank or hold control characters' });
      else if (seenTypes.has(key)) ctx.addIssue({ code: 'custom', path: ['cart_sizes', i, 'type'], message: `The cart size for ${c.type} is listed twice` });
      seenTypes.add(key);
    });
    if (file.carts.length !== sources.length) {
      ctx.addIssue({ code: 'custom', path: ['carts'], message: 'There must be one set of carts for each array' });
    } else {
      file.carts.forEach((c, i) => {
        const count = sources[i]?.cabinets.length ?? 0;
        if (!c.manual && c.breaks.length > 0) ctx.addIssue({ code: 'custom', path: ['carts', i], message: `The carts of array ${i + 1} are automatic, so they cannot list breaks` });
        c.breaks.forEach((b, n) => {
          if (b < 1 || b >= count) ctx.addIssue({ code: 'custom', path: ['carts', i, 'breaks', n], message: `A cart break of array ${i + 1} must fall between two of its ${count} enclosures` });
          else if (n > 0 && b <= (c.breaks[n - 1] as number)) ctx.addIssue({ code: 'custom', path: ['carts', i, 'breaks', n], message: `The cart breaks of array ${i + 1} must run from the top down, once each` });
        });
      });
    }
    for (const shape of SHAPES) {
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u001f\u007f]/.test(file.symbol_values[shape])) ctx.addIssue({ code: 'custom', path: ['symbol_values', shape], message: 'The value of a symbol cannot hold line breaks or control characters' });
    }
    if (file.underlay) {
      let edges = 0;
      file.underlay.layers.forEach((layer, li) =>
        layer.shades.forEach((shade, si) => {
          const lines = unpackEdges(shade.edges);
          if (lines === null) ctx.addIssue({ code: 'custom', path: ['underlay', 'layers', li, 'shades', si, 'edges'], message: 'The venue lines could not be read' });
          else edges += lines.length / 4;
        }),
      );
      if (edges > UNDERLAY_MAX_EDGES) ctx.addIssue({ code: 'custom', path: ['underlay'], message: `The venue has more than ${UNDERLAY_MAX_EDGES} lines` });
    }
    file.cable_picks.forEach((p, i) => {
      for (const key of ['a', 'b'] as const) {
        const ref = p[key];
        if (ref && ref.array >= sources.length) ctx.addIssue({ code: 'custom', path: ['cable_picks', i, key, 'array'], message: 'An auto cable pick line names an array that is not in the report' });
      }
      if (CONTROL.test(p.notes)) ctx.addIssue({ code: 'custom', path: ['cable_picks', i, 'notes'], message: 'The note of an auto cable pick cannot hold line breaks or control characters' });
    });
    file.custom_points.forEach((p, i) => {
      if (CONTROL.test(p.name + p.notes)) ctx.addIssue({ code: 'custom', path: ['custom_points', i], message: 'The name and note of a custom point cannot hold line breaks or control characters' });
    });
    file.cable_bridges.forEach((b, i) => {
      for (const key of ['x', 'y', 'z1', 'length', 'azimuth', 'width', 'z2'] as const) {
        if (CONTROL.test(b[key])) ctx.addIssue({ code: 'custom', path: ['cable_bridges', i, key], message: 'cannot hold line breaks or control characters' });
      }
    });
    if (file.revision_date !== '' && !isShowDate(file.revision_date)) {
      ctx.addIssue({ code: 'custom', path: ['revision_date'], message: 'The revision date must be a real date or blank' });
    }
    if (file.job.show_date !== '' && !isShowDate(file.job.show_date)) {
      ctx.addIssue({ code: 'custom', path: ['job', 'show_date'], message: 'The show date must be a real date or blank' });
    }
    if (file.job.cloud_url !== '' && !isCloudUrl(file.job.cloud_url)) {
      ctx.addIssue({ code: 'custom', path: ['job', 'cloud_url'], message: 'The cloud link must be a web address (http or https) or blank' });
    }
    // The show notes may hold line breaks, nothing else that is not text.
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(file.job.notes)) {
      ctx.addIssue({ code: 'custom', path: ['job', 'notes'], message: 'The show notes cannot hold control characters' });
    }
    file.titles.forEach((t, i) => {
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u001f\u007f]/.test(t)) ctx.addIssue({ code: 'custom', path: ['titles', i], message: 'A title cannot hold line breaks or control characters' });
    });
    file.notes.forEach((t, i) => {
      // A note may hold line breaks, nothing else that is not text.
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(t)) ctx.addIssue({ code: 'custom', path: ['notes', i], message: 'A note cannot hold control characters' });
    });
    sources.forEach((s, i) => {
      const at = ['report', 'sources', i] as const;
      if (s.cabinets.length > MAX_CABINETS_PER_SOURCE) {
        ctx.addIssue({ code: 'custom', path: [...at, 'cabinets'], message: `There are more than ${MAX_CABINETS_PER_SOURCE} enclosures` });
      }
      if (s.warnings.length > MAX_WARNINGS_PER_SOURCE) {
        ctx.addIssue({ code: 'custom', path: [...at, 'warnings'], message: `There are more than ${MAX_WARNINGS_PER_SOURCE} warnings` });
      }
      if (s.pickups.length > MAX_PICKUPS_PER_SOURCE) {
        ctx.addIssue({ code: 'custom', path: [...at, 'pickups'], message: `There are more than ${MAX_PICKUPS_PER_SOURCE} pickups` });
      }
      if ((s.fixations?.length ?? 0) > MAX_FIXATIONS_PER_SOURCE) {
        ctx.addIssue({ code: 'custom', path: [...at, 'fixations'], message: `There are more than ${MAX_FIXATIONS_PER_SOURCE} fixations` });
      }
      const long: [string, string][] = [
        ['name', s.name],
        ['bumper', s.bumper ?? ''],
        ['configuration', s.configuration ?? ''],
      ];
      s.fixations?.forEach((f, fi) => {
        if (f.name.length > MAX_TEXT_LENGTH) ctx.addIssue({ code: 'custom', path: [...at, 'fixations', fi, 'name'], message: 'is too long' });
      });
      for (const [key, value] of long) {
        if (value.length > MAX_TEXT_LENGTH) ctx.addIssue({ code: 'custom', path: [...at, key], message: 'is too long' });
      }
      s.warnings.forEach((w, wi) => {
        if (w.message.length > MAX_TEXT_LENGTH || w.title.length > MAX_TEXT_LENGTH) {
          ctx.addIssue({ code: 'custom', path: [...at, 'warnings', wi], message: 'is too long' });
        }
      });
    });
  });

export type ArrayFile = z.infer<typeof ArrayFileSchema>;
