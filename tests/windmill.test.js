import { describe, expect, it } from 'vitest';
import { PLAYER, ROTOR, SIM, WINDMILL } from '../src/config.js';
import { validateLevel } from '../src/level/validate.js';
import { rotorAngleDegrees, rotorWarnings, vertexBounds } from '../src/mechanisms/lib/rotor.js';
import { assertMechanismOutput, mechanismRegistry } from '../src/mechanisms/registry.js';
import windmillType, {
  WINDMILL_BLADE_ROLE,
  WINDMILL_BODY_ROLE,
  WINDMILL_HUB_ROLE,
  WINDMILL_POST_ROLE,
  resolveWindmill,
  validateWindmill,
  windmillBladeAnglesDegrees,
  windmillBladeVertices,
  windmillLowestBladeZ,
  windmillMinimumHubZ,
  windmillReach,
} from '../src/mechanisms/windmill.js';
import { createPlayer, stepPlayer } from '../src/player/movement.js';
import { pointInPolygon, projectDirectionalVertices } from '../src/shadow/geometry.js';
import { createLightField, isPointSafe } from '../src/shadow/query.js';
import { getLighting } from '../src/time/lighting.js';
import { assertMechanismFramesDeterministic, fixtureFromLevel, sampleWorld } from './helpers/level-harness.js';

const VERTEX_TOLERANCE = 1e-9;
const GROUND_TOLERANCE = 0.05;
const MINUTE = 1 / 60;

/** Reference rotor: hub at z 5, four sails turning 45°/h in the x–z plane. A geometric fixture only (too low to validate). */
const REFERENCE = Object.freeze({
  id: 'garden-mill',
  type: 'windmill',
  hub: Object.freeze({ x: 1, y: 1.8, z: 5 }),
  axisDegrees: 90,
  blades: Object.freeze({ count: 4, innerRadius: 0.4, length: 2.8, width: 0.9, thickness: 0.16 }),
  phase0: 67.5,
  rate: 45,
});
const BODY = Object.freeze({ x: 1, y: 3.2, w: 2.4, d: 2, h: 4 });
/** The reference rotor raised to clear the ground, with a body behind the hub. */
const VALID = Object.freeze({ ...REFERENCE, hub: Object.freeze({ x: 1, y: 1.8, z: 5.7 }), body: BODY });
/** A post mill: the same rotor with its body raised as a buck on a square post. */
const BUCK = Object.freeze({ ...BODY, z0: 3, h: 6.2, post: 0.6 });
const POST_MILL = Object.freeze({ ...VALID, body: BUCK });
const BOUNDS = { minX: -16, maxX: 16, minY: -12, maxY: 12 };

/** A minimal yard: a roofed start in a corner and the windmill in the middle. */
const yard = (mechanisms = [VALID]) => ({
  schemaVersion: 1,
  id: 'test-windmill-yard',
  theme: 'castle',
  bounds: BOUNDS,
  start: { x: -13, y: 8 },
  exit: { x: 13, y: 8, w: 1.6, d: 1.6 },
  time: { min: 7.5, max: 16.5 },
  rules: { lethalLight: true },
  structures: [{ id: 'start-roof', type: 'roof', x: -13, y: 8, w: 4, d: 4, z0: 0.3, z1: 0.6 }],
  mechanisms,
});

/** Unit vector toward a light at an elevation and azimuth (degrees, from +x toward +y). */
const lightToward = (elevationDegrees, azimuthDegrees) => {
  const elevation = (elevationDegrees * Math.PI) / 180;
  const azimuth = (azimuthDegrees * Math.PI) / 180;
  return {
    x: Math.cos(azimuth) * Math.cos(elevation),
    y: Math.sin(azimuth) * Math.cos(elevation),
    z: Math.sin(elevation),
  };
};
/** Ground point under a 3D point along a light direction. */
const groundOf = (point, light) => ({
  x: point.x - (light.x * point.z) / light.z,
  y: point.y - (light.y * point.z) / light.z,
});
/** Point of the reference sail plane at a radius and angle (0° = +x, 90° = up). */
const sailPlanePoint = (def, radius, angleDegrees) => {
  const theta = (angleDegrees * Math.PI) / 180;
  return { x: def.hub.x + radius * Math.cos(theta), y: def.hub.y, z: def.hub.z + radius * Math.sin(theta) };
};
const blades = (output) => output.parts.filter((part) => part.role === WINDMILL_BLADE_ROLE);
const shadowsOf = (output, light) =>
  output.parts.map((part) => projectDirectionalVertices(part.vertices ?? boxVertices(part), light));
