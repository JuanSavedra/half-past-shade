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
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('sundial-court');
const HOUR_EPSILON = 1e-9;
// Same grid, open-cell, and safe-midpoint rules as the harness static route.
const CELL = 0.25;
const CLEARANCE = 1e-3;

// The solution has two clock changes: cross on the hand's shadow in the morning, wait in the tower nook,
// then cross on it again in the afternoon.
const solution = fixture.level.solution;
const timeSteps = solution.flatMap((step, index) => (step.advanceTo === undefined ? [] : [index]));
const [MORNING, AFTERNOON] = timeSteps.map((index) => solution[index].advanceTo);
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const MORNING_LEG = [fixture.level.start, ...solution.slice(timeSteps[0] + 1, timeSteps[1]).map(toPoint)];
const NOOK = MORNING_LEG.at(-1);
const AFTERNOON_LEG = [NOOK, ...solution.slice(timeSteps[1] + 1).map(toPoint)];
const NOOK_RECT = { ...NOOK, w: 0.6, d: 0.6 };

/** Fixture from a deep copy of a fixture's level JSON with some top-level keys replaced. */
const withLevel = (base, changes) => fixtureFromLevel({ ...structuredClone(base.level), ...changes });

const noHand = withLevel(fixture, { mechanisms: [] });
const startToNook = (base) => withLevel(base, { exit: NOOK_RECT });
const nookToExit = (base) => withLevel(base, { start: { ...NOOK } });

// Measured with sweepStaticRoutes every 0.25 h: the start alcove links to the nook 07:30-08:45 and the nook
// links to the exit alcove 15:15-16:30 (07:30-08:49 and 15:11-16:30 at 1/16 h samples).
const START_TO_NOOK_BAND = /** @type {[number, number]} */ ([7.5, 8 + 40 / 60]);
const NOOK_TO_EXIT_BAND = /** @type {[number, number]} */ ([15 + 20 / 60, 16.5]);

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

const DISK = [{ x: 0, y: 0 }];
for (const radius of [0.5, 1, HALF_WIDTH]) {
  for (let k = 0; k < 24; k++) {
    DISK.push({ x: radius * Math.cos((k * Math.PI) / 12), y: radius * Math.sin((k * Math.PI) / 12) });
  }
}

/** Clearance between a point and a collider rectangle. */
const distanceToCollider = (point, collider) =>
  Math.hypot(
    Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
    Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
  );

/**
 * Open cells of the harness grid at a set of sampled hours, plus a flood that only walks at one sampled hour.
 * Colliders never change in this stage: the hand only occludes.
 */
function createGrid(target, hours) {
  const { bounds, exit, start } = target.world;
  const radius = PLAYER.radius;
  const originX = bounds.minX + radius;
  const originY = bounds.minY + radius;
  const columns = Math.floor((bounds.maxX - radius - originX) / CELL + HOUR_EPSILON) + 1;
  const rows = Math.floor((bounds.maxY - radius - originY) / CELL + HOUR_EPSILON) + 1;
  const cells = columns * rows;
  const centerOf = (index) => ({ x: originX + (index % columns) * CELL, y: originY + Math.floor(index / columns) * CELL });
  const colliders = sampleWorld(target, target.window.min).colliders;
  const free = new Uint8Array(cells);
  for (let index = 0; index < cells; index++) {
    const point = centerOf(index);
    free[index] = colliders.every((collider) => distanceToCollider(point, collider) >= radius + CLEARANCE) ? 1 : 0;
  }
  const open = hours.map((hour) => {
    const sample = sampleWorld(target, hour);
    const mask = new Uint8Array(cells);
    for (let index = 0; index < cells; index++) mask[index] = free[index] && sample.isSafe(centerOf(index)) ? 1 : 0;
    return mask;
  });
  /** Adds to `region` every cell reachable by walking at hours[k]; returns true when it grew. */
  const flood = (k, region) => {
    const sample = sampleWorld(target, hours[k]);
    const queue = [];
    for (let index = 0; index < cells; index++) if (region[index]) queue.push(index);
    const before = queue.length;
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
        if (region[next] || !open[k][next]) continue;
        if (!sample.isSafe({ x: center.x + (dc * CELL) / 2, y: center.y + (dr * CELL) / 2 })) continue;
        region[next] = 1;
        queue.push(next);
      }
    }
    return queue.length > before;
  };
  const atExit = (index) => {
    const { x, y } = centerOf(index);
    return Math.abs(x - exit.x) <= exit.w / 2 && Math.abs(y - exit.y) <= exit.d / 2;
  };
  const clamp = (value, size) => Math.min(size - 1, Math.max(0, Math.round(value)));
  const startCell = clamp((start.y - originY) / CELL, rows) * columns + clamp((start.x - originX) / CELL, columns);
  return { cells, open, flood, atExit, startCell };
}

