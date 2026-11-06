import { describe, expect, it } from 'vitest';
import { SUN } from '../../src/config.js';
import {
  LEVEL_TEST_BUDGET_MS,
  expectRouteBand,
  loadRegisteredLevel,
  replaySolution,
  sweepStaticRoutes,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('forest-entrance');

// Measured with a 0.25 h sweep and a 0.25 u grid over the 06:00–17:30 window: the cave-to-gate route
// under the central oak exists only from 06:00 (about 06:07 at one-minute ticks), so the sweep sees it at min.
// Zero tolerance also flags any new static shortcut later in the day.
const ROUTE_BAND = [6, 6];

describe('stage 01 forest-entrance', () => {
  it('declares a lethal daytime-only window from dawn that ends before sunset without a moon', () => {
    expect(fixture.window.min).toBe(SUN.sunriseHour);
    expect(fixture.window.max).toBeLessThan(SUN.sunsetHour);
    expect(fixture.level.moon).toBeNull();
    expect(fixture.level.rules).toEqual({ lethalLight: true });
  });

  it(
    'keeps the only static route at the start of the window',
    () => expectRouteBand(fixture, sweepStaticRoutes(fixture), ROUTE_BAND, 0),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'walks the solution at the window start without moving the clock',
    () => {
      const { solution } = fixture.level;
      expect(solution.some((/** @type {any} */ step) => 'advanceTo' in step || 'rewindTo' in step)).toBe(false);
      const result = replaySolution(fixture);
      expect(result.failure).toBeNull();
      expect(result.completed).toBe(true);
      expect(result.final.step).toBe(0);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'reopens the dawn route after advancing time and rewinding to the window start',
    () => {
      const solution = [{ advanceTo: 12 }, { rewindTo: fixture.window.min }, ...fixture.level.solution];
      const result = replaySolution(fixture, { solution });
      expect(result.failure).toBeNull();
      expect(result.completed).toBe(true);
      expect(result.events.some((event) => event.type === 'died')).toBe(false);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );
});
