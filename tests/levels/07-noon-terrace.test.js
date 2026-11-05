import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  expectNoStaticRoute,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('noon-terrace');
const HOUR_EPSILON = 1e-9;

// The solution splits at its only clock change: the west leg runs at 09:00, the east leg after the wait.
const solution = fixture.level.solution;
const waitIndex = solution.findIndex((step) => step.advanceTo !== undefined);
const westWalk = solution.slice(0, waitIndex);
const eastWalk = solution.slice(waitIndex + 1);
const WEST_LEG = [fixture.level.start, ...westWalk.map(({ walkTo: [x, y] }) => ({ x, y }))];
const EAST_LEG = [WEST_LEG.at(-1), ...eastWalk.map(({ walkTo: [x, y] }) => ({ x, y }))];

// Measured: the west leg is fully shaded 09:00-09:31 and the east leg 14:29-15:00. Checks keep >= 10 minutes
// away from those edges.
const ticks = [...windowTicks(fixture), fixture.window.max];
const ticksIn = (from, to) => ticks.filter((hour) => hour >= from - HOUR_EPSILON && hour <= to + HOUR_EPSILON);
const quarterHours = (from, to) => Array.from({ length: Math.round((to - from) * 4) + 1 }, (_, k) => from + k / 4);

/** False when any point sampled at most `step` apart along the polyline is lit. */
function polylineIsSafe(sample, points, step = 0.1) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const parts = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k <= parts; k++) {
      const t = k / parts;
      if (!sample.isSafe({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false;
    }
  }
  return true;
}

const failingHours = (points, hours, expected) =>
  hours.filter((hour) => polylineIsSafe(sampleWorld(fixture, hour), points) !== expected);

describe('noon terrace stage', () => {
  it(
    'has no static route from the west hut to the east hut at any swept hour',
    () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture), { hours: 'all' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'opens the west leg only in the early morning',
    () => {
      expect(failingHours(WEST_LEG, ticksIn(9, 9 + 20 / 60), true)).toEqual([]);
      expect(failingHours(WEST_LEG, quarterHours(9.75, 15), false)).toEqual([]);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'opens the east leg only in the late afternoon',
    () => {
      expect(failingHours(EAST_LEG, ticksIn(14 + 40 / 60, 15), true)).toEqual([]);
      expect(failingHours(EAST_LEG, quarterHours(9, 14.25), false)).toEqual([]);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'lights both lane centerlines at noon',
    () => {
      const noon = sampleWorld(fixture, 12);
      const centerline = (x) => Array.from({ length: 17 }, (_, k) => ({ x, y: k / 2 }));
      expect(centerline(-3.2).some((point) => !noon.isSafe(point))).toBe(true);
      expect(centerline(3.2).some((point) => !noon.isSafe(point))).toBe(true);
    },
    LEVEL_TEST_BUDGET_MS.start,
  );

  it(
    'crumbles in the west lane when leaving the hut after holding time',
    () => {
      const result = replaySolution(fixture, { solution: [{ advanceTo: 9.75 }, ...westWalk] });
      expect(result.died).toBe(true);
      expect(result.completed).toBe(false);
      expect(result.failure?.reason).toBe('died');
      expect(result.failure?.hour).toBeGreaterThanOrEqual(9.75 - HOUR_EPSILON);
      expect(result.failure?.position.y).toBeGreaterThan(-2.4);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'crumbles in the east lane when leaving the cloister at noon',
    () => {
      const result = replaySolution(fixture, { solution: [...westWalk, { advanceTo: 12 }, ...eastWalk] });
      expect(result.died).toBe(true);
      expect(result.completed).toBe(false);
      expect(Math.abs(/** @type {number} */ (result.failure?.hour) - 12)).toBeLessThanOrEqual(2 * fixture.tickHours);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'keeps the cloister rest point safe while the real clock runs across noon',
    () => {
      const result = replaySolution(fixture, {
        solution: [...westWalk, { advanceTo: fixture.window.max }, { rewindTo: fixture.window.min }],
      });
      expect(result.died).toBe(false);
      expect(result.failure?.reason).toBe('not-completed');
      expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
      expect(
        result.hourTrace.some((hour) => Math.abs(hour - 12) <= fixture.tickHours + HOUR_EPSILON),
      ).toBe(true);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );
});
