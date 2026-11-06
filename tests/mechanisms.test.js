import { describe, expect, it } from 'vitest';
import { PLAYER, SIM } from '../src/config.js';
import {
  assertMechanismOutput,
  collectMarks,
  createMechanismRegistry,
  prepareMechanisms,
  registryFromGlob,
  validateMechanisms,
} from '../src/mechanisms/registry.js';
import { createMechanismSystem } from '../src/game/mechanisms.js';
import { createSession, stepSession } from '../src/game/session.js';
import { validateLevel } from '../src/level/validate.js';
import { createLightField, isPointInShadow } from '../src/shadow/query.js';
import { sessionAtHour } from './helpers/light-fixtures.js';

import { getClockMaxStep } from '../src/time/clock.js';
import { getSunState } from '../src/time/sun.js';
import testDoor from './fixtures/mechanisms/test-door.js';

const registry = createMechanismRegistry([testDoor]);
const TIME = { min: 6, max: 18 };
const BOUNDS = { minX: -20, maxX: 20, minY: -20, maxY: 20 };
const MINUTE = 1 / 60;
// Flat, non-solid shade covering x in [-10, 4] and y in [-3, 3] at every daytime hour.
const SHELTER = { structureId: 'shelter', role: 'roof', x: -3, y: 0, w: 14, d: 6, z0: 0, z1: 0.001 };

const door = (overrides = {}) => ({
  id: 'door',
  type: 'test-door',
  x: 0,
  y: 0,
  w: 1,
  d: 4,
  h: 0.05,
  closed: { from: 9, to: 12 },
  pushTo: 'east',
  ...overrides,
});

const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
const advance = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
const rewind = { ...advance, timeDirection: -1 };
const walkEast = { ...idle, movement: { x: 1, y: 0, timeMode: false } };

function doorWorld(specs = [door()], colliders = []) {
  return {
    start: { x: -5, y: 0 },
    bounds: BOUNDS,
    time: TIME,
    colliders,
    lightField: createLightField([SHELTER], BOUNDS),
    mechanisms: createMechanismSystem({ specs, registry, staticColliders: colliders }),
  };
}

/** Session state at an unwrapped hour with the creature at `position`. */
const sessionAt = sessionAtHour;

function run(session, input, steps, world) {
  let current = session;
  const events = [];
  for (let step = 0; step < steps; step++) {
    const result = stepSession(current, input, SIM.stepSeconds, world);
    current = result.session;
    events.push(...result.events);
  }
  return { session: current, events };
}

const types = (events) => events.map((event) => event.type);
const mechanismEvents = (events) => events.filter((event) => ['mechanismChanged', 'pushed'].includes(event.type));

const yardLevel = () => ({
  schemaVersion: 1,
  id: 'test-yard',
  theme: 'castle',
  bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
  start: { x: -6, y: -6 },
  time: { min: 6, max: 17.5 },
  rules: { lethalLight: true },
  structures: [{ id: 'yard-wall', type: 'wall', x: 0, y: 4, w: 6, d: 1, h: 3 }],
});

