// @ts-check
import { withRuleOverrides } from './rules.js';
import { NO_EXPOSURE } from './exposure.js';
import { createSession } from './session.js';
/** @import {Level, World, Session} from '../types.js' */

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

/**
 * The hour a resumed ending shows: the last clock target of the level's canonical solution (where completing the
 * stage leaves the clock), or null when the solution never moves the clock. Derived from level data, never saved.
 * @param {Level | undefined} level
 * @returns {number | null}
 */
export function endingResumeHour(level) {
  const steps = level?.solution ?? [];
  for (let index = steps.length - 1; index >= 0; index--) {
    const step = steps[index];
    if (typeof step.advanceTo === 'number') return step.advanceTo;
    if (typeof step.rewindTo === 'number') return step.rewindTo;
  }
  return null;
}

/**
 * A resumed first ending: the final stage's completed session at its reunion point (ending.lapStart, the exit pad),
 * with the clock at the solution's final target hour so the reunion and the lap keep the daylight of a real completion
 * (the window start when the solution has none). Light rules stay lethal until beginImmunityLap; an immune lap
 * restart still returns to the window start.
 * @param {World} world
 * @returns {Session}
 */
export function createEndingSession(world) {
  const hour = endingResumeHour(world.level);
  const session = createSession(createLapWorld(world), hour === null ? {} : { startHour: hour });
  return { ...session, phase: 'complete', exposure: NO_EXPOSURE };
}