const boxVertices = (part) =>
  [part.z0, part.z1].flatMap((z) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sy]) => ({ x: part.x + (sx * part.w) / 2, y: part.y + (sy * part.d) / 2, z })),
  );
const shaded = (point, polygons) => polygons.some((polygon) => pointInPolygon(point, polygon));
const hoursBetween = (from, to, step) => {
  const hours = [];
  const count = Math.round(Math.abs(to - from) / step);
  for (let index = 0; index <= count; index++) hours.push(from + Math.sign(to - from) * index * step);
  return hours;
};
const expectVerticesClose = (actual, expected) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((vertex, index) => {
    for (const axis of ['x', 'y', 'z']) expect(Math.abs(vertex[axis] - expected[index][axis])).toBeLessThan(1e-6);
  });
};

describe('windmill rotor angle', () => {
  it('computes blade angles from the unwrapped hour', () => {
    const expectAngles = (hour, expected) => {
      const angles = windmillBladeAnglesDegrees(REFERENCE, hour);
      angles.forEach((angle, index) => expect(angle).toBeCloseTo(expected[index], 9));
      expect(resolveWindmill(REFERENCE, hour).state.angleDegrees).toBeCloseTo(expected[0], 9);
    };
    expectAngles(19.5, [225, 315, 45, 135]);
    expectAngles(20.5, [270, 0, 90, 180]);
    // Past midnight the hour keeps counting: 24.5 is not folded to 0.5 before the 360° modulo.
    const late = resolveWindmill(REFERENCE, 24.5).state.angleDegrees;
    expect(late).toBeCloseTo((67.5 + 45 * 24.5) % 360, 9);
    // With a rate whose day is not a whole number of turns, folding the hour to 24 would visibly jump.
    const odd = { ...REFERENCE, rate: 50 };
    expect(resolveWindmill(odd, 24.5).state.angleDegrees).toBeCloseTo((67.5 + 50 * 24.5) % 360, 9);
    expect(resolveWindmill(odd, 24.5).state.angleDegrees).not.toBeCloseTo((67.5 + 50 * 0.5) % 360, 3);
    for (let hour = 0; hour <= 48; hour += 0.125) {
      for (const angle of windmillBladeAnglesDegrees({ ...REFERENCE, rate: -45, phase0: -1e-14 }, hour)) {
        expect(angle).toBeGreaterThanOrEqual(0);
        expect(angle).toBeLessThan(360);
      }
    }
    expect(rotorAngleDegrees(10, -30, 1)).toBeCloseTo(340, 9);
  });

  it('repeats the blade pattern every 360 / (count · rate) hours', () => {
    for (const def of [REFERENCE, { ...REFERENCE, rate: -45 }]) {
      for (const hour of [7.5, 15.25, 19.5]) {
        const now = blades(resolveWindmill(def, hour));
        // A quarter turn later each sail stands where its neighbor stood (shifted by one index).
        const quarter = blades(resolveWindmill(def, hour + 2));
        const step = Math.sign(def.rate);
        now.forEach((blade, index) => {
          const neighbor = quarter[(index - step + now.length) % now.length];
          expectVerticesClose(neighbor.vertices, blade.vertices);
        });
        // A full turn later every sail is back in place.
        const full = blades(resolveWindmill(def, hour + 8));
        now.forEach((blade, index) => expectVerticesClose(full[index].vertices, blade.vertices));
      }
    }
  });
});

