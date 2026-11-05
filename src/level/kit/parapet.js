// @ts-check
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/**
 * Crenellated parapet: a solid sill plus floating, passable merlons centered along the long axis
 * (x when w >= d). The merlons share the sill thickness, so the shadow is a comb with lit gaps.
 */
export const keys = ['w', 'd', 'sillHeight', 'merlonHeight', 'merlonWidth', 'merlonGap'];
/** No appearance key: these pieces always draw with their own look. @type {string[]} */
export const appearances = [];

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  for (const key of keys) check.number(key, { gt: 0 });
  const length = Math.max(s.w, s.d);
  if (Number.isFinite(length) && Number.isFinite(s.merlonWidth) && s.merlonWidth > length) {
    check.fail('merlonWidth', `merlonWidth must be <= the parapet length (${length}) (got ${s.merlonWidth})`);
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function buildParapet(s) {
  const sink = createPartSink(s);
  sink.add('parapet-sill', s.x, s.y, s.w, s.d, 0, s.sillHeight, { appearance: 'masonry' });
  const alongX = s.w >= s.d;
  const length = alongX ? s.w : s.d;
  const thickness = alongX ? s.d : s.w;
  const pitch = s.merlonWidth + s.merlonGap;
  const count = Math.max(1, Math.floor((length + s.merlonGap) / pitch + 1e-9));
  const span = count * s.merlonWidth + (count - 1) * s.merlonGap;
  const first = -span / 2 + s.merlonWidth / 2;
  for (let index = 0; index < count; index++) {
    const offset = first + index * pitch;
    sink.add(
      'merlon',
      s.x + (alongX ? offset : 0),
      s.y + (alongX ? 0 : offset),
      alongX ? s.merlonWidth : thickness,
      alongX ? thickness : s.merlonWidth,
      s.sillHeight,
      s.sillHeight + s.merlonHeight,
      { appearance: 'masonry', collidable: false },
    );
  }
  return sink.result();
}

export { buildParapet as compile };
