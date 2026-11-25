import { describe, expect, it } from 'vitest';
import { validateLevel } from '../src/level/validate.js';
import { followBlend, followFraming, followTarget } from '../src/world/camera-follow.js';

const bounds = { minX: -30, maxX: 30, minY: -10, maxY: 10 };
const inset = { x: 8, y: 4 };
const level = (camera) => ({
  schemaVersion: 1,
  id: 'camera-fixture',
  theme: 'castle',
  camera,
  bounds,
  start: { x: 0, y: 0 },
  exit: { x: 5, y: 5, w: 2, d: 2 },
  time: { min: 8, max: 10 },
  moon: null,
  rules: { lethalLight: true },
  structures: [],
});
const camera = { focus: { x: 0, y: 0, z: 0 }, verticalSpan: 20, horizontalSpan: 30 };

describe('follow camera', () => {
  it('accepts fixed and follow modes, defaults to fixed, and rejects unknown modes', () => {
    expect(validateLevel(level(camera)).ok).toBe(true);
    expect(validateLevel(level({ ...camera, mode: 'fixed' })).ok).toBe(true);
    expect(validateLevel(level({ ...camera, mode: 'follow' })).ok).toBe(true);
    expect(validateLevel(level({ ...camera, mode: 'orbit' })).ok).toBe(false);
  });

  it('targets the creature inside the bounds in both directions', () => {
    expect(followTarget({ x: 5, y: -2 }, bounds, inset)).toEqual({ x: 5, y: -2 });
    expect(followTarget({ x: -5, y: 2 }, bounds, inset)).toEqual({ x: -5, y: 2 });
  });

  it('clamps at the stage edges and centers an axis narrower than the view', () => {
    expect(followTarget({ x: 29, y: 9 }, bounds, inset)).toEqual({ x: 22, y: 6 });
    expect(followTarget({ x: -29, y: -9 }, bounds, inset)).toEqual({ x: -22, y: -6 });
    expect(followTarget({ x: 3, y: 9 }, bounds, { x: 8, y: 12 })).toEqual({ x: 3, y: 0 });
  });

  it('validates camera zones', () => {
    const zone = { minX: 0, maxX: 10, minY: -4, maxY: 4, verticalSpan: 40, horizontalSpan: 36, shift: { x: 1, y: -9 } };
    const zoned = (zones) => validateLevel(level({ ...camera, mode: 'follow', zones })).ok;
    expect(zoned([zone])).toBe(true);
    expect(zoned([{ ...zone, shift: undefined }])).toBe(true);
    expect(zoned(zone)).toBe(false);
    expect(zoned([{ ...zone, maxX: 0 }])).toBe(false);
    expect(zoned([{ ...zone, minY: 5 }])).toBe(false);
    expect(zoned([{ ...zone, verticalSpan: 0 }])).toBe(false);
    expect(zoned([{ ...zone, shift: { x: 1 } }])).toBe(false);
    expect(zoned([{ ...zone, zoom: 2 }])).toBe(false);
  });

  it('frames the creature with the first zone that contains it, edges included, and the stage spans elsewhere', () => {
    const base = { verticalSpan: 26, horizontalSpan: 36 };
    const zones = [
      { minX: 0, maxX: 10, minY: -4, maxY: 4, verticalSpan: 40, horizontalSpan: 36, shift: { x: 1, y: -9 } },
      { minX: 5, maxX: 20, minY: -4, maxY: 4, verticalSpan: 30, horizontalSpan: 30 },
    ];
    expect(followFraming({ x: 10, y: 4 }, zones, base)).toEqual({
      verticalSpan: 40,
      horizontalSpan: 36,
      shift: { x: 1, y: -9 },
    });
    expect(followFraming({ x: 15, y: 0 }, zones, base)).toEqual({
      verticalSpan: 30,
      horizontalSpan: 30,
      shift: { x: 0, y: 0 },
    });
    expect(followFraming({ x: 21, y: 0 }, zones, base)).toEqual({ ...base, shift: { x: 0, y: 0 } });
    expect(followFraming({ x: 5, y: 0 }, undefined, base)).toEqual({ ...base, shift: { x: 0, y: 0 } });
  });

  it('never moves on a frozen frame and has no lag with reduced motion', () => {
    expect(followBlend(0, 8, false)).toBe(0);
    expect(followBlend(0, 8, true)).toBe(0);
    expect(followBlend(1 / 60, 8, true)).toBe(1);
    const blend = followBlend(1 / 60, 8, false);
    expect(blend).toBeGreaterThan(0);
    expect(blend).toBeLessThan(1);
  });
});
