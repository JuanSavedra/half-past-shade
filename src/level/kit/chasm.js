// @ts-check
import { hasFiniteBounds, rectOverlapsBounds } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/**
 * A drop in the ground: the whole rectangle collides, but it never produces a part, so it casts no
 * shadow for any light. Its rectangle is also exported as a void for the ground presentation.
 */
export const keys = ['w', 'd'];
/** @type {string[]} */
export const appearances = [];

/** @param {Record<string, any>} s */
const rectOf = (s) => ({ x: s.x, y: s.y, w: s.w, d: s.d });
/** @param {Record<string, any>} s */
const isSized = (s) => [s.x, s.y, s.w, s.d].every(Number.isFinite) && s.w > 0 && s.d > 0;

/** @param {Structure} s @param {PieceCheck} check */
export function validate(s, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  if (s.rotationDegrees !== undefined && s.rotationDegrees !== 0) {
    check.fail('rotationDegrees', `chasm does not rotate; swap w and d instead (got ${s.rotationDegrees})`);
  }
  if (!isSized(s)) return;
  const { level } = check;
  if (hasFiniteBounds(level.bounds) && !rectOverlapsBounds(rectOf(s), level.bounds)) {
    check.fail('', 'chasm lies entirely outside bounds');
  }
  const exit = level.exit;
  if (
    exit &&
    Number.isFinite(exit.x) &&
    Number.isFinite(exit.y) &&
    Math.abs(exit.x - s.x) <= s.w / 2 &&
    Math.abs(exit.y - s.y) <= s.d / 2
  ) {
    check.fail('', `exit center (${exit.x}, ${exit.y}) lies inside chasm`);
  }
  const structures = Array.isArray(level.structures) ? level.structures : [];
  for (const other of structures.slice(0, structures.indexOf(s))) {
    if (other?.type !== 'chasm' || !isSized(other)) continue;
    const overlapX = Math.min(s.x + s.w / 2, other.x + other.w / 2) - Math.max(s.x - s.w / 2, other.x - other.w / 2);
    const overlapY = Math.min(s.y + s.d / 2, other.y + other.d / 2) - Math.max(s.y - s.d / 2, other.y - other.d / 2);
    if (overlapX > 0 && overlapY > 0) {
      check.fail('', `chasm overlaps chasm ${JSON.stringify(other.id)}; split it into touching rectangles`);
    }
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const rect = rectOf(s);
  return {
    parts: [],
    colliders: [{ structureId: s.id, role: 'chasm', ...rect, z0: 0, z1: 0, appearance: 'chasm' }],
    covers: [],
    voids: [{ structureId: s.id, ...rect }],
  };
}
