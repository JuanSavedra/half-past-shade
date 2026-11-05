import { describe, expect, it } from 'vitest';
import { getLighting } from '../../src/time/lighting.js';
import {
  LEVEL_TEST_BUDGET_MS,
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
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = loadRegisteredLevel('battlements');
const HOUR_EPSILON = 1e-9;
const TICK = fixture.tickHours;
const DUSK = 18;
const BEFORE_DUSK = DUSK - TICK;

// The solution has two clock changes: advance in the north tower room and cross segment A on the sunset
// turret's shadow, then wait in the bastion through the 18:00 handover and cross segment B on the moonrise
// turret's shadow.
const solution = fixture.level.solution;
const timeSteps = solution.flatMap((step, index) => (step.advanceTo === undefined ? [] : [index]));
const [SUNSET_CROSSING, MOONRISE_CROSSING] = timeSteps.map((index) => solution[index].advanceTo);
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const LEG_A = [fixture.level.start, ...solution.slice(timeSteps[0] + 1, timeSteps[1]).map(toPoint)];
const WAIT_SPOT = LEG_A.at(-1);
const LEG_B = [WAIT_SPOT, ...solution.slice(timeSteps[1] + 1).map(toPoint)];
const WALKS = solution.filter((step) => step.walkTo !== undefined);

// On the wall walk next to the west gap: shaded by the sunset turret, lit by the first moonlight.
const TRAP = { x: -0.9, y: -3.5 };
// The wall walk cells beside the east gap, between the bastion and the south tower room.
const EAST_GAP = { minX: -0.9, maxX: 0.9, minY: 5.6, maxY: 7.6 };

/** Fixture from a deep copy of the level JSON with some top-level keys replaced. */
const withLevel = (changes) => fixtureFromLevel({ ...structuredClone(fixture.level), ...changes });
const withoutStructure = (id) =>
  withLevel({ structures: fixture.level.structures.filter((structure) => structure.id !== id) });
const BASTION_RECT = { ...WAIT_SPOT, w: 1.6, d: 2 };
const legA = (target = fixture) =>
  fixtureFromLevel({ ...structuredClone(target.level), exit: { ...BASTION_RECT } });
const legB = (target = fixture) => fixtureFromLevel({ ...structuredClone(target.level), start: { ...WAIT_SPOT } });
const noSunsetTurret = withoutStructure('sunset-turret');
const noMoonriseTurret = withoutStructure('moonrise-turret');

// Measured with sweepStaticRoutes every 2 minutes: the north tower room links to the bastion 16:42-17:44 and the
// bastion links to the south tower room 18:32-19:36.
const BAND_A = /** @type {[number, number]} */ ([16.7, 17 + 44 / 60]);
const BAND_B = /** @type {[number, number]} */ ([18 + 32 / 60, 19.6]);
const BAND_TOLERANCE = 0.1;

const ticks = windowTicks(fixture);
const ticksIn = (from, to) => ticks.filter((hour) => hour >= from - HOUR_EPSILON && hour <= to + HOUR_EPSILON);

/** The harness sweep hours, every tick around the handover, and 3-minute samples around both bands. */
function sweepGrid() {
  const hours = new Set([...sweepHours(fixture), ...ticksIn(DUSK - 0.1, DUSK + 0.1), fixture.window.max]);
  for (const [from, to] of [
    [16.4, 18],
    [18.2, 19.9],
  ]) {
    for (let hour = from; hour <= to + HOUR_EPSILON; hour += 0.05) hours.add(Math.round(hour * 1e6) / 1e6);
  }
  return [...hours].sort((a, b) => a - b);
}
const HOURS = sweepGrid();

// Shade must be at least 3 units wide across the route: every point within this distance of it, measured
// perpendicular to the direction of travel, is in shade.
const HALF_WIDTH = 1.5;

/** The first point within HALF_WIDTH of a polyline, across each segment, that is lit at `hour`, or null. */
function firstGapAcross(points, hour) {
  const sample = sampleWorld(fixture, hour);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = -(b.y - a.y) / length;
    const ny = (b.x - a.x) / length;
    const parts = Math.ceil(length / 0.1);
    for (let k = 0; k <= parts; k++) {
      const center = { x: a.x + ((b.x - a.x) * k) / parts, y: a.y + ((b.y - a.y) * k) / parts };
      for (let offset = -HALF_WIDTH; offset <= HALF_WIDTH + HOUR_EPSILON; offset += 0.1) {
        const point = { x: center.x + nx * offset, y: center.y + ny * offset };
        if (!sample.isSafe(point)) return { hour: formatHour(hour), segment: i, center, point };
      }
    }
  }
  return null;
}

