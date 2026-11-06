import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../src/shadow/geometry.js';
import { buildReachPolygon, cutRectangles, getRenderLayers } from '../src/shadow/night-layers.js';

const wide = { minX: -50, maxX: 50, minY: -50, maxY: 50 };
const square = (structureId, x, y) => ({
  structureId,
  role: 'block',
  polygon: [
    { x, y },
    { x: x + 1, y },
    { x: x + 1, y: y + 1 },
    { x, y: y + 1 },
  ],
});
const sun = (shadows = [square('sun-a', 0, 0)]) => ({ id: 'sun', kind: 'sun', reach: null, shadows });
const moon = (shadows = [square('moon-a', 2, 2)]) => ({ id: 'moon', kind: 'moon', reach: null, shadows });
const lamp = (id, x, shadows) => ({ id, kind: 'lamp', reach: { x, y: 0, radius: 4 }, shadows });

/** @param {{ x: number, y: number, radius: number }} reach @param {number} distance @param {number} count */
function ring(reach, distance, count) {
  return Array.from({ length: count }, (_, k) => {
    const angle = (2 * Math.PI * k) / count;
    return { x: reach.x + distance * Math.cos(angle), y: reach.y + distance * Math.sin(angle) };
  });
}

describe('night render layers', () => {
  it('buildReachPolygon contains every point on the reach disc edge', () => {
    const reach = { x: 1.3, y: -2.7, radius: 5 };
    for (const segments of [8, 40]) {
      const polygon = buildReachPolygon(reach, wide, segments);
      for (const distance of [reach.radius, reach.radius - 1e-6]) {
        for (const point of ring(reach, distance, 720)) expect(pointInPolygon(point, polygon)).toBe(true);
      }
    }
  });

  it('buildReachPolygon is clipped to stage bounds', () => {
    const bounds = { minX: -10, maxX: 10, minY: -8, maxY: 8 };
    const polygon = buildReachPolygon({ x: 8.5, y: 6.5, radius: 5 }, bounds);
    expect(polygon.length).toBeGreaterThanOrEqual(3);
    for (const { x, y } of polygon) {
      expect(x).toBeGreaterThanOrEqual(bounds.minX - 1e-9);
      expect(x).toBeLessThanOrEqual(bounds.maxX + 1e-9);
      expect(y).toBeGreaterThanOrEqual(bounds.minY - 1e-9);
      expect(y).toBeLessThanOrEqual(bounds.maxY + 1e-9);
    }
  });

  it('cutting chasm voids keeps every reach point outside the voids inside the drawn pool', () => {
    const reach = { x: 0, y: 0, radius: 5 };
    const voids = [
      { x: 0, y: -5, w: 12, d: 6 },
      { x: 4, y: 3, w: 2, d: 2 },
    ];
    const pieces = cutRectangles(buildReachPolygon(reach, wide), voids);
    const inVoid = ({ x, y }) => voids.some((v) => Math.abs(x - v.x) < v.w / 2 && Math.abs(y - v.y) < v.d / 2);
    const points = [...ring(reach, reach.radius, 360), ...ring(reach, 2.5, 90), reach];
    for (const point of points.filter((p) => !inVoid(p))) {
      expect(pieces.some((piece) => pointInPolygon(point, piece))).toBe(true);
    }
  });

  it('getRenderLayers creates one pool per active lamp in field order', () => {
    const bShadows = [square('post-a', 5, 0)];
    const aShadows = [];
    const field = { lights: [moon(), lamp('b', 6, bShadows), lamp('a', -6, aShadows)] };
    const { pools } = getRenderLayers(field);
    expect(pools.map((pool) => pool.id)).toEqual(['b', 'a']);
    expect(pools[0].reach).toEqual({ x: 6, y: 0, radius: 4 });
    expect(pools[0].shadows).toBe(bShadows);
    expect(pools[1].shadows).toBe(aShadows);
    expect(getRenderLayers({ lights: [moon()] }).pools).toEqual([]);
  });

  it('getRenderLayers never treats lamp shadows as directional shade', () => {
    const moonShadow = square('wall', 2, 2);
    const field = { lights: [moon([moonShadow]), lamp('a', 0, [square('pillar', 1, 0), square('wall', 3, 0)])] };
    expect(getRenderLayers(field).directional.shadows).toEqual([moonShadow]);
  });

  it('getRenderLayers enables the moonlight overlay only when the moon is the active directional light', () => {
    const layers = (lights) => {
      const { directional, moonLit } = getRenderLayers({ lights });
      return { kind: directional.kind, moonLit };
    };
    expect(layers([sun()])).toEqual({ kind: 'sun', moonLit: false });
    expect(layers([moon()])).toEqual({ kind: 'moon', moonLit: true });
    expect(layers([lamp('a', 0, [])])).toEqual({ kind: null, moonLit: false });
    expect(layers([sun(), moon()])).toEqual({ kind: 'sun', moonLit: false });
    const both = getRenderLayers({ lights: [sun(), moon()] }).directional.shadows;
    expect(both.map((shadow) => shadow.structureId)).toEqual(['sun-a', 'moon-a']);
  });
});
