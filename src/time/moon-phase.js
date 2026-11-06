// @ts-check
// Cosmetic moon phase, shared by the night sky and the clock dial. Never read by gameplay.

/**
 * Horizontal offset of the shading disc, in moon radii, for a cosmetic phase: 0 = new (offset 0, fully covered),
 * 0.5 = full (offset ±2, fully clear). Waxing (phase < 0.5) shades from the left: negative offset; waning: positive.
 * @param {number} phase Wraps at 1.
 * @returns {number} In [-2, 2].
 */
export function getMoonPhaseOffset(phase) {
  const p = ((phase % 1) + 1) % 1;
  return p <= 0.5 ? -4 * p : 4 * (1 - p);
}
