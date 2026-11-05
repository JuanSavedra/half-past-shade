import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config.js';
import { stepSession } from '../src/game/session.js';
import { compileLevel } from '../src/level/compile.js';
import { compile as compileWindowWall, openingBox } from '../src/level/kit/window-wall.js';
import { validateLevel } from '../src/level/validate.js';
import { assertMechanismOutput, collectMarks, mechanismRegistry } from '../src/mechanisms/registry.js';
import shutterType, {
  SHUTTER_ROLE,
  isShutterClosed,
  prepareShutter,
  resolveShutter,
  shutterMarks,
} from '../src/mechanisms/shutter.js';
import { clipPolygonToBounds, pointInPolygon, projectDirectionalShadow } from '../src/shadow/geometry.js';
import { clockHour } from '../src/time/clock.js';
import { getLighting } from '../src/time/lighting.js';
import { sessionAtHour } from './helpers/light-fixtures.js';
import {
  assertMechanismFramesDeterministic,
  assertStartSafeThroughWindow,
  assertValid,
  fixtureFromLevel,
  sampleWorld,
} from './helpers/level-harness.js';

const BOUNDS = { minX: -10, maxX: 10, minY: -10, maxY: 10 };
const TICK = 1 / 60;

/** Reference wall: 6 long on x, 0.6 thick, 4 tall, one centered opening 2 wide from z 0.5 to z 3. */
const H1 = Object.freeze({
  id: 'w',
  type: 'window-wall',
  x: 0,
  y: 0,
  w: 6,
  d: 0.6,
  h: 4,
  openings: Object.freeze([Object.freeze({ offset: 0, width: 2, sill: 0.5, lintel: 3 })]),
});
const SPEC = Object.freeze({ id: 'w-shutter', type: 'shutter', wallId: 'w', opening: 0, closeFrom: 20, closeTo: 23 });

/** @param {number} x @param {number} y @param {number} z Unit vector toward the light. */
const toward = (x, y, z) => {
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
};
const NORTH_45 = toward(0, -1, 1);
const DIRECTIONS = [NORTH_45, toward(0.35, -1, 0.9), toward(0.3, -1, 0.15)];

const footprint = ({ x, y, w, d }) => [
  { x: x - w / 2, y: y - d / 2 },
  { x: x + w / 2, y: y - d / 2 },
  { x: x + w / 2, y: y + d / 2 },
  { x: x - w / 2, y: y + d / 2 },
];
/** True when no prism shades the point, using only shadow/geometry.js. */
const isLit = (point, prisms, direction) =>
  !prisms.some((prism) => {
    const polygon = clipPolygonToBounds(
      projectDirectionalShadow(footprint(prism), prism.z0, prism.z1, direction),
      BOUNDS,
    );
    return polygon.length >= 3 && pointInPolygon(point, polygon);
  });
function litGrid(prisms, direction) {
  const flags = [];
  for (let x = -4 + 0.0137; x <= 4; x += 0.1)
    for (let y = -4 + 0.0071; y <= 8; y += 0.1) flags.push(isLit({ x, y }, prisms, direction));
  return flags;
}

/** A yard with a roofed start in a corner, the given walls and mechanisms, and a 19:00–24:00 window. */
const yard = ({ structures = [H1], mechanisms = [SPEC], time = { min: 19, max: 24 }, moon } = {}) => ({
  schemaVersion: 1,
  id: 'test-shutter-yard',
  theme: 'castle',
  bounds: BOUNDS,
  start: { x: -8, y: -8 },
  time,
  ...(moon === undefined ? {} : { moon }),
  rules: { lethalLight: true },
  structures: [{ id: 'start-roof', type: 'roof', x: -8, y: -8, w: 3, d: 3, z0: 0.3, z1: 0.6 }, ...structures],
  mechanisms,
});
const prepared = (spec = SPEC, level = yard()) => prepareShutter(spec, level);
const shutterErrors = (level) =>
  validateLevel(level)
    .errors.filter((error) => error.path.startsWith('mechanisms'))
    .map((error) => `${error.path}: ${error.message}`);