describe('mechanism registry', () => {
  it('createMechanismRegistry rejects a definition without evaluate or validate', () => {
    expect(() => createMechanismRegistry([{ type: 'a', validate: () => [] }])).toThrow(/evaluate/);
    expect(() => createMechanismRegistry([{ type: 'a', evaluate: () => ({}) }])).toThrow(/validate/);
    expect(() => createMechanismRegistry([{ ...testDoor, type: '' }])).toThrow(/non-empty string/);
  });

  it('createMechanismRegistry rejects duplicate types and non-function optional hooks', () => {
    expect(() => createMechanismRegistry([testDoor, { ...testDoor }])).toThrow(/twice/);
    for (const hook of ['resolvePlayer', 'marks', 'pushProbes', 'prepare']) {
      expect(() => createMechanismRegistry([{ ...testDoor, [hook]: 'not a function' }])).toThrow(hook);
    }
    const accepted = createMechanismRegistry([{ ...testDoor, pushProbes: () => [] }]);
    expect(accepted.types()).toEqual(['test-door']);
    expect(accepted.has('test-door')).toBe(true);
  });

  it('prepareMechanisms replaces specs with their prepare result and leaves the others and the level untouched', () => {
    const preparing = createMechanismRegistry([
      testDoor,
      {
        ...testDoor,
        type: 'linked-door',
        prepare: (spec, level) => ({ ...spec, frameHeight: level.structures.find((s) => s.id === spec.frameId).h }),
      },
    ]);
    const plain = door();
    const linked = { id: 'linked', type: 'linked-door', frameId: 'frame' };
    const level = { bounds: BOUNDS, structures: [{ id: 'frame', h: 3 }], mechanisms: [plain, linked] };
    const before = structuredClone(level);
    const specs = prepareMechanisms(level.mechanisms, level, preparing);
    expect(specs[0]).toBe(plain);
    expect(specs[1]).toEqual({ ...linked, frameHeight: 3 });
    expect(level).toEqual(before);
  });

  it('registryFromGlob rejects a module whose type does not match its file name', () => {
    expect(() => registryFromGlob({ './gate.js': { default: testDoor } })).toThrow(/expected "gate"/);
    expect(() => registryFromGlob({ './gate.js': {} })).toThrow(/default export/);
    expect(registryFromGlob({ './test-door.js': { default: testDoor } }).get('test-door')).toBe(testDoor);
  });
});

describe('mechanism validation', () => {
  it('validateMechanisms returns no issues when the level has no mechanisms', () => {
    expect(validateMechanisms(yardLevel(), registry)).toEqual([]);
    expect(validateMechanisms({ ...yardLevel(), mechanisms: [] }, registry)).toEqual([]);
    expect(validateMechanisms({ ...yardLevel(), mechanisms: 'gate' }, registry)).toEqual([]);
  });

  it('validateMechanisms reports unknown types with the known type list', () => {
    const level = { ...yardLevel(), mechanisms: [{ id: 'gate', type: 'gate' }] };
    expect(validateMechanisms(level, registry)).toEqual([
      { path: 'mechanisms[0].type', message: '"gate": unknown mechanism type "gate" (known: test-door)' },
    ]);
    expect(validateMechanisms(level, createMechanismRegistry([]))).toEqual([
      {
        path: 'mechanisms[0].type',
        message: '"gate": unknown mechanism type "gate" (no mechanism types are registered)',
      },
    ]);
  });

  it('validateMechanisms prefixes type messages with the mechanism path and id', () => {
    const level = { ...yardLevel(), mechanisms: [door(), door({ id: 'bad-door', h: 0, color: 'red' })] };
    expect(validateMechanisms(level, registry)).toEqual([
      { path: 'mechanisms[1]', message: '"bad-door": unknown key "color"' },
      { path: 'mechanisms[1]', message: '"bad-door": h must be > 0' },
    ]);

    const throwing = createMechanismRegistry([
      {
        ...testDoor,
        validate() {
          throw new Error('boom');
        },
      },
    ]);
    expect(validateMechanisms({ ...yardLevel(), mechanisms: [door()] }, throwing)).toEqual([
      { path: 'mechanisms[0]', message: '"door": validator threw: boom' },
    ]);
    const malformed = createMechanismRegistry([{ ...testDoor, validate: () => 'fine' }]);
    expect(validateMechanisms({ ...yardLevel(), mechanisms: [door({ id: undefined })] }, malformed)).toEqual([
      { path: 'mechanisms[0]', message: '(missing id): validator must return an array of strings' },
    ]);
  });

  it('validateLevel uses the mechanism registry and rejects duplicate mechanism ids across the level', () => {
    expect(validateLevel({ ...yardLevel(), mechanisms: [door()] }, { mechanisms: registry })).toEqual({
      ok: true,
      errors: [],
    });

    const duplicate = { ...yardLevel(), mechanisms: [door({ id: 'yard-wall' })] };
    expect(validateLevel(duplicate, { mechanisms: registry }).errors).toEqual([
      { path: 'mechanisms[0].id', message: 'id "yard-wall" is already used by structures[0]' },
    ]);

    const unknown = { ...yardLevel(), mechanisms: [{ id: 'gate', type: 'gate' }] };
    expect(validateLevel(unknown, { mechanisms: registry }).errors).toEqual([
      { path: 'mechanisms[0].type', message: '"gate": unknown mechanism type "gate" (known: test-door)' },
    ]);
  });
});

