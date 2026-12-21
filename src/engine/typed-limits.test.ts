import { describe, expect, it } from 'vitest';
import { checkCartSize, parseCartSize } from './carts';
import { checkBridgeHeight, checkBridgeWeight } from './cable-bridges';
import { checkDepth, parseDepthM } from './depth';
import { checkCoord, checkCoordZ, parseCoord } from './extra-points';
import { checkExtra, parseExtra } from './extra-weight';
import { checkGrid, parseGridM } from './grid';
import { checkOffset, parseOffset } from './sheet';
import { ADDITIONAL_WEIGHT_LIMIT, BRIDGE_WEIGHT_LIMIT, CART_SIZE_LIMIT, COORD_XY_LIMIT, COORD_Z_LIMIT, DEPTH_LIMIT, GRID_LIMIT, OFFSET_LIMIT, overSoft } from './typed-limits';

describe('the limits table', () => {
  it('holds the figures the owner set', () => {
    expect(ADDITIONAL_WEIGHT_LIMIT).toMatchObject({ soft: 2000, hard: 100000 });
    expect(BRIDGE_WEIGHT_LIMIT).toMatchObject({ soft: 5000, hard: 100000 });
    expect(OFFSET_LIMIT).toMatchObject({ soft: 20, hard: 1000 });
    expect(COORD_XY_LIMIT).toMatchObject({ soft: 200, hard: 9999 });
    expect(COORD_Z_LIMIT).toMatchObject({ soft: 50, hard: 9999 });
    expect(DEPTH_LIMIT).toMatchObject({ soft: null, hard: 20 });
    expect(GRID_LIMIT).toMatchObject({ soft: null, floor: 1, hard: 100 });
    expect(CART_SIZE_LIMIT).toMatchObject({ soft: null, floor: 1, hard: 24 });
  });

  it('says plainly what each soft limit is and that the figure is used', () => {
    expect(ADDITIONAL_WEIGHT_LIMIT.softText).toBe('That is more than 2000 kg. Check it is right. It is used.');
    expect(BRIDGE_WEIGHT_LIMIT.softText).toBe('That is more than 5000 kg. Check it is right. It is used.');
    expect(OFFSET_LIMIT.softText).toBe('That is more than 20 m either way. Check it is right. It is used.');
    expect(COORD_XY_LIMIT.softText).toBe('That is more than 200 m either way. Check it is right. It is used.');
    expect(COORD_Z_LIMIT.softText).toBe('That is more than 50 m either way. Check it is right. It is used.');
    for (const none of [DEPTH_LIMIT, GRID_LIMIT, CART_SIZE_LIMIT]) expect(none.softText).toBeNull();
  });

  it('names each hard limit', () => {
    expect(ADDITIONAL_WEIGHT_LIMIT.limitText).toBe('0 to 100000 kg');
    expect(OFFSET_LIMIT.limitText).toBe('-1000 to 1000 m');
    expect(COORD_XY_LIMIT.limitText).toBe('-9999 to 9999 m');
    expect(DEPTH_LIMIT.limitText).toBe('above 0 and up to 20 m');
    expect(GRID_LIMIT.limitText).toBe('1 to 100 m');
    expect(CART_SIZE_LIMIT.limitText).toBe('1 to 24');
  });

  it('flags a figure over the soft limit, either way, and never one with no soft limit', () => {
    const over = overSoft(COORD_XY_LIMIT);
    expect([over(200), over(200.01), over(-200), over(-200.01), over(0)]).toEqual([false, true, false, true, false]);
    expect(overSoft(DEPTH_LIMIT)(20)).toBe(false);
  });
});

/** The judgement and the reading of a figure at the edges: exactly at the limit, and just over. */
describe('additional weight: soft over 2000 kg, hard over 100000 kg', () => {
  it('at the soft limit is ok, just over is soft and used', () => {
    expect(checkExtra('2000')).toBe('ok');
    expect(checkExtra('2000.01')).toBe('soft');
    expect(parseExtra('2000.01')).toBe(2000.01);
    expect(checkExtra('99999.99')).toBe('soft');
  });
  it('at the hard limit is soft and used, just over is outside and not used', () => {
    expect(checkExtra('100000')).toBe('soft');
    expect(parseExtra('100000')).toBe(100000);
    expect(checkExtra('100000.01')).toBe('outside');
    expect(parseExtra('100000.01')).toBeNull();
  });
});

