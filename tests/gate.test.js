import { describe, expect, it } from 'vitest';
import { GATE, PLAYER, SIM } from '../src/config.js';
import { exposureAt } from '../src/game/exposure.js';
import { fullShadeLightField, sessionAtHour } from './helpers/light-fixtures.js';
import { createSession, stepSession } from '../src/game/session.js';
import {
  gateMarks,
  gatePushProbes,
  isGateOpen,
  resolveGate,
  resolveGatePlayer,
  validateGate,
  validateRewindPrompt,
} from '../src/mechanisms/gate.js';
import { collectMarks } from '../src/mechanisms/registry.js';
import { validateLevel } from '../src/level/validate.js';
import { clockHour, hourToClockStep } from '../src/time/clock.js';
import {
  assertMechanismFramesDeterministic,
  assertPushFreeSides,
  assertPushReplays,
  assertValid,
  fixtureFromLevel,
  sampleWorld,
} from './helpers/level-harness.js';

const MINUTE = 1 / 60;
const PORTCULLIS = Object.freeze({
  id: 'portcullis',
  type: 'gate',
  x: 7.2,
  y: 1,
  w: 0.3,
  d: 3,
  h: 4.6,
  openFrom: 9,
  openTo: 10.5,
  pushTo: '-x',
  bars: 7,
});
// West edge of the bars minus the creature radius and the push clearance.
const PUSHED_X = PORTCULLIS.x - (PORTCULLIS.w / 2 + PLAYER.radius + GATE.pushClearance);
// Low wall masses flank the gate, so creature centers beyond its ends cannot overlap it.
const WALLS = [
  { id: 'north-mass', type: 'wall', x: 7.2, y: -2.25, w: 1, d: 3.5, h: 2 },
  { id: 'south-mass', type: 'wall', x: 7.2, y: 4.25, w: 1, d: 3.5, h: 2 },
];
// Floating roof whose shadow covers the west push targets in the morning.
const TARGET_ROOF = { id: 'target-roof', type: 'roof', x: 5.5, y: 1, w: 3, d: 4, z0: 1, z1: 1.3 };

/** A gatehouse yard; the sun comes from the west so the gate and walls never shade the west side. */
const gatehouse = ({ gate = {}, structures = [], mechanisms, ...overrides } = {}) => ({
  schemaVersion: 1,
  id: 'test-gatehouse',
  theme: 'castle',
  bounds: { minX: 0, maxX: 14, minY: -4, maxY: 6 },
  start: { x: 2, y: 1 },
  exit: { x: 12, y: 1, w: 1.6, d: 1.6 },
  time: { min: 6, max: 12 },
  sun: { azimuthOffsetDegrees: 180 },
  rules: { lethalLight: true },
  structures: [{ id: 'start-roof', type: 'roof', x: 2, y: 1, w: 3, d: 3, z0: 2.5, z1: 3 }, ...WALLS, ...structures],
  mechanisms: mechanisms ?? [{ ...PORTCULLIS, ...gate }],
  ...overrides,
});
const fixture = (options) => fixtureFromLevel(gatehouse(options));

describe('rewind lesson gate opt-in validation', () => {
  it('accepts absent and boolean flags, without changing physical gate output', () => {
    for (const rewindPrompt of [undefined, false, true]) {
      const level = gatehouse({ gate: { rewindPrompt } });
      expect(validateRewindPrompt(level.mechanisms[0], level)).toEqual([]);
      expect(resolveGate(level.mechanisms[0], 10.5)).toEqual(resolveGate(PORTCULLIS, 10.5));
      expect(validateLevel(level).ok).toBe(true);
    }
  });
  it('rejects non-boolean opt-ins through the registered level validator', () => {
    const level = gatehouse({ gate: { rewindPrompt: 'yes' } });
    expect(validateLevel(level).errors.some((error) => error.message.includes('rewindPrompt must be a boolean'))).toBe(
      true,
    );
  });
  it('rejects only the second opted-in mechanism and supports a copied spec', () => {
    const first = { ...PORTCULLIS, rewindPrompt: true };
    const second = { ...first, id: 'second', x: 8 };
    const level = gatehouse({ mechanisms: [first, second] });
    expect(validateRewindPrompt(first, level)).toEqual([]);
    const message = 'only one mechanism may set rewindPrompt (already set by "portcullis")';
    expect(validateRewindPrompt(second, level)).toEqual([message]);
    expect(validateRewindPrompt({ ...second }, level)).toEqual([message]);
  });
  it('requires opposite start and exit sides on the thickness axis, including points on the plane', () => {
    const spec = { ...PORTCULLIS, rewindPrompt: true };
    const message = 'rewindPrompt requires start and exit on opposite sides of the gate plane';
    for (const x of [spec.x, 9])
      expect(validateRewindPrompt(spec, gatehouse({ start: { x, y: 1 } }))).toContain(message);
    expect(validateRewindPrompt(spec, gatehouse({ exit: { x: spec.x, y: 1 } }))).toContain(message);
    const horizontal = { ...spec, w: 3, d: 0.3 };
    expect(validateRewindPrompt(horizontal, gatehouse({ start: { x: 2, y: -2 }, exit: { x: 12, y: 3 } }))).toEqual([]);
    expect(validateRewindPrompt(horizontal, gatehouse({ start: { x: 2, y: 2 }, exit: { x: 12, y: 3 } }))).toContain(
      message,
    );
    expect(validateRewindPrompt(spec, { start: null, exit: null })).toEqual([]);
    const noExit = gatehouse({ gate: { rewindPrompt: true } });
    delete noExit.exit;
    expect(validateLevel(noExit).errors.some((error) => error.message.includes(message))).toBe(true);
  });
});

