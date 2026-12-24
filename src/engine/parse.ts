// Reads the text of a Soundvision report and returns the array information it states.
// Pure: text in, data out. It copies what the PDF prints and calculates nothing.
// Anything it cannot read is reported as a problem rather than guessed.

import * as msg from './messages';
import { ITEM_TEXT_MAX, LINE_TEXT_MAX } from './report-text';
import { enclosureLabel, pickupWord } from './types';
import type {
  ArraySource,
  ArrayTuning,
  Cabinet,
  Fixation,
  ParseResult,
  Pickup,
  Point3,
  Problem,
  ReportDocument,
  SoundvisionWarning,
  TextItem,
} from './types';

interface Cell {
  x: number;
  text: string;
}

export interface Line {
  page: number;
  y: number;
  cells: Cell[];
  text: string;
}

/** Items closer than this (in points) vertically are on the same line. */
const SAME_LINE = 2.5;
/** A value may start this far left of its column heading and still belong to the column. */
const COLUMN_SLACK = 6;
/** A Panflex value: one pair, or two for an enclosure that has two Panflex sections. */
const PANFLEX_VALUE = /^\d+(?:\.\d+)?\/\d+(?:\.\d+)?(?: \| \d+(?:\.\d+)?\/\d+(?:\.\d+)?)*$/;
/** Soundvision rounds each figure to the nearest 0.1° or 0.01 m, so allow for that. */
const SITE_TOLERANCE = 0.15;

function toLines(items: readonly TextItem[]): Line[] {
  const byPage = new Map<number, TextItem[]>();
  for (const item of items) {
    if (item.text.trim() === '') continue;
    const list = byPage.get(item.page);
    if (list) list.push(item);
    else byPage.set(item.page, [item]);
  }
  const lines: Line[] = [];
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    const pageItems = [...(byPage.get(page) ?? [])].sort((a, b) => b.y - a.y || a.x - b.x);
    let current: TextItem[] = [];
    let top = 0;
    const flush = () => {
      if (current.length === 0) return;
      const cells = current
        .sort((a, b) => a.x - b.x)
        .map((i) => ({ x: i.x, text: i.text.trim().slice(0, ITEM_TEXT_MAX) }));
      lines.push({ page, y: top, cells, text: cells.map((c) => c.text).join(' ').slice(0, LINE_TEXT_MAX) });
      current = [];
    };
    for (const item of pageItems) {
      if (current.length > 0 && top - item.y > SAME_LINE) flush();
      if (current.length === 0) top = item.y;
      current.push(item);
    }
    flush();
  }
  return lines;
}

const NUMBER = /^-?\d+(?:\.\d+)?$/;

function num(text: string): number | null {
  const t = text.replace(/−/g, '-').trim();
  return NUMBER.test(t) ? Number(t) : null;
}

const FOOTER = /^Page \d+ of \d+$/;
const GROUP = /^(\d+)\. Group: (.+)$/;
const SOURCE = /^(\d+)\. Source: (.+)$/;
const PHYSICAL = /^\d+\. 1\. Physical configuration$/;
const ACOUSTIC = /^\d+\. 2\. Acoustic configuration$/;
const SEVERITY = /^[A-Z]{4,}$/;
/** The first cell of an enclosure row: "#3", "C2 #1" in a ground stack laid out in columns, or "R2 #1" in one laid out in rows. */
const ROW_LABEL = /^(?:(?:C([1-9]\d*)|R([1-9]\d*)) )?#(\d+)$/;
/** The first line of an enclosure's own acoustic settings. Nothing after it is read: the FIR and air lines belong to the enclosures. */
const ENCLOSURE_HEADING = /^Enclosure\b/;
const LF_CONTOUR = /^LF Contour:\s*Frequency = (\S+) Hz;\s*Gain = (\S+) dB$/;
const LF_POLAR = /^LF polar pattern - (.+)$/;
/** The longest LF polar pattern kept. The saved file refuses more. */
export const LF_POLAR_MAX = 40;
const ZOOM = /^Zoom Factor \(ratio\):\s*(\S+)$/;
/** The longest tuning figure and Autofilter line kept. The saved file refuses more. */
export const TUNING_FIGURE_MAX = 20;
export const AUTOFILTER_MAX = 120;
/** The longest group name kept in a source's tuning. A longer group stays in the source's groups but states no tuning. */
export const TUNING_GROUP_MAX = 300;
/** The longest code kept for a pickup position that is not a number, such as EXT. The saved file refuses more. */
export const PICKUP_CODE_MAX = 12;
const POINT = '(-?[\\d.]+); (-?[\\d.]+); (-?[\\d.]+)';
const DEGREES = '(-?[\\d.]+) \\S+';

