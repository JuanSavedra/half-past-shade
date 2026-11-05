// @ts-check
import { STRUCTURES } from '../../config.js';
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/**
 * Flat floating slab (no ridge: its role is not 'roof') held by a single row of posts on one edge.
 * The footprint is a cosmetic cutaway cover, never a safety exemption.
 */
export const keys = ['w', 'd', 'z0', 'z1', 'postSide', 'postWidth', 'postCount'];
/** No appearance key: these pieces always draw with their own look. @type {string[]} */
export const appearances = [];
const POST_SIDES = ['north', 'south', 'east', 'west'];

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('z0', { gt: 0 });
  check.number('z1', { gt: 0 });
  if (Number.isFinite(s.z0) && Number.isFinite(s.z1) && s.z0 >= s.z1) {
    check.fail('z1', `z1 must be greater than z0 (${s.z0}) (got ${s.z1})`);
  }
  check.oneOf('postSide', POST_SIDES);
  check.number('postCount', { integer: true, gte: 2, optional: true });
  check.number('postWidth', { gt: 0, optional: true });
  const postWidth = s.postWidth ?? STRUCTURES.postWidth;
  const postCount = s.postCount ?? 2;
  if (![s.w, s.d, postWidth, postCount].every(Number.isFinite) || postWidth <= 0) return;
  if (postWidth > s.w || postWidth > s.d) {
    check.fail('postWidth', `postWidth must be <= both w and d (got ${postWidth})`);
    return;
  }
  const edge = s.postSide === 'east' || s.postSide === 'west' ? s.d : s.w;
  if (POST_SIDES.includes(s.postSide) && postCount * postWidth > edge) {
    check.fail('postCount', `postCount * postWidth must be <= the ${s.postSide} edge length (${edge})`);
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function buildMarketRoof(s) {
  const sink = createPartSink(s);
  sink.add('market-roof', s.x, s.y, s.w, s.d, s.z0, s.z1, { appearance: 'market-roof', collidable: false });
  const post = s.postWidth ?? STRUCTURES.postWidth;
  const count = s.postCount ?? 2;
  const alongX = s.postSide === 'north' || s.postSide === 'south';
  const sign = s.postSide === 'south' || s.postSide === 'east' ? 1 : -1;
  const edgeOffset = sign * ((alongX ? s.d : s.w) / 2 - post / 2);
  const reach = (alongX ? s.w : s.d) / 2 - post / 2;
  for (let index = 0; index < count; index++) {
    const along = -reach + (2 * reach * index) / (count - 1);
    sink.add('post', s.x + (alongX ? along : edgeOffset), s.y + (alongX ? edgeOffset : along), post, post, 0, s.z0, {
      appearance: 'wood-post',
    });
  }
  sink.cover(s.x, s.y, s.w, s.d);
  return sink.result();
}

export { buildMarketRoof as compile };
