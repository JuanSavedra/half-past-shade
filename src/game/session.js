// @ts-check
import { DEATH } from '../config.js';
import { createPlayer, stepPlayer } from '../player/movement.js';
import {
  clockHour,
  createClock,
  getTimeLimitReached,
  hourCrossings,
  secondsToClockSteps,
  stepClock,
} from '../time/clock.js';
import { getSunState } from '../time/sun.js';
import { isPointInShadow } from '../shadow/query.js';
import { hasReachedExit } from './objectives.js';

/** @import { Session, SessionEvent, SessionInput, SessionStepResult, World } from '../types.js' */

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
  if (input.restart) return { session: createSession(world), events: [{ type: 'reset', cause: 'restart' }] };
  const delta = Math.max(0, deltaSeconds);

  if (session.phase === 'complete') return { session, events: [] };

  if (session.phase === 'dying') {
    const deathElapsed = session.deathElapsed + delta;
    if (deathElapsed >= DEATH.durationSeconds) {
      return { session: createSession(world), events: [{ type: 'reset', cause: 'death' }] };
    }
    return { session: { ...session, deathElapsed }, events: [] };
  }

  /** @type {SessionEvent[]} */
  const events = [];
  const turning = input.timeDirection === 1 || input.timeDirection === -1;
  const steps = turning ? secondsToClockSteps(delta) : 0;
  const clock = stepClock(session.clock, input.timeDirection, steps, world.time);
  // Compare steps, not references: releasing at a bound creates a new clock with the same step.
  const clockMoved = clock.step !== session.clock.step;
  if (clockMoved) events.push(...hourCrossings(clockHour(session.clock, world.time), clockHour(clock, world.time)));
  const edge = getTimeLimitReached(session.clock, clock);
  if (edge !== null) events.push({ type: 'timeLimitReached', edge });

  const sun = clockMoved ? getSunState(clockHour(clock, world.time), world.sun) : session.sun;
  const shadows = sun === session.sun ? session.shadows : world.shadowField.update(sun);
  let player = stepPlayer(session.player, input.movement, delta, world.colliders, world.bounds);
  const died = sun.isDaytime && !isPointInShadow(player, shadows);
  const complete = !died && hasReachedExit(player, world.exit);
  if (died) events.push({ type: 'died' });
  else if (complete) events.push({ type: 'completed' });
  if (died || complete) player = { ...player, moving: false, timeMode: false };

  return {
    session: { player, clock, sun, shadows, phase: died ? 'dying' : complete ? 'complete' : 'alive', deathElapsed: 0 },
    events,
  };
}
