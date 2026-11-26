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

const fixture = () => loadRegisteredLevel('royal-observatory');
const H0 = 22.5;
const H_MAX = 31.2;
const SUNRISE = 30;
// Canonical clock: advance hA, rewind hB (L1 off), advance hC, rewind hD (L2 off), advance hE past sunrise.
const H_A = 25.6;
const H_B = 23.1;
const H_C = 26.85;
const H_D = 24.35;
const H_E = 30.75;
// Lamp masks: bit 0 lights L1 (chamber lamp), bit 1 lights L2 (observatory lamp).
const ALL = 3;
const L1_ONLY = 1;
const L2_ONLY = 2;
const OFF = 0;
const L1 = 'chamber-lamp';
const L2 = 'observatory-lamp';
// Two windmills: the landing mill's sails shade sector A, the gallery mill's sails sector C.
const MILL_A = 'landing-mill';
const MILL = 'mill';
const KEEP = 'dawn-keep';
const PILLAR_1 = 'chamber-switch-pillar';
const PILLAR_2 = 'observatory-switch-pillar';
// Sector A: landing sail moon shadow, lunar chamber window and gate. Sector C: sail moon shadow, lunar gallery window and gate.
const SHUTTER_A = 'chamber-shutter';
const GATE_A = 'chamber-gate';
const WINDOW_A = 'chamber-window';
const SHUTTER_C = 'observatory-shutter';
const GATE_C = 'observatory-gate';
const WINDOW_C = 'observatory-window';
// Sector B and D fabrics.
const AWNING_B = 'drying-awning';
const AWNING_D = 'roof-walk-awning';
const BAR_ROLES = ['gate-bar', 'gate-rail'];
const START = { x: -1.25, y: 3.3 };
// R1 and R3 are the switch nooks: shielded from their lamps by the pillars and within reach of their posts.
const R1 = { x: 48.3, y: 2 };
const R2 = { x: 81.5, y: 3.25 };
const R3 = { x: 131.3, y: 2 };
const R4 = { x: 159.5, y: 3.25 };
const EXIT = { x: 171.03, y: 25 };
// The covered exit's back corner, away from its north doorway.
const X_INSIDE = { x: 175.8, y: 29.8 };
const POST_1 = { x: 50.5, y: 2 };
const POST_2 = { x: 133.5, y: 2 };
// The dark galleries end just west of each gate, where its pushes land.
const LANDING_A = { x: 39.4, y: -1.5 };
const LANDING_C = { x: 122.4, y: -1.5 };
// Required checkpoints on each crossing, lit outside their own condition.
const ON_A = { x: 12.5, y: -1 };
const IN_BEAM_A = { x: 27, y: -3.2 };
const IN_POOL_1 = { x: 54, y: -0.5 };
const ON_B = { x: 64, y: -0.5 };
const ON_C = { x: 89, y: -1.5 };
const IN_BEAM_C = { x: 106, y: -3.2 };
const IN_POOL_2 = { x: 137, y: -0.5 };
const ON_D = { x: 147, y: -0.5 };
const ON_E = { x: 172, y: 10 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -8.5, maxX: 53.5, minY: -10, maxY: 5 },
  b: { minX: 40, maxX: 83.5, minY: -5, maxY: 5 },
  c: { minX: 74.5, maxX: 136, minY: -5, maxY: 5 },
  d: { minX: 123, maxX: 166.5, minY: -5, maxY: 5 },
  e: { minX: 157.5, maxX: 179.5, minY: -5, maxY: 31.5 },
};
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, R3), SECTORS.c),
  d: sector(legOf(stage, R3, R4), SECTORS.d),
  e: sector(legOf(stage, R4, EXIT), SECTORS.e),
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
/** Whole-window bands of the five legs, each with the lamps as the canonical route meets them, measured once. */
const bands = () => {
  if (!measured) {
    const { a, b, c, d, e } = legs(fixture());
    measured = {
      a: legHours(a, ALL),
      b: legHours(b, L2_ONLY),
      c: legHours(c, L2_ONLY),
      d: legHours(d, OFF),
      e: legHours(e, OFF),
    };
  }
  return measured;
};
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toGateA = walk([
  [-1, -1.5],
  [17, -1.5],
  [18, -1.5],
  [39.4, -1.5],
]);
const toR1 = walk([
  [-1, -1.5],
  [17, -1.5],
  [18, -1.5],
  [42, -1.5],
  [44, -1.5],
  [R1.x, R1.y],
]);
const toR2 = walk([
  [48.3, -0.5],
  [54, -0.5],
  [73.5, -0.5],
  [76.5, -0.5],
  [R2.x, R2.y],
]);
const toGateC = walk([
  [81.5, -1.5],
  [84, -1.5],
  [94, -1.5],
  [96, -1.5],
  [122.4, -1.5],
]);
const toR3 = walk([
  [81.5, -1.5],
  [84, -1.5],
  [94, -1.5],
  [96, -1.5],
  [125, -1.5],
  [127, -1.5],
  [R3.x, R3.y],
]);
const toR4 = walk([
  [131.3, -0.5],
  [137, -0.5],
  [156.5, -0.5],
  [159.5, -0.5],
  [R4.x, R4.y],
]);
// The solar court lane runs down the keep's sunrise shadow, from the lodge's east doorstep to the covered exit.
const LANE_FROM = { x: 173, y: -1.5 };
const LANE_TO = { x: 171.08, y: 20.5 };
const toExit = walk([
  [164.5, -1.5],
  [LANE_FROM.x, LANE_FROM.y],
  [LANE_TO.x, LANE_TO.y],
  [171.03, 22.5],
  [EXIT.x, EXIT.y],
]);
const toggle1 = { interact: L1 };
const toggle2 = { interact: L2 };
const solutionAt = (a, b, c, d, e) => [
  { advanceTo: a },
  ...toR1,
  { rewindTo: b },
  toggle1,
  ...toR2,
  { advanceTo: c },
  ...toR3,
  { rewindTo: d },
  toggle2,
  ...toR4,
  { advanceTo: e },
  ...toExit,
];
const toShelter1 = [{ advanceTo: H_A }, ...toR1];
const toShelter2 = [...toShelter1, { rewindTo: H_B }, toggle1, ...toR2];
const toShelter3 = [...toShelter2, { advanceTo: H_C }, ...toR3];
const toShelter4 = [...toShelter3, { rewindTo: H_D }, toggle2, ...toR4];
// The canonical prefixes up to each refuge are replayed once; their immutable sessions branch into later checks.
const SHELTERS = [toShelter4, toShelter3, toShelter2, toShelter1];
const shelterRuns = new Map();
/** Replays steps on the stage from its start, continuing from a cached canonical refuge prefix when one leads them. */
function replayCanonical(steps) {
  const stage = fixture();
  const prefix = SHELTERS.find(
    (shelter) => shelter.length <= steps.length && JSON.stringify(steps.slice(0, shelter.length)) === JSON.stringify(shelter),
  );
  if (!prefix) return replaySolution(stage, { solution: steps });
  let base = shelterRuns.get(prefix);
  if (!base) shelterRuns.set(prefix, (base = replaySolution(stage, { solution: prefix })));
  const rest = replaySolution(stage, { solution: steps.slice(prefix.length), session: base.session });
  return {
    ...rest,
    events: [...base.events, ...rest.events],
    hourTrace: [...base.hourTrace, ...rest.hourTrace],
    failure: rest.failure && { ...rest.failure, stepIndex: rest.failure.stepIndex + prefix.length },
  };
}
const spec = (stage, id) => stage.level.mechanisms.find((item) => item.id === id);
const lampsOff = (stage, ids) =>
  stage.level.lamps.map((lamp) => (ids.includes(lamp.id) ? { ...lamp, initiallyOn: false } : lamp));
