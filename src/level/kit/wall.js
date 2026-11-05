// @ts-check
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Solid masonry wall crowned by decorative, passable merlons. */
export const keys = ['w', 'd', 'h'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h', { gt: 0 });
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  sink.add('wall', s.x, s.y, s.w, s.d, 0, s.h, { appearance: 'masonry' });
  const horizontal = s.w > s.d;
  const length = horizontal ? s.w : s.d;
  for (let step = 0; step < Math.floor(length / 1.6); step++) {
    const offset = (step + 0.5) * 1.6 - length / 2;
    sink.add(
      'merlon',
      s.x + (horizontal ? offset : 0),
      s.y + (horizontal ? 0 : offset),
      horizontal ? 0.85 : s.w + 0.12,
      horizontal ? s.d + 0.12 : 0.85,
      s.h,
      s.h + 0.72,
      { appearance: 'masonry', collidable: false },
    );
  }
  return sink.result();
}
