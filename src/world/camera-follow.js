// @ts-check
// Pure follow-camera math. Presentation only: nothing here feeds the clock, collision, or light safety.

/**
 * Ground target for a following camera: the creature, kept far enough inside the stage bounds that the view does not
 * show empty space past them. An axis whose bounds are narrower than twice the inset stays on the bounds center.
 * @param {{ x: number, y: number }} player
 * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
 * @param {{ x: number, y: number }} inset Ground distance kept from each bound.
 * @returns {{ x: number, y: number }}
 */
export function followTarget(player, bounds, inset) {
  return {
    x: clampAxis(player.x, bounds.minX, bounds.maxX, inset.x),
    y: clampAxis(player.y, bounds.minY, bounds.maxY, inset.y),
  };
}

/** @param {number} value @param {number} min @param {number} max @param {number} inset */
function clampAxis(value, min, max, inset) {
  const low = min + inset;
  const high = max - inset;
  if (low > high) return (min + max) / 2;
  return Math.min(high, Math.max(low, value));
}

/**
 * Exponential smoothing factor for one frame. A frozen frame (zero seconds) never moves the camera, and reduced motion
 * follows without any lag.
 * @param {number} deltaSeconds @param {number} rate @param {boolean} reducedMotion
 * @returns {number} Fraction of the remaining distance to travel, in [0, 1].
 */
export function followBlend(deltaSeconds, rate, reducedMotion) {
  if (!(deltaSeconds > 0)) return 0;
  return reducedMotion ? 1 : 1 - Math.exp(-rate * deltaSeconds);
}
