import { describe, expect, it, vi } from 'vitest';
import { AWNING, PLAYER, SIM } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { validateLevel } from '../src/level/validate.js';
import awningType, {
  AWNING_FABRIC_ROLE,
  AWNING_POST_ROLE,
  awningExtent,
  awningMarks,
  awningPhase,
  awningSlab,
  resolveAwning,
} from '../src/mechanisms/awning.js';
import { assertMechanismOutput, collectMarks } from '../src/mechanisms/registry.js';
import { moveCircle } from '../src/player/collision.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';
import { pointInPolygon } from '../src/shadow/geometry.js';
import { clockHour, hourToClockStep } from '../src/time/clock.js';
import { getSunState } from '../src/time/sun.js';
import { fixtureFromLevel, sampleWorld } from './helpers/level-harness.js';

const STEP_HOURS = 1 / 60;
const AWNING_EAST = Object.freeze({
  id: 'awning-east',
  type: 'awning',
  x: 8,
  y: 0,
  w: 6,
  d: 3.4,
  z0: 4.4,
  z1: 4.6,
  anchor: 'south',
  openFrom: 8.5,
  openTo: 9.5,
});
const AWNING_WEST = Object.freeze({
  id: 'awning-west',
  type: 'awning',
  x: -4,
  y: 0,
  w: 6,
  d: 3.4,
  z0: 4.4,
  z1: 4.6,
  anchor: 'south',
  openFrom: 10,
  openTo: 12,
  posts: 'none',
});
const ANCHORS = ['north', 'south', 'east', 'west'];
const BOUNDS = { minX: -10, maxX: 16, minY: -10, maxY: 6 };

