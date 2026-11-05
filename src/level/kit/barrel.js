// @ts-check
import { createPartSink, ringPoints } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Upright cylindrical barrel as a convex volume. */
export const keys = ['radius', 'h'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('radius', { gt: 0 });
  check.number('h', { gt: 0 });
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  sink.add('barrel', s.x, s.y, s.radius * 2, s.radius * 2, 0, s.h, {
    vertices: [...ringPoints(s.x, s.y, s.radius, 0), ...ringPoints(s.x, s.y, s.radius, s.h)],
    appearance: 'barrel',
  });
  return sink.result();
}