/** Replaces the solution's two advanceTo targets. */
function shiftedSolution(sunset, moonrise) {
  return solution.map((step, index) => {
    if (index === timeSteps[0]) return { advanceTo: sunset };
    if (index === timeSteps[1]) return { advanceTo: moonrise };
    return step;
  });
}

function expectCompletes(steps, label) {
  const result = replaySolution(fixture, { solution: steps });
  expect(result.failure, label).toBeNull();
  expect(result.died, label).toBe(false);
  expect(result.completed, label).toBe(true);
  return result;
}

function expectDies(steps, label) {
  const result = replaySolution(fixture, { solution: steps });
  expect(result.died, label).toBe(true);
  expect(result.completed, label).toBe(false);
  return result;
}

describe('level battlements', () => {
  it('declares the 16:00-23:00 window with a present moon and starts at 16:00', () => {
    expect(fixture.window).toEqual({ min: 16, max: 23 });
    expect(fixture.level.moon).not.toBeNull();
    expect(fixture.level.mechanisms ?? []).toEqual([]);
    expect(replaySolution(fixture, { solution: [{ wait: 1 }] }).hourTrace[0]).toBe(16);
  });

  describe('sun to moon handover', () => {
    const lightIds = (hour) => getLighting(hour, fixture.world.sky).lights.map((light) => light.id);

    it('has the sun as the only light at 17:59 and the moon as the only light at 18:00', () => {
      expect(lightIds(BEFORE_DUSK)).toEqual(['sun']);
      expect(lightIds(DUSK)).toEqual(['moon']);
    });

    it('has exactly one directional light on every tick of the window', () => {
      const wrong = [...ticks, fixture.window.max].filter((hour) => {
        const { lights } = getLighting(hour, fixture.world.sky);
        return lights.length !== 1 || lights[0].kind !== (hour < DUSK ? 'sun' : 'moon');
      });
      expect(wrong.map(formatHour)).toEqual([]);
    });

    it('crosses 18:00 in a single tick during the solution replay', () => {
      const result = expectCompletes(solution, 'solution');
      const crossings = result.hourTrace.flatMap((hour, index) =>
        index > 0 && result.hourTrace[index - 1] < DUSK && hour >= DUSK ? [[result.hourTrace[index - 1], hour]] : [],
      );
      expect(crossings).toHaveLength(1);
      const [[before, after]] = crossings;
      expect(after).toBe(DUSK);
      expect(after - before).toBeCloseTo(TICK, 9);
    });
  });

  describe('shelter and traps', () => {
    it('keeps the bastion waiting spot safe from the A band to the B band, across the handover', () => {
      const sample = (hour) => sampleWorld(fixture, hour).isSafe(WAIT_SPOT);
      expect(sample(BEFORE_DUSK)).toBe(true);
      expect(sample(DUSK)).toBe(true);
      const lit = ticksIn(BAND_A[0], BAND_B[1] + 0.25).filter((hour) => !sample(hour));
      expect(lit.map(formatHour)).toEqual([]);
    });

    it('turns the west-gap walkway from shade at 17:00 to light at 18:00', () => {
      expect(sampleWorld(fixture, 17).isSafe(TRAP)).toBe(true);
      expect(sampleWorld(fixture, DUSK).isSafe(TRAP)).toBe(false);
    });

    it('never lets the sun shade the east gap on the wall walk', () => {
      const shaded = [];
      for (const hour of ticksIn(fixture.window.min, BEFORE_DUSK)) {
        const sample = sampleWorld(fixture, hour);
        for (let x = EAST_GAP.minX; x <= EAST_GAP.maxX + HOUR_EPSILON; x += 0.3) {
          for (let y = EAST_GAP.minY; y <= EAST_GAP.maxY + HOUR_EPSILON; y += 0.25) {
            if (sample.isSafe({ x, y })) shaded.push({ hour: formatHour(hour), x, y });
          }
        }
      }
      expect(shaded.slice(0, 5)).toEqual([]);
    });

    it(
      'never opens the A leg after moonrise',
      () => {
        const target = legA();
        const results = sweepStaticRoutes(target, { hours: HOURS.filter((hour) => hour >= DUSK) });
        expectNoStaticRoute(target, results, { hours: 'all' });
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('route bands', () => {
    it(
      'opens the A leg only in the late afternoon',
      () => {
        const target = legA();
        expectRouteBand(target, sweepStaticRoutes(target, { hours: HOURS }), BAND_A, BAND_TOLERANCE);
        expect(BAND_A[1]).toBeLessThan(DUSK);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'opens the B leg only after moonrise',
      () => {
        const target = legB();
        expectRouteBand(target, sweepStaticRoutes(target, { hours: HOURS }), BAND_B, BAND_TOLERANCE);
        expect(BAND_B[0]).toBeGreaterThanOrEqual(DUSK);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('exploits', () => {
    it(
      'never connects the start and the exit with a frozen clock',
      () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture, { hours: HOURS }), { hours: 'all' }),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it('dies when walking the route at 16:00 without touching the clock', () => {
      expectDies(WALKS, 'at 16:00');
    });

    it('dies when walking the whole route at the sunset crossing hour', () => {
      expectDies([{ advanceTo: SUNSET_CROSSING }, ...WALKS], formatHour(SUNSET_CROSSING));
    });

    it('kills a creature that holds time past 18:00 on the A leg', () => {
      const result = expectDies(
        [{ advanceTo: SUNSET_CROSSING }, { walkTo: [TRAP.x, TRAP.y] }, { advanceTo: DUSK + 0.2 }],
        'holding on the A leg',
      );
      const died = result.events.find((event) => event.type === 'died');
      expect(died.hour).toBeGreaterThanOrEqual(DUSK);
      expect(died.hour).toBeLessThanOrEqual(DUSK + 2 * TICK + HOUR_EPSILON);
    });

    it('kills a creature that leaves the bastion right after moonrise', () => {
      expectDies([...solution.slice(0, timeSteps[1]), { advanceTo: DUSK + 0.1 }, ...solution.slice(timeSteps[1] + 1)], 'at 18:06');
    });

    it(
      'finds a time-changing route on the full battlements',
      () => expect(searchTimeExpanded(fixture).found).toBe(true),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'finds no route when the clock stays before 18:00 or starts at 18:00',
      () => {
        expect(searchTimeExpanded(fixture, { hourMax: BEFORE_DUSK }).found).toBe(false);
        expect(searchTimeExpanded(fixture, { hourMin: DUSK, startHour: DUSK }).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'needs the sunset turret for the A leg (ablation)',
      () => {
        const target = legA(noSunsetTurret);
        expect(HOURS.filter((hour) => staticRoute(target, sampleWorld(target, hour))).map(formatHour)).toEqual([]);
        expect(searchTimeExpanded(noSunsetTurret).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'needs the moonrise turret for the B leg (ablation)',
      () => {
        const target = legB(noMoonriseTurret);
        expect(HOURS.filter((hour) => staticRoute(target, sampleWorld(target, hour))).map(formatHour)).toEqual([]);
        expect(searchTimeExpanded(noMoonriseTurret).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('solution margins', () => {
    it(
      'completes the solution with each clock target moved by 0.25 h',
      () => {
        for (const sunset of [SUNSET_CROSSING - 0.25, SUNSET_CROSSING, SUNSET_CROSSING + 0.25]) {
          for (const moonrise of [MOONRISE_CROSSING - 0.25, MOONRISE_CROSSING, MOONRISE_CROSSING + 0.25]) {
            expectCompletes(shiftedSolution(sunset, moonrise), `${formatHour(sunset)} then ${formatHour(moonrise)}`);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 3,
    );

    it('keeps the shade at least 3 units wide across the route at each crossing hour moved by up to 0.25 h', () => {
      for (const shift of [-0.25, 0, 0.25]) {
        expect(firstGapAcross(LEG_A, SUNSET_CROSSING + shift)).toBeNull();
        expect(firstGapAcross(LEG_B, MOONRISE_CROSSING + shift)).toBeNull();
      }
    });

    it('keeps 3 units of shade across the bastion while the creature waits there', () => {
      const across = [
        { x: WAIT_SPOT.x, y: WAIT_SPOT.y - 0.5 },
        { x: WAIT_SPOT.x, y: WAIT_SPOT.y + 0.5 },
      ];
      const gaps = ticksIn(SUNSET_CROSSING - 0.25, MOONRISE_CROSSING + 0.25)
        .map((hour) => firstGapAcross(across, hour))
        .filter(Boolean);
      expect(gaps.slice(0, 3)).toEqual([]);
    });
  });
});
