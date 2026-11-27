import { describe, expect, it } from 'vitest';
import { FLOW, LAMP, VIEW } from '../../src/config.js';
import { createFlowState, reduce } from '../../src/app/flow.js';
import { nextStageId } from '../../src/game/campaign.js';
import { beginImmunityLap } from '../../src/game/ending.js';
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

const ID = 'crown-keep';
const fixture = () => loadRegisteredLevel(ID);
// The last two segments of the canonical walk: R4 -> battlement lane -> R5, and R5 -> sunrise court -> X.
const SOLUTION = levelRegistry.getLevel(ID).solution;
const pointsAfter = (clockStep) => {
  const start = SOLUTION.findIndex((step) => JSON.stringify(step) === JSON.stringify(clockStep)) + 1;
  const end = SOLUTION.findIndex((step, index) => index >= start && !step.walkTo);
  return SOLUTION.slice(start, end < 0 ? undefined : end).map(({ walkTo: [x, y] }) => ({ x, y }));
};
const BATTLEMENT_WALK = pointsAfter({ rewindTo: 5.55 });
const COURT_WALK = pointsAfter({ advanceTo: 9.35 });
const H0 = 2.9;
const H_MAX = 10.2;
const SUNRISE = 6;
// Canonical clock: advance hA, advance hB (L1 off), rewind hC, advance hD (L2 off), rewind hE, advance hF.
const H_A = 4.45;
const H_B = 8.3;
const H_C = 3.35;
// The landing mill's sails line up with the landing at hA and the gallery mill's with the mill lane at 03:24.
const LANDING_SAILS_ALIGNED = 4.43;
const SAILS_ALIGNED = 3.4;
const H_D = 7;
const H_E = 5.55;
const H_F = 9.35;
// Lamp masks: bit 0 lights L1 (chamber lamp), bit 1 lights L2 (observatory lamp).
const ALL = 3;
const L1_ONLY = 1;
const L2_ONLY = 2;
const OFF = 0;
const L1 = 'chamber-lamp';
const L2 = 'observatory-lamp';
// Two windmills: the landing mill's sails shade sector A, the court mill's sails sector C.
const MILL_A = 'landing-mill';
const MILL = 'mill';
const K1 = 'moon-keep';
const K2 = 'sun-keep';
const PILLAR_1 = 'chamber-switch-pillar';
const PILLAR_2 = 'observatory-switch-pillar';
// Sector A: landing sail moon shadow, lunar chamber window and gate. Sector C: sail moon shadow, lunar gallery window and gate.
const SHUTTER_A = 'chamber-shutter';
const GATE_A = 'chamber-gate';
const WINDOW_A = 'chamber-window';
const SHUTTER_C = 'observatory-shutter';
const GATE_C = 'observatory-gate';
const WINDOW_C = 'observatory-window';
// Sector B and D solar fabrics.
const AWNING_B = 'drying-awning';
const AWNING_D = 'roof-walk-awning';
const BAR_ROLES = ['gate-bar', 'gate-rail'];
// The porch's back corner, away from its east door.
const START = { x: -6.5, y: -2.25 };
// R1 and R3 are the switch nooks: shielded from their lamps by the pillars and within reach of their posts.
const R1 = { x: 48.3, y: -1.8 };
const R2 = { x: 93.5, y: -3 };
const R3 = { x: 144.3, y: -1.8 };
const R4 = { x: 188.5, y: -3 };
const R5 = BATTLEMENT_WALK.at(-1);
const EXIT = COURT_WALK.at(-1);
// The covered meeting pad's back wall, away from its north doorway.
const X_INSIDE = { x: EXIT.x, y: EXIT.y + 6.8 };
const SUMMIT_PORCH = { minX: BATTLEMENT_WALK[2].x, maxX: R5.x + 1.5, minY: R5.y - 1.5, maxY: R5.y + 4.5 };
const POST_1 = { x: 50.5, y: -1.8 };
const POST_2 = { x: 146.5, y: -1.8 };
// The dark galleries end just west of each gate, where its pushes land.
const LANDING_A = { x: 39.4, y: -1.5 };
const LANDING_C = { x: 135.4, y: -1.5 };
// Required checkpoints on each crossing, lit outside their own condition.
const ON_A = { x: 5, y: -1.5 };
const IN_BEAM_A = { x: 20, y: -3.2 };
const IN_POOL_1 = { x: 54, y: 1.25 };
const ON_B = { x: 68, y: 1.25 };
const ON_C = { x: 102, y: -2.5 };
const IN_BEAM_C = { x: 123, y: -3.2 };
const IN_POOL_2 = { x: 150, y: 1.25 };
const ON_D = { x: 164, y: 1.25 };
// A fifth of the way down the battlement walk, past the reach of the landing mill's moon shadow at hA.
const ON_E = {
  x: BATTLEMENT_WALK[1].x + 0.2 * (BATTLEMENT_WALK[2].x - BATTLEMENT_WALK[1].x),
  y: BATTLEMENT_WALK[1].y + 0.2 * (BATTLEMENT_WALK[2].y - BATTLEMENT_WALK[1].y),
};
const ON_F = { x: COURT_WALK[2].x, y: 6 };
// The mill lane runs under the horizontal sails' moon shadow; the last two lanes run along their keeps' shadows.
const C_FROM = { x: 96, y: -1.5 };
const C_TO = { x: 108, y: -1.5 };
const E_FROM = BATTLEMENT_WALK[1];
const E_TO = BATTLEMENT_WALK[2];
const F_FROM = COURT_WALK[1];
const F_TO = COURT_WALK[2];
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -8.5, maxX: 53.5, minY: -10, maxY: 5 },
  b: { minX: 40, maxX: 95.5, minY: -5, maxY: 6.5 },
  c: { minX: 82.5, maxX: 149, minY: -5, maxY: 6 },
  d: { minX: 136, maxX: 191.5, minY: -5, maxY: 7 },
  e: { minX: 178.5, maxX: R5.x + 8, minY: -45, maxY: 5 },
  f: { minX: EXIT.x - 12, maxX: R5.x + 8, minY: R5.y - 2.5, maxY: EXIT.y + 9 },
}
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, R3), SECTORS.c),
  d: sector(legOf(stage, R3, R4), SECTORS.d),
  e: sector(legOf(stage, R4, R5), SECTORS.e),
  f: sector(legOf(stage, R5, EXIT), SECTORS.f),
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
/** Whole-window bands of the six legs, each with the lamps as the canonical route meets them, measured once. */
const bands = () => {
  if (!measured) {
    const { a, b, c, d, e, f } = legs(fixture());
    measured = {
      a: legHours(a, ALL),
      b: legHours(b, L2_ONLY),
      c: legHours(c, ALL),
      d: legHours(d, L1_ONLY),
      e: legHours(e, ALL),
      f: legHours(f, ALL),
    };
  }
  return measured;
};
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toGateA = walk([
  [-1, -1.5],
  [17, -1.5],
  [18, -1.5],
  [LANDING_A.x, LANDING_A.y],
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
  [48.3, 1.25],
  [IN_POOL_1.x, IN_POOL_1.y],
  [81.5, 1.25],
  [84.5, 1.25],
  [R2.x, R2.y],
]);
const toGateC = walk([
  [93.5, -1.5],
  [C_FROM.x, C_FROM.y],
  [C_TO.x, C_TO.y],
  [109, -1.5],
  [LANDING_C.x, LANDING_C.y],
]);
const toR3 = walk([
  [93.5, -1.5],
  [C_FROM.x, C_FROM.y],
  [C_TO.x, C_TO.y],
  [109, -1.5],
  [138, -1.5],
  [140, -1.5],
  [R3.x, R3.y],
]);
const toR4 = walk([
  [144.3, 1.25],
  [IN_POOL_2.x, IN_POOL_2.y],
  [177.5, 1.25],
  [180.5, 1.25],
  [R4.x, R4.y],
]);
const toR5 = BATTLEMENT_WALK.map(({ x, y }) => ({ walkTo: [x, y] }));
const toExit = COURT_WALK.map(({ x, y }) => ({ walkTo: [x, y] }));
const toggle1 = { interact: L1 };
const toggle2 = { interact: L2 };
const solutionAt = (a, b, c, d, e, f) => [
  { advanceTo: a },
  ...toR1,
  { advanceTo: b },
  toggle1,
  ...toR2,
  { rewindTo: c },
  ...toR3,
  { advanceTo: d },
  toggle2,
  ...toR4,
  { rewindTo: e },
  ...toR5,
  { advanceTo: f },
  ...toExit,
];
const toShelter1 = [{ advanceTo: H_A }, ...toR1];
const toShelter2 = [...toShelter1, { advanceTo: H_B }, toggle1, ...toR2];
const toShelter3 = [...toShelter2, { rewindTo: H_C }, ...toR3];
const toShelter4 = [...toShelter3, { advanceTo: H_D }, toggle2, ...toR4];
const toShelter5 = [...toShelter4, { rewindTo: H_E }, ...toR5];
// The canonical prefixes up to each refuge are replayed once; their immutable sessions branch into later checks.
const SHELTERS = [toShelter5, toShelter4, toShelter3, toShelter2, toShelter1];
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
// A keep without its shade: a shadowless chasm on its footprint keeps a collider of the same size.
function withoutKeepShade(stage, ids) {
  return variantOf(stage, 'no-keep-shade', {
    structures: stage.level.structures.map((item) => {
      if (!ids.includes(item.id)) return item;
      const size = 2 * item.radius;
      return { id: item.id, type: 'chasm', x: item.x, y: item.y, w: size, d: size };
    }),
  });
}
// Permanent geometry only: no fabric, sails, or keep shade, and both shutters forced open; callers
// exclude bar shade.
let bareFixture = null;
const bare = () =>
  (bareFixture ??= withoutKeepShade(
    withoutSails(withoutSails(withoutMechanisms(fixture(), 'bare', [AWNING_B, AWNING_D, SHUTTER_A, SHUTTER_C]), MILL_A), MILL),
    [K1, K2],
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

describe('Stage 20: The Crown Keep', () => {
  it('has exactly two gates, two awnings, two shuttered windows, two windmills, no clock hand, and two lit lamps', () => {
    const stage = fixture();
    const { level } = stage;
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(0 <= H0 && H0 < SUNRISE && SUNRISE < H_MAX && H_MAX < 12).toBe(true);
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
    // K1 and K2 are static towers: no third rotor.
    for (const id of [K1, K2]) expect(level.structures.find((item) => item.id === id).type).toBe('tower');
    expect(level.camera.mode).toBe('follow');
    // Lethal until the reunion: the immunity is a runtime override, never level data.
    expect(level.rules).toEqual({ lethalLight: true });
  });

  it('solves by advancing twice with L1 put out, rewinding, advancing with L2 put out, rewinding, and advancing', () => {
    const stage = fixture();
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_B, H_C, H_D, H_E, H_F));
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([
      { advanceTo: H_A },
      { advanceTo: H_B },
      toggle1,
      { rewindTo: H_C },
      { advanceTo: H_D },
      toggle2,
      { rewindTo: H_E },
      { advanceTo: H_F },
    ]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'died'].includes(event.type))).toBe(false);
    // Six clock segments with four reversals, read from the replayed hour trace.
    const directions = [];
    for (let index = 1; index < result.hourTrace.length; index++) {
      const delta = result.hourTrace[index] - result.hourTrace[index - 1];
      if (Math.abs(delta) < 1e-9) continue;
      const sign = Math.sign(delta);
      if (directions.at(-1) !== sign) directions.push(sign);
    }
    expect(directions).toEqual([1, -1, 1, -1, 1]);
    // Two manual lamp-off events; both entries are pruned by the later rewinds, so both lamps are lit at the exit.
    expect(toggles(result)).toEqual([
      expect.objectContaining({ lampId: L1, on: false }),
      expect.objectContaining({ lampId: L2, on: false }),
    ]);
    expect(toggles(result).map((event) => event.hour)).toEqual([H_B, H_D].map((hour) => expect.closeTo(hour, 9)));
    expect(result.final.lampLog).toEqual([]);
    expect(result.session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
  });

  it('keeps exactly one celestial light at every tick, switching in one tick at each of five 06:00 crossings', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) {
      expect(lightKinds(stage, hour), `${hour}`).toEqual([hour < SUNRISE - 1e-9 ? 'moon' : 'sun']);
    }
    for (const hour of [SUNRISE - 2 / 60, SUNRISE - 1 / 60]) expect(lightKinds(stage, hour)).toEqual(['moon']);
    for (const hour of [SUNRISE, SUNRISE + 1 / 60]) expect(lightKinds(stage, hour)).toEqual(['sun']);
    expect(lightKinds(stage, H_A, ALL)).toEqual(['moon', 'lamp', 'lamp']);
    // The canonical replay crosses 06:00 five times, forward and back, and the source changes in a single tick.
    const trace = replaySolution(stage).hourTrace;
    let crossings = 0;
    for (let index = 1; index < trace.length; index++) {
      const [before, after] = [trace[index - 1], trace[index]];
      if (before < SUNRISE - 1e-9 === after < SUNRISE - 1e-9) continue;
      crossings++;
      expect(Math.abs(after - before)).toBeCloseTo(1 / 60, 9);
      expect([...lightKinds(stage, before), ...lightKinds(stage, after)].sort()).toEqual(['moon', 'sun']);
    }
    expect(crossings).toBe(5);
    for (const [target, kind] of [
      [H_C, 'moon'],
      [H_A, 'moon'],
      [H_E, 'moon'],
      [H_D, 'sun'],
      [H_B, 'sun'],
      [H_F, 'sun'],
    ]) {
      for (const at of [target - 0.25, target + 0.25]) expect(lightKinds(stage, at)).toEqual([kind]);
    }
  });

  it('keeps the clock unwrapped and clamped at the declared bounds while held in a refuge', () => {
    // Held in the drying lodge, which stays dark at every tick, from the night start to the declared maximum.
    const lodge = variantOf(bare(), 'clamp', { start: R2 });
    const result = replaySolution(lodge, { solution: [{ advanceTo: H_MAX }] });
    expect(result.died).toBe(false);
    expect(result.final.hour).toBeCloseTo(H_MAX, 9);
    expect(result.hourTrace.every((hour, index) => index === 0 || hour > result.hourTrace[index - 1])).toBe(true);
    let { session } = result;
    for (let tick = 0; tick < 30; tick++) {
      session = stepSession(session, { ...idle, timeDirection: 1 }, FIXED_STEP_SECONDS, lodge.world).session;
    }
    expect(session.clock.step).toBe(Math.round((H_MAX - H0) * 60));
    for (let tick = 0; tick < 700; tick++) {
      session = stepSession(session, { ...idle, timeDirection: -1 }, FIXED_STEP_SECONDS, lodge.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect(session.phase).toBe('alive');
  });

  it('starts closed, retracted, open, and lit, with each gate opening before its shutter closes', () => {
    const stage = fixture();
    for (const [shutterId, gateId, target] of [
      [SHUTTER_A, GATE_A, H_A],
      [SHUTTER_C, GATE_C, H_C],
    ]) {
      const [shutter, gate] = [shutterId, gateId].map((id) => spec(stage, id));
      expect([isGateOpen(gate, H0), isShutterClosed(shutter, H0)]).toEqual([false, false]);
      expect(gate.openFrom < shutter.closeFrom && shutter.closeFrom < target - 0.25).toBe(true);
      expect(target + 0.25 < gate.openTo && gate.openTo < shutter.closeTo).toBe(true);
      for (const hour of [target - 0.25, target, target + 0.25]) {
        expect([isShutterClosed(shutter, hour), isGateOpen(gate, hour)], `${hour}`).toEqual([true, true]);
      }
      // Both gates open only at night.
      expect(gate.openTo).toBeLessThan(SUNRISE);
    }
    // Each fabric's full plateau holds its target margins, in daylight only.
    for (const [awningId, target] of [
      [AWNING_B, H_B],
      [AWNING_D, H_D],
    ]) {
      const awning = spec(stage, awningId);
      expect(awningExtent(awning, H0)).toBe(0);
      expect(awning.openFrom).toBeGreaterThan(SUNRISE);
      expect(awning.openFrom + awning.transitionHours <= target - 0.25).toBe(true);
      expect(target + 0.25 <= awning.openTo - awning.transitionHours).toBe(true);
      for (const hour of [target - 0.25, target, target + 0.25]) expect(awningExtent(awning, hour)).toBe(1);
    }
    expect(stage.world.lamps.map((lamp) => lamp.initiallyOn)).toEqual([true, true]);
  });

  it('orders the whole-window bands BC, BA, BE, sunrise, BD, BB, BF, each target ±0.25 h inside', () => {
    const { a: bandA, b: bandB, c: bandC, d: bandD, e: bandE, f: bandF } = bands();
    for (const band of [bandA, bandB, bandC, bandD, bandE, bandF]) expect(contiguous(band) && band.length > 0).toBe(true);
    expect(H0).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(Math.min(...bandE));
    expect(Math.max(...bandE)).toBeLessThan(SUNRISE);
    expect(SUNRISE).toBeLessThan(Math.min(...bandD));
    expect(Math.max(...bandD)).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandF));
    expect(Math.max(...bandF)).toBeLessThan(H_MAX);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
      [bandE, H_E],
      [bandF, H_F],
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
    expect(legHours(legs(stage).d, ALL)).toEqual([]);
  }, SEARCH_BUDGET_MS);

  it('has no frozen-clock route at any sampled hour under any lamp mask', () => {
    const stage = fixture();
    for (const mask of [ALL, L1_ONLY, L2_ONLY, OFF]) expect(openHours(stage, 0.1, mask), `${mask}`).toEqual([]);
  }, SEARCH_BUDGET_MS);

  it(
    'goes forward-only through A and B to R2, but cannot reach R3 from there without rewinding, lamps out for good',
    () => {
      const { a, b, c, d } = legs(fixture());
      const chamber = searchTimeExpanded(a, { ...SEARCH, lampMask: OFF, forwardOnly: true });
      expect(chamber.found).toBe(true);
      const terrace = searchTimeExpanded(b, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: chamber.path.at(-1).hour });
      expect(terrace.found).toBe(true);
      const reached = terrace.path.at(-1).hour;
      expect(reached).toBeGreaterThan(SUNRISE);
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: reached }).found).toBe(false);
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: H_A }).found).toBe(false);
      // The relaxed rewinding control succeeds from the same hour and then goes on forward to R4.
      const mill = searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, startHour: reached });
      expect(mill.found).toBe(true);
      expect(mill.path.at(-1).hour).toBeLessThan(Math.min(...bands().a));
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: mill.path.at(-1).hour }).found).toBe(
        true,
      );
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'reaches R4 forward-only from R3, but cannot reach R5 from there without rewinding, lamps out for good',
    () => {
      const { d, e, f } = legs(fixture());
      const walkway = searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: H_C });
      expect(walkway.found).toBe(true);
      const reached = walkway.path.at(-1).hour;
      expect(searchTimeExpanded(e, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: reached }).found).toBe(false);
      expect(searchTimeExpanded(e, { ...SEARCH, lampMask: OFF, forwardOnly: true, hourMin: SUNRISE }).found).toBe(false);
      const battlement = searchTimeExpanded(e, { ...SEARCH, lampMask: OFF, startHour: reached });
      expect(battlement.found).toBe(true);
      expect(battlement.path.at(-1).hour).toBeLessThan(SUNRISE);
      expect(searchTimeExpanded(f, { ...SEARCH, lampMask: OFF, forwardOnly: true, startHour: battlement.path.at(-1).hour }).found).toBe(
        true,
      );
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot finish in daylight only or at night only, and closes each leg outside its declared range',
    () => {
      const { a, b, c, d, e, f } = legs(fixture());
      const { a: bandA, b: bandB } = bands();
      // Daylight only: the moon legs never open after sunrise. Night only: the solar legs never open before it.
      for (const leg of [a, c, e]) expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: OFF, hourMin: SUNRISE }).found).toBe(false);
      for (const leg of [b, d, f]) {
        expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: OFF, hourMax: SUNRISE - 1 / 60 }).found).toBe(false);
      }
      // C is closed from a0 on, D from b0 on, and F up to b1, even rewinding with every lamp out.
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, hourMin: Math.min(...bandA) }).found).toBe(false);
      expect(searchTimeExpanded(d, { ...SEARCH, lampMask: OFF, hourMin: Math.min(...bandB) }).found).toBe(false);
      expect(searchTimeExpanded(f, { ...SEARCH, lampMask: OFF, hourMax: Math.max(...bandB) }).found).toBe(false);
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
      for (const [leg, start, after] of [
        [b, H_B, L2_ONLY],
        [d, H_D, L1_ONLY],
      ]) {
        const toggled = searchTimeExpanded(leg, { ...SEARCH, lampMask: ALL, startHour: start, forwardOnly: true, toggleLamps: true });
        expect(toggled.found).toBe(true);
        expect(toggled.path.at(-1).lampMask).toBe(after);
      }
      const held = replayCanonical([...toShelter1, { advanceTo: H_B }, ...toR2]);
      expect(held.died).toBe(true);
      expect(held.failure.hour).toBeCloseTo(H_B, 9);
      expect(sampleWorld(fixture(), H_B, ALL).isSafe(IN_POOL_1)).toBe(false);
      expect(sampleWorld(fixture(), H_B, L2_ONLY).isSafe(IN_POOL_1)).toBe(true);
      expect(sampleWorld(fixture(), H_D, ALL).isSafe(IN_POOL_2)).toBe(false);
      expect(sampleWorld(fixture(), H_D, L1_ONLY).isSafe(IN_POOL_2)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps all seven stops and both gate landings safe at every tick without crossing occluders, shutters open', () => {
    // Lit lamps only add light, so safety with both lit covers all four lamp masks.
    const stage = bare();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, ALL, { excludeRoles: BAR_ROLES });
      for (const point of [START, LANDING_A, R1, R2, LANDING_C, R3, R4, R5, X_INSIDE]) {
        expect(sample.isSafe(point), `${point.x},${point.y}@${hour}`).toBe(true);
      }
    }
  }, SEARCH_BUDGET_MS);

  it('keeps the porch door crossing 3 units wide through the A target, at its early margin only with the wing wall', () => {
    const stage = fixture();
    const noWing = withoutPieces(stage, 'no-wing', ['porch-wing']);
    const width = (variant, hour) => crossingWidth(sampleWorld(variant, hour, ALL), 'x', [-3, 2], [-3.25, 1.5]);
    for (const hour of [H_A - 0.25, H_A, H_A + 0.25]) expect(width(stage, hour), `${hour}`).toBeGreaterThanOrEqual(3);
    // Before the landing mill's sails reach the doorstep, only the wing keeps the low moon off it.
    expect(width(noWing, H_A - 0.25)).toBeLessThan(3);
    const early = [{ advanceTo: H_A - 0.25 }, ...toR1];
    expect(replaySolution(stage, { solution: early }).died).toBe(false);
    expect(replaySolution(noWing, { solution: early }).died).toBe(true);
  });

  // The porch's real clock sweep is the shared level contract's start check.
  it.each([
    ['chamber switch nook', R1],
    ['drying lodge', R2],
    ['observatory switch nook', R3],
    ['dawn lodge', R4],
    ['summit porch', R5],
    ['covered meeting pad', X_INSIDE],
  ])('survives a real hold across sunrise both ways at the %s with both lamps lit', (_name, point) => {
    const result = replaySolution(variantOf(bare(), 'hold', { start: point }), {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }],
    });
    expect(result.died).toBe(false);
    expect(result.session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
  });

  it.each([
    ['chamber', L1, PILLAR_1, POST_1, R1, [START, LANDING_A, IN_POOL_1, ON_B, R2, R3, R4, R5, EXIT, X_INSIDE]],
    ['observatory', L2, PILLAR_2, POST_2, R3, [START, R1, R2, LANDING_C, IN_POOL_2, ON_D, R4, R5, EXIT, X_INSIDE]],
  ])(
    'puts every safe, clear %s interaction point in its pillar shadow, with no remote switch',
    (_name, lampId, pillarId, post, nook, elsewhere) => {
      const stage = fixture();
      const noPillar = withoutPieces(stage, 'without-pillar', [pillarId]);
      const reachable = [];
      for (const hour of [H0, H_C, H_A, H_E, H_D, H_B, H_F, H_MAX]) {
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
    ['chamber', L1, PILLAR_1, R1, toShelter1],
    ['observatory', L2, PILLAR_2, R3, toShelter3],
  ])('shields the %s switch nook from its lit lamp only with the pillar, with a lamp-off control', (_n, id, pillar, nook, steps) => {
    const stage = fixture();
    const noPillar = withoutPieces(stage, 'without-pillar', [pillar]);
    const own = id === L1 ? L1_ONLY : L2_ONLY;
    for (const hour of [H_C, H_A, H_E, H_D, H_B]) {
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
    // L1 never reaches R2 or anything after it; L2 never reaches S, R1, R2, R4, or anything after R4.
    for (const point of [R2, ...points(toR3), R3, ...points(toR4), R4, ...points(toR5), R5, ...points(toExit), X_INSIDE]) {
      expect(far(lamp1, point), `${point.x},${point.y}`).toBe(true);
    }
    for (const point of [START, R1, R2, R4, ...points(toR5), R5, ...points(toExit), X_INSIDE]) {
      expect(far(lamp2, point), `${point.x},${point.y}`).toBe(true);
    }
    // Each prescribed prune happens at a refuge outside its lamp's whole disk.
    expect(far(lamp1, R2) && far(lamp2, R4)).toBe(true);
  });

  it('prunes the L1 entry at the R2 rewind and the L2 entry at the R4 rewind, behind the creature', () => {
    const atR2 = replayCanonical(toShelter2);
    expect(atR2.final.lampLog).toEqual([{ lampId: L1, step: hourStep(H_B) }]);
    expect(atR2.session.lamps.map((lamp) => lamp.active)).toEqual([false, true]);
    // Rewinding from hB to hC passes the entry: L1 relights far behind the creature and the log empties.
    const pruned1 = replayCanonical([...toShelter2, { rewindTo: H_C }]);
    expect(pruned1.died).toBe(false);
    expect(pruned1.final.lampLog).toEqual([]);
    expect(pruned1.session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
    expect(toggles(pruned1)).toHaveLength(1);
    // The second switch: L2 put out at hD, then pruned by the R4 rewind to hE; L1 stays lit throughout.
    const atR4 = replayCanonical(toShelter4);
    expect(atR4.final.lampLog).toEqual([{ lampId: L2, step: hourStep(H_D) }]);
    expect(atR4.session.lamps.map((lamp) => lamp.active)).toEqual([true, false]);
    const pruned2 = replayCanonical([...toShelter4, { rewindTo: H_E }]);
    expect(pruned2.died).toBe(false);
    expect(pruned2.final.lampLog).toEqual([]);
    expect(pruned2.session.lamps.map((lamp) => lamp.active)).toEqual([true, true]);
    expect(toggles(pruned2)).toHaveLength(2);
    // Advancing again to the exit replays nothing: still two manual events and an empty log.
    const finished = replayCanonical([...toShelter5, { advanceTo: H_F }, ...toExit]);
    expect(finished.completed).toBe(true);
    expect(toggles(finished)).toHaveLength(2);
    expect(finished.final.lampLog).toEqual([]);
  });

  it.each([
    ['L1', toShelter2, H_B, 8.6, L1],
    ['L2', toShelter4, H_D, 7.3, L2],
  ])(
    'keeps the %s entry when rewinding exactly to its step and drops it one step earlier, without replaying it',
    (_name, before, hour, later, lampId) => {
      const base = [...before, { advanceTo: later }];
      const exact = replayCanonical([...base, { rewindTo: hour }]);
      expect(exact.died).toBe(false);
      expect(exact.final.lampLog).toEqual([{ lampId, step: hourStep(hour) }]);
      const earlier = replayCanonical([...base, { rewindTo: hour - 1 / 60 }]);
      expect(earlier.died).toBe(false);
      expect(earlier.final.lampLog).toEqual([]);
      const again = replayCanonical([...base, { rewindTo: hour - 1 / 60 }, { advanceTo: later }]);
      expect(again.final.lampLog).toEqual([]);
      expect(again.session.lamps.every((lamp) => lamp.active)).toBe(true);
      expect(toggles(again)).toHaveLength(lampId === L1 ? 1 : 2);
    },
  );

  it.each([
    ['L1', [...toShelter1, { advanceTo: H_B }, toggle1, ...toR2.slice(0, 2)], H_B, IN_POOL_1, L2_ONLY],
    [
      'L2',
      [...toShelter3, { advanceTo: H_D }, toggle2, ...toR4.slice(0, 2)],
      H_D,
      IN_POOL_2,
      L1_ONLY,
    ],
  ])('dies when the %s prune rewind happens inside its pool, where the relit lamp alone kills', (_n, steps, hour, pool, mask) => {
    const stage = fixture();
    const at = hour - 1 / 60;
    const exposed = replayCanonical([...steps, { rewindTo: at }]);
    expect(exposed.died).toBe(true);
    expect(exposed.failure.hour).toBeCloseTo(at, 9);
    expect(sampleWorld(stage, at, mask).isSafe(pool)).toBe(true);
    expect(sampleWorld(stage, at, ALL).isSafe(pool)).toBe(false);
  });

  it('recovers from a premature L1 toggle and a deliberate relight in the shielded nook', () => {
    const result = replayCanonical([
      ...toShelter1,
      toggle1,
      { advanceTo: 4.6 },
      toggle1,
      { advanceTo: H_B },
      toggle1,
      ...toR2,
      { rewindTo: H_C },
      ...toR3,
      { advanceTo: H_D },
      toggle2,
      ...toR4,
      { rewindTo: H_E },
      ...toR5,
      { advanceTo: H_F },
      ...toExit,
    ]);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(toggles(result).map((event) => [event.lampId, event.on])).toEqual([
      [L1, false],
      [L1, true],
      [L1, false],
      [L2, false],
    ]);
    expect(result.final.lampLog).toEqual([]);
  });

  it('recovers from a deeper accidental rewind at R2 and overshoots and wrong-way moves at every refuge', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 4.7 },
        { rewindTo: H_A },
        ...toR1,
        { advanceTo: 9.2 },
        { rewindTo: H_B },
        toggle1,
        ...toR2,
        { rewindTo: 2.95 },
        { advanceTo: H_C },
        ...toR3,
        { advanceTo: 7.8 },
        { rewindTo: H_D },
        toggle2,
        ...toR4,
        { rewindTo: 5 },
        { advanceTo: H_E },
        ...toR5,
        { advanceTo: H_MAX },
        { rewindTo: H_F },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([]);
  });

  it(
    'cannot finish the whole stage forward-only or without any essential shadow caster, even rewinding, lamps out',
    () => {
      // Whole-stage, whole-window searches in the all-lamps-off relaxation, beside the per-sector ones.
      const stage = fixture();
      const whole = (variant, options = {}) => searchTimeExpanded(variant, { ...SEARCH, lampMask: OFF, ...options }).found;
      expect(whole(stage, { forwardOnly: true })).toBe(false);
      expect(whole(stage)).toBe(true);
      for (const [name, variant] of [
        ['landing sails', withoutSails(stage, MILL_A)],
        ['drying fabric', withoutMechanisms(stage, 'no-drying-fabric', [AWNING_B])],
        ['court sails', withoutSails(stage, MILL)],
        ['roof-walk fabric', withoutMechanisms(stage, 'no-roof-walk-fabric', [AWNING_D])],
        ['moon keep', withoutKeepShade(stage, [K1])],
        ['sun keep', withoutKeepShade(stage, [K2])],
        ['chamber shutter', withoutMechanisms(stage, 'chamber-open', [SHUTTER_A])],
        ['observatory shutter', withoutMechanisms(stage, 'observatory-open', [SHUTTER_C])],
      ]) {
        expect(whole(variant), name).toBe(false);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs the sails of both mills, both fabrics, and both keep shadows: removing each closes its leg and the route',
    () => {
      const stage = fixture();
      for (const [variant, key, target, from, steps, mask] of [
        [withoutSails(stage, MILL_A), 'a', H_A, START, toR1, ALL],
        [withoutMechanisms(stage, 'no-drying-fabric', [AWNING_B]), 'b', H_B, R1, toR2, L2_ONLY],
        [withoutSails(stage, MILL), 'c', H_C, R2, toR3, ALL],
        [withoutMechanisms(stage, 'no-roof-walk-fabric', [AWNING_D]), 'd', H_D, R3, toR4, L1_ONLY],
        [withoutKeepShade(stage, [K1]), 'e', H_E, R4, toR5, ALL],
        [withoutKeepShade(stage, [K2]), 'f', H_F, R5, toExit, ALL],
      ]) {
        const leg = legs(variant)[key];
        expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: OFF }).found, key).toBe(false);
        expect(routeOpen(legs(stage)[key], target, mask), `${key} control`).toBe(true);
        // Support colliders stay: the facades, both mill bodies, and the keep footprints.
        expect(sampleWorld(leg, target).colliders.length, key).toBe(sampleWorld(legs(stage)[key], target).colliders.length);
        const lampOff = variantOf(variant, 'from', { start: from, lamps: lampsOff(stage, [L1, L2]) });
        const result = replaySolution(lampOff, { solution: [{ advanceTo: target }, ...steps] });
        expect([result.completed, result.died], key).toEqual([false, true]);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('lets each rotating and static shadow cross its leg only around its own target, frozen with the clock', () => {
    const stage = fixture();
    // Each mill's sails stand square (horizontal and vertical) when they line up with their lane.
    const square = (id, hour) =>
      windmillBladeAnglesDegrees(spec(stage, id), hour).every((angle) => Math.min(angle % 90, 90 - (angle % 90)) < 1e-9);
    expect(square(MILL_A, LANDING_SAILS_ALIGNED)).toBe(true);
    expect(square(MILL, SAILS_ALIGNED)).toBe(true);
    // Each crossing checkpoint is lit with the lamps out at every other target hour.
    const targets = [H_A, H_B, H_C, H_D, H_E, H_F];
    // The mill court lies in the late-morning shadow of the lodge at hF, while the observatory gate is shut.
    expect(closedAt(stage, GATE_C, H_F)).toBe(true);
    for (const [point, own, skip = []] of [
      [ON_A, H_A],
      [ON_B, H_B],
      [ON_C, H_C, [H_F]],
      [ON_D, H_D],
      [ON_E, H_E],
      // At hD the low sun still shades the far court; the court stays closed then because its keep end is lit.
      [ON_F, H_F, [H_D]],
    ]) {
      for (const hour of targets.filter((value) => value !== own && !skip.includes(value))) {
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
    ['observatory', 'c', SHUTTER_C, GATE_C, WINDOW_C, IN_BEAM_C, H_C, R2, toR3, ALL],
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
      expect(routeOpen(legs(withSolidWall(stage, windowId, shutterId))[key], gate.openFrom + 0.15, mask)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it.each([
    ['chamber', 'a', SHUTTER_A, GATE_A, IN_BEAM_A, 4.07, 4.76],
    ['observatory', 'c', SHUTTER_C, GATE_C, IN_BEAM_C, 3, 3.69],
  ])(
    'needs the %s gate: forced closed it blocks the leg; open-but-lit and closed-but-shaded moon witnesses',
    (_name, key, shutterId, gateId, beam, openLit, closedShaded) => {
      const stage = fixture();
      const closed = legs(withGateClosed(stage, 'closed', gateId))[key];
      expect(searchTimeExpanded(closed, { ...SEARCH, lampMask: OFF }).found).toBe(false);
      const leg = legs(stage)[key];
      const open = legs(withoutMechanisms(stage, 'gate-open', [gateId]))[key];
      // Open but lit: the gate is open while the shutter is not yet closed, so the moon beam crosses the gallery.
      expect(closedAt(stage, gateId, openLit)).toBe(false);
      expect(isShutterClosed(spec(stage, shutterId), openLit)).toBe(false);
      expect(lightKinds(stage, openLit)).toEqual(['moon']);
      expect(sampleWorld(stage, openLit, ALL).isSafe(beam)).toBe(false);
      expect(routeOpen(leg, openLit, ALL)).toBe(false);
      // Closed but otherwise shaded: forcing the gate open reopens the leg.
      expect(closedAt(stage, gateId, closedShaded)).toBe(true);
      expect(isShutterClosed(spec(stage, shutterId), closedShaded)).toBe(true);
      expect(routeOpen(leg, closedShaded, ALL)).toBe(false);
      expect(routeOpen(open, closedShaded, ALL)).toBe(true);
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
  }, SEARCH_BUDGET_MS);

  it.each([
    ['chamber', 'advancing', [{ advanceTo: H_A }, ...toGateA, { walkTo: [40.25, -1.5] }, { advanceTo: 5, expectPush: true }]],
    ['chamber', 'rewinding', [{ advanceTo: H_A }, ...toGateA, { walkTo: [40.25, -1.5] }, { rewindTo: 3.8, expectPush: true }]],
    [
      'observatory',
      'advancing',
      [...toShelter2, { rewindTo: H_C }, ...toGateC, { walkTo: [136.25, -1.5] }, { advanceTo: 4, expectPush: true }],
    ],
    [
      'observatory',
      'rewinding',
      [...toShelter2, { rewindTo: H_C }, ...toGateC, { walkTo: [136.25, -1.5] }, { rewindTo: 2.92, expectPush: true }],
    ],
  ])('pushes once to the sheltered landing when the %s gate closes on the creature %s', (_gate, _name, solution) => {
    const result = replayCanonical(solution);
    expect(result.died).toBe(false);
    const pushes = result.events.filter((event) => event.type === 'pushed');
    expect(pushes).toHaveLength(1);
    expect(pushes[0].to.x).toBeLessThan(pushes[0].from.x);
  });

  it.each([
    ['the clock landing before the sails line up', [{ advanceTo: 3.9 }, ...toR1], 3.9, ['moon']],
    ['the chamber beam before the shutter closes', [{ advanceTo: 4 }, ...toR1], 4, ['moon']],
    ['the L1 pool while it is lit', [...toShelter1, { advanceTo: H_B }, ...toR2], H_B, ['sun']],
    ['the drying terrace before its fabric unrolls', [...toShelter1, { advanceTo: 7.6 }, toggle1, ...toR2], 7.6, ['sun']],
    ['the mill lane without rewinding', [...toShelter2, ...toR3], H_B, ['sun']],
    ['the observatory beam before the shutter closes', [...toShelter2, { rewindTo: 3 }, ...toR3], 3, ['moon']],
    ['the L2 pool while it is lit', [...toShelter3, { advanceTo: H_D }, ...toR4], H_D, ['sun']],
    ['the roof walk without advancing', [...toShelter3, toggle2, ...toR4], H_C, ['moon']],
    ['the battlement walk without rewinding', [...toShelter4, ...toR5], H_D, ['sun']],
    ['the battlement walk before the moon sinks', [...toShelter4, { rewindTo: 4.5 }, ...toR5], 4.5, ['moon']],
    ['the sunrise court at night', [...toShelter5, ...toExit], H_E, ['moon']],
    ['the sunrise court before the keep shadow swings in', [...toShelter5, { advanceTo: 8.8 }, ...toExit], 8.8, ['sun']],
  ])('dies on %s', (_name, solution, hour, kinds) => {
    const stage = fixture();
    const lethal = replayCanonical(solution);
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual(kinds);
  });

  it.each([
    ['clock landing', 'x', [1, 16], [-4, 1.5], H_A, ALL],
    ['clock landing to chamber junction', 'x', [15, 19], [-3.5, 0.5], H_A, ALL],
    ['lunar chamber', 'x', [17, 39], [-3.3, 0.3], H_A, ALL],
    ['first gate doorway', 'x', [38, 43], [-3.7, 0.7], H_A, ALL],
    ['chamber switch room to terrace door', 'x', [49, 56], [-0.5, 4.5], H_B, L2_ONLY],
    ['drying terrace', 'x', [54, 81], [-2, 4], H_B, L2_ONLY],
    ['drying lodge west doorway', 'x', [80, 85], [-0.75, 4], H_B, L2_ONLY],
    ['drying lodge east doorway', 'x', [93, 97], [-3.8, 0.8], H_C, ALL],
    ['mill lane', 'x', [96, 108], [-4, 1], H_C, ALL],
    ['mill lane to observatory junction', 'x', [107, 110], [-3.5, 0.5], H_C, ALL],
    ['lunar observatory gallery', 'x', [109, 135], [-3.3, 0.3], H_C, ALL],
    ['second gate doorway', 'x', [134, 139], [-3.7, 0.7], H_C, ALL],
    ['observatory switch room to roof walk door', 'x', [145, 152], [-0.5, 4.5], H_D, L1_ONLY],
    ['roof walk', 'x', [150, 177], [-2, 4], H_D, L1_ONLY],
    ['dawn lodge west doorway', 'x', [176, 181], [-0.75, 4], H_D, L1_ONLY],
    ['dawn lodge east doorway', 'x', [189, 194], [-4, 0.5], H_E, ALL],
    ['summit porch south doorway', 'y', [F_FROM.y - 3.5, F_FROM.y + 0.5], [F_FROM.x - 2.25, F_FROM.x + 2.25], H_F, ALL],
    ['meeting pad north doorway', 'y', [F_TO.y - 1.5, F_TO.y + 2.5], [F_TO.x - 3.25, F_TO.x + 3.25], H_F, ALL],
  ])('keeps the %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h, mask) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at, mask), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the summit porch west door 3 units wide, clear, and shaded through the E target margins', () => {
    // The door is only as wide as its 3-unit clear band: the jambs leave the creature's whole footprint free.
    for (const at of [H_E - 0.25, H_E, H_E + 0.25]) {
      const sample = sampleWorld(fixture(), at, ALL);
      const width = crossingWidth(sample, 'x', [E_TO.x - 2, E_TO.x + 4], [E_TO.y - 2.2, E_TO.y + 2.2]);
      expect(width, `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['battlement walk down the moon keep shadow', E_FROM, E_TO, H_E],
    ['sunrise court down the sun keep shadow', F_FROM, F_TO, H_F],
  ])('keeps the %s 3 units wide at the target and its margins', (_name, from, to, hour) => {
    for (const at of [hour - 0.25, hour, hour + 0.25]) {
      expect(segmentWidth(sampleWorld(fixture(), at, ALL), from, to, [-4, 4]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes the whole stage in all sixty-four ±0.25 h target combinations without a push', () => {
    const stage = fixture();
    // Each combination is the whole canonical replay from the stage start; a shared prefix is replayed once and its
    // immutable session branches into both margins of the next target.
    const segments = [
      (hour) => [{ advanceTo: hour }, ...toR1],
      (hour) => [{ advanceTo: hour }, toggle1, ...toR2],
      (hour) => [{ rewindTo: hour }, ...toR3],
      (hour) => [{ advanceTo: hour }, toggle2, ...toR4],
      (hour) => [{ rewindTo: hour }, ...toR5],
      (hour) => [{ advanceTo: hour }, ...toExit],
    ];
    const targets = [H_A, H_B, H_C, H_D, H_E, H_F];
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
          expect(result.final.lampLog).toEqual([]);
          finished.push(at);
        } else {
          // A prefix runs every step and stops at its refuge, short of the exit.
          expect(result.failure, `${at}`).toEqual(expect.objectContaining({ stepIndex: solution.length, reason: 'not-completed' }));
          branch(index + 1, result.session, at);
        }
      }
    };
    branch(0, undefined, []);
    expect(new Set(finished.map(String)).size).toBe(64);
  }, SEARCH_BUDGET_MS);

  it('resets the whole stage, both lamps, and the log after a restart past the second switch', () => {
    const stage = fixture();
    let session = replayCanonical(toShelter4).session;
    expect(session.lampLog).toHaveLength(1);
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

  it('meets the Stage 20 scale contract against the first nine stages with six sectors', () => {
    const stage = fixture();
    const first = levelRegistry.order.slice(0, 9).map((id) => walkingPoints(levelRegistry.getLevel(id)));
    const points = walkingPoints(stage.level);
    const length = routeLength(points);
    const diameter = routeDiameter(points);
    const span = stage.level.camera.horizontalSpan;
    expect(length).toBeGreaterThanOrEqual(1.5 * median(first.map(routeLength)));
    expect(diameter).toBeGreaterThanOrEqual(1.5 * median(first.map(routeDiameter)));
    expect(length / span).toBeGreaterThanOrEqual(3.5);
    const inset = {
      x: (span * VIEW.cameraFollowInset) / 2,
      y: (stage.level.camera.verticalSpan * VIEW.cameraFollowInset) / 2,
    };
    const targets = points.map((point) => followTarget(point, stage.level.bounds, inset));
    expect(routeLength(targets)).toBeGreaterThanOrEqual(2 * span);
    const centers = Object.values(SECTORS).map((box) => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }));
    expect(centers).toHaveLength(6);
    expect(routeLength(centers)).toBeGreaterThanOrEqual(2 * span);
  });

  describe('ending', () => {
    it('is the last campaign stage and the only one with ending data, with no stage after it', () => {
      expect(levelRegistry.plannedOrder.at(-1)).toBe(ID);
      expect(levelRegistry.order.at(-1)).toBe(ID);
      expect(levelRegistry.pending).toEqual([]);
      expect(nextStageId(levelRegistry.order, ID)).toBe(null);
      for (const id of levelRegistry.order) expect(Boolean(levelRegistry.getLevel(id).ending), id).toBe(id === ID);
      const { ending, exit } = fixture().level;
      // The cosmetic companion waits on the summit beside the covered meeting pad; the lap exit is local, in R5.
      expect(Math.hypot(ending.companion.x - exit.x, ending.companion.y - exit.y)).toBeLessThan(12);
      expect(ending.lapStart).toEqual({ x: EXIT.x, y: EXIT.y });
      const porch = SUMMIT_PORCH;
      expect(ending.lapExit.x > porch.minX && ending.lapExit.x < porch.maxX).toBe(true);
      expect(ending.lapExit.y > porch.minY && ending.lapExit.y < porch.maxY).toBe(true);
    });

    it('completes into the victory card and then the reunion: progress is saved with the campaign flag, and no Stage 21 loads', () => {
      const ctx = {
        order: levelRegistry.order,
        finalStageId: levelRegistry.plannedOrder.at(-1),
        isUnlocked: () => true,
        activeProfileId: 'p1',
        profileCount: 1,
        maxProfiles: 3,
        isValidName: () => true,
        canSkipReunion: false,
      };
      let result = { state: createFlowState(), effects: [] };
      for (const event of [
        { type: 'booted', webgl: true },
        { type: 'activate' },
        { type: 'levels' },
        { type: 'chooseStage', stageId: ID },
        { type: 'stageReady', stageId: ID },
        { type: 'tick', seconds: 60 },
      ]) {
        result = reduce(result.state, event, ctx);
      }
      expect(result.state).toMatchObject({ screen: 'playing', stageId: ID });
      const done = reduce(result.state, { type: 'stageCompleted', stageId: ID }, ctx);
      expect(done.state.screen).toBe('victory');
      expect(done.effects).toEqual(
        expect.arrayContaining([{ type: 'recordCompletion', stageId: ID }, { type: 'markCampaignComplete' }]),
      );
      const covering = reduce(done.state, { type: 'confirm' }, ctx);
      expect(covering.state).toMatchObject({ screen: 'victory', cover: { to: { kind: 'reunion' } } });
      expect(covering.effects).toEqual([]);
      const drawn = reduce(covering.state, { type: 'tick', seconds: 0 }, ctx);
      const reunion = reduce(drawn.state, { type: 'tick', seconds: FLOW.curtainCloseSeconds }, ctx);
      expect(reunion.state.screen).toBe('reunion');
      expect(reunion.effects).toEqual([{ type: 'playReunion', stageId: ID }]);
      for (const effects of [done.effects, reunion.effects]) {
        expect(effects.some((effect) => effect.type === 'startStage')).toBe(false);
      }
    });

    it('runs the immune lap from the completed session, in its final mechanism state, to the local lap exit', () => {
      const stage = fixture();
      const completed = replaySolution(stage);
      expect(completed.session.phase).toBe('complete');
      const lap = beginImmunityLap(completed.session, stage.world);
      // Same clock, lamps, and closed gates: only the light rule changes.
      expect(lap.session.clock).toEqual(completed.session.clock);
      expect(lap.session.lamps).toEqual(completed.session.lamps);
      expect(lap.session.rules.lethalLight).toBe(false);
      for (const gateId of [GATE_A, GATE_C]) {
        expect(lap.session.mechanisms.colliders.some((part) => part.structureId === gateId)).toBe(true);
      }
      const lapFixture = { ...stage, world: lap.world };
      const back = [...COURT_WALK.slice(0, -1).reverse().map(({ x, y }) => ({ walkTo: [x, y] })), { walkTo: [lap.world.exit.x, lap.world.exit.y] }];
      const run = replaySolution(lapFixture, { solution: back, session: lap.session });
      expect(run.completed).toBe(true);
      expect(run.died).toBe(false);
      expect(run.final.hour).toBeCloseTo(H_F, 9);
      // A restart returns to the lap start at the window start, still immune; the same walk now crosses moonlight.
      let session = lap.session;
      for (const restart of [true, false]) {
        session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, lap.world).session;
      }
      expect({ x: session.player.x, y: session.player.y }).toEqual(stage.level.ending.lapStart);
      expect(session.clock.step).toBe(0);
      const again = replaySolution(lapFixture, { solution: back, session });
      expect(again.completed).toBe(true);
      expect(again.died).toBe(false);
      const lethal = replaySolution(lapFixture, { solution: back, session: { ...session, rules: { lethalLight: true }, ruleOverrides: null },
      });
      expect(lethal.died).toBe(true);
    });
  });
});
