import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config.js';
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

const fixture = loadRegisteredLevel('tower-interior');
const HOUR_EPSILON = 1e-9;
const DUSK = 18;

// The solution has two clock changes: advance on the landing and cross the hall in the late-afternoon gap, then
// wait at the bay's doorway through sunset and moonrise and enter the bay while its shutters are closed.
const solution = fixture.level.solution;
const timeSteps = solution.flatMap((step, index) => (step.advanceTo === undefined ? [] : [index]));
const [HALL_CROSSING, BAY_CROSSING] = timeSteps.map((index) => solution[index].advanceTo);
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const HALL_LEG = [fixture.level.start, ...solution.slice(timeSteps[0] + 1, timeSteps[1]).map(toPoint)];
const REST = HALL_LEG.at(-1);
const BAY_LEG = [REST, ...solution.slice(timeSteps[1] + 1).map(toPoint)];
const WALKS = solution.filter((step) => step.walkTo !== undefined);
const TRAPDOOR = BAY_LEG.at(-1);

const shutters = fixture.level.mechanisms.filter((spec) => spec.type === 'shutter');
const CLOSE_FROM = Math.min(...shutters.map((spec) => spec.closeFrom));
const CLOSE_TO = Math.max(...shutters.map((spec) => spec.closeTo));

// In the south strip of the hall: lit by the sun through the south window at 14:00, and by the moon through the
// east window once it rises.
const SOUTH_WINDOW_BEAM = { x: 6.5, y: -2.7 };
const EAST_WINDOW_FLOOD = { x: 9, y: -2.7 };
// Interior floor: the hall (north and south strips with the junction) and the bay south of its doorway.
const HALL = { minX: -12, maxX: 12, minY: -9, maxY: -1 };
const BAY = { minX: -2, maxX: 2, minY: -1, maxY: 8 };

/** Fixture from a deep copy of the level JSON with some top-level keys replaced. */
const withLevel = (changes) => fixtureFromLevel({ ...structuredClone(fixture.level), ...changes });
const hallLeg = withLevel({ exit: { x: REST.x, y: REST.y, w: 0.6, d: 0.4 } });
const bayLeg = withLevel({ start: { ...REST } });
const bayLegWithoutShutters = withLevel({ start: { ...REST }, mechanisms: [] });
const withoutShutters = withLevel({ mechanisms: [] });

// Measured with sweepStaticRoutes every 2 minutes: the landing links to the bay's doorway 15:28-17:58 and the
// doorway links to the trapdoor 20:00-22:58.
const BAND_A = /** @type {[number, number]} */ ([15 + 28 / 60, 17 + 58 / 60]);
const BAND_B = /** @type {[number, number]} */ ([20, 22 + 58 / 60]);
const BAND_TOLERANCE = 0.1;

const ticks = windowTicks(fixture);
const ticksIn = (from, to) => ticks.filter((hour) => hour >= from - HOUR_EPSILON && hour <= to + HOUR_EPSILON);

/** The harness sweep hours, then every 2 minutes across the window. */
function sweepGrid() {
  const hours = new Set(sweepHours(fixture));
  for (let hour = fixture.window.min; hour <= fixture.window.max + HOUR_EPSILON; hour += 1 / 30) {
    hours.add(Math.round(hour * 1e6) / 1e6);
  }
  return [...hours].filter((hour) => hour <= fixture.window.max).sort((a, b) => a - b);
}
const HOURS = sweepGrid();

// Shade must be at least 3 units wide along the route: every point within this distance of it, measured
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

/** Same grid and open-cell rules as the harness static route (cell centers PLAYER.radius inside bounds). */
function createGrid(cell = 0.25) {
  const { bounds, exit, start } = fixture.world;
  const radius = PLAYER.radius;
  const originX = bounds.minX + radius;
  const originY = bounds.minY + radius;
  const columns = Math.floor((bounds.maxX - radius - originX) / cell + 1e-9) + 1;
  const rows = Math.floor((bounds.maxY - radius - originY) / cell + 1e-9) + 1;
  const centerOf = (index) => ({ x: originX + (index % columns) * cell, y: originY + Math.floor(index / columns) * cell });
  // Shutters never add colliders, so the free cells are the same at every hour.
  const colliders = sampleWorld(fixture, fixture.window.min).colliders;
  const free = new Int8Array(columns * rows);
  for (let index = 0; index < free.length; index++) {
    const point = centerOf(index);
    free[index] = colliders.every(
      (collider) =>
        Math.hypot(
          Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
          Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
        ) >=
        radius + 1e-3,
    )
      ? 1
      : 0;
  }
  const atExit = (index) => {
    const { x, y } = centerOf(index);
    return Math.abs(x - exit.x) <= exit.w / 2 && Math.abs(y - exit.y) <= exit.d / 2;
  };
  const startCell = Math.round((start.y - originY) / cell) * columns + Math.round((start.x - originX) / cell);

  /** Cells reachable from the seeds; with an hour, only through safe cells and safe midpoints. */
  const flood = (hour, seeds) => {
    const sample = hour === null ? null : sampleWorld(fixture, hour);
    const safe = (point) => sample === null || sample.isSafe(point);
    const seen = new Uint8Array(columns * rows);
    const queue = seeds.filter((index) => free[index] && safe(centerOf(index)) && !seen[index] && (seen[index] = 1));
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head];
      const center = centerOf(index);
      const column = index % columns;
      const row = Math.floor(index / columns);
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nc = column + dc;
        const nr = row + dr;
        if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
        const next = nr * columns + nc;
        if (seen[next] || !free[next] || !safe(centerOf(next))) continue;
        if (!safe({ x: center.x + (dc * cell) / 2, y: center.y + (dr * cell) / 2 })) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    return queue;
  };
  const safeAt = (hour) => {
    const sample = sampleWorld(fixture, hour);
    return (index) => sample.isSafe(centerOf(index));
  };
  return { flood, atExit, startCell, safeAt, centerOf };
}

