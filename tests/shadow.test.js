import { describe, expect, it } from 'vitest';
import { SUN } from '../src/config.js';
import {
  convexHull,
  projectDirectionalShadow,
  pointInPolygon,
  clipHullToBounds,
  clipPolygonToBounds,
} from '../src/shadow/geometry.js';
import { NO_PARTS, createShadowField, isPointInShadow } from '../src/shadow/query.js';
import { CLOCK_STEPS_PER_HOUR, clockHour, createClock, stepClock } from '../src/time/clock.js';
import { getSunState } from '../src/time/sun.js';
import { buildStructures } from '../src/level/structures.js';
import { compileLevel } from '../src/level/compile.js';
import yard from './fixtures/levels/castle-courtyard.json';

const square = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 2, y: 2 },
  { x: 0, y: 2 },
];
const diagonalSun = { x: 1, y: 0, z: 1 };
const bounds = { minX: -60, maxX: 60, minY: -60, maxY: 60 };
const prism = { structureId: 'block', role: 'block', x: 0, y: 0, w: 2, d: 2, z0: 0, z1: 4 };

describe('convex hulls', () => {
  it('removes duplicates, interior points, and collinear edge points from unsorted input', () => {
    const points = [square[2], { x: 1, y: 1 }, square[0], { x: 1, y: 0 }, square[3], square[1], square[0]];
    const before = structuredClone(points);
    expect(convexHull(points)).toEqual(square);
    expect(points).toEqual(before);
  });

  it('handles empty, single-point, and fully collinear inputs without inventing an area', () => {
    expect(convexHull([])).toEqual([]);
    expect(
      convexHull([
        { x: 1, y: 2 },
        { x: 1, y: 2 },
      ]),
    ).toEqual([{ x: 1, y: 2 }]);
    expect(
      convexHull([
        { x: 2, y: 0 },
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    ]);
  });
});

describe('directional prism projection', () => {
  it('joins the ground footprint to the top projection opposite the sun', () => {
    const shadow = projectDirectionalShadow(square, 0, 4, diagonalSun);
    expect(shadow).toEqual([
      { x: -4, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: -4, y: 2 },
    ]);
    expect(pointInPolygon({ x: -3, y: 1 }, shadow)).toBe(true);
    expect(pointInPolygon({ x: 3, y: 1 }, shadow)).toBe(false);
  });

  it('projects a floating roof from both heights without connecting its shadow to the ground footprint', () => {
    const shadow = projectDirectionalShadow(square, 4, 5, diagonalSun);
    expect(shadow).toEqual([
      { x: -5, y: 0 },
      { x: -2, y: 0 },
      { x: -2, y: 2 },
      { x: -5, y: 2 },
    ]);
    expect(pointInPolygon({ x: 1, y: 1 }, shadow)).toBe(false);
    expect(pointInPolygon({ x: -3, y: 1 }, shadow)).toBe(true);
  });

  it('includes the swept prism interior for an oblique sun direction', () => {
    const shadow = projectDirectionalShadow(square, 0, 4, { x: 1, y: 1, z: 1 });
    expect(shadow).toHaveLength(6);
    expect(pointInPolygon({ x: -2, y: -2 }, shadow)).toBe(true);
    expect(pointInPolygon({ x: -3.9, y: 1.9 }, shadow)).toBe(false);
  });

  it('keeps the footprint under an overhead sun and is independent of direction-vector magnitude', () => {
    expect(projectDirectionalShadow(square, 2, 4, { x: 0, y: 0, z: 1 })).toEqual(square);
    expect(projectDirectionalShadow(square, 0, 4, { x: 2, y: 0, z: 2 })).toEqual(
      projectDirectionalShadow(square, 0, 4, diagonalSun),
    );
  });

  it('keeps a real corner when rounding noise separates projected x values near noon', () => {
    const roof = [
      { x: -5, y: 9 },
      { x: -1.1, y: 9 },
      { x: -1.1, y: 12 },
      { x: -5, y: 12 },
    ];
    const exact = projectDirectionalShadow(roof, 4.6, 5, { x: 0, y: -0.42, z: 0.9 });
    const noisy = projectDirectionalShadow(roof, 4.6, 5, { x: 1.6e-14, y: -0.42, z: 0.9 });
    const nearLowerCorner = { x: -4.9, y: 11.2 };
    expect(pointInPolygon(nearLowerCorner, exact)).toBe(true);
    expect(pointInPolygon(nearLowerCorner, noisy)).toBe(true);
  });

  it('casts a shadow for a zero-thickness elevated surface', () => {
    expect(projectDirectionalShadow(square, 3, 3, diagonalSun)).toEqual([
      { x: -3, y: 0 },
      { x: -1, y: 0 },
      { x: -1, y: 2 },
      { x: -3, y: 2 },
    ]);
  });

  it.each([0, -1])('rejects horizontal or downward light with vertical component %s', (z) => {
    expect(projectDirectionalShadow(square, 0, 4, { x: 1, y: 0, z })).toEqual([]);
  });

  it('does not create shadow areas from degenerate footprints or reversed heights', () => {
    expect(projectDirectionalShadow(square.slice(0, 2), 0, 4, diagonalSun)).toEqual([]);
    expect(
      projectDirectionalShadow(
        [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 2, y: 0 },
        ],
        0,
        4,
        diagonalSun,
      ),
    ).toEqual([]);
    expect(projectDirectionalShadow(square, 4, 2, diagonalSun)).toEqual([]);
  });

  it('limits the sunrise shadow length using the sun model minimum elevation', () => {
    const sun = getSunState(6);
    const shadow = projectDirectionalShadow(square, 0, 4, sun.direction);
    const minX = Math.min(...shadow.map((point) => point.x));
    expect(minX).toBeCloseTo(-4 / Math.tan((SUN.minElevationDegrees * Math.PI) / 180));
    for (const point of shadow) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
    }
  });
});

