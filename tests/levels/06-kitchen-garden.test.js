import { describe, expect, it } from 'vitest';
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
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = loadRegisteredLevel('kitchen-garden');
const HOUR_EPSILON = 1e-9;
const SAMPLE_MINUTES = 5;

// The solution has two clock changes: advance in the shed and cross on the dovecote shadows, then wait in the
// slot between the second dovecote and the mill past sunset and follow the windmill's moon shadow to the hatch.
const solution = fixture.level.solution;
const timeSteps = solution.flatMap((step, index) => (step.advanceTo === undefined ? [] : [index]));
const [CROSSING, NIGHT] = timeSteps.map((index) => solution[index].advanceTo);
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const CROSSING_LEG = [fixture.level.start, ...solution.slice(timeSteps[0] + 1, timeSteps[1]).map(toPoint)];
const SLOT = CROSSING_LEG.at(-1);
const NIGHT_LEG = [SLOT, ...solution.slice(timeSteps[1] + 1).map(toPoint)];
const WALKS = solution.filter((step) => step.walkTo !== undefined);

// Resting point under the mill roof, its interior between the walls, and the cellar hatch.
const MILL_REST = { x: 9.5, y: -1 };
const MILL_INTERIOR = { x: 9.5, y: -0.6, w: 3.2, d: 4 };
const HATCH = fixture.level.exit;
// West face of the second dovecote: lit by the setting sun, shaded by the rising moon.
const DOVECOTE_WEST = { x: -0.4, y: 0.4 };
// Just outside the tool shed door.
const SHED_DOOR = { x: -14.3, y: 7 };

// The spec's main route, kept as an accepted alternative: rewind in the slot and enter the mill by daylight.
const REWIND_TO = 16;
const REWIND_SOLUTION = [
  ...solution.slice(0, timeSteps[1]),
  { rewindTo: REWIND_TO },
  { walkTo: [6.2, -2.4] },
  { walkTo: [7.5, -3.5] },
  { walkTo: [9, -3.5] },
  { walkTo: [9, -1] },
  { advanceTo: NIGHT },
  { walkTo: [9, -3.3] },
  { walkTo: [5.9, -3.4] },
  ...solution.slice(-1),
];

/** Fixture from a deep copy of the level JSON with some top-level keys replaced. */
const withLevel = (changes) => fixtureFromLevel({ ...structuredClone(fixture.level), ...changes });
const withoutStructure = (id) =>
  withLevel({ structures: fixture.level.structures.filter((structure) => structure.id !== id) });
const rectAround = (point) => ({ ...point, w: 0.5, d: 0.5 });

const shedToSlot = withLevel({ exit: rectAround(SLOT) });
const slotToHatch = withLevel({ start: { ...SLOT } });
const millToHatch = withLevel({ start: { ...MILL_REST } });
const slotToMill = withLevel({ start: { ...SLOT }, exit: MILL_INTERIOR });

// Measured with sweepStaticRoutes every minute: the shed links to the slot 16:51-17:37, the slot and the mill
// rest point link to the hatch 19:22-20:36, and the slot links to the mill by daylight 15:21-16:36 (and again
// from 18:09 in the moon shadows). The hatch center itself is shaded only 19:38-20:27.
const SHED_TO_SLOT_BAND = /** @type {[number, number]} */ ([16 + 51 / 60, 17 + 37 / 60]);
const TO_HATCH_BAND = /** @type {[number, number]} */ ([19 + 22 / 60, 20 + 36 / 60]);
const SLOT_TO_MILL_DAY_BAND = /** @type {[number, number]} */ ([15 + 21 / 60, 16 + 36 / 60]);
const BAND_TOLERANCE = 10 / 60;

// Shade must be at least 3 units wide along the route: every point within this distance of it is in shade.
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

const ticks = [...windowTicks(fixture), fixture.window.max];

