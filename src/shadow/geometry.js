// @ts-check
import { SHADOW_GEOMETRY } from '../config.js';

/** @import { Bounds, OccluderPart, Point2, Point3, PointLight, ShadowPolygon } from '../types.js' */

const EPSILON = SHADOW_GEOMETRY.epsilon;
const REACH_MARGIN = SHADOW_GEOMETRY.pointLightReachMargin;
/** @type {(a: Point2, b: Point2, c: Point2) => number} */
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/**
 * @param {Point2[]} points
 * @returns {Point2[]}
 */
export function convexHull(points) {
  return hullOfOwnedPoints(points.map(({ x, y }) => ({ x, y })));
}

/**
 * convexHull for a fresh array of fresh points that no one else references (the projections below): same result,
 * without copying every point first. Sorts and truncates the array in place.
 * @param {Point2[]} unique
 * @returns {Point2[]}
 */
function hullOfOwnedPoints(unique) {
  unique.sort((a, b) => a.x - b.x || a.y - b.y);
  let count = 0;
  for (const point of unique) {
    if (count === 0 || point.x !== unique[count - 1].x || point.y !== unique[count - 1].y) unique[count++] = point;
  }
  unique.length = count;
  if (count <= 2) return unique;

  /** @type {Point2[]} */
  const hull = [];
  /** @param {Point2} point */
  const push = (point) => {
    while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) hull.pop();
    hull.push(point);
  };
  for (let index = 0; index < count; index++) push(unique[index]);
  hull.pop();
  const lowerEnd = hull.length;
  for (let index = count - 1; index >= 0; index--) {
    const point = unique[index];
    while (hull.length >= lowerEnd + 2 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) hull.pop();
    hull.push(point);
  }
  hull.pop();
  return hull;
}

/**
 * @param {Point2[]} footprint
 * @param {number} z0
 * @param {number} z1
 * @param {Point3} direction
 * @returns {Point2[]}
 */
export function projectDirectionalShadow(footprint, z0, z1, direction) {
  if (footprint.length < 3 || z0 < 0 || z1 < z0 || direction.z <= EPSILON) return [];
  /** @type {Point2[]} */
  const projected = [];
  for (const height of [z0, z1]) {
    for (const point of footprint) {
      projected.push({
        x: point.x - (direction.x * height) / direction.z,
        y: point.y - (direction.y * height) / direction.z,
      });
    }
  }
  const polygon = hullOfOwnedPoints(projected);
  return polygon.length >= 3 ? polygon : [];
}

/**
 * @param {Point3[]} vertices
 * @param {Point3} direction
 * @returns {Point2[]}
 */
export function projectDirectionalVertices(vertices, direction) {
  if (direction.z <= EPSILON) return [];
  const polygon = hullOfOwnedPoints(
    vertices.map((point) => ({
      x: point.x - (direction.x * point.z) / direction.z,
      y: point.y - (direction.y * point.z) / direction.z,
    })),
  );
  return polygon.length >= 3 ? polygon : [];
}

/**
 * @param {Point2} point
 * @param {Point2[]} polygon
 * @returns {boolean}
 */
export function pointInPolygon(point, polygon) {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[previous];
    const b = polygon[index];
    if (
      Math.abs(cross(a, b, point)) <= EPSILON &&
      point.x >= Math.min(a.x, b.x) - EPSILON &&
      point.x <= Math.max(a.x, b.x) + EPSILON &&
      point.y >= Math.min(a.y, b.y) - EPSILON &&
      point.y <= Math.max(a.y, b.y) + EPSILON
    )
      return true;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

/**
 * @param {Point2[]} polygon
 * @param {Bounds} bounds
 * @returns {Point2[]}
 */
export function clipPolygonToBounds(polygon, bounds) {
  // Most shadows lie fully inside the bounds; clipping them would return the same points.
  if (isInsideBounds(polygon, bounds)) {
    const hull = convexHull(polygon);
    return hull.length >= 3 ? hull : [];
  }
  let clipped = polygon;
  for (const [axis, limit, sign] of /** @type {Array<['x' | 'y', number, 1 | -1]>} */ ([
    ['x', bounds.minX, 1],
    ['x', bounds.maxX, -1],
    ['y', bounds.minY, 1],
    ['y', bounds.maxY, -1],
  ])) {
    /** @type {Point2[]} */
    const output = [];
    for (let index = 0; index < clipped.length; index++) {
      const a = clipped[index];
      const b = clipped[(index + 1) % clipped.length];
      const aInside = (a[axis] - limit) * sign >= 0;
      const bInside = (b[axis] - limit) * sign >= 0;
      if (aInside) output.push(a);
      if (aInside !== bInside) {
        const t = (limit - a[axis]) / (b[axis] - a[axis]);
        output.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, [axis]: limit });
      }
    }
    clipped = output;
  }
  const hull = convexHull(clipped);
  return hull.length >= 3 ? hull : [];
}