describe('shadow containment and ground bounds', () => {
  it('includes the interior, edges, and vertices in either polygon winding', () => {
    for (const polygon of [square, [...square].reverse()]) {
      for (const point of [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: 2, y: 0 },
      ]) {
        expect(pointInPolygon(point, polygon)).toBe(true);
      }
      expect(pointInPolygon({ x: 2.001, y: 1 }, polygon)).toBe(false);
      expect(pointInPolygon({ x: -0.001, y: 0 }, polygon)).toBe(false);
    }
    expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false);
    expect(pointInPolygon({ x: 0, y: 0 }, square.slice(0, 2))).toBe(false);
  });

  it('clips shadow areas to all four floor edges without changing its input', () => {
    const polygon = [
      { x: -5, y: -5 },
      { x: 5, y: -5 },
      { x: 5, y: 5 },
      { x: -5, y: 5 },
    ];
    const original = structuredClone(polygon);
    const clipped = clipPolygonToBounds(polygon, { minX: -1, maxX: 1, minY: -2, maxY: 2 });
    expect(clipped).toEqual([
      { x: -1, y: -2 },
      { x: 1, y: -2 },
      { x: 1, y: 2 },
      { x: -1, y: 2 },
    ]);
    expect(polygon).toEqual(original);
  });

  it('keeps a hull unchanged when it is already a hull, including duplicate and collinear points', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
      { x: 1, y: 1 },
    ];
    const hull = convexHull(points);
    expect(hull).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ]);
    expect(convexHull(hull)).toEqual(hull);
  });

  it('clips a hull exactly like a general polygon inside, across, on, and outside the floor edges', () => {
    const bounds = { minX: -4, maxX: 4, minY: -3, maxY: 3 };
    const direction = { x: 0.48, y: -0.36, z: 0.8 };
    for (let cx = -7; cx <= 7; cx += 0.5) {
      for (let cy = -6; cy <= 6; cy += 0.5) {
        const footprint = [
          { x: cx - 0.5, y: cy - 0.5 },
          { x: cx + 0.5, y: cy - 0.5 },
          { x: cx + 0.5, y: cy + 0.5 },
          { x: cx - 0.5, y: cy + 0.5 },
        ];
        const hull = projectDirectionalShadow(footprint, 0, 1.6, direction);
        expect(clipHullToBounds(hull, bounds)).toEqual(clipPolygonToBounds(hull, bounds));
      }
    }
    const onEdge = convexHull([
      { x: -4, y: -3 },
      { x: 4, y: -3 },
      { x: 4, y: 3 },
    ]);
    expect(clipHullToBounds(onEdge, bounds)).toEqual(onEdge);
    expect(clipHullToBounds([], bounds)).toEqual([]);
  });

  it('discards shadows outside the floor or touching it only along a line', () => {
    expect(clipPolygonToBounds(square, { minX: 3, maxX: 4, minY: 0, maxY: 2 })).toEqual([]);
    expect(clipPolygonToBounds(square, { minX: 2, maxX: 4, minY: 0, maxY: 2 })).toEqual([]);
  });
});

