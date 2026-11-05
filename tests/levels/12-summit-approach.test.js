import { describe, expect, it } from 'vitest';
import { GATE, LAMP, PLAYER } from '../../src/config.js';
import {
  LEVEL_TEST_BUDGET_MS,
  expectNoStaticRoute,
  fixtureFromLevel,
  formatHour,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
  staticRouteBands,
  sweepHours,
  sweepStaticRoutes,
  windowTicks,
} from '../helpers/level-harness.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = loadRegisteredLevel('summit-approach');
const { level } = fixture;
const HOUR_EPSILON = 1e-9;
const TICK = fixture.tickHours;
const [portcullis] = level.mechanisms;
const [LAMP_DEF] = level.lamps;

// Lamp masks: bit 0 lights the courtyard lamp.
const LAMP_OFF = 0;
const LAMP_ON = 1;

// The solution: advance to the toggle hour, put the lamp out from behind its pier (T), walk the screen's moon shadow
// to the gate tower (W), advance until the portcullis is up, cross to the niche (N), advance past sunrise, and run
// along the bastion and keep shadows to the summit stair.
const solution = level.solution;
const indexOf = (predicate) => solution.findIndex(predicate);
const TOGGLE = indexOf((step) => step.interact === 'court-lamp');
const advances = solution.flatMap((step, index) => (step.advanceTo === undefined ? [] : [index]));
const [TOGGLE_ADVANCE, GATE_ADVANCE, SUNRISE_ADVANCE] = advances;
const TOGGLE_HOUR = solution[TOGGLE_ADVANCE].advanceTo;
const GATE_HOUR = solution[GATE_ADVANCE].advanceTo;
const SUNRISE_HOUR = solution[SUNRISE_ADVANCE].advanceTo;
const toPoint = ({ walkTo: [x, y] }) => ({ x, y });
const walks = (from, to) => solution.slice(from, to).filter((step) => step.walkTo).map(toPoint);
const START = level.start;
const T = toPoint(solution[TOGGLE - 1]);
const W = toPoint(solution[GATE_ADVANCE - 1]);
const N = toPoint(solution[SUNRISE_ADVANCE - 1]);
const LEG_TO_T = [START, T];
const LEG_T_TO_W = [T, ...walks(TOGGLE + 1, GATE_ADVANCE)];
const LEG_W_TO_N = [W, ...walks(GATE_ADVANCE + 1, SUNRISE_ADVANCE)];
const LEG_N_TO_EXIT = [N, ...walks(SUNRISE_ADVANCE + 1)];
const GATE_WEST_MOUTH = { x: -1.6, y: 1.3 };
const PATH_POINT = { x: -4, y: 1.5 };
// Destination of a push to -x: west face of the bars minus the creature radius and the push clearance.
const PUSH_TARGET_X = portcullis.x - portcullis.w / 2 - PLAYER.radius - GATE.pushClearance;

/** Fixture from a deep copy of the level JSON with one change applied. */
function variant(change) {
  const copy = structuredClone(level);
  change(copy);
  return fixtureFromLevel(copy);
}
const withoutStructure = (id) => variant((copy) => (copy.structures = copy.structures.filter((s) => s.id !== id)));

// The four legs as their own fixtures (same world, other start and exit). T's grid cell sits one cell east and north
// of the solution point, because the cell nearest T touches the pier.
const T_CELL = { x: -7.8, y: 3.45 };
const startToT = variant((copy) => (copy.exit = { ...T_CELL, w: 0.6, d: 0.6 }));
const tToW = variant((copy) => {
  copy.start = { ...T_CELL };
  copy.exit = { ...W, w: 0.6, d: 0.6 };
});
const wToN = variant((copy) => {
  copy.start = { ...W };
  copy.exit = { ...N, w: 1, d: 1 };
});
const nToExit = variant((copy) => (copy.start = { ...N }));

