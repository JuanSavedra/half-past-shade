import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  expectRouteBand,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  solutionFromRoute,
  staticRoute,
  sweepStaticRoutes,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('forest-entrance');

// Measured with a 0.25 h sweep and a 0.25 u grid over the 06:00–17:30 window: the cave-to-gate route
// under the central oak exists only from 06:00 (about 06:07 at one-minute ticks), so the sweep sees it at min.
const ROUTE_BAND = [6, 6];

describe('stage 01 forest-entrance', () => {
  it(
    'keeps the static cave-to-gate route inside its measured dawn band',
    () => expectRouteBand(fixture, sweepStaticRoutes(fixture), ROUTE_BAND),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'walks the static dawn route from the cave to the gate through the real session',
    () => {
      const route = staticRoute(fixture, sampleWorld(fixture, fixture.window.min));
      expect(route).not.toBeNull();
      // walkTo stops up to one tick short of its target, so finish at the exit center.
      const { exit } = fixture.world;
      const solution = [...solutionFromRoute(route), { walkTo: [exit.x, exit.y] }];
      const result = replaySolution(fixture, { solution });
      expect(result.failure).toBeNull();
      expect(result.completed).toBe(true);
      expect(result.final.step).toBe(0);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );
});
