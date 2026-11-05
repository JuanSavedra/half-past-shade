import { describe, expect, it } from 'vitest';
import { LAMP, PLAYER } from '../../src/config.js';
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

const fixture = loadRegisteredLevel('lamplit-bridge');
const { level } = fixture;
const HOUR_EPSILON = 1e-9;
const TICK = fixture.tickHours;

// Lamp masks: bit i lights lamps[i].
const WEST = 1;
const EAST = 2;
const BOTH = WEST | EAST;
const DARK = 0;
const lampOf = (id) => level.lamps.find((lamp) => lamp.id === id);
const WEST_LAMP = lampOf('west-lamp');
const EAST_LAMP = lampOf('east-lamp');

// The solution: put out the east lamp at b, advance and cross the east gap on the east turret's moon shadow to a,
// rewind beside the west lamp, put it out, and cross the west gap on the west turret's moon shadow.
const solution = level.solution;
const indexOf = (predicate) => solution.findIndex(predicate);
const EAST_TOGGLE = indexOf((step) => step.interact === 'east-lamp');
const ADVANCE = indexOf((step) => step.advanceTo !== undefined);
const REWIND = indexOf((step) => step.rewindTo !== undefined);
const WEST_TOGGLE = indexOf((step) => step.interact === 'west-lamp');
const EAST_CROSSING = solution[ADVANCE].advanceTo;
const WEST_CROSSING = solution[REWIND].rewindTo;
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const POINT_B = toPoint(solution[EAST_TOGGLE - 1]); // beside the east pillar, in its wedge from the east lamp
const POINT_A = toPoint(solution[REWIND - 1]); // beside the west pillar, in its wedge from the west lamp
const LEG_TO_B = [level.start, POINT_B];
const LEG_B_TO_A = [POINT_B, ...solution.slice(ADVANCE + 1, REWIND).map(toPoint)];
const LEG_A_TO_EXIT = [POINT_A, ...solution.slice(WEST_TOGGLE + 1).map(toPoint)];
// Open ground south of every occluder: lit whenever the moon is up.
const MOON_PROBE = { x: 16.5, y: 12.5 };

// The two stretches as their own fixtures (same world, other start and exit). The grid points sit one cell east of
// the solution points, because the grid cell nearest each solution point touches its pillar.
const B_CELL = { x: 11.2, y: -1.05 };
const A_CELL = { x: -2.55, y: -1.05 };
const eastStretch = fixtureFromLevel({ ...structuredClone(level), start: B_CELL, exit: { ...A_CELL, w: 1, d: 1 } });
const westStretch = fixtureFromLevel({ ...structuredClone(level), start: A_CELL });

/** Fixture without one structure, for ablations. */
const withoutStructure = (id) =>
  fixtureFromLevel({ ...structuredClone(level), structures: level.structures.filter((s) => s.id !== id) });

// Measured with sweepStaticRoutes every 2 minutes: b links to a 01:20-02:36 with the east lamp out, and a links to
// the exit from the window start (20:30) to 21:44 with the west lamp out.
const EAST_BAND = /** @type {[number, number]} */ ([25 + 20 / 60, 26.6]);
const WEST_BAND = /** @type {[number, number]} */ ([20.5, 21 + 44 / 60]);
const BAND_TOLERANCE = 0.1;

const ticks = windowTicks(fixture);
const ticksIn = (from, to) => ticks.filter((hour) => hour >= from - HOUR_EPSILON && hour <= to + HOUR_EPSILON);

/** The harness sweep hours plus 2-minute samples across the whole window. */
function sweepGrid() {
  const hours = new Set(sweepHours(fixture));
  for (let hour = fixture.window.min; hour <= fixture.window.max + HOUR_EPSILON; hour += 1 / 30) {
    hours.add(Math.round(hour * 1e6) / 1e6);
  }
  return [...hours].sort((a, b) => a - b);
}
const HOURS = sweepGrid();

/** @param {{ x: number, y: number }} point @param {{ x: number, y: number, w: number, d: number }} collider */
const distanceToCollider = (point, collider) =>
  Math.hypot(
    Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
    Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
  );