/** Clock ticks at which `point` is not in the expected state. */
const wrongTicks = (target, point, expected) =>
  ticks.filter((hour) => sampleWorld(target, hour).isSafe(point) !== expected).map(formatHour);

/** Five-minute samples between `from` and `to` (default: the window) joined with the harness sweep hours. */
function bandHours(target, from = target.window.min, to = target.window.max) {
  const hours = new Set(sweepHours(target).filter((hour) => hour >= from - HOUR_EPSILON && hour <= to + HOUR_EPSILON));
  const step = SAMPLE_MINUTES / 60;
  const samples = Math.round((to - from) / step);
  for (let k = 0; k <= samples; k++) hours.add(k === samples ? to : from + k * step);
  return [...hours].sort((a, b) => a - b);
}

/** Replaces the solution's two advanceTo targets. */
function shiftedSolution(crossing, night) {
  return solution.map((step, index) => {
    if (index === timeSteps[0]) return { advanceTo: crossing };
    if (index === timeSteps[1]) return { advanceTo: night };
    return step;
  });
}

function expectCompletes(steps, label) {
  const result = replaySolution(fixture, { solution: steps });
  expect(result.failure, label).toBeNull();
  expect(result.died, label).toBe(false);
  expect(result.completed, label).toBe(true);
}

function expectDies(steps, label) {
  const result = replaySolution(fixture, { solution: steps });
  expect(result.died, label).toBe(true);
  expect(result.completed, label).toBe(false);
}

