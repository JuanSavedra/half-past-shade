// @ts-check
import { DEATH } from '../config.js';
import { createPlayer, stepPlayer } from '../player/movement.js';
import { createClock, stepClock } from '../time/clock.js';
import { getSunState } from '../time/sun.js';
import { isPointInShadow } from '../shadow/query.js';
import { hasReachedExit } from './objectives.js';

/** @import { Session, SessionInput, SessionStepResult, World } from '../types.js' */

/**
 * @param {World} world
 * @returns {Session}
 */
export function createSession(world) {
  const clock = createClock();
  const sun = getSunState(clock.hour);
  return {
    player: createPlayer(world.start),
    clock,
    sun,
    shadows: world.shadowField.update(sun),
    phase: 'alive',
    deathElapsed: 0,
  };
}

/**
 * @param {Session} session
 * @param {SessionInput} input
 * @param {number} deltaSeconds
 * @param {World} world
 * @returns {SessionStepResult}
 */
export function stepSession(session, input, deltaSeconds, world) {
  if (input.restart) return { session: createSession(world), died: false, reset: true };
  const delta = Math.max(0, deltaSeconds);

  if (session.phase === 'complete') return { session, died: false, reset: false };

  if (session.phase === 'dying') {
    const deathElapsed = session.deathElapsed + delta;
    if (deathElapsed >= DEATH.durationSeconds) {
      return { session: createSession(world), died: false, reset: true };
    }
    return { session: { ...session, deathElapsed }, died: false, reset: false };
  }

  const clock = stepClock(session.clock, input.advancingTime, delta);
  const sun = clock === session.clock ? session.sun : getSunState(clock.hour);
  const shadows = sun === session.sun ? session.shadows : world.shadowField.update(sun);
  let player = stepPlayer(session.player, input.movement, delta, world.colliders, world.bounds);
  const died = sun.isDaytime && !isPointInShadow(player, shadows);
  const complete = !died && hasReachedExit(player, world.exit);
  if (died || complete) player = { ...player, moving: false, timeMode: false };

  return {
    session: { player, clock, sun, shadows, phase: died ? 'dying' : complete ? 'complete' : 'alive', deathElapsed: 0 },
    died,
    reset: false,
  };
}
