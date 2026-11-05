import { describe, expect, it } from 'vitest';
import {
  LEVEL_TEST_BUDGET_MS,
  expectNoStaticRoute,
  expectRouteBand,
  fixtureFromLevel,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('covered-walk');
// PLAYER.radius: the time-expanded grid matches the harness static route grid.
const RADIUS = 0.7;
const CELL = 0.25;
const CLEARANCE = 1e-3;
const TICKS_PER_SAMPLE = 5;
const MIDDLE = { x: 2, y: -3.3 };
const WEST_GHOST = { x: -4, y: -3.3 };
const EAST_GHOST = { x: 8, y: -3.3 };
// Measured with sweepStaticRoutes: start to the middle of the walk opens at 10:01, the middle to the exit
// is open 08:31-09:29. The band constants are the intended edges; the tolerance absorbs a few minutes.
const WALK_TO_MIDDLE_BAND = /** @type {[number, number]} */ ([10 + 5 / 60, 11]);
const MIDDLE_TO_EXIT_BAND = /** @type {[number, number]} */ ([8 + 35 / 60, 9 + 25 / 60]);
const BAND_TOLERANCE = 1 / 6;

/** Fixture from a deep copy of the level JSON with one change applied. */
function variant(change) {
  const level = structuredClone(fixture.level);
  change(level);
  return fixtureFromLevel(level);
}

const withoutMechanism = (id) =>
  variant((level) => (level.mechanisms = level.mechanisms.filter((mechanism) => mechanism.id !== id)));

const walkToMiddle = variant((level) => (level.exit = { ...MIDDLE, w: 0.6, d: 0.6 }));
const middleToExit = variant((level) => (level.start = { ...MIDDLE }));
const withoutWestAwning = withoutMechanism('awning-west');
const withoutEastAwning = withoutMechanism('awning-east');
const withoutAwnings = variant((level) => (level.mechanisms = []));

const ticks = [...windowTicks(fixture), fixture.window.max];
const marketRoofs = fixture.level.structures.filter((structure) => structure.type === 'market-roof');

/** Hours in [from, to] at clock ticks. */
const ticksIn = (from, to) => ticks.filter((hour) => hour >= from - 1e-9 && hour <= to + 1e-9);

/** @param {object} target @param {{ x: number, y: number }} point @param {number[]} hours */
function unsafeHours(target, point, hours, expected) {
  return hours.filter((hour) => sampleWorld(target, hour).isSafe(point) !== expected);
}

/** Five-minute samples of the window joined with the harness sweep hours. */
function bandHours(target) {
  const { min, max } = target.window;
  const hours = new Set(sweepHours(target));
  const samples = Math.round((max - min) / (TICKS_PER_SAMPLE * target.tickHours));
  for (let k = 0; k <= samples; k++) hours.add(k === samples ? max : min + k * TICKS_PER_SAMPLE * target.tickHours);
  return [...hours].sort((a, b) => a - b);
}

/**
 * Breadth-first search over (cell, five-minute sample): walk between open neighbors with a safe midpoint, or
 * stand still while the clock moves one sample, if the cell center stays safe at every tick in between.
 * @param {object} target @param {{ forwardOnly: boolean }} options
 * @returns {boolean} True when some interleaving of walking and clock changes reaches the exit.
 */
function timeExpandedRoute(target, { forwardOnly }) {
  const { bounds, start, exit } = target.level;
  const { min, max } = target.window;
  const originX = bounds.minX + RADIUS;
  const originY = bounds.minY + RADIUS;
  const columns = Math.floor((bounds.maxX - RADIUS - originX) / CELL + 1e-9) + 1;
  const rows = Math.floor((bounds.maxY - RADIUS - originY) / CELL + 1e-9) + 1;
  const cells = columns * rows;
  const samples = Math.round((max - min) / (TICKS_PER_SAMPLE * target.tickHours));
  const tickHour = (tick) => (tick >= samples * TICKS_PER_SAMPLE ? max : min + tick * target.tickHours);
  const centerOf = (index) => ({ x: originX + (index % columns) * CELL, y: originY + Math.floor(index / columns) * CELL });

  /** @type {Map<object, Uint8Array>} */
  const freeMasks = new Map();
  const freeMask = (colliders) => {
    let mask = freeMasks.get(colliders);
    if (mask) return mask;
    mask = new Uint8Array(cells);
    for (let index = 0; index < cells; index++) {
      const { x, y } = centerOf(index);
      mask[index] = colliders.every(
        (c) =>
          Math.hypot(Math.max(0, Math.abs(x - c.x) - c.w / 2), Math.max(0, Math.abs(y - c.y) - c.d / 2)) >=
          RADIUS + CLEARANCE,
      )
        ? 1
        : 0;
    }
    freeMasks.set(colliders, mask);
    return mask;
  };

  const openMemo = new Int8Array(cells * (samples + 1)).fill(-1);
  const open = (index, k) => {
    const key = k * cells + index;
    if (openMemo[key] < 0) {
      const sample = sampleWorld(target, tickHour(k * TICKS_PER_SAMPLE));
      openMemo[key] = freeMask(sample.colliders)[index] && sample.isSafe(centerOf(index)) ? 1 : 0;
    }
    return openMemo[key] === 1;
  };
  /** Standing still from sample k to k + direction: safe at every tick in between, destination included. */
  const canWait = (index, k, direction) => {
    const next = k + direction;
    if (next < 0 || next > samples || !open(index, next)) return false;
    const center = centerOf(index);
    for (let step = 1; step < TICKS_PER_SAMPLE; step++) {
      if (!sampleWorld(target, tickHour(k * TICKS_PER_SAMPLE + direction * step)).isSafe(center)) return false;
    }
    return true;
  };
  const atExit = (index) => {
    const { x, y } = centerOf(index);
    return Math.abs(x - exit.x) <= exit.w / 2 && Math.abs(y - exit.y) <= exit.d / 2;
  };

  const clamp = (value, size) => Math.min(size - 1, Math.max(0, Math.round(value)));
  const first = clamp((start.y - originY) / CELL, rows) * columns + clamp((start.x - originX) / CELL, columns);
  if (!open(first, 0)) return false;
  const visited = new Uint8Array(cells * (samples + 1));
  visited[first] = 1;
  const queue = [first];
  const directions = forwardOnly ? [1] : [1, -1];
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    const k = Math.floor(state / cells);
    const index = state - k * cells;
    if (atExit(index)) return true;
    const push = (nextIndex, nextK) => {
      const key = nextK * cells + nextIndex;
      if (visited[key]) return;
      visited[key] = 1;
      queue.push(key);
    };
    for (const direction of directions) if (canWait(index, k, direction)) push(index, k + direction);
    const column = index % columns;
    const row = Math.floor(index / columns);
    const center = centerOf(index);
    const sample = sampleWorld(target, tickHour(k * TICKS_PER_SAMPLE));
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
      if (visited[k * cells + next] || !open(next, k)) continue;
      if (!sample.isSafe({ x: center.x + (dc * CELL) / 2, y: center.y + (dr * CELL) / 2 })) continue;
      push(next, k);
    }
  }
  return false;
}

