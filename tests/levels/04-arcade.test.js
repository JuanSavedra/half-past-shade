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
  staticRoute,
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('arcade');
const HOUR_EPSILON = 1e-9;
// A finer grid than the harness default, so narrow shade slivers cannot hide between cells.
const CELL = 0.1;
const CLEARANCE = 1e-3;

// The solution has one advance and one rewind. The afternoon leg runs from the porch past the flower beds
// to the foot of the middle pier; the early leg runs from there under the tall arches to the north room.
const solution = fixture.level.solution;
const advanceIndex = solution.findIndex((step) => step.advanceTo !== undefined);
const rewindIndex = solution.findIndex((step) => step.rewindTo !== undefined);
const ADVANCE_TO = solution[advanceIndex].advanceTo;
const REWIND_TO = solution[rewindIndex].rewindTo;
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const LATE_LEG = [fixture.level.start, ...solution.slice(advanceIndex + 1, rewindIndex).map(toPoint)];
const WAIT_SPOT = LATE_LEG.at(-1);
const EARLY_LEG = [WAIT_SPOT, ...solution.slice(rewindIndex + 1).map(toPoint)];
// The same turning points, walked without touching the clock.
const ROUTE_STEPS = solution.filter((step) => step.walkTo !== undefined);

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

const ticks = windowTicks(fixture);
const ticksIn = (from, to) => ticks.filter((hour) => hour >= from - HOUR_EPSILON && hour <= to + HOUR_EPSILON);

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

/** @param {(index: number) => boolean} atExit @param {number[]} region @param {number} hour */
function expectNoExit(atExit, region, hour, label) {
  if (region.some(atExit)) throw new Error(`${label}: the exit is reachable at ${formatHour(hour)}`);
}

/** Replaces the solution's advanceTo and rewindTo targets. */
function shiftedSolution({ advanceTo = ADVANCE_TO, rewindTo = REWIND_TO }) {
  return solution.map((step) => {
    if (step.advanceTo !== undefined) return { advanceTo };
    if (step.rewindTo !== undefined) return { rewindTo };
    return step;
  });
}

describe('stage 04 arcade', () => {
  const sweep = () => sweepStaticRoutes(fixture, { hours: sweepHours(fixture, 0.05), cell: CELL });
  let results;
  const sweepResults = () => (results ??= sweep());

  it(
    'has no static route from the porch to the north room at 13:00',
    () => expectNoStaticRoute(fixture, sweepResults(), { hours: 'min' }),
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'has no static route from the porch to the north room at 17:00',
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
      // Walk anywhere at 13:00, then change the clock once while standing still, then walk anywhere.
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

  for (const [label, hour] of [
    ['13:00', null],
    ['14:00', 14],
    ['16:30', 16.5],
    ['17:00', 17],
  ]) {
    it(
      `dies when walking the route to the north room without touching the clock at ${label}`,
      () => {
        const steps = hour === null ? ROUTE_STEPS : [{ advanceTo: hour }, ...ROUTE_STEPS];
        const result = replaySolution(fixture, { solution: steps });
        expect(result.died).toBe(true);
        expect(result.completed).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );
  }

  it(
    'completes the solution with each advance and rewind target moved by 0.25 h',
    () => {
      const variants = [];
      for (const advanceTo of [ADVANCE_TO - 0.25, ADVANCE_TO, ADVANCE_TO + 0.25]) {
        for (const rewindTo of [REWIND_TO - 0.25, REWIND_TO, REWIND_TO + 0.25]) variants.push({ advanceTo, rewindTo });
      }
      for (const variant of variants) {
        const result = replaySolution(fixture, { solution: shiftedSolution(variant) });
        expect(result.failure, JSON.stringify(variant)).toBeNull();
        expect(result.completed, JSON.stringify(variant)).toBe(true);
      }
    },
    LEVEL_TEST_BUDGET_MS.replay * 3,
  );

  it(
    'keeps the shade at least 3 units wide along the route at the hours the creature walks it',
    () => {
      expect(firstGapInBand(LATE_LEG, ADVANCE_TO)).toBeNull();
      expect(firstGapInBand(EARLY_LEG, REWIND_TO)).toBeNull();
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'keeps 3 units of shade around the porch while advancing and around the wait spot while rewinding',
    () => {
      const porchGaps = ticksIn(fixture.window.min, ADVANCE_TO + 0.25)
        .map((hour) => firstGapInBand([fixture.level.start], hour))
        .filter(Boolean);
      expect(porchGaps).toEqual([]);
      const waitGaps = ticksIn(REWIND_TO - 0.25, ADVANCE_TO + 0.25)
        .map((hour) => firstGapInBand([WAIT_SPOT], hour))
        .filter(Boolean);
      expect(waitGaps).toEqual([]);
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );

  it(
    'opens a static afternoon route when the tall arches are walled up',
    () => {
      // Proves that the tall arches' light, not some other occluder, blocks the afternoon crossing.
      const level = structuredClone(fixture.level);
      for (const arch of level.structures.filter((structure) => structure.id.startsWith('tall-arch-'))) {
        if (arch.type !== 'arch') continue;
        level.structures.push({
          id: `${arch.id}-fill`,
          type: 'block',
          x: arch.x,
          y: arch.y,
          w: 1,
          d: arch.radius * 2,
          h: arch.spring + arch.radius,
        });
      }
      const walled = fixtureFromLevel(level);
      expect(staticRoute(walled, sampleWorld(walled, ADVANCE_TO), { cell: 0.25 })).not.toBeNull();
    },
    LEVEL_TEST_BUDGET_MS.sweep,
  );
});
