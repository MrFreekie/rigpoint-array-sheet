// Compares a saved report with a newer one read from a fresh PDF, so the person can see exactly what
// the new PDF changes before choosing to update. Reads and compares; it does not decide anything.

import { pickupName, type ArraySource, type ArrayTuning, type PickupWord, type Report } from './types';

export interface Change {
  kind: 'added' | 'removed' | 'changed' | 'restored';
  /** The array concerned, or null for a change to the report as a whole. */
  array: string | null;
  /** The title the person gave the array, when it differs from its name in the report. Absent otherwise. */
  shownAs?: string;
  what: string;
  saved: string | null;
  now: string | null;
  /** How far a position or an azimuth moved, as "X +0.25 m, Z -0.40 m" or "+10 deg". Absent for anything else. */
  difference?: string;
}

const show = (v: string | number | null): string => (v === null ? 'not stated' : String(v));
const point = (p: { x: number; y: number; z: number } | null) => (p ? `${p.x}, ${p.y}, ${p.z}` : null);

/** The LF Contour of a source as one line, or 'not stated' when the report states neither figure. */
function lfContour(t: ArrayTuning): string {
  const parts = [t.lfContourFrequency === null ? null : `${t.lfContourFrequency} Hz`, t.lfContourGain === null ? null : `${t.lfContourGain} dB`];
  return parts.every((p) => p === null) ? 'not stated' : parts.map((p) => p ?? 'not stated').join(', ');
}

/** Every figure of an array as label and text, in the order they are listed. Tuning is listed only when both reports hold it. */
function facts(s: ArraySource, withTuning: boolean): Map<string, string> {
  const m = new Map<string, string>();
  m.set('Groups', s.groups.length > 0 ? s.groups.join(' > ') : 'none');
  m.set('Configuration', show(s.configuration));
  m.set('Bumper', show(s.bumper));
  m.set('Motors', show(s.motors));
  m.set('Position X, Y, Z', show(point(s.position)));
  m.set('Site', show(s.site));
  m.set('Azimuth', show(s.azimuth));
  m.set('Dimensions X, Y, Z', show(point(s.dimensions)));
  m.set('Bottom elevation', show(s.bottomElevation));
  m.set('Top site', show(s.topSite));
  m.set('Bottom site', show(s.bottomSite));
  m.set('Total weight', show(s.weights.total));
  m.set('Enclosure weight', show(s.weights.enclosures));
  // A report that names its pickups left and right, or one a pullback, names their motor loads so too.
  const sided = s.pickups.some((p) => p.side !== undefined);
  m.set(sided ? 'Left motor load' : 'Front motor load', show(s.weights.frontMotorLoad));
  m.set(sided ? 'Right motor load' : s.pickups.some((p) => p.pullback) ? 'Pullback motor load' : 'Rear motor load', show(s.weights.rearMotorLoad));
  for (const p of s.pickups) m.set(`${pickupName(p)} pickup`, `${p.position} at ${point(p.at)}`);
  if (s.fixationCount !== undefined) m.set('Fixations', show(s.fixationCount));
  // A name that repeats is told apart by its occurrence, so a change to any of them is listed.
  const seen = new Map<string, number>();
  for (const f of s.fixations ?? []) {
    const n = (seen.get(f.name) ?? 0) + 1;
    seen.set(f.name, n);
    m.set(n === 1 ? `Fixation ${f.name}` : `Fixation ${f.name} #${n}`, show(point(f.at)));
  }
  for (const c of s.cabinets) {
    m.set(
      c.column ? `Enclosure C${c.column} #${c.number}` : c.row ? `Enclosure R${c.row} #${c.number}` : `Enclosure #${c.number}`,
      `${c.type}, angle ${show(c.angle)}, site ${show(c.site)}, top ${show(c.topZ)}, bottom ${show(c.bottomZ)}, Panflex ${show(c.panflex)}`,
    );
  }
  s.warnings.forEach((w, i) => m.set(`Warning ${i + 1}`, `${w.severity}: ${w.title} ${w.message}`.trim()));
  const t = withTuning ? s.tuning : undefined;
  if (t) {
    m.set('Delay', show(t.delay));
    m.set('Gain', show(t.gain));
    m.set('Autofilter', show(t.autofilter));
    m.set('LF Contour', lfContour(t));
    m.set('LF polar pattern', show(t.lfPolar ?? null));
    m.set('Zoom factor', show(t.zoom));
    // A group is named by its place in the chain, so two groups of the same name do not overwrite each other.
    let from = 0;
    for (const [i, g] of t.groups.entries()) {
      const at = s.groups.indexOf(g.group, from);
      const place = at === -1 ? i + 1 : at + 1;
      if (at !== -1) from = at + 1;
      m.set(`Group ${place} (${g.group}) delay`, show(g.delay));
      m.set(`Group ${place} (${g.group}) gain`, show(g.gain));
    }
  }
  return m;
}

