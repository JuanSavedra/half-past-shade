// @ts-check
/** Cosmetic shading disc displacement in moon-radius units. @param {number} phase */
export function getMoonPhaseOffset(phase) {
  const p = ((phase % 1) + 1) % 1;
  return p <= 0.5 ? -4 * p : 4 * (1 - p);
}