const advance = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
const rewind = { ...advance, timeDirection: -1 };
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };

/** Real initial session moved to an exact clock hour with the creature at `position`. */
const sessionAt = ({ world }, hour, position = world.start) => sessionAtHour(world, hour, position);

const step = (session, input, { world }) => stepSession(session, input, SIM.stepSeconds, world);

/** Steps time until the clock reaches `hour`; fails instead of hanging when the clock stops (e.g. on death). */
function turnClockTo(session, hour, fixtureOrWorld) {
  const world = fixtureOrWorld.world ?? fixtureOrWorld;
  let current = session;
  const target = hourToClockStep(hour, world.time);
  while (current.clock.step !== target) {
    const next = stepSession(current, current.clock.step < target ? advance : rewind, SIM.stepSeconds, world).session;
    if (next.clock.step === current.clock.step) throw new Error(`clock stopped at step ${current.clock.step}`);
    current = next;
  }
  return current;
}

/** The same world under full shade: mechanisms unchanged, but the creature can never die while time sweeps. */
const fullyShaded = (world) => ({ ...world, lightField: fullShadeLightField(world.bounds) });
const pushedEvents = (events) => events.filter((event) => event.type === 'pushed');
const validationErrors = (level) => validateLevel(level).errors.map((error) => error.message);
const bars = (output) => output.parts.filter((part) => part.role === 'gate-bar');

describe('gate opening and closing', () => {
  it('opens exactly at openFrom and closes exactly at openTo', () => {
    expect(isGateOpen(PORTCULLIS, 9 - MINUTE)).toBe(false);
    expect(isGateOpen(PORTCULLIS, 9)).toBe(true);
    expect(isGateOpen(PORTCULLIS, 10.5 - MINUTE)).toBe(true);
    expect(isGateOpen(PORTCULLIS, 10.5)).toBe(false);
    // The session reaches the closing threshold exactly on the whole-step clock.
    const { world } = fixture();
    expect(clockHour({ step: hourToClockStep(10.5, world.time) }, world.time)).toBe(10.5);
  });

  it('adds no parts or colliders while open', () => {
    const output = resolveGate(PORTCULLIS, 9.75);
    expect(output.parts).toEqual([]);
    expect(output.colliders).toEqual([]);
    expect(output.state.open).toBe(true);
  });

  it('adds one full-footprint collider and non-collidable bar and rail occluders while closed', () => {
    const output = resolveGate(PORTCULLIS, 8);
    expect(output.state.open).toBe(false);
    expect(output.colliders).toEqual([
      { structureId: 'portcullis', role: 'gate', x: 7.2, y: 1, w: 0.3, d: 3, z0: 0, z1: 4.6 },
    ]);
    const rails = output.parts.filter((part) => part.role === 'gate-rail');
    expect(bars(output)).toHaveLength(7);
    expect(rails).toHaveLength(GATE.railHeights.length);
    expect(output.parts).toHaveLength(7 + GATE.railHeights.length);
    for (const part of output.parts) expect(part).toMatchObject({ collidable: false, appearance: 'metal' });
    for (const part of rails) expect(part.z0).toBeGreaterThan(0);
    const [first, last] = [bars(output)[0], bars(output).at(-1)];
    expect(first.y - first.d / 2).toBeCloseTo(PORTCULLIS.y - PORTCULLIS.d / 2, 9);
    expect(last.y + last.d / 2).toBeCloseTo(PORTCULLIS.y + PORTCULLIS.d / 2, 9);
    expect(first).toMatchObject({ x: 7.2, w: 0.3, d: GATE.barWidth, z0: 0, z1: 4.6 });
  });
});