/**
 * Time-expanded reachability over sampled hours, in both clock directions: walk at any sampled hour, or stand
 * still while the clock moves to an adjacent sample when the cell is open at both. The time change only checks
 * the two samples, so it over-approximates waiting; that makes a negative result conservative.
 * @returns {boolean} True when some interleaving of walking and clock changes reaches the exit.
 */
function timeExpandedSearch(target, hours) {
  const grid = createGrid(target, hours);
  const regions = hours.map(() => new Uint8Array(grid.cells));
  if (!grid.open[0][grid.startCell]) return false;
  regions[0][grid.startCell] = 1;
  grid.flood(0, regions[0]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const direction of [1, -1]) {
      const order = hours.map((_, k) => (direction === 1 ? k : hours.length - 1 - k));
      for (const k of order) {
        const next = k + direction;
        if (next < 0 || next >= hours.length) continue;
        let seeded = false;
        for (let index = 0; index < grid.cells; index++) {
          if (regions[k][index] && !regions[next][index] && grid.open[next][index]) {
            regions[next][index] = 1;
            seeded = true;
          }
        }
        if (seeded) {
          grid.flood(next, regions[next]);
          changed = true;
        }
      }
    }
  }
  return regions.some((region) => region.some((cell, index) => cell === 1 && grid.atExit(index)));
}

/** Replaces the solution's two advanceTo targets. */
function shiftedSolution({ morning = MORNING, afternoon = AFTERNOON }) {
  return solution.map((step, index) => {
    if (index === timeSteps[0]) return { advanceTo: morning };
    if (index === timeSteps[1]) return { advanceTo: afternoon };
    return step;
  });
}

const quarterHours = sweepHours(fixture, 0.25);

