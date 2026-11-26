// @ts-check
// Windmill: an optional static body, a floating hub, and N sails that turn in a vertical plane around a horizontal
// axis. Every angle is a pure function of the unwrapped stage hour. Each sail is a convex slab of real vertices that
// casts an analytical shadow from every active light and never collides. A grounded body (a tower) collides; a raised
// body (z0 > 0, a post mill's buck) floats on a square post under its center, and only that post collides.
import { ROTOR, WINDMILL } from '../config.js';
import { rotorAngleDegrees, vertexBounds } from './lib/rotor.js';

/** @import { Collider, MechanismOutput, Part, Point3, WindmillDef, WindmillState } from '../types.js' */

export const WINDMILL_TYPE = 'windmill';
export const WINDMILL_BODY_ROLE = 'windmill-body';
export const WINDMILL_POST_ROLE = 'windmill-post';
export const WINDMILL_HUB_ROLE = 'windmill-hub';
export const WINDMILL_BLADE_ROLE = 'windmill-blade';

const KEYS = ['id', 'type', 'hub', 'axisDegrees', 'body', 'blades', 'phase0', 'rate'];
const HUB_KEYS = ['x', 'y', 'z'];
const BODY_KEYS = ['x', 'y', 'w', 'd', 'h', 'z0', 'post'];
const BLADE_KEYS = ['count', 'innerRadius', 'length', 'width', 'thickness'];

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {unknown} value @returns {value is Record<string, any>} */
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const DEG = Math.PI / 180;

/**
 * Pure. Orthonormal frame of the rotor: `axis` along the hub axis (horizontal, at axisDegrees from +x toward +y),
 * `across` the horizontal direction of the sail plane where 0° points, and up (+z) where 90° points.
 * @param {WindmillDef} def
 */
function rotorFrame(def) {
  const alpha = def.axisDegrees * DEG;
  const cos = Math.cos(alpha);
  const sin = Math.sin(alpha);
  return { axis: { x: cos, y: sin }, across: { x: sin, y: -cos } };
}

/**
 * Pure. Angle of every sail in degrees, each normalized to [0, 360): sail i starts i·360/count after sail 0.
 * @param {WindmillDef} def @param {number} hour
 */
export function windmillBladeAnglesDegrees(def, hour) {
  const { count } = def.blades;
  return Array.from({ length: count }, (_, index) =>
    rotorAngleDegrees(def.phase0 + (index * 360) / count, def.rate, hour),
  );
}

/**
 * Pure. The eight vertices of one sail slab at an angle (degrees, 0° = `across`, 90° = up), as
 * hub + r·radial + s·tangent + a·axis for r ∈ {innerRadius, innerRadius + length}, s ∈ {−width/2, +width/2} and
 * a ∈ {−thickness/2, +thickness/2}, with r the outer loop, then s, then a; vertex index = 4·r + 2·s + a.
 * @param {WindmillDef} def @param {number} bladeIndex Unused by the geometry; kept so callers name the sail.
 * @param {number} angleDegrees
 * @returns {Point3[]}
 */
export function windmillBladeVertices(def, bladeIndex, angleDegrees) {
  const { axis, across } = rotorFrame(def);
  const theta = angleDegrees * DEG;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  // radial = across·cos + up·sin; tangent = −across·sin + up·cos.
  const radial = { x: across.x * cos, y: across.y * cos, z: sin };
  const tangent = { x: -across.x * sin, y: -across.y * sin, z: cos };
  const { innerRadius, length, width, thickness } = def.blades;
  const { x: hx, y: hy, z: hz } = def.hub;
  /** @type {Point3[]} */
  const vertices = [];
  for (const r of [innerRadius, innerRadius + length]) {
    for (const s of [-width / 2, width / 2]) {
      for (const a of [-thickness / 2, thickness / 2]) {
        vertices.push({
          x: hx + r * radial.x + s * tangent.x + a * axis.x,
          y: hy + r * radial.y + s * tangent.y + a * axis.y,
          z: hz + r * radial.z + s * tangent.z,
        });
      }
    }
  }
  return vertices;
}

/**
 * Pure. The eight vertices of the hub box: hubDepth along the axis and 2·hubRadius across and up, in the same
 * index layout as a sail (4·across + 2·up + axis).
 * @param {WindmillDef} def
 * @returns {Point3[]}
 */
