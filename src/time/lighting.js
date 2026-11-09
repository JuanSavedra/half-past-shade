// @ts-check
import { SUN } from '../config.js';
import { getSunState } from './sun.js';
import { getMoonState, resolveMoonOverrides } from './moon.js';

/** @import { LampState, Light, Lighting, Sky } from '../types.js' */

/** @type {readonly LampState[]} */
const NO_LAMPS = Object.freeze([]);

/** Configured sun with the default moon; used by hand-written worlds without a sky. */
export const DEFAULT_SKY = Object.freeze(
  /** @type {Sky} */ ({
    sun: SUN,
    moon: Object.freeze(/** @type {NonNullable<Sky['moon']>} */ (resolveMoonOverrides(undefined))),
  }),
);

/**
 * Lighting at an unwrapped stage hour: the sun, the moon, and the lights active at that hour, in a fixed
 * order: sun, moon, then the lit lamps as point lights sorted by id. Pure: the same hour, sky, and lamp states
 * yield a deeply equal result regardless of earlier calls. With the default configuration exactly one directional
 * light is active at every hour: the sun in [06:00, 18:00) and the moon in [18:00, 06:00).
 * @param {number} hour
 * @param {Sky} [sky]
 * @param {readonly LampState[]} [lamps] Lamp states at that clock step (src/game/lamps.js); unlit lamps add nothing.
 * @returns {Lighting}
 */
export function getLighting(hour, sky = DEFAULT_SKY, lamps = NO_LAMPS) {
  const sun = getSunState(hour, sky.sun);
  const moon = sky.moon === null ? null : getMoonState(hour, sky.moon);
  /** @type {Light[]} */
  const lights = [];
  if (sun.isDaytime) lights.push({ id: 'sun', kind: 'sun', direction: sun.direction, reach: null });
  if (moon?.isUp) lights.push({ id: 'moon', kind: 'moon', direction: moon.direction, reach: null });
  const lit = lamps.filter((lamp) => lamp.active).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const lamp of lit) {
    lights.push({
      id: lamp.id,
      kind: 'lamp',
      direction: null,
      position: { x: lamp.x, y: lamp.y, z: lamp.h },
      reach: { x: lamp.x, y: lamp.y, radius: lamp.radius },
    });
  }
  return { hour, sun, moon, lights };
}

/**
 * The same lighting without its lamps: what the earlier islands of the backdrop draw (directional shadows only).
 * Returns the input when it has no lamp lights, so identity-based caches keep working.
 * @param {Lighting} lighting
 * @returns {Lighting}
 */
export function directionalLighting(lighting) {
  if (!lighting.lights.some((light) => light.kind === 'lamp')) return lighting;
  return { ...lighting, lights: lighting.lights.filter((light) => light.kind !== 'lamp') };
}
