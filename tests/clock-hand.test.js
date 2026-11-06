import { describe, expect, it } from 'vitest';
import { PLAYER, SIM } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { validateLevel } from '../src/level/validate.js';
import clockHandType, {
  CLOCK_HAND_ROLE,
  clockHandAngleDegrees,
  clockHandVertices,
  resolveClockHand,
  validateClockHand,
} from '../src/mechanisms/clock-hand.js';
import { assertMechanismOutput, mechanismRegistry } from '../src/mechanisms/registry.js';
import { createPlayer, stepPlayer } from '../src/player/movement.js';
import { pointInPolygon, projectDirectionalVertices } from '../src/shadow/geometry.js';
import { hourToClockStep } from '../src/time/clock.js';
import { assertMechanismFramesDeterministic, fixtureFromLevel } from './helpers/level-harness.js';

/** The hour hand of the sundial court design, verbatim. */
const HOUR_HAND = Object.freeze({
  id: 'hour-hand',
  type: 'clock-hand',
  pivot: Object.freeze({ x: 0, y: -2 }),
  z0: 3.6,
  z1: 3.9,
  length: 11,
  width: 2,
  angleAtMidnightDegrees: 270,
  degreesPerHour: 30,
});
const TOWER = Object.freeze({ id: 'clock-tower', type: 'tower', x: 0, y: -2, radius: 1.2, h: 3, roofHeight: 0.5 });
const BOUNDS = { minX: -16, maxX: 16, minY: -12, maxY: 12 };

/** A minimal court: the clock tower with its hand and a roofed start. */
const court = (mechanisms = [{ ...HOUR_HAND, towerId: TOWER.id }]) => ({
  schemaVersion: 1,
  id: 'test-clock-court',
  theme: 'castle',
  bounds: BOUNDS,
  start: { x: -13, y: 8 },
  exit: { x: 13, y: 8, w: 1.6, d: 1.6 },
  time: { min: 7.5, max: 16.5 },
  rules: { lethalLight: true },
  structures: [TOWER, { id: 'start-roof', type: 'roof', x: -13, y: 8, w: 4, d: 4, z0: 0.3, z1: 0.6 }],
  mechanisms,
});