describe('mechanism determinism and output', () => {
  it('evaluate returns deeply equal output for the same hour regardless of call history', () => {
    const spec = door();
    const first = testDoor.evaluate(spec, 7);
    testDoor.evaluate(spec, 9);
    expect(testDoor.evaluate(spec, 7)).toEqual(first);

    const system = createMechanismSystem({ specs: [spec], registry, staticColliders: [] });
    const before = system.frameAt(7);
    const closed = system.frameAt(9, before);
    const after = system.frameAt(7, closed);
    expect(after).not.toBe(before);
    expect(after).toEqual(before);
    expect(createMechanismSystem({ specs: [spec], registry, staticColliders: [] }).frameAt(7)).toEqual(before);
    expect(closed.states.door).toEqual({ closed: true });
  });

  it('evaluate does not mutate the mechanism spec', () => {
    const spec = door();
    const before = structuredClone(spec);
    const system = createMechanismSystem({ specs: [spec], registry, staticColliders: [] });
    for (const hour of [6, 9, 10.5, 12, 17]) {
      testDoor.evaluate(spec, hour);
      system.frameAt(hour);
      system.resolvePlayer({ x: 0, y: 0 }, hour - 1, hour, system.frameAt(hour), BOUNDS, PLAYER.radius);
    }
    expect(spec).toEqual(before);
  });

  it('test-door output satisfies assertMechanismOutput across the stage window', () => {
    const spec = door();
    for (let hour = TIME.min; hour <= TIME.max; hour += 0.25) {
      expect(() => assertMechanismOutput(testDoor.evaluate(spec, hour), spec)).not.toThrow();
    }
    const valid = testDoor.evaluate(spec, 10);
    const broken = [
      { ...valid, parts: [{ ...valid.parts[0], structureId: 'other' }] },
      { ...valid, parts: [{ ...valid.parts[0], w: 0 }] },
      { ...valid, parts: [{ ...valid.parts[0], z0: 2, z1: 1 }] },
      { ...valid, parts: [{ ...valid.parts[0], vertices: [{ x: 0, y: 0, z: -1 }] }] },
      { ...valid, colliders: [{ x: 0, y: 0, w: 1, d: Number.NaN }] },
      { ...valid, state: { closed: { nested: true } } },
      { ...valid, colliders: undefined },
    ];
    for (const output of broken) expect(() => assertMechanismOutput(output, spec)).toThrow(/Mechanism "door"/);
  });
});