describe('gate analytical shadow', () => {
  it('closed bars cast a lattice shadow with a lit gap between bars', () => {
    const gatehouseFixture = fixture();
    const sample = sampleWorld(gatehouseFixture, 8);
    const [, , , barA, barB] = bars(resolveGate(PORTCULLIS, 8));
    // Both points lie inside the solid footprint, so only the bars can shade them.
    expect(sample.isSafe({ x: PORTCULLIS.x, y: barA.y })).toBe(true);
    expect(sample.isSafe({ x: PORTCULLIS.x, y: (barA.y + barB.y) / 2 })).toBe(false);
  });
});

describe('gate push', () => {
  it('pushes the creature to the pushTo side when the gate closes while advancing', () => {
    const gatehouseFixture = fixture();
    const { session, events } = step(
      sessionAt(gatehouseFixture, 10.5 - MINUTE, { x: 7.2, y: 1 }),
      advance,
      gatehouseFixture,
    );
    expect(clockHour(session.clock, gatehouseFixture.world.time)).toBe(10.5);
    expect(pushedEvents(events)).toHaveLength(1);
    expect(session.player).toMatchObject({ x: PUSHED_X, y: 1 });
  });

  it('pushes the creature to the pushTo side when the gate closes while rewinding', () => {
    const gatehouseFixture = fixture();
    const { session, events } = step(sessionAt(gatehouseFixture, 9, { x: 7.2, y: 1.5 }), rewind, gatehouseFixture);
    expect(session.clock.step).toBe(hourToClockStep(9, gatehouseFixture.world.time) - 1);
    expect(pushedEvents(events)).toHaveLength(1);
    expect(session.player).toMatchObject({ x: PUSHED_X, y: 1.5 });
  });

  it('pushes toward pushTo even when the center is on the far side of the gate plane', () => {
    const gatehouseFixture = fixture();
    const { session } = step(sessionAt(gatehouseFixture, 10.5 - MINUTE, { x: 7.8, y: 1 }), advance, gatehouseFixture);
    expect(session.player).toMatchObject({ x: PUSHED_X, y: 1 });
  });

  it('pushes toward pushTo when the center lies exactly on the gate plane', () => {
    for (const pushTo of ['-x', '+x']) {
      const { player } = resolveGatePlayer({ ...PORTCULLIS, pushTo }, 10.5, { x: 7.2, y: 0.4 }, PLAYER.radius);
      expect(player.x).toBeCloseTo(pushTo === '-x' ? PUSHED_X : 7.2 + (0.15 + PLAYER.radius + GATE.pushClearance), 9);
    }
    const sideways = { ...PORTCULLIS, w: 3, d: 0.3, pushTo: '+y' };
    const { player } = resolveGatePlayer(sideways, 8, { x: 7.5, y: 1 }, PLAYER.radius);
    expect(player).toMatchObject({ x: 7.5, y: 1 + (0.15 + PLAYER.radius + GATE.pushClearance) });
  });

  it('keeps the lateral coordinate and leaves distance and heading unchanged after a push', () => {
    const gatehouseFixture = fixture();
    const before = sessionAt(gatehouseFixture, 10.5 - MINUTE, { x: 7.3, y: 1.4, distance: 12.5, heading: 1.25 });
    const { session } = step(before, advance, gatehouseFixture);
    expect(session.player).toMatchObject({ x: PUSHED_X, y: 1.4, distance: 12.5, heading: 1.25, moving: false });
  });

  it('does not push a creature that only touches the gate edge', () => {
    // Binary-exact sizes: the center sits exactly one radius from the east face.
    const gate = { ...PORTCULLIS, x: 0, y: 0, w: 0.5, d: 4, pushTo: '-x' };
    const player = { x: 1, y: 0 };
    expect(resolveGatePlayer(gate, 8, player, 0.75)).toEqual({ player, pushed: null });
    expect(resolveGatePlayer(gate, 8, { x: 1 - 2 ** -20, y: 0 }, 0.75).pushed).not.toBeNull();
  });

  it('does not push when the clock does not change', () => {
    const gatehouseFixture = fixture();
    // An overlapping creature at a closed hour stays put while time is held still or pinned at max.
    const still = step(sessionAt(gatehouseFixture, 10.5, { x: 7.2, y: 1 }), idle, gatehouseFixture);
    expect(pushedEvents(still.events)).toEqual([]);
    const atMax = step(sessionAt(gatehouseFixture, 12, { x: 7.2, y: 1 }), advance, gatehouseFixture);
    expect(atMax.events).toEqual([{ type: 'timeLimitReached', edge: 'max' }]);
    expect(atMax.session.player).toMatchObject({ x: 7.2, y: 1 });
  });
});

