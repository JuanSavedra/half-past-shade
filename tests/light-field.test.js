import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../src/shadow/geometry.js';
import { createLightField, createShadowField, isPointInShadow, isPointSafe } from '../src/shadow/query.js';
import { compileLevel } from '../src/level/compile.js';
import { getLighting } from '../src/time/lighting.js';
import yard from './fixtures/levels/castle-courtyard.json';

const bounds = { minX: -20, maxX: 20, minY: -20, maxY: 20 };
const block = (structureId, x, y) => ({ structureId, role: 'block', x, y, w: 2, d: 2, z0: 0, z1: 2 });
/** Directional light toward (x, 0, 1): its shadows fall toward -x. */
const directional = (id, x) => ({ id, kind: 'moon', direction: { x, y: 0, z: 1 }, reach: null });
const lightingOf = (lights, hour = 20) => ({ hour, sun: undefined, moon: null, lights });

describe('multi-light exposure field', () => {
  it('marks a point safe only when every active light has a shadow containing it', () => {
    // Opposite 45-degree lights: the block shades x in [-3, 1] from the east light and [-1, 3] from the west one.
    const field = createLightField([block('center', 0, 0)], bounds).update(
      lightingOf([directional('east', 1), directional('west', -1)]),
    );
    expect(field.lights.map((light) => light.id)).toEqual(['east', 'west']);
    expect(isPointSafe({ x: -2, y: 0 }, field)).toBe(false);
    expect(isPointSafe({ x: 2, y: 0 }, field)).toBe(false);
    expect(isPointSafe({ x: 0, y: 0 }, field)).toBe(true);
    expect(isPointSafe({ x: 0.9, y: 0.9 }, field)).toBe(true);
    expect(isPointSafe({ x: 0, y: 3 }, field)).toBe(false);
  });

  it('uses the union of shadows within a single light', () => {
    // Two blocks whose shadows touch at x = -3 under a 45-degree east light.
    const field = createLightField([block('near', 0, 0), block('far', -4, 0)], bounds).update(
      lightingOf([directional('moon', 1)]),
    );
    const [moon] = field.lights;
    expect(moon.shadows).toHaveLength(2);
    for (const x of [-0.5, -3, -5.5]) expect(isPointSafe({ x, y: 0 }, field), `x ${x}`).toBe(true);
    expect(isPointSafe({ x: -7.5, y: 0 }, field)).toBe(false);
    expect(isPointSafe({ x: -3, y: 1.5 }, field)).toBe(false);
  });

  it('treats every point as safe when no light is active', () => {
    const field = createLightField([block('center', 0, 0)], bounds).update(lightingOf([]));
    expect(field.lights).toEqual([]);
    expect(field.directionalShadows).toEqual([]);
    for (const point of [
      { x: 0, y: 0 },
      { x: 15, y: -15 },
    ]) {
      expect(isPointSafe(point, field)).toBe(true);
    }
  });

  it('respects a light reach disk with an inclusive lit edge', () => {
    const lamp = { id: 'lamp', kind: 'lamp', reach: { x: 0, y: 0, radius: 5 }, shadows: [] };
    const field = { hour: 20, lights: [lamp], directionalShadows: [] };
    expect(isPointSafe({ x: 6, y: 0 }, field)).toBe(true);
    expect(isPointSafe({ x: 3, y: 4 }, field)).toBe(false);
    expect(isPointSafe({ x: 1, y: 1 }, field)).toBe(false);
    const shaded = { ...field, lights: [{ ...lamp, shadows: [{ polygon: square(2, 2, 1) }] }] };
    expect(isPointSafe({ x: 2, y: 2 }, shaded)).toBe(true);
    expect(isPointSafe({ x: 6, y: 0 }, shaded)).toBe(true);
    expect(isPointSafe({ x: -2, y: -2 }, shaded)).toBe(false);
  });

  it('matches the previous daytime shadow query on the courtyard layout', () => {
    const { parts } = compileLevel(yard);
    const lightField = createLightField(parts, yard.bounds);
    const shadowField = createShadowField(parts, yard.bounds);
    let shaded = 0;
    let compared = 0;
    for (const hour of [6, 9, 12, 15, 17.99]) {
      const lighting = getLighting(hour);
      expect(lighting.lights.map((light) => light.id)).toEqual(['sun']);
      const field = lightField.update(lighting);
      const shadows = shadowField.update(lighting.sun);
      expect(field.directionalShadows).toEqual(shadows);
      for (let x = yard.bounds.minX; x <= yard.bounds.maxX; x += 0.5) {
        for (let y = yard.bounds.minY; y <= yard.bounds.maxY; y += 0.5) {
          const inShadow = isPointInShadow({ x, y }, shadows);
          expect(isPointSafe({ x, y }, field), `hour ${hour}, point (${x}, ${y})`).toBe(inShadow);
          compared += 1;
          if (inShadow) shaded += 1;
        }
      }
    }
    expect(shaded).toBeGreaterThan(0);
    expect(shaded).toBeLessThan(compared);
  });

  it('reuses the same field for the same lighting object and recreates equal geometry for the same hour', () => {
    const { parts } = compileLevel(yard);
    const lightField = createLightField(parts, yard.bounds);
    const door = { structureId: 'door', role: 'door', x: 0, y: 0, w: 1, d: 1, z0: 0, z1: 3 };
    const extra = [door];
    for (const hour of [9, 21, 27.5]) {
      const lighting = getLighting(hour);
      const field = lightField.update(lighting, extra);
      expect(lightField.update(lighting, extra)).toBe(field);
      const fresh = createLightField(parts, yard.bounds).update(getLighting(hour), [door]);
      expect(fresh).toEqual(field);
      expect(field.hour).toBe(hour);
      expect(field.directionalShadows.filter((shadow) => shadow.dynamic)).toHaveLength(1);
      expect(lightField.update(lighting).directionalShadows.some((shadow) => shadow.dynamic)).toBe(false);
    }
  });

  it('projects moon shadows away from the moon and clips them to the bounds', () => {
    const tall = { structureId: 'tower', role: 'wall', x: 0, y: 0, w: 1, d: 1, z0: 0, z1: 4 };
    const small = { minX: -10, maxX: 10, minY: -10, maxY: 10 };
    const lightField = createLightField([tall], small);
    // Moonrise: low in the east, so the shadow runs west, about 4 / tan(12°) = 18.8 units, clipped at x = -10.
    const rise = lightField.update(getLighting(18));
    const [riseShadow] = rise.lights[0].shadows;
    expect(rise.lights[0].kind).toBe('moon');
    expect(Math.min(...riseShadow.polygon.map((point) => point.x))).toBeCloseTo(-10);
    expect(Math.max(...riseShadow.polygon.map((point) => point.x))).toBeCloseTo(0.5);
    expect(pointInPolygon({ x: -8, y: 0 }, riseShadow.polygon)).toBe(true);
    expect(pointInPolygon({ x: 2, y: 0 }, riseShadow.polygon)).toBe(false);
    // Midnight: the moon is due +y at 40°, so the shadow falls toward -y by 4 / tan(40°) = 4.77.
    const midnight = lightField.update(getLighting(24));
    const [midnightShadow] = midnight.lights[0].shadows;
    expect(Math.min(...midnightShadow.polygon.map((point) => point.y))).toBeCloseTo(
      -0.5 - 4 / Math.tan((40 * Math.PI) / 180),
    );
    expect(Math.max(...midnightShadow.polygon.map((point) => point.y))).toBeCloseTo(0.5);
    for (const { x, y } of [...riseShadow.polygon, ...midnightShadow.polygon]) {
      expect(x).toBeGreaterThanOrEqual(small.minX);
      expect(x).toBeLessThanOrEqual(small.maxX);
      expect(y).toBeGreaterThanOrEqual(small.minY);
      expect(y).toBeLessThanOrEqual(small.maxY);
    }
  });

  it('projects point light shadows within the lamp reach and keeps them out of the directional shadows', () => {
    // Lamp at the origin, 3 units high, reach 5; a pillar taller than the lamp east of it and a door added per hour.
    const pillar = { structureId: 'pillar', role: 'block', x: 2.25, y: 0, w: 0.5, d: 2, z0: 0, z1: 6 };
    const door = { structureId: 'door', role: 'door', x: 0, y: 3, w: 2, d: 0.5, z0: 0, z1: 2 };
    const lamp = {
      id: 'lamp',
      kind: 'lamp',
      direction: null,
      reach: { x: 0, y: 0, radius: 5 },
      position: { x: 0, y: 0, z: 3 },
    };
    const lightField = createLightField([pillar], bounds);
    const field = lightField.update(lightingOf([lamp]), [door]);
    expect(field.lights.map(({ id, kind }) => ({ id, kind }))).toEqual([{ id: 'lamp', kind: 'lamp' }]);
    expect(field.lights[0].reach).toEqual({ x: 0, y: 0, radius: 5 });
    expect(field.lights[0].shadows.map(({ structureId, dynamic }) => ({ structureId, dynamic }))).toEqual([
      { structureId: 'pillar', dynamic: undefined },
      { structureId: 'door', dynamic: true },
    ]);
    expect(field.directionalShadows).toEqual([]);
    // Behind the pillar up to the reach edge is shaded; beside it is lit; beyond the reach is dark.
    expect(isPointSafe({ x: 4.999, y: 0 }, field)).toBe(true);
    expect(isPointSafe({ x: 2.5, y: 2.5 }, field)).toBe(false);
    expect(isPointSafe({ x: 0, y: 4 }, field)).toBe(true);
    expect(isPointSafe({ x: 6, y: 3 }, field)).toBe(true);
    // Combined with a directional light, the point must also be in the moon's shadow.
    const both = lightField.update(lightingOf([directional('moon', -1), lamp]));
    expect(both.directionalShadows).toBe(both.lights[0].shadows);
    expect(isPointSafe({ x: 4.5, y: 0 }, both)).toBe(true);
    expect(isPointSafe({ x: 4.2, y: 1.5 }, field)).toBe(true);
    expect(isPointSafe({ x: 4.2, y: 1.5 }, both)).toBe(false);
  });

  it('never shadows a lamp with its own post but shadows other lights with it', () => {
    // Two lamps on the x axis; each post is compiled from lamps[] with the lamp id as its structureId.
    const { parts } = compileLevel({
      bounds,
      structures: [],
      lamps: [
        { id: 'west-lamp', x: 0, y: 0, h: 3, radius: 5, initiallyOn: true },
        { id: 'east-lamp', x: 3, y: 0, h: 3, radius: 5, initiallyOn: true },
      ],
    });
    const pointLight = (id, x) => ({
      id,
      kind: 'lamp',
      direction: null,
      position: { x, y: 0, z: 3 },
      reach: { x, y: 0, radius: 5 },
    });
    const behindWestPost = { x: -0.5, y: 0 };
    const lightField = createLightField(parts, bounds);
    const west = lightField.update(lightingOf([pointLight('west-lamp', 0)]));
    expect(west.lights[0].shadows.map((shadow) => shadow.structureId)).toEqual(['east-lamp']);
    expect(isPointSafe(behindWestPost, west)).toBe(false);
    // From the east lamp, the west post shades the point just behind it.
    const east = lightField.update(lightingOf([pointLight('east-lamp', 3)]));
    expect(east.lights[0].shadows.map((shadow) => shadow.structureId)).toEqual(['west-lamp']);
    expect(isPointSafe(behindWestPost, east)).toBe(true);
    // Lamp shadows are projected once per lamp: an equal light at another hour reuses them.
    const later = lightField.update({ ...lightingOf([pointLight('east-lamp', 3)], 22) });
    expect(later.lights[0].shadows).toBe(east.lights[0].shadows);
  });

  it('throws for an unsupported light kind or a point light without a position', () => {
    const lightField = createLightField([block('center', 0, 0)], bounds);
    const torch = { id: 'torch', kind: 'torch', direction: null, reach: { x: 0, y: 0, radius: 4 } };
    expect(() => lightField.update(lightingOf([torch]))).toThrow('Unsupported light kind: torch');
    expect(() => lightField.update(lightingOf([directional('moon', 1), torch]))).toThrow(/Unsupported light kind/);
    const lamp = { id: 'lamp', kind: 'lamp', direction: null, reach: { x: 0, y: 0, radius: 4 } };
    expect(() => lightField.update(lightingOf([lamp]))).toThrow('Point light lamp needs a position and a reach');
  });
});

/** Axis-aligned square centered at (x, y) with half-size h. */
function square(x, y, h) {
  return [
    { x: x - h, y: y - h },
    { x: x + h, y: y - h },
    { x: x + h, y: y + h },
    { x: x - h, y: y + h },
  ];
}
