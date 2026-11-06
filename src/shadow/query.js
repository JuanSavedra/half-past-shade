// @ts-check
import {
  clipPolygonToBounds,
  pointInPolygon,
  projectDirectionalShadow,
  projectDirectionalVertices,
} from './geometry.js';

/** @import { Bounds, LightField, LightFieldBuilder, LightReach, LitRegion, Lighting, OccluderPart, Point2, Point3, ShadowField, ShadowPolygon, SunState } from '../types.js' */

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
 * @param {OccluderPart} part @param {Point2[]} footprint @param {Point3} direction Unit vector toward the light.
 * @param {Bounds} bounds
 * @returns {Point2[] | null} Clipped ground shadow, or null when it has no area inside bounds.
 */
function projectPart(part, footprint, direction, bounds) {
  const projected = part.vertices
    ? projectDirectionalVertices(part.vertices, direction)
    : projectDirectionalShadow(footprint, part.z0, part.z1, direction);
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
            const polygon = projectPart(part, footprint, sun.direction, bounds);
            if (polygon) staticShadows.push({ structureId: part.structureId, role: part.role, polygon });
          }
        }
      }
      /** @type {ShadowPolygon[]} */
      const dynamicShadows = [];
      if (sun.isDaytime) {
        for (const part of dynamicParts) {
          const polygon = projectPart(part, footprintOf(part), sun.direction, bounds);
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

/**
 * Directional shadows of every occluder, clipped to the bounds.
 * @param {ReadonlyArray<{ part: OccluderPart, footprint: Point2[] }>} occluders
 * @param {Point3} direction @param {Bounds} bounds @param {boolean} dynamic
 * @returns {ShadowPolygon[]}
 */
function projectOccluders(occluders, direction, bounds, dynamic) {
  /** @type {ShadowPolygon[]} */
  const shadows = [];
  for (const { part, footprint } of occluders) {
    const polygon = projectPart(part, footprint, direction, bounds);
    if (!polygon) continue;
    shadows.push(
      dynamic
        ? { structureId: part.structureId, role: part.role, polygon, dynamic: true }
        : { structureId: part.structureId, role: part.role, polygon },
    );
  }
  return shadows;
}

/** @param {import('../types.js').Light} light @returns {Point3} */
function directionOf(light) {
  if ((light.kind === 'sun' || light.kind === 'moon') && light.direction) return light.direction;
  throw new Error(`Unsupported light kind: ${light.kind}`);
}

/**
 * Multi-light exposure field: per active light, the union of the shadows every occluder (static parts plus
 * the hour's mechanism parts) casts from it. Static shadows are projected once per lighting object.
 * Only directional lights (sun, moon) are supported; any other kind throws instead of silently shading.
 * @param {OccluderPart[]} parts
 * @param {Bounds} bounds
 * @returns {LightFieldBuilder}
 */
export function createLightField(parts, bounds) {
  const occluders = parts.map((part) => ({ part, footprint: footprintOf(part) }));
  /** @type {Lighting | undefined} */
  let previousLighting;
  /** @type {readonly OccluderPart[] | undefined} */
  let previousExtra;
  /** @type {ShadowPolygon[][]} */
  let staticShadows = [];
  /** @type {LightField} */
  let field = { hour: 0, lights: [], directionalShadows: [] };

  return {
    update(lighting, extraParts = NO_PARTS) {
      if (lighting === previousLighting && extraParts === previousExtra) return field;
      if (lighting !== previousLighting) {
        staticShadows = lighting.lights.map((light) => projectOccluders(occluders, directionOf(light), bounds, false));
      }
      const extra = extraParts.length ? extraParts.map((part) => ({ part, footprint: footprintOf(part) })) : [];
      /** @type {LitRegion[]} */
      const lights = lighting.lights.map((light, index) => {
        const dynamic = extra.length ? projectOccluders(extra, directionOf(light), bounds, true) : [];
        const shadows = dynamic.length ? [...staticShadows[index], ...dynamic] : staticShadows[index];
        return { id: light.id, kind: light.kind, reach: light.reach, shadows };
      });
      const directional = lights.filter((light) => light.kind === 'sun' || light.kind === 'moon');
      const directionalShadows =
        directional.length === 1 ? directional[0].shadows : directional.flatMap((light) => light.shadows);
      previousLighting = lighting;
      previousExtra = extraParts;
      field = { hour: lighting.hour, lights, directionalShadows };
      return field;
    },
  };
}

/** @param {LightReach | null} reach @param {Point2} point Edge counts as lit. */
const reaches = (reach, point) => reach === null || Math.hypot(point.x - reach.x, point.y - reach.y) <= reach.radius;

/**
 * Safety rule: union of shadows within a light, intersection across lights. A point is safe when every
 * active light that reaches it has a shadow containing it (edges and vertices count as inside); with no
 * active light every point is safe.
 * @param {Point2} point
 * @param {Pick<LightField, 'lights'>} field
 * @returns {boolean}
 */
export function isPointSafe(point, field) {
  return field.lights.every(
    (light) => !reaches(light.reach, point) || light.shadows.some(({ polygon }) => pointInPolygon(point, polygon)),
  );
}