describe('mechanism system', () => {
  it('frameAt reuses the previous frame when the hour is unchanged', () => {
    const system = createMechanismSystem({ specs: [door()], registry, staticColliders: [] });
    const frame = system.frameAt(10);
    expect(system.frameAt(10, frame)).toBe(frame);
    expect(system.frameAt(10 + MINUTE, frame)).not.toBe(frame);
  });

  it('a system without mechanisms keeps the static collider array identity', () => {
    const staticColliders = [{ x: 0, y: 0, w: 1, d: 1 }];
    const empty = createMechanismSystem({ specs: [], registry, staticColliders });
    const morning = empty.frameAt(7);
    const noon = empty.frameAt(12, morning);
    expect(morning.solidColliders).toBe(staticColliders);
    expect(noon.solidColliders).toBe(staticColliders);
    expect(noon.parts).toBe(morning.parts);
    expect(noon.colliders).toBe(morning.colliders);
    expect(noon.states).toBe(morning.states);

    const withDoor = createMechanismSystem({ specs: [door()], registry, staticColliders });
    expect(withDoor.frameAt(7).solidColliders).toBe(staticColliders);
    expect(withDoor.frameAt(10).solidColliders).toEqual([...staticColliders, { x: 0, y: 0, w: 1, d: 4 }]);
  });

  it('changes reports one mechanismChanged entry only when a state value differs', () => {
    const specs = [door(), door({ id: 'late-door', closed: { from: 15, to: 16 } })];
    const system = createMechanismSystem({ specs, registry, staticColliders: [] });
    expect(system.changes(system.frameAt(7), system.frameAt(8))).toEqual([]);
    expect(system.changes(system.frameAt(8), system.frameAt(10))).toEqual([
      { mechanismId: 'door', mechanismType: 'test-door', state: { closed: true }, previous: { closed: false } },
    ]);
  });

  it('collectMarks sorts marks by hour and drops marks outside the time window', () => {
    const specs = [
      door({ id: 'b-door', closed: { from: 9, to: 12 } }),
      door({ id: 'a-door', closed: { from: 5, to: 9 } }),
      door({ id: 'late-door', closed: { from: 17, to: 19 } }),
    ];
    expect(collectMarks(specs, TIME, registry)).toEqual([
      { hour: 9, kind: 'open', mechanismId: 'a-door', mechanismType: 'test-door' },
      { hour: 9, kind: 'close', mechanismId: 'b-door', mechanismType: 'test-door' },
      { hour: 12, kind: 'open', mechanismId: 'b-door', mechanismType: 'test-door' },
      { hour: 17, kind: 'close', mechanismId: 'late-door', mechanismType: 'test-door' },
    ]);
    const unmarked = createMechanismRegistry([{ ...testDoor, marks: undefined }]);
    expect(collectMarks(specs, TIME, unmarked)).toEqual([]);
  });
});

