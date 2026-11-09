import { describe, expect, it } from 'vitest';
import { SIM } from '../../src/config.js';
import { beginImmunityLap } from '../../src/game/ending.js';
import { advanceCampaign, createCampaign, nextStageId, stepCampaign } from '../../src/game/campaign.js';
import { clockHour, hourToClockStep } from '../../src/time/clock.js';
import {
  LEVEL_TEST_BUDGET_MS,
  campaignIds,
  expectNoStaticRoute,
  expectRouteBand,
  fixtureFromLevel,
  formatHour,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('summit');
const { level } = fixture;
const TICK = fixture.tickHours;
const HOUR_EPSILON = 1e-9;

// The solution: hold the clock until a little after sunrise, step out of the hut's north mouth into the bell tower's
// long westward shadow, walk it east, round the tower's north flank in the east parapet's shadow, and reach the
// reunion point.
const solution = level.solution;
const ADVANCE_TO = solution.find((step) => step.advanceTo !== undefined).advanceTo;
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const WALKS = solution.filter((step) => step.walkTo !== undefined);
const ROUTE = [level.start, ...WALKS.map(toPoint)];
const MOUTH = toPoint(WALKS[0]);
const EXIT = { x: level.exit.x, y: level.exit.y };

// Measured with sweepStaticRoutes every 0.05 h: the only static route band is 06:00-06:36. Before sunrise the
// setting moon lights the hut mouth; after the band the tower shadow swings north off the mouth.
const BAND = [6, 6.6];
const BAND_TOLERANCE = 0.05;

/** Fixture from a deep copy of the level JSON with one change applied. */
function variant(change) {
  const copy = structuredClone(level);
  change(copy);
  return fixtureFromLevel(copy);
}
const withoutStructure = (id) => variant((copy) => (copy.structures = copy.structures.filter((s) => s.id !== id)));

// Shade must be at least 3 units wide along the route: every point within this distance of the centerline.
const HALF_WIDTH = 1.5;
const DISK = [{ x: 0, y: 0 }];
for (const radius of [0.5, 1, HALF_WIDTH]) {
  for (let k = 0; k < 24; k++) {
    DISK.push({ x: radius * Math.cos((k * Math.PI) / 12), y: radius * Math.sin((k * Math.PI) / 12) });
  }
}

/** Points sampled at most `step` apart along a polyline. */
function along(points, step = 0.1) {
  const samples = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const parts = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 1; k <= parts; k++) samples.push({ x: a.x + ((b.x - a.x) * k) / parts, y: a.y + ((b.y - a.y) * k) / parts });
  }
  return samples;
}

/** The first point within HALF_WIDTH of the polyline that is lit or outside the stage at `hour`, or null. */
function firstGapInBand(points, hour) {
  const sample = sampleWorld(fixture, hour);
  const { bounds } = fixture.world;
  for (const center of along(points)) {
    for (const offset of DISK) {
      const point = { x: center.x + offset.x, y: center.y + offset.y };
      const inside =
        point.x >= bounds.minX && point.x <= bounds.maxX && point.y >= bounds.minY && point.y <= bounds.maxY;
      if (!inside || !sample.isSafe(point)) return { hour: formatHour(hour), center, point, inside };
    }
  }
  return null;
}

/** The solution with its advance target replaced. */
const advancedTo = (advanceTo) => solution.map((step) => (step.advanceTo !== undefined ? { advanceTo } : step));

const STILL = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

/**
 * Drives a campaign state with advanceTo/walkTo steps at the fixed step, as the real loop does.
 * @returns {{ campaign: any, events: string[] }}
 */
