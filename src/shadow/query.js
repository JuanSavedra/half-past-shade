// @ts-check
import {
  clipPolygonToBounds,
  isPointInLightReach,
  partFootprint,
  pointInPolygon,
  projectDirectionalShadow,
  projectDirectionalVertices,
  projectPointLightShadows,
} from './geometry.js';

/** @import { Bounds, Light, LightField, LightFieldBuilder, LightReach, LitRegion, Lighting, OccluderPart, Point2, Point3, PointLight, ShadowField, ShadowPolygon, SunState } from '../types.js' */

/** Shared empty part list; passing it means "no dynamic parts" without breaking the update cache. */
export const NO_PARTS = Object.freeze(/** @type {never[]} */ ([]));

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
  const occluders = parts.map((part) => ({ part, footprint: partFootprint(part) }));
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
          const polygon = projectPart(part, partFootprint(part), sun.direction, bounds);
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

/**
 * Shadows of every occluder from one light, clipped to the bounds. Directional lights (sun, moon) use their
 * direction; point lights (lamp) project from their position within their reach disk and skip the parts whose
 * structureId is the light id (a lamp's own post). Any other kind, or a light missing the data its kind needs,
 * throws instead of silently shading.
 * @param {ReadonlyArray<{ part: OccluderPart, footprint: Point2[] }>} occluders
 * @param {Light} light @param {Bounds} bounds @param {boolean} dynamic
 * @returns {ShadowPolygon[]}
 */
function projectForLight(occluders, light, bounds, dynamic) {
  if (light.kind === 'sun' || light.kind === 'moon') {
    if (light.direction) return projectOccluders(occluders, light.direction, bounds, dynamic);
  } else if (light.kind === 'lamp') {
    const shadows = projectPointLightShadows(
      occluders.map(({ part }) => part),
      pointLightOf(light),
      bounds,
      { excludeStructureId: light.id },
    );
    return dynamic ? shadows.map((shadow) => ({ ...shadow, dynamic: true })) : shadows;
  }
  throw new Error(`Unsupported light kind: ${light.kind}`);
}

/** @param {Light} light @returns {PointLight} */
function pointLightOf(light) {
  if (!light.position || !light.reach) throw new Error(`Point light ${light.id} needs a position and a reach`);
  return { x: light.position.x, y: light.position.y, h: light.position.z, radius: light.reach.radius };
}

/**
 * Multi-light exposure field: per active light, the union of the shadows every occluder (static parts plus
 * the hour's mechanism parts) casts from it. Directional static shadows are projected once per lighting object;
 * a point light's static shadows do not depend on the hour, so they are projected once per lamp id and position
 * and reused across hours and toggles. A lamp never shades itself with its own post (structureId = lamp id).
 * Directional lights (sun, moon) and point lights (lamp) are supported; any other kind throws instead of
 * silently shading.
 * @param {OccluderPart[]} parts
 * @param {Bounds} bounds
 * @returns {LightFieldBuilder}
 */
export function createLightField(parts, bounds) {
  const occluders = parts.map((part) => ({ part, footprint: partFootprint(part) }));
  /** @type {Lighting | undefined} */
  let previousLighting;
  /** @type {readonly OccluderPart[] | undefined} */
  let previousExtra;
  /** @type {ShadowPolygon[][]} */
  let staticShadows = [];
  /** @type {LightField} */
  let field = { hour: 0, lights: [], directionalShadows: [] };
  /** @type {Map<string, { key: string, shadows: ShadowPolygon[] }>} */
  const pointStatic = new Map();

  /** @param {Light} light @returns {ShadowPolygon[]} */
  function staticShadowsOf(light) {
    if (light.kind !== 'lamp') return projectForLight(occluders, light, bounds, false);
    const { x, y, z } = light.position ?? { x: NaN, y: NaN, z: NaN };
    const key = `${x}:${y}:${z}:${light.reach?.radius}`;
    const cached = pointStatic.get(light.id);
    if (cached && cached.key === key) return cached.shadows;
    const shadows = projectForLight(occluders, light, bounds, false);
    pointStatic.set(light.id, { key, shadows });
    return shadows;
  }

  return {
    update(lighting, extraParts = NO_PARTS) {
      if (lighting === previousLighting && extraParts === previousExtra) return field;
      if (lighting !== previousLighting) {
        staticShadows = lighting.lights.map(staticShadowsOf);
      }
      const extra = extraParts.length ? extraParts.map((part) => ({ part, footprint: partFootprint(part) })) : [];
      /** @type {LitRegion[]} */
      const lights = lighting.lights.map((light, index) => {
        const dynamic = extra.length ? projectForLight(extra, light, bounds, true) : [];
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
const reaches = (reach, point) => reach === null || isPointInLightReach(point, reach);

/**
 * The single definition of "lit": the light reaches the point (sun and moon reach everywhere; a lamp's reach
 * disk edge counts as reached) and none of that light's shadows contains it (shadow edges and vertices count
 * as inside, so as shaded).
 * @param {Point2} point
 * @param {Pick<LitRegion, 'reach' | 'shadows'>} light
 * @returns {boolean}
 */
export function isPointLitBy(point, light) {
  return reaches(light.reach, point) && !light.shadows.some(({ polygon }) => pointInPolygon(point, polygon));
}

/**
 * Safety rule: union of shadows within a light, intersection across lights. A point is safe when no active
 * light lights it (isPointLitBy); with no active light every point is safe.
 * @param {Point2} point
 * @param {Pick<LightField, 'lights'>} field
 * @returns {boolean}
 */
export function isPointSafe(point, field) {
  return !field.lights.some((light) => isPointLitBy(point, light));
}