export function windmillHubVertices(def) {
  const { axis, across } = rotorFrame(def);
  const { hubRadius, hubDepth } = WINDMILL;
  const { x: hx, y: hy, z: hz } = def.hub;
  /** @type {Point3[]} */
  const vertices = [];
  for (const u of [-hubRadius, hubRadius]) {
    for (const z of [-hubRadius, hubRadius]) {
      for (const a of [-hubDepth / 2, hubDepth / 2]) {
        vertices.push({ x: hx + u * across.x + a * axis.x, y: hy + u * across.y + a * axis.y, z: hz + z });
      }
    }
  }
  return vertices;
}

/**
 * Pure. Distance from the hub center to the farthest sail corner in the sail plane.
 * @param {Pick<WindmillDef, 'blades'>} def
 */
export function windmillReach(def) {
  return Math.hypot(def.blades.innerRadius + def.blades.length, def.blades.width / 2);
}

/**
 * Pure. The lowest height any sail corner can reach at any angle.
 * @param {Pick<WindmillDef, 'blades' | 'hub'>} def
 */
export function windmillLowestBladeZ(def) {
  return def.hub.z - windmillReach(def);
}

/**
 * Pure. The lowest hub height that keeps every rotor point (sails and hub box) at or above ROTOR.minClearance.
 * @param {Pick<WindmillDef, 'blades'>} def
 */
export function windmillMinimumHubZ(def) {
  return ROTOR.minClearance + Math.max(windmillReach(def), WINDMILL.hubRadius);
}

/**
 * @param {WindmillDef} def @param {string} role @param {Point3[]} vertices @param {number} [index]
 * @returns {Part}
 */
function slabPart(def, role, vertices, index) {
  return {
    structureId: def.id,
    role,
    ...(index === undefined ? {} : { index }),
    ...vertexBounds(vertices),
    vertices,
    appearance: role,
    collidable: false,
  };
}

/**
 * Pure. Every part at an hour, in a fixed order (post, body, hub, then sails by index), and the body's collider: the
 * body's footprint when it stands on the ground, or the post's when it is raised. The post, body, and hub never
 * depend on the hour; no sail ever becomes a collider.
 * @param {WindmillDef} def @param {number} hour
 * @returns {MechanismOutput & { state: WindmillState }}
 */
export function resolveWindmill(def, hour) {
  /** @type {Part[]} */
  const parts = [];
  /** @type {Collider[]} */
  const colliders = [];
  if (def.body) {
    const { x, y, w, d, h, z0 = 0, post } = def.body;
    const raised = z0 > 0 && post !== undefined;
    if (raised) {
      parts.push({
        structureId: def.id,
        role: WINDMILL_POST_ROLE,
        appearance: WINDMILL_POST_ROLE,
        x,
        y,
        w: post,
        d: post,
        z0: 0,
        z1: z0,
        collidable: true,
      });
    }
    parts.push({
      structureId: def.id,
      role: WINDMILL_BODY_ROLE,
      appearance: WINDMILL_BODY_ROLE,
      x,
      y,
      w,
      d,
      z0: raised ? z0 : 0,
      z1: h,
      collidable: !raised,
    });
    colliders.push(raised ? { x, y, w: post, d: post } : { x, y, w, d });
  }
  parts.push(slabPart(def, WINDMILL_HUB_ROLE, windmillHubVertices(def)));
  const angles = windmillBladeAnglesDegrees(def, hour);
  angles.forEach((angle, index) => {
    parts.push(slabPart(def, WINDMILL_BLADE_ROLE, windmillBladeVertices(def, index, angle), index));
  });
  return {
    parts,
    colliders,
    state: { type: WINDMILL_TYPE, hour, angleDegrees: angles[0], nextChangeHour: null },
  };
}

/**
 * Collects every `collidable` key at any level of the definition.
 * @param {unknown} value @param {string} path
 * @returns {string[]}
 */
function collidablePaths(value, path) {
  if (Array.isArray(value)) return value.flatMap((item, index) => collidablePaths(item, `${path}[${index}]`));
  if (!isPlainObject(value)) return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = path ? `${path}.${key}` : key;
    return [...(key === 'collidable' ? [childPath] : []), ...collidablePaths(child, childPath)];
  });
}

/**
 * @param {Record<string, any>} object @param {readonly string[]} keys @param {string} prefix
 * @param {string[]} messages
 */
function rejectUnknownKeys(object, keys, prefix, messages) {
  for (const key of Object.keys(object)) {
    if (key !== 'collidable' && !keys.includes(key)) messages.push(`unknown key "${prefix}${key}"`);
  }
}

