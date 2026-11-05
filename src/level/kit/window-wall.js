// @ts-check
import { SHADOW_GEOMETRY } from '../../config.js';
import { createPartSink } from '../parts.js';

/** @import { OpeningBox, PieceCheck, PieceResult, Structure, WindowOpening, WindowWallStructure } from '../../types.js' */

/**
 * Axis-aligned wall pierced by window openings, without merlons. Each opening crosses the whole thickness between
 * z = sill and z = lintel. The wall compiles into convex prisms: full-height piers between openings, a sill below
 * and a lintel above each opening. Piers, sills, lintels and the opening boxes partition the solid wall volume, and
 * the shadow of a convex prism is exactly the ground whose ray toward the light crosses it, so a point behind the wall
 * is lit only when its ray passes through an opening box without touching any other piece. The thickness cutoff for
 * oblique light falls out of the pier prisms (no cutoff angle is computed), and it works the same for every light.
 * Closing an opening with a prism that fills its box restores the solid wall shadow exactly.
 * Every part is an occluder only; one collider covers the whole wall footprint, so no opening is ever walkable.
 * Shutters reference openings by their index in the JSON array: reordering openings[] retargets them.
 */
export const keys = ['w', 'd', 'h', 'openings'];
/** No appearance key: piers and lintels are masonry and sills are trim. @type {string[]} */
export const appearances = [];

const OPENING_KEYS = ['offset', 'width', 'sill', 'lintel'];
const EPS = SHADOW_GEOMETRY.epsilon;

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Long axis of the wall: 'x' when w > d, otherwise 'y'. Openings are placed along it.
 * @param {{ w: number, d: number }} s
 * @returns {'x' | 'y'}
 */
export function wallAxis(s) {
  return s.w > s.d ? 'x' : 'y';
}

/** @param {{ w: number, d: number }} s Length along the long axis. */
const lengthOf = (s) => (wallAxis(s) === 'x' ? s.w : s.d);

/**
 * Full-thickness rectangle of the along-axis interval [a, b], where u = 0 is the wall center and +u points to +x or +y.
 * @param {WindowWallStructure} s @param {number} a @param {number} b
 */
function slice(s, a, b) {
  return wallAxis(s) === 'x'
    ? { x: s.x + (a + b) / 2, y: s.y, w: b - a, d: s.d }
    : { x: s.x, y: s.y + (a + b) / 2, w: s.w, d: b - a };
}

/**
 * Pure. Full-thickness box of openings[index], from its sill to its lintel. Throws for an invalid index
 * (a programming error: levels are validated first).
 * @param {WindowWallStructure} s @param {number} index Position in the JSON openings array.
 * @returns {OpeningBox}
 */