/** The figures of the positions and azimuths of an array, by the label its fact has, for the difference a change is told with. */
function figures(s: ArraySource): Map<string, { axes: string[]; values: number[]; unit: 'm' | 'deg' }> {
  const m = new Map<string, { axes: string[]; values: number[]; unit: 'm' | 'deg' }>();
  const place = (label: string, p: { x: number; y: number; z: number } | null) => {
    if (p) m.set(label, { axes: ['X', 'Y', 'Z'], values: [p.x, p.y, p.z], unit: 'm' });
  };
  place('Position X, Y, Z', s.position);
  if (s.azimuth !== null) m.set('Azimuth', { axes: [''], values: [s.azimuth], unit: 'deg' });
  for (const p of s.pickups) place(`${pickupName(p)} pickup`, p.at);
  const seen = new Map<string, number>();
  for (const f of s.fixations ?? []) {
    const n = (seen.get(f.name) ?? 0) + 1;
    seen.set(f.name, n);
    place(n === 1 ? `Fixation ${f.name}` : `Fixation ${f.name} #${n}`, f.at);
  }
  return m;
}

/** "+0.25" or "-0.40" in metres, "+10" or "-2.5" in degrees. An azimuth is turned to the short way round, so 350 to 10 is +20. */
function delta(was: number, now: number, unit: 'm' | 'deg'): string {
  let d = now - was;
  if (unit === 'deg') d = ((((d + 180) % 360) + 360) % 360) - 180;
  const text = unit === 'm' ? Math.abs(d).toFixed(2) : String(Number(Math.abs(d).toFixed(2)));
  return `${d < 0 ? '-' : '+'}${text} ${unit}`;
}

/** How far a position or azimuth moved, or undefined when the fact is neither or the figures are the same to the hundredth. */
function differenceOf(label: string, was: ReturnType<typeof figures>, now: ReturnType<typeof figures>): string | undefined {
  const a = was.get(label);
  const b = now.get(label);
  if (!a || !b || a.values.length !== b.values.length) return undefined;
  const parts = a.values.flatMap((v, i) => {
    const w = b.values[i] as number;
    return Math.abs(w - v) < 0.005 ? [] : [`${a.axes[i] ? `${a.axes[i]} ` : ''}${delta(v, w, a.unit)}`];
  });
  return parts.length > 0 ? parts.join(', ') : undefined;
}

function diffFacts(array: string, a: Map<string, string>, b: Map<string, string>, out: Change[], was: ReturnType<typeof figures>, now: ReturnType<typeof figures>) {
  for (const [what, saved] of a) {
    const next = b.get(what);
    if (next === undefined) out.push({ kind: 'removed', array, what, saved, now: null });
    else if (next !== saved) {
      const difference = differenceOf(what, was, now);
      out.push({ kind: 'changed', array, what, saved, now: next, ...(difference ? { difference } : {}) });
    }
  }
  for (const [what, now] of b) {
    if (!a.has(what)) out.push({ kind: 'added', array, what, saved: null, now });
  }
}

/**
 * Arrays are matched by name. Two arrays with the same name are matched in the order they appear.
 * An array in `deleted` (positions in the saved report) that is in the new PDF comes back, so it is listed as restored
 * instead of figure by figure. One that is not in the new PDF is not listed.
 */
