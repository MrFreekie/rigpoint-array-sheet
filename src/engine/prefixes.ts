// The letters each kind of point starts its label with: PA1 for an array pickup, CP1 for a cable pick, CB1 for a cable bridge
// pickup, C1 for a custom point with no name. They are typed once for the show, in Settings, and every output reads them here.

export interface Prefixes {
  /** Array pickups. */
  pa: string;
  /** Cable picks. */
  cp: string;
  /** Cable bridge pickups. */
  cb: string;
  /** Custom points with no name of their own. */
  custom: string;
}

export const PREFIXES_DEFAULT: Readonly<Prefixes> = { pa: 'PA', cp: 'CP', cb: 'CB', custom: 'C' };

/** The most characters of a prefix. */
export const PREFIX_MAX = 4;

/** A prefix is 1 to 4 letters or digits, kept as typed. */
export const isValidPrefix = (text: string): boolean => /^[A-Za-z0-9]{1,4}$/.test(text);

/** What may be typed into a prefix box on the way to a valid one. */
export const isTypingPrefix = (text: string): boolean => /^[A-Za-z0-9]{0,4}$/.test(text);

/** The prefixes of a show's details. */
export const prefixesOf = (job: { prefixPa: string; prefixCp: string; prefixCb: string; prefixCustom: string }): Prefixes => ({ pa: job.prefixPa, cp: job.prefixCp, cb: job.prefixCb, custom: job.prefixCustom });

const KIND: Record<keyof Prefixes, string> = { pa: 'Array pickups', cp: 'Auto cable picks', cb: 'Cable bridges', custom: 'Custom points' };

/**
 * The kinds that share a prefix with another, ignoring case, as groups of names: "Array pickups and Auto cable picks". Two kinds with
 * the same prefix number their points in the same series of letters, so the labels can repeat. Said, never blocked.
 */
export function sharedPrefixes(p: Readonly<Prefixes>): string[] {
  const keys = Object.keys(KIND) as (keyof Prefixes)[];
  const groups = new Map<string, (keyof Prefixes)[]>();
  for (const k of keys) groups.set(p[k].toUpperCase(), [...(groups.get(p[k].toUpperCase()) ?? []), k]);
  return [...groups.values()].filter((g) => g.length > 1).map((g) => g.map((k) => KIND[k]).reduce((out, name, i, all) => (i === 0 ? name : `${out}${i === all.length - 1 ? ' and ' : ', '}${name}`), ''));
}