describe('gate events', () => {
  it('emits a single pushed event with mechanism id, from and to', () => {
    const gatehouseFixture = fixture({ structures: [TARGET_ROOF] });
    const { session, events } = step(
      sessionAt(gatehouseFixture, 10.5 - MINUTE, { x: 7.1, y: 0.8 }),
      advance,
      gatehouseFixture,
    );
    expect(pushedEvents(events)).toEqual([
      { type: 'pushed', mechanismId: 'portcullis', from: { x: 7.1, y: 0.8 }, to: { x: PUSHED_X, y: 0.8 } },
    ]);
    expect(events.map((event) => event.type)).not.toContain('died');
    expect(session.phase).toBe('alive');
  });

  it('emits died in the same step when the push target is lit', () => {
    const gatehouseFixture = fixture();
    const { session, events } = step(
      sessionAt(gatehouseFixture, 10.5 - MINUTE, { x: 7.2, y: 1 }),
      advance,
      gatehouseFixture,
    );
    expect(events.map((event) => event.type)).toEqual(['mechanismChanged', 'pushed', 'died']);
    expect(session.phase).toBe('dying');
  });

  it('does not emit pushed when the gate opens over the creature', () => {
    const gatehouseFixture = fixture({ structures: [TARGET_ROOF] });
    const position = { x: 7.2, y: 1 };
    const opening = step(sessionAt(gatehouseFixture, 9 - MINUTE, position), advance, gatehouseFixture);
    expect(pushedEvents(opening.events)).toEqual([]);
    expect(opening.session.player).toMatchObject(position);
    const reopening = step(sessionAt(gatehouseFixture, 10.5, position), rewind, gatehouseFixture);
    expect(pushedEvents(reopening.events)).toEqual([]);
  });
});

describe('gate determinism', () => {
  it('resolves identical parts and colliders for the same hour reached by advancing or rewinding', () => {
    const gatehouseFixture = fixture({ structures: [TARGET_ROOF] });
    const shaded = fullyShaded(gatehouseFixture.world);
    const forward = turnClockTo(createSession(shaded), 10.5, shaded);
    const backward = turnClockTo(turnClockTo(createSession(shaded), 12, shaded), 10.5, shaded);
    const direct = resolveGate(PORTCULLIS, 10.5);
    for (const session of [forward, backward]) {
      expect(session.mechanisms.parts).toEqual(direct.parts);
      expect(session.mechanisms.colliders).toEqual(direct.colliders);
      expect(session.mechanisms.states.portcullis).toEqual(direct.state);
    }
    expect(() => assertMechanismFramesDeterministic(gatehouseFixture)).not.toThrow();
  });

  it('produces the same session state after push and rewind back into the open interval as a fresh session at that hour', () => {
    const gatehouseFixture = fixture({ structures: [TARGET_ROOF] });
    const { world } = gatehouseFixture;
    const pushed = step(sessionAt(gatehouseFixture, 10.5 - MINUTE, { x: 7.2, y: 1 }), advance, gatehouseFixture);
    expect(pushedEvents(pushed.events)).toHaveLength(1);
    const session = turnClockTo(pushed.session, 9.75, gatehouseFixture);
    expect(session.phase).toBe('alive');
    const fresh = sessionAt(gatehouseFixture, 9.75);
    expect(session.mechanisms.parts).toEqual(fresh.mechanisms.parts);
    expect(session.mechanisms.colliders).toEqual(fresh.mechanisms.colliders);
    expect(session.mechanisms.states).toEqual(fresh.mechanisms.states);
    expect(session.shadows).toEqual(exposureAt(world, 9.75).shadows);
    expect(session.player).toMatchObject({ x: PUSHED_X, y: 1 });
  });
});

