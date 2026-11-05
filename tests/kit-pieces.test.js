import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { compileLevel } from '../src/level/compile.js';
import { buildParapet } from '../src/level/kit/parapet.js';
import { moveCircle } from '../src/player/collision.js';
import { clipPolygonToBounds, projectDirectionalShadow } from '../src/shadow/geometry.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';

const bounds = { minX: -20, maxX: 20, minY: -20, maxY: 20 };
// Light from the north at 45 degrees: shadows fall toward +y with a reach equal to the height.
const overhead = { isDaytime: true, direction: { x: 0, y: -1, z: 1 } };
const radius = PLAYER.radius;

const compile = (...structures) => compileLevel({ bounds, structures });
const shadowsOf = (layout, sun = overhead) => createShadowField(layout.parts, bounds).update(sun);
const shaded = (layout, x, y, sun = overhead) => isPointInShadow({ x, y }, shadowsOf(layout, sun));
const walk = (layout, from, displacement) => moveCircle(from, displacement, layout.colliders, radius);

const parapet = (overrides = {}) => ({
  id: 'walk-parapet',
  type: 'parapet',
  x: 0,
  y: 0,
  w: 8,
  d: 0.6,
  sillHeight: 1.2,
  merlonHeight: 0.72,
  merlonWidth: 0.85,
  merlonGap: 0.75,
  ...overrides,
});
const marketRoof = (overrides = {}) => ({
  id: 'stall',
  type: 'market-roof',
  x: 0,
  y: 0,
  w: 4.6,
  d: 3.4,
  z0: 4.4,
  z1: 4.8,
  postSide: 'south',
  ...overrides,
});
const trellis = (overrides = {}) => ({
  id: 'bean-trellis',
  type: 'trellis',
  x: 0,
  y: 0,
  w: 5,
  d: 2.4,
  h: 2.6,
  slatAxis: 'x',
  slatCount: 5,
  slatWidth: 0.22,
  ...overrides,
});
const well = { id: 'garden-well', type: 'well', x: 0, y: 0, radius: 1.1, rimHeight: 0.9 };

describe('parapet kit piece', () => {
  it('parapet casts a comb: lit gaps between merlon shadows beyond the sill shadow', () => {
    const layout = compile(parapet());
    // Merlon centers are -3.2, -1.6, 0, 1.6 and 3.2; gap centers sit halfway between them.
    expect(shaded(layout, 0.8, 1.0)).toBe(true);
    expect(shaded(layout, 0, 1.9)).toBe(true);
    expect(shaded(layout, 0.8, 1.9)).toBe(false);
    expect(shaded(layout, -2.4, 1.9)).toBe(false);
    expect(shaded(layout, 0, 2.4)).toBe(false);
  });

  it('parapet centers merlons with equal end margins', () => {
    for (const [overrides, axis, size] of [
      [{}, 'x', 'w'],
      [{ w: 0.6, d: 8 }, 'y', 'd'],
    ]) {
      const merlons = buildParapet(parapet(overrides)).parts.filter((part) => part.role === 'merlon');
      expect(merlons).toHaveLength(5);
      const first = merlons[0][axis] - merlons[0][size] / 2;
      const last = merlons[4][axis] + merlons[4][size] / 2;
      expect(last - first).toBeCloseTo(7.25, 9);
      expect(first + 4).toBeCloseTo(4 - last, 9);
      for (const merlon of merlons) {
        expect(merlon[size]).toBe(0.85);
        expect(merlon[size === 'w' ? 'd' : 'w']).toBe(0.6);
      }
    }
  });

  it('parapet blocks movement with the sill only', () => {
    const layout = compile(parapet());
    expect(layout.colliders).toHaveLength(1);
    expect(layout.colliders[0]).toMatchObject({ role: 'parapet-sill', z0: 0, z1: 1.2 });
    expect(layout.parts.filter((part) => part.role === 'merlon').every((part) => part.collidable === false)).toBe(true);
    expect(walk(layout, { x: 0.8, y: -3 }, { x: 0, y: 6 }).y).toBeCloseTo(-0.3 - radius, 9);
  });
});

