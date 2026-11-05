// @ts-check
// Awning: a floating fabric slab anchored on one edge of its rectangle. It unrolls from that edge after openFrom and
// rolls back up before openTo, as a pure function of the unwrapped hour. The fabric never collides and is never
// cover; only the optional anchor-edge posts collide, identically at every hour.
import { AWNING, PLAYER } from '../config.js';

/** @import { AwningSpec, AwningState, Collider, MechanismMark, MechanismOutput, Part } from '../types.js' */

export const AWNING_FABRIC_ROLE = 'awning';
export const AWNING_POST_ROLE = 'awning-post';

const KEYS = ['id', 'type', 'x', 'y', 'w', 'd', 'z0', 'z1', 'anchor', 'openFrom', 'openTo', 'transitionHours', 'posts'];
const NUMBER_KEYS = ['x', 'y', 'w', 'd', 'z0', 'z1', 'openFrom', 'openTo'];
const ANCHORS = ['north', 'south', 'east', 'west'];
const POSTS = ['anchor', 'none'];
const MAX_HOUR = 48;

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {AwningSpec} spec */
const transitionOf = (spec) => spec.transitionHours ?? AWNING.transitionHours;

/** @param {AwningSpec} spec Unroll length at full extent: d for north/south anchors, w for east/west. */
const depthOf = (spec) => (spec.anchor === 'north' || spec.anchor === 'south' ? spec.d : spec.w);

/**
 * Pure. Fraction of the depth that is unrolled at `hour`, in [0, 1]; continuous unless transitionHours is 0.
 * @param {AwningSpec} spec @param {number} hour Unwrapped stage hour.
 */
export function awningExtent(spec, hour) {
  const { openFrom: a, openTo: b } = spec;
  const transition = transitionOf(spec);
  if (transition === 0) return a < hour && hour < b ? 1 : 0;
  return Math.min(1, Math.max(0, Math.min(hour - a, b - hour) / transition));
}

/**
 * Pure. Named phase of the extent at `hour`.
 * @param {AwningSpec} spec @param {number} hour
 * @returns {AwningState['phase']}
 */
export function awningPhase(spec, hour) {
  const extent = awningExtent(spec, hour);
  if (extent === 0) return 'retracted';
  if (extent === 1) return 'extended';
  return hour < (spec.openFrom + spec.openTo) / 2 ? 'extending' : 'retracting';
}

/**
 * Pure. Fabric rectangle glued to the anchor edge and `extent × depth` long, or null when nothing is unrolled.
 * @param {AwningSpec} spec @param {number} extent
 * @returns {{ x: number, y: number, w: number, d: number } | null}
 */
export function awningSlab(spec, extent) {
  const length = extent * depthOf(spec);
  if (length < AWNING.minSlabLength) return null;
  const { x, y, w, d } = spec;
  switch (spec.anchor) {
    case 'south':
      return { x, y: y + d / 2 - length / 2, w, d: length };
    case 'north':
      return { x, y: y - d / 2 + length / 2, w, d: length };
    case 'east':
      return { x: x + w / 2 - length / 2, y, w: length, d };
    default:
      return { x: x - w / 2 + length / 2, y, w: length, d };
  }
}

/**
 * Centers of the two square posts inset into the anchor-edge corners; empty when posts are "none".
 * @param {AwningSpec} spec
 * @returns {{ x: number, y: number }[]}
 */
export function awningPostCenters(spec) {
  if ((spec.posts ?? 'anchor') === 'none') return [];
  const inset = AWNING.postWidth / 2;
  const { x, y, w, d } = spec;
  const halfW = w / 2 - inset;
  const halfD = d / 2 - inset;
  switch (spec.anchor) {
    case 'south':
      return [
        { x: x - halfW, y: y + halfD },
        { x: x + halfW, y: y + halfD },
      ];
    case 'north':
      return [
        { x: x - halfW, y: y - halfD },
        { x: x + halfW, y: y - halfD },
      ];
    case 'east':
      return [
        { x: x + halfW, y: y - halfD },
        { x: x + halfW, y: y + halfD },
      ];
    default:
      return [
        { x: x - halfW, y: y - halfD },
        { x: x - halfW, y: y + halfD },
      ];
  }
}

/**
 * @param {AwningSpec} spec @param {number} hour
 * @returns {MechanismOutput & { state: AwningState }}
 */