describe('stage 08 sundial court', () => {
  it('declares the 07:30-16:30 window', () => {
    expect(fixture.window).toEqual({ min: 7.5, max: 16.5 });
  });

  it(
    'has no static route from the west alcove to the east alcove at any hour sampled every 0.05 h',
    () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture, { hours: sweepHours(fixture, 0.05) }), { hours: 'all' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'links the start alcove to the tower nook only in the morning',
    () => {
      const target = startToNook(fixture);
      expectRouteBand(target, sweepStaticRoutes(target, { hours: quarterHours }), START_TO_NOOK_BAND);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'links the tower nook to the exit alcove only in the late afternoon',
    () => {
      const target = nookToExit(fixture);
      expectRouteBand(target, sweepStaticRoutes(target, { hours: quarterHours }), NOOK_TO_EXIT_BAND);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'never links start to nook or nook to exit without the hour hand',
    () => {
      for (const target of [startToNook(noHand), nookToExit(noHand)]) {
        expect(sweepStaticRoutes(target, { hours: quarterHours }).filter((result) => result.route)).toEqual([]);
      }
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'is unsolvable by a time-expanded search without the hour hand',
    () => expect(timeExpandedSearch(noHand, quarterHours)).toBe(false),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'is solvable by the same time-expanded search with the hour hand',
    () => expect(timeExpandedSearch(fixture, quarterHours)).toBe(true),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it('keeps the ground under the hand lit at 08:00', () => {
    // Six units out along the hand, which points at 150 degrees at 08:00; its shadow lies about 5 units away.
    const underHand = { x: -6 * Math.cos(Math.PI / 6), y: -2 + 6 * Math.sin(Math.PI / 6) };
    expect(sampleWorld(fixture, 8).isSafe(underHand)).toBe(false);
  });

  it('shades the middle of the morning bridge only with the hand shadow at 08:00', () => {
    const [a, b] = MORNING_LEG.slice(1, 3);
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    expect(sampleWorld(fixture, 8).isSafe(middle)).toBe(true);
    expect(sampleWorld(noHand, 8).isSafe(middle)).toBe(false);
  });

  it('keeps the nook rest point clear of colliders', () => {
    for (const collider of sampleWorld(fixture, MORNING).colliders) {
      expect(distanceToCollider(NOOK, collider)).toBeGreaterThanOrEqual(PLAYER.radius);
    }
  });

  it(
    'keeps 3 units of shade around the nook rest point at every tick of the wait',
    () => {
      const ticks = [...windowTicks(fixture), fixture.window.max].filter(
        (hour) => hour >= MORNING - 0.25 - HOUR_EPSILON && hour <= AFTERNOON + 0.25 + HOUR_EPSILON,
      );
      const gaps = ticks.filter((hour) => {
        const sample = sampleWorld(fixture, hour);
        return DISK.some((offset) => !sample.isSafe({ x: NOOK.x + offset.x, y: NOOK.y + offset.y }));
      });
      expect(gaps.map(formatHour)).toEqual([]);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'keeps the shade at least 3 units wide across both crossings at the hours the creature walks them',
    () => {
      expect(firstGapAcross(MORNING_LEG, MORNING)).toBeNull();
      expect(firstGapAcross(AFTERNOON_LEG, AFTERNOON)).toBeNull();
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'completes the solution with each advance target moved by 0.25 h',
    () => {
      for (const morning of [MORNING - 0.25, MORNING, MORNING + 0.25]) {
        for (const afternoon of [AFTERNOON - 0.25, AFTERNOON, AFTERNOON + 0.25]) {
          const result = replaySolution(fixture, { solution: shiftedSolution({ morning, afternoon }) });
          expect(result.failure, JSON.stringify({ morning, afternoon })).toBeNull();
          expect(result.completed, JSON.stringify({ morning, afternoon })).toBe(true);
        }
      }
    },
    LEVEL_TEST_BUDGET_MS.replay * 3,
  );

  it(
    'crumbles when walking both crossings without waiting for the afternoon',
    () => {
      const steps = solution.filter((_, index) => index !== timeSteps[1]);
      const result = replaySolution(fixture, { solution: steps });
      expect(result.died).toBe(true);
      expect(result.completed).toBe(false);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'crumbles when waiting on the morning bridge instead of in the nook',
    () => {
      const bridge = MORNING_LEG[2];
      const result = replaySolution(fixture, {
        solution: [{ advanceTo: MORNING }, ...MORNING_LEG.slice(1, 3).map(({ x, y }) => ({ walkTo: [x, y] })), { advanceTo: 10 }],
      });
      expect(result.died).toBe(true);
      expect(result.failure?.position.x).toBeCloseTo(bridge.x, 1);
      expect(result.failure?.hour).toBeLessThan(10);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'crumbles when leaving the nook at noon',
    () => {
      const result = replaySolution(fixture, { solution: shiftedSolution({ afternoon: 12 }) });
      expect(result.died).toBe(true);
      expect(Math.abs(/** @type {number} */ (result.failure?.hour) - 12)).toBeLessThanOrEqual(2 * fixture.tickHours);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );
});