// Measured with sweepStaticRoutes every 2 minutes (same bands with the lamp on or off unless noted):
// - lodge to T: 00:00-03:04 and again from sunrise (06:00-06:30);
// - T to W: 00:00-02:48 and 06:00-06:30 with the lamp out, never with the lamp lit;
// - W to N: 03:36-04:40, from the portcullis opening until the setting moon reaches the gate tower's west mouth;
// - N to the exit: 06:00-06:30 only.
const SUNRISE = 6;
const BANDS = {
  lodgeToT: [
    [0, 3 + 4 / 60],
    [SUNRISE, 6.5],
  ],
  tToWLampOff: [
    [0, 2.8],
    [SUNRISE, 6.5],
  ],
  wToN: [[portcullis.openFrom, 4 + 40 / 60]],
  nToExit: [[SUNRISE, 6.5]],
};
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

/** @param {Array<[number, number]>} found @param {Array<[number, number]>} expected @param {string} label */
function expectBands(found, expected, label) {
  const text = (bands) => bands.map(([from, to]) => `${formatHour(from)}-${formatHour(to)}`).join(', ') || 'none';
  expect(found.length, `${label}: found ${text(found)}`).toBe(expected.length);
  found.forEach(([from, to], index) => {
    expect(Math.abs(from - expected[index][0]), `${label} start: found ${text(found)}`).toBeLessThanOrEqual(
      BAND_TOLERANCE,
    );
    expect(Math.abs(to - expected[index][1]), `${label} end: found ${text(found)}`).toBeLessThanOrEqual(BAND_TOLERANCE);
  });
}

/** @param {{ x: number, y: number }} point @param {{ x: number, y: number, w: number, d: number }} collider */
const distanceToCollider = (point, collider) =>
  Math.hypot(
    Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
    Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
  );

/** Whether the creature's center can stand at `point` in `sample`: inside bounds and clear of every collider. */
function standable(point, sample) {
  const { bounds } = fixture.world;
  const r = PLAYER.radius;
  if (point.x < bounds.minX + r || point.x > bounds.maxX - r || point.y < bounds.minY + r || point.y > bounds.maxY - r) {
    return false;
  }
  return sample.colliders.every((collider) => distanceToCollider(point, collider) >= r);
}

// Shade must be at least 3 units wide along the route: every standable point within this distance of it, measured
// perpendicular to the direction of travel, is in shade. Inside the gate tower the passage itself is narrower.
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
        if (!standable(point, sample)) continue;
        if (!sample.isSafe(point)) return { hour: formatHour(hour), lampMask, segment: i, center, point };
      }
    }
  }
  return null;
}

/** Hours (window ticks) at which some standable point within interaction reach of the lamp post is safe while lit. */
function litToggleTicks(target) {
  const reach = LAMP.interactRadius;
  return windowTicks(target).filter((hour) => {
    const sample = sampleWorld(target, hour, LAMP_ON);
    for (let dx = -reach; dx <= reach + HOUR_EPSILON; dx += 0.1) {
      for (let dy = -reach; dy <= reach + HOUR_EPSILON; dy += 0.1) {
        if (Math.hypot(dx, dy) > reach) continue;
        const point = { x: LAMP_DEF.x + dx, y: LAMP_DEF.y + dy };
        if (standable(point, sample) && sample.isSafe(point)) return true;
      }
    }
    return false;
  });
}

/** Replaces the solution's three clock targets. */
function shiftedSolution(toggle, gate, sunrise) {
  return solution.map((step, index) => {
    if (index === TOGGLE_ADVANCE) return { advanceTo: toggle };
    if (index === GATE_ADVANCE) return { advanceTo: gate };
    if (index === SUNRISE_ADVANCE) return { advanceTo: sunrise };
    return step;
  });
}

function expectCompletes(steps, label, target = fixture) {
  const result = replaySolution(target, { solution: steps });
  expect(result.failure, label).toBeNull();
  expect(result.died, label).toBe(false);
  expect(result.completed, label).toBe(true);
  return result;
}

const toggles = (result) => result.events.filter((event) => event.type === 'lampToggled');
const deaths = (result) => result.events.filter((event) => event.type === 'died');
const pushes = (result) => result.events.filter((event) => event.type === 'pushed');

// The solution up to W, then the gate advance, then into the bars.
const TO_THE_BARS = [...solution.slice(0, GATE_ADVANCE + 1), { walkTo: [portcullis.x, W.y] }];

