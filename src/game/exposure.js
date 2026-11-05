// @ts-check
import { getSunState } from '../time/sun.js';
import { isPointInShadow } from '../shadow/query.js';
import { NO_MECHANISMS } from './mechanisms.js';

/** @import { MechanismFrame, Point2, ShadowPolygon, SunState, World } from '../types.js' */

/**
 * World lighting state at an unwrapped stage hour. Pure: the same world and hour yield a deeply equal result.
 * @param {World} world
 * @param {number} hour
 * @returns {{ hour: number, sun: SunState, mechanisms: MechanismFrame, shadows: ShadowPolygon[] }}
 */
export function exposureAt(world, hour) {
  const sun = getSunState(hour, world.sun);
  const mechanisms = (world.mechanisms ?? NO_MECHANISMS).frameAt(hour);
  return { hour, sun, mechanisms, shadows: world.shadowField.update(sun, mechanisms.parts) };
}

/**
 * The single death predicate, shared by stepSession and the level tests.
 * @param {Point2} point Creature center.
 * @param {{ sun: SunState, shadows: ShadowPolygon[] }} state
 * @returns {boolean}
 */
export function isExposed(point, { sun, shadows }) {
  return sun.isDaytime && !isPointInShadow(point, shadows);
}
