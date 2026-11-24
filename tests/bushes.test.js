import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { compileLevel } from '../src/level/compile.js';
import { validateLevel } from '../src/level/validate.js';
import { moveCircle } from '../src/player/collision.js';
import { fixtureFromLevel, sampleWorld } from './helpers/level-harness.js';

const bush = { id: 'bush-a', x: 0, y: 0, rx: 2, ry: 1.5, h: 2, seed: 4 };
const level = (bushes = [bush]) => ({
  schemaVersion: 1,
  id: 'bush-fixture',
  theme: 'forest',
  island: { radiusX: 20, radiusY: 20, depth: 8, seed: 1 },
  bounds: { minX: -12, maxX: 12, minY: -12, maxY: 12 },
  start: { x: -9, y: -9 },
  exit: { x: 9, y: 9, w: 2, d: 2 },
  time: { min: 8, max: 16 },
  moon: null,
  rules: { lethalLight: true },
  structures: [],
  bushes,
});

describe('bushes', () => {
  it('accepts valid bushes and rejects invalid sizes, unknown keys, and duplicate ids', () => {
    expect(validateLevel(level())).toEqual({ ok: true, errors: [] });
    expect(validateLevel(level([{ ...bush, h: 0 }])).ok).toBe(false);
    expect(validateLevel(level([{ ...bush, rx: Number.NaN }])).ok).toBe(false);
    expect(validateLevel(level([{ ...bush, leaves: 3 }])).ok).toBe(false);
    expect(validateLevel(level([bush, { ...bush, x: 5 }])).ok).toBe(false);
  });

  it('compiles one grounded convex volume that blocks its footprint', () => {
    const { parts, colliders } = compileLevel(level());
    const part = parts.find((item) => item.role === 'bush');
    expect(part.z0).toBeCloseTo(0, 5);
    expect(part.z1).toBeLessThanOrEqual(bush.h + 1e-9);
    expect(colliders).toContain(part);
    const moved = moveCircle({ x: -5, y: 0 }, { x: 8, y: 0 }, [part], PLAYER.radius);
    expect(moved.x).toBeLessThan(part.x - part.w / 2);
  });

  it('casts real shade beside its footprint that disappears without the bush', () => {
    const hour = 8;
    const withBush = sampleWorld(fixtureFromLevel(level()), hour);
    const without = sampleWorld(fixtureFromLevel(level([])), hour);
    const shaded = [];
    for (let x = -10; x <= 10; x += 0.25)
      for (let y = -10; y <= 10; y += 0.25) {
        const clear = Math.abs(x) > bush.rx + PLAYER.radius || Math.abs(y) > bush.ry + PLAYER.radius;
        if (clear && withBush.isSafe({ x, y })) shaded.push({ x, y });
      }
    expect(shaded.length).toBeGreaterThan(0);
    for (const point of shaded) expect(without.isSafe(point)).toBe(false);
  });

  it('compiles identically for the same data', () => {
    expect(compileLevel(level()).parts).toEqual(compileLevel(level()).parts);
  });
});
