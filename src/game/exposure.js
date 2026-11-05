// @ts-check
import { getLighting } from '../time/lighting.js';
import { isPointSafe } from '../shadow/query.js';
import { NO_MECHANISMS } from './mechanisms.js';

/** @import { LevelRules, LightField, Lighting, MechanismFrame, Point2, ShadowPolygon, SunState, World } from '../types.js' */

/**
 * World lighting state at an unwrapped stage hour. Pure: the same world and hour yield a deeply equal result.
 * `sun` and `shadows` alias lighting.sun and field.directionalShadows.
 * @param {World} world
 * @param {number} hour
 * @returns {{ hour: number, lighting: Lighting, sun: SunState, mechanisms: MechanismFrame, field: LightField, shadows: ShadowPolygon[] }}
 */
export function exposureAt(world, hour) {
  const lighting = getLighting(hour, world.sky);
  const mechanisms = (world.mechanisms ?? NO_MECHANISMS).frameAt(hour);
  const field = world.lightField.update(lighting, mechanisms.parts);
  return { hour, lighting, sun: lighting.sun, mechanisms, field, shadows: field.directionalShadows };
}

/**
 * The single death predicate, shared by stepSession and the level tests: the creature center is exposed
 * when light is lethal and some active light reaches it outside all of that light's shadows.
 * @param {Point2} point Creature center.
 * @param {{ field: Pick<LightField, 'lights'> }} state
 * @param {LevelRules} [rules] Light is lethal unless rules.lethalLight is false.
 * @returns {boolean}
 */
export function isExposed(point, { field }, rules) {
  return rules?.lethalLight !== false && !isPointSafe(point, field);
}