// Shade must be at least 3 units wide across the route: every point the creature's center can occupy within this
// distance of it, measured perpendicular to the direction of travel, is in shade. Points the creature cannot stand
// on (inside or next to colliders, over the chasms) are skipped: the deck is 2.7 units wide for the center.
const HALF_WIDTH = 1.5;

/** The first standable point within HALF_WIDTH of a polyline that is lit at `hour` with `lampMask`, or null. */
function firstGapAcross(points, hour, lampMask) {
  const sample = sampleWorld(fixture, hour, lampMask);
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
        if (sample.colliders.some((collider) => distanceToCollider(point, collider) < PLAYER.radius)) continue;
        if (!sample.isSafe(point)) return { hour: formatHour(hour), lampMask, segment: i, center, point };
      }
    }
  }
  return null;
}

/** Replaces the solution's advance and rewind targets. */
function shiftedSolution(advance, rewind) {
  return solution.map((step, index) => {
    if (index === ADVANCE) return { advanceTo: advance };
    if (index === REWIND) return { rewindTo: rewind };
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

const toggles = (result) => result.events.filter((event) => event.type === 'lampToggled');
const lampActive = (result, id) => result.session.lamps.find((lamp) => lamp.id === id).active;

// The trap: press E at a right after arriving at 02:00, then rewind to the west crossing hour.
const TRAP_PREFIX = [...solution.slice(0, REWIND), { interact: 'west-lamp' }, { rewindTo: WEST_CROSSING }];

describe('level lamplit-bridge', () => {
  it('declares the 20:30-03:30 night window with the default moon and two lamps that start lit', () => {
    expect(fixture.window).toEqual({ min: 20.5, max: 27.5 });
    expect(level.moon).toBeUndefined();
    expect(level.mechanisms ?? []).toEqual([]);
    expect(fixture.lampIds).toEqual(['west-lamp', 'east-lamp']);
    expect(level.lamps.every((lamp) => lamp.initiallyOn)).toBe(true);
  });

  it('keeps the moon in the sky at every swept hour, so no hour is lightless', () => {
    const unlit = HOURS.filter((hour) => sampleWorld(fixture, hour, DARK).isSafe(MOON_PROBE));
    expect(unlit.map(formatHour)).toEqual([]);
  });

  it('places points a and b within interaction range of their own lamp posts only', () => {
    const reach = (point, lamp) => Math.hypot(point.x - lamp.x, point.y - lamp.y);
    expect(reach(POINT_A, WEST_LAMP)).toBeLessThanOrEqual(LAMP.interactRadius - 0.15);
    expect(reach(POINT_A, EAST_LAMP)).toBeGreaterThan(LAMP.interactRadius);
    expect(reach(POINT_B, EAST_LAMP)).toBeLessThanOrEqual(LAMP.interactRadius - 0.15);
    expect(reach(POINT_B, WEST_LAMP)).toBeGreaterThan(LAMP.interactRadius);
  });

  describe('shelter at the lamps', () => {
    it('keeps b safe from 20:30 to 02:00 with both lamps lit', () => {
      const lit = ticksIn(fixture.window.min, 26).filter((hour) => !sampleWorld(fixture, hour, BOTH).isSafe(POINT_B));
      expect(lit.map(formatHour)).toEqual([]);
    });

    it('keeps a safe from 20:30 to 02:00 with the west lamp lit, whatever the east lamp does', () => {
      for (const mask of [WEST, BOTH]) {
        const lit = ticksIn(fixture.window.min, 26).filter((hour) => !sampleWorld(fixture, hour, mask).isSafe(POINT_A));
        expect(lit.map(formatHour), `mask ${mask}`).toEqual([]);
      }
    });
  });

  it('confines the walkable area to the bridge deck and the two tower rooms', () => {
    // Collision-only flood fill from the start on the harness grid, ignoring light.
    const { bounds } = fixture.world;
    const radius = PLAYER.radius;
    const colliders = sampleWorld(fixture, fixture.window.min).colliders;
    const free = (x, y) => colliders.every((collider) => distanceToCollider({ x, y }, collider) >= radius + 1e-3);
    const cell = 0.25;
    const columns = Math.floor((bounds.maxX - bounds.minX - 2 * radius) / cell) + 1;
    const rows = Math.floor((bounds.maxY - bounds.minY - 2 * radius) / cell) + 1;
    const at = (column, row) => ({ x: bounds.minX + radius + column * cell, y: bounds.minY + radius + row * cell });
    const first = [Math.round((level.start.x - bounds.minX - radius) / cell), Math.round((level.start.y - bounds.minY - radius) / cell)];
    const seen = new Set([first.join()]);
    const queue = [first];
    const outside = [];
    while (queue.length > 0) {
      const [column, row] = queue.pop();
      const { x, y } = at(column, row);
      if (Math.abs(x) > 15.5 || y < -2 || y > 2.1) outside.push({ x, y });
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const next = [column + dc, row + dr];
        if (next[0] < 0 || next[1] < 0 || next[0] >= columns || next[1] >= rows || seen.has(next.join())) continue;
        const point = at(next[0], next[1]);
        if (!free(point.x, point.y)) continue;
        seen.add(next.join());
        queue.push(next);
      }
    }
    expect(seen.size).toBeGreaterThan(100);
    expect(outside.slice(0, 3)).toEqual([]);
  });

  describe('route bands', () => {
    it(
      'never opens the west stretch while the west lamp is lit, nor the east stretch while the east lamp is lit',
      () => {
        expectNoStaticRoute(westStretch, sweepStaticRoutes(westStretch, { hours: HOURS, lampMasks: [WEST, BOTH] }));
        expectNoStaticRoute(eastStretch, sweepStaticRoutes(eastStretch, { hours: HOURS, lampMasks: [EAST, BOTH] }));
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'opens the east stretch only around 01:20-02:36 with the east lamp out',
      () => {
        const results = sweepStaticRoutes(eastStretch, { hours: HOURS, lampMasks: [DARK, WEST] });
        for (const mask of [DARK, WEST]) expectRouteBand(eastStretch, results, EAST_BAND, BAND_TOLERANCE, mask);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'opens the west stretch only from 20:30 to about 21:44 with the west lamp out',
      () => {
        const results = sweepStaticRoutes(westStretch, { hours: HOURS, lampMasks: [DARK, EAST] });
        for (const mask of [DARK, EAST]) expectRouteBand(westStretch, results, WEST_BAND, BAND_TOLERANCE, mask);
        // The bands do not overlap: no single hour joins the two crossings.
        expect(WEST_BAND[1]).toBeLessThan(EAST_BAND[0]);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );
  });

  describe('exploits and ablations', () => {
    it(
      'finds no start-to-exit route with a frozen clock at any 2-minute sample in any lamp state',
      () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture, { hours: HOURS })),
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'cannot be solved by only moving time forward, even toggling any lamp in reach at any hour',
      () => {
        expect(searchTimeExpanded(fixture, { forwardOnly: true, toggleLamps: true }).found).toBe(false);
        // The same search does reach a, so the failure is the west crossing, not the search.
        const goals = [{ ...A_CELL, w: 0.5, d: 0.5 }];
        expect(searchTimeExpanded(fixture, { forwardOnly: true, toggleLamps: true, goals }).found).toBe(true);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'needs both lamps out: with rewinding, only the dark bridge has a route',
      () => {
        expect(searchTimeExpanded(fixture, { lampMask: DARK }).found).toBe(true);
        for (const mask of [WEST, EAST, BOTH]) {
          expect(searchTimeExpanded(fixture, { lampMask: mask }).found, `mask ${mask}`).toBe(false);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      "needs each turret's moon shadow, even with both lamps out and rewinding (ablation)",
      () => {
        for (const id of ['east-turret', 'west-turret']) {
          expect(searchTimeExpanded(withoutStructure(id), { lampMask: DARK }).found, id).toBe(false);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );
  });

  describe('solution and trap', () => {
    it('replays the intended solution with the east lamp out at 20:30 and the west lamp out at 21:00', () => {
      const result = expectCompletes(solution, 'solution');
      const [east, west, ...rest] = toggles(result);
      expect(rest).toEqual([]);
      expect([east.lampId, east.on, east.hour]).toEqual(['east-lamp', false, fixture.window.min]);
      expect([west.lampId, west.on]).toEqual(['west-lamp', false]);
      expect(Math.abs(west.hour - WEST_CROSSING)).toBeLessThanOrEqual(TICK + HOUR_EPSILON);
      expect(result.final.lampLog.map((entry) => entry.lampId)).toEqual(['east-lamp', 'west-lamp']);
      expect(result.final.lampLog[0].step).toBe(0);
    });

    it('relights the west lamp and discards its log entry when time is rewound past the toggle', () => {
      const result = replaySolution(fixture, { solution: TRAP_PREFIX });
      expect(result.failure?.reason).toBe('not-completed');
      const west = toggles(result).filter((event) => event.lampId === 'west-lamp');
      expect(west).toHaveLength(1);
      expect(Math.abs(west[0].hour - EAST_CROSSING)).toBeLessThanOrEqual(TICK + HOUR_EPSILON);
      expect(result.final.lampLog).toEqual([{ lampId: 'east-lamp', step: 0 }]);
      expect(lampActive(result, 'west-lamp')).toBe(true);
      expect(lampActive(result, 'east-lamp')).toBe(false);
    });

    it('kills the creature by the relit west lamp when it walks west after the trap rewind', () => {
      const result = replaySolution(fixture, { solution: [...TRAP_PREFIX, ...solution.slice(WEST_TOGGLE + 1)] });
      expect(result.failure?.reason).toBe('died');
      const { hour, position } = result.failure;
      expect(position.x).toBeGreaterThan(-6); // before the west gap
      expect(sampleWorld(fixture, hour, DARK).isSafe(position)).toBe(true);
      expect(sampleWorld(fixture, hour, WEST).isSafe(position)).toBe(false);
    });

    it('kills the creature by the east lamp when it walks west at 20:30 without touching anything', () => {
      const result = replaySolution(fixture, { solution: [{ walkTo: [11.05, 0.2] }, { walkTo: [-13.5, 0.2] }] });
      expect(result.failure?.reason).toBe('died');
      const { hour, position } = result.failure;
      expect(sampleWorld(fixture, hour, DARK).isSafe(position)).toBe(true);
      expect(sampleWorld(fixture, hour, EAST).isSafe(position)).toBe(false);
    });
  });

  describe('solution margins', () => {
    it(
      'completes the solution with each clock target moved by 0.25 h',
      () => {
        for (const advance of [EAST_CROSSING - 0.25, EAST_CROSSING, EAST_CROSSING + 0.25]) {
          for (const rewind of [WEST_CROSSING - 0.25, WEST_CROSSING, WEST_CROSSING + 0.25]) {
            expectCompletes(shiftedSolution(advance, rewind), `${formatHour(advance)} then ${formatHour(rewind)}`);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 3,
    );

    it('completes the solution when the east lamp is put out 0.25 h later', () => {
      const late = [
        ...solution.slice(0, EAST_TOGGLE),
        { advanceTo: fixture.window.min + 0.25 },
        ...solution.slice(EAST_TOGGLE),
      ];
      expectCompletes(late, 'east lamp out at 20:45');
    });

    it('keeps the shade at least 3 units wide across the route at each crossing hour moved by up to 0.25 h', () => {
      for (const shift of [0, 0.25]) expect(firstGapAcross(LEG_TO_B, fixture.window.min + shift, BOTH)).toBeNull();
      for (const shift of [-0.25, 0, 0.25]) {
        expect(firstGapAcross(LEG_B_TO_A, EAST_CROSSING + shift, WEST)).toBeNull();
        expect(firstGapAcross(LEG_A_TO_EXIT, WEST_CROSSING + shift, DARK)).toBeNull();
      }
    });
  });
});
