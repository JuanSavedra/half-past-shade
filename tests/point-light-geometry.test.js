import { describe, expect, it } from 'vitest';
import {
  convexHull,
  distanceToConvexPolygon,
  isPointInLightReach,
  partFootprint,
  pointInPolygon,
  prismVertices,
  projectPointLightShadows,
  projectPointLightVertices,
  sliceVerticesBelow,
} from '../src/shadow/geometry.js';
import { branchVertices } from '../src/level/natural-geometry.js';
import { addPitchedRoofVertices } from '../src/level/parts.js';

const wideBounds = { minX: -50, maxX: 50, minY: -50, maxY: 50 };

/** Prism vertices of the axis-aligned box [minX, maxX] × [minY, maxY] × [z0, z1]. */
function box(minX, maxX, minY, maxY, z0, z1) {
  return prismVertices(
    partFootprint({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: maxX - minX, d: maxY - minY }),
    z0,
    z1,
  );
}

const sortPoints = (points) => [...points].sort((a, b) => a.x - b.x || a.y - b.y);
const maxDistanceFrom = (light, polygon) => Math.max(...polygon.map((p) => Math.hypot(p.x - light.x, p.y - light.y)));

function expectSamePoints(actual, expected) {
  expect(actual).toHaveLength(expected.length);
  const a = sortPoints(actual);
  const b = sortPoints(expected);
  a.forEach((point, index) => {
    expect(point.x).toBeCloseTo(b[index].x, 9);
    expect(point.y).toBeCloseTo(b[index].y, 9);
  });
}

/**
 * Independent reference: the supporting planes of a convex volume, found from every vertex triple whose
 * plane leaves all vertices on one side. Each plane is { n, c } with n · v <= c for every vertex.
 */
function supportingPlanes(vertices) {
  const planes = [];
  for (let i = 0; i < vertices.length; i++)
    for (let j = i + 1; j < vertices.length; j++)
      for (let k = j + 1; k < vertices.length; k++) {
        const [a, b, c] = [vertices[i], vertices[j], vertices[k]];
        const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
        const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
        let n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
        const length = Math.hypot(n.x, n.y, n.z);
        if (length < 1e-9) continue;
        n = { x: n.x / length, y: n.y / length, z: n.z / length };
        const offset = n.x * a.x + n.y * a.y + n.z * a.z;
        const sides = vertices.map((p) => n.x * p.x + n.y * p.y + n.z * p.z - offset);
        if (sides.every((side) => side <= 1e-9)) planes.push({ n, c: offset });
        else if (sides.every((side) => side >= -1e-9)) planes.push({ n: { x: -n.x, y: -n.y, z: -n.z }, c: -offset });
      }
  return planes;
}

/** Whether segment a→b meets the volume grown (delta > 0) or shrunk (delta < 0) by delta (Cyrus–Beck clip). */
function segmentHitsVolume(planes, a, b, delta) {
  let enter = 0;
  let exit = 1;
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  for (const { n, c } of planes) {
    const start = n.x * a.x + n.y * a.y + n.z * a.z - c - delta;
    const rate = n.x * d.x + n.y * d.y + n.z * d.z;
    if (Math.abs(rate) < 1e-15) {
      if (start > 0) return false;
      continue;
    }
    const t = -start / rate;
    if (rate > 0) exit = Math.min(exit, t);
    else enter = Math.max(enter, t);
    if (enter > exit) return false;
  }
  return true;
}

