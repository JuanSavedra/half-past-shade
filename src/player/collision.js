// @ts-check
// Sweep each axis against the exact rounded rectangle boundary of a circle.
// Sweeping the full displacement prevents tunneling through thin obstacles.
/** @import { Point2, Rect } from '../types.js' */

/**
 * @param {Point2} position
 * @param {Point2} displacement
 * @param {readonly Rect[]} colliders
 * @param {number} radius
 * @returns {Point2}
 */
export function moveCircle(position, displacement, colliders, radius) {
  const result = { x: position.x, y: position.y };

  for (const axis of /** @type {Array<'x' | 'y'>} */ (['x', 'y'])) {
    /** @type {'x' | 'y'} */
    const other = axis === 'x' ? 'y' : 'x';
    /** @type {'w' | 'd'} */
    const size = axis === 'x' ? 'w' : 'd';
    /** @type {'w' | 'd'} */
    const otherSize = axis === 'x' ? 'd' : 'w';
    const start = result[axis];
    const movement = displacement[axis];
    let end = start + movement;

    for (const collider of colliders) {
      const separation = Math.max(0, Math.abs(result[other] - collider[other]) - collider[otherSize] / 2);
      if (separation >= radius) continue;
      const extension = Math.sqrt(radius ** 2 - separation ** 2);
      const min = collider[axis] - collider[size] / 2 - extension;
      const max = collider[axis] + collider[size] / 2 + extension;
      if (movement > 0 && start <= min && end > min) end = min;
      if (movement < 0 && start >= max && end < max) end = max;
    }

    result[axis] = end;
  }

  return result;
}
