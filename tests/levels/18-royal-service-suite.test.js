import { describe, expect, it } from 'vitest';
import { LAMP, VIEW } from '../../src/config.js';
import { findInteractableLamp } from '../../src/game/lamps.js';
import { stepSession } from '../../src/game/session.js';
import { levelRegistry } from '../../src/level/registry.js';
import { awningExtent } from '../../src/mechanisms/awning.js';
import { gatePushProbes, isGateOpen } from '../../src/mechanisms/gate.js';
import { isShutterClosed } from '../../src/mechanisms/shutter.js';
import { windmillBladeAnglesDegrees } from '../../src/mechanisms/windmill.js';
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
  withoutPieces,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('royal-service-suite');
const H0 = 14.25;
const H_MAX = 23.5;
const H_A = 15.5;
const H_B = 21;
const H_C = 19.75;
const H_D = 22.3;
const ON = 1;
const OFF = 0;
const LAMP_ID = 'switch-lamp';
const LANDING_MILL = 'landing-mill';
const MILL = 'mill';
const PILLAR = 'switch-pillar';
// Sector A (sun): supply terrace fabric, solar gallery window, first gate. Sector C (moon): the same chain again.
const AWNING_A = 'supply-awning';
const SHUTTER_A = 'solar-gallery-shutter';
const GATE_A = 'solar-gallery-gate';
const WINDOW_A = 'solar-gallery-window';
const AWNING_C = 'linen-awning';
const SHUTTER_C = 'lunar-gallery-shutter';
const GATE_C = 'lunar-gallery-gate';
const WINDOW_C = 'lunar-gallery-window';
const BAR_ROLES = ['gate-bar', 'gate-rail'];
const START = { x: -4, y: -2.25 };
// R1 is the switch nook: shielded from the lamp by the pillar and within reach of its post.
const R1 = { x: 42.3, y: 2 };
const R2 = { x: 73.5, y: 2.75 };
const R3 = { x: 114, y: 2.5 };
const EXIT = { x: 134.5, y: 4 };
// The covered exit's back corner, away from its west doorway.
const E_INSIDE = { x: 137.5, y: 1 };
const POST = { x: 44.5, y: 2 };
// The dark gallery ends just west of each gate, where its pushes land.
const LANDING_A = { x: 32.5, y: -1.5 };
const LANDING_C = { x: 109.5, y: -1.5 };
// Required checkpoints on each crossing, lit outside their own condition.
const ON_TERRACE_A = { x: 8, y: -0.5 };
const IN_BEAM_A = { x: 23, y: -3.2 };
const IN_POOL = { x: 47.5, y: -1.5 };
const ON_B = { x: 56, y: -1.5 };
const ON_TERRACE_C = { x: 85, y: -0.5 };
const IN_BEAM_C = { x: 100, y: -3.2 };
const ON_D = { x: 123, y: -0.1 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -8.5, maxX: 47.5, minY: -5, maxY: 5 },
  b: { minX: 34, maxX: 77.5, minY: -5, maxY: 5 },
  c: { minX: 68.5, maxX: 120, minY: -5, maxY: 5 },
  d: { minX: 111, maxX: 139.5, minY: -5, maxY: 9 },
};
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, R3), SECTORS.c),
  d: sector(legOf(stage, R3, EXIT), SECTORS.d),
});
/**
 * Hours on the 0.05 h grid with a static route through a leg: the whole window is swept every 0.1 h, and every
 * 0.05 h step within 0.2 h of an open sample is measured too.
 */