/**
 * Type-specific checks: field shapes, positive sizes, the sail count, the rotor clearance above the ground, the
 * strobe rate limit, and that no part claims to collide. Messages are en-US without a path prefix.
 * @param {Record<string, any>} def
 * @returns {string[]}
 */
export function validateWindmill(def) {
  /** @type {string[]} */
  const messages = [];
  rejectUnknownKeys(def, KEYS, '', messages);
  for (const path of collidablePaths(def, '')) {
    messages.push(`${path} is not allowed: rotor parts never collide (only the body does)`);
  }

  const { hub, body, blades } = def;
  const hubValid = isPlainObject(hub) && HUB_KEYS.every((key) => isFiniteNumber(hub[key]));
  if (!hubValid) messages.push('hub must be { x, y, z } with finite numbers');
  if (isPlainObject(hub)) rejectUnknownKeys(hub, HUB_KEYS, 'hub.', messages);
  if (hubValid && !(hub.z > 0)) messages.push(`hub.z must be greater than 0 (got ${hub.z})`);
  if (!isFiniteNumber(def.axisDegrees)) messages.push('axisDegrees must be a finite number');
  if (!isFiniteNumber(def.phase0)) messages.push('phase0 must be a finite number');

  if (!isFiniteNumber(def.rate)) {
    messages.push('rate must be a finite number');
  } else if (Math.abs(def.rate) > ROTOR.maxRateDegreesPerHour) {
    messages.push(`rate must satisfy |rate| <= ${ROTOR.maxRateDegreesPerHour} degrees per hour (got ${def.rate})`);
  }

  if (body !== undefined) {
    if (!isPlainObject(body)) {
      messages.push('body must be { x, y, w, d, h } when present');
    } else {
      rejectUnknownKeys(body, BODY_KEYS, 'body.', messages);
      for (const key of ['x', 'y']) {
        if (!isFiniteNumber(body[key])) messages.push(`body.${key} must be a finite number`);
      }
      for (const key of ['w', 'd', 'h']) {
        if (!(isFiniteNumber(body[key]) && body[key] > 0)) {
          messages.push(`body.${key} must be a finite number greater than 0`);
        }
      }
      if (body.z0 !== undefined || body.post !== undefined) {
        // A raised body (a post mill's buck) needs both its bottom height and the square post that carries it.
        if (!(isFiniteNumber(body.z0) && body.z0 > 0 && (!isFiniteNumber(body.h) || body.z0 < body.h))) {
          messages.push('body.z0 must be a finite number greater than 0 and below body.h');
        }
        const side = Math.min(isFiniteNumber(body.w) ? body.w : 0, isFiniteNumber(body.d) ? body.d : 0);
        if (!(isFiniteNumber(body.post) && body.post > 0 && body.post <= side)) {
          messages.push('body.post must be a finite number greater than 0 and no wider than the body');
        }
      }
    }
  }

  let bladesValid = false;
  if (!isPlainObject(blades)) {
    messages.push('blades must be { count, innerRadius, length, width, thickness }');
  } else {
    rejectUnknownKeys(blades, BLADE_KEYS, 'blades.', messages);
    const { count, innerRadius } = blades;
    const countValid = Number.isInteger(count) && count >= 1 && count <= WINDMILL.maxBlades;
    if (!countValid) messages.push(`blades.count must be an integer from 1 to ${WINDMILL.maxBlades}`);
    const innerValid = isFiniteNumber(innerRadius) && innerRadius >= 0;
    if (!innerValid) messages.push('blades.innerRadius must be a finite number >= 0');
    let sizesValid = true;
    for (const key of ['length', 'width', 'thickness']) {
      if (!(isFiniteNumber(blades[key]) && blades[key] > 0)) {
        messages.push(`blades.${key} must be a finite number greater than 0`);
        sizesValid = false;
      }
    }
    bladesValid = countValid && innerValid && sizesValid;
  }

  if (hubValid && bladesValid) {
    const required = windmillMinimumHubZ(/** @type {WindmillDef} */ (def));
    if (hub.z < required) {
      messages.push(
        `hub.z must be >= ${round(required)} (got ${hub.z}) so the rotor clears the ground by ${ROTOR.minClearance}`,
      );
    }
  }
  return messages;
}

/** @param {number} value */
const round = (value) => Math.ceil(value * 1000) / 1000;

export default {
  type: WINDMILL_TYPE,
  validate: (/** @type {Record<string, any>} */ def) => validateWindmill(def),
  evaluate: resolveWindmill,
};
