import { describe, expect, it } from 'vitest';
import { VIEW } from '../../src/config.js';
import { stepSession } from '../../src/game/session.js';
import { levelRegistry } from '../../src/level/registry.js';
import { gatePushProbes, isGateOpen } from '../../src/mechanisms/gate.js';
import { isShutterClosed } from '../../src/mechanisms/shutter.js';
import { getLighting } from '../../src/time/lighting.js';
import { followTarget } from '../../src/world/camera-follow.js';
import {
  FIXED_STEP_SECONDS,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  windowTicks,
} from '../helpers/level-harness.js';
import {
  crossingWidth,
  isOpenAt,
  legOf,
  openHours,
  routeOpen,
  variantOf,
  withGateClosed,
  withoutMechanisms,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('hall-of-sun-and-moon');
const H0 = 16.25;
const H_MAX = 21.75;
const H_A = 17.05;
const H_N = 19.75;
const H_C = 21;
const START = { x: 0, y: -4 };
const R1 = { x: 10, y: 29 };
const R2 = { x: 22, y: 79 };
const EXIT = { x: 45.5, y: 90.61 };
// The covered exit's back corner, away from its north doorway.
const E_INSIDE = { x: 48.5, y: 94.5 };
// The roofed landings just west of each gate.
const LANDING_1 = { x: 1.55, y: 31.5 };
const LANDING_2 = { x: 12.55, y: 66.5 };
const SHUTTERS = ['solar-shutter', 'night-shutter'];
const GATES = ['solar-gate', 'night-gate'];
const WINDOWS = ['solar-window', 'night-window'];
const TOWER = 'watch-tower';
const BAR_ROLES = ['gate-bar', 'gate-rail'];
// Required checkpoints: the middle of each window's beam and the watch court lane.
const ON_A = { x: 0, y: 13 };
const ON_B = { x: 11, y: 50 };
const ON_C = { x: 38.7, y: 88.9 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -4.5, maxX: 14.5, minY: -8.5, maxY: 37.5 },
  b: { minX: 2, maxX: 26.5, minY: 25.5, maxY: 87.5 },
  c: { minX: 3, maxX: 50.5, minY: 60.5, maxY: 96.5 },
};
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, EXIT), SECTORS.c),
});
let measured = null;
/** Whole-window bands of the three legs, measured once per file. */
const bands = () => {
  if (!measured) {
    const { a, b, c } = legs(fixture());
    measured = { a: openHours(a), b: openHours(b), c: openHours(c) };
  }
  return measured;
};
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toGate1 = walk([[0, 31.5]]);
const toR1 = [
  ...toGate1,
  ...walk([
    [4.75, 31.5],
    [R1.x, R1.y],
  ]),
];
const toGate2 = walk([
  [11, 36],
  [11, 66.5],
]);
const toR2 = [
  ...toGate2,
  ...walk([
    [16.25, 66.5],
    [R2.x, R2.y],
  ]),
];
// The watch court lane runs from the shelter's east door along the tower's moon shadow at H_C.
const LANE_FROM = { x: 27.36, y: 83.63 };
const LANE_TO = { x: 40.95, y: 89.97 };
const toExit = walk([
  [22, 83],
  [24.5, 83],
  [LANE_FROM.x, LANE_FROM.y],
  [LANE_TO.x, LANE_TO.y],
  [41.25, 90.61],
  [EXIT.x, EXIT.y],
]);
const solutionAt = (a, n, c) => [{ advanceTo: a }, ...toR1, { advanceTo: n }, ...toR2, { advanceTo: c }, ...toExit];
// A tower ablation keeps its square collider: the tower becomes a slab too low to shade the court.
const lowered = (stage) =>
  variantOf(stage, 'flat-tower', {
    structures: stage.level.structures.map((item) =>
      item.id === TOWER
        ? { id: item.id, type: 'block', x: item.x, y: item.y, w: 2 * item.radius, d: 2 * item.radius, h: 0.05 }
        : item,
    ),
  });