/** Compares the projection with the brute-force segment test on a grid inside the reach disk. */
function expectMatchesBruteForce(vertices, light, step = 0.1) {
  const shadow = projectPointLightVertices(vertices, light);
  const planes = supportingPlanes(vertices);
  const lamp = { x: light.x, y: light.y, z: light.h };
  let shaded = 0;
  let compared = 0;
  for (let x = light.x - light.radius; x <= light.x + light.radius; x += step) {
    for (let y = light.y - light.radius; y <= light.y + light.radius; y += step) {
      if (!isPointInLightReach({ x, y }, light)) continue;
      const ground = { x, y, z: 0 };
      const loose = segmentHitsVolume(planes, lamp, ground, 1e-6);
      const tight = segmentHitsVolume(planes, lamp, ground, -1e-6);
      if (loose !== tight) continue;
      expect(pointInPolygon({ x, y }, shadow), `point (${x.toFixed(2)}, ${y.toFixed(2)})`).toBe(loose);
      compared += 1;
      if (loose) shaded += 1;
    }
  }
  expect(shaded).toBeGreaterThan(20);
  expect(compared - shaded).toBeGreaterThan(20);
}

describe('point light projection', () => {
  it('maps ground-level vertices to themselves and pushes elevated vertices away from the light by H / (H - z)', () => {
    const light = { x: 0, y: 0, h: 4, radius: 10 };
    const shadow = projectPointLightVertices(
      [
        { x: 2, y: 0, z: 0 },
        { x: 2, y: 0, z: 2 },
        { x: 2, y: 1, z: 0 },
      ],
      light,
    );
    expect(sortPoints(shadow)).toEqual([
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 4, y: 0 },
    ]);
  });

  it('returns no shadow when every vertex is at or above the lamp height', () => {
    const light = { x: 0, y: 0, h: 4, radius: 10 };
    expect(projectPointLightVertices(box(1, 2, -1, 1, 4, 5), light)).toEqual([]);
    expect(projectPointLightVertices(box(1, 2, -1, 1, 4, 4), light)).toEqual([]);
    // A slab straddling the lamp height still shades with its part below H.
    expect(projectPointLightVertices(box(1, 2, -1, 1, 3, 5), light).length).toBeGreaterThanOrEqual(3);
  });

  it('casts a detached shadow from a floating occluder below the lamp and leaves the gap lit', () => {
    const light = { x: 0, y: 0, h: 4, radius: 10 };
    const shadow = projectPointLightVertices(box(2, 2.5, -0.5, 0.5, 1, 2), light);
    // Bottom face scales by 4/3 and top face by 2: x spans [8/3, 5].
    expect(Math.min(...shadow.map((p) => p.x))).toBeCloseTo(8 / 3, 9);
    expect(Math.max(...shadow.map((p) => p.x))).toBeCloseTo(5, 9);
    expect(pointInPolygon({ x: 2.25, y: 0 }, shadow)).toBe(false);
    expect(pointInPolygon({ x: 2.6, y: 0 }, shadow)).toBe(false);
    expect(pointInPolygon({ x: 4, y: 0 }, shadow)).toBe(true);
  });

  it('casts a longer shadow from a taller occluder that contains the shorter one', () => {
    const light = { x: 0, y: 0, h: 4, radius: 10 };
    const short = projectPointLightVertices(box(2, 2.5, -0.5, 0.5, 0, 1), light);
    const tall = projectPointLightVertices(box(2, 2.5, -0.5, 0.5, 0, 2), light);
    for (const point of short) expect(pointInPolygon(point, tall)).toBe(true);
    expect(Math.max(...short.map((p) => p.x))).toBeCloseTo(2.5 * (4 / 3), 9);
    expect(Math.max(...tall.map((p) => p.x))).toBeCloseTo(5, 9);
    expect(maxDistanceFrom(light, tall)).toBeGreaterThan(maxDistanceFrom(light, short));
  });

  it('mirrors the shadow when the occluder and the light are mirrored', () => {
    const light = { x: 0.5, y: -0.5, h: 4, radius: 8 };
    const vertices = box(2.5, 3.5, 0, 2, 0, 2.5);
    const shadow = projectPointLightVertices(vertices, light);
    const mirrorX = (p) => ({ ...p, x: -p.x });
    const mirrorY = (p) => ({ ...p, y: -p.y });
    for (const mirror of [mirrorX, mirrorY]) {
      const mirrored = projectPointLightVertices(vertices.map(mirror), mirror(light));
      expectSamePoints(mirrored, shadow.map(mirror));
    }
  });

  it('includes the enlarged base of a low table directly under the lamp', () => {
    const light = { x: 0, y: 0, h: 4, radius: 6 };
    const shadow = projectPointLightVertices(box(-1, 1, -1, 1, 0, 1), light);
    const k = 4 / 3;
    expectSamePoints(shadow, [
      { x: -k, y: -k },
      { x: k, y: -k },
      { x: k, y: k },
      { x: -k, y: k },
    ]);
    for (const corner of partFootprint({ x: 0, y: 0, w: 2, d: 2 })) expect(pointInPolygon(corner, shadow)).toBe(true);
  });

  it('does not mutate its inputs and returns identical output for identical input', () => {
    const vertices = box(1, 2, -1, 1, 0, 6);
    const light = { x: 0, y: 0, h: 3, radius: 5 };
    const before = structuredClone({ vertices, light });
    const first = projectPointLightVertices(vertices, light);
    expect({ vertices, light }).toEqual(before);
    expect(projectPointLightVertices(vertices, light)).toEqual(first);
    expect(projectPointLightVertices(structuredClone(vertices), structuredClone(light))).toEqual(first);
  });
});