const fabricOf = (output) => output.parts.filter((part) => part.role === AWNING_FABRIC_ROLE);
const rectOf = ({ x, y, w, d }) => ({ x, y, w, d });
/** Shoelace area of a polygon. */
const area = (polygon) =>
  Math.abs(
    polygon.reduce((sum, point, index) => {
      const next = polygon[(index + 1) % polygon.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0) / 2,
  );
const insideRect = (point, rect) =>
  Math.abs(point.x - rect.x) <= rect.w / 2 && Math.abs(point.y - rect.y) <= rect.d / 2;

/** A covered-walk yard: a low static roof shelters the start and AW-E hangs over the walk. */
const yard = (mechanisms = [AWNING_EAST]) => ({
  schemaVersion: 1,
  id: 'test-awning-yard',
  theme: 'castle',
  bounds: BOUNDS,
  start: { x: -7, y: 3 },
  exit: { x: 14, y: 3, w: 1.6, d: 1.6 },
  time: { min: 6, max: 11 },
  rules: { lethalLight: true },
  structures: [{ id: 'start-roof', type: 'roof', x: -7, y: 3, w: 4, d: 4, z0: 0.3, z1: 0.6 }],
  mechanisms,
});
const validationErrors = (level) => validateLevel(level).errors.map((error) => error.message);

describe('awning extent by hour', () => {
  it('extent is zero at and before openFrom and at and after openTo', () => {
    for (const hour of [6, 8, 8.5, 9.5, 10, 11]) expect(awningExtent(AWNING_EAST, hour)).toBe(0);
  });

  it('extent ramps linearly while unrolling and rolling up', () => {
    expect(awningExtent(AWNING_EAST, 8.625)).toBeCloseTo(0.5, 12);
    expect(awningExtent(AWNING_EAST, 9.375)).toBeCloseTo(0.5, 12);
  });

  it('extent is one between the two transitions', () => {
    for (const hour of [8.75, 9, 9.25]) expect(awningExtent(AWNING_EAST, hour)).toBe(1);
  });

  it('phase names follow the extent', () => {
    expect(awningPhase(AWNING_EAST, 8.5)).toBe('retracted');
    expect(awningPhase(AWNING_EAST, 8.625)).toBe('extending');
    expect(awningPhase(AWNING_EAST, 8.75)).toBe('extended');
    expect(awningPhase(AWNING_EAST, 9.25)).toBe('extended');
    expect(awningPhase(AWNING_EAST, 9.375)).toBe('retracting');
    expect(awningPhase(AWNING_EAST, 9.5)).toBe('retracted');
  });

  it('zero transition behaves as an open interval', () => {
    const instant = { ...AWNING_EAST, transitionHours: 0 };
    expect(awningExtent(instant, 8.5)).toBe(0);
    expect(awningExtent(instant, 8.5001)).toBe(1);
    expect(awningExtent(instant, 9.4999)).toBe(1);
    expect(awningExtent(instant, 9.5)).toBe(0);
  });
});

describe('awning transition continuity', () => {
  const T = AWNING.transitionHours;

  it('extent is continuous across every transition boundary', () => {
    for (const boundary of [8.5, 8.5 + T, 9.5 - T, 9.5]) {
      const jump = Math.abs(awningExtent(AWNING_EAST, boundary - 1e-9) - awningExtent(AWNING_EAST, boundary + 1e-9));
      expect(jump).toBeLessThan(1e-6);
    }
  });

  it('extent never decreases while unrolling and never increases while rolling up', () => {
    const samples = (from, to) => Array.from({ length: 16 }, (_, index) => from + ((to - from) * index) / 15);
    const unrolling = samples(8.5, 8.5 + T).map((hour) => awningExtent(AWNING_EAST, hour));
    const rolling = samples(9.5 - T, 9.5).map((hour) => awningExtent(AWNING_EAST, hour));
    for (let index = 1; index < unrolling.length; index++) {
      expect(unrolling[index]).toBeGreaterThanOrEqual(unrolling[index - 1]);
      expect(rolling[index]).toBeLessThanOrEqual(rolling[index - 1]);
    }
  });
});

describe('awning rewind and determinism', () => {
  it('the same hour yields deeply equal output regardless of call history', async () => {
    const reference = resolveAwning(AWNING_EAST, 9);
    for (const hour of [7, 9, 8.6]) resolveAwning(AWNING_EAST, hour);
    expect(resolveAwning(AWNING_EAST, 9)).toEqual(reference);
    vi.resetModules();
    const fresh = await import('../src/mechanisms/awning.js');
    expect(fresh.default.evaluate(AWNING_EAST, 9)).toEqual(reference);
  });

  it('rewinding to an hour reproduces the forward state', () => {
    const window = { min: 6, max: 11 };
    const maxStep = hourToClockStep(window.max, window);
    const forward = new Map();
    for (let step = 0; step <= maxStep; step++) {
      forward.set(step, resolveAwning(AWNING_EAST, clockHour({ step }, window)));
    }
    let checkedTransitions = 0;
    for (let step = maxStep; step >= 0; step--) {
      const output = resolveAwning(AWNING_EAST, clockHour({ step }, window));
      const expected = forward.get(step);
      expect(output.state.phase).toBe(expected.state.phase);
      expect(Math.abs(output.state.extent - expected.state.extent)).toBeLessThanOrEqual(1e-9);
      expect(output).toEqual(expected);
      if (output.state.phase === 'extending' || output.state.phase === 'retracting') checkedTransitions++;
    }
    expect(checkedTransitions).toBeGreaterThan(0);
  });

  it('evaluate does not mutate the spec', () => {
    const frozen = Object.freeze({ ...AWNING_EAST, posts: 'anchor' });
    for (const hour of [8, 8.625, 9, 9.375]) expect(() => resolveAwning(frozen, hour)).not.toThrow();
  });

  it('output satisfies assertMechanismOutput across the window', () => {
    for (const anchor of ANCHORS) {
      for (const posts of ['anchor', 'none']) {
        const spec = { ...AWNING_EAST, anchor, posts };
        for (let index = 0; index <= 100; index++) {
          expect(() => assertMechanismOutput(awningType.evaluate(spec, 6 + index * 0.05), spec)).not.toThrow();
        }
      }
    }
  });
});

describe('awning slab geometry', () => {
  it('slab length equals extent times depth from the anchor edge', () => {
    const anchorEdge = {
      south: (r) => r.y + r.d / 2,
      north: (r) => r.y - r.d / 2,
      east: (r) => r.x + r.w / 2,
      west: (r) => r.x - r.w / 2,
    };
    for (const anchor of ANCHORS) {
      const spec = { ...AWNING_EAST, anchor };
      const ns = anchor === 'north' || anchor === 'south';
      const depth = ns ? spec.d : spec.w;
      for (const extent of [0.25, 0.5, 1]) {
        const slab = awningSlab(spec, extent);
        expect(anchorEdge[anchor](slab)).toBeCloseTo(anchorEdge[anchor](spec), 12);
        expect(ns ? slab.d : slab.w).toBeCloseTo(extent * depth, 12);
        expect(ns ? slab.w : slab.d).toBe(ns ? spec.w : spec.d);
      }
    }
  });

  it('fully extended slab equals the declared rectangle', () => {
    for (const anchor of ANCHORS) {
      const spec = { ...AWNING_EAST, anchor };
      expect(awningSlab(spec, 1)).toEqual(rectOf(spec));
      expect(rectOf(fabricOf(resolveAwning(spec, 9))[0])).toEqual(rectOf(spec));
    }
  });

  it('retracted awning emits no fabric part', () => {
    expect(awningSlab(AWNING_EAST, 0)).toBeNull();
    for (const hour of [6, 8.5, 9.5, 11]) expect(fabricOf(resolveAwning(AWNING_EAST, hour))).toEqual([]);
  });

  it('extended awning casts a detached shadow that grows with extent', () => {
    const sun = getSunState(9);
    const shadowsAt = (extent) => {
      const slab = awningSlab(AWNING_EAST, extent);
      const parts = slab ? [{ structureId: AWNING_EAST.id, role: AWNING_FABRIC_ROLE, ...slab, z0: 4.4, z1: 4.6 }] : [];
      return createShadowField([], BOUNDS).update(sun, parts);
    };
    const full = shadowsAt(1);
    expect(full).toHaveLength(1);
    const polygon = full[0].polygon;
    const centroid = {
      x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
      y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length,
    };
    // The shadow falls away from the rectangle: its center is shaded ground the fabric does not cover.
    expect(insideRect(centroid, AWNING_EAST)).toBe(false);
    expect(pointInPolygon(centroid, polygon)).toBe(true);
    expect(isPointInShadow(centroid, full)).toBe(true);
    expect(isPointInShadow(centroid, shadowsAt(0))).toBe(false);
    const areas = [0.25, 0.5, 1].map((extent) => area(shadowsAt(extent)[0].polygon));
    expect(areas[0]).toBeLessThan(areas[1]);
    expect(areas[1]).toBeLessThan(areas[2]);
  });
});

describe('awning collision', () => {
  const withPosts = { ...AWNING_EAST, posts: 'anchor' };

  it('fabric never contributes colliders at any hour', () => {
    for (let index = 0; index <= 100; index++) {
      const output = resolveAwning(withPosts, 6 + index * 0.05);
      expect(output.colliders).toHaveLength(2);
      for (const collider of output.colliders) expect(collider.w).toBe(AWNING.postWidth);
    }
  });

  it('anchor posts are the only colliders and never change with the hour', () => {
    const reference = resolveAwning(withPosts, 6).colliders;
    const size = AWNING.postWidth;
    // South anchor: the two posts sit in the south-edge corners, inset by half a post.
    expect(reference).toEqual([
      { x: 8 - (6 - size) / 2, y: (3.4 - size) / 2, w: size, d: size },
      { x: 8 + (6 - size) / 2, y: (3.4 - size) / 2, w: size, d: size },
    ]);
    for (const hour of [8.625, 9, 11]) expect(resolveAwning(withPosts, hour).colliders).toEqual(reference);
    const posts = resolveAwning(withPosts, 9).parts.filter((part) => part.role === AWNING_POST_ROLE);
    expect(posts.map(rectOf)).toEqual(reference);
  });

  it('posts none produces no colliders', () => {
    for (const hour of [6, 8.625, 9, 11]) expect(resolveAwning(AWNING_WEST, hour).colliders).toEqual([]);
  });

  it('moving under an extended awning is not blocked', () => {
    const { colliders } = resolveAwning(withPosts, 9);
    const from = { x: 8, y: 3.4 };
    const to = moveCircle(from, { x: 0, y: -6.8 }, colliders, PLAYER.radius);
    expect(to).toEqual({ x: 8, y: -3.4 });
  });
});

describe('awning marks', () => {
  it('marks report the open and close hours in order', () => {
    expect(awningMarks(AWNING_EAST)).toEqual([
      { hour: 8.5, kind: 'open' },
      { hour: 9.5, kind: 'close' },
    ]);
    expect(awningType.marks(AWNING_WEST)).toEqual([
      { hour: 10, kind: 'open' },
      { hour: 12, kind: 'close' },
    ]);
    // The window filter belongs to collectMarks: the close beyond max is dropped there.
    expect(collectMarks([AWNING_WEST], { min: 6, max: 11 }).map((mark) => mark.kind)).toEqual(['open']);
  });
});

describe('awning validation', () => {
  it('rejects a start under the awning rectangle', () => {
    const level = { ...yard(), start: { x: 8, y: 2.3 } };
    expect(validationErrors(level)).toContainEqual(expect.stringContaining('start lies under awning'));
    // Clear by more than the creature radius: accepted.
    expect(validationErrors({ ...level, start: { x: 8, y: 1.7 + PLAYER.radius + 0.01 } })).not.toContainEqual(
      expect.stringContaining('start lies under awning'),
    );
  });

  it('rejects schedules whose transitions do not fit', () => {
    const errorsFor = (overrides) => validationErrors(yard([{ ...AWNING_EAST, ...overrides }]));
    expect(errorsFor({ openTo: 8.9 })).toContainEqual(expect.stringContaining('transitions do not fit'));
    expect(errorsFor({ openTo: 9 })).toEqual([]);
    expect(errorsFor({ openTo: 8.5 })).toContainEqual(expect.stringContaining('require 0 <= openFrom < openTo'));
    expect(errorsFor({ openFrom: 10 })).toContainEqual(expect.stringContaining('require 0 <= openFrom < openTo'));
    expect(errorsFor({ transitionHours: -1 })).toContainEqual(expect.stringContaining('non-negative'));
  });

  it('rejects a non-floating slab and an unknown anchor', () => {
    const errorsFor = (overrides) => validationErrors(yard([{ ...AWNING_EAST, ...overrides }]));
    expect(errorsFor({ z0: 0 })).toContainEqual(expect.stringContaining('awning must float'));
    expect(errorsFor({ z0: 4.6, z1: 4.4 })).toContainEqual(expect.stringContaining('awning must float'));
    expect(errorsFor({ anchor: 'up' })).toContainEqual(expect.stringContaining('anchor must be one of'));
    expect(errorsFor({ posts: 'free' })).toContainEqual(expect.stringContaining('posts must be'));
    expect(errorsFor({ w: 1, posts: 'anchor' })).toContainEqual(expect.stringContaining('too narrow'));
    expect(errorsFor({ x: 14 })).toContainEqual(expect.stringContaining('inside bounds'));
    expect(errorsFor({ color: 'red' })).toContainEqual(expect.stringContaining('unknown key "color"'));
  });

  it('accepts the covered walk awnings', () => {
    expect(validationErrors(yard([AWNING_WEST, AWNING_EAST]))).toEqual([]);
  });
});

describe('awning in the session', () => {
  const advance = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
  const rewind = { ...advance, timeDirection: -1 };

  /** Real session at an exact clock hour with the creature at `position`. */
  function sessionAt(world, hour, position) {
    const initial = createSession(world);
    const clock = { step: hourToClockStep(hour, world.time), limit: null };
    const exact = clockHour(clock, world.time);
    const sun = getSunState(exact, world.sun);
    const mechanisms = world.mechanisms.frameAt(exact);
    return {
      ...initial,
      player: { ...initial.player, ...position },
      clock,
      sun,
      mechanisms,
      shadows: world.shadowField.update(sun, mechanisms.parts),
    };
  }

  /** Steps time in one direction for up to `ticks` ticks, stopping at the first death. */
  function run(world, session, input, ticks) {
    const events = [];
    let current = session;
    for (let tick = 0; tick < ticks; tick++) {
      const result = stepSession(current, input, SIM.stepSeconds, world);
      current = result.session;
      for (const event of result.events) events.push({ ...event, hour: clockHour(current.clock, world.time) });
      if (result.events.some((event) => event.type === 'died')) break;
    }
    return { session: current, events };
  }

  // A ghost point: shaded by the extended awning at 09:00, outside its rectangle.
  const fixture = fixtureFromLevel(yard());
  const ghost = { x: 5, y: -3.4 };

  it('a creature standing in the awning shadow dies when rewinding past openFrom', () => {
    expect(insideRect(ghost, AWNING_EAST)).toBe(false);
    expect(sampleWorld(fixture, 9).isSafe(ghost)).toBe(true);
    expect(sampleWorld(fixture, 8.5).isSafe(ghost)).toBe(false);

    const { events } = run(fixture.world, sessionAt(fixture.world, 9, ghost), rewind, 10_000);
    const died = events.find((event) => event.type === 'died');
    expect(died).toBeDefined();
    // Death comes from the fabric rolling back, not from the clock leaving the window.
    expect(died.hour).toBeGreaterThanOrEqual(8.5);
    expect(died.hour).toBeLessThan(9);

    // Without the awning the same spot is lit at 09:00: the shade came from the fabric.
    const bare = fixtureFromLevel(yard([]));
    expect(sampleWorld(bare, 9).isSafe(ghost)).toBe(false);

    // Advancing from 08:30 in the same spot, the creature is lit until the fabric covers it.
    const forward = run(fixture.world, sessionAt(fixture.world, 8.5, ghost), advance, 1);
    expect(forward.events.some((event) => event.type === 'died')).toBe(true);
  });

  it('emits mechanismChanged when the awning phase changes', () => {
    const start = sessionAt(fixture.world, 8.5 + AWNING.transitionHours - 2 * STEP_HOURS, { x: -7, y: 3 });
    const { events } = run(fixture.world, start, advance, 600);
    const changes = events.filter((event) => event.type === 'mechanismChanged' && event.mechanismId === AWNING_EAST.id);
    expect(changes.some((event) => event.previous.phase === 'extending' && event.state.phase === 'extended')).toBe(
      true,
    );
  });
});