/** Replaces the solution's two advanceTo targets. */
function shiftedSolution(hall, bay) {
  return solution.map((step, index) => {
    if (index === timeSteps[0]) return { advanceTo: hall };
    if (index === timeSteps[1]) return { advanceTo: bay };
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

describe('level tower-interior', () => {
  describe('window', () => {
    it('declares the 14:00-02:00 window as unwrapped hours with the default moon and starts at 14:00', () => {
      expect(fixture.window).toEqual({ min: 14, max: 26 });
      expect(fixture.world.sky.moon).not.toBeNull();
      expect(replaySolution(fixture, { solution: [{ wait: 1 }] }).hourTrace[0]).toBe(14);
    });

    it('clamps the clock at 02:00 without wrapping past midnight', () => {
      const result = replaySolution(fixture, { solution: [{ advanceTo: 26 }, { wait: 30 }] });
      expect(result.died).toBe(false);
      expect(result.completed).toBe(false);
      const trace = result.hourTrace;
      expect(trace.every((hour, index) => index === 0 || hour >= trace[index - 1])).toBe(true);
      expect(Math.max(...trace)).toBeCloseTo(26, 9);
      expect(trace.at(-1)).toBeCloseTo(26, 9);
    });
  });

  describe('shelter', () => {
    it('keeps the bay doorway rest point dark at every tick of the window', () => {
      const lit = ticks.filter((hour) => !sampleWorld(fixture, hour).isSafe(REST));
      expect(lit.map(formatHour)).toEqual([]);
    });

    it(
      'survives holding time from the hall crossing to 02:00 and back to 14:00 at the rest point',
      () => {
        const result = replaySolution(fixture, {
          solution: [...solution.slice(0, timeSteps[1]), { advanceTo: 26 }, { rewindTo: 14 }],
        });
        expect(result.died).toBe(false);
        expect(result.failure?.reason).toBe('not-completed');
        expect(Math.hypot(result.final.x - REST.x, result.final.y - REST.y)).toBeLessThan(0.01);
        expect(result.final.hour).toBeCloseTo(14, 9);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );

    it('never lets the creature leave the hall and the bay', () => {
      const grid = createGrid();
      const outside = grid
        .flood(null, [grid.startCell])
        .map(grid.centerOf)
        .filter(
          ({ x, y }) =>
            !(x >= HALL.minX && x <= HALL.maxX && y >= HALL.minY && y <= HALL.maxY) &&
            !(x >= BAY.minX && x <= BAY.maxX && y >= BAY.minY && y <= BAY.maxY),
        );
      expect(outside.slice(0, 5)).toEqual([]);
    });
  });

  describe('route bands', () => {
    it(
      'opens the hall crossing only in the late-afternoon gap',
      () => {
        expectRouteBand(hallLeg, sweepStaticRoutes(hallLeg, { hours: HOURS }), BAND_A, BAND_TOLERANCE);
        expect(BAND_A[0]).toBeGreaterThan(fixture.window.min);
        expect(BAND_A[1]).toBeLessThan(DUSK);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'opens the bay only while the bay shutters are closed',
      () => {
        expectRouteBand(bayLeg, sweepStaticRoutes(bayLeg, { hours: HOURS }), BAND_B, BAND_TOLERANCE);
        expect(BAND_B[0]).toBeGreaterThanOrEqual(CLOSE_FROM);
        expect(BAND_B[1]).toBeLessThan(CLOSE_TO);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it('keeps the two legs apart in time', () => {
      expect(BAND_A[1] + BAND_TOLERANCE).toBeLessThan(BAND_B[0] - BAND_TOLERANCE);
    });

    it(
      'never opens the hall crossing after moonrise, even on a 0.1-unit grid',
      () => {
        const results = sweepStaticRoutes(hallLeg, { hours: HOURS.filter((hour) => hour >= DUSK), cell: 0.1 });
        expectNoStaticRoute(hallLeg, results, { hours: 'all' });
      },
      LEVEL_TEST_BUDGET_MS.sweep * 2,
    );
  });

  describe('traps', () => {
    it('lights the south strip through the south window at 14:00 but not at the hall crossing', () => {
      expect(sampleWorld(fixture, 14).isSafe(SOUTH_WINDOW_BEAM)).toBe(false);
      expect(sampleWorld(fixture, HALL_CROSSING).isSafe(SOUTH_WINDOW_BEAM)).toBe(true);
    });

    it('floods the south strip through the east window after moonrise', () => {
      expect(sampleWorld(fixture, 17.5).isSafe(EAST_WINDOW_FLOOD)).toBe(true);
      expect(sampleWorld(fixture, 18.5).isSafe(EAST_WINDOW_FLOOD)).toBe(false);
    });

    it('lights the trapdoor through each open window and darkens it while the shutters are closed', () => {
      const lit = (hour) => !sampleWorld(fixture, hour).isSafe(TRAPDOOR);
      // Sun through the west window, moon through the east window, moon through the south window.
      expect([17.5, 19, 23.5].map(lit)).toEqual([true, true, true]);
      expect(lit(BAY_CROSSING)).toBe(false);
    });

    it('dies when walking the route at 14:00 without touching the clock', () => {
      expectDies(WALKS, 'at 14:00');
    });

    it('dies when entering the bay right after crossing the hall', () => {
      expectDies([...solution.slice(0, timeSteps[1]), ...solution.slice(timeSteps[1] + 1)], 'at the hall crossing');
    });

    it('dies when waiting in the south strip past moonrise', () => {
      const result = expectDies(
        [...solution.slice(0, timeSteps[0] + 3), { advanceTo: DUSK + 0.5 }],
        'waiting in the south strip',
      );
      const died = result.events.find((event) => event.type === 'died');
      expect(died.hour).toBeGreaterThanOrEqual(DUSK);
    });

    it('dies when entering the bay after the shutters open again', () => {
      expectDies(shiftedSolution(HALL_CROSSING, CLOSE_TO + 0.5), `at ${formatHour(CLOSE_TO + 0.5)}`);
    });
  });

  describe('shutter ablation', () => {
    it(
      'keeps the bay unreachable at every hour without the shutters',
      () => {
        const open = HOURS.filter((hour) => staticRoute(bayLegWithoutShutters, sampleWorld(bayLegWithoutShutters, hour)));
        expect(open.map(formatHour)).toEqual([]);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'finds no route of any kind without the shutters',
      () => expect(searchTimeExpanded(withoutShutters).found).toBe(false),
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('exploits', () => {
    it(
      'never completes from the start with a frozen clock',
      () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture, { hours: HOURS }), { hours: 'all' }),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'cannot be solved with at most one time change',
      () => {
        // Walk anywhere at 14:00, then change the clock once while standing still, then walk anywhere.
        const grid = createGrid();
        let alive = grid.flood(fixture.window.min, [grid.startCell]);
        expect(alive.some(grid.atExit)).toBe(false);
        for (let tick = 1; tick < ticks.length; tick++) {
          const hour = ticks[tick];
          alive = alive.filter(grid.safeAt(hour));
          if (tick % 2 === 0 || tick === ticks.length - 1) {
            if (grid.flood(hour, alive).some(grid.atExit)) throw new Error(`one time change to ${formatHour(hour)}`);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'finds a time-changing route, but none before the shutters close',
      () => {
        expect(searchTimeExpanded(fixture).found).toBe(true);
        expect(searchTimeExpanded(fixture, { hourMax: CLOSE_FROM - fixture.tickHours }).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('solution margins', () => {
    it(
      'completes the solution with each clock target moved by 0.25 h',
      () => {
        for (const hall of [HALL_CROSSING - 0.25, HALL_CROSSING, HALL_CROSSING + 0.25]) {
          for (const bay of [BAY_CROSSING - 0.25, BAY_CROSSING, BAY_CROSSING + 0.25]) {
            expectCompletes(shiftedSolution(hall, bay), `${formatHour(hall)} then ${formatHour(bay)}`);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 3,
    );

    it('keeps the shade at least 3 units wide along the route at each crossing hour moved by up to 0.25 h', () => {
      for (const shift of [-0.25, 0, 0.25]) {
        expect(firstGapAcross(HALL_LEG, HALL_CROSSING + shift)).toBeNull();
        expect(firstGapAcross(BAY_LEG, BAY_CROSSING + shift)).toBeNull();
      }
    });

    it('keeps 3 units of shade across the rest point while the creature waits there', () => {
      const across = [
        { x: REST.x, y: REST.y - 0.5 },
        { x: REST.x, y: REST.y + 0.5 },
      ];
      const gaps = ticksIn(HALL_CROSSING - 0.25, BAY_CROSSING + 0.25)
        .map((hour) => firstGapAcross(across, hour))
        .filter(Boolean);
      expect(gaps.slice(0, 3)).toEqual([]);
    });
  });
});