describe('reach truncation for occluders taller than the lamp', () => {
  const light = { x: 0, y: 0, h: 3, radius: 5 };
  const wall = box(2, 2.5, -1, 1, 0, 6);

  it('returns a finite convex polygon for a wall taller than the lamp', () => {
    const shadow = projectPointLightVertices(wall, light);
    expect(shadow.length).toBeGreaterThanOrEqual(3);
    for (const { x, y } of shadow) {
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
    }
    expect(convexHull(shadow)).toHaveLength(shadow.length);
    // Truncated at zCap = 3 · (1 − 2 / 5.5): the wedge ends past the reach edge, at 2.5 · 3 / (3 − zCap).
    const zCap = 3 * (1 - 2 / 5.5);
    expect(Math.max(...shadow.map((p) => p.x))).toBeCloseTo((2.5 * 3) / (3 - zCap), 9);
    expect(Math.max(...shadow.map((p) => p.x))).toBeGreaterThan(light.radius);
  });

  it('shadows a point at distance R - epsilon behind a wall taller than the lamp', () => {
    const shadow = projectPointLightVertices(wall, light);
    const distance = light.radius - 1e-3;
    expect(pointInPolygon({ x: distance, y: 0 }, shadow)).toBe(true);
    const side = (60 * Math.PI) / 180;
    expect(pointInPolygon({ x: distance * Math.cos(side), y: distance * Math.sin(side) }, shadow)).toBe(false);
  });

  it('matches a brute-force segment test everywhere inside the reach disc', () => {
    const lamp = { x: 0.2, y: 0.3, h: 3, radius: 5 };
    expectMatchesBruteForce(box(1.5, 2.5, -1, 0.5, 0, 4), lamp);
    expectMatchesBruteForce(box(1.5, 2.5, -1, 0.5, 0, 2), lamp);
    expectMatchesBruteForce(box(1.5, 2.5, -1, 0.5, 1, 2), lamp);
    expectMatchesBruteForce(box(-3, -2.6, -3, 3, 0, 3.6), { x: 0, y: 0, h: 3.2, radius: 5 });
  });

  it('truncates tilted volumes using the full horizontal hull, not only the base', () => {
    // A branch leaning toward the lamp: its top reaches much closer to the lamp than its base does.
    const branch = branchVertices({ x: 3.2, y: 0, z: 0.2 }, { x: 0.6, y: 0.2, z: 2.2 }, 0.35, 0.25);
    const lamp = { x: 0, y: 0, h: 3, radius: 5 };
    const baseHull = convexHull(branch.filter((vertex) => vertex.z < 1));
    expect(distanceToConvexPolygon(lamp, convexHull(branch))).toBeLessThan(
      distanceToConvexPolygon(lamp, baseHull) - 0.5,
    );
    expectMatchesBruteForce(branch, lamp, 0.05);
  });

  it('slicing a cube at zCap yields the hull of the truncated box', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ];
    const sliced = sliceVerticesBelow(prismVertices(square, 0, 4), 1.5);
    expect(convexHull(sliced)).toEqual(square);
    expect(Math.max(...sliced.map((vertex) => vertex.z))).toBe(1.5);
    for (const corner of square)
      expect(
        sliced.some((v) => v.x === corner.x && v.y === corner.y && v.z === 1.5),
        `corner ${corner.x}`,
      ).toBe(true);
    expect(sliced.every((vertex) => vertex.z === 0 || vertex.z === 1.5)).toBe(true);
    expect(sliceVerticesBelow(prismVertices(square, 2, 4), 1.5)).toEqual([]);
  });

  it('returns no shadow for an occluder entirely beyond the reach disc', () => {
    expect(projectPointLightVertices(box(6, 7, -1, 1, 0, 6), light)).toEqual([]);
    expect(projectPointLightVertices(box(6, 7, -1, 1, 0, 2), light)).toEqual([]);
    expect(projectPointLightVertices(box(5.2, 7, -1, 1, 0, 2), light)).toEqual([]);
    // Just inside the edge it still shades.
    expect(projectPointLightVertices(box(4.9, 7, -1, 1, 0, 2), light).length).toBeGreaterThanOrEqual(3);
  });
});

