// @ts-check
import { withRuleOverrides } from './rules.js';
import { NO_EXPOSURE } from './exposure.js';
/** @import {World, Session} from '../types.js' */

/** @param {World} world @returns {World} */
export function createLapWorld(world) {
  if (!world.ending) throw new Error(`stage "${world.level?.id ?? '(unknown)'}" declares no ending`);
  return { ...world, start: world.ending.lapStart, exit: world.ending.lapExit };
}

/** Resume at the meeting point without resetting any clock-driven state.
 * @param {Session} session @param {World} world
 * @returns {{session:Session, world:World}}
 */
export function beginImmunityLap(session, world) {
  if (session.phase !== 'complete') throw new Error('immunity lap requires a completed session');
  const lapWorld = createLapWorld(world);
  const alive = /** @type {Session} */ ({
    ...session,
    phase: 'alive',
    deathElapsed: 0,
    exposure: NO_EXPOSURE,
    player: { ...session.player, moving: false, timeMode: false },
  });
  return { session: withRuleOverrides(alive, { lethalLight: false }, lapWorld), world: lapWorld };
}
