import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  expectNoStaticRoute,
  expectRouteBand,
  fixtureFromLevel,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('gatehouse');
const [portcullis] = fixture.level.mechanisms;
const RADIUS = 0.7;
const WAIT_SPOT = { x: 6.2, y: 1 };
// Destination of a push to -x: west face of the bars (7.05) minus the radius and the push clearance.
const PUSH_TARGET_X = 6.349;
// Measured with sweepStaticRoutes at 0.05 h: the courtyard crossing is open 06:00-07:03 and the hall
// 09:00-10:29 (the last tick before the portcullis closes). The wait spot burns from about 11:08.
const COURTYARD_BAND = /** @type {[number, number]} */ ([6, 7.05]);
const HALL_BAND = /** @type {[number, number]} */ ([portcullis.openFrom, portcullis.openTo]);

/** Fixture from a deep copy of the level JSON with one change applied. */
function variant(change) {
  const level = structuredClone(fixture.level);
  change(level);
  return fixtureFromLevel(level);
}

const courtyardLeg = variant((level) => {
  // This route probe ends before the gate, so it has no opposite-side lesson destination.
  level.mechanisms[0].rewindPrompt = false;
  level.exit = { x: 6.0, y: 1, w: 0.8, d: 1.4 };
});
const hallLeg = variant((level) => (level.start = { ...WAIT_SPOT }));
const hallLegGateNeverOpen = variant((level) => {
  level.start = { ...WAIT_SPOT };
  Object.assign(level.mechanisms[0], { openFrom: 13, openTo: 14 });
});
const gateAlwaysOpen = variant((level) => Object.assign(level.mechanisms[0], { openFrom: 6, openTo: 12.5 }));

const fineSweep = (target) => sweepStaticRoutes(target, { hours: sweepHours(target, 0.05) });
const ticks = windowTicks(fixture);
const toTheBars = [{ walkTo: [-14.5, -0.3] }, { walkTo: [6.2, 1] }, { advanceTo: 9.1 }, { walkTo: [7.2, 1] }];

function expectSinglePushToFace(result, hour) {
  const pushes = result.events.filter((event) => event.type === 'pushed');
  expect(pushes).toHaveLength(1);
  expect(pushes[0].mechanismId).toBe('portcullis');
  expect(Math.abs(pushes[0].hour - hour)).toBeLessThanOrEqual(fixture.tickHours + 1e-9);
  expect(result.final.x).toBeCloseTo(PUSH_TARGET_X, 3);
  expect(result.events.some((event) => event.type === 'died')).toBe(false);
}

describe('level gatehouse', () => {
  it('declares the 06:00-12:00 window and starts at 06:00', () => {
    expect(fixture.window).toEqual({ min: 6, max: 12 });
    expect(replaySolution(fixture, { solution: [{ wait: 1 }] }).hourTrace[0]).toBe(6);
  });

  it(
    'clamps the clock at 12:00 when time is held forward',
    () => {
      const result = replaySolution(fixture, { solution: [{ advanceTo: 12 }, { wait: 30 }] });
      expect(Math.abs(Math.max(...result.hourTrace) - 12)).toBeLessThan(1e-9);
      expect(result.completed).toBe(false);
      expect(result.failure?.reason).toBe('not-completed');
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'opens the courtyard crossing only in the early morning',
    () => {
      expectRouteBand(courtyardLeg, fineSweep(courtyardLeg), COURTYARD_BAND);
      expect(COURTYARD_BAND[1]).toBeLessThan(portcullis.openFrom);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it('keeps the waiting spot at the gatehouse face shaded until after the portcullis closes', () => {
    for (const hour of ticks.filter((tick) => tick <= portcullis.openTo + 0.25)) {
      expect(sampleWorld(fixture, hour).isSafe(WAIT_SPOT), `hour ${hour}`).toBe(true);
    }
  });

  it('burns the waiting spot before the 12:00 limit', () => {
    expect(sampleWorld(fixture, 12).isSafe(WAIT_SPOT)).toBe(false);
  });

  it('keeps the gate hall shaded through the whole window', () => {
    for (const hour of ticks) {
      const sample = sampleWorld(fixture, hour);
      for (let x = 8.05; x <= 16; x += 0.5) expect(sample.isSafe({ x, y: 1 }), `x ${x}, hour ${hour}`).toBe(true);
    }
  });

  it(
    'lets the hall be crossed only while the portcullis is open',
    () => expectRouteBand(hallLeg, fineSweep(hallLeg), HALL_BAND),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'never completes from the start with a frozen clock',
    () => {
      const openGrid = Array.from({ length: 35 }, (_, index) => Number((8.9 + index * 0.05).toFixed(9)));
      const hours = [...new Set([...sweepHours(fixture, 0.25), ...openGrid])].sort((a, b) => a - b);
      expectNoStaticRoute(fixture, sweepStaticRoutes(fixture, { hours }), { hours: 'all' });
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'requires the portcullis to open (ablation)',
    () => {
      for (const hour of sweepHours(hallLegGateNeverOpen)) {
        expect(staticRoute(hallLegGateNeverOpen, sampleWorld(hallLegGateNeverOpen, hour)), `hour ${hour}`).toBeNull();
      }
      expect(staticRoute(gateAlwaysOpen, sampleWorld(gateAlwaysOpen, 6))).not.toBeNull();
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'pushes a creature caught in the bars back to the shaded courtyard side when time passes 10:30',
    () => {
      const result = replaySolution(fixture, { solution: [...toTheBars, { advanceTo: 10.6, expectPush: true }] });
      expectSinglePushToFace(result, portcullis.openTo);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'pushes the creature to the same side when time is rewound below 09:00',
    () => {
      const result = replaySolution(fixture, { solution: [...toTheBars, { rewindTo: 8.9, expectPush: true }] });
      expectSinglePushToFace(result, portcullis.openFrom);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it('keeps the push target clear on both sides of the bars', () => {
    for (const hour of [portcullis.openFrom - fixture.tickHours, portcullis.openTo]) {
      const { colliders } = sampleWorld(fixture, hour);
      for (const x of [6.35, 8.05]) {
        for (let y = 0.2; y <= 1.8 + 1e-9; y += 0.1) {
          for (const collider of colliders) {
            const gap = Math.hypot(
              Math.max(0, Math.abs(x - collider.x) - collider.w / 2),
              Math.max(0, Math.abs(y - collider.y) - collider.d / 2),
            );
            expect(gap, `(${x}, ${y.toFixed(1)}) at hour ${hour}`).toBeGreaterThanOrEqual(RADIUS - 1e-9);
          }
        }
      }
    }
  });
});