// Permanent geometry only: both shutters forced open, the crossing tower flattened; callers exclude bar shade.
const bare = (stage) => lowered(withoutMechanisms(stage, 'shutters-open', SHUTTERS));
// A plain opaque block on a window wall's footprint: a valid closure control without a shutter schedule.
function withSolidWall(stage, index) {
  const wall = stage.level.structures.find((item) => item.id === WINDOWS[index]);
  return variantOf(stage, `solid-${wall.id}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== SHUTTERS[index]),
    structures: stage.level.structures.map((item) =>
      item.id === wall.id ? { id: wall.id, type: 'block', x: wall.x, y: wall.y, w: wall.w, d: wall.d, h: wall.h } : item,
    ),
  });
}
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightKinds = (stage, hour) => getLighting(hour, stage.world.sky).lights.map((light) => light.kind);
const spec = (stage, id) => stage.level.mechanisms.find((item) => item.id === id);
const closedAt = (stage, id, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === id);
const box = (part) => [part.structureId, part.x, part.y, part.w, part.d];

/** Widest band of lines parallel to from -> to that stays shaded and clear along its whole length. */
function segmentWidth(sample, from, to, [low, high]) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const axis = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  let widest = 0;
  let run = 0;
  for (let offset = low; offset <= high; offset += 0.25) {
    let clear = true;
    for (let at = 0; at <= length && clear; at += 0.25) {
      clear = isOpenAt(sample, from.x + at * axis.x - offset * axis.y, from.y + at * axis.y + offset * axis.x);
    }
    run = clear ? run + 0.25 : 0;
    widest = Math.max(widest, run);
  }
  return widest;
}

function walkingPoints(level) {
  const points = [level.start];
  for (const step of level.solution) if (step.walkTo) points.push({ x: step.walkTo[0], y: step.walkTo[1] });
  return points;
}
const routeLength = (points) =>
  points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
const routeDiameter = (points) => Math.max(...points.flatMap((a) => points.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

describe('Stage 16: The Hall of Sun and Moon', () => {
  it('crosses sunset with the moon, two window walls with shutters, two gates, one static tower, and nothing else', () => {
    const { level } = fixture();
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(12 <= H0 && H0 < 18 && 18 < H_MAX && H_MAX < 24).toBe(true);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.lamps ?? []).toEqual([]);
    expect(level.mechanisms.map((item) => [item.id, item.type])).toEqual([
      [SHUTTERS[0], 'shutter'],
      [GATES[0], 'gate'],
      [SHUTTERS[1], 'shutter'],
      [GATES[1], 'gate'],
    ]);
    // Each shutter closes the only opening of its own axis-aligned, unrotated window wall.
    const windows = level.structures.filter((item) => item.type === 'window-wall');
    expect(windows.map((item) => item.id)).toEqual(WINDOWS);
    for (const [index, wall] of windows.entries()) {
      expect(wall.openings).toHaveLength(1);
      expect(wall.rotationDegrees ?? 0).toBe(0);
      expect(spec(fixture(), SHUTTERS[index])).toEqual(expect.objectContaining({ wallId: wall.id, opening: 0 }));
    }
    // Both gates span a doorway in a north-south partition, so their crossing runs along +x and pushes to -x.
    for (const id of GATES) {
      expect(spec(fixture(), id).d).toBeGreaterThan(spec(fixture(), id).w);
      expect(spec(fixture(), id).pushTo).toBe('-x');
    }
    expect(level.structures.filter((item) => item.type === 'tower').map((item) => item.id)).toEqual([TOWER]);
    expect(level.structures.some((item) => ['market-roof', 'trellis'].includes(item.type))).toBe(false);
    expect(level.camera.mode).toBe('follow');
  });

  it('solves with three forward clock changes and no rewind, interaction, push, death, or reset', () => {
    const stage = fixture();
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([{ advanceTo: H_A }, { advanceTo: H_N }, { advanceTo: H_C }]);
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_N, H_C));
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'lampToggled', 'died'].includes(event.type))).toBe(false);
  });

  it('keeps exactly one directional light at every tick: the sun at the solar target and the moon after 18:00', () => {
    const stage = fixture();
    const ticks = windowTicks(stage);
    let switches = 0;
    for (const [index, hour] of ticks.entries()) {
      expect(lightKinds(stage, hour)).toEqual([hour < 18 - 1e-9 ? 'sun' : 'moon']);
      if (index > 0 && lightKinds(stage, ticks[index - 1])[0] !== lightKinds(stage, hour)[0]) {
        switches++;
        expect(hour).toBeCloseTo(18, 9);
      }
    }
    expect(switches).toBe(1);
    for (const at of [H_A - 0.25, H_A + 0.25]) expect(lightKinds(stage, at)).toEqual(['sun']);
    for (const hour of [H_N, H_C]) {
      for (const at of [hour - 0.25, hour + 0.25]) expect(lightKinds(stage, at)).toEqual(['moon']);
    }
  });

  it('schedules each shutter closure and gate opening as overlapping, distinct intervals around its target', () => {
    const stage = fixture();
    const [j1, j2] = SHUTTERS.map((id) => spec(stage, id));
    const [g1, g2] = GATES.map((id) => spec(stage, id));
    // Both shutters start open and both gates closed.
    expect([isShutterClosed(j1, H0), isShutterClosed(j2, H0), isGateOpen(g1, H0), isGateOpen(g2, H0)]).toEqual([
      false,
      false,
      false,
      false,
    ]);
    // J1 closes and reopens in daylight; G1 opens before J1 closes and closes while J1 is still closed.
    expect(H0 < g1.openFrom && g1.openFrom < j1.closeFrom && g1.openTo < j1.closeTo && j1.closeTo < 18).toBe(true);
    // G2 opens after moonrise, before J2 closes, and closes while J2 is still closed.
    expect(18 < g2.openFrom && g2.openFrom < j2.closeFrom && g2.openTo < j2.closeTo && j2.closeTo < H_C - 0.25).toBe(
      true,
    );
    for (const [shutter, gate, target] of [
      [j1, g1, H_A],
      [j2, g2, H_N],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) {
        expect([isShutterClosed(shutter, hour), isGateOpen(gate, hour)], `${hour}`).toEqual([true, true]);
      }
    }
    // G1 stays closed at every night tick; G2 at every daylight tick and through the moonrise handover.
    for (const hour of windowTicks(stage)) {
      if (hour >= 18) expect(isGateOpen(g1, hour), `${hour}`).toBe(false);
      if (hour < g2.openFrom) expect(isGateOpen(g2, hour), `${hour}`).toBe(false);
    }
    expect(g2.openFrom).toBeGreaterThanOrEqual(19);
  });

  it('orders the whole-window leg bands BA before sunset before BB before BC, with every target ±0.25 h inside', () => {
    const stage = fixture();
    const { a: bandA, b: bandB, c: bandC } = bands();
    for (const band of [bandA, bandB, bandC]) expect(contiguous(band) && band.length > 0).toBe(true);
    expect(H0).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(18);
    expect(18).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(H_MAX);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_N],
      [bandC, H_C],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
    // Each band lies inside its shutter closure and gate opening.
    const [j1, j2] = SHUTTERS.map((id) => spec(stage, id));
    const [g1, g2] = GATES.map((id) => spec(stage, id));
    for (const hour of bandA) expect(isShutterClosed(j1, hour) && isGateOpen(g1, hour), `${hour}`).toBe(true);
    for (const hour of bandB) expect(isShutterClosed(j2, hour) && isGateOpen(g2, hour), `${hour}`).toBe(true);
  });

  it('has no frozen-clock route every 0.05 h, refined at every tick around shutter, gate, and light edges', () => {
    const stage = fixture();
    expect(openHours(stage)).toEqual([]);
    const ticks = windowTicks(stage);
    const near = (hour) => ticks.filter((tick) => Math.abs(tick - hour) < 0.06);
    const edges = [16.5, 16.7, 17.4, 17.6, 18, 19, 19.25, 20.25, 20.5];
    for (const hour of edges.flatMap(near)) expect(routeOpen(stage, hour), `${hour}`).toBe(false);
  });

  it(
    'finds a forward-only route through the three sectors in order, matching the real three-advance replay',
    () => {
      const { a, b, c } = legs(fixture());
      const solar = searchTimeExpanded(a, { ...SEARCH, forwardOnly: true });
      expect(solar.found).toBe(true);
      const atR1 = solar.path.at(-1).hour;
      expect(atR1).toBeLessThan(18);
      const night = searchTimeExpanded(b, { ...SEARCH, startHour: atR1, forwardOnly: true });
      expect(night.found).toBe(true);
      const atR2 = night.path.at(-1).hour;
      expect(atR2).toBeGreaterThan(18);
      expect(searchTimeExpanded(c, { ...SEARCH, startHour: atR2, forwardOnly: true }).found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot finish in daylight or start the solar gallery at night, with matching positive controls',
    () => {
      const { a, b, c } = legs(fixture());
      const day = { ...SEARCH, hourMax: 18 - 1 / 60 };
      const night = { ...SEARCH, hourMin: 18 };
      // G2 blocks the night gallery all day and the watch court stays lit until after BB; the forward-only search
      // above is the solar gallery's daylight control and the watch court's night control.
      expect(searchTimeExpanded(b, day).found).toBe(false);
      expect(searchTimeExpanded(c, day).found).toBe(false);
      expect(searchTimeExpanded(b, night).found).toBe(true);
      // G1 stays closed at night, so a night start never leaves the vestibule.
      expect(searchTimeExpanded(a, night).found).toBe(false);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps the vestibule, both landings, both shelters, and the exit safe at every tick on permanent geometry', () => {
    const stage = bare(fixture());
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, 0, { excludeRoles: BAR_ROLES });
      for (const point of [START, LANDING_1, R1, LANDING_2, R2, E_INSIDE]) {
        expect(sample.isSafe(point), `${point.x},${point.y}@${hour}`).toBe(true);
      }
    }
  });

  it.each([
    ['vestibule', START],
    ['recessed lodge', R1],
    ['watch shelter', R2],
    ['covered exit', E_INSIDE],
  ])('survives real holds across the whole window at the %s without shutters or tower', (_name, point) => {
    const stage = variantOf(bare(fixture()), 'hold', { start: point });
    const result = replaySolution(stage, {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }, { advanceTo: H_N }, { rewindTo: H_A }, { advanceTo: H_C }],
    });
    expect(result.died).toBe(false);
    expect(result.final.step).toBe(Math.round((H_C - H0) * 60));
  });

  it.each(GATES.map((id, index) => [id, index]))(
    'lands every push of %s on a permanently sheltered, clear spot west of its bars',
    (id, index) => {
      const stage = fixture();
      const gate = spec(stage, id);
      const open = sampleWorld(stage, [H_A, H_N][index]);
      const reachable = gatePushProbes(gate, gate.openTo).filter(({ from }) =>
        open.colliders.every(
          (part) => Math.abs(from.x - part.x) >= part.w / 2 + 0.7 || Math.abs(from.y - part.y) >= part.d / 2 + 0.7,
        ),
      );
      expect(reachable.length).toBeGreaterThan(0);
      const targets = [...new Map(reachable.map(({ to }) => [`${to.x},${to.y}`, to])).values()];
      for (const to of targets) expect(to.x).toBeLessThan(gate.x);
      const shelter = bare(stage);
      for (const hour of windowTicks(shelter)) {
        const sample = sampleWorld(shelter, hour, 0, { excludeRoles: BAR_ROLES });
        for (const to of targets) expect(isOpenAt(sample, to.x, to.y), `${to.x},${to.y}@${hour}`).toBe(true);
      }
    },
  );

  it.each([
    ['solar gate advancing', [{ advanceTo: H_A }, ...toGate1, { walkTo: [2.75, 31.5] }, { advanceTo: 17.5, expectPush: true }]],
    ['solar gate rewinding', [{ advanceTo: H_A }, ...toGate1, { walkTo: [2.75, 31.5] }, { rewindTo: 16.4, expectPush: true }]],
    [
      'night gate advancing',
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toGate2, { walkTo: [13.75, 66.5] }, { advanceTo: 20.5, expectPush: true }],
    ],
    [
      'night gate rewinding',
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toGate2, { walkTo: [13.75, 66.5] }, { rewindTo: 18.9, expectPush: true }],
    ],
  ])('pushes once to the sheltered landing when the %s closes on the creature', (_name, solution) => {
    const result = replaySolution(fixture(), { solution });
    expect(result.died).toBe(false);
    const pushes = result.events.filter((event) => event.type === 'pushed');
    expect(pushes).toHaveLength(1);
    expect(pushes[0].to.x).toBeLessThan(pushes[0].from.x);
  });

  it('keeps each window wall a full collider whose closed shutter adds only an occluder', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'shutters-open', SHUTTERS);
    for (const [index, id] of WINDOWS.entries()) {
      const wall = stage.level.structures.find((item) => item.id === id);
      const hour = [H_A, H_N][index];
      const sample = sampleWorld(stage, hour);
      expect(sample.colliders.filter((part) => part.structureId === id).map(box)).toEqual([
        [id, wall.x, wall.y, wall.w, wall.d],
      ]);
      expect(sample.colliders.map(box)).toEqual(sampleWorld(open, hour).colliders.map(box));
    }
  });

  it(
    'needs each shutter: forcing one open closes its leg at every hour and its rewinding search',
    () => {
      const stage = fixture();
      for (const [index, key] of ['a', 'b'].entries()) {
        const leg = legs(withoutMechanisms(stage, `open-${SHUTTERS[index]}`, [SHUTTERS[index]]))[key];
        expect(searchTimeExpanded(leg, SEARCH).found, SHUTTERS[index]).toBe(false);
        expect(routeOpen(legs(stage)[key], [H_A, H_N][index]), `${key} control`).toBe(true);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('lights each beam with its own source while the shutter is open, and closes it with an opaque control wall', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'shutters-open', SHUTTERS);
    // The sun lights the solar gallery through W1, the moon lights the night gallery through W2.
    expect(lightKinds(stage, H_A)).toEqual(['sun']);
    expect(sampleWorld(open, H_A).isSafe(ON_A)).toBe(false);
    expect(sampleWorld(stage, H_A).isSafe(ON_A)).toBe(true);
    expect(lightKinds(stage, H_N)).toEqual(['moon']);
    expect(sampleWorld(open, H_N).isSafe(ON_B)).toBe(false);
    expect(sampleWorld(stage, H_N).isSafe(ON_B)).toBe(true);
    // A solid wall in place of each window wall opens its leg at an open-gate hour while the shutter is still open.
    expect(routeOpen(legs(withSolidWall(stage, 0)).a, 16.6)).toBe(true);
    expect(routeOpen(legs(withSolidWall(stage, 1)).b, 19.1)).toBe(true);
  });

  it(
    'needs each gate open: forcing one closed blocks its leg at every hour and its rewinding search',
    () => {
      const stage = fixture();
      for (const [index, key] of ['a', 'b'].entries()) {
        const leg = legs(withGateClosed(stage, `closed-${GATES[index]}`, GATES[index]))[key];
        expect(routeOpen(leg, [H_A, H_N][index]), GATES[index]).toBe(false);
        expect(searchTimeExpanded(leg, SEARCH).found, GATES[index]).toBe(false);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('has open-but-lit and closed-but-shaded witnesses for each gate under its real source', () => {
    const stage = fixture();
    const { a, b } = legs(stage);
    const open = legs(withoutMechanisms(stage, 'gates-open', GATES));
    // Solar gate: open at 16:36 while the sun still shines through W1; closed at 17:30 behind the closed J1.
    expect(closedAt(stage, GATES[0], 16.6)).toBe(false);
    expect(lightKinds(stage, 16.6)).toEqual(['sun']);
    expect(sampleWorld(stage, 16.6).isSafe(ON_A)).toBe(false);
    expect(routeOpen(a, 16.6)).toBe(false);
    expect(closedAt(stage, GATES[0], 17.5)).toBe(true);
    expect(isShutterClosed(spec(stage, SHUTTERS[0]), 17.5)).toBe(true);
    expect(routeOpen(a, 17.5)).toBe(false);
    expect(routeOpen(open.a, 17.5)).toBe(true);
    // Night gate: open at 19:06 while the moon still shines through W2; closed at 20:21 behind the closed J2.
    expect(closedAt(stage, GATES[1], 19.1)).toBe(false);
    expect(lightKinds(stage, 19.1)).toEqual(['moon']);
    expect(sampleWorld(stage, 19.1).isSafe(ON_B)).toBe(false);
    expect(routeOpen(b, 19.1)).toBe(false);
    expect(closedAt(stage, GATES[1], 20.35)).toBe(true);
    expect(isShutterClosed(spec(stage, SHUTTERS[1]), 20.35)).toBe(true);
    expect(routeOpen(b, 20.35)).toBe(false);
    expect(routeOpen(open.b, 20.35)).toBe(true);
  });

  it('blocks the night gallery by its gate all day and through BC', () => {
    const stage = fixture();
    const bandC = bands().c;
    for (const hour of windowTicks(stage)) {
      if (hour < 18 || hour >= Math.min(...bandC)) expect(closedAt(stage, GATES[1], hour), `${hour}`).toBe(true);
    }
  });

  it.each([
    ['W1', 0, 'a'],
    ['W2', 1, 'b'],
  ])('lights a full barrier through %s at every sampled hour while its shutter and gate are forced open', (_name, index, key) => {
    const stage = fixture();
    // Only the beam can block the gallery, so no hour lets the creature slip past it and wait at the landing.
    const forced = legs(withoutMechanisms(stage, 'forced', [SHUTTERS[index], GATES[index]]))[key];
    expect(openHours(forced)).toEqual([]);
    const gate = spec(stage, GATES[index]);
    for (let hour = gate.openFrom; hour < gate.openTo; hour += 1 / 60) {
      expect(routeOpen(forced, hour), `${hour}`).toBe(false);
    }
  });

  it('lights the watch court checkpoint at every tick through BB, and shades it only around the later target', () => {
    const stage = fixture();
    const bandB = bands().b;
    for (const hour of windowTicks(stage)) {
      if (hour <= Math.max(...bandB) + 0.2) expect(sampleWorld(stage, hour).isSafe(ON_C), `${hour}`).toBe(false);
    }
    for (const hour of [H_C - 0.25, H_C, H_C + 0.25]) expect(sampleWorld(stage, hour).isSafe(ON_C)).toBe(true);
  });

  it(
    'needs the watch tower: flattening it but keeping its collider closes the court and its rewinding search',
    () => {
      const stage = fixture();
      const leg = legs(lowered(stage)).c;
      expect(routeOpen(leg, H_C)).toBe(false);
      expect(searchTimeExpanded(leg, SEARCH).found).toBe(false);
      expect(routeOpen(legs(stage).c, H_C)).toBe(true);
      expect(sampleWorld(leg, H0).colliders.map(box)).toEqual(sampleWorld(legs(stage).c, H0).colliders.map(box));
    },
    SEARCH_BUDGET_MS,
  );

  it.each([
    ['solar gallery', 'y', [0.75, 33.25], [-2.5, 2.5], H_A],
    ['night gallery', 'y', [37.75, 68.25], [8.5, 13.5], H_N],
  ])('keeps the %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the diagonal watch court lane 3 units wide, shaded, and clear at the target and its margins', () => {
    for (const at of [H_C - 0.25, H_C, H_C + 0.25]) {
      expect(segmentWidth(sampleWorld(fixture(), at), LANE_FROM, LANE_TO, [-5, 5]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['vestibule doorway', 'y', [-1.5, 1.5], [-3.5, 3.5], H_A],
    ['solar gate doorway', 'x', [0, 7], [28, 35], H_A],
    ['lodge to night gallery junction', 'y', [33, 40], [8.5, 13.5], H_N],
    ['night gate doorway', 'x', [9.5, 17], [63, 70], H_N],
    ['watch shelter east doorway', 'x', [26.75, 29], [78, 88], H_C],
    ['covered exit west doorway', 'x', [38.75, 41.25], [85, 96], H_C],
  ])('keeps a shaded 3-unit approach at the %s', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['the solar beam before J1 closes', [{ advanceTo: 16.6 }, ...toGate1], 16.6, 'sun'],
    ['the night gallery by daylight', [{ advanceTo: H_A }, ...toR1, ...toGate2], H_A, 'sun'],
    ['the night beam before J2 closes', [{ advanceTo: H_A }, ...toR1, { advanceTo: 19.1 }, ...toGate2], 19.1, 'moon'],
    [
      'the watch court at the night gallery hour',
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2, ...toExit],
      H_N,
      'moon',
    ],
  ])('dies on %s', (_name, solution, hour, kind) => {
    const stage = fixture();
    const lethal = replaySolution(stage, { solution });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual([kind]);
  });

  it.each([-0.25, 0.25])('crosses each leg with its own target moved by %s h from the previous shelter', (delta) => {
    const stage = fixture();
    const from = (start, solution) => replaySolution(variantOf(stage, 'from-shelter', { start }), { solution });
    for (const [start, solution, rest] of [
      [START, [{ advanceTo: H_A + delta }, ...toR1], R1],
      [R1, [{ advanceTo: H_N + delta }, ...toR2], R2],
    ]) {
      const result = from(start, solution);
      expect(result.died, `${rest.x},${rest.y}`).toBe(false);
      expect(Math.hypot(result.final.x - rest.x, result.final.y - rest.y)).toBeLessThan(0.25);
    }
    const last = from(R2, [{ advanceTo: H_C + delta }, ...toExit]);
    expect([last.completed, last.died]).toEqual([true, false]);
  });

  it('completes the whole stage in all eight ±0.25 h target combinations without a push', () => {
    const stage = fixture();
    for (let mask = 0; mask < 8; mask++) {
      const hours = [H_A, H_N, H_C].map((value, k) => value + ((mask >> k) & 1 ? 0.25 : -0.25));
      const result = replaySolution(stage, { solution: solutionAt(...hours) });
      expect(result.completed, `${hours} ${JSON.stringify(result.failure)}`).toBe(true);
      expect(result.died, `${hours}`).toBe(false);
      expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
    }
  });

  it('recovers from overshoots and accidental rewinds into daylight at every shelter', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 17.5 },
        { rewindTo: H_A },
        ...toR1,
        { advanceTo: 21 },
        { rewindTo: 16.5 },
        { advanceTo: H_N },
        ...toR2,
        { advanceTo: H_MAX },
        { rewindTo: 16.5 },
        { advanceTo: H_C },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('restores the same shutters, gates, light, and position after equal forward and backward clock steps', () => {
    const stage = fixture();
    const toShelter = [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2];
    const parked = replaySolution(stage, { solution: [...toShelter, { advanceTo: H_C }] });
    const back = replaySolution(stage, { solution: [...toShelter, { advanceTo: H_MAX }, { rewindTo: H0 }, { advanceTo: H_C }] });
    expect(back.died).toBe(false);
    const { final } = parked;
    expect({ step: back.final.step, x: back.final.x, y: back.final.y }).toEqual({ step: final.step, x: final.x, y: final.y });
    const fresh = sampleWorld(fixture(), H_C);
    expect(sampleWorld(stage, H_C).colliders.map(box)).toEqual(fresh.colliders.map(box));
    for (const point of [ON_A, ON_B, ON_C]) expect(sampleWorld(stage, H_C).isSafe(point)).toBe(fresh.isSafe(point));
  });

  it('resets the whole stage to the afternoon start with both gates closed after a restart in the watch shelter', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2] }).session;
    expect(session.clock.step).toBeGreaterThan(0);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
    for (const id of GATES) expect(session.mechanisms.colliders.some((part) => part.structureId === id)).toBe(true);
    for (const id of SHUTTERS) expect(isShutterClosed(spec(stage, id), H0)).toBe(false);
  });

  it('meets the Stage 10+ scale contract against the first nine stages', () => {
    const stage = fixture();
    const first = levelRegistry.order.slice(0, 9).map((id) => walkingPoints(levelRegistry.getLevel(id)));
    const points = walkingPoints(stage.level);
    const length = routeLength(points);
    const diameter = routeDiameter(points);
    const span = stage.level.camera.horizontalSpan;
    expect(length).toBeGreaterThanOrEqual(1.5 * median(first.map(routeLength)));
    expect(diameter).toBeGreaterThanOrEqual(1.5 * median(first.map(routeDiameter)));
    expect(length / span).toBeGreaterThanOrEqual(2.5);
    const inset = {
      x: (span * VIEW.cameraFollowInset) / 2,
      y: (stage.level.camera.verticalSpan * VIEW.cameraFollowInset) / 2,
    };
    const targets = points.map((point) => followTarget(point, stage.level.bounds, inset));
    expect(routeLength(targets)).toBeGreaterThanOrEqual(span);
  });
});