describe('clock-driven structure shadow field', () => {
  it('rotates shadows through the day and shortens them toward noon', () => {
    const field = createShadowField([prism], bounds);
    const morning = field.update(getSunState(6));
    const noon = field.update(getSunState(12));
    const afternoon = field.update(getSunState(17.99));
    expect(isPointInShadow({ x: -10, y: 0 }, morning)).toBe(true);
    expect(isPointInShadow({ x: -10, y: 0 }, noon)).toBe(false);
    expect(isPointInShadow({ x: 10, y: 0 }, afternoon)).toBe(true);
    expect(isPointInShadow({ x: -10, y: 0 }, afternoon)).toBe(false);
  });

  it('freezes with a released clock and recreates the same geometry after reset or another day', () => {
    const field = createShadowField([prism], bounds);
    const initial = field.update(getSunState(clockHour(createClock())));
    const advanced = stepClock(createClock(), 1, 6 * CLOCK_STEPS_PER_HOUR);
    const paused = stepClock(advanced, 0, 10 * CLOCK_STEPS_PER_HOUR);
    expect(paused.step).toBe(advanced.step);
    expect(field.update(getSunState(clockHour(paused)))).toEqual(field.update(getSunState(clockHour(advanced))));
    expect(field.update(getSunState(clockHour(createClock())))).toEqual(initial);
    expect(field.update(getSunState(30))).toEqual(initial);
  });

  it('reuses the field while the shared sun state is unchanged', () => {
    const field = createShadowField([prism], bounds);
    const sun = getSunState(12);
    const shadows = field.update(sun);
    expect(field.update(sun)).toBe(shadows);
  });

  it('removes solar shadow polygons at sunset and recreates them at sunrise', () => {
    const field = createShadowField([prism], bounds);
    expect(field.update(getSunState(12))).toHaveLength(1);
    for (const hour of [18, 20, 0, 5.99]) expect(field.update(getSunState(hour))).toEqual([]);
    expect(field.update(getSunState(6))).toHaveLength(1);
  });

  it('queries the union of overlapping shadows and the same clipped floor areas', () => {
    const field = createShadowField([prism, { ...prism, structureId: 'neighbor', x: 1 }], {
      minX: -2,
      maxX: 2,
      minY: -2,
      maxY: 2,
    });
    const shadows = field.update(getSunState(6));
    expect(isPointInShadow({ x: -1, y: 0 }, shadows)).toBe(true);
    expect(isPointInShadow({ x: 2, y: 0 }, shadows)).toBe(true);
    expect(isPointInShadow({ x: -3, y: 0 }, shadows)).toBe(false);
    expect(isPointInShadow({ x: 0, y: 3 }, shadows)).toBe(false);
  });

  it('casts shadows from the roof as well as its ground-level supports', () => {
    const { parts } = buildStructures([{ id: 'canopy', type: 'canopy', x: 0, y: 0, w: 6, d: 6, clearance: 4 }]);
    const field = createShadowField(parts, bounds);
    const shadows = field.update({ isDaytime: true, direction: diagonalSun });
    const roofShadows = shadows.filter((shadow) => shadow.role === 'roof');
    const supportShadows = shadows.filter((shadow) => shadow.role === 'column');
    expect(isPointInShadow({ x: -4, y: 0 }, roofShadows)).toBe(true);
    expect(isPointInShadow({ x: -4, y: 0 }, supportShadows)).toBe(false);
    expect(isPointInShadow({ x: 0, y: 0 }, roofShadows)).toBe(false);
  });
});

describe('dynamic mechanism parts', () => {
  const door = { structureId: 'door', role: 'door', x: 6, y: 0, w: 1, d: 2, z0: 0, z1: 3 };
  const daySun = { isDaytime: true, direction: diagonalSun };

  it('update returns the same array when the sun and dynamic parts are unchanged', () => {
    const field = createShadowField([prism], bounds);
    const dynamicParts = [door];
    const shadows = field.update(daySun, dynamicParts);
    expect(field.update(daySun, dynamicParts)).toBe(shadows);
    expect(field.update(daySun, [door])).not.toBe(shadows);
    const staticOnly = field.update(daySun);
    expect(field.update(daySun, NO_PARTS)).toBe(staticOnly);
  });

  it('dynamic parts are projected and marked dynamic without reprojecting static parts', () => {
    const field = createShadowField([prism], bounds);
    const [staticShadow] = field.update(daySun);
    const withDoor = field.update(daySun, [door]);
    expect(withDoor).toHaveLength(2);
    expect(withDoor[0]).toBe(staticShadow);
    expect(withDoor[0].dynamic).toBeUndefined();
    expect(withDoor[1]).toMatchObject({ structureId: 'door', role: 'door', dynamic: true });
    expect(isPointInShadow({ x: 4, y: 0 }, withDoor)).toBe(true);
    expect(isPointInShadow({ x: 4, y: 0 }, field.update(daySun, NO_PARTS))).toBe(false);
    expect(field.update(daySun, [door])[0]).toBe(staticShadow);
    expect(field.update({ isDaytime: false, direction: diagonalSun }, [door])).toEqual([]);
  });

  it('update without dynamic parts returns exactly the static shadows on the courtyard', () => {
    const { parts } = compileLevel(yard);
    for (const hour of [6, 9.5, 12, 15.25, 17.9]) {
      const sun = getSunState(hour);
      const field = createShadowField(parts, yard.bounds);
      const shadows = field.update(sun);
      expect(shadows.length).toBeGreaterThan(0);
      expect(shadows.some((shadow) => 'dynamic' in shadow)).toBe(false);
      expect(field.update(sun, NO_PARTS)).toBe(shadows);
      expect(field.update(sun, [])).toBe(shadows);
      expect(createShadowField(parts, yard.bounds).update(sun, NO_PARTS)).toEqual(shadows);
    }
  });
});