describe('lamp inside a solid and post exclusion', () => {
  const light = { x: 1, y: 2, h: 3, radius: 6 };
  const post = { structureId: 'west-lamp', role: 'post', x: 1, y: 2, w: 0.3, d: 0.3, z0: 0, z1: 3 };
  const pillar = { structureId: 'pillar', role: 'block', x: 4, y: 2, w: 1, d: 1, z0: 0, z1: 4 };

  it('returns an empty shadow without NaN when the lamp is inside a solid', () => {
    expect(projectPointLightVertices(prismVertices(partFootprint(post), 0, 3), light)).toEqual([]);
    expect(projectPointLightVertices(prismVertices(partFootprint(post), 0, 5), light)).toEqual([]);
    // A slab above the lamp whose hull covers it, straddling H, is treated the same way.
    expect(projectPointLightVertices(box(0, 2, 1, 3, 2.5, 3.5), light)).toEqual([]);
  });

  it('excludes only parts with the given structureId from the batch projection', () => {
    const parts = [post, pillar, { ...post, role: 'lamp-head', z0: 2.8, z1: 3.2 }];
    const excluded = projectPointLightShadows(parts, light, wideBounds, { excludeStructureId: 'west-lamp' });
    expect(excluded.map((shadow) => shadow.structureId)).toEqual(['pillar']);
    const unfiltered = projectPointLightShadows(parts, light, wideBounds);
    expect(unfiltered.map((shadow) => shadow.structureId)).toEqual(['pillar']);
    expect(unfiltered).toEqual(excluded);
    expect(projectPointLightShadows(parts, light, wideBounds, { excludeStructureId: 'pillar' })).toEqual([]);
    // A post shorter than the lamp is not a solid around it, so only the exclusion removes its shadow.
    const shortPost = { ...post, z1: 2 };
    expect(projectPointLightShadows([shortPost], light, wideBounds)).toHaveLength(1);
    expect(projectPointLightShadows([shortPost], light, wideBounds, { excludeStructureId: 'west-lamp' })).toEqual([]);
  });

  it('projects prism parts and vertex parts and clips them to the stage bounds', () => {
    const roof = { structureId: 'hut', role: 'roof', x: 1, y: 5, w: 3, d: 2, z0: 1.5, z1: 1.8 };
    addPitchedRoofVertices([roof]);
    expect(roof.vertices).toHaveLength(10);
    const bounds = { minX: -2, maxX: 5, minY: -1, maxY: 6.5 };
    const shadows = projectPointLightShadows([pillar, roof, { ...pillar, structureId: 'flat', w: 0 }], light, bounds);
    expect(shadows.map(({ structureId, role }) => ({ structureId, role }))).toEqual([
      { structureId: 'pillar', role: 'block' },
      { structureId: 'hut', role: 'roof' },
    ]);
    for (const { polygon } of shadows) {
      expect(polygon.length).toBeGreaterThanOrEqual(3);
      for (const { x, y } of polygon) {
        expect(x).toBeGreaterThanOrEqual(bounds.minX);
        expect(x).toBeLessThanOrEqual(bounds.maxX);
        expect(y).toBeGreaterThanOrEqual(bounds.minY);
        expect(y).toBeLessThanOrEqual(bounds.maxY);
      }
    }
    expect(Math.max(...shadows[0].polygon.map((p) => p.x))).toBeCloseTo(bounds.maxX, 9);
    expect(Math.max(...shadows[1].polygon.map((p) => p.y))).toBeCloseTo(bounds.maxY, 9);
    expect(pointInPolygon({ x: 4.8, y: 2 }, shadows[0].polygon)).toBe(true);
  });
});

