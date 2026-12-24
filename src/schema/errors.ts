// Turns Zod issues into plain-English messages that say which field is wrong.

import type { z } from 'zod';
import { BRIDGE_FIELD } from '../engine/cable-bridges';

const FIELD_NAMES: Record<string, string> = {
  format: 'File format',
  app_version: 'App version',
  saved_at: 'Saved at',
  status: 'Status',
  revision: 'Revision',
  revision_date: 'Revision date',
  replaced: 'Replaced',
  approved_by: 'Approved by',
  approved_on: 'Approval date',
  source_name: 'Source name',
  job: 'Show details',
  show: 'Show',
  venue: 'Venue',
  engineer: 'System engineer',
  company: 'Company',
  z_axis_zero: 'Soundvision Z zero',
  origin: 'Soundvision Origin (P0)',
  side_labels: 'Side labels',
  grid_m: 'Grid size',
  notes: 'Notes',
  show_date: 'Show date',
  cloud_url: 'Cloud link',
  prefix_pa: 'Array pickups prefix',
  prefix_cp: 'Auto cable picks prefix',
  prefix_cb: 'Cable bridges prefix',
  prefix_custom: 'Custom points prefix',
  mirror_auto: 'Copy changes to the mirror',
  amp_show: 'Show Amp IP and Output',
  motor_show: 'Motor patching',
  motor_patch: 'Motor patch',
  amp_ip_prefix_show: 'Show the Amp IP prefix',
  amp_ip_prefix: 'Amp IP prefix',
  show_cl: 'Show CL on the plot',
  x_axis_show: 'Show an X axis',
  x_axis_y: 'X axis Y',
  x_axis_label: 'X axis label',
  x_axis_origin: 'Use the X axis as the origin',
  ip: 'Amp IP',
  output: 'Output',
  logo: 'Logo',
  titles: 'Card titles',
  deleted: 'Deleted arrays',
  markers: 'Pickup symbols',
  extra_weight: 'Additional weights',
  max_depth_m: 'Pickup to max depths',
  cart_sizes: 'Cart sizes',
  cable_bridges: 'Cable bridges',
  carts: 'Carts',
  breaks: 'Cart breaks',
  shape: 'Symbol',
  offsets: 'Build level offsets',
  print: 'Print choices',
  report: 'Report',
  document: 'Document',
  sources: 'Arrays',
  problems: 'Problems',
  fileName: 'File name',
  distanceUnit: 'Distance unit',
  weightUnit: 'Weight unit',
  bottomElevation: 'Bottom elevation',
  topSite: 'Top site',
  bottomSite: 'Bottom site',
  frontMotorLoad: 'Front motor load',
  rearMotorLoad: 'Rear motor load',
  cabinets: 'Enclosures',
  topZ: 'Top height',
  bottomZ: 'Bottom height',
  weights: 'Weights',
  total: 'Total weight',
  enclosures: 'Enclosure weight',
  panflex: 'Panflex',
  pickups: 'Pickups',
  side: 'Pickup side',
  pullback: 'Pullback mark',
  which: 'Pickup slot',
  fixations: 'Fixations',
  fixationCount: 'Number of fixations',
  warnings: 'Warnings',
  tuning: 'Tuning',
  autofilter: 'Autofilter',
  lfContourFrequency: 'LF Contour frequency',
  lfContourGain: 'LF Contour gain',
  lfPolar: 'LF polar pattern',
  zoom: 'Zoom factor',
  delay: 'Delay',
  gain: 'Gain',
  groups: 'Groups',
  group: 'Group',
};

/** The fields of a cable bridge, named as its box names them, because x and y mean something else in the report. */
const BRIDGE_FIELD_NAMES: Record<string, string> = BRIDGE_FIELD;

/** Describe a Zod issue path, e.g. "Array 2, Enclosures, entry 3, Top height". */
function describePath(path: readonly PropertyKey[]): string {
  const parts: string[] = [];
  const inBridge = path[0] === 'cable_bridges';
  for (let i = 0; i < path.length; i++) {
    const key = path[i];
    const next = path[i + 1];
    if (key === undefined) continue;
    if (key === 'report' && next !== undefined) continue;
    if (key === 'sources' && typeof next === 'number') {
      parts.push(`Array ${next + 1}`);
      i++;
    } else if (typeof key === 'number') {
      parts.push(`entry ${key + 1}`);
    } else {
      parts.push((inBridge ? BRIDGE_FIELD_NAMES[String(key)] : undefined) ?? FIELD_NAMES[String(key)] ?? String(key));
    }
  }
  return parts.join(', ');
}

/** Zod's own wording for a missing or wrongly typed value is not for a person. */
function plainMessage(message: string): string {
  const m = /^Invalid input: expected (.+), received (.+)$/.exec(message);
  if (!m) return message;
  return m[2] === 'undefined' ? 'is missing' : `must be ${m[1]}`;
}

export function formatIssues(error: z.ZodError, limit = 5): string[] {
  const lines = error.issues.slice(0, limit).map((issue) => {
    const where = describePath(issue.path);
    const message = plainMessage(issue.message);
    return where ? `${where}: ${message}` : message;
  });
  const more = error.issues.length - limit;
  if (more > 0) lines.push(`…and ${more} more problem${more === 1 ? '' : 's'}.`);
  return lines;
}
