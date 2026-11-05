// @ts-check
import { DEATH } from '../config.js';
import { createPlayer, stepPlayer } from '../player/movement.js';
import { clockHour, createClock, getTimeLimitReached, secondsToClockSteps, stepClock } from '../time/clock.js';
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
  const sun = getSunState(clockHour(clock, world.time), world.sun);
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
  if (input.restart) return { session: createSession(world), died: false, reset: true, timeLimitReached: null };
  const delta = Math.max(0, deltaSeconds);

  if (session.phase === 'complete') return { session, died: false, reset: false, timeLimitReached: null };

  if (session.phase === 'dying') {
    const deathElapsed = session.deathElapsed + delta;
    if (deathElapsed >= DEATH.durationSeconds) {
      return { session: createSession(world), died: false, reset: true, timeLimitReached: null };
    }
    return { session: { ...session, deathElapsed }, died: false, reset: false, timeLimitReached: null };
  }

  const turning = input.timeDirection === 1 || input.timeDirection === -1;
  const steps = turning ? secondsToClockSteps(delta) : 0;
  const clock = stepClock(session.clock, input.timeDirection, steps, world.time);
  // Compare steps, not references: releasing at a bound creates a new clock with the same step.
  const sun = clock.step === session.clock.step ? session.sun : getSunState(clockHour(clock, world.time), world.sun);
  const shadows = sun === session.sun ? session.shadows : world.shadowField.update(sun);
  let player = stepPlayer(session.player, input.movement, delta, world.colliders, world.bounds);
  const died = sun.isDaytime && !isPointInShadow(player, shadows);
  const complete = !died && hasReachedExit(player, world.exit);
  if (died || complete) player = { ...player, moving: false, timeMode: false };

  return {
    session: { player, clock, sun, shadows, phase: died ? 'dying' : complete ? 'complete' : 'alive', deathElapsed: 0 },
    died,
    reset: false,
    timeLimitReached: getTimeLimitReached(session.clock, clock),
  };
}