describe('point light reach', () => {
  it('treats the reach disc edge as lit and points beyond it as out of reach', () => {
    const light = { x: 1, y: 1, h: 3, radius: 5 };
    expect(isPointInLightReach({ x: 4, y: 5 }, light)).toBe(true);
    expect(isPointInLightReach({ x: 6, y: 1 }, light)).toBe(true);
    expect(isPointInLightReach({ x: 6 + 1e-6, y: 1 }, light)).toBe(false);
    expect(isPointInLightReach({ x: 1, y: 1 }, light)).toBe(true);
  });

  it('measures horizontal distance to convex polygons, segments, and points', () => {
    const square = partFootprint({ x: 0, y: 0, w: 2, d: 2 });
    expect(distanceToConvexPolygon({ x: 0.2, y: -0.3 }, square)).toBe(0);
    expect(distanceToConvexPolygon({ x: 1, y: 0.5 }, square)).toBe(0);
    expect(distanceToConvexPolygon({ x: 4, y: 5 }, square)).toBeCloseTo(5, 12);
    expect(distanceToConvexPolygon({ x: 0, y: 3 }, square)).toBeCloseTo(2, 12);
    expect(
      distanceToConvexPolygon({ x: 0, y: 3 }, [
        { x: -1, y: 0 },
        { x: 1, y: 0 },
      ]),
    ).toBeCloseTo(3, 12);
    expect(distanceToConvexPolygon({ x: 3, y: 4 }, [{ x: 0, y: 0 }])).toBe(5);
    expect(distanceToConvexPolygon({ x: 3, y: 4 }, [])).toBe(Infinity);
  });

  it('rejects invalid lights without NaN', () => {
    const vertices = box(1, 2, -1, 1, 0, 1);
    for (const light of [
      { x: 0, y: 0, h: 0, radius: 5 },
      { x: 0, y: 0, h: -1, radius: 5 },
      { x: 0, y: 0, h: 3, radius: 0 },
      { x: 0, y: 0, h: 3, radius: -2 },
      { x: Number.NaN, y: 0, h: 3, radius: 5 },
      { x: 0, y: 0, h: Infinity, radius: 5 },
    ]) {
      expect(projectPointLightVertices(vertices, light)).toEqual([]);
    }
    expect(projectPointLightVertices([], { x: 0, y: 0, h: 3, radius: 5 })).toEqual([]);
  });
});