describe('market-roof kit piece', () => {
  it('market roof slab casts a flat shadow without ridge vertices', () => {
    const layout = compile(marketRoof());
    const slab = layout.parts.find((part) => part.role === 'market-roof');
    expect(slab.vertices).toBeUndefined();
    expect(layout.parts.some((part) => part.role === 'roof')).toBe(false);
    expect(layout.colliders).not.toContain(slab);
    expect(layout.covers).toEqual([{ structureId: 'stall', x: 0, y: 0, w: 4.6, d: 3.4 }]);

    expect(shaded(layout, 0, -1.7 + 4.4 + 0.1)).toBe(true);
    expect(shaded(layout, 0, 1.7 + 4.8 + 0.05)).toBe(false);
    expect(shaded(layout, 0, 0)).toBe(false);

    const oblique = { isDaytime: true, direction: { x: 0.3, y: -0.5, z: 0.8 } };
    const footprint = [
      { x: -2.3, y: -1.7 },
      { x: 2.3, y: -1.7 },
      { x: 2.3, y: 1.7 },
      { x: -2.3, y: 1.7 },
    ];
    const flat = clipPolygonToBounds(projectDirectionalShadow(footprint, 4.4, 4.8, oblique.direction), bounds);
    const slabShadow = shadowsOf(layout, oblique).find((shadow) => shadow.role === 'market-roof');
    expect(slabShadow.polygon).toEqual(flat);
  });

  it('market roof places posts only on the declared edge', () => {
    const south = compile(marketRoof());
    const expectPosts = (layout, expected) => {
      expect(layout.colliders).toHaveLength(expected.length);
      layout.colliders.forEach((post, index) => {
        expect(post).toMatchObject({ role: 'post', w: 0.65, d: 0.65, z0: 0, z1: 4.4 });
        expect(post.x).toBeCloseTo(expected[index][0], 9);
        expect(post.y).toBeCloseTo(expected[index][1], 9);
      });
    };
    expectPosts(south, [
      [-1.975, 1.375],
      [1.975, 1.375],
    ]);
    expect(walk(south, { x: -1.975, y: -5 }, { x: 0, y: 5 }).y).toBe(0);
    expect(walk(south, { x: -1.975, y: 5 }, { x: 0, y: -5 }).y).toBeCloseTo(1.7 + radius, 9);

    const east = compile(marketRoof({ postSide: 'east', postCount: 3 }));
    expectPosts(east, [
      [1.975, -1.375],
      [1.975, 0],
      [1.975, 1.375],
    ]);
    expect(walk(east, { x: -5, y: 0 }, { x: 5, y: 0 }).x).toBe(0);
  });
});

describe('trellis kit piece', () => {
  it('trellis casts striped shadows and leaves gaps lit', () => {
    const layout = compile(trellis());
    const nearlyOverhead = { isDaytime: true, direction: { x: 0, y: -0.01, z: 1 } };
    const drift = 0.01 * 2.6;
    // Slat centers are 0 and 0.545 apart; the gap between them is centered at 0.2725.
    expect(shaded(layout, 0, drift, nearlyOverhead)).toBe(true);
    expect(shaded(layout, 1, 0.545 + drift, nearlyOverhead)).toBe(true);
    expect(shaded(layout, 0, 0.2725 + drift, nearlyOverhead)).toBe(false);
    expect(shaded(layout, 1, -0.8175 + drift, nearlyOverhead)).toBe(false);
  });

  it('trellis collides only with its four corner posts', () => {
    const layout = compile(trellis());
    expect(layout.colliders).toHaveLength(4);
    expect(layout.colliders.every((part) => part.role === 'post' && part.z1 === 2.6 - 0.12)).toBe(true);
    expect(layout.parts.filter((part) => part.role === 'trellis-slat')).toHaveLength(5);
    expect(walk(layout, { x: 0, y: -5 }, { x: 0, y: 10 }).y).toBe(5);
    expect(walk(layout, { x: -5, y: 0 }, { x: 10, y: 0 }).x).toBe(5);
    expect(walk(layout, { x: -2.35, y: -5 }, { x: 0, y: 5 }).y).toBeCloseTo(-1.2 - radius, 9);
  });
});

describe('well kit piece', () => {
  it('well rim blocks its bounding square and casts a rim-height shadow', () => {
    const layout = compile(well);
    expect(layout.colliders).toHaveLength(1);
    expect(layout.colliders[0]).toMatchObject({ x: 0, y: 0, w: 2.2, d: 2.2, z0: 0, z1: 0.9 });
    expect(walk(layout, { x: -5, y: 0 }, { x: 5, y: 0 }).x).toBeCloseTo(-1.1 - radius, 9);
    expect(shaded(layout, 0, 1.1 + 0.9 - 0.05)).toBe(true);
    expect(shaded(layout, 0, 1.1 + 0.9 + 0.05)).toBe(false);
  });
});
