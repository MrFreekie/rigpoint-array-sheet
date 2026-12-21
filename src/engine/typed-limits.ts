// The limits of the typed number boxes that have a hard limit and, for most, a soft one, in one place: the additional weight, the
// build level offset, the plot coordinates, the depth, the grid size and the cart size. The engine readers, the boxes, the file
// reader, the guide and the tests all take their numbers and their message text from here. The length, width and azimuth of a cable
// bridge have a hard limit only, and stay in cable-bridges.ts beside the code that reads them.
//
// A hard limit is the edge of what the box takes: a figure past it stays in the box with a red message, counts as blank on the
// sheet and is never saved. A soft limit is only a prompt to look again: a figure past it is kept and used, and a message that
// stays beside the box asks the person to check it. A soft limit blocks nothing and marks nothing on the sheet.

export interface BoxLimit {
  /** A figure over this, either way for a signed box, is used and the box says to check it. Null when the box has no such limit. */
  soft: number | null;
  /** A figure over this, either way for a signed box, is not used. */
  hard: number;
  /** The lowest figure the box takes, when it has one other than zero or the hard limit turned over. */
  floor?: number;
  /** What the red message names as the limit. */
  limitText: string;
  /** The message that stays beside a box holding a figure over the soft limit. Null when the box has no soft limit. */
  softText: string | null;
}

const softMessage = (soft: number, unit: string, signed: boolean): string => `That is more than ${soft} ${unit}${signed ? ' either way' : ''}. Check it is right. It is used.`;

/** Additional weight on a pickup, on a bridge pickup and on a custom point, in kilograms. */
export const ADDITIONAL_WEIGHT_LIMIT: BoxLimit = { soft: 2000, hard: 100000, limitText: '0 to 100000 kg', softText: softMessage(2000, 'kg', false) };

/** The weight of a cable bridge and its cable run, in kilograms. */
export const BRIDGE_WEIGHT_LIMIT: BoxLimit = { soft: 5000, hard: ADDITIONAL_WEIGHT_LIMIT.hard, limitText: '0 to 100000 kg', softText: softMessage(5000, 'kg', false) };

/** The build level offset of an array, in metres. A figure over the hard limit cannot be read, so the heights are hidden. */
export const OFFSET_LIMIT: BoxLimit = { soft: 20, hard: 1000, limitText: '-1000 to 1000 m', softText: softMessage(20, 'm', true) };

/** The venue move and the X and Y of a custom point or a bridge, in metres. */
export const COORD_XY_LIMIT: BoxLimit = { soft: 200, hard: 9999, limitText: '-9999 to 9999 m', softText: softMessage(200, 'm', true) };

/** The Z height of a custom point or a bridge, in metres. */
export const COORD_Z_LIMIT: BoxLimit = { soft: 50, hard: 9999, limitText: '-9999 to 9999 m', softText: softMessage(50, 'm', true) };

/** Pickup to max depth, in metres. Above zero. */
export const DEPTH_LIMIT: BoxLimit = { soft: null, hard: 20, limitText: 'above 0 and up to 20 m', softText: null };

/** The grid step of the plot, in metres. */
export const GRID_LIMIT: BoxLimit = { soft: null, hard: 100, floor: 1, limitText: '1 to 100 m', softText: null };

/** Enclosures in one cart, a whole number. */
export const CART_SIZE_LIMIT: BoxLimit = { soft: null, hard: 24, floor: 1, limitText: '1 to 24', softText: null };

/** True for a figure over the soft limit of a box, either way. Always false for a box with none. */
export const overSoft = (limit: BoxLimit) => (n: number): boolean => limit.soft !== null && Math.abs(n) > limit.soft;