describe('shutter schedule', () => {
  it('is closed from closeFrom inclusive to closeTo exclusive', () => {
    expect(isShutterClosed(SPEC, 19.99)).toBe(false);
    expect(isShutterClosed(SPEC, 20)).toBe(true);
    expect(isShutterClosed(SPEC, 22.99)).toBe(true);
    expect(isShutterClosed(SPEC, 23)).toBe(false);
  });

  it('does not normalize unwrapped hours', () => {
    const late = { ...SPEC, closeFrom: 23.5, closeTo: 25 };
    expect(isShutterClosed(late, 24.5)).toBe(true);
    expect(isShutterClosed(late, 0.5)).toBe(false);
    expect(isShutterClosed(late, 25)).toBe(false);
  });

  it('returns deep-equal output for the same hour regardless of call order', () => {
    const spec = prepared();
    const before = structuredClone(spec);
    const first = resolveShutter(spec, 22);
    for (const hour of [10, 24, 20, 23]) resolveShutter(spec, hour);
    expect(resolveShutter(spec, 22)).toEqual(first);
    expect(spec).toEqual(before);
  });

  it('toggles at the same hours when the clock runs forward and backward', () => {
    const { world } = fixtureFromLevel(yard());
    const system = world.mechanisms;
    const forward = Array.from({ length: 301 }, (_, tick) => 19 + tick / 60);
    const hours = [...forward, ...forward.slice(0, -1).reverse()];
    const transitions = [];
    const partsByHour = new Map();
    let previous;
    for (const hour of hours) {
      const frame = system.frameAt(hour, previous);
      expect(frame.states[SPEC.id].closed).toBe(20 <= hour && hour < 23);
      if (previous) {
        for (const change of system.changes(previous, frame)) transitions.push([hour, change.state.closed]);
      }
      const key = hour.toFixed(9);
      if (partsByHour.has(key)) expect(frame.parts).toEqual(partsByHour.get(key));
      else partsByHour.set(key, frame.parts);
      previous = frame;
    }
    // Closes at 20 and opens at 23 going forward; closes crossing 23 and opens crossing 20 going back.
    expect(transitions).toEqual([
      [expect.closeTo(20, 9), true],
      [expect.closeTo(23, 9), false],
      [expect.closeTo(23 - TICK, 9), true],
      [expect.closeTo(20 - TICK, 9), false],
    ]);
  });

  it('never changes colliders', () => {
    const spec = prepared();
    for (let hour = 19; hour <= 24; hour += 0.25) expect(resolveShutter(spec, hour).colliders).toEqual([]);
    const { world, compiled } = fixtureFromLevel(yard());
    expect(world.mechanisms.frameAt(19.99).solidColliders).toEqual(compiled.colliders);
    expect(world.mechanisms.frameAt(20).solidColliders).toEqual(compiled.colliders);
  });

  it('reports the next change hour', () => {
    const spec = prepared();
    expect(resolveShutter(spec, 19).state).toEqual({ closed: false, nextChangeHour: 20 });
    expect(resolveShutter(spec, 21).state).toEqual({ closed: true, nextChangeHour: 23 });
    expect(resolveShutter(spec, 23.5).state).toEqual({ closed: false, nextChangeHour: null });
  });

  it('exposes close and open marks', () => {
    expect(shutterMarks(SPEC)).toEqual([
      { hour: 20, kind: 'close' },
      { hour: 23, kind: 'open' },
    ]);
    expect(collectMarks([prepared()], { min: 21, max: 24 }).map((mark) => mark.hour)).toEqual([23]);
  });
});

