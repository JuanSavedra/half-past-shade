// @ts-check
/** Day/night audio follows the actual sun state, including moonless stages and unwrapped hours.
 * @param {Pick<import('../types.js').Lighting, 'sun'>} lighting
 * @returns {'ambienceMorning' | 'ambienceNight'}
 */
export function ambienceForLighting(lighting) {
  return lighting.sun.isDaytime ? 'ambienceMorning' : 'ambienceNight';
}
