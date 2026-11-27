// @ts-check
import { NO_EXPOSURE } from './exposure.js';
import { createSession } from './session.js';
/** @import {Level, World, Session} from '../types.js' */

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
 * A resumed first ending: a frozen, completed session at ending.reunion, with the clock at the solution's final
 * target hour (the window start when the solution has none). It supplies the cinematic set's daylight without
 * enabling gameplay or changing the original world's start, exit, or light rules.
 * @param {World} world
 * @returns {Session}
 */
export function createEndingSession(world) {
  if (!world.ending) throw new Error(`stage "${world.level?.id ?? '(unknown)'}" declares no ending`);
  const hour = endingResumeHour(world.level);
  const session = createSession({ ...world, start: world.ending.reunion }, hour === null ? {} : { startHour: hour });
  return { ...session, phase: 'complete', exposure: NO_EXPOSURE };
}