describe('mechanisms in the session', () => {
  it('a closed door blocks player movement and an open door lets the player through', () => {
    const world = doorWorld();
    const closed = run(sessionAt(world, 10, { x: -2, y: 0 }), walkEast, 60, world).session;
    expect(closed.phase).toBe('alive');
    expect(closed.player.x).toBeCloseTo(-0.5 - PLAYER.radius, 9);

    const open = run(sessionAt(world, 7, { x: -2, y: 0 }), walkEast, 60, world).session;
    expect(open.phase).toBe('alive');
    expect(open.player.x).toBeCloseTo(3, 9);
  });

  it('advancing across the closing hour emits mechanismChanged once with the previous state', () => {
    const world = doorWorld();
    const { session, events } = run(sessionAt(world, 9 - 2 * MINUTE), advance, 4, world);
    expect(session.phase).toBe('alive');
    expect(mechanismEvents(events)).toEqual([
      {
        type: 'mechanismChanged',
        mechanismId: 'door',
        mechanismType: 'test-door',
        state: { closed: true },
        previous: { closed: false },
      },
    ]);
    expect(types(events)).toEqual(['hourCrossed', 'mechanismChanged']);
    expect(session.mechanisms.states.door).toEqual({ closed: true });
  });

  it('no mechanism event is emitted when the hour does not change', () => {
    const world = doorWorld();
    const start = sessionAt(world, 9);
    const still = stepSession(start, idle, SIM.stepSeconds, world);
    expect(still.events).toEqual([]);
    expect(still.session.mechanisms).toBe(start.mechanisms);

    const atMax = { ...sessionAt(world, TIME.max), clock: { step: getClockMaxStep(TIME), limit: null } };
    const pushed = stepSession(atMax, advance, SIM.stepSeconds, world);
    expect(pushed.session.clock.limit).toBe('max');
    expect(pushed.events).toEqual([{ type: 'timeLimitReached', edge: 'max' }]);
    expect(pushed.session.mechanisms).toBe(atMax.mechanisms);
  });

  it('the door shadow protects a point only while the door is closed', () => {
    const tallDoor = door({ x: 10, y: 10, w: 1, d: 1, h: 12 });
    const world = doorWorld([tallDoor]);
    // A point 2 units down the shadow ray of the tall door, clear of its collider.
    const shadePoint = (hour) => {
      const { direction } = getSunState(hour);
      const length = Math.hypot(direction.x, direction.y);
      return { x: tallDoor.x - (direction.x / length) * 2, y: tallDoor.y - (direction.y / length) * 2 };
    };

    const closedPoint = shadePoint(10);
    const closed = stepSession(sessionAt(world, 10 - MINUTE, closedPoint), advance, SIM.stepSeconds, world);
    expect(closed.session.phase).toBe('alive');
    expect(
      isPointInShadow(
        closedPoint,
        closed.session.shadows.filter((shadow) => shadow.dynamic),
      ),
    ).toBe(true);

    const openPoint = shadePoint(12);
    const opened = stepSession(sessionAt(world, 12 - MINUTE, openPoint), advance, SIM.stepSeconds, world);
    expect(types(opened.events)).toEqual(['hourCrossed', 'mechanismChanged', 'died']);
    expect(opened.session.phase).toBe('dying');
    expect(opened.session.shadows.some((shadow) => shadow.dynamic)).toBe(false);
  });

  it('rewinding across the closing hour restores the open frame and emits mechanismChanged', () => {
    const world = doorWorld();
    const before = sessionAt(world, 9 - MINUTE);
    const closed = stepSession(before, advance, SIM.stepSeconds, world).session;
    const { session, events } = run(closed, rewind, 1, world);
    expect(mechanismEvents(events)).toEqual([
      {
        type: 'mechanismChanged',
        mechanismId: 'door',
        mechanismType: 'test-door',
        state: { closed: false },
        previous: { closed: true },
      },
    ]);
    expect(session.mechanisms).toEqual(before.mechanisms);
    expect(session.shadows).toEqual(before.shadows);
    const back = run(session, walkEast, 72, world).session;
    expect(back.player.x).toBeCloseTo(1, 9);
  });

  it('a door closing on the player pushes it to pushTo and emits pushed', () => {
    const world = doorWorld();
    const { session, events } = run(sessionAt(world, 9 - MINUTE, { x: 0.2, y: 1 }), advance, 1, world);
    const to = { x: 0.5 + PLAYER.radius + 1e-6, y: 1 };
    expect(mechanismEvents(events)).toEqual([
      expect.objectContaining({ type: 'mechanismChanged', mechanismId: 'door' }),
      { type: 'pushed', mechanismId: 'door', from: { x: 0.2, y: 1 }, to },
    ]);
    expect(session.phase).toBe('alive');
    expect(session.player).toMatchObject(to);

    const west = doorWorld([door({ pushTo: 'west' })]);
    const pushedWest = run(sessionAt(west, 9 - MINUTE, { x: 0.2, y: 1 }), advance, 1, west).session;
    expect(pushedWest.player.x).toBeCloseTo(-0.5 - PLAYER.radius, 5);
  });

  it('a push into sunlight emits pushed and died in the same step', () => {
    const world = doorWorld([door({ x: 3.5 })]);
    const { session, events } = run(sessionAt(world, 9 - MINUTE, { x: 3.5, y: 0 }), advance, 1, world);
    expect(types(events)).toEqual(['hourCrossed', 'mechanismChanged', 'pushed', 'died']);
    expect(session.phase).toBe('dying');
    expect(session.player.x).toBeCloseTo(4 + PLAYER.radius, 5);
  });

  it('reset restores the frame evaluated at time.min', () => {
    const world = doorWorld();
    const closed = sessionAt(world, 10);
    expect(closed.mechanisms.states.door).toEqual({ closed: true });
    const { session, events } = stepSession(closed, { ...idle, restart: true }, SIM.stepSeconds, world);
    expect(events).toEqual([{ type: 'reset', cause: 'restart' }]);
    expect(session.mechanisms).toEqual(world.mechanisms.frameAt(TIME.min));
    expect(session.mechanisms.states.door).toEqual({ closed: false });
  });

  it('a hand-written world without mechanisms collides against world.colliders', () => {
    const wall = { x: 0, y: 0, w: 1, d: 4 };
    const world = { ...doorWorld([], [wall]), mechanisms: undefined, start: { x: -2, y: 0 } };
    const session = createSession(world);
    expect(session.mechanisms.parts).toEqual([]);
    const moved = run(session, walkEast, 60, world).session;
    expect(moved.phase).toBe('alive');
    expect(moved.player.x).toBeCloseTo(-0.5 - PLAYER.radius, 9);
  });
});
