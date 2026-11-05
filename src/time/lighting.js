// @ts-check
import { SUN } from '../config.js';
import { getSunState } from './sun.js';
import { getMoonState, resolveMoonOverrides } from './moon.js';

/** @import { Light, Lighting, Sky } from '../types.js' */

/** Configured sun with the default moon; used by hand-written worlds without a sky. */
export const DEFAULT_SKY = Object.freeze(
  /** @type {Sky} */ ({
    sun: SUN,
    moon: Object.freeze(/** @type {NonNullable<Sky['moon']>} */ (resolveMoonOverrides(undefined))),
  }),
);

/**
 * Lighting at an unwrapped stage hour: the sun, the moon, and the lights active at that hour, in a fixed
 * order (sun, moon; point lights will follow sorted by id). Pure: the same hour and sky yield a deeply
 * equal result regardless of earlier calls. With the default configuration exactly one directional light
 * is active at every hour: the sun in [06:00, 18:00) and the moon in [18:00, 06:00).
 * @param {number} hour
 * @param {Sky} [sky]
 * @returns {Lighting}
 */
export function getLighting(hour, sky = DEFAULT_SKY) {
  const sun = getSunState(hour, sky.sun);
  const moon = sky.moon === null ? null : getMoonState(hour, sky.moon);
  /** @type {Light[]} */
  const lights = [];
  if (sun.isDaytime) lights.push({ id: 'sun', kind: 'sun', direction: sun.direction, reach: null });
  if (moon?.isUp) lights.push({ id: 'moon', kind: 'moon', direction: moon.direction, reach: null });
  return { hour, sun, moon, lights };
}
