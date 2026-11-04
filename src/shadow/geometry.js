// @ts-check
import { SHADOW_GEOMETRY } from '../config.js';

/** @import { Bounds, Point2, Point3 } from '../types.js' */

const EPSILON = SHADOW_GEOMETRY.epsilon;
/** @type {(a: Point2, b: Point2, c: Point2) => number} */
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/**
 * @param {Point2[]} points
 * @returns {Point2[]}
 */
export function convexHull(points) {
  const sorted = points.map(({ x, y }) => ({ x, y })).sort((a, b) => a.x - b.x || a.y - b.y);
  const unique = sorted.filter(
    (point, index) => index === 0 || point.x !== sorted[index - 1].x || point.y !== sorted[index - 1].y,
  );
  if (unique.length <= 2) return unique;

  /** @type {(vertices: Point2[]) => Point2[]} */
  const half = (vertices) => {
    /** @type {Point2[]} */
    const hull = [];
    for (const point of vertices) {
      while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) hull.pop();
      hull.push(point);
    }
    hull.pop();
    return hull;
  };
  return [...half(unique), ...half([...unique].reverse())];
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
  const polygon = convexHull(projected);
  return polygon.length >= 3 ? polygon : [];
}

/**
 * @param {Point3[]} vertices
 * @param {Point3} direction
 * @returns {Point2[]}
 */
export function projectDirectionalVertices(vertices, direction) {
  if (direction.z <= EPSILON) return [];
  const polygon = convexHull(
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