/**
 * @param {Point2[]} polygon
 * @param {Bounds} bounds
 * @returns {boolean} True when every vertex lies inside or on the bounds.
 */
function isInsideBounds(polygon, bounds) {
  for (const { x, y } of polygon) {
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) return false;
  }
  return true;
}

/**
 * Same result as `clipPolygonToBounds` for a polygon that is already a `convexHull` output
 * (the hull of a hull is itself), without recomputing the hull when nothing needs clipping.
 * @param {Point2[]} hull
 * @param {Bounds} bounds
 * @returns {Point2[]}
 */
export function clipHullToBounds(hull, bounds) {
  if (hull.length >= 3 && isInsideBounds(hull, bounds)) return hull;
  return clipPolygonToBounds(hull, bounds);
}

/**
 * Axis-aligned rectangular footprint of a part (x ± w/2, y ± d/2), counterclockwise from the min corner.
 * @param {Pick<OccluderPart, 'x' | 'y' | 'w' | 'd'>} part
 * @returns {Point2[]}
 */
export function partFootprint(part) {
  return [
    { x: part.x - part.w / 2, y: part.y - part.d / 2 },
    { x: part.x + part.w / 2, y: part.y - part.d / 2 },
    { x: part.x + part.w / 2, y: part.y + part.d / 2 },
    { x: part.x - part.w / 2, y: part.y + part.d / 2 },
  ];
}

/**
 * Corners of a vertical prism: every footprint point at z0, then every footprint point at z1.
 * Does not validate z1 >= z0; callers discard invalid parts first.
 * @param {Point2[]} footprint
 * @param {number} z0
 * @param {number} z1
 * @returns {Point3[]}
 */
export function prismVertices(footprint, z0, z1) {
  return [...footprint.map(({ x, y }) => ({ x, y, z: z0 })), ...footprint.map(({ x, y }) => ({ x, y, z: z1 }))];
}

/**
 * Vertices strictly below zCap plus the intersection at z = zCap of every vertex pair that straddles it.
 * Using every pair (a superset of the edges) needs no face topology, and the convex hull of the result
 * equals the convex volume truncated at zCap. Returns [] when no vertex is below zCap.
 * @param {Point3[]} vertices
 * @param {number} zCap
 * @returns {Point3[]}
 */
export function sliceVerticesBelow(vertices, zCap) {
  const below = vertices.filter((vertex) => vertex.z < zCap);
  if (below.length === 0) return [];
  /** @type {Point3[]} */
  const sliced = below.map(({ x, y, z }) => ({ x, y, z }));
  for (const a of below) {
    for (const b of vertices) {
      if (b.z < zCap) continue;
      const t = (zCap - a.z) / (b.z - a.z);
      sliced.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: zCap });
    }
  }
  return sliced;
}

/** @param {Point2} point @param {Point2} a @param {Point2} b @returns {number} */
function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

/**
 * Horizontal distance from a point to a convex polygon: 0 inside or on the edge, Infinity for an empty
 * polygon. One- and two-point polygons are treated as a point and a segment.
 * @param {Point2} point
 * @param {Point2[]} polygon
 * @returns {number}
 */
export function distanceToConvexPolygon(point, polygon) {
  if (polygon.length === 0) return Infinity;
  if (polygon.length === 1) return Math.hypot(point.x - polygon[0].x, point.y - polygon[0].y);
  if (polygon.length === 2) return distanceToSegment(point, polygon[0], polygon[1]);
  if (pointInPolygon(point, polygon)) return 0;
  let distance = Infinity;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    distance = Math.min(distance, distanceToSegment(point, polygon[previous], polygon[index]));
  }
  return distance;
}

