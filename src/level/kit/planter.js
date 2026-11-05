// @ts-check
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Solid planter box with passable foliage on top; flowerColor indexes CASTLE.flowers. */
export const keys = ['w', 'd', 'h', 'flowerColor'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h', { gt: 0 });
  check.number('flowerColor', { integer: true, gte: 0 });
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  sink.add('planter', s.x, s.y, s.w, s.d, 0, s.h, { appearance: 'planter' });
  for (let index = 0; index < 5; index++) {
    const x = s.x + (index / 4 - 0.5) * s.w * 0.75;
    const y = s.y + Math.sin(index * 2.4) * s.d * 0.2;
    sink.add('foliage', x, y, 0.9, 0.8, s.h, s.h + 1.2, { appearance: 'foliage', collidable: false });
  }
  return sink.result();
}
