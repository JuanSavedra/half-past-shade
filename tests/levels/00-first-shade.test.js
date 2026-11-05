import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  assertSolutionCompletes,
  expectNoStaticRoute,
  loadRegisteredLevel,
  sampleWorld,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('first-shade');

describe('stage 00 first-shade', () => {
  it('only guarantees the start at min, and the exception is still needed', () => {
    expect(fixture.startPolicy.safety).toBe('min-only');
    expect(fixture.startPolicy.requireCover).toBe(false);
    const { start } = fixture.world;
    expect(sampleWorld(fixture, fixture.window.min).isSafe(start)).toBe(true);
    expect(windowTicks(fixture).some((hour) => !sampleWorld(fixture, hour).isSafe(start))).toBe(true);
  });

  it(
    'has no static route at min, at max, or at any sampled hour',
    () => {
      const results = sweepStaticRoutes(fixture);
      expectNoStaticRoute(fixture, results, { hours: 'min' });
      expectNoStaticRoute(fixture, results, { hours: 'max' });
      expectNoStaticRoute(fixture, results, { hours: 'all' });
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'completes its solution in daylight with the sun in the west',
    () => {
      const { session } = assertSolutionCompletes(fixture);
      expect(session.sun.isDaytime).toBe(true);
      expect(session.sun.direction.x).toBeLessThan(0);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );
});
