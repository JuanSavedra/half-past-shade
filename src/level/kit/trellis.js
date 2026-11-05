// @ts-check
import { KIT_DEFAULTS } from '../../config.js';
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/**
 * Parallel floating slats (running along slatAxis, the outer ones flush with the edges) over four corner
 * posts. The shadow is striped; only the posts collide.
 */
export const keys = ['w', 'd', 'h', 'slatAxis', 'slatCount', 'slatWidth', 'slatThickness', 'postWidth'];
/** No appearance key: these pieces always draw with their own look. @type {string[]} */
export const appearances = [];

/** @param {Structure} s */
const settings = (s) => ({
  thickness: s.slatThickness ?? KIT_DEFAULTS.trellis.slatThickness,
  post: s.postWidth ?? KIT_DEFAULTS.trellis.postWidth,
  across: s.slatAxis === 'y' ? s.w : s.d,
  along: s.slatAxis === 'y' ? s.d : s.w,
});

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h', { gt: 0 });
  check.oneOf('slatAxis', ['x', 'y']);
  check.number('slatCount', { integer: true, gte: 2 });
  check.number('slatWidth', { gt: 0 });
  check.number('slatThickness', { gt: 0, optional: true });
  check.number('postWidth', { gt: 0, optional: true });
  const { thickness, post, across } = settings(s);
  if (Number.isFinite(s.h) && Number.isFinite(thickness) && thickness > 0 && s.h <= thickness) {
    check.fail('h', `h must be greater than slatThickness (${thickness}) (got ${s.h})`);
  }
  if ([across, s.slatCount, s.slatWidth].every(Number.isFinite) && s.slatCount >= 2) {
    const gap = (across - s.slatCount * s.slatWidth) / (s.slatCount - 1);
    if (!(gap > 0)) {
      check.fail('slatCount', `slats must leave a gap: slatCount * slatWidth must be < ${across} (got gap ${gap})`);
    }
  }
  if ([s.w, s.d, post].every(Number.isFinite) && post > 0 && !(2 * post < Math.min(s.w, s.d))) {
    check.fail('postWidth', `2 * postWidth must be < min(w, d) (${Math.min(s.w, s.d)}) (got ${post})`);
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function buildTrellis(s) {
  const sink = createPartSink(s);
  const { thickness, post, across, along } = settings(s);
  const slatBottom = s.h - thickness;
  const alongX = s.slatAxis !== 'y';
  for (let index = 0; index < s.slatCount; index++) {
    const offset = -across / 2 + s.slatWidth / 2 + (index * (across - s.slatWidth)) / (s.slatCount - 1);
    sink.add(
      'trellis-slat',
      s.x + (alongX ? 0 : offset),
      s.y + (alongX ? offset : 0),
      alongX ? along : s.slatWidth,
      alongX ? s.slatWidth : along,
      slatBottom,
      s.h,
      { appearance: 'trellis-slat', collidable: false },
    );
  }
  for (const sideX of [-1, 1])
    for (const sideY of [-1, 1]) {
      sink.add('post', s.x + (sideX * (s.w - post)) / 2, s.y + (sideY * (s.d - post)) / 2, post, post, 0, slatBottom, {
        appearance: 'wood-post',
      });
    }
  return sink.result();
}

export { buildTrellis as compile };
