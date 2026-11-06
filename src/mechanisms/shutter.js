// @ts-check
// Shutter: a wooden panel that closes one opening of a window wall while closeFrom <= hour < closeTo, as a pure
// function of the unwrapped stage hour (never wrapped by 24, so advancing and rewinding flip it at the same hours).
// Closed, it adds one occluder prism filling the opening box from sill to lintel, which restores the solid wall's
// shadow for every light. It never adds colliders: the window wall's footprint already blocks the creature.
import { openingBox } from '../level/kit/window-wall.js';

/** @import { Level, MechanismMark, MechanismOutput, Part, PreparedShutterSpec, ShutterSpec, ShutterState, WindowWallStructure } from '../types.js' */

export const SHUTTER_TYPE = 'shutter';
export const SHUTTER_ROLE = 'shutter';

const KEYS = ['id', 'type', 'wallId', 'opening', 'closeFrom', 'closeTo'];
const MAX_HOUR = 48;

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {unknown} value @returns {value is Record<string, any>} */
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Pure. True while closeFrom <= hour < closeTo; plain comparisons, identical in both clock directions.
 * @param {{ closeFrom: number, closeTo: number }} spec @param {number} hour Unwrapped stage hour.
 */
export function isShutterClosed(spec, hour) {
  return spec.closeFrom <= hour && hour < spec.closeTo;
}

/**
 * Pure. Hour of the next state change in the forward direction: closeTo while closed, closeFrom while open before
 * it, null once open after closeTo. It changes only together with `closed`, so it adds no extra mechanismChanged.
 * @param {{ closeFrom: number, closeTo: number }} spec @param {number} hour
 * @returns {number | null}
 */
export function shutterNextChangeHour(spec, hour) {
  if (isShutterClosed(spec, hour)) return spec.closeTo;
  return hour < spec.closeFrom ? spec.closeFrom : null;
}

/**
 * Pure. Closed: one non-collidable occluder that fills the opening box. Open: no parts. Never any collider.
 * @param {PreparedShutterSpec} spec @param {number} hour
 * @returns {MechanismOutput & { state: ShutterState }}
 */
export function resolveShutter(spec, hour) {
  const closed = isShutterClosed(spec, hour);
  /** @type {Part[]} */
  const parts = closed
    ? [{ structureId: spec.id, role: SHUTTER_ROLE, ...spec.box, appearance: 'shutter', collidable: false }]
    : [];
  return { parts, colliders: [], state: { closed, nextChangeHour: shutterNextChangeHour(spec, hour) } };
}

/**
 * Attaches the full-thickness box of the referenced opening. Returns a new spec; the spec and the wall are untouched.
 * Throws when the wall is missing or not a window wall (only possible for a level that skipped validation).
 * @param {ShutterSpec} spec @param {Level} level
 * @returns {PreparedShutterSpec}
 */
export function prepareShutter(spec, level) {
  const wall = (level.structures ?? []).find((structure) => structure.id === spec.wallId);
  if (!wall || wall.type !== 'window-wall') {
    throw new Error(`Shutter "${spec.id}" needs the window-wall "${spec.wallId}"`);
  }
  return { ...spec, box: openingBox(/** @type {WindowWallStructure} */ (wall), spec.opening) };
}

/** @param {{ closeFrom: number, closeTo: number }} spec @returns {MechanismMark[]} Closing, then opening; unfiltered. */
export function shutterMarks(spec) {
  return [
    { hour: spec.closeFrom, kind: 'close' },
    { hour: spec.closeTo, kind: 'open' },
  ];
}

/**
 * Field rules, the wall and opening references, one shutter per opening, and a schedule that changes inside the
 * stage window.
 * @param {Record<string, any>} spec
 * @param {any} level Raw level data.
 * @returns {string[]}
 */
export function validateShutter(spec, level) {
  const messages = [];
  for (const key of Object.keys(spec)) if (!KEYS.includes(key)) messages.push(`unknown key "${key}"`);

  const { wallId, opening } = spec;
  const structures = Array.isArray(level?.structures) ? level.structures : [];
  if (typeof wallId !== 'string' || wallId === '') {
    messages.push('wallId must be the id of a window-wall');
  } else {
    const wall = structures.find((/** @type {any} */ s) => isPlainObject(s) && s.id === wallId);
    if (!wall) messages.push(`unknown wall "${wallId}"`);
    else if (wall.type !== 'window-wall') messages.push(`structure "${wallId}" is not a window-wall`);
    else {
      const count = Array.isArray(wall.openings) ? wall.openings.length : 0;
      if (!Number.isInteger(opening) || opening < 0 || opening >= count) {
        messages.push(`opening ${JSON.stringify(opening)} does not exist on wall "${wallId}"`);
      } else {
        const mechanisms = Array.isArray(level?.mechanisms) ? level.mechanisms : [];
        const earlier = mechanisms
          .slice(0, mechanisms.indexOf(spec))
          .find(
            (/** @type {any} */ other) =>
              isPlainObject(other) &&
              other.type === SHUTTER_TYPE &&
              other.wallId === wallId &&
              other.opening === opening,
          );
        if (earlier) messages.push(`opening ${opening} of wall "${wallId}" already has shutter "${earlier.id}"`);
      }
    }
  }

  const { closeFrom, closeTo } = spec;
  for (const [key, value] of [
    ['closeFrom', closeFrom],
    ['closeTo', closeTo],
  ]) {
    if (!isFiniteNumber(value) || value < 0 || value > MAX_HOUR) {
      messages.push(`${key} must be a finite hour in [0, ${MAX_HOUR}] (got ${JSON.stringify(value)})`);
    }
  }
  if (!isFiniteNumber(closeFrom) || !isFiniteNumber(closeTo)) return messages;
  if (closeFrom >= closeTo) {
    messages.push('closeFrom must be lower than closeTo');
    return messages;
  }
  const time = level?.time;
  if (isPlainObject(time) && isFiniteNumber(time.min) && isFiniteNumber(time.max) && time.min < time.max) {
    // A shutter whose state never changes inside the window is an authoring error.
    if (closeTo <= time.min || closeFrom > time.max) messages.push('shutter never closes inside the stage window');
    else if (closeFrom <= time.min && closeTo > time.max) messages.push('shutter never opens inside the stage window');
  }
  return messages;
}

export default {
  type: SHUTTER_TYPE,
  validate: (/** @type {Record<string, any>} */ spec, /** @type {any} */ level) => validateShutter(spec, level),
  prepare: prepareShutter,
  evaluate: resolveShutter,
  marks: shutterMarks,
};