// A rotor without its hub and sails: a plain block keeps the mill body's collider and shade.
function withoutSails(stage, millId) {
  const { body } = spec(stage, millId);
  return variantOf(stage, `no-sails-${millId}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== millId),
    structures: [...stage.level.structures, { id: `${millId}-body`, type: 'block', ...body }],
  });
}
// The keep without its shade: a shadowless chasm on its footprint keeps a collider of the same size.
function withoutKeepShade(stage) {
  const keep = stage.level.structures.find((item) => item.id === KEEP);
  const size = 2 * keep.radius;
  return variantOf(stage, 'no-keep-shade', {
    structures: stage.level.structures.map((item) =>
      item.id === KEEP ? { id: KEEP, type: 'chasm', x: keep.x, y: keep.y, w: size, d: size } : item,
    ),
  });
}
// Permanent geometry only: no fabric, sails, or keep shade, and both shutters forced open; callers
// exclude bar shade.
let bareFixture = null;
const bare = () =>
  (bareFixture ??= withoutKeepShade(
    withoutSails(withoutSails(withoutMechanisms(fixture(), 'bare', [AWNING_B, AWNING_D, SHUTTER_A, SHUTTER_C]), MILL_A), MILL),
  ));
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
  getLighting(
    hour,
    stage.world.sky,
    stage.world.lamps.map((lamp, index) => ({ ...lamp, active: Boolean(mask & (1 << index)) })),
  ).lights.map((light) => light.kind);
const closedAt = (stage, gateId, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === gateId);
const hourStep = (hour) => Math.round((hour - H0) * 60);
const toggles = (result) => result.events.filter((event) => event.type === 'lampToggled');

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

describe('Stage 19: The Royal Observatory', () => {
  it('has exactly two gates, two awnings, two shuttered windows, two windmills, no clock hand, and two lit lamps', () => {
    const stage = fixture();
    const { level } = stage;
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(18 < H0 && H0 < 24 && 30 < H_MAX && H_MAX < 36).toBe(true);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.mechanisms.map((item) => [item.id, item.type])).toEqual([
      [MILL_A, 'windmill'],
      [SHUTTER_A, 'shutter'],
      [GATE_A, 'gate'],
      [AWNING_B, 'awning'],
      [MILL, 'windmill'],
      [SHUTTER_C, 'shutter'],
      [GATE_C, 'gate'],
      [AWNING_D, 'awning'],
    ]);
    // Each mill carries its hub on its body: the hub sits on the body's south face, inside its width, below its top.
    for (const id of [MILL_A, MILL]) {
      const { hub, body } = spec(stage, id);
      expect(spec(stage, id).axisDegrees).toBe(90);
      expect(hub.y - (body.y + body.d / 2)).toBeLessThanOrEqual(1);
      expect(hub.y).toBeGreaterThan(body.y + body.d / 2 - 1e-9);
      expect(Math.abs(hub.x - body.x)).toBeLessThanOrEqual(body.w / 2);
      expect(hub.z).toBeLessThan(body.h);
    }
    for (const id of [AWNING_B, AWNING_D]) expect(spec(stage, id).posts).toBe('none');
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
    // Two initially lit lamps, each with its own separate pillar taller than the lamp.
    expect(level.lamps.map((lamp) => [lamp.id, lamp.initiallyOn])).toEqual([
      [L1, true],
      [L2, true],
    ]);
    for (const [pillarId, lamp] of [
      [PILLAR_1, level.lamps[0]],
      [PILLAR_2, level.lamps[1]],
    ]) {
      expect(level.structures.find((item) => item.id === pillarId).h).toBeGreaterThan(lamp.h);
    }
    // The dawn keep is a static tower: no third rotor.
    expect(level.structures.find((item) => item.id === KEEP).type).toBe('tower');
    expect(level.camera.mode).toBe('follow');
    // A final-sequence stage, but not the last: no ending data, reunion, or immunity.
    expect(level.ending).toBeUndefined();
    expect(level.rules).toEqual({ lethalLight: true });
  });

  it('solves by advancing, rewinding and toggling L1, advancing, rewinding and toggling L2, and advancing', () => {
    const stage = fixture();
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_B, H_C, H_D, H_E));
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([
      { advanceTo: H_A },
      { rewindTo: H_B },
      toggle1,
      { advanceTo: H_C },
      { rewindTo: H_D },
      toggle2,
      { advanceTo: H_E },
    ]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'died'].includes(event.type))).toBe(false);
    // Five clock segments with three reversals, read from the replayed hour trace.
    const directions = [];
    for (let index = 1; index < result.hourTrace.length; index++) {
      const delta = result.hourTrace[index] - result.hourTrace[index - 1];
      if (Math.abs(delta) < 1e-9) continue;
      const sign = Math.sign(delta);
      if (directions.at(-1) !== sign) directions.push(sign);
    }
    expect(directions).toEqual([1, -1, 1, -1, 1]);
    // Two manual lamp-off events; the second rewind keeps the first entry, so both survive to the exit.
    expect(toggles(result)).toEqual([
      expect.objectContaining({ lampId: L1, on: false }),
      expect.objectContaining({ lampId: L2, on: false }),
    ]);
    expect(toggles(result).map((event) => event.hour)).toEqual([H_B, H_D].map((hour) => expect.closeTo(hour, 9)));
    expect(result.final.lampLog).toEqual([
      { lampId: L1, step: hourStep(H_B) },
      { lampId: L2, step: hourStep(H_D) },
    ]);
    expect(result.session.lamps.map((lamp) => lamp.active)).toEqual([false, false]);
  });

  it('keeps exactly one celestial light at every tick, continuous over midnight and switching once at 30:00', () => {
    const stage = fixture();
    let switches = 0;
    let previous = null;
    for (const hour of windowTicks(stage)) {
      const kind = hour < SUNRISE - 1e-9 ? 'moon' : 'sun';
      expect(lightKinds(stage, hour), `${hour}`).toEqual([kind]);
      if (previous && previous !== kind) {
        switches++;
        expect(hour).toBeCloseTo(SUNRISE, 9);
      }
      previous = kind;
    }
    expect(switches).toBe(1);
    // Fixed ticks on both sides of midnight and sunrise, in unwrapped hours.
    for (const hour of [24 - 1 / 60, 24, 24 + 1 / 60, SUNRISE - 1 / 60]) expect(lightKinds(stage, hour)).toEqual(['moon']);
    for (const hour of [SUNRISE, SUNRISE + 1 / 60]) expect(lightKinds(stage, hour)).toEqual(['sun']);
    expect(lightKinds(stage, H_A, ALL)).toEqual(['moon', 'lamp', 'lamp']);
    for (const [target, kind] of [
      [H_A, 'moon'],
      [H_B, 'moon'],
      [H_C, 'moon'],
      [H_D, 'moon'],
      [H_E, 'sun'],
    ]) {
      for (const at of [target - 0.25, target + 0.25]) expect(lightKinds(stage, at)).toEqual([kind]);
    }
  });

  it('keeps the clock unwrapped through midnight and clamped at the declared maximum', () => {
    // Held in the dawn lodge, which stays dark at every tick, from the night start to the declared maximum.
    const lodge = variantOf(bare(), 'clamp', { start: R4 });
    const result = replaySolution(lodge, { solution: [{ advanceTo: H_MAX }] });
    expect(result.died).toBe(false);
    expect(result.final.hour).toBeCloseTo(H_MAX, 9);
    expect(result.hourTrace.every((hour, index) => index === 0 || hour > result.hourTrace[index - 1])).toBe(true);
    expect(result.hourTrace.some((hour) => hour > 24 && hour < 24.05)).toBe(true);
    // Holding advance at the bound keeps the clock at the declared maximum step.
    let { session } = result;
    for (let tick = 0; tick < 30; tick++) {
      session = stepSession(session, { ...idle, timeDirection: 1 }, FIXED_STEP_SECONDS, lodge.world).session;
    }
    expect(session.clock.step).toBe(Math.round((H_MAX - H0) * 60));
  });

  it('starts closed, retracted, open, and lit, with each gate opening before its shutter closes', () => {
    const stage = fixture();
    for (const [shutterId, gateId, target] of [
      [SHUTTER_A, GATE_A, H_A],
      [SHUTTER_C, GATE_C, H_C],
    ]) {
      const [shutter, gate] = [shutterId, gateId].map((id) => spec(stage, id));
      expect([isGateOpen(gate, H0), isShutterClosed(shutter, H0)]).toEqual([false, false]);
      // The gate opens before the shutter closes and closes again while the shutter is still closed.
      expect(gate.openFrom < shutter.closeFrom && shutter.closeFrom < target - 0.25).toBe(true);
      expect(target + 0.25 < gate.openTo && gate.openTo < shutter.closeTo).toBe(true);
      for (const hour of [target - 0.25, target, target + 0.25]) {
        expect([isShutterClosed(shutter, hour), isGateOpen(gate, hour)], `${hour}`).toEqual([true, true]);
      }
    }
    // Each fabric's full plateau holds its target margins.
    for (const [awningId, target] of [
      [AWNING_B, H_B],
      [AWNING_D, H_D],
    ]) {
      const awning = spec(stage, awningId);
      expect(awningExtent(awning, H0)).toBe(0);
      expect(awning.openFrom + awning.transitionHours <= target - 0.25).toBe(true);
      expect(target + 0.25 <= awning.openTo - awning.transitionHours).toBe(true);
      for (const hour of [target - 0.25, target, target + 0.25]) expect(awningExtent(awning, hour)).toBe(1);
    }
    expect(stage.world.lamps.map((lamp) => lamp.initiallyOn)).toEqual([true, true]);
  });

  it('orders the whole-window bands BB, BD, BA, BC, sunrise, BE, each target ±0.25 h inside', () => {
    const { a: bandA, b: bandB, c: bandC, d: bandD, e: bandE } = bands();
    for (const band of [bandA, bandB, bandC, bandD, bandE]) expect(contiguous(band) && band.length > 0).toBe(true);
    expect(H0).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandD));
    expect(Math.max(...bandD)).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(SUNRISE);
    expect(SUNRISE).toBeLessThan(Math.min(...bandE));
    expect(Math.max(...bandE)).toBeLessThan(H_MAX);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
      [bandE, H_E],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
    // Each gated leg opens only inside its shutter closure and gate opening.
    const stage = fixture();
    for (const [band, shutterId, gateId] of [
      [bandA, SHUTTER_A, GATE_A],
      [bandC, SHUTTER_C, GATE_C],
    ]) {
      for (const hour of band) {
        expect(isShutterClosed(spec(stage, shutterId), hour) && isGateOpen(spec(stage, gateId), hour), `${hour}`).toBe(true);
      }
    }
    // B never opens with L1 lit, and D never with L2 lit.
    expect(legHours(legs(stage).b, ALL)).toEqual([]);
    expect(legHours(legs(stage).d, L2_ONLY)).toEqual([]);
  });

  it('has no frozen-clock route at any sampled hour under any lamp mask', () => {
    const stage = fixture();
    for (const mask of [ALL, L1_ONLY, L2_ONLY, OFF]) expect(openHours(stage, 0.1, mask), `${mask}`).toEqual([]);
  });

  it(
    'reaches R1 forward-only, but cannot go on through B at hA or later, even with every lamp out for good',
    () => {
      const { a, b, c } = legs(fixture());
      const chamber = searchTimeExpanded(a, { ...SEARCH, lampMask: OFF, forwardOnly: true });
      expect(chamber.found).toBe(true);
      const reached = chamber.path.at(-1).hour;
      expect(reached).toBeGreaterThanOrEqual(Math.min(...bands().a));
      expect(searchTimeExpanded(b, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: reached }).found).toBe(false);
      expect(searchTimeExpanded(b, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: H_A }).found).toBe(false);
      // The relaxed rewinding control succeeds from the same hour and then goes on forward to R3.
      const loggia = searchTimeExpanded(b, { ...SEARCH, lampMask: OFF, startHour: reached });
      expect(loggia.found).toBe(true);
      expect(loggia.path.at(-1).hour).toBeLessThan(reached);
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: loggia.path.at(-1).hour }).found).toBe(
        true,
      );
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'reaches R3 forward-only from R2, but cannot go on to R4 from there without rewinding, lamps out for good',
    () => {
      const { c, d, e } = legs(fixture());
      const gallery = searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: H_B });
      expect(gallery.found).toBe(true);
      const reached = gallery.path.at(-1).hour;
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: reached }).found).toBe(false);
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: H_C }).found).toBe(false);
      const walkway = searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, startHour: reached });
      expect(walkway.found).toBe(true);
      expect(walkway.path.at(-1).hour).toBeLessThan(reached);
      expect(searchTimeExpanded(e, { ...SEARCH, lampMask: OFF, startHour: walkway.path.at(-1).hour }).found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot finish in daylight only or at night only, and closes each leg outside its declared range',
    () => {
      const { a, b, c, d, e } = legs(fixture());
      const { a: bandA } = bands();
      // Daylight only: the night legs never open after sunrise. Night only: the solar court never opens before it.
      for (const leg of [a, b, c, d]) expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: OFF, hourMin: SUNRISE }).found).toBe(false);
      expect(searchTimeExpanded(e, { ...SEARCH, lampMask: OFF, hourMax: SUNRISE - 1 / 60 }).found).toBe(false);
      // B and D are closed from a0 on and C up to a1, even rewinding with every lamp out.
      expect(searchTimeExpanded(b, { ...SEARCH, lampMask: OFF, hourMin: Math.min(...bandA) }).found).toBe(false);
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, hourMin: Math.min(...bandA) }).found).toBe(false);
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, hourMax: Math.max(...bandA) }).found).toBe(false);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs each lamp off: held lit with the other out, its leg never opens even rewinding, while a real toggle opens it',
    () => {
      const { b, d } = legs(fixture());
      expect(searchTimeExpanded(b, { ...SEARCH, lampMask: L1_ONLY }).found).toBe(false);
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: L2_ONLY }).found).toBe(false);
      // Real toggles from the switch nooks: forward-only with toggles allowed, starting at each useful hour.
      for (const [leg, start, mask] of [
        [b, H_B, ALL],
        [d, H_D, L2_ONLY],
      ]) {
        const toggled = searchTimeExpanded(leg, { ...SEARCH, lampMask: mask, startHour: start, forwardOnly: true, toggleLamps: true });
        expect(toggled.found).toBe(true);
        expect(toggled.path.at(-1).lampMask).toBe(mask === ALL ? L2_ONLY : OFF);
      }
      const held = replayCanonical([...toShelter1, { rewindTo: H_B }, ...toR2]);
      expect(held.died).toBe(true);
      expect(held.failure.hour).toBeCloseTo(H_B, 9);
      expect(sampleWorld(fixture(), H_B, ALL).isSafe(IN_POOL_1)).toBe(false);
      expect(sampleWorld(fixture(), H_B, L2_ONLY).isSafe(IN_POOL_1)).toBe(true);
      expect(sampleWorld(fixture(), H_D, L2_ONLY).isSafe(IN_POOL_2)).toBe(false);
      expect(sampleWorld(fixture(), H_D, OFF).isSafe(IN_POOL_2)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps every refuge and gate landing safe at every tick without crossing occluders, shutters open', () => {
    // Lit lamps only add light, so safety with both lit covers all four lamp masks.
    const stage = bare();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, ALL, { excludeRoles: BAR_ROLES });
      for (const point of [START, LANDING_A, R1, R2, LANDING_C, R3, R4, X_INSIDE]) {
        expect(sample.isSafe(point), `${point.x},${point.y}@${hour}`).toBe(true);
      }
    }
  });

  it.each([
    ['porch', 'porch-wing', START, 28.2],
    ['drying lodge', 'lodge-wing', R2, 28.2],
    ['chamber switch room', 'chamber-switch-wing', R1, 29.6],
    ['observatory switch room', 'observatory-switch-wing', R3, 29.6],
    ['dawn lodge', 'dawn-lodge-wing', R4, 29.85],
  ])('keeps the low moon out of the %s only with the wing wall past its door', (_name, wing, point, hour) => {
    const sample = (stage) => sampleWorld(stage, hour, ALL, { excludeRoles: BAR_ROLES });
    expect(sample(bare()).isSafe(point)).toBe(true);
    expect(sample(withoutPieces(bare(), 'no-wing', [wing])).isSafe(point)).toBe(false);
  });

  // The porch's real clock sweep is the shared level contract's start check.
  it.each([
    ['chamber switch nook', R1],
    ['drying lodge', R2],
    ['observatory switch nook', R3],
    ['dawn lodge', R4],
    ['covered exit', X_INSIDE],
  ])('survives a real hold across midnight and sunrise both ways at the %s with both lamps lit', (_name, point) => {
    const result = replaySolution(variantOf(bare(), 'hold', { start: point }), {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }],
    });
    expect(result.died).toBe(false);
    expect(result.session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
  });

  it.each([
    ['chamber', L1, PILLAR_1, POST_1, R1, [START, LANDING_A, IN_POOL_1, ON_B, R2, R3, R4, EXIT, X_INSIDE]],
    ['observatory', L2, PILLAR_2, POST_2, R3, [START, R1, R2, LANDING_C, IN_POOL_2, ON_D, R4, EXIT, X_INSIDE]],
  ])(
    'puts every safe, clear %s interaction point in its pillar shadow, with no remote switch',
    (_name, lampId, pillarId, post, nook, elsewhere) => {
      const stage = fixture();
      const noPillar = withoutPieces(stage, 'without-pillar', [pillarId]);
      const reachable = [];
      for (const hour of [H0, H_B, H_D, H_A, H_C, H_MAX]) {
        const sample = sampleWorld(stage, hour, ALL);
        const exposed = sampleWorld(noPillar, hour, ALL);
        for (let x = post.x - LAMP.interactRadius; x <= post.x + LAMP.interactRadius; x += 0.25) {
          for (let y = post.y - LAMP.interactRadius; y <= post.y + LAMP.interactRadius; y += 0.25) {
            if (findInteractableLamp(stage.world.lamps, { x, y })?.id !== lampId || !isOpenAt(sample, x, y)) continue;
            reachable.push({ x, y });
            expect(exposed.isSafe({ x, y }), `${x},${y}@${hour}`).toBe(false);
          }
        }
      }
      const ys = reachable.map((point) => point.y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(2);
      expect(findInteractableLamp(stage.world.lamps, nook)?.id).toBe(lampId);
      // No remote switch: no other refuge, checkpoint, or exit point reaches this lamp.
      for (const point of elsewhere) expect(findInteractableLamp(stage.world.lamps, point)?.id).not.toBe(lampId);
    },
  );

  it.each([
    ['chamber', L1, PILLAR_1, R1, toShelter1, [L2]],
    ['observatory', L2, PILLAR_2, R3, [...toShelter2, { advanceTo: H_C }, ...toR3], [L1]],
  ])('shields the %s switch nook from its lit lamp only with the pillar, with a lamp-off control', (_n, id, pillar, nook, steps) => {
    const stage = fixture();
    const noPillar = withoutPieces(stage, 'without-pillar', [pillar]);
    const own = id === L1 ? L1_ONLY : L2_ONLY;
    for (const hour of [H_B, H_D, H_A, H_C]) {
      expect(sampleWorld(noPillar, hour, own).isSafe(nook), `${hour}`).toBe(false);
      expect(sampleWorld(noPillar, hour, OFF).isSafe(nook), `${hour}`).toBe(true);
    }
    expect(replaySolution(noPillar, { solution: steps }).died).toBe(true);
    const off = variantOf(noPillar, 'pillar-lamp-off', { lamps: lampsOff(stage, [id]) });
    expect(replaySolution(off, { solution: steps }).died).toBe(false);
  });

  it('keeps each lamp disk off every refuge and route point it must not reach', () => {
    const stage = fixture();
    const [lamp1, lamp2] = stage.level.lamps;
    const points = (steps) => steps.filter((step) => step.walkTo).map((step) => ({ x: step.walkTo[0], y: step.walkTo[1] }));
    const far = (lamp, point) => Math.hypot(point.x - lamp.x, point.y - lamp.y) > lamp.radius + 1;
    // L1 never reaches R2 or anything after it; L2 never reaches S, A, R1, B, R2, or the route after R4.
    for (const point of [R2, ...points(toR3), R3, ...points(toR4), R4, ...points(toExit), X_INSIDE]) {
      expect(far(lamp1, point), `${point.x},${point.y}`).toBe(true);
    }
    for (const point of [START, ...points(toR1), R1, ...points(toR2), R2, R4, ...points(toExit), X_INSIDE]) {
      expect(far(lamp2, point), `${point.x},${point.y}`).toBe(true);
    }
  });

  it('keeps the L1 entry through the second rewind, which never passes it', () => {
    const result = replayCanonical([...toShelter4]);
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([
      { lampId: L1, step: hourStep(H_B) },
      { lampId: L2, step: hourStep(H_D) },
    ]);
    // The rewind from hC to hD prunes nothing: L1 stays out while L2 is put out.
    const beforeSecond = replayCanonical([...toShelter3, { rewindTo: H_D }]);
    expect(beforeSecond.final.lampLog).toEqual([{ lampId: L1, step: hourStep(H_B) }]);
    expect(beforeSecond.session.lamps.map((lamp) => lamp.active)).toEqual([false, true]);
  });

  it('prunes only L2 when it is put out at hC before rewinding to hD; R3 survives and a re-toggle recovers', () => {
    const early = [...toShelter3, toggle2, { rewindTo: H_D }];
    const pruned = replayCanonical(early);
    expect(pruned.died).toBe(false);
    expect(pruned.final.lampLog).toEqual([{ lampId: L1, step: hourStep(H_B) }]);
    expect(pruned.session.lamps.map((lamp) => lamp.active)).toEqual([false, true]);
    expect(toggles(pruned)).toHaveLength(2);
    // Without a second toggle, the D pool checkpoint kills under the relit L2.
    const lethal = replayCanonical([...early, ...toR4]);
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(H_D, 9);
    // A deliberate re-toggle at hD restores the safe finish with both entries.
    const recovered = replayCanonical([...early, toggle2, ...toR4, { advanceTo: H_E }, ...toExit]);
    expect(recovered.completed).toBe(true);
    expect(recovered.died).toBe(false);
    expect(recovered.final.lampLog).toEqual([
      { lampId: L1, step: hourStep(H_B) },
      { lampId: L2, step: hourStep(H_D) },
    ]);
    expect(toggles(recovered)).toHaveLength(3);
    // Equal step and log, reached by different toggle histories, give the same lamps at R4.
    const canonical = replayCanonical(toShelter4);
    const corrected = replayCanonical([...early, toggle2, ...toR4]);
    expect(corrected.final.step).toBe(canonical.final.step);
    expect(corrected.final.lampLog).toEqual(canonical.final.lampLog);
    expect(corrected.session.lamps).toEqual(canonical.session.lamps);
  });

  it.each([
    ['L1', toShelter1, H_B, toggle1, 23.5, L1, []],
    ['L2', [...toShelter3, { rewindTo: H_D }], H_D, toggle2, 24.6, L2, [{ lampId: L1, step: hourStep(H_B) }]],
  ])(
    'keeps the %s entry when rewinding exactly to its step and drops it one step earlier, without replaying it',
    (_name, before, hour, press, later, lampId, kept) => {
      const base = [...before, ...(hour === H_B ? [{ rewindTo: H_B }] : []), press, { advanceTo: later }];
      const exact = replayCanonical([...base, { rewindTo: hour }]);
      expect(exact.died).toBe(false);
      expect(exact.final.lampLog).toEqual([...kept, { lampId, step: hourStep(hour) }]);
      const earlier = replayCanonical([...base, { rewindTo: hour - 1 / 60 }]);
      expect(earlier.died).toBe(false);
      expect(earlier.final.lampLog).toEqual(kept);
      const again = replayCanonical([...base, { rewindTo: hour - 1 / 60 }, { advanceTo: later }]);
      expect(again.final.lampLog).toEqual(kept);
      expect(again.session.lamps.find((lamp) => lamp.id === lampId).active).toBe(true);
      expect(toggles(again)).toHaveLength(kept.length + 1);
    },
  );

  it('recovers from a deeper accidental rewind at R2 that relights L1 far behind the creature', () => {
    const result = replayCanonical([
      ...toShelter2,
      { rewindTo: 22.6 },
      { advanceTo: H_C },
      ...toR3,
      { rewindTo: H_D },
      toggle2,
      ...toR4,
      { advanceTo: H_E },
      ...toExit,
    ]);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([{ lampId: L2, step: hourStep(H_D) }]);
    expect(result.session.lamps.map((lamp) => lamp.active)).toEqual([true, false]);
  });

  it(
    'needs the sails of both mills, both fabrics, and the keep shade: removing each closes its leg and the route',
    () => {
      const stage = fixture();
      for (const [variant, key, target, from, steps, off] of [
        [withoutSails(stage, MILL_A), 'a', H_A, START, toR1, [L1, L2]],
        [withoutMechanisms(stage, 'no-drying-fabric', [AWNING_B]), 'b', H_B, R1, toR2, [L1, L2]],
        [withoutSails(stage, MILL), 'c', H_C, R2, toR3, [L1, L2]],
        [withoutMechanisms(stage, 'no-roof-walk-fabric', [AWNING_D]), 'd', H_D, R3, toR4, [L1, L2]],
        [withoutKeepShade(stage), 'e', H_E, R4, toExit, [L1, L2]],
      ]) {
        const leg = legs(variant)[key];
        expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: OFF }).found, key).toBe(false);
        expect(routeOpen(legs(stage)[key], target, OFF), `${key} control`).toBe(true);
        // Support colliders stay: the facades, both mill bodies, and the keep footprint.
        expect(sampleWorld(leg, target).colliders.length, key).toBe(sampleWorld(legs(stage)[key], target).colliders.length);
        const lampOff = variantOf(variant, 'from', { start: from, lamps: lampsOff(stage, off) });
        const result = replaySolution(lampOff, { solution: [{ advanceTo: target }, ...steps] });
        expect([result.completed, result.died], key).toEqual([false, true]);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('needs the low wing end past the dawn lodge only for the doorstep at the dawn target, never for the court', () => {
    const stage = fixture();
    const noEnd = legs(withoutPieces(stage, 'no-wing-end', ['dawn-lodge-wing-end'])).e;
    for (const hour of [H_E - 0.25, H_E]) expect(routeOpen(noEnd, hour, OFF), `${hour}`).toBe(false);
    // The keep's shadow alone carries the court once it swings over the doorstep, later in the morning.
    expect(routeOpen(noEnd, 31, OFF)).toBe(true);
    expect(routeOpen(legs(withoutKeepShade(stage)).e, 31, OFF)).toBe(false);
  });

  it('lets each rotating shadow cross its leg only around its own target, frozen with the clock', () => {
    const stage = fixture();
    // Each mill's sails stand square (horizontal and vertical) at its own target.
    const square = (id, hour) =>
      windmillBladeAnglesDegrees(spec(stage, id), hour).every((angle) => Math.min(angle % 90, 90 - (angle % 90)) < 1e-9);
    expect(square(MILL_A, H_A)).toBe(true);
    expect(square(MILL, H_C)).toBe(true);
    // Each crossing checkpoint is lit with the lamps out at every other target hour.
    for (const [point, own] of [
      [ON_A, H_A],
      [ON_B, H_B],
      [ON_C, H_C],
      [ON_D, H_D],
      [ON_E, H_E],
    ]) {
      for (const hour of [H_A, H_B, H_C, H_D, H_E].filter((value) => value !== own)) {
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
    ['chamber', 'a', SHUTTER_A, GATE_A, WINDOW_A, IN_BEAM_A, H_A, START, toR1, ALL],
    ['observatory', 'c', SHUTTER_C, GATE_C, WINDOW_C, IN_BEAM_C, H_C, R2, toR3, L2_ONLY],
  ])(
    'needs the %s shutter: forced open, its beam blocks the leg through the whole gate opening and the search',
    (_name, key, shutterId, gateId, windowId, beam, target, from, steps, mask) => {
      const stage = fixture();
      const gate = spec(stage, gateId);
      const forced = legs(withoutMechanisms(stage, 'forced', [shutterId, gateId]))[key];
      for (let hour = gate.openFrom; hour < gate.openTo; hour += 1 / 60) {
        expect(routeOpen(forced, hour, OFF), `${hour}`).toBe(false);
      }
      const open = withoutMechanisms(stage, 'open', [shutterId]);
      expect(searchTimeExpanded(legs(open)[key], { ...SEARCH, lampMask: OFF }).found).toBe(false);
      const lampOff = variantOf(open, 'from', { start: from, lamps: lampsOff(stage, [L1, L2]) });
      expect(replaySolution(lampOff, { solution: [{ advanceTo: target }, ...steps] }).died).toBe(true);
      // The beam is lit while the shutter is open; an opaque wall instead opens the leg as soon as the gate opens.
      expect(sampleWorld(open, target, mask).isSafe(beam)).toBe(false);
      expect(sampleWorld(stage, target, mask).isSafe(beam)).toBe(true);
      expect(routeOpen(legs(withSolidWall(stage, windowId, shutterId))[key], gate.openFrom + 0.05, mask)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it.each([
    ['chamber', 'a', SHUTTER_A, GATE_A, IN_BEAM_A, 25.15, 26.05, ALL],
    ['observatory', 'c', SHUTTER_C, GATE_C, IN_BEAM_C, 26.5, 27.2, L2_ONLY],
  ])(
    'needs the %s gate: forced closed it blocks the leg; open-but-lit and closed-but-shaded moon witnesses',
    (_name, key, shutterId, gateId, beam, openLit, closedShaded, mask) => {
      const stage = fixture();
      const closed = legs(withGateClosed(stage, 'closed', gateId))[key];
      expect(searchTimeExpanded(closed, { ...SEARCH, lampMask: OFF }).found).toBe(false);
      const leg = legs(stage)[key];
      const open = legs(withoutMechanisms(stage, 'gate-open', [gateId]))[key];
      // Open but lit: the gate is open while the shutter is not yet closed, so the moon beam crosses the gallery.
      expect(closedAt(stage, gateId, openLit)).toBe(false);
      expect(isShutterClosed(spec(stage, shutterId), openLit)).toBe(false);
      expect(lightKinds(stage, openLit)).toEqual(['moon']);
      expect(sampleWorld(stage, openLit, mask).isSafe(beam)).toBe(false);
      expect(routeOpen(leg, openLit, mask)).toBe(false);
      // Closed but otherwise shaded: forcing the gate open reopens the leg.
      expect(closedAt(stage, gateId, closedShaded)).toBe(true);
      expect(isShutterClosed(spec(stage, shutterId), closedShaded)).toBe(true);
      expect(routeOpen(leg, closedShaded, mask)).toBe(false);
      expect(routeOpen(open, closedShaded, mask)).toBe(true);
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
      const sample = sampleWorld(shelter, at, ALL, { excludeRoles: BAR_ROLES });
      for (const to of targets) expect(isOpenAt(sample, to.x, to.y), `${to.x},${to.y}@${at}`).toBe(true);
    }
  });

  it.each([
    ['chamber', 'advancing', [{ advanceTo: H_A }, ...toGateA, { walkTo: [40.25, -1.5] }, { advanceTo: 26.4, expectPush: true }]],
    ['chamber', 'rewinding', [{ advanceTo: H_A }, ...toGateA, { walkTo: [40.25, -1.5] }, { rewindTo: 24.8, expectPush: true }]],
    [
      'observatory',
      'advancing',
      [...toShelter2, { advanceTo: H_C }, ...toGateC, { walkTo: [123.25, -1.5] }, { advanceTo: 27.6, expectPush: true }],
    ],
    [
      'observatory',
      'rewinding',
      [...toShelter2, { advanceTo: H_C }, ...toGateC, { walkTo: [123.25, -1.5] }, { rewindTo: 26.2, expectPush: true }],
    ],
  ])('pushes once to the sheltered landing when the %s gate closes on the creature %s', (_gate, _name, solution) => {
    const result = replayCanonical(solution);
    expect(result.died).toBe(false);
    const pushes = result.events.filter((event) => event.type === 'pushed');
    expect(pushes).toHaveLength(1);
    expect(pushes[0].to.x).toBeLessThan(pushes[0].from.x);
  });

  it.each([
    ['the clock landing before the sails line up', [{ advanceTo: 24.5 }, ...toR1], 24.5, ['moon']],
    ['the chamber beam before the shutter closes', [{ advanceTo: 25.15 }, ...toR1], 25.15, ['moon']],
    ['the L1 pool while it is lit', [...toShelter1, { rewindTo: H_B }, ...toR2], H_B, ['moon']],
    ['the drying loggia before its fabric unrolls', [...toShelter1, { rewindTo: 22.55 }, toggle1, ...toR2], 22.55, ['moon']],
    ['the mill lane without advancing', [...toShelter2, ...toR3], H_B, ['moon']],
    ['the observatory beam before the shutter closes', [...toShelter2, { advanceTo: 26.45 }, ...toR3], 26.45, ['moon']],
    ['the L2 pool while it is lit', [...toShelter3, { rewindTo: H_D }, ...toR4], H_D, ['moon']],
    ['the roof walk without rewinding', [...toShelter3, toggle2, ...toR4], H_C, ['moon']],
    ['the solar court before sunrise', [...toShelter4, { advanceTo: 29.5 }, ...toExit], 29.5, ['moon']],
    ['the solar court at sunrise, before the keep shadow swings in', [...toShelter4, { advanceTo: SUNRISE }, ...toExit], SUNRISE, ['sun']],
  ])('dies on %s', (_name, solution, hour, kinds) => {
    const stage = fixture();
    const lethal = replayCanonical(solution);
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual(kinds);
  });

  it.each([
    ['porch doorway', 'x', [-2, 1.5], [-3.25, 1.5], H_A, ALL],
    ['clock landing', 'x', [1, 16], [-4, 1.5], H_A, ALL],
    ['clock landing to chamber junction', 'x', [15, 19], [-3.5, 0.5], H_A, ALL],
    ['lunar chamber', 'x', [17, 39], [-3.3, 0.3], H_A, ALL],
    ['first gate doorway', 'x', [38, 43], [-3.7, 0.7], H_A, ALL],
    ['chamber switch room to loggia door', 'x', [49, 56], [-3.3, 0.8], H_B, L2_ONLY],
    ['drying loggia', 'x', [54, 73], [-2.8, 1.8], H_B, L2_ONLY],
    ['drying lodge west doorway', 'x', [72, 77], [-3.75, 1.25], H_B, L2_ONLY],
    ['drying lodge east doorway', 'x', [81, 85], [-3.8, 0.8], H_C, L2_ONLY],
    ['mill lane', 'x', [84, 94], [-4, 1], H_C, L2_ONLY],
    ['mill lane to observatory junction', 'x', [93, 97], [-3.5, 0.5], H_C, L2_ONLY],
    ['lunar observatory gallery', 'x', [96, 122], [-3.3, 0.3], H_C, L2_ONLY],
    ['second gate doorway', 'x', [121, 126], [-3.7, 0.7], H_C, L2_ONLY],
    ['observatory switch room to roof walk door', 'x', [132, 139], [-3.3, 0.8], H_D, OFF],
    ['roof walk', 'x', [137, 156], [-2.8, 1.8], H_D, OFF],
    ['dawn lodge west doorway', 'x', [155, 160], [-3.75, 1.25], H_D, OFF],
    ['dawn lodge east doorway', 'x', [163, 173], [-3.75, 1.25], H_E, OFF],
    ['covered exit north doorway', 'y', [20.5, 23], [167, 175], H_E, OFF],
  ])('keeps the %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h, mask) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at, mask), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the solar court lane down the keep shadow 3 units wide at the target and its margins', () => {
    for (const at of [H_E - 0.25, H_E, H_E + 0.25]) {
      const sample = sampleWorld(fixture(), at, OFF);
      expect(segmentWidth(sample, LANE_FROM, LANE_TO, [-4, 4]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes the whole stage in all thirty-two ±0.25 h target combinations without a push', () => {
    const stage = fixture();
    // Each combination is the whole canonical replay from the stage start; a shared prefix is replayed once and its
    // immutable session branches into both margins of the next target.
    const segments = [
      (hour) => [{ advanceTo: hour }, ...toR1],
      (hour) => [{ rewindTo: hour }, toggle1, ...toR2],
      (hour) => [{ advanceTo: hour }, ...toR3],
      (hour) => [{ rewindTo: hour }, toggle2, ...toR4],
      (hour) => [{ advanceTo: hour }, ...toExit],
    ];
    const targets = [H_A, H_B, H_C, H_D, H_E];
    const finished = [];
    const branch = (index, session, hours) => {
      for (const margin of [-0.25, 0.25]) {
        const at = [...hours, targets[index] + margin];
        const solution = segments[index](at[index]);
        const result = replaySolution(stage, { solution, session });
        expect(result.died, `${at}`).toBe(false);
        expect(result.events.some((event) => event.type === 'pushed'), `${at}`).toBe(false);
        if (index === segments.length - 1) {
          expect(result.completed, `${at} ${JSON.stringify(result.failure)}`).toBe(true);
          expect(result.final.lampLog.map((entry) => entry.lampId)).toEqual([L1, L2]);
          finished.push(at);
        } else {
          // A prefix runs every step and stops at its refuge, short of the exit.
          expect(result.failure, `${at}`).toEqual(expect.objectContaining({ stepIndex: solution.length, reason: 'not-completed' }));
          branch(index + 1, result.session, at);
        }
      }
    };
    branch(0, undefined, []);
    expect(new Set(finished.map(String)).size).toBe(32);
  });

  it('recovers from overshoots and wrong-way clock moves at every refuge', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 27 },
        { rewindTo: H_A },
        ...toR1,
        { rewindTo: 22.6 },
        { advanceTo: H_B },
        toggle1,
        ...toR2,
        { advanceTo: 28.5 },
        { rewindTo: H_C },
        ...toR3,
        { rewindTo: 23.6 },
        { advanceTo: H_D },
        toggle2,
        ...toR4,
        { advanceTo: H_MAX },
        { rewindTo: H_E },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.lampLog.map((entry) => entry.lampId)).toEqual([L1, L2]);
  });

  it('resets the whole stage, both lamps, and the log after a restart past the second switch', () => {
    const stage = fixture();
    let session = replayCanonical(toShelter4).session;
    expect(session.lampLog).toHaveLength(2);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
    for (const gateId of [GATE_A, GATE_C]) {
      expect(session.mechanisms.colliders.some((part) => part.structureId === gateId)).toBe(true);
    }
  });

  it('ignores an interact press at the start, out of both lamp posts reach', () => {
    const stage = fixture();
    const { session, events } = stepSession(
      replaySolution(stage, { solution: [] }).session,
      { ...idle, interact: true },
      FIXED_STEP_SECONDS,
      stage.world,
    );
    expect(events.some((event) => event.type === 'lampToggled')).toBe(false);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
  });

  it('meets the Stage 19 scale contract against the first nine stages with five sectors', () => {
    const stage = fixture();
    const first = levelRegistry.order.slice(0, 9).map((id) => walkingPoints(levelRegistry.getLevel(id)));
    const points = walkingPoints(stage.level);
    const length = routeLength(points);
    const diameter = routeDiameter(points);
    const span = stage.level.camera.horizontalSpan;
    expect(length).toBeGreaterThanOrEqual(1.5 * median(first.map(routeLength)));
    expect(diameter).toBeGreaterThanOrEqual(1.5 * median(first.map(routeDiameter)));
    expect(length / span).toBeGreaterThanOrEqual(3);
    const inset = {
      x: (span * VIEW.cameraFollowInset) / 2,
      y: (stage.level.camera.verticalSpan * VIEW.cameraFollowInset) / 2,
    };
    const targets = points.map((point) => followTarget(point, stage.level.bounds, inset));
    expect(routeLength(targets)).toBeGreaterThanOrEqual(1.5 * span);
    const centers = Object.values(SECTORS).map((box) => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }));
    expect(centers).toHaveLength(5);
    expect(routeLength(centers)).toBeGreaterThanOrEqual(1.5 * span);
  });
});