function legHours(leg, mask) {
  const grid = (step) => {
    const hours = [];
    for (let index = 0; ; index++) {
      const hour = Number((leg.window.min + index * step).toFixed(3));
      if (hour > leg.window.max) return hours;
      hours.push(hour);
    }
  };
  const isOpen = (hour) => routeOpen(leg, hour, mask);
  const coarse = grid(0.1).filter(isOpen);
  return grid(0.05).filter((hour) =>
    coarse.some((open) => Math.abs(open - hour) < 1e-9)
      ? true
      : coarse.some((open) => Math.abs(open - hour) < 0.2 + 1e-9) && isOpen(hour),
  );
}
let measured = null;
/** Whole-window bands of the four legs (A with the lamp lit as it is met, the others with it out), measured once. */
const bands = () => {
  if (!measured) {
    const { a, b, c, d } = legs(fixture());
    measured = { a: legHours(a, ON), b: legHours(b, OFF), c: legHours(c, OFF), d: legHours(d, OFF) };
  }
  return measured;
};
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toGateA = walk([
  [-1, -0.5],
  [14, -0.5],
  [17, -1.5],
  [32.5, -1.5],
]);
const toR1 = walk([
  [-1, -0.5],
  [14, -0.5],
  [17, -1.5],
  [36, -1.5],
  [38, -1.5],
  [R1.x, R1.y],
]);
const toR2 = walk([
  [42.3, -1.5],
  [48, -1.5],
  [67.5, -1.5],
  [70.5, -1.5],
  [R2.x, R2.y],
]);
const toGateC = walk([
  [75.5, -0.5],
  [91, -0.5],
  [94, -1.5],
  [109.5, -1.5],
]);
const toR3 = walk([
  [75.5, -0.5],
  [91, -0.5],
  [94, -1.5],
  [112.5, -1.5],
  [114, -1.5],
  [R3.x, R3.y],
]);
// The mill court lane runs across the moon's light at hD, from the watch room's east door to the covered exit.
const LANE_FROM = { x: 120.5, y: -1.6 };
const LANE_TO = { x: 129.95, y: 4.02 };
const toExit = walk([
  [118, -1.6],
  [LANE_FROM.x, LANE_FROM.y],
  [LANE_TO.x, LANE_TO.y],
  [130.25, 4],
  [EXIT.x, EXIT.y],
]);
const toggle = { interact: LAMP_ID };
const solutionAt = (a, b, c, d) => [
  { advanceTo: a },
  ...toR1,
  { advanceTo: b },
  toggle,
  ...toR2,
  { rewindTo: c },
  ...toR3,
  { advanceTo: d },
  ...toExit,
];
const toShelter1 = [{ advanceTo: H_A }, ...toR1];
const toShelter2 = [...toShelter1, { advanceTo: H_B }, toggle, ...toR2];
const toShelter3 = [...toShelter2, { rewindTo: H_C }, ...toR3];
const spec = (stage, id) => stage.level.mechanisms.find((item) => item.id === id);
// One rotor without its hub and sails: plain blocks keep that mill's collider and shade (a raised buck floats on its
// post).
function withoutSails(stage, id) {
  const { x, y, w, d, h, z0, post } = spec(stage, id).body;
  const pieces = post
    ? [
        { id: `${id}-buck`, type: 'block', x, y, w, d, z0, h },
        { id: `${id}-post`, type: 'block', x, y, w: post, d: post, h: z0 },
      ]
    : [{ id: `${id}-body`, type: 'block', x, y, w, d, h }];
  return variantOf(stage, `no-sails-${id}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== id),
    structures: [...stage.level.structures, ...pieces],
  });
}
// Permanent geometry only: no sails or fabric, and both shutters forced open; callers exclude bar shade.
let bareFixture = null;
const bare = () =>
  (bareFixture ??= withoutSails(
    withoutSails(withoutMechanisms(fixture(), 'bare', [AWNING_A, AWNING_C, SHUTTER_A, SHUTTER_C]), LANDING_MILL),
    MILL,
  ));
/** Each sail's angle from the nearest horizontal, in degrees. */
const offFlat = (stage, id, hour) =>
  windmillBladeAnglesDegrees(spec(stage, id), hour).map((angle) => Math.min(angle % 90, 90 - (angle % 90)));
// A plain opaque block on a window wall's footprint: a valid closure control without a shutter schedule.
function withSolidWall(stage, windowId, shutterId) {
  const wall = stage.level.structures.find((item) => item.id === windowId);
  return variantOf(stage, 'solid-window', {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== shutterId),
    structures: stage.level.structures.map((item) =>
      item.id === windowId ? { id: windowId, type: 'block', x: wall.x, y: wall.y, w: wall.w, d: wall.d, h: wall.h } : item,
    ),
  });
}
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightKinds = (stage, hour, mask = OFF) =>
  getLighting(hour, stage.world.sky, mask ? stage.world.lamps.map((lamp) => ({ ...lamp, active: true })) : []).lights.map(
    (light) => light.kind,
  );
const closedAt = (stage, gateId, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === gateId);
const hourStep = (hour) => Math.round((hour - H0) * 60);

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

describe('Stage 18: The Royal Service Suite', () => {
  it('has exactly two gates, two awnings, two shuttered windows, two windmills, and one lit lamp', () => {
    const stage = fixture();
    const { level } = stage;
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(12 <= H0 && H0 < 18 && 18 < H_MAX && H_MAX < 24).toBe(true);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.mechanisms.map((item) => [item.id, item.type])).toEqual([
      [AWNING_A, 'awning'],
      [SHUTTER_A, 'shutter'],
      [GATE_A, 'gate'],
      [LANDING_MILL, 'windmill'],
      [AWNING_C, 'awning'],
      [SHUTTER_C, 'shutter'],
      [GATE_C, 'gate'],
      [MILL, 'windmill'],
    ]);
    // No clock hand (user decision, November 26, 2026): each mill's body carries its hub.
    expect(level.mechanisms.some((item) => item.type === 'clock-hand')).toBe(false);
    for (const id of [LANDING_MILL, MILL]) expect(spec(stage, id).body.h).toBeGreaterThan(spec(stage, id).hub.z);
    // The landing mill is a post mill: its sails turn just south of the buck's face, and the buck rides on its post.
    const landing = spec(stage, LANDING_MILL);
    expect(landing.axisDegrees).toBe(90);
    expect(Math.min(landing.body.w, landing.body.d)).toBeGreaterThanOrEqual(2.5);
    expect(landing.body.z0 < landing.hub.z && landing.hub.z < landing.body.h).toBe(true);
    expect(landing.hub.y - (landing.body.y + landing.body.d / 2)).toBeCloseTo(0.2, 9);
    for (const id of [AWNING_A, AWNING_C]) expect(spec(stage, id).posts).toBe('none');
    // Two axis-aligned, unrotated window walls with one opening each, each closed by its own shutter.
    const windows = level.structures.filter((item) => item.type === 'window-wall');
    expect(windows.map((item) => item.id)).toEqual([WINDOW_A, WINDOW_C]);
    for (const wall of windows) {
      expect(wall.openings).toHaveLength(1);
      expect(wall.rotationDegrees ?? 0).toBe(0);
    }
    expect(spec(stage, SHUTTER_A)).toEqual(expect.objectContaining({ wallId: WINDOW_A, opening: 0 }));
    expect(spec(stage, SHUTTER_C)).toEqual(expect.objectContaining({ wallId: WINDOW_C, opening: 0 }));
    // Each gate spans a doorway in a north-south partition, crossed along +x and pushing back to -x.
    for (const id of [GATE_A, GATE_C]) {
      expect(spec(stage, id).d).toBeGreaterThan(spec(stage, id).w);
      expect(spec(stage, id).pushTo).toBe('-x');
    }
    expect(level.lamps).toEqual([expect.objectContaining({ id: LAMP_ID, initiallyOn: true })]);
    const pillar = level.structures.find((item) => item.id === PILLAR);
    expect(pillar.h).toBeGreaterThan(level.lamps[0].h);
    expect(level.camera.mode).toBe('follow');
    // A final-sequence stage, but not the last: no ending data, reunion, or immunity.
    expect(level.ending).toBeUndefined();
    expect(level.rules).toEqual({ lethalLight: true });
  });

  it('solves by advancing, advancing, toggling once, rewinding, and advancing, ending with the lamp relit', () => {
    const stage = fixture();
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_B, H_C, H_D));
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([{ advanceTo: H_A }, { advanceTo: H_B }, toggle, { rewindTo: H_C }, { advanceTo: H_D }]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'died'].includes(event.type))).toBe(false);
    // One manual lamp-off event; the rewind at R2 prunes it without a second toggle event.
    const toggles = result.events.filter((event) => event.type === 'lampToggled');
    expect(toggles).toEqual([expect.objectContaining({ lampId: LAMP_ID, on: false })]);
    expect(toggles[0].hour).toBeCloseTo(H_B, 9);
    expect(result.final.lampLog).toEqual([]);
    expect(result.session.lamps[0].active).toBe(true);
  });

  it('keeps exactly one celestial light at every tick, switching once at 18:00, plus the lamp only while lit', () => {
    const stage = fixture();
    let switches = 0;
    let previous = null;
    for (const hour of windowTicks(stage)) {
      const kind = hour < 18 - 1e-9 ? 'sun' : 'moon';
      expect(lightKinds(stage, hour)).toEqual([kind]);
      if (previous && previous !== kind) {
        switches++;
        expect(hour).toBeCloseTo(18, 9);
      }
      previous = kind;
    }
    expect(switches).toBe(1);
    expect(lightKinds(stage, H_B, ON)).toEqual(['moon', 'lamp']);
    for (const [target, kind] of [
      [H_A, 'sun'],
      [H_B, 'moon'],
      [H_C, 'moon'],
      [H_D, 'moon'],
    ]) {
      for (const at of [target - 0.25, target + 0.25]) expect(lightKinds(stage, at)).toEqual([kind]);
    }
  });

  it('starts closed, retracted, open, and lit, with each gate opening before its shutter closes', () => {
    const stage = fixture();
    for (const [awningId, shutterId, gateId, target] of [
      [AWNING_A, SHUTTER_A, GATE_A, H_A],
      [AWNING_C, SHUTTER_C, GATE_C, H_C],
    ]) {
      const [awning, shutter, gate] = [awningId, shutterId, gateId].map((id) => spec(stage, id));
      expect([isGateOpen(gate, H0), awningExtent(awning, H0), isShutterClosed(shutter, H0)]).toEqual([false, 0, false]);
      // The fabric's full plateau holds the target margins and the gate's closed-but-shaded witness after it.
      const plateau = [awning.openFrom + awning.transitionHours, awning.openTo - awning.transitionHours];
      expect(plateau[0] <= Math.min(gate.openFrom, target - 0.25) && gate.openTo < plateau[1]).toBe(true);
      // The gate opens before the shutter closes and closes again while the shutter is still closed.
      expect(gate.openFrom < shutter.closeFrom && shutter.closeFrom < target - 0.25).toBe(true);
      expect(target + 0.25 < gate.openTo && gate.openTo < shutter.closeTo).toBe(true);
      for (const hour of [target - 0.25, target, target + 0.25]) {
        expect([isShutterClosed(shutter, hour), isGateOpen(gate, hour), awningExtent(awning, hour)], `${hour}`).toEqual([
          true,
          true,
          1,
        ]);
      }
    }
    expect(spec(stage, AWNING_A).openTo).toBeLessThan(18);
    expect(spec(stage, AWNING_C).openFrom).toBeGreaterThan(18);
  });

  it('orders the whole-window bands BA before sunset before BC before BB before BD, each target ±0.25 h inside', () => {
    const { a: bandA, b: bandB, c: bandC, d: bandD } = bands();
    for (const band of [bandA, bandB, bandC, bandD]) expect(contiguous(band) && band.length > 0).toBe(true);
    expect(H0).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(18);
    expect(18).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandD));
    expect(Math.max(...bandD)).toBeLessThan(H_MAX);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
    // Each gated leg opens only inside its shutter closure and gate opening; B never opens with the lamp lit.
    const stage = fixture();
    for (const [band, shutterId, gateId] of [
      [bandA, SHUTTER_A, GATE_A],
      [bandC, SHUTTER_C, GATE_C],
    ]) {
      for (const hour of band) {
        expect(isShutterClosed(spec(stage, shutterId), hour) && isGateOpen(spec(stage, gateId), hour), `${hour}`).toBe(true);
      }
    }
    expect(legHours(legs(stage).b, ON)).toEqual([]);
  });

  it('has no frozen-clock route at any sampled hour with the lamp lit or off', () => {
    const stage = fixture();
    expect(openHours(stage, 0.1, ON)).toEqual([]);
    expect(openHours(stage, 0.1, OFF)).toEqual([]);
  });

  it(
    'reaches R2 forward-only with the lamp out for good, but cannot go on to R3 from there without rewinding',
    () => {
      const { a, b, c, d } = legs(fixture());
      const supply = searchTimeExpanded(a, { ...SEARCH, lampMask: OFF, forwardOnly: true, hourMax: 17 });
      expect(supply.found).toBe(true);
      const landing = searchTimeExpanded(b, {
        ...SEARCH,
        lampMask: OFF,
        forwardOnly: true,
        startHour: supply.path.at(-1).hour,
      });
      expect(landing.found).toBe(true);
      const reached = landing.path.at(-1).hour;
      // R2 is reached after the loggia band and no later than hB, so going on forward from there covers hB too.
      expect(reached).toBeGreaterThan(Math.max(...bands().c));
      expect(reached).toBeLessThanOrEqual(H_B);
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: reached }).found).toBe(false);
      // The relaxed rewinding control succeeds from the same hour and then reaches the exit.
      const loggia = searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, startHour: reached });
      expect(loggia.found).toBe(true);
      expect(loggia.path.at(-1).hour).toBeLessThan(reached);
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, startHour: loggia.path.at(-1).hour }).found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot finish the whole stage forward-only with the lamp out for good, while rewinding can',
    () => {
      // One search over the whole stage and window, not just per sector, in the all-lamps-off relaxation.
      const stage = fixture();
      expect(searchTimeExpanded(stage, { ...SEARCH, lampMask: OFF, forwardOnly: true }).found).toBe(false);
      const relaxed = searchTimeExpanded(stage, { ...SEARCH, lampMask: OFF });
      expect(relaxed.found).toBe(true);
      // The rewinding control does turn the clock back somewhere on its way to the exit.
      expect(relaxed.path.some((node, index) => index > 0 && node.hour < relaxed.path[index - 1].hour)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot finish in daylight only or at night only, even with the lamp out for good',
    () => {
      const { a, b, c, d } = legs(fixture());
      expect(searchTimeExpanded(b, { ...SEARCH, lampMask: OFF, hourMax: 18 - 1 / 60 }).found).toBe(false);
      expect(searchTimeExpanded(a, { ...SEARCH, lampMask: OFF, hourMin: 18 }).found).toBe(false);
      // Even rewinding, the loggia is closed from b0 on and the mill court up to b1, every recurrence included.
      const { b: bandB } = bands();
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, hourMin: Math.min(...bandB) }).found).toBe(false);
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, hourMax: Math.max(...bandB) }).found).toBe(false);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs the lamp off: held lit, the windmill landing never opens even rewinding, while a real toggle opens it',
    () => {
      const { b } = legs(fixture());
      // The lamp-off control is the forward-only landing search above; here the lamp stays lit at every hour.
      expect(searchTimeExpanded(b, { ...SEARCH, lampMask: ON }).found).toBe(false);
      const toggled = searchTimeExpanded(b, { ...SEARCH, startHour: H_A, forwardOnly: true, toggleLamps: true });
      expect(toggled.found).toBe(true);
      expect([toggled.path[0].lampMask, toggled.path.at(-1).lampMask]).toEqual([ON, OFF]);
      const held = replaySolution(fixture(), { solution: [...toShelter1, { advanceTo: H_B }, ...toR2] });
      expect(held.died).toBe(true);
      expect(held.failure.hour).toBeCloseTo(H_B, 9);
      expect(sampleWorld(fixture(), H_B, ON).isSafe(IN_POOL)).toBe(false);
      expect(sampleWorld(fixture(), H_B, OFF).isSafe(IN_POOL)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps every refuge and gate landing safe at every tick without crossing occluders, shutters open', () => {
    // A lit lamp only adds light, so safety with it lit covers both lamp states.
    const stage = bare();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, ON, { excludeRoles: BAR_ROLES });
      for (const point of [START, LANDING_A, R1, R2, LANDING_C, R3, E_INSIDE]) {
        expect(sample.isSafe(point), `${point.x},${point.y}@${hour}`).toBe(true);
      }
    }
  });

  // The porch's real clock sweep is the shared level contract's start check.
  it.each([
    ['switch nook', R1],
    ['linen lodge', R2],
    ['watch room', R3],
    ['covered exit', E_INSIDE],
  ])('survives a real hold across sunset both ways at the %s with the lamp lit', (_name, point) => {
    const result = replaySolution(variantOf(bare(), 'hold', { start: point }), {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }],
    });
    expect(result.died).toBe(false);
    expect(result.session.lamps[0].active).toBe(true);
  });

  it('puts every safe, clear interaction point in the pillar shadow, where the lamp would otherwise kill', () => {
    const stage = fixture();
    const noPillar = withoutPieces(stage, 'without-pillar', [PILLAR]);
    const reachable = [];
    for (const hour of [H0, H_A, 18, H_B, H_MAX]) {
      const sample = sampleWorld(stage, hour, ON);
      const exposed = sampleWorld(noPillar, hour, ON);
      for (let x = POST.x - LAMP.interactRadius; x <= POST.x + LAMP.interactRadius; x += 0.25) {
        for (let y = POST.y - LAMP.interactRadius; y <= POST.y + LAMP.interactRadius; y += 0.25) {
          if (findInteractableLamp(stage.world.lamps, { x, y })?.id !== LAMP_ID || !isOpenAt(sample, x, y)) continue;
          reachable.push({ x, y });
          expect(exposed.isSafe({ x, y }), `${x},${y}@${hour}`).toBe(false);
        }
      }
    }
    const ys = reachable.map((point) => point.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(2);
    expect(findInteractableLamp(stage.world.lamps, R1)?.id).toBe(LAMP_ID);
    // No remote switch: every other refuge, the B checkpoints, and the exit are out of reach.
    for (const point of [START, LANDING_A, IN_POOL, ON_B, R2, R3, EXIT, E_INSIDE]) {
      expect(findInteractableLamp(stage.world.lamps, point)).toBe(null);
    }
  });

  it('shields the switch nook from the lit lamp only with the pillar, with a lamp-off survival control', () => {
    const noPillar = withoutPieces(fixture(), 'without-pillar', [PILLAR]);
    for (const hour of [H_A, H_B]) {
      expect(sampleWorld(noPillar, hour, ON).isSafe(R1), `${hour}`).toBe(false);
      expect(sampleWorld(noPillar, hour, OFF).isSafe(R1), `${hour}`).toBe(true);
    }
    expect(replaySolution(noPillar, { solution: toShelter1 }).died).toBe(true);
    const off = variantOf(noPillar, 'pillar-lamp-off', {
      lamps: fixture().level.lamps.map((lamp) => ({ ...lamp, initiallyOn: false })),
    });
    expect(replaySolution(off, { solution: toShelter1 }).died).toBe(false);
  });

  it('prunes the toggle at R2, outside the lamp disk, relighting it safely behind the creature', () => {
    const stage = fixture();
    const radius = stage.level.lamps[0].radius;
    const after = [R2, ...toR3, ...toExit].map((point) => (point.walkTo ? { x: point.walkTo[0], y: point.walkTo[1] } : point));
    for (const point of after) expect(Math.hypot(point.x - POST.x, point.y - POST.y)).toBeGreaterThan(radius + 1);
    const pruned = replaySolution(stage, { solution: [...toShelter2, { rewindTo: H_C }] });
    expect(pruned.died).toBe(false);
    expect(pruned.final.lampLog).toEqual([]);
    expect(pruned.session.lamps[0].active).toBe(true);
    expect(pruned.events.filter((event) => event.type === 'lampToggled')).toHaveLength(1);
    // The exposed control: the same rewind while standing in the pool kills under the relit lamp.
    const exposed = replaySolution(stage, {
      solution: [...toShelter1, { advanceTo: H_B }, toggle, ...toR2.slice(0, 1), { walkTo: [IN_POOL.x, IN_POOL.y] }, { rewindTo: H_C }],
    });
    expect(exposed.died).toBe(true);
    expect(exposed.failure.hour).toBeCloseTo(H_B - 1 / 60, 9);
  });

  it('keeps the toggle when rewinding exactly to its step and drops it one step earlier, without replaying it', () => {
    const stage = fixture();
    const base = [...toShelter1, { advanceTo: H_B }, toggle, { advanceTo: 21.5 }];
    const exact = replaySolution(stage, { solution: [...base, { rewindTo: H_B }] });
    expect(exact.died).toBe(false);
    expect(exact.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(H_B) }]);
    expect(exact.session.lamps[0].active).toBe(false);
    const before = replaySolution(stage, { solution: [...base, { rewindTo: H_B - 1 / 60 }] });
    expect(before.died).toBe(false);
    expect(before.final.lampLog).toEqual([]);
    expect(before.session.lamps[0].active).toBe(true);
    const again = replaySolution(stage, { solution: [...base, { rewindTo: H_B - 1 / 60 }, { advanceTo: 21.5 }] });
    expect(again.final.lampLog).toEqual([]);
    expect(again.session.lamps[0].active).toBe(true);
    expect(again.events.filter((event) => event.type === 'lampToggled')).toHaveLength(1);
  });

  it('recovers at R1 from an early rewind after the toggle by turning the lamp off again at a useful hour', () => {
    const result = replaySolution(fixture(), {
      solution: [...toShelter1, { advanceTo: H_B }, toggle, { rewindTo: 19 }, { advanceTo: H_B }, toggle, ...toR2,
        { rewindTo: H_C }, ...toR3, { advanceTo: H_D }, ...toExit],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([]);
    expect(result.events.filter((event) => event.type === 'lampToggled')).toHaveLength(2);
  });

  it(
    'needs both fabrics and the sails of each mill: removing each closes its leg and the real route',
    () => {
      const stage = fixture();
      for (const [variant, key, target, from, steps] of [
        [withoutMechanisms(stage, 'no-supply-fabric', [AWNING_A]), 'a', H_A, START, toR1],
        [withoutSails(stage, LANDING_MILL), 'b', H_B, R1, toR2],
        [withoutMechanisms(stage, 'no-linen-fabric', [AWNING_C]), 'c', H_C, R2, toR3],
        [withoutSails(stage, MILL), 'd', H_D, R3, toExit],
      ]) {
        const leg = legs(variant)[key];
        expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: OFF }).found, key).toBe(false);
        expect(routeOpen(legs(stage)[key], target, OFF), `${key} control`).toBe(true);
        // Support colliders stay: the facades, the landing mill's post, and the court mill's body.
        expect(sampleWorld(leg, target).colliders.length, key).toBe(sampleWorld(legs(stage)[key], target).colliders.length);
        const lampOff = variantOf(variant, 'from', {
          start: from,
          lamps: stage.level.lamps.map((lamp) => ({ ...lamp, initiallyOn: false })),
        });
        const result = replaySolution(lampOff, { solution: [{ advanceTo: target }, ...steps] });
        expect([result.completed, result.died], key).toEqual([false, true]);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('lets each rotating shadow cross its leg only around its own target, frozen with the clock', () => {
    const stage = fixture();
    // The landing sails lie flat along the landing at hB and the court sails flat across the lane at hD; each pair
    // stands well off flat at the other's target.
    expect(offFlat(stage, LANDING_MILL, H_B).every((angle) => angle < 1e-9)).toBe(true);
    expect(offFlat(stage, LANDING_MILL, H_D).every((angle) => angle > 10)).toBe(true);
    expect(offFlat(stage, LANDING_MILL, H_C).every((angle) => angle > 10)).toBe(true);
    expect(offFlat(stage, MILL, H_D).every((angle) => angle < 1e-9)).toBe(true);
    expect(offFlat(stage, MILL, H_B).every((angle) => angle > 10)).toBe(true);
    // Each crossing checkpoint is lit with the lamp out at every other target hour.
    for (const [point, own] of [
      [ON_TERRACE_A, H_A],
      [ON_B, H_B],
      [ON_TERRACE_C, H_C],
      [ON_D, H_D],
    ]) {
      for (const hour of [H_A, H_B, H_C, H_D].filter((value) => value !== own)) {
        expect(sampleWorld(stage, hour, OFF).isSafe(point), `${point.x}@${hour}`).toBe(false);
      }
      expect(sampleWorld(stage, own, OFF).isSafe(point), `${point.x}@${own}`).toBe(true);
    }
  });

  it('keeps each window wall a full collider whose closed shutter adds only an occluder', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'shutters-open', [SHUTTER_A, SHUTTER_C]);
    const box = (part) => [part.structureId, part.x, part.y, part.w, part.d];
    for (const [id, hour] of [
      [WINDOW_A, H_A],
      [WINDOW_C, H_C],
    ]) {
      const wall = stage.level.structures.find((item) => item.id === id);
      const sample = sampleWorld(stage, hour);
      expect(sample.colliders.filter((part) => part.structureId === id).map(box)).toEqual([[id, wall.x, wall.y, wall.w, wall.d]]);
      expect(sample.colliders.map(box)).toEqual(sampleWorld(open, hour).colliders.map(box));
    }
  });

  it.each([
    ['solar', 'a', SHUTTER_A, GATE_A, WINDOW_A, IN_BEAM_A, H_A, START, toR1],
    ['lunar', 'c', SHUTTER_C, GATE_C, WINDOW_C, IN_BEAM_C, H_C, R2, toR3],
  ])(
    'needs the %s shutter: forced open, its beam blocks the leg through the whole gate opening and the search',
    (_name, key, shutterId, gateId, windowId, beam, target, from, steps) => {
      const stage = fixture();
      const gate = spec(stage, gateId);
      const forced = legs(withoutMechanisms(stage, 'forced', [shutterId, gateId]))[key];
      for (let hour = gate.openFrom; hour < gate.openTo; hour += 1 / 60) {
        expect(routeOpen(forced, hour, OFF), `${hour}`).toBe(false);
      }
      const open = withoutMechanisms(stage, 'open', [shutterId]);
      expect(searchTimeExpanded(legs(open)[key], { ...SEARCH, lampMask: OFF }).found).toBe(false);
      const lampOff = variantOf(open, 'from', {
        start: from,
        lamps: stage.level.lamps.map((lamp) => ({ ...lamp, initiallyOn: false })),
      });
      expect(replaySolution(lampOff, { solution: [{ advanceTo: target }, ...steps] }).died).toBe(true);
      // The beam is lit while the shutter is open; an opaque wall instead opens the leg as soon as the gate opens.
      expect(sampleWorld(open, target).isSafe(beam)).toBe(false);
      expect(sampleWorld(stage, target).isSafe(beam)).toBe(true);
      expect(routeOpen(legs(withSolidWall(stage, windowId, shutterId))[key], gate.openFrom + 0.05, OFF)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it.each([
    ['solar', 'a', SHUTTER_A, GATE_A, IN_BEAM_A, 15.05, 15.95],
    ['lunar', 'c', SHUTTER_C, GATE_C, IN_BEAM_C, 19.35, 20.05],
  ])(
    'needs the %s gate: forced closed it blocks the leg; open-but-lit and closed-but-shaded witnesses',
    (_name, key, shutterId, gateId, beam, openLit, closedShaded) => {
      const stage = fixture();
      const closed = legs(withGateClosed(stage, 'closed', gateId))[key];
      expect(searchTimeExpanded(closed, { ...SEARCH, lampMask: OFF }).found).toBe(false);
      const leg = legs(stage)[key];
      const open = legs(withoutMechanisms(stage, 'gate-open', [gateId]))[key];
      // Open but lit: the gate is open while the shutter is not yet closed, so the beam crosses the gallery.
      expect(closedAt(stage, gateId, openLit)).toBe(false);
      expect(isShutterClosed(spec(stage, shutterId), openLit)).toBe(false);
      expect(sampleWorld(stage, openLit).isSafe(beam)).toBe(false);
      expect(routeOpen(leg, openLit, OFF)).toBe(false);
      // Closed but otherwise shaded: forcing the gate open reopens the leg.
      expect(closedAt(stage, gateId, closedShaded)).toBe(true);
      expect(isShutterClosed(spec(stage, shutterId), closedShaded)).toBe(true);
      expect(routeOpen(leg, closedShaded, OFF)).toBe(false);
      expect(routeOpen(open, closedShaded, OFF)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('lands every push of both gates on a permanently sheltered, clear spot west of its bars', () => {
    const stage = fixture();
    const shelter = bare();
    const targets = [];
    for (const [gateId, hour] of [
      [GATE_A, H_A],
      [GATE_C, H_C],
    ]) {
      const gate = spec(stage, gateId);
      const open = sampleWorld(stage, hour);
      const reachable = gatePushProbes(gate, gate.openTo).filter(({ from }) =>
        open.colliders.every(
          (part) => Math.abs(from.x - part.x) >= part.w / 2 + 0.7 || Math.abs(from.y - part.y) >= part.d / 2 + 0.7,
        ),
      );
      expect(reachable.length).toBeGreaterThan(0);
      const landings = [...new Map(reachable.map(({ to }) => [`${to.x},${to.y}`, to])).values()];
      for (const to of landings) expect(to.x).toBeLessThan(gate.x);
      targets.push(...landings);
    }
    for (const at of windowTicks(shelter)) {
      const sample = sampleWorld(shelter, at, ON, { excludeRoles: BAR_ROLES });
      for (const to of targets) expect(isOpenAt(sample, to.x, to.y), `${to.x},${to.y}@${at}`).toBe(true);
    }
  });

  it.each([
    ['solar', 'advancing', [{ advanceTo: H_A }, ...toGateA, { walkTo: [34.25, -1.5] }, { advanceTo: 16.5, expectPush: true }]],
    ['solar', 'rewinding', [{ advanceTo: H_A }, ...toGateA, { walkTo: [34.25, -1.5] }, { rewindTo: 14.5, expectPush: true }]],
    [
      'lunar',
      'advancing',
      [...toShelter2, { rewindTo: H_C }, ...toGateC, { walkTo: [111.25, -1.5] }, { advanceTo: 20.5, expectPush: true }],
    ],
    [
      'lunar',
      'rewinding',
      [...toShelter2, { rewindTo: H_C }, ...toGateC, { walkTo: [111.25, -1.5] }, { rewindTo: 19.1, expectPush: true }],
    ],
  ])('pushes once to the sheltered landing when the %s gate closes on the creature %s', (_gate, _name, solution) => {
    const result = replaySolution(fixture(), { solution });
    expect(result.died).toBe(false);
    const pushes = result.events.filter((event) => event.type === 'pushed');
    expect(pushes).toHaveLength(1);
    expect(pushes[0].to.x).toBeLessThan(pushes[0].from.x);
  });

  it.each([
    ['the supply terrace before the fabric unrolls', [{ advanceTo: 14.5 }, ...toR1], 14.5, ['sun']],
    ['the solar beam before the shutter closes', [{ advanceTo: 15.05 }, ...toR1], 15.05, ['sun']],
    ['the lamp pool while the lamp is lit', [...toShelter1, { advanceTo: H_B }, ...toR2], H_B, ['moon']],
    ['the windmill landing before the sails lie flat', [...toShelter1, { advanceTo: 20.1 }, toggle, ...toR2], 20.1, ['moon']],
    ['the linen terrace without rewinding', [...toShelter2, ...toR3], H_B, ['moon']],
    ['the lunar beam before the shutter closes', [...toShelter2, { rewindTo: 19.35 }, ...toR3], 19.35, ['moon']],
    ['the mill court at the loggia hour', [...toShelter3, ...toExit], H_C, ['moon']],
  ])('dies on %s', (_name, solution, hour, kinds) => {
    const stage = fixture();
    const lethal = replaySolution(stage, { solution });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual(kinds);
  });

  it.each([
    ['porch doorway', 'x', [-2, 1.5], [-3, 2.5], H_A, ON],
    ['supply terrace', 'x', [1, 14], [-2.8, 1.8], H_A, ON],
    ['supply terrace to solar gallery junction', 'x', [14, 19], [-3.3, 0.8], H_A, ON],
    ['solar gallery', 'x', [17, 33], [-3.3, 0.3], H_A, ON],
    ['first gate doorway', 'x', [32, 37], [-3.7, 0.7], H_A, ON],
    ['switch room to windmill landing door', 'x', [43, 50], [-3.3, 0.8], H_B, OFF],
    ['windmill landing', 'x', [48, 67], [-3.3, 0.8], H_B, OFF],
    ['linen lodge west doorway', 'x', [66, 71], [-3.75, 1.25], H_B, OFF],
    ['linen lodge east doorway', 'x', [75, 79], [-2.5, 2.5], H_C, OFF],
    ['linen terrace', 'x', [79, 91], [-2.8, 1.8], H_C, OFF],
    ['linen terrace to lunar gallery junction', 'x', [91, 96], [-3.3, 0.8], H_C, OFF],
    ['lunar gallery', 'x', [95, 110], [-3.3, 0.3], H_C, OFF],
    ['second gate doorway', 'x', [109, 114], [-3.7, 0.7], H_C, OFF],
    ['watch room east doorway', 'x', [117.5, 121], [-3.9, 0.7], H_D, OFF],
    ['covered exit west doorway', 'x', [129.5, 133], [1.5, 6.5], H_D, OFF],
  ])('keeps the %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h, mask) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at, mask), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the diagonal mill court lane 3 units wide at the target and its margins', () => {
    for (const at of [H_D - 0.25, H_D, H_D + 0.25]) {
      const sample = sampleWorld(fixture(), at, OFF);
      expect(segmentWidth(sample, LANE_FROM, LANE_TO, [-4, 4]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes the whole stage in all sixteen ±0.25 h target combinations without a push', () => {
    const stage = fixture();
    for (let mask = 0; mask < 16; mask++) {
      const hours = [H_A, H_B, H_C, H_D].map((value, k) => value + ((mask >> k) & 1 ? 0.25 : -0.25));
      const result = replaySolution(stage, { solution: solutionAt(...hours) });
      expect(result.completed, `${hours} ${JSON.stringify(result.failure)}`).toBe(true);
      expect(result.died, `${hours}`).toBe(false);
      expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
      expect(result.final.lampLog).toEqual([]);
    }
  });

  it('recovers from overshoots and wrong-way clock moves at every refuge', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 16.5 },
        { rewindTo: H_A },
        ...toR1,
        { advanceTo: 22.5 },
        { rewindTo: H_B },
        toggle,
        ...toR2,
        { rewindTo: 18.5 },
        { advanceTo: H_C },
        ...toR3,
        { advanceTo: H_MAX },
        { rewindTo: H_D },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('resets the whole stage, its lamp, and its log after a restart on the windmill landing side', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: toShelter2 }).session;
    expect(session.lampLog).toHaveLength(1);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps[0].active).toBe(true);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
    for (const gateId of [GATE_A, GATE_C]) {
      expect(session.mechanisms.colliders.some((part) => part.structureId === gateId)).toBe(true);
    }
  });

  it('ignores an interact press at the start, out of the lamp post reach', () => {
    const stage = fixture();
    const { session, events } = stepSession(
      replaySolution(stage, { solution: [] }).session,
      { ...idle, interact: true },
      FIXED_STEP_SECONDS,
      stage.world,
    );
    expect(events.some((event) => event.type === 'lampToggled')).toBe(false);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps[0].active).toBe(true);
  });

  it('meets the Stage 10+ scale contract against the first nine stages with four sectors', () => {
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
    const centers = Object.values(SECTORS).map((box) => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }));
    expect(routeLength(centers)).toBeGreaterThanOrEqual(span);
  });
});