export function resolveAwning(spec, hour) {
  const extent = awningExtent(spec, hour);
  const phase = awningPhase(spec, hour);
  const slab = awningSlab(spec, extent);
  /** @type {Part[]} */
  const parts = [];
  if (slab) {
    parts.push({
      structureId: spec.id,
      role: AWNING_FABRIC_ROLE,
      ...slab,
      z0: spec.z0,
      z1: spec.z1,
      appearance: 'awning',
      collidable: false,
    });
  }
  /** @type {Collider[]} */
  const colliders = [];
  const size = AWNING.postWidth;
  for (const center of awningPostCenters(spec)) {
    parts.push({
      structureId: spec.id,
      role: AWNING_POST_ROLE,
      ...center,
      w: size,
      d: size,
      z0: 0,
      z1: spec.z0,
      appearance: 'wood',
    });
    colliders.push({ ...center, w: size, d: size });
  }
  return { parts, colliders, state: { phase, extent } };
}

/** @param {AwningSpec} spec @returns {MechanismMark[]} Opening, then closing; unfiltered by the window. */
export function awningMarks(spec) {
  return [
    { hour: spec.openFrom, kind: 'open' },
    { hour: spec.openTo, kind: 'close' },
  ];
}

/**
 * Field rules, bounds, and the start rule: the start circle must not overlap the fully extended rectangle.
 * @param {Record<string, any>} spec
 * @param {any} level Raw level data.
 * @returns {string[]}
 */
export function validateAwning(spec, level) {
  const messages = [];
  for (const key of Object.keys(spec)) if (!KEYS.includes(key)) messages.push(`unknown key "${key}"`);
  for (const key of NUMBER_KEYS) if (!isFiniteNumber(spec[key])) messages.push(`${key} must be a finite number`);
  const { x, y, w, d, z0, z1, openFrom, openTo } = spec;
  const sized = isFiniteNumber(w) && isFiniteNumber(d) && w > 0 && d > 0;
  if (isFiniteNumber(w) && isFiniteNumber(d) && !sized) messages.push('w and d must be positive');
  if (isFiniteNumber(z0) && isFiniteNumber(z1) && !(z0 > 0 && z0 < z1)) {
    messages.push('awning must float: require 0 < z0 < z1');
  }
  if (!ANCHORS.includes(spec.anchor)) messages.push(`anchor must be one of ${ANCHORS.join(', ')}`);
  const scheduled = isFiniteNumber(openFrom) && isFiniteNumber(openTo);
  if (scheduled && !(openFrom >= 0 && openFrom < openTo && openTo <= MAX_HOUR)) {
    messages.push(`require 0 <= openFrom < openTo <= ${MAX_HOUR}`);
  }
  const transition = spec.transitionHours ?? AWNING.transitionHours;
  if (!(isFiniteNumber(transition) && transition >= 0)) {
    messages.push('transitionHours must be a non-negative number');
  } else if (scheduled && openFrom < openTo && 2 * transition > openTo - openFrom) {
    messages.push('transitions do not fit between openFrom and openTo');
  }
  const posts = spec.posts ?? 'anchor';
  if (!POSTS.includes(posts)) {
    messages.push('posts must be "anchor" or "none"');
  } else if (posts === 'anchor' && sized && ANCHORS.includes(spec.anchor)) {
    const edge = spec.anchor === 'north' || spec.anchor === 'south' ? w : d;
    if (edge < 2 * AWNING.postWidth) messages.push('awning is too narrow for anchor posts');
  }
  if (!sized || !isFiniteNumber(x) || !isFiniteNumber(y)) return messages;

  const bounds = level?.bounds;
  if (bounds && ['minX', 'maxX', 'minY', 'maxY'].every((axis) => isFiniteNumber(bounds[axis]))) {
    const inside =
      x - w / 2 >= bounds.minX && x + w / 2 <= bounds.maxX && y - d / 2 >= bounds.minY && y + d / 2 <= bounds.maxY;
    if (!inside) messages.push('awning must lie inside bounds');
  }
  const start = level?.start;
  if (start && isFiniteNumber(start.x) && isFiniteNumber(start.y)) {
    const gap = Math.hypot(Math.max(0, Math.abs(start.x - x) - w / 2), Math.max(0, Math.abs(start.y - y) - d / 2));
    if (gap < PLAYER.radius) messages.push('start must not depend on an awning (start lies under awning)');
  }
  return messages;
}

export default {
  type: 'awning',
  validate: (/** @type {Record<string, any>} */ spec, /** @type {any} */ level) => validateAwning(spec, level),
  evaluate: resolveAwning,
  marks: awningMarks,
};