describe('shutter geometry', () => {
  it('prepare attaches the full-thickness opening box without mutating the spec', () => {
    for (const wall of [H1, { ...H1, w: 0.6, d: 6 }]) {
      const level = yard({ structures: [wall] });
      const wallBefore = structuredClone(wall);
      const specBefore = structuredClone(SPEC);
      const result = prepareShutter(SPEC, level);
      expect(result.box).toEqual(openingBox(wall, 0));
      expect(result).not.toBe(SPEC);
      expect(SPEC).toEqual(specBefore);
      expect(wall).toEqual(wallBefore);
    }
    expect(prepareShutter(SPEC, yard()).box).toEqual({ x: 0, y: 0, w: 2, d: 0.6, z0: 0.5, z1: 3 });
    expect(() => prepareShutter({ ...SPEC, wallId: 'start-roof' }, yard())).toThrow();
  });

  it('the world evaluates the prepared spec and never mutates the level', () => {
    const level = yard();
    const before = structuredClone(level);
    const { world } = fixtureFromLevel(level);
    expect(world.mechanisms.specs[0].box).toEqual(openingBox(H1, 0));
    expect(compileLevel(level).mechanisms).toEqual(level.mechanisms);
    expect(level).toEqual(before);
  });

  it('a closed shutter blocks the beam and an open one lets it through', () => {
    const spec = prepared();
    const wallParts = compileWindowWall(H1).parts;
    const closed = resolveShutter(spec, 21).parts;
    expect(closed).toEqual([expect.objectContaining({ role: SHUTTER_ROLE, structureId: SPEC.id, collidable: false })]);
    expect(isLit({ x: 0, y: 1.75 }, [...wallParts, ...closed], NORTH_45)).toBe(false);
    expect(resolveShutter(spec, 23.5).parts).toEqual([]);
    expect(isLit({ x: 0, y: 1.75 }, wallParts, NORTH_45)).toBe(true);
  });

  it('a closed shutter makes the wall shadow identical to a solid wall', () => {
    const layouts = [
      H1,
      { ...H1, openings: [{ offset: 2, width: 2, sill: 0, lintel: 4 }] },
      {
        ...H1,
        openings: [
          { offset: 1, width: 2, sill: 1, lintel: 2.5 },
          { offset: -1, width: 2, sill: 0.5, lintel: 3 },
        ],
      },
    ];
    for (const wall of layouts) {
      const level = yard({ structures: [wall] });
      const shutters = wall.openings.map(
        (_, index) => resolveShutter(prepareShutter({ ...SPEC, id: `s${index}`, opening: index }, level), 21).parts,
      );
      const prisms = [...compileWindowWall(wall).parts, ...shutters.flat()];
      const solid = [{ x: wall.x, y: wall.y, w: wall.w, d: wall.d, z0: 0, z1: wall.h }];
      for (const direction of DIRECTIONS) expect(litGrid(prisms, direction)).toEqual(litGrid(solid, direction));
    }
  });

  it('shutter output satisfies the mechanism output contract', () => {
    const spec = prepared();
    for (let hour = 19; hour <= 24; hour += 0.25) {
      expect(() => assertMechanismOutput(resolveShutter(spec, hour), spec)).not.toThrow();
    }
    expect(mechanismRegistry.get('shutter')).toBe(shutterType);
  });
});

