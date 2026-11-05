// @ts-check
import { createPartSink, ringPoints } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Round tower with a conical spire; both are convex volumes. */
export const keys = ['radius', 'h', 'roofHeight'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  for (const key of keys) check.number(key, { gt: 0 });
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  const vertices = [...ringPoints(s.x, s.y, s.radius, 0), ...ringPoints(s.x, s.y, s.radius, s.h)];
  sink.add('tower', s.x, s.y, s.radius * 2, s.radius * 2, 0, s.h, { vertices, appearance: 'tower' });
  sink.add('spire', s.x, s.y, s.radius * 2.5, s.radius * 2.5, s.h, s.h + s.roofHeight, {
    vertices: [...ringPoints(s.x, s.y, s.radius * 1.23, s.h), { x: s.x, y: s.y, z: s.h + s.roofHeight }],
    appearance: 'spire',
    collidable: false,
  });
  return sink.result();
}
