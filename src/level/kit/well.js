// @ts-check
import { KIT_DEFAULTS } from '../../config.js';
import { createPartSink, ringPoints } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Low round rim: a solid polygonal prism occluder whose bounding square collides. */
export const keys = ['radius', 'rimHeight'];
/** No appearance key: these pieces always draw with their own look. @type {string[]} */
export const appearances = [];

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  check.number('radius', { gt: 0 });
  check.number('rimHeight', { gt: 0 });
}

/** @param {Structure} s @returns {PieceResult} */
export function buildWell(s) {
  const sink = createPartSink(s);
  const sides = KIT_DEFAULTS.well.sides;
  const vertices = [...ringPoints(s.x, s.y, s.radius, 0, sides), ...ringPoints(s.x, s.y, s.radius, s.rimHeight, sides)];
  sink.add('well-rim', s.x, s.y, s.radius * 2, s.radius * 2, 0, s.rimHeight, { vertices, appearance: 'well' });
  return sink.result();
}

export { buildWell as compile };