export function compareReports(
  saved: Report,
  next: Report,
  deleted: ReadonlySet<number> = new Set(),
  titles: Readonly<Record<number, string>> = {},
  /** Plot symbols Update from PDF cannot follow, because the array or its pickup is not in the new PDF. They go back to the default. */
  symbolsReset: readonly { array: string; side: PickupWord; value: string; fallback: string }[] = [],
  /** Cable patches Update from PDF cannot follow, because the array has a different number of enclosures in the new PDF. They are cleared. */
  patchReset: readonly { array: string; rows: number; nowRows: number }[] = [],
  /** Carts the person cut by hand that Update from PDF cannot follow, because the rows or their types differ in the new PDF. They go back to automatic. */
  cartReset: readonly { array: string; groups: string }[] = [],
  /** Additional weights Update from PDF cannot follow, because the array or its pickup is not in the new PDF. They are dropped. */
  extraReset: readonly { array: string; side: PickupWord; weight: string }[] = [],
): Change[] {
  const out: Change[] = [];

  const doc: [string, string | null, string | null][] = [
    ['Soundvision version', saved.document.version, next.document.version],
    ['Report date', saved.document.date, next.document.date],
    ['Project file name', saved.document.fileName, next.document.fileName],
  ];
  for (const [what, a, b] of doc) {
    if (a !== b) out.push({ kind: 'changed', array: null, what, saved: show(a), now: show(b) });
  }

  // A file saved before the app read tuning has none. Updating from the same report reads it.
  if (saved.sources.every((s) => s.tuning === undefined) && next.sources.some((s) => s.tuning !== undefined)) {
    out.push({ kind: 'changed', array: null, what: 'Tuning values', saved: 'not in this file', now: 'read from the new PDF' });
  }

  const queues = new Map<string, ArraySource[]>();
  for (const s of next.sources) queues.set(s.name, [...(queues.get(s.name) ?? []), s]);
  const matched = new Set<ArraySource>();
  for (const [i, s] of saved.sources.entries()) {
    const match = queues.get(s.name)?.shift();
    const first = out.length;
    // Whatever this array adds to the list says which title the person gave it.
    const title = titles[i]?.trim();
    const label = () => {
      if (title && title !== s.name) for (const c of out.slice(first)) c.shownAs = title;
    };
    if (deleted.has(i)) {
      if (match) {
        matched.add(match);
        out.push({ kind: 'restored', array: s.name, what: 'Array', saved: 'deleted in this file', now: 'in the new PDF, so it comes back' });
      }
      label();
      continue;
    }
    if (!match) {
      out.push({ kind: 'removed', array: s.name, what: 'Array', saved: 'in the saved file', now: null });
      label();
      continue;
    }
    matched.add(match);
    const withTuning = s.tuning !== undefined && match.tuning !== undefined;
    diffFacts(s.name, facts(s, withTuning), facts(match, withTuning), out, figures(s), figures(match));
    label();
  }
  for (const s of next.sources) {
    if (!matched.has(s)) out.push({ kind: 'added', array: s.name, what: 'Array', saved: null, now: 'in the new PDF' });
  }
  for (const r of symbolsReset) {
    out.push({ kind: 'changed', array: r.array, what: `Plot symbol, ${r.side} pickup`, saved: r.value, now: `back to ${r.fallback}, because the new PDF has no such pickup for this array` });
  }
  for (const r of patchReset) {
    out.push({
      kind: 'changed',
      array: r.array,
      what: 'Cable patch',
      saved: `set for ${r.rows} ${r.rows === 1 ? 'enclosure' : 'enclosures'}`,
      now: `cleared, because the new PDF has ${r.nowRows} ${r.nowRows === 1 ? 'enclosure' : 'enclosures'} in this array`,
    });
  }
  for (const r of extraReset) {
    out.push({ kind: 'changed', array: r.array, what: `Additional weight, ${r.side} pickup`, saved: `${r.weight} kg`, now: 'dropped, because the new PDF has no such pickup for this array' });
  }
  for (const r of cartReset) {
    out.push({
      kind: 'changed',
      array: r.array,
      what: 'Carts',
      saved: `set by hand: ${r.groups}`,
      now: 'back to carts set by the app, because the new PDF has a different number or order of enclosure types in this array',
    });
  }
  return out;
}

/**
 * Where each array of the saved report sits in the new one, by position, matched by name in the same
 * way as the comparison. A saved array with no match maps to nothing.
 */
export function matchByName(saved: Report, next: Report): Map<number, number> {
  const queues = new Map<string, number[]>();
  next.sources.forEach((s, i) => queues.set(s.name, [...(queues.get(s.name) ?? []), i]));
  const map = new Map<number, number>();
  saved.sources.forEach((s, i) => {
    const j = queues.get(s.name)?.shift();
    if (j !== undefined) map.set(i, j);
  });
  return map;
}