describe('shutter validation and harness integration', () => {
  it('reports readable errors for invalid shutter references and schedules', () => {
    const errorsFor = (overrides, extra = {}) =>
      shutterErrors(yard({ mechanisms: [{ ...SPEC, ...overrides }], ...extra }));
    const prefix = 'mechanisms[0]: "w-shutter": ';
    expect(errorsFor({ wallId: 'nope' })).toContainEqual(`${prefix}unknown wall "nope"`);
    expect(errorsFor({ wallId: 'start-roof' })).toContainEqual(`${prefix}structure "start-roof" is not a window-wall`);
    expect(errorsFor({ opening: 1 })).toContainEqual(`${prefix}opening 1 does not exist on wall "w"`);
    expect(errorsFor({ opening: 0.5 })).toContainEqual(`${prefix}opening 0.5 does not exist on wall "w"`);
    expect(errorsFor({ closeFrom: 23 })).toContainEqual(`${prefix}closeFrom must be lower than closeTo`);
    expect(errorsFor({ closeTo: 49 })).toContainEqual(
      expect.stringContaining('closeTo must be a finite hour in [0, 48]'),
    );
    expect(errorsFor({ closeFrom: 8, closeTo: 19 })).toContainEqual(
      `${prefix}shutter never closes inside the stage window`,
    );
    expect(errorsFor({ closeFrom: 24.5, closeTo: 26 })).toContainEqual(
      `${prefix}shutter never closes inside the stage window`,
    );
    expect(errorsFor({ closeFrom: 19, closeTo: 25 })).toContainEqual(
      `${prefix}shutter never opens inside the stage window`,
    );
    expect(errorsFor({ color: 'oak' })).toContainEqual(`${prefix}unknown key "color"`);
    const twice = shutterErrors(yard({ mechanisms: [SPEC, { ...SPEC, id: 'w-shutter-2' }] }));
    expect(twice).toEqual(['mechanisms[1]: "w-shutter-2": opening 0 of wall "w" already has shutter "w-shutter"']);
    // A schedule that changes at a window bound is still valid.
    expect(errorsFor({ closeFrom: 19, closeTo: 24 })).toEqual([]);
    expect(errorsFor({})).toEqual([]);
  });

  /**
   * Window wall facing the light at `hour`, and the ground point P where the ray through the opening center at
   * mid-opening height lands.
   */
  function beamSetup(hour, sky) {
    const light = getLighting(hour, sky).lights;
    expect(light).toHaveLength(1);
    const direction = light[0].direction;
    const alongX = Math.abs(direction.y) >= Math.abs(direction.x);
    const wall = alongX
      ? { ...H1, w: 8, d: 0.6, h: 4, openings: [{ offset: 0, width: 3, sill: 0.5, lintel: 3 }] }
      : { ...H1, w: 0.6, d: 8, h: 4, openings: [{ offset: 0, width: 3, sill: 0.5, lintel: 3 }] };
    const zMid = (0.5 + 3) / 2;
    const point = { x: -(direction.x * zMid) / direction.z, y: -(direction.y * zMid) / direction.z };
    expect(point.x).toBeGreaterThan(BOUNDS.minX);
    expect(point.x).toBeLessThan(BOUNDS.maxX);
    expect(point.y).toBeGreaterThan(BOUNDS.minY);
    expect(point.y).toBeLessThan(BOUNDS.maxY);
    return { wall, point };
  }

  it('a closed shutter makes the beam point safe in the real world sample', () => {
    // Noon sun.
    const sun = beamSetup(12, undefined);
    const day = { structures: [sun.wall], time: { min: 8, max: 16 }, moon: null };
    const shutter = { ...SPEC, closeFrom: 11, closeTo: 13 };
    const closedDay = fixtureFromLevel(yard({ ...day, mechanisms: [shutter] }));
    expect(sampleWorld(closedDay, 12).isSafe(sun.point)).toBe(true);
    expect(sampleWorld(closedDay, 13).isSafe(sun.point)).toBe(false);
    expect(sampleWorld(fixtureFromLevel(yard({ ...day, mechanisms: [] })), 12).isSafe(sun.point)).toBe(false);

    // The lethal moon passes through the same opening at night.
    const night = fixtureFromLevel(yard({ structures: [], mechanisms: [] }));
    const moon = beamSetup(21, night.world.sky);
    const dark = { structures: [moon.wall], time: { min: 19, max: 24 } };
    expect(sampleWorld(fixtureFromLevel(yard({ ...dark })), 21).isSafe(moon.point)).toBe(true);
    expect(sampleWorld(fixtureFromLevel(yard({ ...dark })), 23.5).isSafe(moon.point)).toBe(false);
    expect(sampleWorld(fixtureFromLevel(yard({ ...dark, mechanisms: [] })), 21).isSafe(moon.point)).toBe(false);
  });

  it('emits mechanismChanged in both clock directions through the session', () => {
    const { world } = fixtureFromLevel(yard());
    const advance = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
    const rewind = { ...advance, timeDirection: -1 };
    const run = (session, input, ticks) => {
      const events = [];
      let current = session;
      for (let tick = 0; tick < ticks; tick++) {
        const result = stepSession(current, input, SIM.stepSeconds, world);
        current = result.session;
        for (const event of result.events) {
          if (event.type === 'mechanismChanged') events.push({ ...event, hour: clockHour(current.clock, world.time) });
          expect(event.type).not.toBe('died');
        }
      }
      return { session: current, events };
    };
    const forward = run(sessionAtHour(world, 19.5), advance, 240);
    expect(forward.events.map(({ hour, state, previous }) => [hour, previous.closed, state.closed])).toEqual([
      [expect.closeTo(20, 9), false, true],
      [expect.closeTo(23, 9), true, false],
    ]);
    const backward = run(forward.session, rewind, 240);
    expect(backward.events.map(({ hour, state, previous }) => [hour, previous.closed, state.closed])).toEqual([
      [expect.closeTo(23 - TICK, 9), false, true],
      [expect.closeTo(20 - TICK, 9), true, false],
    ]);
    expect(backward.events.every((event) => event.mechanismType === 'shutter')).toBe(true);
  });

  it('passes the shared harness checks for a test-only fixture level', () => {
    const fixture = fixtureFromLevel(yard());
    expect(() => assertValid(fixture)).not.toThrow();
    expect(() => assertStartSafeThroughWindow(fixture)).not.toThrow();
    expect(() => assertMechanismFramesDeterministic(fixture)).not.toThrow();
  });
});