describe('gate validation', () => {
  it('rejects a gate whose pushTo side is blocked by a wall', () => {
    const blocker = { id: 'west-block', type: 'wall', x: 6, y: 1, w: 0.6, d: 1, h: 2 };
    expect(validationErrors(gatehouse({ structures: [blocker] }))).toEqual([
      expect.stringMatching(
        /^"portcullis": push target at y=[\d.-]+ overlaps a collider .* at hour 6 \(pushTo "-x"\)$/,
      ),
    ]);
    expect(() => assertPushFreeSides(fixture({ structures: [blocker] }))).toThrow(/\[push-free-side\].*"west-block"/);
  });

  it('rejects a gate whose push target leaves the stage bounds', () => {
    const level = gatehouse({ bounds: { minX: 6.5, maxX: 14, minY: -4, maxY: 6 }, start: { x: 10, y: 1 } });
    level.structures = WALLS;
    expect(validationErrors(level)).toEqual([expect.stringMatching(/"portcullis": push target .* leaves bounds/)]);
  });

  it('rejects a gate whose push target overlaps another closed gate at the same hour', () => {
    const inner = { ...PORTCULLIS, id: 'inner', x: 6.2, openFrom: 6, openTo: 10 };
    expect(validationErrors(gatehouse({ mechanisms: [PORTCULLIS, inner] }))).toEqual([
      expect.stringMatching(/^"portcullis": push target .* at hour 10\.5 \(pushTo "-x"\)$/),
    ]);
  });

  it('rejects pushTo along the gate length axis', () => {
    expect(validateGate({ ...PORTCULLIS, pushTo: '+y' }, null)).toEqual([
      'pushTo must lie on the thickness axis ("+x" or "-x")',
    ]);
    expect(validateGate({ ...PORTCULLIS, pushTo: 'west' }, null)).toEqual([
      'pushTo must be one of "+x", "-x", "+y", "-y"',
    ]);
    expect(validateGate({ ...PORTCULLIS, w: 3 }, null)).toEqual([
      'w and d must differ (the smaller one is the thickness)',
    ]);
  });

  it('rejects openFrom not lower than openTo and hours outside 0-48', () => {
    expect(validateGate({ ...PORTCULLIS, openFrom: 10.5 }, null)).toEqual(['openFrom must be lower than openTo']);
    expect(validateGate({ ...PORTCULLIS, openTo: 48.5 }, null)).toEqual(['openTo must be an hour in [0, 48]']);
    expect(validateGate({ ...PORTCULLIS, openFrom: -1 }, null)).toEqual(['openFrom must be an hour in [0, 48]']);
    expect(validateGate({ ...PORTCULLIS, bars: 30 }, null)).toEqual([
      `bars (30) of width ${GATE.barWidth} do not fit the gate length 3`,
    ]);
    expect(validateGate({ ...PORTCULLIS, color: 'red' }, null)).toEqual(['unknown key "color"']);
  });

  it('accepts a gate with clear space on the pushTo side', () => {
    const gatehouseFixture = fixture();
    expect(() => assertValid(gatehouseFixture)).not.toThrow();
    expect(() => assertPushFreeSides(gatehouseFixture)).not.toThrow();
  });
});

describe('gate level-test hooks', () => {
  it('replays the push in both time directions, dying only on a lit target', () => {
    expect(assertPushReplays(fixture())).toEqual([
      { mechanismId: 'portcullis', direction: -1, hour: clockHour({ step: 179 }, gatehouse().time), died: true },
      { mechanismId: 'portcullis', direction: 1, hour: 10.5, died: true },
    ]);
    expect(assertPushReplays(fixture({ structures: [TARGET_ROOF] })).map((replay) => replay.died)).toEqual([
      false,
      false,
    ]);
  });

  it('offers push probes only while closed, all toward pushTo', () => {
    expect(gatePushProbes(PORTCULLIS, 9.75)).toEqual([]);
    const probes = gatePushProbes(PORTCULLIS, 8);
    expect(probes.length).toBeGreaterThan(0);
    for (const { from, to } of probes) {
      expect(to.x).toBe(PUSHED_X);
      expect(to.y).toBe(from.y);
      expect(resolveGatePlayer(PORTCULLIS, 8, from, PLAYER.radius).pushed?.to).toEqual(to);
    }
  });
});

describe('gate marks', () => {
  it('exposes open and close marks in a stable order', () => {
    expect(gateMarks(PORTCULLIS)).toEqual([
      { hour: 9, kind: 'open' },
      { hour: 10.5, kind: 'close' },
    ]);
    expect(collectMarks([PORTCULLIS], { min: 6, max: 12 })).toEqual([
      { hour: 9, kind: 'open', mechanismId: 'portcullis', mechanismType: 'gate' },
      { hour: 10.5, kind: 'close', mechanismId: 'portcullis', mechanismType: 'gate' },
    ]);
  });
});