function point(m: RegExpMatchArray, from: number): Point3 | null {
  const x = num(m[from] ?? '');
  const y = num(m[from + 1] ?? '');
  const z = num(m[from + 2] ?? '');
  return x === null || y === null || z === null ? null : { x, y, z };
}

/** A number as the PDF prints it, with a true minus sign, or null when it is anything else. */
function figureText(value: string | undefined): string | null {
  const t = (value ?? '').replace(/−/g, '-');
  return NUMBER.test(t) && t.length <= TUNING_FIGURE_MAX ? t : null;
}

/** The figure of a line such as "Delay: 4.17 ms" or "Gain: -2 dB", as printed. Null when the line says anything else, its unit included. */
function labelledFigure(text: string, label: string, unit: string): string | null {
  return figureText(new RegExp(`^${label}:\\s*(\\S+)\\s+${unit}$`).exec(text)?.[1]);
}

/** The whole Autofilter line, or null when it is too long or holds control characters. */
function autofilterText(text: string): string | null {
  // eslint-disable-next-line no-control-regex
  return text.length <= AUTOFILTER_MAX && !/[\u0000-\u001f\u007f]/.test(text) ? text : null;
}

type Column = 'angle' | 'site' | 'topZ' | 'bottomZ' | 'panflex';

interface TableLayout {
  /** Where the first numeric column starts: anything to the left is the enclosure type. */
  typeEnds: number;
  columns: { key: Column | null; start: number }[];
}

const COLUMN_HEADINGS: [RegExp, Column][] = [
  [/^Angles?\b/, 'angle'],
  [/^Site\b/, 'site'],
  [/^Top Z\b/, 'topZ'],
  [/^Bottom Z\b/, 'bottomZ'],
  [/^Panflex\b/, 'panflex'],
];

function isTableHeader(line: Line): boolean {
  return line.cells[0]?.text === '#' && line.cells.some((c) => c.text === 'Type');
}

function layoutOf(line: Line): TableLayout {
  const columns: TableLayout['columns'] = [];
  for (const cell of line.cells) {
    if (cell.text === '#' || cell.text === 'Type') continue;
    const found = COLUMN_HEADINGS.find(([re]) => re.test(cell.text));
    columns.push({ key: found ? found[1] : null, start: cell.x - COLUMN_SLACK });
  }
  columns.sort((a, b) => a.start - b.start);
  return { typeEnds: columns[0]?.start ?? Infinity, columns };
}

function blankWeights(): ArraySource['weights'] {
  return { total: null, enclosures: null, frontMotorLoad: null, rearMotorLoad: null };
}

interface GroupEntry {
  n: number;
  name: string;
  delay: string | null;
  gain: string | null;
}

/** A source's tuning before its own acoustic lines are read: only what its groups state. */
function newTuning(stack: readonly GroupEntry[]): ArrayTuning {
  return {
    autofilter: null,
    lfContourFrequency: null,
    lfContourGain: null,
    zoom: null,
    delay: null,
    gain: null,
    groups: stack.filter((g) => (g.delay !== null || g.gain !== null) && g.name.length <= TUNING_GROUP_MAX).map((g) => ({ group: g.name, delay: g.delay, gain: g.gain })),
  };
}

function newSource(number: number, name: string, stack: readonly GroupEntry[]): ArraySource {
  return {
    number,
    name,
    groups: stack.map((g) => g.name),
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
    weights: blankWeights(),
    cabinets: [],
    warnings: [],
    tuning: newTuning(stack),
  };
}

type Section = 'document' | 'groups' | 'source' | 'physical' | 'acoustic';