describe('windmill determinism', () => {
  it('resolves the same hour to the same parts regardless of history', () => {
    const def = structuredClone(VALID);
    const before = structuredClone(def);
    const isolated = resolveWindmill(def, 20.25);
    let forward;
    for (const hour of hoursBetween(15, 21, MINUTE)) {
      const output = resolveWindmill(def, hour);
      if (Math.abs(hour - 20.25) < 1e-9) forward = output;
    }
    let backward;
    for (const hour of hoursBetween(21, 15, MINUTE)) {
      const output = resolveWindmill(def, hour);
      if (Math.abs(hour - 20.25) < 1e-9) backward = output;
    }
    expect(forward).toEqual(isolated);
    expect(backward).toEqual(isolated);
    expect(def).toStrictEqual(before);
  });

  it('reaches the same frame through the session when advancing or rewinding', () => {
    expect(() => assertMechanismFramesDeterministic(fixtureFromLevel(yard()))).not.toThrow();
  });
});

describe('windmill geometry', () => {
  it('emits the body, hub and sails in the mechanism output format', () => {
    const output = resolveWindmill(VALID, 9);
    expect(() => assertMechanismOutput(output, VALID)).not.toThrow();
    expect(output.parts.map((part) => part.role)).toEqual([
      WINDMILL_BODY_ROLE,
      WINDMILL_HUB_ROLE,
      ...Array(4).fill(WINDMILL_BLADE_ROLE),
    ]);
    expect(blades(output).map((blade) => blade.index)).toEqual([0, 1, 2, 3]);
    for (const part of output.parts.filter((p) => p.vertices)) {
      expect(part).toMatchObject(vertexBounds(part.vertices));
    }
    // The hub is a box hubDepth long along the axis (+y here) and 2·hubRadius across and tall.
    const hub = output.parts.find((part) => part.role === WINDMILL_HUB_ROLE);
    expect(hub.w).toBeCloseTo(2 * WINDMILL.hubRadius, 9);
    expect(hub.d).toBeCloseTo(WINDMILL.hubDepth, 9);
    expect(hub.z1 - hub.z0).toBeCloseTo(2 * WINDMILL.hubRadius, 9);
  });

  it('keeps every blade vertex at or above the lowest reach', () => {
    const lowest = windmillLowestBladeZ(REFERENCE);
    expect(lowest).toBeCloseTo(5 - Math.hypot(3.2, 0.45), 12);
    let minimum = Infinity;
    for (let hour = 0; hour <= 48; hour += MINUTE) {
      for (const blade of blades(resolveWindmill(REFERENCE, hour))) {
        for (const vertex of blade.vertices) {
          expect(vertex.z).toBeGreaterThanOrEqual(lowest - VERTEX_TOLERANCE);
          minimum = Math.min(minimum, vertex.z);
        }
      }
    }
    // The bound is tight, not loose: some corner gets within 1e-3 of it.
    expect(minimum - lowest).toBeLessThan(1e-3);
  });

  it('keeps blade dimensions under rotation', () => {
    const distances = (vertices) =>
      vertices.flatMap((a, i) => vertices.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)));
    const reference = distances(windmillBladeVertices(REFERENCE, 0, 0));
    // Corner layout 4·r + 2·s + a: sail length, width and thickness along the three edges from vertex 0.
    expect(reference[3]).toBeCloseTo(REFERENCE.blades.length, 9); // 0 → 4
    expect(reference[1]).toBeCloseTo(REFERENCE.blades.width, 9); // 0 → 2
    expect(reference[0]).toBeCloseTo(REFERENCE.blades.thickness, 9); // 0 → 1
    for (const hour of [0, 3.3, 7.77, 19.5, 26.1, 47.9]) {
      for (const blade of blades(resolveWindmill(REFERENCE, hour))) {
        distances(blade.vertices).forEach((distance, index) =>
          expect(Math.abs(distance - reference[index])).toBeLessThan(VERTEX_TOLERANCE),
        );
      }
    }
  });

  it('uses the hub axis to orient the sail plane', () => {
    const def = { ...REFERENCE, axisDegrees: 0 };
    // Axis along +x: 0° points toward -y.
    const flat = windmillBladeVertices(def, 0, 0);
    const root = { x: (flat[0].x + flat[3].x) / 2, y: (flat[0].y + flat[3].y) / 2, z: (flat[0].z + flat[3].z) / 2 };
    const tip = { x: (flat[4].x + flat[7].x) / 2, y: (flat[4].y + flat[7].y) / 2, z: (flat[4].z + flat[7].z) / 2 };
    expect(tip.x - root.x).toBeCloseTo(0, 9);
    expect(tip.y - root.y).toBeCloseTo(-REFERENCE.blades.length, 9);
    expect(tip.z - root.z).toBeCloseTo(0, 9);
    // At 90° the sail stands upright inside the plane across the axis, within ±thickness/2 of the hub along it.
    for (const vertex of windmillBladeVertices(def, 0, 90)) {
      expect(Math.abs(vertex.x - def.hub.x)).toBeLessThanOrEqual(REFERENCE.blades.thickness / 2 + VERTEX_TOLERANCE);
      expect(Math.abs(vertex.y - def.hub.y)).toBeLessThanOrEqual(REFERENCE.blades.width / 2 + VERTEX_TOLERANCE);
      expect(vertex.z).toBeGreaterThan(def.hub.z);
    }
    // With the reference axis (+y) the upright sail keeps y within ±thickness/2 of the hub.
    for (const vertex of windmillBladeVertices(REFERENCE, 0, 90)) {
      expect(Math.abs(vertex.y - REFERENCE.hub.y)).toBeLessThanOrEqual(REFERENCE.blades.thickness / 2 + 1e-9);
    }
  });
});

