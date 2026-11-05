import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config.js';
import {
  LEVEL_TEST_BUDGET_MS,
  expectNoStaticRoute,
  fixtureFromLevel,
  formatHour,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRouteBands,
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('arcade');
// The corridor is about 1.2 units wide and the lit gaps are narrow, so the sweeps use a finer grid.
const CELL = 0.1;
const CLEARANCE = 1e-3;

/** Same grid, open-cell, and safe-midpoint rules as the harness static route, over a reachable region. */
function createGrid(target) {
  const { bounds, exit, start } = target.world;
  const radius = PLAYER.radius;
  const originX = bounds.minX + radius;
  const originY = bounds.minY + radius;
  const columns = Math.floor((bounds.maxX - radius - originX) / CELL + 1e-9) + 1;
  const rows = Math.floor((bounds.maxY - radius - originY) / CELL + 1e-9) + 1;
  const centerOf = (index) => ({ x: originX + (index % columns) * CELL, y: originY + Math.floor(index / columns) * CELL });
  const colliders = sampleWorld(target, target.window.min).colliders;
  const free = new Int8Array(columns * rows);
  for (let index = 0; index < free.length; index++) {
    const point = centerOf(index);
    free[index] = colliders.every(
      (collider) =>
        Math.hypot(
          Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
          Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
        ) >=
        radius + CLEARANCE,
    )
      ? 1
      : 0;
  }
  const atExit = (index) => {
    const { x, y } = centerOf(index);
    return Math.abs(x - exit.x) <= exit.w / 2 && Math.abs(y - exit.y) <= exit.d / 2;
  };
  const startCell =
    Math.round((start.y - originY) / CELL) * columns + Math.round((start.x - originX) / CELL);

  /** Cells reachable from the seeds at a fixed hour; seeds must already be open. */
  const flood = (hour, seeds) => {
    const sample = sampleWorld(target, hour);
    const safe = new Int8Array(columns * rows).fill(-1);
    const open = (index) => {
      if (!free[index]) return false;
      if (safe[index] < 0) safe[index] = sample.isSafe(centerOf(index)) ? 1 : 0;
      return safe[index] === 1;
    };
    const seen = new Uint8Array(columns * rows);
    const queue = seeds.filter((index) => open(index) && !seen[index] && (seen[index] = 1));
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
        if (seen[next] || !open(next)) continue;
        if (!sample.isSafe({ x: center.x + (dc * CELL) / 2, y: center.y + (dr * CELL) / 2 })) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    return queue;
  };

  const safeAt = (hour) => {
    const sample = sampleWorld(target, hour);
    return (index) => sample.isSafe(centerOf(index));
  };
  return { flood, atExit, startCell, safeAt };
}

const grid = createGrid(fixture);
const ticks = windowTicks(fixture);

/** @param {(index: number) => boolean} atExit @param {number[]} region @param {number} hour */
function expectNoExit(atExit, region, hour, label) {
  if (region.some(atExit)) throw new Error(`${label}: the exit is reachable at ${formatHour(hour)}`);
}

/** Replaces the solution's advanceTo and rewindTo targets. */
function shiftedSolution({ advanceTo, rewindTo }) {
  return fixture.level.solution.map((step) => {
    if (advanceTo !== undefined && step.advanceTo !== undefined) return { advanceTo };
    if (rewindTo !== undefined && step.rewindTo !== undefined) return { rewindTo };
    return step;
  });
}

describe('stage 04 arcade', () => {
  const sweep = () => sweepStaticRoutes(fixture, { hours: sweepHours(fixture, 0.05), cell: CELL });
  let results;
  const sweepResults = () => (results ??= sweep());

  it(
    'has no static route from start to exit at 07:00',
    () => expectNoStaticRoute(fixture, sweepResults(), { hours: 'min' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'has no static route from start to exit at 17:00',
    () => expectNoStaticRoute(fixture, sweepResults(), { hours: 'max' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'has no static route at any hour sampled every 0.05 h',
    () => expectNoStaticRoute(fixture, sweepResults(), { hours: 'all' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'cannot be solved with at most one time change',
    () => {
      // Walk anywhere at 07:00, then change the clock once while standing still, then walk anywhere.
      let alive = grid.flood(fixture.window.min, [grid.startCell]);
      expectNoExit(grid.atExit, alive, fixture.window.min, 'walking at the window start');
      for (let tick = 1; tick < ticks.length; tick++) {
        const hour = ticks[tick];
        alive = alive.filter(grid.safeAt(hour));
        if (tick % 3 === 0 || tick === ticks.length - 1) {
          expectNoExit(grid.atExit, grid.flood(hour, alive), hour, 'one time change');
        }
      }
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'cannot be solved by only advancing time',
    () => {
      // Every region reachable by walking and advancing in any interleaving, without ever rewinding.
      let region = grid.flood(fixture.window.min, [grid.startCell]);
      for (let tick = 1; tick < ticks.length; tick++) {
        const hour = ticks[tick];
        region = grid.flood(hour, region.filter(grid.safeAt(hour)));
        expectNoExit(grid.atExit, region, hour, 'advancing only');
        if (region.length === 0) break;
      }
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  for (const [label, solution] of [
    ['07:00', [{ walkTo: [14, -0.8] }]],
    ['12:00', [{ advanceTo: 12 }, { walkTo: [14, -0.8] }]],
    ['14:40', [{ advanceTo: 14 + 40 / 60 }, { walkTo: [14, -0.8] }]],
  ]) {
    it(
      `dies when walking straight to the exit at ${label}`,
      () => {
        const result = replaySolution(fixture, { solution });
        expect(result.died).toBe(true);
        expect(result.completed).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );
  }

  it(
    'completes the solution with advance and rewind targets moved by 0.1 h',
    () => {
      for (const variant of [
        { advanceTo: 14 + 29 / 60 },
        { advanceTo: 14 + 41 / 60 },
        { rewindTo: 12 - 6 / 60 },
        { rewindTo: 12 + 6 / 60 },
      ]) {
        const result = replaySolution(fixture, { solution: shiftedSolution(variant) });
        expect(result.failure, JSON.stringify(variant)).toBeNull();
        expect(result.completed, JSON.stringify(variant)).toBe(true);
      }
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );

  it(
    'finds a single-hour route when all four arches share one height',
    () => {
      const level = structuredClone(fixture.level);
      for (const structure of level.structures) {
        if (structure.type === 'arch') Object.assign(structure, { spring: 2.4, radius: 2.6, ring: 0.5 });
      }
      const ablated = fixtureFromLevel(level);
      const bands = staticRouteBands(sweepStaticRoutes(ablated, { hours: sweepHours(ablated, 0.05), cell: CELL }));
      expect(bands.length).toBeGreaterThan(0);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );
});