export function openingBox(s, index) {
  if (!Number.isInteger(index) || index < 0 || index >= s.openings.length) {
    throw new Error(`Window wall "${s.id}" has no opening ${index}`);
  }
  const { offset, width, sill, lintel } = s.openings[index];
  return { ...slice(s, offset - width / 2, offset + width / 2), z0: sill, z1: lintel };
}

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h', { gt: 0 });
  if (s.rotationDegrees !== undefined && s.rotationDegrees !== 0) {
    check.fail('rotationDegrees', `window-wall does not rotate; swap w and d instead (got ${s.rotationDegrees})`);
  }
  const sized = [s.w, s.d, s.h].every(isFiniteNumber) && s.w > 0 && s.d > 0 && s.h > 0;
  if (sized && s.w === s.d) check.fail('d', 'w and d must differ so the long axis is defined');
  if (!Array.isArray(s.openings) || s.openings.length === 0) {
    check.fail('openings', 'openings must be a non-empty array (use a wall for a wall without openings)');
    return;
  }
  const half = sized ? lengthOf({ w: s.w, d: s.d }) / 2 : NaN;
  /** @type {{ index: number, a: number, b: number }[]} */
  const intervals = [];
  s.openings.forEach((/** @type {unknown} */ opening, /** @type {number} */ index) => {
    const path = `openings[${index}]`;
    if (!isPlainObject(opening)) {
      check.fail(path, `${path} must be an object with ${OPENING_KEYS.join(', ')}`);
      return;
    }
    for (const key of Object.keys(opening)) {
      if (!OPENING_KEYS.includes(key)) {
        check.fail(
          `${path}.${key}`,
          `${path}: unknown key ${JSON.stringify(key)} (allowed: ${OPENING_KEYS.join(', ')})`,
        );
      }
    }
    const missing = OPENING_KEYS.filter((key) => !isFiniteNumber(opening[key]));
    for (const key of missing) {
      check.fail(`${path}.${key}`, `${path}: ${key} must be a finite number (got ${JSON.stringify(opening[key])})`);
    }
    if (missing.length) return;
    const { offset, width, sill, lintel } = /** @type {WindowOpening} */ (/** @type {unknown} */ (opening));
    let valid = true;
    /** @param {string} key @param {string} message */
    const fail = (key, message) => {
      valid = false;
      check.fail(`${path}.${key}`, `${path}: ${message}`);
    };
    if (width <= 0) fail('width', `width must be > 0 (got ${width})`);
    if (sill < 0) fail('sill', `sill must be >= 0 (got ${sill})`);
    if (sill >= lintel) fail('lintel', `lintel must be greater than sill ${sill} (got ${lintel})`);
    if (sized && lintel > s.h) fail('lintel', `lintel must be <= h ${s.h} (got ${lintel})`);
    if (sized && width > 0 && Math.abs(offset) + width / 2 > half + EPS) {
      fail('offset', `opening extends beyond the wall (|offset| + width / 2 must be <= ${half})`);
    }
    if (valid) intervals.push({ index, a: offset - width / 2, b: offset + width / 2 });
  });
  // Touching openings (a zero-width pier between them) are allowed.
  for (let i = 0; i < intervals.length; i++) {
    for (let j = i + 1; j < intervals.length; j++) {
      const first = intervals[i];
      const second = intervals[j];
      if (Math.min(first.b, second.b) - Math.max(first.a, second.a) > EPS) {
        check.fail(
          `openings[${second.index}]`,
          `openings[${second.index}] overlaps openings[${first.index}]; openings must not share any length`,
        );
      }
    }
  }
}

/**
 * Pure. Piers, sills and lintels (no zero-size pieces, no merlons), all occluders only, and one collider covering the
 * whole wall footprint. Not cover: a window wall never shelters a start.
 * @param {Structure} structure
 * @returns {PieceResult}
 */
export function compile(structure) {
  const s = /** @type {WindowWallStructure} */ (structure);
  const sink = createPartSink(s);
  const half = lengthOf(s) / 2;
  const sorted = s.openings.map((opening, index) => ({ ...opening, index })).sort((p, q) => p.offset - q.offset);
  /** @param {string} role @param {number} a @param {number} b @param {number} z0 @param {number} z1 @param {string} appearance */
  const add = (role, a, b, z0, z1, appearance) => {
    const { x, y, w, d } = slice(s, a, b);
    sink.add(role, x, y, w, d, z0, z1, { appearance, collidable: false });
  };
  let cursor = -half;
  for (const { offset, width, sill, lintel } of sorted) {
    const a = offset - width / 2;
    const b = offset + width / 2;
    if (a - cursor > EPS) add('window-pier', cursor, a, 0, s.h, 'masonry');
    if (sill > EPS) add('window-sill', a, b, 0, sill, 'trim');
    if (s.h - lintel > EPS) add('window-lintel', a, b, lintel, s.h, 'masonry');
    cursor = b;
  }
  if (half - cursor > EPS) add('window-pier', cursor, half, 0, s.h, 'masonry');
  const { parts, covers } = sink.result();
  const collider = { structureId: s.id, role: 'window-wall', x: s.x, y: s.y, w: s.w, d: s.d, z0: 0, z1: s.h };
  return { parts, colliders: [collider], covers };
}