const validationErrors = (level) => validateLevel(level).errors.map((error) => error.message);
const tipCenter = (vertices) => ({ x: (vertices[1].x + vertices[2].x) / 2, y: (vertices[1].y + vertices[2].y) / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

describe('clock hand angle', () => {
  it('points the hour hand at the expected cardinal directions', () => {
    const expected = { 0: 270, 3: 0, 6: 90, 9: 180, 12: 270, 15: 0 };
    for (const [hour, angle] of Object.entries(expected)) {
      expect(clockHandAngleDegrees(HOUR_HAND, Number(hour))).toBeCloseTo(angle, 6);
    }
    const southTip = tipCenter(clockHandVertices(HOUR_HAND, 6));
    expect(southTip.x).toBeCloseTo(0, 6);
    expect(southTip.y).toBeCloseTo(-2 + 11, 6);
    expect(clockHandAngleDegrees(HOUR_HAND, 7.5)).toBeCloseTo(135, 6);
    const tip = tipCenter(clockHandVertices(HOUR_HAND, 7.5));
    expect(tip.x).toBeCloseTo(11 * Math.cos((3 * Math.PI) / 4), 6);
    expect(tip.y).toBeCloseTo(-2 + 11 * Math.sin((3 * Math.PI) / 4), 6);
  });

  it('honors a negative rate and a custom phase', () => {
    expect(clockHandAngleDegrees({ ...HOUR_HAND, degreesPerHour: -30 }, 3)).toBeCloseTo(180, 6);
    expect(clockHandAngleDegrees({ ...HOUR_HAND, angleAtMidnightDegrees: -90 }, 0)).toBeCloseTo(270, 6);
    // The default rate is a real hour hand.
    const { degreesPerHour, ...withoutRate } = HOUR_HAND;
    expect(clockHandAngleDegrees(withoutRate, 9)).toBe(clockHandAngleDegrees(HOUR_HAND, 9));
    for (const def of [HOUR_HAND, { ...HOUR_HAND, degreesPerHour: -degreesPerHour, angleAtMidnightDegrees: -1e-14 }]) {
      for (let hour = 0; hour <= 48; hour += 0.125) {
        const angle = clockHandAngleDegrees(def, hour);
        expect(angle).toBeGreaterThanOrEqual(0);
        expect(angle).toBeLessThan(360);
      }
    }
  });

  it('maps unwrapped hours above 24 to the same angle as the hour 24 earlier', () => {
    for (const [late, early] of [
      [30, 6],
      [31.25, 7.25],
      [47.5, 23.5],
    ]) {
      expect(clockHandAngleDegrees(HOUR_HAND, late)).toBeCloseTo(clockHandAngleDegrees(HOUR_HAND, early), 9);
      const lateVertices = clockHandVertices(HOUR_HAND, late);
      clockHandVertices(HOUR_HAND, early).forEach((vertex, index) => {
        expect(lateVertices[index].x).toBeCloseTo(vertex.x, 9);
        expect(lateVertices[index].y).toBeCloseTo(vertex.y, 9);
        expect(lateVertices[index].z).toBe(vertex.z);
      });
    }
  });
});

describe('clock hand determinism', () => {
  it('resolves identical parts for the same hour regardless of call order', () => {
    const def = structuredClone({ ...HOUR_HAND, towerId: TOWER.id });
    const before = structuredClone(def);
    const reference = resolveClockHand(def, 8);
    const repeated = [8, 9, 8, 16.5, 8].map((hour) => resolveClockHand(def, hour));
    expect(repeated[2]).toStrictEqual(reference);
    expect(repeated[4]).toStrictEqual(reference);
    expect(def).toStrictEqual(before);
  });

  it('reaches the same hand state when the hour is approached forward or backward', () => {
    const fixture = fixtureFromLevel(court());
    const { world } = fixture;
    // Full shade keeps the creature alive, so only the clock drives the mechanism.
    const { minX, maxX, minY, maxY } = world.bounds;
    const fullShade = [
      {
        polygon: [
          { x: minX - 1, y: minY - 1 },
          { x: maxX + 1, y: minY - 1 },
          { x: maxX + 1, y: maxY + 1 },
          { x: minX - 1, y: maxY + 1 },
        ],
      },
    ];
    const shaded = { ...world, shadowField: { update: () => fullShade } };
    const input = (timeDirection) => ({ movement: { x: 0, y: 0, timeMode: true }, timeDirection, restart: false });
    const runTo = (session, targetHour, direction) => {
      const target = hourToClockStep(targetHour, world.time);
      let current = session;
      while (current.clock.step !== target) {
        current = stepSession(current, input(direction), SIM.stepSeconds, shaded).session;
      }
      return current;
    };
    const comparable = (session) => ({ parts: session.mechanisms.parts, states: session.mechanisms.states });
    const roundTrip = runTo(runTo(createSession(shaded), 9, 1), 8, -1);
    const direct = runTo(createSession(shaded), 8, 1);
    expect(comparable(roundTrip)).toStrictEqual(comparable(direct));
    expect(roundTrip.mechanisms.states[HOUR_HAND.id].angleDegrees).toBeCloseTo(150, 6);
    // The shared harness check across the whole window, advancing from min and rewinding from max.
    expect(() => assertMechanismFramesDeterministic(fixture)).not.toThrow();
  });
});

describe('clock hand slab geometry', () => {
  it('builds a slab anchored at the pivot with the declared length, width and heights', () => {
    for (const hour of [7.5, 8, 10.25, 13, 16.5]) {
      const output = resolveClockHand(HOUR_HAND, hour);
      expect(() => assertMechanismOutput(output, HOUR_HAND)).not.toThrow();
      expect(output.parts).toHaveLength(1);
      const [part] = output.parts;
      expect(part.role).toBe(CLOCK_HAND_ROLE);
      expect(part.structureId).toBe(HOUR_HAND.id);
      const { vertices } = part;
      expect(vertices).toHaveLength(8);
      for (const vertex of vertices.slice(0, 4)) expect(vertex.z).toBe(HOUR_HAND.z0);
      for (const vertex of vertices.slice(4)) expect(vertex.z).toBe(HOUR_HAND.z1);
      for (let index = 0; index < 4; index++) {
        expect(vertices[index + 4].x).toBe(vertices[index].x);
        expect(vertices[index + 4].y).toBe(vertices[index].y);
      }
      // Root edge 0–3: width long, centered on the pivot. Long edges 0–1 and 3–2: length long.
      expect(distance(vertices[0], vertices[3])).toBeCloseTo(HOUR_HAND.width, 6);
      const root = { x: (vertices[0].x + vertices[3].x) / 2, y: (vertices[0].y + vertices[3].y) / 2 };
      expect(root.x).toBeCloseTo(HOUR_HAND.pivot.x, 6);
      expect(root.y).toBeCloseTo(HOUR_HAND.pivot.y, 6);
      expect(distance(vertices[0], vertices[1])).toBeCloseTo(HOUR_HAND.length, 6);
      expect(distance(vertices[3], vertices[2])).toBeCloseTo(HOUR_HAND.length, 6);
      expect(distance(vertices[1], vertices[2])).toBeCloseTo(HOUR_HAND.width, 6);
      // The footprint is the horizontal bounding box of the vertices.
      const xs = vertices.map((vertex) => vertex.x);
      const ys = vertices.map((vertex) => vertex.y);
      expect(part.x - part.w / 2).toBeCloseTo(Math.min(...xs), 9);
      expect(part.x + part.w / 2).toBeCloseTo(Math.max(...xs), 9);
      expect(part.y - part.d / 2).toBeCloseTo(Math.min(...ys), 9);
      expect(part.y + part.d / 2).toBeCloseTo(Math.max(...ys), 9);
      expect(part.z0).toBe(HOUR_HAND.z0);
      expect(part.z1).toBe(HOUR_HAND.z1);
    }
  });

  it('casts a detached shadow displaced along the light direction', () => {
    // At 03:00 the hand points east; a 45° light from the east shifts each vertex west by its height.
    const [part] = resolveClockHand(HOUR_HAND, 3).parts;
    const polygon = projectDirectionalVertices(part.vertices, { x: 1, y: 0, z: 1 });
    const xs = polygon.map((point) => point.x);
    expect(Math.min(...xs)).toBeCloseTo(HOUR_HAND.pivot.x - HOUR_HAND.z1, 6);
    expect(Math.max(...xs)).toBeCloseTo(HOUR_HAND.pivot.x + HOUR_HAND.length - HOUR_HAND.z0, 6);
    // The ground right under the tip is lit; the shade lies displaced toward -x.
    expect(pointInPolygon({ x: HOUR_HAND.pivot.x + 10.5, y: HOUR_HAND.pivot.y }, polygon)).toBe(false);
    expect(pointInPolygon({ x: HOUR_HAND.pivot.x + 5, y: HOUR_HAND.pivot.y }, polygon)).toBe(true);
  });
});

describe('clock hand collision', () => {
  it('never adds colliders and stays passable below', () => {
    for (let hour = 0; hour <= 48; hour += 0.25) {
      const output = resolveClockHand(HOUR_HAND, hour);
      expect(output.colliders).toEqual([]);
      expect(output.parts.every((part) => part.collidable === false)).toBe(true);
    }
    const withHand = fixtureFromLevel(court()).world;
    const withoutHand = fixtureFromLevel(court([])).world;
    for (const hour of [7.5, 9, 12, 16.5]) {
      expect(withHand.mechanisms.frameAt(hour).solidColliders).toEqual(
        withoutHand.mechanisms.frameAt(hour).solidColliders,
      );
    }
    // At 09:00 the hand points west over x in [-11, 0], y in [-3, -1]; walk north straight across that strip.
    const colliders = withHand.mechanisms.frameAt(9).solidColliders;
    let player = createPlayer({ x: -6, y: 2 });
    const steps = 120;
    for (let step = 0; step < steps; step++) {
      player = stepPlayer(player, { x: 0, y: -1, timeMode: false }, SIM.stepSeconds, colliders, BOUNDS);
    }
    expect(player.x).toBe(-6);
    expect(player.y).toBeCloseTo(2 - PLAYER.speed * SIM.stepSeconds * steps, 6);
    expect(player.y).toBeLessThan(-3 - PLAYER.radius);
  });
});

describe('clock hand validation', () => {
  it('rejects invalid clock-hand definitions with readable errors', () => {
    const errorsFor = (overrides) => validationErrors(court([{ ...HOUR_HAND, towerId: TOWER.id, ...overrides }]));
    const cases = [
      [{ pivot: { x: Number.NaN, y: -2 } }, 'pivot must be'],
      [{ pivot: { x: 0 } }, 'pivot must be'],
      [{ z0: 0 }, 'z0 must be a finite number greater than 0'],
      [{ z1: 3.6 }, 'z1 must be a finite number greater than z0'],
      [{ length: 0 }, 'length must be a finite number greater than 0'],
      [{ width: -1 }, 'width must be a finite number greater than 0'],
      [{ angleAtMidnightDegrees: 'north' }, 'angleAtMidnightDegrees must be a finite number'],
      [{ degreesPerHour: 0 }, 'degreesPerHour must be'],
      [{ degreesPerHour: 360 }, 'degreesPerHour must be'],
      [{ towerId: 'missing-tower' }, 'does not name a structure'],
      [{ towerId: 'start-roof' }, 'not a tower'],
      [{ pivot: { x: 0.5, y: -2 } }, 'pivot must sit on the center of tower'],
      [{ z0: 3.5, z1: 3.9 }, 'z0 must be above the spire apex'],
      [{ cosmeticMinuteHand: 'yes' }, 'cosmeticMinuteHand must be a boolean'],
      [{ color: 'gold' }, 'unknown key "color"'],
    ];
    for (const [overrides, fragment] of cases) {
      const errors = errorsFor(overrides);
      const match = errors.find((message) => message.includes(fragment));
      expect(match, `${JSON.stringify(overrides)} → ${JSON.stringify(errors)}`).toBeDefined();
      expect(match).toContain(HOUR_HAND.id);
    }
    // A rate of ±30°/h is the fastest accepted.
    expect(errorsFor({ degreesPerHour: -30 })).toEqual([]);
    expect(errorsFor({ degreesPerHour: 30.5 })).toContainEqual(expect.stringContaining('degreesPerHour must be'));
  });

  it('accepts the sundial court hand definition', () => {
    expect(validateClockHand({ ...HOUR_HAND }, court())).toEqual([]);
    expect(validateClockHand({ ...HOUR_HAND, towerId: TOWER.id }, court())).toEqual([]);
    expect(validationErrors(court([{ ...HOUR_HAND }]))).toEqual([]);
    expect(validationErrors(court())).toEqual([]);
    expect(validationErrors(court([{ ...HOUR_HAND, towerId: TOWER.id, cosmeticMinuteHand: true }]))).toEqual([]);
    expect(mechanismRegistry.get('clock-hand')).toBe(clockHandType);
  });
});
