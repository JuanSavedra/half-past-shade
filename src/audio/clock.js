// @ts-check
/** Resolve presentation from the same direction and bounds as the stage clock.
 * @param {-1 | 0 | 1} direction
 * @param {number} hour
 * @param {import('../types.js').TimeWindow} window
 * @param {boolean} active
 * @returns {-1 | 0 | 1}
 */
export function clockAudioDirection(direction, hour, window, active) {
  if (!active || (direction === 1 && hour >= window.max) || (direction === -1 && hour <= window.min)) return 0;
  return direction;
}