describe('windmill shadows', () => {
  // Light at 24.3° elevation from azimuth 37.5°, so shadows fall toward 217.5°.
  const LIGHT = lightToward(24.3, 37.5);

  it('casts the upright sail shadow onto the known ground point', () => {
    const output = resolveWindmill(REFERENCE, 20.5);
    const upright = projectDirectionalVertices(blades(output)[2].vertices, LIGHT);
    const mid = { x: -13.05, y: -8.98 };
    expect(pointInPolygon(mid, upright)).toBe(true);
    const tip = groundOf(sailPlanePoint(REFERENCE, 3.2, 90), LIGHT);
    expect(tip.x).toBeCloseTo(-13.4, 1);
    expect(Math.abs(tip.x + 13.4)).toBeLessThan(GROUND_TOLERANCE);
    expect(Math.abs(tip.y + 9.25)).toBeLessThan(GROUND_TOLERANCE);
    const shadowDirection = { x: -LIGHT.x, y: -LIGHT.y };
    const farthest = upright.reduce((best, point) =>
      point.x * shadowDirection.x + point.y * shadowDirection.y >
      best.x * shadowDirection.x + best.y * shadowDirection.y
        ? point
        : best,
    );
    expect(Math.hypot(farthest.x - tip.x, farthest.y - tip.y)).toBeLessThan(0.5);
    // An hour earlier the sails stand on the diagonals and none covers that point.
    expect(shaded(mid, shadowsOf(resolveWindmill(REFERENCE, 19.5), LIGHT))).toBe(false);
  });

  it('leaves lit gaps between the sails', () => {
    // At 20:30 the sails form a plus: points of the sail plane on the diagonals are open sky.
    const output = resolveWindmill(REFERENCE, 20.5);
    const polygons = shadowsOf(output, LIGHT);
    for (const radius of [2, 2.8]) {
      for (const angle of [0, 90, 180, 270]) {
        expect(shaded(groundOf(sailPlanePoint(REFERENCE, radius, angle), LIGHT), polygons)).toBe(true);
      }
      for (const angle of [45, 135, 225, 315]) {
        const ground = groundOf(sailPlanePoint(REFERENCE, radius, angle), LIGHT);
        expect(shaded(ground, polygons), `gap at ${angle}° radius ${radius}`).toBe(false);
      }
    }
  });

  it('casts sail shadows from every active light', () => {
    // Two 45° lights from opposite sides: a sail protects a point only under the light that shades it there.
    const east = { id: 'east', kind: 'sun', direction: { x: 1, y: 0, z: 1 }, reach: null };
    const west = { id: 'west', kind: 'moon', direction: { x: -1, y: 0, z: 1 }, reach: null };
    const output = resolveWindmill(REFERENCE, 20.5);
    const lighting = (lights) => ({ hour: 20.5, sun: undefined, moon: null, lights });
    const field = createLightField([], BOUNDS);
    const both = field.update(lighting([east, west]), output.parts);
    for (const light of both.lights) {
      expect(light.shadows.filter((shadow) => shadow.role === WINDMILL_BLADE_ROLE)).toHaveLength(4);
    }
    // The point under the upright sail tip under the east light only.
    const underEast = groundOf(sailPlanePoint(REFERENCE, 3, 90), east.direction);
    expect(isPointSafe(underEast, field.update(lighting([east]), output.parts))).toBe(true);
    expect(isPointSafe(underEast, both)).toBe(false);
  });

  it('protects the ground under a sail in a real stage world', () => {
    const withMill = fixtureFromLevel(yard());
    const withoutMill = fixtureFromLevel(yard([]));
    for (const hour of [9, 12, 15.5]) {
      const { sun } = getLighting(hour, withMill.world.sky);
      expect(sun.isDaytime).toBe(true);
      const angles = windmillBladeAnglesDegrees(VALID, hour);
      for (const angle of angles) {
        const ground = groundOf(sailPlanePoint(VALID, 2, angle), sun.direction);
        expect(sampleWorld(withMill, hour).isSafe(ground), `${hour} h, sail at ${angle}°`).toBe(true);
        expect(sampleWorld(withoutMill, hour).isSafe(ground)).toBe(false);
      }
    }
  });
});

