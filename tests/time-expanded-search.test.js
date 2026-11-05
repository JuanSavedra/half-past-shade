import { describe, expect, it } from 'vitest';
import { KIT } from '../src/level/kit.js';
import { createMechanismRegistry } from '../src/mechanisms/registry.js';
import { fixtureFromLevel, sampleWorld, staticRoute } from './helpers/level-harness.js';
import { searchTimeExpanded } from './helpers/time-expanded-search.js';

// Flat pieces shade only their footprint, so every case controls exactly where and when shade exists.
const flatPart = (id, role, { x, y, w, d }) => ({ structureId: id, role, x, y, w, d, z0: 0, z1: 0.001 });
const sizeChecks = (_structure, check) => {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
};
const TEST_KIT = Object.freeze({
  ...KIT,
  slab: {
    keys: ['w', 'd'],
    validate: sizeChecks,
    compile: (s) => ({ parts: [flatPart(s.id, 'shade', s)], colliders: [], covers: [] }),
  },
});
// Test-only mechanism: a flat slab of shade that exists only while the hour is inside one of its spans.
const timedShade = {
  type: 'timed-shade',
  validate: () => [],
  evaluate(spec, hour) {
    const on = spec.spans.some(([from, to]) => hour >= from && hour < to);
    return { parts: on ? [flatPart(spec.id, 'shade', spec)] : [], colliders: [], state: { on } };
  },
};
const registry = createMechanismRegistry([timedShade]);

// A narrow yard: always-shaded start, pad, and goal slabs, joined by two strips (A west, B east) that shade
// only at their own hours, so no single hour links the start to the goal.
const slab = (id, x, w) => ({ id, type: 'slab', x, y: 0, w, d: 4 });
const strip = (id, x, spans) => ({ id, type: 'timed-shade', x, y: 0, w: 2.5, d: 4, spans });
const yard = ({ stripA, stripB, pad = [[6, 12]] }) =>
  fixtureFromLevel(
    {
      schemaVersion: 1,
      id: 'synthetic-stepping-yard',
      theme: 'castle',
      bounds: { minX: -6, maxX: 6, minY: -2, maxY: 2 },
      start: { x: -4.75, y: 0 },
      exit: { x: 4.75, y: 0, w: 1, d: 1 },
      time: { min: 6, max: 12 },
      moon: null,
      rules: { lethalLight: true },
      structures: [slab('start-pad', -4.75, 2.5), slab('goal-pad', 4.75, 2.5)],
      mechanisms: [
        strip('strip-a', -2.25, stripA),
        { ...strip('pad', 0, pad), w: 2.5 },
        strip('strip-b', 2.25, stripB),
      ],
    },
    { kit: TEST_KIT, mechanismRegistry: registry },
  );

const forwardYard = yard({ stripA: [[7, 8]], stripB: [[9, 10]] });
const rewindYard = yard({ stripA: [[9, 10]], stripB: [[7, 8]] });

describe('time-expanded search', () => {
  it('finds a route that requires waiting for a shadow', () => {
    for (const hour of [6, 7, 7.5, 8, 9, 9.5, 10, 12]) {
      expect(staticRoute(forwardYard, sampleWorld(forwardYard, hour)), String(hour)).toBeNull();
    }
    const result = searchTimeExpanded(forwardYard);
    expect(result.found).toBe(true);
    const hours = result.path.map((node) => node.hour);
    expect(Math.max(...hours)).toBeGreaterThanOrEqual(9);
    expect(hours).toEqual([...hours].sort((a, b) => a - b));
  });

  it('finds a route that requires rewinding', () => {
    expect(searchTimeExpanded(rewindYard, { forwardOnly: true }).found).toBe(false);
    const result = searchTimeExpanded(rewindYard);
    expect(result.found).toBe(true);
    const hours = result.path.map((node) => node.hour);
    expect(hours.some((hour, index) => index > 0 && hour < hours[index - 1])).toBe(true);
  });

  it('rejects a time change on a cell that is lit at an intermediate tick', () => {
    // The pad loses its shade only at 08:02 and 08:03, strictly between the 08:00 and 08:05 clock nodes.
    const flicker = yard({
      stripA: [[7, 8]],
      stripB: [[9, 10]],
      pad: [
        [6, 8 + 2 / 60],
        [8 + 4 / 60, 12],
      ],
    });
    expect(sampleWorld(flicker, 8).isSafe({ x: 0, y: 0 })).toBe(true);
    expect(sampleWorld(flicker, 8 + 5 / 60).isSafe({ x: 0, y: 0 })).toBe(true);
    expect(sampleWorld(flicker, 8 + 2 / 60).isSafe({ x: 0, y: 0 })).toBe(false);
    expect(searchTimeExpanded(flicker).found).toBe(false);
  });

  it('respects hourMin and hourMax limits', () => {
    expect(searchTimeExpanded(forwardYard, { hourMax: 9 - 1 / 60 }).found).toBe(false);
    expect(searchTimeExpanded(forwardYard, { hourMin: 7.5 }).found).toBe(true);
    expect(searchTimeExpanded(forwardYard, { hourMin: 8.25 }).found).toBe(false);
    const late = searchTimeExpanded(forwardYard, { hourMin: 7.5, hourMax: 9.5 });
    expect(late.path.every((node) => node.hour >= 7.5 && node.hour <= 9.5)).toBe(true);
  });

  describe('with lamps', () => {
    // A moonless night corridor: the lit lamp's disk spans its whole width, and the cells just outside the disk
    // (2.4 < distance <= 2.6) can still reach its post. Outside the disk no light is active, so they are safe.
    const lampYard = fixtureFromLevel({
      schemaVersion: 1,
      id: 'synthetic-lamp-yard',
      theme: 'castle',
      bounds: { minX: -6, maxX: 6, minY: -2, maxY: 2 },
      start: { x: -4.75, y: 0 },
      exit: { x: 4.75, y: 0, w: 1, d: 1 },
      time: { min: 20, max: 22 },
      moon: null,
      rules: { lethalLight: true },
      lamps: [{ id: 'yard-lamp', x: 0, y: 0, h: 2, radius: 2.4, initiallyOn: true }],
      structures: [],
    });

    it('keeps a fixed lamp state, starting from the level state unless lampMask is given', () => {
      expect(searchTimeExpanded(lampYard).found).toBe(false);
      const dark = searchTimeExpanded(lampYard, { lampMask: 0 });
      expect(dark.found).toBe(true);
      expect(dark.path.every((node) => node.lampMask === 0)).toBe(true);
    });

    it('toggles the nearest lamp in reach with the clock still when toggleLamps is set', () => {
      const result = searchTimeExpanded(lampYard, { forwardOnly: true, toggleLamps: true });
      expect(result.found).toBe(true);
      const toggle = result.path.findIndex(
        (node, index) => index > 0 && node.lampMask !== result.path[index - 1].lampMask,
      );
      expect(toggle).toBeGreaterThan(0);
      const [before, after] = [result.path[toggle - 1], result.path[toggle]];
      expect([before.lampMask, after.lampMask]).toEqual([1, 0]);
      expect([after.x, after.y, after.hour]).toEqual([before.x, before.y, before.hour]);
      expect(Math.hypot(after.x, after.y)).toBeLessThanOrEqual(2.6);
    });

    it('refuses lamp toggles when rewinding is allowed', () => {
      expect(() => searchTimeExpanded(lampYard, { toggleLamps: true })).toThrow(/forwardOnly/);
    });
  });
});