function driveCampaign(campaign, worlds, steps) {
  const types = [];
  let state = campaign;
  const world = () => worlds[state.stageId];
  const step = (input) => {
    const result = stepCampaign(state, input, SIM.stepSeconds, worlds);
    state = result.campaign;
    types.push(...result.events.map((event) => event.type));
  };
  for (const target of steps) {
    for (let guard = 0; guard < 60 * 60 && state.session.phase === 'alive'; guard++) {
      if (target.advanceTo !== undefined) {
        if (state.session.clock.step >= hourToClockStep(target.advanceTo, world().time)) break;
        step({ ...STILL, movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1 });
      } else {
        const [x, y] = target.walkTo;
        const dx = x - state.session.player.x;
        const dy = y - state.session.player.y;
        if (Math.hypot(dx, dy) < 0.1) break;
        step({ ...STILL, movement: { x: dx, y: dy, timeMode: false } });
      }
    }
  }
  return { campaign: state, events: types };
}

// A daylight walk from the hut across open, sunlit ground to the reunion point.
const SUNLIT_WALK = [{ advanceTo: 7.5 }, { walkTo: [MOUTH.x, MOUTH.y] }, { walkTo: [0, -6] }, { walkTo: [EXIT.x, EXIT.y] }];

describe('stage 13 summit', () => {
  it('completes the real puzzle and returns to the hut in full daylight during the immunity lap', () => {
    const done = replaySolution(fixture);
    expect(done.completed).toBe(true);
    expect(done.died).toBe(false);
    const lap = beginImmunityLap(done.session, fixture.world);
    const first = stepCampaign({ stageId: 'summit', session: lap.session }, STILL, SIM.stepSeconds, { summit: lap.world });
    expect(first.events.some(event => event.type === 'completed')).toBe(false);
    const result = driveCampaign(first.campaign, { summit: lap.world }, [
      { advanceTo: 8 }, { walkTo: [4.8, -4] }, { walkTo: [-13, 0.4] }, { walkTo: [-13, 4] },
    ]);
    expect(result.events).not.toContain('died');
    expect(result.events.filter(type => type === 'completed')).toHaveLength(1);
    expect(result.campaign.session.phase).toBe('complete');
    expect(clockHour(result.campaign.session.clock, lap.world.time)).toBe(8);
    expect(result.campaign.session.rules.lethalLight).toBe(false);
  });
  let results;
  const sweepResults = () => (results ??= sweepStaticRoutes(fixture, { hours: sweepHours(fixture, 0.05) }));

  it('declares the 05:00-08:00 window and starts at 05:00', () => {
    expect(fixture.window).toEqual({ min: 5, max: 8 });
    const result = replaySolution(fixture, { solution: [{ wait: 1 }] });
    expect(result.hourTrace[0]).toBe(5);
  });

  it(
    'clamps the clock at 08:00 when time is held forward',
    () => {
      const result = replaySolution(fixture, { solution: [{ advanceTo: 8 }, { wait: 30 }] });
      expect(Math.max(...result.hourTrace)).toBeCloseTo(8, 9);
      expect(result.completed).toBe(false);
      expect(result.failure?.reason).toBe('not-completed');
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it('burns the hut mouth under the setting moon before sunrise', () => {
    for (const hour of [5, 5.5, 6 - TICK]) expect(sampleWorld(fixture, hour).isSafe(MOUTH), formatHour(hour)).toBe(false);
  });

  it('leaves the hut mouth unlit before sunrise when the stage has no moon (ablation)', () => {
    // Proves that the 05:00 threat is the moon. Local fixture only: a moonless stage would fail the unlit-hour rule.
    const moonless = variant((copy) => (copy.moon = null));
    for (const hour of [5, 5.5, 6 - TICK]) expect(sampleWorld(moonless, hour).isSafe(MOUTH), formatHour(hour)).toBe(true);
  });

  it(
    'opens a static route only in the half hour after sunrise',
    () => expectRouteBand(fixture, sweepResults(), BAND, BAND_TOLERANCE),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'never opens a static route before sunrise or at the 08:00 limit',
    () => {
      const night = sweepResults().filter(({ hour }) => hour < 6 - HOUR_EPSILON || hour > 8 - HOUR_EPSILON);
      expect(night.some(({ hour }) => hour === 5)).toBe(true);
      expect(night.some(({ hour }) => hour === 8)).toBe(true);
      expect(night.filter(({ hour }) => hour < 6).length).toBe(20);
      expectNoStaticRoute(fixture, night, { hours: 'all' });
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'completes the solution with the advance target moved by 0.25 h',
    () => {
      for (const advanceTo of [ADVANCE_TO - 0.25, ADVANCE_TO + 0.25]) {
        const result = replaySolution(fixture, { solution: advancedTo(advanceTo) });
        expect(result.failure, formatHour(advanceTo)).toBeNull();
        expect(result.completed, formatHour(advanceTo)).toBe(true);
      }
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  for (const hour of [6.75, 7, 8]) {
    it(
      `dies walking the solution route after advancing past the band to ${formatHour(hour)}`,
      () => {
        const result = replaySolution(fixture, { solution: advancedTo(hour) });
        expect(result.died).toBe(true);
        expect(result.completed).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );
  }

  it('dies walking the solution route at 05:00 without touching the clock', () => {
    const result = replaySolution(fixture, { solution: WALKS });
    expect(result.died).toBe(true);
    expect(result.completed).toBe(false);
  });

  it(
    'keeps the shade at least 3 units wide along the route at the advance target',
    () => expect(firstGapInBand(ROUTE, ADVANCE_TO)).toBeNull(),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'keeps 3 units of shade around the start while the clock runs to the advance target',
    () => {
      const ticks = windowTicks(fixture).filter((hour) => hour <= ADVANCE_TO + 0.25 + HOUR_EPSILON);
      expect(ticks.map((hour) => firstGapInBand([level.start], hour)).filter(Boolean)).toEqual([]);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  for (const [id, role] of [
    ['bell-tower', "the bell tower's long shadow carries the route from the hut"],
    ['east-parapet', "the east parapet's shadow carries the route past the tower to the reunion point"],
  ]) {
    it(
      `has no static route in the band without the ${id} (${role})`,
      () => {
        const ablated = withoutStructure(id);
        for (const hour of [6, ADVANCE_TO, 6.5]) {
          expect(staticRoute(ablated, sampleWorld(ablated, hour)), formatHour(hour)).toBeNull();
        }
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  }

  it(
    'kills a creature that leaves the hut in full daylight',
    () => {
      const result = replaySolution(fixture, { solution: SUNLIT_WALK.slice(0, 2) });
      expect(result.died).toBe(true);
      expect(result.failure?.reason).toBe('died');
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'lets an immune creature cross the sunlit summit to the reunion point',
    () => {
      // The control run dies on the same walk, so the immune run cannot pass through shade by accident.
      const worlds = { summit: fixture.world };
      const lethal = driveCampaign(createCampaign('summit', worlds), worlds, SUNLIT_WALK);
      expect(lethal.events).toContain('died');
      const immune = driveCampaign(createCampaign('summit', worlds, { immune: true }), worlds, SUNLIT_WALK);
      expect(immune.events).not.toContain('died');
      expect(immune.events.filter((type) => type === 'completed')).toHaveLength(1);
      expect(immune.campaign.session.phase).toBe('complete');
      expect(clockHour(immune.campaign.session.clock, fixture.window)).toBeCloseTo(7.5, 1);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it('is the final campaign stage, reached from Summit Approach, and its completion does not ascend', () => {
    const order = campaignIds();
    expect(order.at(-1)).toBe('summit');
    expect(nextStageId(order, 'summit-approach')).toBe('summit');
    const worlds = { summit: fixture.world };
    const done = driveCampaign(createCampaign('summit', worlds), worlds, solution);
    expect(done.events).not.toContain('died');
    expect(done.events.filter((type) => type === 'completed')).toHaveLength(1);
    expect(done.campaign.session.phase).toBe('complete');
    expect(advanceCampaign(done.campaign, worlds, order)).toBe(done.campaign);
  });
});