describe('windmill collision', () => {
  it('never returns blade colliders', () => {
    const bodyCollider = { x: BODY.x, y: BODY.y, w: BODY.w, d: BODY.d };
    const { body, ...withoutBody } = VALID;
    expect(body).toBe(BODY);
    for (let hour = 0; hour <= 48; hour += MINUTE) {
      const withBody = resolveWindmill(VALID, hour);
      expect(withBody.colliders).toEqual([bodyCollider]);
      for (const part of withBody.parts) expect(part.collidable).toBe(part.role === WINDMILL_BODY_ROLE);
      expect(resolveWindmill(withoutBody, hour).colliders).toEqual([]);
    }
  });

  it('blocks the creature at the body and lets it walk under the sails', () => {
    const { world } = fixtureFromLevel(yard());
    const colliders = world.mechanisms.frameAt(12).solidColliders;
    const walk = (from, direction, steps) => {
      let player = createPlayer(from);
      for (let step = 0; step < steps; step++) {
        player = stepPlayer(player, { ...direction, timeMode: false }, SIM.stepSeconds, colliders, BOUNDS);
      }
      return player;
    };
    const steps = 120;
    // West of the body, straight through the sail plane (y = 1.8) under the sweep of the sails.
    const under = walk({ x: -1.5, y: -2 }, { x: 0, y: 1 }, steps);
    expect(under.x).toBe(-1.5);
    expect(under.y).toBeCloseTo(-2 + PLAYER.speed * SIM.stepSeconds * steps, 6);
    // Into the body: stops at its north face.
    const blocked = walk({ x: BODY.x, y: -2 }, { x: 0, y: 1 }, steps);
    expect(blocked.y).toBeCloseTo(BODY.y - BODY.d / 2 - PLAYER.radius, 6);
  });

  it('collides only through the post of a raised body and lets the creature walk under the buck', () => {
    for (const hour of [0, 7.25, 12, 30.5]) {
      const output = resolveWindmill(POST_MILL, hour);
      expect(output.colliders).toEqual([{ x: BUCK.x, y: BUCK.y, w: BUCK.post, d: BUCK.post }]);
      const [post, body] = output.parts;
      expect([post.role, post.z0, post.z1, post.w, post.d, post.collidable]).toEqual([
        WINDMILL_POST_ROLE,
        0,
        BUCK.z0,
        BUCK.post,
        BUCK.post,
        true,
      ]);
      expect([body.role, body.z0, body.z1, body.w, body.d, body.collidable]).toEqual([
        WINDMILL_BODY_ROLE,
        BUCK.z0,
        BUCK.h,
        BUCK.w,
        BUCK.d,
        false,
      ]);
      assertMechanismOutput(output, POST_MILL);
    }
    const { world } = fixtureFromLevel(yard([POST_MILL]));
    const colliders = world.mechanisms.frameAt(12).solidColliders;
    const walk = (from, steps) => {
      let player = createPlayer(from);
      for (let step = 0; step < steps; step++) {
        player = stepPlayer(player, { x: 0, y: 1, timeMode: false }, SIM.stepSeconds, colliders, BOUNDS);
      }
      return player;
    };
    // Under the buck beside the post: walks straight through its footprint; into the post: stops at its north face.
    const beside = walk({ x: BUCK.x + BUCK.w / 2 - 0.2, y: -2 }, 120);
    expect(beside.y).toBeCloseTo(-2 + PLAYER.speed * SIM.stepSeconds * 120, 6);
    const blocked = walk({ x: BUCK.x, y: -2 }, 120);
    expect(blocked.y).toBeCloseTo(BUCK.y - BUCK.post / 2 - PLAYER.radius, 6);
  });

  it('casts a detached buck shadow with lit ground between it and the post foot', () => {
    // Light from the north at 45°: shadows fall toward +y by the casting height.
    const light = { x: 0, y: -Math.SQRT1_2, z: Math.SQRT1_2 };
    const raised = shadowsOf(resolveWindmill({ ...POST_MILL, blades: { ...POST_MILL.blades, count: 1 } }, 0), light);
    const grounded = shadowsOf(resolveWindmill({ ...VALID, blades: { ...VALID.blades, count: 1 } }, 0), light);
    // Beside the post, just south of the buck's footprint: under the grounded body's shadow, lit under the buck.
    const gap = { x: BUCK.x + BUCK.w / 2 - 0.2, y: BUCK.y + BUCK.d / 2 + 0.5 };
    expect(shaded(gap, grounded)).toBe(true);
    expect(shaded(gap, raised)).toBe(false);
    // The buck's own shadow starts z0 beyond its footprint, and the post shadow still reaches it.
    expect(shaded({ x: gap.x, y: BUCK.y + BUCK.z0 + 0.5 }, raised)).toBe(true);
    expect(shaded({ x: BUCK.x, y: BUCK.y + BUCK.post / 2 + 0.5 }, raised)).toBe(true);
  });
});