describe('level kitchen-garden', () => {
  it('declares the 15:00-21:00 window with a present moon', () => {
    expect(fixture.window).toEqual({ min: 15, max: 21 });
    expect(fixture.level.moon).not.toBeNull();
    expect(typeof fixture.level.moon.phase).toBe('number');
  });

  describe('frozen clock', () => {
    it(
      'has no static route from the shed to the cellar hatch at any sampled hour',
      () => {
        const results = sweepStaticRoutes(fixture, { hours: bandHours(fixture) });
        expectNoStaticRoute(fixture, results, { hours: 'all' });
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it('dies when walking the route at 15:00 without touching the clock', () => {
      expectDies(WALKS, 'at 15:00');
    });

    it('dies when walking the whole route at the crossing hour without waiting for the moon', () => {
      expectDies([{ advanceTo: CROSSING }, ...WALKS], `at ${formatHour(CROSSING)}`);
    });
  });

  describe('shelters and the sunset crossing', () => {
    it('keeps the mill rest point safe at every tick of the window', () => {
      expect(wrongTicks(fixture, MILL_REST, true)).toEqual([]);
    });

    it('keeps the slot between the second dovecote and the mill safe at every tick of the window', () => {
      expect(wrongTicks(fixture, SLOT, true)).toEqual([]);
    });

    it('lights the west side of dovecote A2 at 17:59 and shades it at 18:01', () => {
      const beforeMoonrise = 17 + 59 / 60;
      const afterMoonrise = 18 + 1 / 60;
      expect(sampleWorld(fixture, beforeMoonrise).isSafe(DOVECOTE_WEST)).toBe(false);
      expect(sampleWorld(fixture, afterMoonrise).isSafe(DOVECOTE_WEST)).toBe(true);
      expect(sampleWorld(fixture, beforeMoonrise).isSafe(SLOT)).toBe(true);
      expect(sampleWorld(fixture, afterMoonrise).isSafe(SLOT)).toBe(true);
    });

    it('kills a creature that leaves the shed north side at 18:05', () => {
      const hour = 18 + 5 / 60;
      expect(sampleWorld(fixture, hour).isSafe(SHED_DOOR)).toBe(false);
      expectDies([{ advanceTo: hour }, ...CROSSING_LEG.slice(1, 3).map(({ x, y }) => ({ walkTo: [x, y] }))], 'at 18:05');
    });

    it('keeps the cellar hatch lit at 19:30 and at 21:00', () => {
      const center = { x: HATCH.x, y: HATCH.y };
      expect(sampleWorld(fixture, 19.5).isSafe(center)).toBe(false);
      expect(sampleWorld(fixture, 21).isSafe(center)).toBe(false);
    });
  });

  describe('route bands', () => {
    it(
      'links the shed to the slot only in the late afternoon',
      () => {
        const results = sweepStaticRoutes(shedToSlot, { hours: bandHours(shedToSlot, 15, 18) });
        expectRouteBand(shedToSlot, results, SHED_TO_SLOT_BAND, BAND_TOLERANCE);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'opens the slot-to-hatch and mill-to-hatch static bands only around 20:00',
      () => {
        for (const target of [slotToHatch, millToHatch]) {
          const results = sweepStaticRoutes(target, { hours: bandHours(target, 18, 21) });
          expectRouteBand(target, results, TO_HATCH_BAND, BAND_TOLERANCE);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'links the slot to the mill by daylight only around 16:00',
      () => {
        const results = sweepStaticRoutes(slotToMill, { hours: bandHours(slotToMill, 15, 18) });
        expectRouteBand(slotToMill, results, SLOT_TO_MILL_DAY_BAND, BAND_TOLERANCE);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });

  describe('solution margins', () => {
    it(
      'completes the solution with each clock target moved by 0.25 h',
      () => {
        for (const crossing of [CROSSING - 0.25, CROSSING, CROSSING + 0.25]) {
          for (const night of [NIGHT - 0.25, NIGHT, NIGHT + 0.25]) {
            expectCompletes(shiftedSolution(crossing, night), `${formatHour(crossing)} then ${formatHour(night)}`);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 3,
    );

    it(
      'keeps the shade at least 3 units wide along the route at the hours the creature walks it',
      () => {
        expect(firstGapInBand(CROSSING_LEG, CROSSING)).toBeNull();
        expect(firstGapInBand(NIGHT_LEG, NIGHT)).toBeNull();
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'replays the rewind alternative to completion with the rewind target moved by 0.25 h',
      () => {
        for (const rewindTo of [REWIND_TO - 0.25, REWIND_TO, REWIND_TO + 0.25]) {
          const steps = REWIND_SOLUTION.map((step) => (step.rewindTo === undefined ? step : { rewindTo }));
          expectCompletes(steps, `rewind to ${formatHour(rewindTo)}`);
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 2,
    );
  });

  describe('time-expanded search', () => {
    it(
      'finds a time-changing route in the full garden',
      () => expect(searchTimeExpanded(fixture).found).toBe(true),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'finds no route when the clock stays before 18:00',
      () => expect(searchTimeExpanded(fixture, { hourMax: 18 - fixture.tickHours }).found).toBe(false),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'finds no route to the mill or the hatch when the clock starts at 18:00 or later',
      () => {
        const result = searchTimeExpanded(fixture, { hourMin: 18, startHour: 18, goals: [HATCH, MILL_INTERIOR] });
        expect(result.found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'breaks every route when dovecote A1 is removed',
      () => expect(searchTimeExpanded(withoutStructure('dovecote-a1')).found).toBe(false),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'breaks every route when dovecote A2 is removed',
      () => expect(searchTimeExpanded(withoutStructure('dovecote-a2')).found).toBe(false),
      LEVEL_TEST_BUDGET_MS.sweep,
    );

    it(
      'breaks every route when the windmill rotor is removed',
      () => {
        const noRotor = withLevel({ mechanisms: [] });
        // The sails, not the mill house or its tower, shade the hatch on the intended night crossing.
        const center = { x: HATCH.x, y: HATCH.y };
        expect(sampleWorld(fixture, NIGHT).isSafe(center)).toBe(true);
        expect(sampleWorld(noRotor, NIGHT).isSafe(center)).toBe(false);
        expect(searchTimeExpanded(noRotor).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweep,
    );
  });
});
