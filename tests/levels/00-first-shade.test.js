import { describe, expect, it } from 'vitest';
import { PLAYER, SUN } from '../../src/config.js';
import {
  LEVEL_TEST_BUDGET_MS,
  assertSolutionCompletes,
  expectNoStaticRoute,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('first-shade');

/** Measured slack of the protected route: every advance target still completes when moved by this much. */
const TARGET_MARGIN_HOURS = 0.1;

const contains = (/** @type {{ x: number, y: number, w: number, d: number }} */ rect, /** @type {Point} */ point) =>
  Math.abs(point.x - rect.x) < rect.w / 2 && Math.abs(point.y - rect.y) < rect.d / 2;

/** @typedef {{ x: number, y: number }} Point */

describe('stage 00 first-shade', () => {
  it('declares lethal sunlight and no moon', () => {
    expect(fixture.level.moon).toBeNull();
    expect(fixture.level.rules).toEqual({ lethalLight: true });
  });

  it('keeps the start without a roof or cover', () => {
    const { start } = fixture.world;
    const roofs = fixture.compiled.parts.filter((/** @type {any} */ part) => part.role === 'roof');
    expect(roofs.some((/** @type {any} */ roof) => contains(roof, start))).toBe(false);
    expect(fixture.compiled.covers.some((/** @type {any} */ cover) => contains(cover, start))).toBe(false);
  });

  it('only guarantees the start at min, and the exception is still needed', () => {
    expect(fixture.startPolicy.safety).toBe('min-only');
    expect(fixture.startPolicy.requireCover).toBe(false);
    const { start } = fixture.world;
    expect(sampleWorld(fixture, fixture.window.min).isSafe(start)).toBe(true);
    // The tree shadow leaves the start at about 06:09; once the start is safe all day, drop the exception.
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
    'does not complete by holding time at the start',
    () => {
      const result = replaySolution(fixture, { solution: [{ advanceTo: fixture.window.max }] });
      expect(result.completed).toBe(false);
      expect(result.failure?.reason).toBe('died');
      expect(result.events.some((event) => event.type === 'completed')).toBe(false);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'completes the solution in daylight by touching the flag before reaching the cloth',
    () => {
      const { session, final } = assertSolutionCompletes(fixture);
      const { hour, x, y } = final;
      expect(hour).toBeGreaterThanOrEqual(fixture.window.min);
      expect(hour).toBeLessThanOrEqual(fixture.window.max);
      expect(hour).toBeLessThan(SUN.sunsetHour);
      expect(session.sun.isDaytime).toBe(true);
      expect(session.sun.direction.x).toBeLessThan(0);
      const { exit } = fixture.world;
      const distance = Math.hypot(x - exit.x, y - exit.y);
      expect(distance).toBeGreaterThan(exit.radius);
      expect(distance).toBeLessThanOrEqual(PLAYER.radius + exit.radius);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    `completes the solution with each advance target moved by ${TARGET_MARGIN_HOURS} h`,
    () => {
      const solution = fixture.level.solution;
      for (const [index, step] of solution.entries()) {
        if (step.advanceTo === undefined) continue;
        for (const delta of [-TARGET_MARGIN_HOURS, TARGET_MARGIN_HOURS]) {
          const variant = solution.map((/** @type {any} */ other, /** @type {number} */ at) =>
            at === index ? { advanceTo: step.advanceTo + delta } : other,
          );
          const result = replaySolution(fixture, { solution: variant });
          expect(result.completed, `advanceTo ${step.advanceTo} ${delta > 0 ? '+' : ''}${delta}`).toBe(true);
        }
      }
    },
    LEVEL_TEST_BUDGET_MS.replay * 4,
  );
});