export function parseSoundvision(items: readonly TextItem[]): ParseResult {
  const problems: Problem[] = [];
  const document: ReportDocument = {
    version: null,
    author: null,
    date: null,
    fileName: null,
    distanceUnit: null,
    weightUnit: null,
  };
  const sources: ArraySource[] = [];
  const lines = toLines(items);

  if (lines.length === 0) {
    problems.push({ level: 'error', source: null, message: msg.NO_TEXT });
    return { report: { document, sources }, problems, ok: false };
  }

  let section: Section = 'document';
  let source: ArraySource | null = null;
  let repeatedFixationCount = false;
  let layout: TableLayout | null = null;
  let tableLacksAngle = false;
  let inWarnings = false;
  let warning: SoundvisionWarning | null = null;
  const groupStack: GroupEntry[] = [];
  /** True once the first enclosure of the acoustic configuration has started: what follows is not the source's own tuning. */
  let afterEnclosure = false;

  const problem = (level: Problem['level'], message: string) =>
    problems.push({ level, source: source?.name ?? null, message });

  function setGroup(n: number, name: string, text: string) {
    if (n > 1) {
      // The number is the group's place among its siblings. The report leaves out siblings that hold no array, so it
      // can jump (4, then 9): the group then replaces the nearest earlier sibling. Only a number with nothing lower
      // before it, or one that goes backwards, cannot be followed.
      const find = (match: (g: GroupEntry) => boolean) => groupStack.map(match).lastIndexOf(true);
      const at = find((g) => g.n === n - 1);
      const earlier = at >= 0 ? at : find((g) => g.n < n);
      if (earlier >= 0) {
        groupStack.length = earlier;
      } else {
        groupStack.length = 0;
        problems.push({ level: 'check', source: null, message: msg.groupNumbering(text) });
      }
    }
    groupStack.push({ n, name, delay: null, gain: null });
  }

  /** The delay and gain a group states on the lines straight after its heading. */
  function groupLine(line: Line) {
    const group = groupStack[groupStack.length - 1];
    if (!group) return;
    group.delay = labelledFigure(line.text, 'Delay', 'ms') ?? group.delay;
    group.gain = labelledFigure(line.text, 'Gain', 'dB') ?? group.gain;
  }

  /** The source's own tuning, copied as printed, from the lines before its first enclosure. Anything odd stays blank. */
  function acousticLine(line: Line, tuning: ArrayTuning) {
    if (ENCLOSURE_HEADING.test(line.text)) afterEnclosure = true;
    if (afterEnclosure) return;
    const t = line.text;
    let m: RegExpMatchArray | null;
    if (/^Autofilter\b/.test(t)) {
      tuning.autofilter = autofilterText(t);
    } else if ((m = LF_CONTOUR.exec(t))) {
      tuning.lfContourFrequency = figureText(m[1]);
      tuning.lfContourGain = figureText(m[2]);
    } else if ((m = LF_POLAR.exec(t))) {
      const pattern = m[1] ?? '';
      // eslint-disable-next-line no-control-regex
      if (pattern.length <= LF_POLAR_MAX && !/[\u0000-\u001f\u007f]/.test(pattern)) tuning.lfPolar = pattern;
    } else if ((m = ZOOM.exec(t))) {
      tuning.zoom = figureText(m[1]);
    } else {
      tuning.delay = labelledFigure(t, 'Delay', 'ms') ?? tuning.delay;
      tuning.gain = labelledFigure(t, 'Gain', 'dB') ?? tuning.gain;
    }
  }

  function documentLine(line: Line) {
    const t = line.text;
    const keyed = (re: RegExp): string | null => re.exec(t)?.[1]?.trim() ?? null;
    document.version ??= keyed(/^Version:\s*(.+)$/);
    document.author ??= keyed(/^Author:\s*(.+)$/);
    document.date ??= keyed(/^Date:\s*(.+)$/);
    document.fileName ??= keyed(/^File name:\s*(.+)$/);
    document.distanceUnit ??= keyed(/^Distance unit:\s*(\S+)$/);
    document.weightUnit ??= keyed(/^Weight unit:\s*(\S+)$/);
  }

  function weight(figure: string | undefined, field: keyof ArraySource['weights']) {
    const value = num(figure ?? '');
    if (source && value !== null) source.weights[field] = value;
  }

  function physicalField(line: Line, src: ArraySource): boolean {
    const t = line.text;
    let m: RegExpMatchArray | null;

    if ((m = t.match(/^Configuration:\s*(.+)$/))) {
      const text = m[1] ?? '';
      src.configuration = text;
      src.orientation = /\bvertical\b/i.test(text) ? 'vertical' : /\bhorizontal\b/i.test(text) ? 'horizontal' : null;
      src.mounting = /\bflown\b/i.test(text) ? 'flown' : /\bstacked\b/i.test(text) ? 'stacked' : null;
    } else if ((m = t.match(/^Bumper:\s*(.+)$/))) {
      src.bumper = m[1] ?? null;
    } else if ((m = t.match(/^# motors:\s*(\d+)$/))) {
      src.motors = Number(m[1]);
    } else if ((m = t.match(new RegExp(`^(Front|Rear|Pullback)(?: (left|right))? pickup position \\(X; Y; Z, m\\):\\s*(\\d+|[A-Za-z]{1,${PICKUP_CODE_MAX}}) \\(${POINT}\\)$`)))) {
      const at = point(m, 4);
      const side = m[2] === 'left' || m[2] === 'right' ? m[2] : undefined;
      const position = num(m[3] ?? '') ?? m[3] ?? '';
      // The position is a number or a short code. Of pickups named left and right, only the front pair is known.
      const known = side === undefined || m[1] === 'Front';
      const pullback = m[1] === 'Pullback';
      // A pullback takes the rear slot. Beside a rear pickup, or beside pickups named left and right, it is not understood:
      // no report has shown such an array.
      const clash = pullback ? src.pickups.some((p) => p.which === 'rear' || p.side !== undefined) : m[1] === 'Rear' && src.pickups.some((p) => p.pullback);
      if (at && known && !clash) {
        // Left is the front slot and right is the rear one, so the plot, the weights and the symbols treat them as before.
        const which = side === undefined ? (m[1] === 'Front' ? 'front' : 'rear') : side === 'left' ? 'front' : 'rear';
        const pickup: Pickup = { which, ...(side === undefined ? {} : { side }), ...(pullback ? { pullback } : {}), position, at };
        src.pickups.push(pickup);
      } else return false;
    } else if ((m = t.match(/^# fixations:\s*(\d+)$/))) {
      if (src.fixationCount !== undefined) repeatedFixationCount = true;
      src.fixationCount = Number(m[1]);
    } else if ((m = t.match(new RegExp(`^(?:Front|Rear) (?:right|left) fixation position \\(X; Y; Z, m\\):\\s*(\\S+) \\(${POINT}\\)$`)))) {
      const at = point(m, 2);
      if (at) {
        const fixation: Fixation = { name: m[1] ?? '', at };
        (src.fixations ??= []).push(fixation);
      } else return false;
    } else if ((m = t.match(new RegExp(`^Position \\(X; Y; Z, m\\):\\s*${POINT}$`)))) {
      src.position = point(m, 1);
    } else if ((m = t.match(new RegExp(`^Spatial dimensions \\(X; Y; Z, m\\):\\s*${POINT}$`)))) {
      src.dimensions = point(m, 1);
    } else if ((m = t.match(new RegExp(`^Site:\\s*${DEGREES}$`)))) {
      src.site = num(m[1] ?? '');
    } else if ((m = t.match(new RegExp(`^Azimuth:\\s*${DEGREES}$`)))) {
      src.azimuth = num(m[1] ?? '');
    } else if ((m = t.match(new RegExp(`^Top site:\\s*${DEGREES}$`)))) {
      src.topSite = num(m[1] ?? '');
    } else if ((m = t.match(new RegExp(`^Bottom site:\\s*${DEGREES}$`)))) {
      src.bottomSite = num(m[1] ?? '');
    } else if ((m = t.match(/^Bottom elevation:\s*(-?[\d.]+) m$/))) {
      src.bottomElevation = num(m[1] ?? '');
    } else if ((m = t.match(/^Total weight \(Enclosures \+ Frames\):\s*(-?[\d.]+) kg$/))) {
      weight(m[1], 'total');
    } else if ((m = t.match(/^Total enclosure weight:\s*(-?[\d.]+) kg$/))) {
      weight(m[1], 'enclosures');
    } else if ((m = t.match(/^Front motor load:\s*(-?[\d.]+) kg$/))) {
      weight(m[1], 'frontMotorLoad');
    } else if ((m = t.match(/^(Rear|Pullback) motor load:\s*(-?[\d.]+) kg$/))) {
      // The load must belong to the pickup the rear slot holds, or it would be printed under the wrong name.
      const held = src.pickups.some((p) => p.pullback);
      if (held !== (m[1] === 'Pullback')) return false;
      weight(m[2], 'rearMotorLoad');
    } else if ((m = t.match(/^Front (left|right) motor load:\s*(-?[\d.]+) kg$/))) {
      weight(m[2], m[1] === 'left' ? 'frontMotorLoad' : 'rearMotorLoad');
    } else {
      return false;
    }
    return true;
  }

  function tableRow(line: Line, src: ArraySource, table: TableLayout) {
    const first = line.cells[0];
    const label = ROW_LABEL.exec(first?.text ?? '');
    const number = Number(label?.[3]);
    const column = label?.[1] === undefined ? undefined : Number(label[1]);
    const stackRow = label?.[2] === undefined ? undefined : Number(label[2]);
    const typeParts: string[] = [];
    const values: Partial<Record<Column, string[]>> = {};
    const hasPanflex = table.columns.some((c) => c.key === 'panflex');
    for (const cell of line.cells.slice(1)) {
      // The Panflex column is right-aligned, so a wide value starts left of its heading. Its shape says what it is.
      if (hasPanflex && PANFLEX_VALUE.test(cell.text)) {
        (values.panflex ??= []).push(cell.text);
        continue;
      }
      if (cell.x < table.typeEnds) {
        typeParts.push(cell.text);
        continue;
      }
      let column = null;
      for (const c of table.columns) if (c.start <= cell.x) column = c;
      if (column?.key) (values[column.key] ??= []).push(cell.text);
    }

    const read = (key: Column, label: string, required: boolean): number | null => {
      const parts = values[key];
      if (!parts || parts.length === 0) {
        if (required) problem('check', msg.missingCell(number, column, stackRow, label));
        return null;
      }
      const value = parts.length === 1 ? num(parts[0] ?? '') : null;
      if (value === null) problem('check', msg.unreadableCell(number, column, stackRow, label, parts.join(' ')));
      return value;
    };

    const hasAngles = table.columns.some((c) => c.key === 'angle');
    const site = read('site', 'site angle', true);
    const cabinet: Cabinet = {
      number,
      ...(column === undefined ? {} : { column }),
      ...(stackRow === undefined ? {} : { row: stackRow }),
      type: typeParts.join(' '),
      // Only the first row of a flown array may have no angle (a K1 hang leaves it blank), and so may a rigid
      // enclosure that does not move from the site of the one above (such as an SB18 in a hang).
      angle: hasAngles ? read('angle', 'angle', src.mounting === 'flown' && src.cabinets.length > 0 && !(site !== null && sameSiteAsAbove(src, site))) : null,
      site,
      topZ: read('topZ', 'top height', true),
      bottomZ: read('bottomZ', 'bottom height', true),
      panflex: values.panflex?.join(' ') ?? null,
    };
    src.cabinets.push(cabinet);
  }

  function warningLine(line: Line, src: ArraySource) {
    if (SEVERITY.test(line.text)) {
      warning = { severity: line.text, title: '', message: '' };
      src.warnings.push(warning);
    } else if (warning) {
      if (warning.title === '') warning.title = line.text;
      else warning.message = warning.message === '' ? line.text : `${warning.message} ${line.text}`;
    } else {
      problem('check', msg.warningWithoutSeverity(line.text));
    }
  }

  for (const line of lines) {
    if (FOOTER.test(line.text)) continue;
    let m: RegExpMatchArray | null;

    if ((m = line.text.match(GROUP))) {
      finishSource();
      setGroup(Number(m[1]), m[2] ?? '', line.text);
      section = 'groups';
      continue;
    }
    if ((m = line.text.match(SOURCE))) {
      finishSource();
      source = newSource(Number(m[1]), m[2] ?? '', groupStack);
      sources.push(source);
      section = 'source';
      continue;
    }
    if (PHYSICAL.test(line.text) && source) {
      section = 'physical';
      layout = null;
      inWarnings = false;
      warning = null;
      continue;
    }
    if (ACOUSTIC.test(line.text) && source) {
      section = 'acoustic';
      afterEnclosure = false;
      continue;
    }

    if (section === 'document') {
      documentLine(line);
    } else if (section === 'physical' && source) {
      if (isTableHeader(line)) {
        layout = layoutOf(line);
        tableLacksAngle = !layout.columns.some((c) => c.key === 'angle');
        inWarnings = false;
      } else if (layout && ROW_LABEL.test(line.cells[0]?.text ?? '')) {
        tableRow(line, source, layout);
      } else if (line.text === 'Mechanical warnings:') {
        inWarnings = true;
        warning = null;
      } else if (inWarnings && !physicalField(line, source)) {
        warningLine(line, source);
      } else if (!inWarnings && !physicalField(line, source)) {
        problem('check', msg.notUnderstood(line.text));
      }
    } else if (section === 'groups') {
      groupLine(line);
    } else if (section === 'acoustic' && source?.tuning) {
      acousticLine(line, source.tuning);
    }
  }
  finishSource();

  if (sources.length === 0) {
    // Not a report: that is the one thing to say, first. Units that are missing from something that is no report are not a second problem.
    problems.push({ level: 'error', source: null, message: msg.NOT_A_REPORT });
  } else {
    if (document.weightUnit === null) problems.push({ level: 'error', source: null, message: msg.missingUnit('weight unit') });
    else if (document.weightUnit !== 'kg')
      problems.push({ level: 'error', source: null, message: msg.unitProblem('The weight unit', document.weightUnit, 'kg') });
    if (document.distanceUnit === null) problems.push({ level: 'error', source: null, message: msg.missingUnit('distance unit') });
    else if (document.distanceUnit !== 'm')
      problems.push({ level: 'error', source: null, message: msg.unitProblem('The distance unit', document.distanceUnit, 'metres') });
  }

  function finishSource() {
    if (!source) return;
    const s = source;
    const note = (level: Problem['level'], message: string) => problems.push({ level, source: s.name, message });
    layout = null;
    const lacksAngle = tableLacksAngle;
    tableLacksAngle = false;

    if (s.configuration === null) note('check', msg.missingField('"Configuration"'));
    if (s.weights.total === null) note('check', msg.missingField('"Total weight (Enclosures + Frames)"'));
    if (s.site === null) note('check', msg.missingField('"Site"'));
    if ((s.mounting === 'flown' || s.mounting === 'stacked') && s.position === null) note('check', msg.missingField('"Position"'));
    if (s.cabinets.length === 0) {
      note('check', msg.noEnclosureTable());
    } else {
      checkTable(s, note);
      if (lacksAngle && needsAngleColumn(s)) note('check', msg.missingColumn('Angle'));
    }
    if (s.motors !== null && s.pickups.length !== s.motors) note('check', msg.pickupCount(s.motors, s.pickups.length));
    for (const which of ['front', 'rear'] as const) {
      const load = which === 'front' ? s.weights.frontMotorLoad : s.weights.rearMotorLoad;
      const pickup = s.pickups.find((p) => p.which === which);
      if (load !== null && load < 0) note('check', msg.negativeLoad(pickup ? pickupWord(pickup) : which, load));
    }
    if (s.fixationCount !== undefined && (s.fixations?.length ?? 0) !== s.fixationCount) {
      note('check', msg.fixationCount(s.fixationCount, s.fixations?.length ?? 0));
    }
    if (repeatedFixationCount) note('check', msg.repeatedFixationLine());
    repeatedFixationCount = false;
    const fixationNames = new Set<string>();
    for (const f of s.fixations ?? []) {
      if (fixationNames.has(f.name)) note('check', msg.repeatedFixationName(f.name));
      fixationNames.add(f.name);
    }
    source = null;
  }

  return { report: { document, sources }, problems, ok: !problems.some((p) => p.level === 'error') };
}

/** True when a row's site is the same as the one above it, so a missing angle loses nothing. */
function sameSiteAsAbove(src: ArraySource, site: number): boolean {
  const above = src.cabinets[src.cabinets.length - 1];
  return above?.site != null && Math.abs(above.site - site) <= SITE_TOLERANCE;
}

/** True when every row has the same site, as in a rigid array, so the table having no Angle column loses nothing. */
/**
 * A flown array of several boxes at different sites should print its angles. Boxes that all share one site have none to print, and nor
 * do L2, L2D, A10 and A15, which have no angle to set (owner's rulings, 2026-12-23), so the report gives their table no Angle column.
 */
export function needsAngleColumn(src: ArraySource): boolean {
  return src.mounting === 'flown' && src.cabinets.length > 1 && !allSameSite(src) && !src.cabinets.every((c) => NO_ANGLE_TYPE.test(c.type));
}

const NO_ANGLE_TYPE = /^(L2D?|A1[05]( (FOCUS|WIDE))?)$/;

function allSameSite(src: ArraySource): boolean {
  const first = src.cabinets[0]?.site;
  return first != null && src.cabinets.every((c) => c.site != null && Math.abs(c.site - first) <= SITE_TOLERANCE);
}

/**
 * Cross-checks that a flown table was read correctly, using figures the PDF prints. In a flown array
 * each row's site angle is the one above minus its angle, and the top and bottom site match the first
 * and last rows. Heights are not compared: with large splays the front edges of enclosures do not
 * meet, so a gap there is the design and not a reading error. Stacked arrays follow different rules
 * (mixed enclosures, tilted tops, HF stacks), so only their numbering is checked.
 */
function checkTable(s: ArraySource, note: (level: Problem['level'], message: string) => void) {
  // A stack laid out in columns numbers each column from #1, and so does one laid out in rows.
  const groups = new Map<string, number[]>();
  const key = (c: { column?: number | undefined; row?: number | undefined }) => (c.column ? `C${c.column}` : c.row ? `R${c.row}` : '');
  for (const c of s.cabinets) groups.set(key(c), [...(groups.get(key(c)) ?? []), c.number]);
  const labelled = [...groups.keys()].filter((k) => k !== '');
  const kinds = new Set(labelled.map((k) => k[0]));
  if ((labelled.length > 0 && groups.has('')) || kinds.size > 1) {
    note('check', msg.mixedColumnRows());
  } else {
    const found = labelled.map((k) => Number(k.slice(1))).sort((a, b) => a - b);
    if (found.some((k, i) => k !== i + 1)) {
      const prefix = [...kinds][0] ?? 'C';
      note('check', prefix === 'R' ? msg.stackRowNumbering(found.map((k) => `R${k}`).join(', ')) : msg.stackColumnNumbering(found.map((k) => `C${k}`).join(', ')));
    }
  }
  for (const numbers of groups.values()) {
    const ascending = numbers.every((n, i) => n === i + 1);
    const descending = numbers.every((n, i) => n === numbers.length - i);
    if (!ascending && !descending) {
      note('check', msg.enclosureNumbering(s.cabinets.map((c) => (c.column || c.row ? enclosureLabel(c) : `#${c.number}`)).join(', ')));
      break;
    }
  }

  if (s.mounting !== 'flown') return;
  const first = s.cabinets[0];
  const last = s.cabinets[s.cabinets.length - 1];
  if (first?.site != null && s.topSite !== null && Math.abs(first.site - s.topSite) > SITE_TOLERANCE) note('check', msg.topSiteMismatch());
  if (last?.site != null && s.bottomSite !== null && Math.abs(last.site - s.bottomSite) > SITE_TOLERANCE) note('check', msg.bottomSiteMismatch());

  for (let i = 1; i < s.cabinets.length; i++) {
    const above = s.cabinets[i - 1];
    const here = s.cabinets[i];
    if (!above || !here) continue;
    // Where the type changes and the site does not move, Soundvision prints an angle that does not
    // subtract (an SB18 block above KARA II is read this way), so that junction is not a reading error.
    const typeChangeAtSameSite = here.type !== above.type && above.site !== null && here.site !== null && Math.abs(above.site - here.site) <= SITE_TOLERANCE;
    if (here.angle !== null && above.site !== null && here.site !== null && !typeChangeAtSameSite && Math.abs(above.site - here.angle - here.site) > SITE_TOLERANCE) {
      note('check', msg.siteDoesNotFollow(here.number));
    }
  }
}
