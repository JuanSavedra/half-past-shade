// @ts-check
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Solid steps rising toward -y, flanked by side walls; not traversable elevation. */
export const keys = ['w', 'd', 'h', 'steps'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h', { gt: 0 });
  check.number('steps', { integer: true, gte: 1 });
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  for (let step = 0; step < s.steps; step++) {
    const d = s.d / s.steps;
    const y = s.y + s.d / 2 - (step + 0.5) * d;
    const h = ((step + 1) / s.steps) * s.h;
    sink.add('step', s.x, y, s.w, d, 0, h, { appearance: 'trim' });
    for (const sign of [-1, 1]) {
      sink.add('stair-wall', s.x + sign * (s.w / 2 + 0.25), y, 0.5, d, 0, h + 0.65, { appearance: 'masonry' });
    }
  }
  return sink.result();
}
