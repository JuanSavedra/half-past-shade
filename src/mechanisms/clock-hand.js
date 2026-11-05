// @ts-check
// Clock hand: the giant horizontal hour hand of a clock tower. A long, thin, floating convex slab anchored at its
// pivot, whose angle is a pure function of the unwrapped stage hour. It only occludes: it never collides, is never
// cover, and keeps no state. Its ground shadow is a detached blade that turns with both the hand and the sun.
import { CLOCK_HAND } from '../config.js';

/** @import { ClockHandDef, ClockHandState, MechanismOutput, Part, Point3 } from '../types.js' */

export const CLOCK_HAND_TYPE = 'clock-hand';
export const CLOCK_HAND_ROLE = 'clock-hand';

const KEYS = [
  'id',
  'type',
  'pivot',
  'z0',
  'z1',
  'length',
  'width',
  'angleAtMidnightDegrees',
  'degreesPerHour',
  'towerId',
  'cosmeticMinuteHand',
];

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {unknown} value @returns {value is Record<string, any>} */
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Pure. Angle of the hand at an unwrapped stage hour (0–48), normalized to [0, 360). 0° = east (+x), 90° = south (+y).
 * The hour is never wrapped: with the default 30°/h, 24 h is a whole number of turns, so hours above 24 continue
 * without a discontinuity.
 * @param {ClockHandDef} def @param {number} hour
 */
export function clockHandAngleDegrees(def, hour) {
  const rate = def.degreesPerHour ?? CLOCK_HAND.defaultDegreesPerHour;
  const raw = def.angleAtMidnightDegrees + rate * hour;
  // The outer modulo folds a tiny negative remainder, which rounds up to 360 when shifted, back to 0.
  return ((raw % 360) + 360) % 360;
}

/**
 * Pure. The eight slab vertices: 0–3 at z0 and 4–7 at z1, in the same ring order (root −n, tip −n, tip +n, root +n),
 * where u points from the pivot to the tip and n is its perpendicular. The pivot sits on the root edge, centered.
 * @param {ClockHandDef} def @param {number} hour
 * @returns {Point3[]}
 */
export function clockHandVertices(def, hour) {
  const theta = (clockHandAngleDegrees(def, hour) * Math.PI) / 180;
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const nx = -uy;
  const ny = ux;
  const half = def.width / 2;
  const { x: px, y: py } = def.pivot;
  const tipX = px + def.length * ux;
  const tipY = py + def.length * uy;
  const ring = [
    { x: px - half * nx, y: py - half * ny },
    { x: tipX - half * nx, y: tipY - half * ny },
    { x: tipX + half * nx, y: tipY + half * ny },
    { x: px + half * nx, y: py + half * ny },
  ];
  return [...ring.map((point) => ({ ...point, z: def.z0 })), ...ring.map((point) => ({ ...point, z: def.z1 }))];
}

/**
 * Pure. One non-collidable occluder part and no colliders; the state carries the hour and angle and has no discrete
 * next change.
 * @param {ClockHandDef} def @param {number} hour
 * @returns {MechanismOutput & { state: ClockHandState }}
 */
export function resolveClockHand(def, hour) {
  const angleDegrees = clockHandAngleDegrees(def, hour);
  const vertices = clockHandVertices(def, hour);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { x, y } of vertices) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  /** @type {Part} */
  const part = {
    structureId: def.id,
    role: CLOCK_HAND_ROLE,
    appearance: 'clock-hand',
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    w: maxX - minX,
    d: maxY - minY,
    z0: def.z0,
    z1: def.z1,
    vertices,
    collidable: false,
  };
  return {
    parts: [part],
    colliders: [],
    state: { type: CLOCK_HAND_TYPE, hour, angleDegrees, nextChangeHour: null },
  };
}

/**
 * Field rules plus the tower link: a referenced structure must be a tower centered on the pivot, and the slab must
 * float above its spire apex.
 * @param {Record<string, any>} def
 * @param {any} level Raw level data.
 * @returns {string[]}
 */
export function validateClockHand(def, level) {
  const messages = [];
  for (const key of Object.keys(def)) if (!KEYS.includes(key)) messages.push(`unknown key "${key}"`);
  const { pivot, z0, z1, length, width } = def;
  const pivotValid = isPlainObject(pivot) && isFiniteNumber(pivot.x) && isFiniteNumber(pivot.y);
  if (!pivotValid) messages.push('pivot must be { x, y } with finite numbers');
  if (isPlainObject(pivot)) {
    for (const key of Object.keys(pivot)) if (key !== 'x' && key !== 'y') messages.push(`unknown pivot key "${key}"`);
  }
  if (!(isFiniteNumber(z0) && z0 > 0)) messages.push('z0 must be a finite number greater than 0 (the hand must float)');
  if (!(isFiniteNumber(z1) && isFiniteNumber(z0) && z1 > z0))
    messages.push('z1 must be a finite number greater than z0');
  if (!(isFiniteNumber(length) && length > 0)) messages.push('length must be a finite number greater than 0');
  if (!(isFiniteNumber(width) && width > 0)) messages.push('width must be a finite number greater than 0');
  if (!isFiniteNumber(def.angleAtMidnightDegrees)) messages.push('angleAtMidnightDegrees must be a finite number');
  const rate = def.degreesPerHour;
  if (rate !== undefined && !(isFiniteNumber(rate) && rate !== 0 && Math.abs(rate) <= CLOCK_HAND.maxDegreesPerHour)) {
    messages.push(
      `degreesPerHour must be a nonzero finite number with |degreesPerHour| <= ${CLOCK_HAND.maxDegreesPerHour}`,
    );
  }
  if (def.cosmeticMinuteHand !== undefined && typeof def.cosmeticMinuteHand !== 'boolean') {
    messages.push('cosmeticMinuteHand must be a boolean');
  }
  if (def.towerId !== undefined) {
    const structures = Array.isArray(level?.structures) ? level.structures : [];
    const tower = structures.find((/** @type {any} */ s) => isPlainObject(s) && s.id === def.towerId);
    if (typeof def.towerId !== 'string' || !tower) {
      messages.push(`towerId ${JSON.stringify(def.towerId)} does not name a structure`);
    } else if (tower.type !== 'tower') {
      messages.push(`towerId "${def.towerId}" names a "${tower.type}" structure, not a tower`);
    } else {
      const tolerance = CLOCK_HAND.pivotTolerance;
      if (
        pivotValid &&
        isFiniteNumber(tower.x) &&
        isFiniteNumber(tower.y) &&
        (Math.abs(pivot.x - tower.x) > tolerance || Math.abs(pivot.y - tower.y) > tolerance)
      ) {
        messages.push(`pivot must sit on the center of tower "${def.towerId}"`);
      }
      const apex = tower.h + tower.roofHeight;
      if (isFiniteNumber(z0) && isFiniteNumber(apex) && !(z0 > apex)) {
        messages.push(`z0 must be above the spire apex of tower "${def.towerId}" (${apex})`);
      }
    }
  }
  return messages;
}

export default {
  type: CLOCK_HAND_TYPE,
  validate: (/** @type {Record<string, any>} */ def, /** @type {any} */ level) => validateClockHand(def, level),
  evaluate: resolveClockHand,
};
