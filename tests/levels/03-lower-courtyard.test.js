import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  expectNoStaticRoute,
  fixtureFromLevel,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('lower-courtyard');
const OBELISK_IDS = ['obelisk-plinth', 'garden-obelisk'];
// The row along the foot of the arcade that the obelisk shadow sweeps from west to east.
const ARCADE_FOOT_Y = -3.75;

describe('stage 03 lower-courtyard', () => {
  it('contains every preserved courtyard structure plus the obelisk and its plinth', () => {
    const courtyard = loadRegisteredLevel('castle-courtyard').level;
    const { level } = fixture;
    const byId = new Map(level.structures.map((structure) => [structure.id, structure]));
    for (const structure of courtyard.structures) expect(byId.get(structure.id), structure.id).toEqual(structure);
    const courtyardIds = new Set(courtyard.structures.map((structure) => structure.id));
    expect(level.structures.map((structure) => structure.id).filter((id) => !courtyardIds.has(id))).toEqual(
      OBELISK_IDS,
    );
    expect(level.bounds).toEqual(courtyard.bounds);
    expect(level.start).toEqual(courtyard.start);
  });

  it(
    'has no static route from the cloister to the hatch at any swept hour',
    () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture), { hours: 'all' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'dies when holding time forward from the arcade foot instead of shadow hopping',
    () => {
      const solution = [
        { walkTo: [-6.4, -5.6] },
        { advanceTo: 8.7 },
        { walkTo: [-6.45, ARCADE_FOOT_Y] },
        { walkTo: [-4.55, ARCADE_FOOT_Y] },
        { advanceTo: 15 },
      ];
      const result = replaySolution(fixture, { solution });
      expect(result.died).toBe(true);
      expect(result.completed).toBe(false);
      expect(result.failure?.reason).toBe('died');
      expect(result.failure?.hour).toBeLessThan(9.75);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'cannot be solved without the obelisk',
    () => {
      const level = {
        ...fixture.level,
        structures: fixture.level.structures.filter((structure) => !OBELISK_IDS.includes(structure.id)),
      };
      const ablated = fixtureFromLevel(level);
      expect(replaySolution(ablated).failure?.reason).toBe('died');
      for (const hour of windowTicks(ablated)) {
        const sample = sampleWorld(ablated, hour);
        for (let x = -4.5; x <= 3.5; x += 0.25) {
          if (sample.isSafe({ x, y: ARCADE_FOOT_Y })) throw new Error(`safe at x ${x}, hour ${hour}`);
        }
      }
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );
});