describe('windmill validation', () => {
  const errorsFor = (def) => validateWindmill(def);
  const expectError = (def, fragment) => {
    const errors = errorsFor(def);
    expect(
      errors.some((message) => message.includes(fragment)),
      `${JSON.stringify(def)} → ${JSON.stringify(errors)}`,
    ).toBe(true);
  };

  it('rejects invalid windmill definitions', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expectError({ ...VALID, hub: { ...VALID.hub, x: bad } }, 'hub must be');
      expectError({ ...VALID, axisDegrees: bad }, 'axisDegrees');
      expectError({ ...VALID, phase0: bad }, 'phase0');
      expectError({ ...VALID, rate: bad }, 'rate must be a finite number');
      expectError({ ...VALID, body: { ...BODY, y: bad } }, 'body.y');
      for (const key of ['innerRadius', 'length', 'width', 'thickness']) {
        expectError({ ...VALID, blades: { ...VALID.blades, [key]: bad } }, `blades.${key}`);
      }
    }
    for (const count of [0, 2.5, WINDMILL.maxBlades + 1, '4']) {
      expectError({ ...VALID, blades: { ...VALID.blades, count } }, 'blades.count');
    }
    for (const key of ['length', 'width', 'thickness']) {
      expectError({ ...VALID, blades: { ...VALID.blades, [key]: 0 } }, `blades.${key}`);
    }
    expectError({ ...VALID, blades: { ...VALID.blades, innerRadius: -0.1 } }, 'blades.innerRadius');
    for (const key of ['w', 'd', 'h']) expectError({ ...VALID, body: { ...BODY, [key]: -1 } }, `body.${key}`);
    expectError({ ...VALID, hub: { ...VALID.hub, z: 0 } }, 'hub.z');
    expectError({ ...VALID, collidable: false }, 'collidable is not allowed');
    expectError({ ...VALID, blades: { ...VALID.blades, collidable: false } }, 'blades.collidable is not allowed');
    expectError({ ...VALID, body: { ...BODY, collidable: true } }, 'body.collidable is not allowed');
    // A raised body needs a bottom below its top and a post no wider than itself, and neither key alone.
    expectError({ ...VALID, body: { ...BUCK, z0: BUCK.h } }, 'body.z0');
    expectError({ ...VALID, body: { ...BUCK, z0: 0 } }, 'body.z0');
    expectError({ ...VALID, body: { ...BUCK, post: BUCK.d + 0.1 } }, 'body.post');
    expectError({ ...VALID, body: { ...BODY, z0: 2 } }, 'body.post');
    expectError({ ...VALID, body: { ...BODY, post: 0.5 } }, 'body.z0');
    expect(errorsFor(POST_MILL)).toEqual([]);
    expectError({ ...VALID, color: 'red' }, 'unknown key "color"');
    expectError({ ...VALID, hub: { ...VALID.hub, w: 1 } }, 'unknown key "hub.w"');
    // Clearance: the message names the lowest valid hub height.
    const required = ROTOR.minClearance + windmillReach(VALID);
    expect(windmillMinimumHubZ(VALID)).toBeCloseTo(required, 12);
    expectError(
      { ...VALID, hub: { ...VALID.hub, z: required - 0.01 } },
      `hub.z must be >= ${Math.ceil(required * 1000) / 1000} (got`,
    );
    // Strobe limit: an error, not a warning, and exactly the limit is accepted.
    const limit = ROTOR.maxRateDegreesPerHour;
    expectError({ ...VALID, rate: limit + 0.5 }, `|rate| <= ${limit}`);
    expectError({ ...VALID, rate: -limit - 0.5 }, `|rate| <= ${limit}`);
    expect(errorsFor({ ...VALID, rate: limit })).toEqual([]);
    expect(errorsFor({ ...VALID, rate: -limit })).toEqual([]);
  });

  it('accepts valid definitions at the exact clearance and only warns about a still rotor', () => {
    const atClearance = { ...VALID, hub: { ...VALID.hub, z: windmillMinimumHubZ(VALID) } };
    expect(windmillLowestBladeZ(atClearance)).toBeCloseTo(ROTOR.minClearance, 12);
    expect(errorsFor(atClearance)).toEqual([]);
    const { body, ...withoutBody } = VALID;
    expect(body).toBeDefined();
    expect(errorsFor(withoutBody)).toEqual([]);
    expect(errorsFor({ ...VALID, blades: { ...VALID.blades, count: 1, innerRadius: 0 } })).toEqual([]);
    // A tiny rotor still keeps its hub box above the clearance.
    const tiny = { ...VALID, blades: { count: 2, innerRadius: 0, length: 0.1, width: 0.1, thickness: 0.05 } };
    expect(windmillMinimumHubZ(tiny)).toBeCloseTo(ROTOR.minClearance + WINDMILL.hubRadius, 12);
    // A rotor that never turns is valid but warned about.
    expect(errorsFor({ ...VALID, rate: 0 })).toEqual([]);
    expect(rotorWarnings({ ...VALID, rate: 0 })).toHaveLength(1);
    expect(rotorWarnings(VALID)).toEqual([]);
    expect(rotorWarnings({ ...VALID, rate: ROTOR.maxRateDegreesPerHour })).toEqual([]);
  });

  it('validates a level fixture through the shared harness', () => {
    expect(mechanismRegistry.get('windmill')).toBe(windmillType);
    expect(validateLevel(yard()).errors).toEqual([]);
    expect(() => fixtureFromLevel(yard())).not.toThrow();
    const low = yard([{ ...VALID, hub: { ...VALID.hub, z: 3.5 } }]);
    const { errors } = validateLevel(low);
    const issue = errors.find((error) => error.message.includes('hub.z'));
    expect(issue, JSON.stringify(errors)).toBeDefined();
    expect(issue.path).toBe('mechanisms[0]');
    expect(issue.message).toContain(VALID.id);
    expect(issue.message).toContain('(got 3.5)');
  });
});