describe('level summit-approach', () => {
  describe('window', () => {
    it('declares the 00:00-06:30 window and starts at 00:00 with the default moon, one lit lamp, and one gate', () => {
      expect(fixture.window).toEqual({ min: 0, max: 6.5 });
      expect(replaySolution(fixture, { solution: [{ wait: 1 }] }).hourTrace[0]).toBe(0);
      expect(level.moon).toBeUndefined();
      expect(fixture.lampIds).toEqual(['court-lamp']);
      expect(LAMP_DEF.initiallyOn).toBe(true);
      expect([portcullis.type, portcullis.openFrom, portcullis.openTo, portcullis.pushTo]).toEqual([
        'gate',
        3.6,
        5,
        '-x',
      ]);
    });

    it(
      'clamps the clock at 06:30 when time is held forward',
      () => {
        const result = replaySolution(fixture, { solution: [{ advanceTo: 6.5 }, { wait: 30 }] });
        expect(Math.abs(Math.max(...result.hourTrace) - 6.5)).toBeLessThan(HOUR_EPSILON);
        expect(result.completed).toBe(false);
        expect(result.failure?.reason).toBe('not-completed');
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );
  });

  describe('light checkpoints', () => {
    it('keeps the lodge start and the niche dark through the whole window with the lamp lit', () => {
      for (const point of [START, N]) {
        const lit = ticks.filter((hour) => !sampleWorld(fixture, hour, LAMP_ON).isSafe(point));
        expect(lit.map(formatHour), JSON.stringify(point)).toEqual([]);
      }
    });

    it('keeps the toggle spot behind the pier dark before 02:00 in both lamp states', () => {
      for (const mask of [LAMP_ON, LAMP_OFF]) {
        const lit = ticksIn(0, 2).filter((hour) => !sampleWorld(fixture, hour, mask).isSafe(T));
        expect(lit.map(formatHour), `mask ${mask}`).toEqual([]);
      }
    });

    it('lights the toggle spot from 02:45 until sunrise', () => {
      const dark = ticksIn(2.75, SUNRISE - TICK).filter((hour) => sampleWorld(fixture, hour, LAMP_OFF).isSafe(T));
      expect(dark.map(formatHour)).toEqual([]);
    });

    it('burns the path to the gate while the lamp is lit and darkens it once the lamp is out', () => {
      for (const point of [GATE_WEST_MOUTH, PATH_POINT]) {
        expect(sampleWorld(fixture, TOGGLE_HOUR, LAMP_ON).isSafe(point), JSON.stringify(point)).toBe(false);
        expect(sampleWorld(fixture, TOGGLE_HOUR, LAMP_OFF).isSafe(point), JSON.stringify(point)).toBe(true);
      }
    });

    it('keeps the waiting spot out of lamp reach and dark until after the gate opens', () => {
      expect(Math.hypot(W.x - LAMP_DEF.x, W.y - LAMP_DEF.y)).toBeGreaterThan(LAMP_DEF.radius);
      for (const mask of [LAMP_ON, LAMP_OFF]) {
        const lit = ticksIn(0, 4.5).filter((hour) => !sampleWorld(fixture, hour, mask).isSafe(W));
        expect(lit.map(formatHour), `mask ${mask}`).toEqual([]);
      }
    });

    it('lights the waiting spot with the setting moon before sunrise', () => {
      const lit = ticksIn(portcullis.openTo - 0.5, SUNRISE - TICK).filter(
        (hour) => !sampleWorld(fixture, hour, LAMP_ON).isSafe(W) && !sampleWorld(fixture, hour, LAMP_OFF).isSafe(W),
      );
      expect(lit.length).toBeGreaterThan(0);
    });

    it('never lets the lamp be put out while the portcullis is open, and only thanks to the pier', () => {
      // Every hour at which some reachable spot by the post is dark while the lamp burns (measured: until 03:31).
      const hours = litToggleTicks(fixture);
      const late = hours.filter((hour) => hour >= portcullis.openFrom - HOUR_EPSILON && hour < SUNRISE);
      expect(late.map(formatHour)).toEqual([]);
      expect(hours.some((hour) => hour <= 2)).toBe(true);
      // Without the pier the lamp lights every reachable spot (it never counts its own post), so it can never go out.
      expect(litToggleTicks(withoutStructure('lamp-pier')).map(formatHour)).toEqual([]);
    });
  });

  describe('route bands', () => {
    it(
      'opens the lodge-to-pier leg until about 03:04 and again after sunrise in both lamp states',
      () => {
        const results = sweepStaticRoutes(startToT, { hours: HOURS, lampMasks: [LAMP_OFF, LAMP_ON] });
        for (const mask of [LAMP_OFF, LAMP_ON]) {
          expectBands(staticRouteBands(results, mask), BANDS.lodgeToT, `lodge to T, mask ${mask}`);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'opens the pier-to-gate leg only with the lamp out',
      () => {
        const results = sweepStaticRoutes(tToW, { hours: HOURS, lampMasks: [LAMP_OFF, LAMP_ON] });
        expectBands(staticRouteBands(results, LAMP_OFF), BANDS.tToWLampOff, 'T to W, lamp out');
        expect(staticRouteBands(results, LAMP_ON)).toEqual([]);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'opens the gate-to-niche leg only while the portcullis is open',
      () => {
        const results = sweepStaticRoutes(wToN, { hours: HOURS, lampMasks: [LAMP_OFF, LAMP_ON] });
        for (const mask of [LAMP_OFF, LAMP_ON]) {
          const bands = staticRouteBands(results, mask);
          expectBands(bands, BANDS.wToN, `W to N, mask ${mask}`);
          for (const [from, to] of bands) {
            expect(from).toBeGreaterThanOrEqual(portcullis.openFrom - HOUR_EPSILON);
            expect(to).toBeLessThan(portcullis.openTo);
          }
        }
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'opens the final run only after sunrise',
      () => {
        const results = sweepStaticRoutes(nToExit, { hours: HOURS, lampMasks: [LAMP_OFF, LAMP_ON] });
        for (const mask of [LAMP_OFF, LAMP_ON]) {
          expectBands(staticRouteBands(results, mask), BANDS.nToExit, `N to exit, mask ${mask}`);
        }
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it('requires at least two clock changes: the lamp, gate, and sunrise legs never share an hour', () => {
      const nightTToW = BANDS.tToWLampOff[0];
      expect(nightTToW[1]).toBeLessThan(BANDS.wToN[0][0]);
      expect(BANDS.wToN[0][1]).toBeLessThan(BANDS.nToExit[0][0]);
      // T to W also reopens at sunrise, but by then the portcullis has been down since 05:00.
      expect(BANDS.tToWLampOff[1][0]).toBeGreaterThan(portcullis.openTo);
    });
  });

  describe('exploits and ablations', () => {
    it(
      'finds no start-to-exit route with a frozen clock at any 2-minute sample in any lamp state',
      () => expectNoStaticRoute(fixture, sweepStaticRoutes(fixture, { hours: HOURS }), { hours: 'all' }),
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'needs the lamp out: with it lit, no interleaving of walking and rewinding reaches the exit',
      () => {
        expect(searchTimeExpanded(fixture, { lampMask: LAMP_ON }).found).toBe(false);
        expect(searchTimeExpanded(fixture, { lampMask: LAMP_OFF }).found).toBe(true);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'never reaches the exit before sunrise, even with the lamp out for good and free rewinding',
      () => {
        // Once past the portcullis, rewinding is free; the exit must still wait for the sunrise shadows.
        expect(searchTimeExpanded(fixture, { lampMask: LAMP_OFF, hourMax: SUNRISE - 3 * TICK }).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'cannot reach the gate tower after sunrise and rewind to the open portcullis',
      () => {
        // Putting the lamp out at dawn and rewinding relights it, so the rewind runs with the lamp lit.
        const fromW = searchTimeExpanded(fixture, { lampMask: LAMP_ON, start: W, startHour: SUNRISE });
        expect(fromW.found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'needs the portcullis to open and the keep shadow at sunrise (ablations)',
      () => {
        const gateNeverOpens = variant((copy) => Object.assign(copy.mechanisms[0], { openFrom: 7, openTo: 8 }));
        expect(searchTimeExpanded(gateNeverOpens, { lampMask: LAMP_OFF }).found).toBe(false);
        expect(searchTimeExpanded(withoutStructure('keep'), { lampMask: LAMP_OFF }).found).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.sweepWithLamps,
    );

    it(
      'loses the solution without the pier, the screen, or the bastion (ablations)',
      () => {
        for (const id of ['lamp-pier', 'lamp-screen', 'watch-bastion']) {
          const result = replaySolution(withoutStructure(id), { solution });
          expect(result.completed, id).toBe(false);
          expect(result.failure?.reason, id).toBe('died');
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 2,
    );
  });

  describe('solution and rewind undo', () => {
    it('puts the lamp out exactly once, at the toggle hour', () => {
      const result = expectCompletes(solution, 'solution');
      const [toggle, ...rest] = toggles(result);
      expect(rest).toEqual([]);
      expect([toggle.lampId, toggle.on]).toEqual(['court-lamp', false]);
      expect(Math.abs(toggle.hour - TOGGLE_HOUR)).toBeLessThanOrEqual(TICK + HOUR_EPSILON);
      expect(result.final.lampLog).toHaveLength(1);
      expect(pushes(result)).toEqual([]);
    });

    it(
      'restores the lamp when rewinding past the toggle while waiting at the gate',
      () => {
        const result = replaySolution(fixture, {
          solution: [...solution.slice(0, GATE_ADVANCE + 1), { rewindTo: TOGGLE_HOUR - 0.25 }],
        });
        expect(result.failure?.reason).toBe('not-completed');
        expect(deaths(result)).toEqual([]);
        expect(result.final.lampLog).toEqual([]);
        expect(result.session.lamps[0].active).toBe(true);
        expect(sampleWorld(fixture, TOGGLE_HOUR - 0.25, LAMP_ON).isSafe(PATH_POINT)).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );

    it(
      'undoes a dawn toggle when the player rewinds from the lodge, and the relit lamp kills on the way to the gate',
      () => {
        const trap = [
          { advanceTo: 6.1 },
          { walkTo: [T.x, T.y] },
          { interact: 'court-lamp' },
          { walkTo: [START.x, START.y] },
          { rewindTo: TOGGLE_HOUR },
        ];
        const result = replaySolution(fixture, { solution: trap });
        expect(result.failure?.reason).toBe('not-completed');
        expect(deaths(result)).toEqual([]);
        const [toggle, ...rest] = toggles(result);
        expect(rest).toEqual([]);
        expect(toggle.on).toBe(false);
        expect(Math.abs(toggle.hour - 6.1)).toBeLessThanOrEqual(TICK + HOUR_EPSILON);
        expect(result.final.lampLog).toEqual([]);
        expect(staticRoute(tToW, sampleWorld(tToW, TOGGLE_HOUR, LAMP_ON))).toBeNull();

        const toTheGate = walks(TOGGLE - 1, GATE_ADVANCE).map(({ x, y }) => ({ walkTo: [x, y] }));
        const onward = replaySolution(fixture, { solution: [...trap, ...toTheGate] });
        expect(onward.failure?.reason).toBe('died');
        const { hour, position } = onward.failure;
        expect(sampleWorld(fixture, hour, LAMP_OFF).isSafe(position)).toBe(true);
        expect(sampleWorld(fixture, hour, LAMP_ON).isSafe(position)).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.replay * 2,
    );

    it('kills the creature in the lamp light when it heads for the gate at 00:00 without touching the lamp', () => {
      const toTheGate = walks(TOGGLE - 1, GATE_ADVANCE).map(({ x, y }) => ({ walkTo: [x, y] }));
      const result = replaySolution(fixture, { solution: toTheGate });
      expect(result.failure?.reason).toBe('died');
      const { hour, position } = result.failure;
      expect(sampleWorld(fixture, hour, LAMP_OFF).isSafe(position)).toBe(true);
      expect(sampleWorld(fixture, hour, LAMP_ON).isSafe(position)).toBe(false);
    });

    it('kills the creature in the setting moonlight when it leaves the niche at 05:00', () => {
      const result = replaySolution(fixture, {
        solution: [...solution.slice(0, SUNRISE_ADVANCE), { advanceTo: 5 }, ...solution.slice(SUNRISE_ADVANCE + 1)],
      });
      expect(result.failure?.reason).toBe('died');
    });
  });

  describe('portcullis pushes', () => {
    it(
      'pushes a creature caught in the bars back to the dark west half when time is rewound below 03:36',
      () => {
        const rewind = { rewindTo: portcullis.openFrom - 0.1, expectPush: true };
        const result = replaySolution(fixture, { solution: [...TO_THE_BARS, rewind] });
        const [push, ...rest] = pushes(result);
        expect(rest).toEqual([]);
        expect(push.mechanismId).toBe('portcullis');
        expect(Math.abs(push.hour - portcullis.openFrom)).toBeLessThanOrEqual(TICK + HOUR_EPSILON);
        expect(result.final.x).toBeCloseTo(PUSH_TARGET_X, 3);
        expect(deaths(result)).toEqual([]);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );

    it(
      'never lets a creature waiting in the bars ride the 05:00 push: the setting moon burns it first',
      () => {
        // Measured: the moon reaches the bars through the west mouth at about 04:55, before the portcullis drops.
        const result = replaySolution(fixture, { solution: [...TO_THE_BARS, { advanceTo: 5.1 }] });
        expect(result.failure?.reason).toBe('died');
        expect(result.failure.hour).toBeLessThan(portcullis.openTo);
        expect(pushes(result)).toEqual([]);
        // The push target itself is lit at 05:00 too, so a push to -x would not save it either.
        expect(sampleWorld(fixture, portcullis.openTo, LAMP_OFF).isSafe({ x: PUSH_TARGET_X, y: W.y })).toBe(false);
      },
      LEVEL_TEST_BUDGET_MS.replay,
    );

    it('keeps both halves of the passage clear beside the bars', () => {
      for (const hour of [portcullis.openFrom - TICK, portcullis.openTo]) {
        const sample = sampleWorld(fixture, hour);
        const eastX = portcullis.x + portcullis.w / 2 + PLAYER.radius + GATE.pushClearance;
        for (const x of [PUSH_TARGET_X, eastX]) {
          for (let y = 0.25; y <= 1.75 + HOUR_EPSILON; y += 0.1) {
            expect(standable({ x, y }, sample), `x ${x}, y ${y}, hour ${formatHour(hour)}`).toBe(true);
          }
        }
      }
    });
  });

  describe('solution margins', () => {
    it(
      'completes the solution with each clock target moved by 0.25 h',
      () => {
        for (const toggle of [TOGGLE_HOUR - 0.25, TOGGLE_HOUR + 0.25]) {
          expectCompletes(shiftedSolution(toggle, GATE_HOUR, SUNRISE_HOUR), `toggle at ${formatHour(toggle)}`);
        }
        for (const gate of [GATE_HOUR - 0.25, GATE_HOUR + 0.25]) {
          expectCompletes(shiftedSolution(TOGGLE_HOUR, gate, SUNRISE_HOUR), `gate at ${formatHour(gate)}`);
        }
        for (const sunrise of [SUNRISE_HOUR - 0.25, Math.min(fixture.window.max, SUNRISE_HOUR + 0.25)]) {
          expectCompletes(shiftedSolution(TOGGLE_HOUR, GATE_HOUR, sunrise), `run at ${formatHour(sunrise)}`);
        }
      },
      LEVEL_TEST_BUDGET_MS.replay * 3,
    );

    it('keeps the shade at least 3 units wide along the route at each leg hour moved by up to 0.25 h', () => {
      for (const shift of [-0.25, 0, 0.25]) {
        expect(firstGapAcross(LEG_TO_T, TOGGLE_HOUR + shift, LAMP_ON)).toBeNull();
        expect(firstGapAcross(LEG_T_TO_W, TOGGLE_HOUR + shift, LAMP_OFF)).toBeNull();
        expect(firstGapAcross(LEG_W_TO_N, GATE_HOUR + shift, LAMP_OFF)).toBeNull();
        expect(firstGapAcross(LEG_N_TO_EXIT, Math.min(fixture.window.max, SUNRISE_HOUR + shift), LAMP_OFF)).toBeNull();
      }
    });
  });
});
