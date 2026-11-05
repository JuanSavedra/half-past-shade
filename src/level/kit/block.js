// @ts-check
import { createPartSink, hasFiniteBounds, rectOverlapsBounds } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/**
 * Plain prism from z0 (default 0) up to the absolute top height h. Grounded blocks collide; floating
 * blocks (z0 > 0) are lintels or post tops that cast a detached shadow and can be walked under.
 */
export const keys = ['w', 'd', 'h', 'z0'];
export const appearances = ['masonry', 'trim'];

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h');
  check.number('z0', { gte: 0, optional: true });
  const z0 = s.z0 ?? 0;
  if (Number.isFinite(s.h) && Number.isFinite(z0) && z0 >= 0 && !(s.h > z0)) {
    check.fail('h', `h must be greater than z0 (${z0}); h is the absolute top height (got ${s.h})`);
  }
  const rect = { x: s.x, y: s.y, w: s.w, d: s.d };
  const sized = Object.values(rect).every(Number.isFinite) && rect.w > 0 && rect.d > 0;
  if (sized && hasFiniteBounds(check.level.bounds) && !rectOverlapsBounds(rect, check.level.bounds)) {
    check.fail('', 'block lies entirely outside bounds');
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  sink.add('block', s.x, s.y, s.w, s.d, s.z0 ?? 0, s.h, { appearance: s.appearance ?? 'masonry' });
  return sink.result();
}