describe('bridge weight: soft over 5000 kg, hard over 100000 kg', () => {
  it('has its own soft limit and the same hard one', () => {
    expect(checkBridgeWeight('2001')).toBe('ok');
    expect(checkBridgeWeight('5000')).toBe('ok');
    expect(checkBridgeWeight('5000.01')).toBe('soft');
    expect(checkBridgeWeight('100000')).toBe('soft');
    expect(checkBridgeWeight('100000.01')).toBe('outside');
    expect(checkExtra('5000')).toBe('soft');
  });
});

describe('build level offset: soft over 20 m either way, hard over 1000 m', () => {
  it('at and over the soft limit', () => {
    expect(checkOffset('20')).toBe('ok');
    expect(checkOffset('-20')).toBe('ok');
    expect(checkOffset('20.01')).toBe('soft');
    expect(checkOffset('-20.01')).toBe('soft');
    expect(parseOffset('20.01')).toBe(20.01);
    expect(parseOffset('-1000')).toBe(-1000);
  });
  it('at and over the hard limit, which cannot be read and so hides the heights', () => {
    expect(checkOffset('1000')).toBe('soft');
    expect(parseOffset('1000')).toBe(1000);
    expect(checkOffset('1000.01')).toBe('outside');
    expect(checkOffset('-1000.01')).toBe('outside');
    expect(checkOffset('9999')).toBe('outside');
    expect(parseOffset('1000.01')).toBeNull();
    expect(parseOffset('-1001')).toBeNull();
    expect(parseOffset('')).toBe(0);
  });
});

describe('venue move and X and Y: soft over 200 m, hard over 9999 m', () => {
  it('at and over the soft limit', () => {
    expect(checkCoord('200')).toBe('ok');
    expect(checkCoord('-200')).toBe('ok');
    expect(checkCoord('200.01')).toBe('soft');
    expect(checkCoord('-200.01')).toBe('soft');
    expect(parseCoord('-200.01')).toBe(-200.01);
  });
  it('at and over the hard limit', () => {
    expect(checkCoord('9999')).toBe('soft');
    expect(checkCoord('-9999')).toBe('soft');
    expect(parseCoord('9999')).toBe(9999);
    expect(checkCoord('10000')).toBe('outside');
    expect(parseCoord('10000')).toBeNull();
    expect(parseCoord('-10000')).toBeNull();
  });
});

describe('custom point Z: soft over 50 m, hard over 9999 m', () => {
  it('has its own soft limit and the same hard one', () => {
    expect(checkCoordZ('50')).toBe('ok');
    expect(checkCoordZ('-50')).toBe('ok');
    expect(checkCoordZ('50.01')).toBe('soft');
    expect(checkCoordZ('-50.01')).toBe('soft');
    expect(checkCoordZ('9999')).toBe('soft');
    expect(checkCoordZ('10000')).toBe('outside');
    expect(checkBridgeHeight('50.01')).toBe('soft');
    expect(checkCoord('50.01')).toBe('ok');
  });
});

describe('pickup depth, grid and cart size: a hard limit and no soft one', () => {
  it('pickup depth: 20 m is used, over it is not, and nothing is soft', () => {
    expect(checkDepth('20')).toBe('ok');
    expect(parseDepthM('20')).toBe(20);
    expect(checkDepth('20.01')).toBe('outside');
    expect(parseDepthM('20.01')).toBeNull();
    expect(checkDepth('0')).toBe('outside');
    expect(checkDepth('0.01')).toBe('ok');
  });
  it('grid: 1 to 100 m', () => {
    expect(checkGrid('1')).toBe('ok');
    expect(checkGrid('0.99')).toBe('outside');
    expect(checkGrid('100')).toBe('ok');
    expect(checkGrid('100.01')).toBe('outside');
    expect(parseGridM('100')).toBe(100);
    expect(parseGridM('100.01')).toBeNull();
    expect(parseGridM('0.99')).toBeNull();
  });
  it('cart size: 1 to 24', () => {
    expect(checkCartSize('1')).toBe('ok');
    expect(checkCartSize('0')).toBe('outside');
    expect(checkCartSize('24')).toBe('ok');
    expect(checkCartSize('25')).toBe('outside');
    expect(parseCartSize('24')).toBe(24);
    expect(parseCartSize('25')).toBeNull();
    expect(parseCartSize('0')).toBeNull();
  });
});
