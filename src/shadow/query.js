// @ts-check
import {
  clipPolygonToBounds,
  pointInPolygon,
  projectDirectionalShadow,
  projectDirectionalVertices,
} from './geometry.js';

/** @import { Bounds, OccluderPart, Point2, ShadowField, ShadowPolygon, SunState } from '../types.js' */

/** Shared empty part list; passing it means "no dynamic parts" without breaking the update cache. */
export const NO_PARTS = Object.freeze(/** @type {never[]} */ ([]));

/** @param {OccluderPart} part @returns {Point2[]} */
function footprintOf(part) {
  return [
    { x: part.x - part.w / 2, y: part.y - part.d / 2 },
    { x: part.x + part.w / 2, y: part.y - part.d / 2 },
    { x: part.x + part.w / 2, y: part.y + part.d / 2 },
    { x: part.x - part.w / 2, y: part.y + part.d / 2 },
  ];
}

/**
 * @param {OccluderPart} part @param {Point2[]} footprint @param {SunState} sun @param {Bounds} bounds
 * @returns {Point2[] | null} Clipped ground shadow, or null when it has no area inside bounds.
 */
function projectPart(part, footprint, sun, bounds) {
  const projected = part.vertices
    ? projectDirectionalVertices(part.vertices, sun.direction)
    : projectDirectionalShadow(footprint, part.z0, part.z1, sun.direction);
  const polygon = clipPolygonToBounds(projected, bounds);
  return polygon.length >= 3 ? polygon : null;
}

/**
 * Analytical shadow field over static parts (projected once per sun) and optional dynamic mechanism parts.
 * @param {OccluderPart[]} parts
 * @param {Bounds} bounds
 * @returns {ShadowField}
 */
export function createShadowField(parts, bounds) {
  const occluders = parts.map((part) => ({ part, footprint: footprintOf(part) }));
  /** @type {SunState | undefined} */
  let previousSun;
  /** @type {readonly OccluderPart[] | undefined} */
  let previousDynamic;
  /** @type {ShadowPolygon[]} */
  let staticShadows = [];
  /** @type {ShadowPolygon[]} */
  let shadows = [];

  return {
    update(sun, dynamicParts = NO_PARTS) {
      if (sun === previousSun && dynamicParts === previousDynamic) return shadows;
      if (sun !== previousSun) {
        staticShadows = [];
        if (sun.isDaytime) {
          for (const { part, footprint } of occluders) {
            const polygon = projectPart(part, footprint, sun, bounds);
            if (polygon) staticShadows.push({ structureId: part.structureId, role: part.role, polygon });
          }
        }
      }
      /** @type {ShadowPolygon[]} */
      const dynamicShadows = [];
      if (sun.isDaytime) {
        for (const part of dynamicParts) {
          const polygon = projectPart(part, footprintOf(part), sun, bounds);
          if (polygon) dynamicShadows.push({ structureId: part.structureId, role: part.role, polygon, dynamic: true });
        }
      }
      previousSun = sun;
      previousDynamic = dynamicParts;
      shadows = dynamicShadows.length ? [...staticShadows, ...dynamicShadows] : staticShadows;
      return shadows;
    },
  };
}

/**
 * @param {Point2} point
 * @param {ShadowPolygon[]} shadows
 * @returns {boolean}
 */
export function isPointInShadow(point, shadows) {
  return shadows.some(({ polygon }) => pointInPolygon(point, polygon));
}