/**
 * The lit region of a point light: the ground disk around (x, y) of the given radius, edge inclusive.
 * @param {Point2} point
 * @param {Pick<PointLight, 'x' | 'y' | 'radius'>} light
 * @returns {boolean}
 */
export function isPointInLightReach(point, light) {
  return Math.hypot(point.x - light.x, point.y - light.y) <= light.radius + EPSILON;
}

/**
 * Ground shadow of one convex volume lit by a point light at (light.x, light.y, light.h).
 *
 * The result is exact inside the reach disk only. Volume parts too high to shade any reached point are
 * truncated at zCap = h · (1 − dMin / (radius + margin)), where dMin is the horizontal distance from the lamp
 * to the hull of the whole volume, so occluders taller than the lamp yield a finite wedge that ends past the
 * reach edge; outside the disk the polygon can be smaller than the true shadow, so always test reach first.
 * Returns [] for an invalid light, a volume entirely at or above the lamp height (it never shades the
 * ground), a volume beyond the reach disk, and a volume straddling the lamp height whose horizontal hull
 * contains the lamp (the lamp is inside a solid: an invalid stage, answered without NaN).
 * @param {Point3[]} vertices
 * @param {PointLight} light
 * @returns {Point2[]} Convex polygon with at least three vertices, or [].
 */
export function projectPointLightVertices(vertices, light) {
  const { x: lightX, y: lightY, h: height, radius } = light;
  if (![lightX, lightY, height, radius].every(Number.isFinite) || height <= EPSILON || radius <= 0) return [];
  if (vertices.length === 0) return [];
  const isBelow = (/** @type {Point3} */ vertex) => vertex.z < height - EPSILON;
  if (!vertices.some(isBelow)) return [];
  const anyAbove = !vertices.every(isBelow);
  const lamp = { x: lightX, y: lightY };
  const minDistance = distanceToConvexPolygon(lamp, convexHull(vertices));
  if (minDistance > radius + EPSILON) return [];

  let source = vertices;
  if (minDistance <= EPSILON) {
    if (anyAbove) return [];
  } else {
    const zCap = height * (1 - minDistance / (radius + REACH_MARGIN));
    if (zCap <= 0) return [];
    if (vertices.some((vertex) => vertex.z >= zCap)) source = sliceVerticesBelow(vertices, zCap);
  }

  const polygon = hullOfOwnedPoints(
    source.map((vertex) => {
      if (vertex.z === 0) return { x: vertex.x, y: vertex.y };
      const scale = height / (height - vertex.z);
      return { x: lightX + (vertex.x - lightX) * scale, y: lightY + (vertex.y - lightY) * scale };
    }),
  );
  if (polygon.length < 3) return [];
  return polygon.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)) ? polygon : [];
}

/**
 * Ground shadows every part casts from one point light, clipped to the bounds, in input order. Parts use
 * their explicit vertices, or the prism of their rectangular footprint from z0 to z1 (invalid prisms are
 * skipped). Parts whose structureId equals excludeStructureId are skipped, so a lamp never shades itself
 * with its own post. Polygons are not clipped to the reach disk; test reach with isPointInLightReach.
 * @param {readonly OccluderPart[]} parts
 * @param {PointLight} light
 * @param {Bounds} bounds
 * @param {{ excludeStructureId?: string | null }} [options]
 * @returns {ShadowPolygon[]}
 */
export function projectPointLightShadows(parts, light, bounds, options = {}) {
  const exclude = options.excludeStructureId ?? null;
  /** @type {ShadowPolygon[]} */
  const shadows = [];
  for (const part of parts) {
    if (exclude !== null && part.structureId === exclude) continue;
    /** @type {Point3[]} */
    let vertices;
    if (part.vertices) vertices = part.vertices;
    else if (part.w > 0 && part.d > 0 && part.z0 >= 0 && part.z1 >= part.z0)
      vertices = prismVertices(partFootprint(part), part.z0, part.z1);
    else continue;
    const polygon = clipPolygonToBounds(projectPointLightVertices(vertices, light), bounds);
    if (polygon.length >= 3) shadows.push({ structureId: part.structureId, role: part.role, polygon });
  }
  return shadows;
}
