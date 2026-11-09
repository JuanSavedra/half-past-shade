import { describe, expect, it } from 'vitest';
import { buildReachPolygon, clipGroundPolygons, getRenderLayers } from '../src/shadow/night-layers.js';
import { pointInPolygon } from '../src/shadow/geometry.js';

const bounds = { minX: -20, maxX: 20, minY: -20, maxY: 20 };
const reach = { x: 2, y: -1, radius: 5 };
const shadow = (id) => ({
  structureId: id,
  polygon: [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 2 },
  ],
});
const region = (kind, id = kind) => ({ kind, id, reach: kind === 'lamp' ? reach : null, shadows: [shadow(id)] });
const field = (...lights) => ({ lights });

describe('night presentation reads the analytical light field', () => {
  it.each([8, 40])('contains the entire lethal disc edge with %i pool segments', (segments) => {
    const polygon = buildReachPolygon(reach, bounds, segments);
    for (const radius of [reach.radius, reach.radius - 1e-6])
      for (let i = 0; i < 720; i++) {
        const angle = (2 * Math.PI * i) / 720;
        expect(
          pointInPolygon({ x: reach.x + radius * Math.cos(angle), y: reach.y + radius * Math.sin(angle) }, polygon),
        ).toBe(true);
      }
  });
  it('clips a pool crossing a corner to the actual stage bounds', () => {
    const polygon = buildReachPolygon({ x: 19, y: 19, radius: 5 }, bounds);
    expect(polygon.length).toBeGreaterThanOrEqual(3);
    for (const point of polygon) {
      expect(point.x).toBeGreaterThanOrEqual(bounds.minX - 1e-9);
      expect(point.x).toBeLessThanOrEqual(bounds.maxX + 1e-9);
      expect(point.y).toBeGreaterThanOrEqual(bounds.minY - 1e-9);
      expect(point.y).toBeLessThanOrEqual(bounds.maxY + 1e-9);
    }
  });
  it('preserves active lamp order and shared reach and shadow references', () => {
    const moon = region('moon'),
      b = region('lamp', 'b'),
      a = region('lamp', 'a');
    const layers = getRenderLayers(field(moon, b, a));
    expect(layers.pools.map((pool) => pool.id)).toEqual(['b', 'a']);
    expect(layers.pools[0].shadows).toBe(b.shadows);
    expect(layers.pools[1].reach).toBe(a.reach);
    expect(getRenderLayers(field(moon)).pools).toEqual([]);
  });
  it('never treats a lamp shadow as directional shade', () => {
    const moon = region('moon'),
      lamp = region('lamp');
    lamp.shadows.push(shadow('second'));
    const layers = getRenderLayers(field(moon, lamp));
    expect(layers.directional.shadows).toEqual(moon.shadows);
    expect(layers.directional.shadows).not.toContain(lamp.shadows[0]);
  });
  it('enables the moon overlay only for an active moon without an active sun', () => {
    for (const [lights, kind, moonLit] of [
      [[region('sun')], 'sun', false],
      [[region('moon')], 'moon', true],
      [[region('lamp')], null, false],
      [[], null, false],
      [[region('sun'), region('moon')], 'sun', false],
    ])
      expect(getRenderLayers(field(...lights))).toMatchObject({ directional: { kind }, moonLit });
  });
  it('keeps the lit ground partition off chasm voids without losing adjacent ground', () => {
    const pieces = clipGroundPolygons(
      [buildReachPolygon({ x: 0, y: 0, radius: 10 }, bounds)],
      [{ x: 0, y: 0, w: 4, d: 6 }],
    );
    const inside = (point) => pieces.some((polygon) => pointInPolygon(point, polygon));
    expect(inside({ x: 0, y: 0 })).toBe(false);
    expect(inside({ x: 1.9, y: 2.9 })).toBe(false);
    for (const point of [
      { x: 2.1, y: 0 },
      { x: -2.1, y: 0 },
      { x: 0, y: 3.1 },
      { x: 0, y: -3.1 },
    ])
      expect(inside(point)).toBe(true);
  });
});