describe('level covered-walk', () => {
  describe('window and sun', () => {
    it('declares the 06:00-11:00 window with no moon', () => {
      expect(fixture.window).toEqual({ min: 6, max: 11 });
      expect(fixture.level.moon).toBeNull();
    });

    it('keeps the market-roof shadow on the walk at the accumulated tick that lands on 10:00', () => {
      let accumulated = fixture.window.min;
      for (let tick = 0; tick < 240; tick++) accumulated += fixture.tickHours;
      // Separate fixtures, because the sample cache would merge two hours this close.
      for (const hour of [accumulated, 10]) {
        expect(sampleWorld(variant(() => {}), hour).isSafe(MIDDLE), String(hour)).toBe(true);
      }
    });
  });

  describe('under the roofs', () => {
    it(
      'being under a roof is not being in its shade',
      () => {
        for (const roof of marketRoofs) {
          const points = [];
          for (let x = roof.x - roof.w / 2 + RADIUS; x <= roof.x + roof.w / 2 - RADIUS + 1e-9; x += CELL) {
            points.push({ x, y: 0 });
          }
          for (const hour of ticks) {
            const sample = sampleWorld(fixture, hour);
            expect(points.some((point) => !sample.isSafe(point)), `${roof.id} at ${hour}`).toBe(true);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'never fully shades the centerline under the market roofs',
      () => {
        const points = [];
        for (let x = -11; x <= 16.5 + 1e-9; x += CELL) points.push({ x, y: 0 });
        for (const hour of ticks) {
          const sample = sampleWorld(fixture, hour);
          const lit = points.filter((point) => !sample.isSafe(point)).length / points.length;
          expect(lit, String(hour)).toBeGreaterThanOrEqual(0.5);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('awning ghosts', () => {
    it('lights the west awning ghost until the awning unrolls', () => {
      expect(unsafeHours(fixture, WEST_GHOST, ticksIn(8, 10.1), false)).toEqual([]);
      expect(unsafeHours(fixture, WEST_GHOST, ticksIn(10.25, 11), true)).toEqual([]);
    });

    it('shades the east awning ghost only while the east awning is out', () => {
      expect(unsafeHours(fixture, EAST_GHOST, ticksIn(8.6, 9.35), true)).toEqual([]);
      expect(unsafeHours(fixture, EAST_GHOST, ticksIn(9.5, 11), false)).toEqual([]);
    });

    it('keeps the mid-walk waypoint shaded from 08:30 to 11:00', () => {
      expect(unsafeHours(fixture, MIDDLE, ticksIn(8.5, 11), true)).toEqual([]);
    });
  });

  describe('route bands', () => {
    it(
      'opens the walk to the middle only after the west awning unrolls',
      () => {
        const results = sweepStaticRoutes(walkToMiddle, { hours: bandHours(walkToMiddle) });
        expectRouteBand(walkToMiddle, results, WALK_TO_MIDDLE_BAND, BAND_TOLERANCE);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'opens the walk from the middle to the exit only while the east awning is out',
      () => {
        const results = sweepStaticRoutes(middleToExit, { hours: bandHours(middleToExit) });
        expectRouteBand(middleToExit, results, MIDDLE_TO_EXIT_BAND, BAND_TOLERANCE);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('exploit sweep', () => {
    it(
      'never completes from the start with a frozen clock',
      () => {
        const results = sweepStaticRoutes(fixture, { hours: bandHours(fixture) });
        expectNoStaticRoute(fixture, results, { hours: 'all' });
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'finds a time-expanded route with both awnings (solver sanity)',
      () => expect(timeExpandedRoute(fixture, { forwardOnly: false })).toBe(true),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'has no route when the clock only moves forward',
      () => expect(timeExpandedRoute(fixture, { forwardOnly: true })).toBe(false),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'has no route when either awning stays retracted',
      () => {
        for (const [label, target] of [
          ['without the west awning', withoutWestAwning],
          ['without the east awning', withoutEastAwning],
          ['without awnings', withoutAwnings],
        ]) {
          expect(timeExpandedRoute(target, { forwardOnly: false }), label).toBe(false);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  it(
    'also completes when advancing to 11:00 and rewinding to about 08:40',
    () => {
      const result = replaySolution(fixture, {
        solution: [
          { advanceTo: 11 },
          { walkTo: [-12.8, -3.7] },
          { walkTo: [-10.5, -3.4] },
          { walkTo: [2, -3.3] },
          { rewindTo: 8.6667 },
          { walkTo: [9, -3] },
        ],
      });
      expect(result.failure).toBeNull();
      expect(result.died).toBe(false);
      expect(result.completed).toBe(true);
    },
    LEVEL_TEST_BUDGET_MS.replay,
  );
});
